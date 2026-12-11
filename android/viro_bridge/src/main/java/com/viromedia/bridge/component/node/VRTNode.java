//  Copyright © 2016 Viro Media. All rights reserved.
//
//  Permission is hereby granted, free of charge, to any person obtaining
//  a copy of this software and associated documentation files (the
//  "Software"), to deal in the Software without restriction, including
//  without limitation the rights to use, copy, modify, merge, publish,
//  distribute, sublicense, and/or sell copies of the Software, and to
//  permit persons to whom the Software is furnished to do so, subject to
//  the following conditions:
//
//  The above copyright notice and this permission notice shall be included
//  in all copies or substantial portions of the Software.
//
//  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
//  EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
//  MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
//  IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
//  CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
//  TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
//  SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

package com.viromedia.bridge.component.node;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.AttributeSet;
import android.util.Log;
import android.view.View;
import android.view.ViewParent;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.JSApplicationCausedNativeException;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableMapKeySetIterator;
import com.facebook.react.bridge.ReadableType;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.IllegalViewOperationException;
import com.facebook.react.uimanager.PixelUtil;

import com.viromedia.bridge.utility.ViroEventEmitter;
import com.viro.core.ARNode;
import com.viro.core.ARScene;
import com.viro.core.Geometry;
import com.viro.core.EventDelegate;
import com.viro.core.Material;
import com.viro.core.Node;
import com.viro.core.Texture;
import com.viro.core.VideoTexture;
import com.viro.core.ViroContext;
import com.viro.core.ViroViewOpenXR;
import com.viro.core.internal.ExecutableAnimation;
import com.viro.core.PhysicsBody;
import com.viro.core.PhysicsShape;
import com.viro.core.PhysicsShapeAutoCompound;
import com.viro.core.PhysicsShapeBox;
import com.viro.core.PhysicsShapeSphere;
import com.viro.core.Vector;
import com.viromedia.bridge.component.VRT3DSceneNavigator;
import com.viromedia.bridge.component.VRTAnimatedComponent;
import com.viromedia.bridge.component.VRTAnimationProps;
import com.viromedia.bridge.component.VRTComponent;
import com.viromedia.bridge.component.VRTLight;
import com.viromedia.bridge.component.VRTManagedAnimation;
import com.viromedia.bridge.component.node.control.VRTAnimatedImage;
import com.viromedia.bridge.component.node.control.VRTImage;
import com.viromedia.bridge.component.node.control.VRTQuad;
import com.viromedia.bridge.component.node.control.VRTText;
import com.viromedia.bridge.component.node.control.VRTVideoSurface;
import com.viromedia.bridge.module.AnimationManager;
import com.viromedia.bridge.module.MaterialManager;
import com.viromedia.bridge.utility.ComponentEventDelegate;
import com.viromedia.bridge.utility.Helper;
import com.viromedia.bridge.utility.ViroEvents;
import com.viromedia.bridge.utility.ViroLog;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;


import static com.viromedia.bridge.component.node.VRTNodeManager.s2DUnitPer3DUnit;

/**
 * Node is inherited by any component which is represented by a VRONode in native
 */
public class VRTNode extends VRTComponent {
    private static final String TAG = "Viro";
    private static final boolean DEBUG_ANCHORING = false;
    private static final boolean DEBUG_SHADER_UNIFORM = false;

    /**
     * If an anchored node is moved to a position less than this value away from the
     * anchor's position, then the VRONode will simply be moved. If the node is moved
     * further than this value, then we'll detach the existing anchor and attempt to
     * re-anchor the node.
     */
    private static final float REANCHOR_DISTANCE = 3.5f;

    /*
     * The amount of time to wait before attempting to anchor a Node again after an anchor
     * failure.
     */
    private static final long ANCHOR_DELAY_MS = 1000;

    /**
     * The maximum number of attempts to make when anchoring a Node.
     */
    private static final int MAX_ANCHORING_ATTEMPTS = 3;

    private static final class AnchorAttempt {
        private static final int ANCHORED = 0;
        private static final int FAILED = 1;
        private static final int WAITING_FOR_TRACKING = 2;

        private int mAttempt;
        private Vector mPosition;
        private WeakReference<VRTNode> mNode;
        private Handler mHandler;
        private boolean mCanceled = false;

        public AnchorAttempt(VRTNode node, Vector position) {
            mNode = new WeakReference<VRTNode>(node);
            mAttempt = 0;
            mPosition = position;
            mHandler = new Handler(Looper.getMainLooper());
        }

        public void makeAttempt() {
            VRTNode node = mNode.get();
            if (node == null) {
                return;
            }
            if (mCanceled) {
                if (DEBUG_ANCHORING) {
                    Log.w(TAG, "Anchor attempt canceled for " + node + "");
                }
                return;
            }
            if (mAttempt >= MAX_ANCHORING_ATTEMPTS) {
                if (DEBUG_ANCHORING) {
                    Log.w(TAG, "Failed to anchor node " + node + ": will float node without an anchor");
                }
                return;
            }
            int result = anchorNode(node, mPosition);
            // Waiting for tracking does not spend a try: otherwise a slow tracking start
            // used up every try and the node floated for the rest of the session.
            if (result != WAITING_FOR_TRACKING) {
                ++mAttempt;
            }

            if (result != ANCHORED) {
                mHandler.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        makeAttempt();
                    }
                }, ANCHOR_DELAY_MS);
            } else {
                // On success, remove the anchor attempt from the node
                node.mAnchorAttempt = null;
            }
        }

        /**
         * Anchor this node by creating an anchored node at the given position, then parenting this
         * node with the anchor and setting this node to the origin. Note that this node's current
         * position is ignored. If anchoring fails, then the node is simply set to the position, and
         * we try again later.
         *
         * @param position The position at which to anchor the node.
         * @return ANCHORED if anchoring succeeded or the scene cannot anchor and no retry is
         *         needed, WAITING_FOR_TRACKING if the scene is not tracking yet, else FAILED.
         */
        private int anchorNode(final VRTNode node, final Vector position) {
            if (DEBUG_ANCHORING) {
                Log.i(TAG, "Anchoring node " + node + " [attempt " + mAttempt + "]");
            }

            if (node == null || node.isTornDown() || node.getParent() == null) {
                return FAILED;
            }

            // Guard against the parent AR scene being torn down while this retry is
            // still queued. On scene teardown VRTScene.onTearDown() calls
            // mNativeScene.dispose() (which zeroes the native ref) before mTornDown
            // flips, freeing the native VROARSceneController. A queued retry calling
            // scene.createAnchoredNode() afterwards would deref a zero/stale ref
            // natively and crash (SIGSEGV in nativeCreateAnchoredNode). Checking both
            // getNativeRef()==0 and isTornDown() covers the dispose-before-flag window.
            // Teardown and this retry both run on the main looper, so this closes the
            // race deterministically. NOTE: getNativeScene()==null is NOT a valid check
            // here — the Java Scene object is never nulled on teardown, only its ref.
            final ViewParent parent = node.getParent();
            if (!(parent instanceof VRTARScene) || ((VRTARScene) parent).isTornDown()) {
                return FAILED;
            }
            final ARScene scene = (ARScene) ((VRTARScene) parent).getNativeScene();
            if (scene == null || scene.getNativeRef() == 0) {
                return FAILED;
            }
            if (node.mViroContext == null) {
                if (DEBUG_ANCHORING) {
                    Log.i(TAG, "   Delaying anchoring: ViroContext is null");
                }
                return FAILED;
            }
            // Only ARCore makes world anchors. createAnchoredNode always returns null for
            // a scene in an OpenXR view, so the node keeps its plain position, which the
            // headset's own tracking holds steady.
            final ViewParent navigator = ((VRTARScene) parent).getParent();
            if (navigator instanceof VRT3DSceneNavigator
                    && ((VRT3DSceneNavigator) navigator).getViroView() instanceof ViroViewOpenXR) {
                node.mNodeJni.setPosition(position);
                return ANCHORED;
            }

            // ARCore cannot make an anchor before it tracks. Every new scene reports its
            // first NORMAL, so waiting here cannot miss tracking that has already started.
            if (!((VRTARScene) parent).isTrackingNormal()) {
                return WAITING_FOR_TRACKING;
            }

            node.mAnchor = scene.createAnchoredNode(position);

            if (node.mAnchor != null) {
                if (DEBUG_ANCHORING) {
                    Log.i(TAG, "Anchor created successfully at position " + position + ", repositioning Node to origin");
                }

                node.mNodeJni.removeFromParentNode();
                scene.getRootNode().addChildNode(node.mAnchor);
                node.mAnchor.addChildNode(node.mNodeJni);
                node.mNodeJni.setPosition(new Vector(0, 0, 0));

                return ANCHORED;
            } else {
                // Anchor failed: simply set the node to the position and try again later
                if (DEBUG_ANCHORING) {
                    Log.i(TAG, "Failed to anchor node at " + position + " -- trying again later");
                }
                node.mNodeJni.setPosition(position);

                return FAILED;
            }
        }

        public void setPosition(Vector position) {
            mPosition = position;
        }

        public void cancel() {
            mCanceled = true;
        }
    }

    public static class NodeAnimation extends VRTManagedAnimation {

        protected String mAnimationName;
        private AnimationManager mAnimationManager;

        public NodeAnimation(ReactContext context, VRTNode parent) {
            super(context, parent);
            super.setNode(parent);
            mAnimationManager = context.getNativeModule(AnimationManager.class);
        }

        public void setAnimationName(String name) {
            mAnimationName = name;
        }
        public String getAnimationName() { return mAnimationName; }

        @Override
        public ExecutableAnimation loadAnimation() {
            if (mAnimationName != null) {
                ExecutableAnimation animation = mAnimationManager.getAnimation(mAnimationName);
                if (animation != null) {
                    return animation.copy();
                }
                else {
                    return null;
                }
            }
            else {
                return null;
            }
        }
    }

    // Always place the children of views .01 in front of the parent. This helps with z-fighting
    // and ensures that the child is always in front of the parent for hit detection
    private static final float sZIncrementToAvoidZFighting = (float) 0.01;
    protected final static boolean DEFAULT_CAN_HOVER = false;
    protected final static boolean DEFAULT_CAN_CLICK = false;
    protected final static boolean DEFAULT_CAN_TOUCH = false;
    protected final static boolean DEFAULT_CAN_SCROLL = false;
    protected final static boolean DEFAULT_CAN_SWIPE = false;
    public final static boolean DEFAULT_HIGH_ACCURACY_EVENTS = false;
    protected final static boolean DEFAULT_CAN_DRAG = false;
    protected final static boolean DEFAULT_CAN_FUSE = false;
    protected final static boolean DEFAULT_CAN_PINCH = false;
    protected final static boolean DEFAULT_CAN_ROTATE = false;
    protected final static boolean DEFAULT_CAN_CAMERA_HIT_TEST = false;
    protected final static boolean DEFAULT_CAN_AR_POINT_CLOUD_UPDATE = false;
    protected final static boolean DEFAULT_CAN_CAMERA_TRANSFORM_UPDATE = false;
    protected final static float DEFAULT_TIME_TO_FUSE_MILLIS = 1000f;
    protected final static double TRANSFORM_DELEGATE_DISTANCE_FILTER = 0.01;
    protected final static boolean DEFAULT_IGNORE_EVENT_HANDLING = false;

    private Node mNodeJni;
    private ARNode mAnchor;
    private AnchorAttempt mAnchorAttempt;
    protected float[] mPosition;
    protected float[] mRotation;
    protected float[] mScale;
    protected float[] mRotationPivot;
    protected float[] mScalePivot;
    protected float mOpacity = 1.0f;
    protected boolean mVisible = true; // default visible value should be true
    protected int mRenderingOrder = 0;
    protected boolean mHighAccuracyEventsEnabled = false;
    protected boolean mIgnoreEventHandling = false;

    protected int mLightReceivingBitMask = 1;
    protected int mShadowCastingBitMask = 1;

    protected List<Material> mMaterials;
    protected List<String> mShaderOverrides;
    // Per-node shaderModifiers / materialUniforms props, and the materials they were applied over.
    private ReadableMap mNodeShaderModifiers;
    private ReadableMap mNodeMaterialUniforms;
    private java.util.Map<Node, List<Material>> mNodeShaderBaseline;
    // copyAndSetMaterials copies natively and leaves the Geometry's Java list as it was, so
    // while this is set the geometry holds copies of mMaterials, not what getMaterials() says.
    private boolean mGeometryHoldsMaterialsProp;
    protected java.util.HashMap<String, java.util.ArrayList<Material>> mShaderOverrideMap;
    // Store original embedded materials from GLB before any shader overrides
    // This allows us to always start from the true baseline when switching shaders
    protected java.util.ArrayList<Material> mOriginalEmbeddedMaterials;
    // Store original materials for child nodes (to preserve skinning modifiers, etc.)
    // Maps node reference to its original materials list
    protected java.util.HashMap<Node, java.util.ArrayList<Material>> mChildNodeOriginalMaterials;
    // Use ConcurrentHashMap for thread-safe access, values are WeakReferences to nodes
    private static java.util.Map<Integer, WeakReference<VRTNode>> sShaderOverrideNodesRegistry =
        new java.util.concurrent.ConcurrentHashMap<>();

    // Track all nodes using each material (for direct material updates, not shader overrides)
    private static java.util.Map<String, java.util.Set<WeakReference<VRTNode>>> sMaterialUsageRegistry =
        new java.util.concurrent.ConcurrentHashMap<>();
    // Nodes whose materials prop named a material that was not registered yet, by that name.
    // UI thread only.
    private static final java.util.Map<String, java.util.Set<WeakReference<VRTNode>>> sNodesAwaitingMaterial =
        new java.util.HashMap<>();
    private String mAwaitedMaterialName;
    private Runnable mAwaitedMaterialRetry;
    protected EventDelegate mEventDelegateJni;
    private ComponentEventDelegate mComponentEventDelegate;
    private NodeTransformDelegate mTransformDelegate;
    protected NodeAnimation mNodeAnimation;
    // The `animation` prop values last applied; see setAnimation.
    private VRTAnimationProps mAppliedAnimationProps = null;

    // these are used to preserve the old 2D layout values which we'll store before and restore after
    // calling attemptRecalcLayout
    protected int mOldLeft;
    protected int mOldTop;
    protected int mOldRight;
    protected int mOldBottom;

    /**
     * This field is set to true when during a property setting iteration, this Node is one of the
     * highest elements in the scene tree that had its properties set/changed.
     */
    protected boolean mIsTopMostChangedElement = false;

    // True if this node initialized and contains a physics body.
    private boolean hasPhysicsBody = false;
    private boolean mPhysicsEnabled = true;

    // Last known set physics properties for this node.
    private ReadableMap mPhysicsMap = null;
    private PhysicsBodyDelegate mPhysicsDelegate;

    public VRTNode(ReactContext reactContext) {
        this(reactContext.getBaseContext(), null, -1, -1, reactContext);
    }

    public VRTNode(Context context, AttributeSet attrs, int defStyleAttr,
                   int defStyleRes, ReactContext reactContext) {
        super(context, attrs, defStyleAttr, defStyleRes, reactContext);
        mNodeJni = createNodeJni();

        // Create and attach callbacks.
        mComponentEventDelegate = new ComponentEventDelegate(this);
        mEventDelegateJni = new EventDelegate();
        mEventDelegateJni.setEventDelegateCallback(mComponentEventDelegate);
        mNodeJni.setEventDelegate(mEventDelegateJni);

        mNodeAnimation = new NodeAnimation(reactContext, this);

        // Default position, rotation and scale values.
        mPosition = new float[] {0, 0, 0};
        mRotation = new float[] {0, 0, 0};
        mScale = new float[] {1, 1, 1};
        mRotationPivot = new float[] {0, 0, 0};
        mScalePivot = new float[] {0, 0, 0};
    }

    /**
     This function creates a Node object. Child classes should override to provide
     their own Node.
     */
    protected Node createNodeJni() {
        return new Node();
    }

    public Node getNodeJni() {
        return mNodeJni;
    }

    /**
     * Cancels any pending anchor retry on this node and, recursively, on all of its
     * descendant nodes. Called from {@link VRTARScene#onTearDown()} before the native
     * scene is disposed so that a queued 1s retry can't fire against a freed native
     * VROARSceneController. This is complementary to the guard in
     * {@link AnchorAttempt#anchorNode}: the guard makes any surviving retry a no-op,
     * this stops them from being (re)scheduled during teardown.
     */
    public void cancelPendingAnchorAttempts() {
        if (mAnchorAttempt != null) {
            mAnchorAttempt.cancel();
            mAnchorAttempt = null;
        }
        for (int i = 0; i < getChildCount(); i++) {
            View child = getChildAt(i);
            if (child instanceof VRTNode) {
                ((VRTNode) child).cancelPendingAnchorAttempts();
            }
        }
    }

    @Override
    public void onTearDown() {
        try {
            // Cancel any ongoing anchor attempts
            if (mAnchorAttempt != null) {
                mAnchorAttempt.cancel();
                mAnchorAttempt = null;
            }
            
            // Clean up animation resources
            if (mNodeAnimation != null) {
                mNodeAnimation.setAnimationName(null);
                mNodeAnimation.updateAnimation();
                mNodeAnimation = null;
            }
            
            // Clean up transform delegate
            if (mTransformDelegate != null) {
                if (mNodeJni != null) {
                    mNodeJni.removeTransformListener();
                }
                mTransformDelegate = null;
            }
            
            // Clean up component event delegate
            if (mComponentEventDelegate != null) {
                mComponentEventDelegate = null;
            }
            
            // Clean up physics resources
            clearPhysicsBody();
            
            // Clean up event delegate
            if (mEventDelegateJni != null) {
                mEventDelegateJni.setEventDelegateCallback(null);
                mEventDelegateJni.dispose();
                mEventDelegateJni = null;
            }
            
            cancelAwaitedMaterial();

            // Clean up materials — registry must be cleaned BEFORE clearing mMaterials
            if (mMaterials != null) {
                for (Material mat : mMaterials) {
                    String matName = mat.getName();
                    if (matName != null) {
                        java.util.Set<WeakReference<VRTNode>> nodes = sMaterialUsageRegistry.get(matName);
                        if (nodes != null) {
                            nodes.removeIf(ref -> ref.get() == this || ref.get() == null);
                        }
                    }
                }
                mMaterials.clear();
                mMaterials = null;
            }

            // Clean up shader overrides
            if (mShaderOverrides != null && !mShaderOverrides.isEmpty()) {
                // Remove this node from the global registry
                sShaderOverrideNodesRegistry.remove(getId());
                mShaderOverrides = null;
            }
            if (mShaderOverrideMap != null) {
                mShaderOverrideMap.clear();
                mShaderOverrideMap = null;
            }
            // Clear stored original materials
            mOriginalEmbeddedMaterials = null;
            if (mChildNodeOriginalMaterials != null) {
                mChildNodeOriginalMaterials.clear();
                mChildNodeOriginalMaterials = null;
            }

            // Clean up node
            if (mNodeJni != null) {
                mNodeJni.dispose();
                mNodeJni = null;
            }
            
            // Clean up anchor
            if (mAnchor != null) {
                mAnchor.detach();
                mAnchor = null;
            }
        } catch (Exception e) {
            ViroLog.error(TAG, "Error during component teardown: " + e.getMessage());
        } finally {
            super.onTearDown();
        }
    }

    // TODO: handle children separate from android viewgroup childViews
    @Override
    public void addView(View child, int index) {
        if (!isTornDown()) {
            if (child instanceof VRTLight) {
                ((VRTLight) child).addToNode(mNodeJni);

            } else if (child instanceof VRTCamera) {
                final VRTCamera cameraView = (VRTCamera)child;
                mNodeJni.addChildNode(cameraView.getNodeRootTransformCamera().getNodeJni());
            } else if (child instanceof VRTNode) {
                final VRTNode childNode = (VRTNode) child;
                mNodeJni.addChildNode(childNode.mNodeJni);
            } else if (child instanceof VRTAnimatedComponent) {
                // We want the AnimatedComponent to be "invisible" to the scene graph so we need to add
                // the children of the AnimatedComponent to the parent of the AnimatedComponent natively.
                // Otherwise the parent of an AnimatedComponent has no idea that it has extra children
                // natively.
                // Note: AnimatedComponents can only have 1 child right now, so the loop is just
                // futureproofing
                VRTAnimatedComponent animatedComponent = (VRTAnimatedComponent) child;
                for (int i = 0; i < animatedComponent.getChildCount(); i++) {
                    if (!(animatedComponent.getChildAt(i) instanceof VRTNode)) {
                        continue;
                    }

                    VRTNode animatedTarget = (VRTNode) animatedComponent.getChildAt(i);
                    if (!containsChild(animatedTarget)) {
                        addNativeChild(animatedTarget);
                    }
                }
            } else {
                // TODO: Throw Error? Red Screen?
            }
        }

        super.addView(child, index);
    }

    @Override
    public void removeViewAt(int index) {
        if (!isTornDown()) {
            View child = getChildAt(index);
            if (child instanceof VRTLight) {
                ((VRTLight) child).removeFromNode(mNodeJni);
            } else if (child instanceof VRTCamera) {
                final VRTCamera childNode = (VRTCamera) child;
                childNode.getNodeRootTransformCamera().getNodeJni().removeFromParentNode();
            } else if (child instanceof VRTNode) {
                final VRTNode childNode = (VRTNode) child;
                childNode.mNodeJni.removeFromParentNode();
            } else if (child instanceof VRTAnimatedComponent) {
                VRTAnimatedComponent animatedComponent = (VRTAnimatedComponent) child;
                for (int i = 0; i < animatedComponent.getChildCount(); i++) {
                    if (!(animatedComponent.getChildAt(i) instanceof VRTNode)) {
                        continue;
                    }

                    VRTNode animatedTarget = (VRTNode) animatedComponent.getChildAt(i);
                    if (containsChild(animatedTarget)) {
                        removeNativeChild(animatedTarget);
                    }
                }
            } else {
                // TODO: Throw Error? Red Screen?
            }
        }

        super.removeViewAt(index);
    }

    /*
     * Determines non-recursively if the child is within the given parent viewgroup.
     */
    public boolean containsChild(VRTNode child) {
        for (int i = 0; i < this.getChildCount(); i ++) {
            View view = getChildAt(i);
            if (view == child) {
                return true;
            }
        }
        return false;
    }

    public void addNativeChild(VRTNode child) {
        if (isTornDown()) {
            return;
        }
        mNodeJni.addChildNode(child.getNodeJni());
    }

    public void removeNativeChild(VRTNode child) {
        if (isTornDown()) {
            return;
        }
        child.getNodeJni().removeFromParentNode();
    }

    @Override
    public void onTreeUpdate() {
        super.onTreeUpdate();

        /*
         If this node is an anchor itself (e.g. a plane), then don't parent it with an anchor, as it's
         already tracked by ARCore.
         */
        if (mNodeJni == null || mNodeJni instanceof ARNode) {
            return;
        }

        /*
         If there is already an anchoring attempt in process, cancel it.
         */
        if (mAnchorAttempt != null) {
            mAnchorAttempt.cancel();
        }

        /*
         If this node is at the root of an ARScene, then we will try to create an anchor for the
         VRONode and make the VRONode a child of the anchor. This ensures ARCore stability.
         */
        ViewParent parent = getParent();
        if (parent instanceof VRTARScene) {
            if (mAnchor == null) {
                mAnchorAttempt = new AnchorAttempt(this, new Vector(mPosition));
                mAnchorAttempt.makeAttempt();
            }
        }

        /*
         If this node *was* an anchor but now has a different parent, remove the intermediate
         anchor.
         */
        else if (mAnchor != null) {
            if (parent == null || !(parent instanceof VRTARScene)) {
                if (DEBUG_ANCHORING) {
                    Log.i(TAG, "Anchored node " + this + " is being removed or repurposed, detaching anchor");
                }
                mAnchor.detach();

                // The Node may already be torn down
                if (mNodeJni != null) {
                    mNodeJni.setPosition(new Vector(mPosition));
                }
            }
        }
    }

    @Override
    public boolean shouldAppear() {
        return super.shouldAppear() && mVisible;
    }

    @Override
    protected void handleAppearanceChange() {
        if (mNodeJni != null) {
            if (mNodeJni.getPhysicsBody() != null) {
                mNodeJni.getPhysicsBody().setEnabled(shouldAppear() && mPhysicsEnabled);
            }
            mNodeJni.setVisible(shouldAppear());
        }
        super.handleAppearanceChange();
    }

    @Override
    protected void onPropsSet() {
        super.onPropsSet();
        // Because props are set from the bottom of the scene tree up, if props are set on this
        // Node, then we know its the top-most changed element.
        mIsTopMostChangedElement = true;
        setChildrenNotTopMostChangedElement();
    }

    /**
     * This function ensures that the children of this element aren't the top-most changed element.
     */
    protected void setChildrenNotTopMostChangedElement() {
        for (int i = 0; i < getChildCount(); i++) {
            View child = getChildAt(i);
            if (child instanceof VRTNode) {
                ((VRTNode) child).mIsTopMostChangedElement = false;
                ((VRTNode) child).setChildrenNotTopMostChangedElement();
            }
        }
    }

    @Override
    public void onLayout(boolean changed, int left, int top, int right, int bottom) {
        super.onLayout(changed, left, top, right, bottom);
        // Only call recalcLayout if we're the top-most changed element because we don't want to
        // recalc the 3D position/size N times (N = number of changed elements).
        if (mIsTopMostChangedElement) {
            recalcLayout();
        }
    }

    @Override
    public void recalcLayout() {
        // First thing we should do is store our old 2d bounds
        store2DBounds();

        // Nodes should attempt to recalc, but if it fails it should always call super.recalcLayout() to recurse.
        attemptRecalcLayout();
        super.recalcLayout();

        // once we've laid out all the children, we need to restore the 2D bounds
        restore2DBounds();
    }

    protected void attemptRecalcLayout() {
        // Attempt to find a FlexView parent OR FlexView grandparent if the parent is an AnimatedComponent
        VRTNode superView = null;
        if (getParent() != null && getParent() instanceof VRTFlexView) {
            superView = (VRTNode) getParent();
        } else if(getParent() != null && getParent() instanceof VRTAnimatedComponent) {
            if (getParent().getParent() != null && getParent().getParent() instanceof VRTFlexView) {
                superView = (VRTNode) getParent().getParent();
            }
        }

        // if we failed to find an acceptable parent, just return.
        if (superView == null) {
            return;
        }

        float[] position = get2DPosition();
        float[] size = get2DSize();

        float[] parentPosition = superView.get2DPosition();
        float[] parentSize = superView.get2DSize();

        // flip y because in our 3D coordinates, y increases as you go up, rather than downwards on mobile/web.
        float transformedY = parentSize[1] - position[1];

        // transform by subtracting by center of superview
        float transformedX = position[0] - parentPosition[0];
        transformedY = transformedY - parentPosition[1];

        // we need the factor that the CSS algorithm applies to the original width/height.
        float pixelsPerDIP = PixelUtil.toPixelFromDIP(1.0);

        // calculate 3D size/position
        float width3d = size[0] / pixelsPerDIP / s2DUnitPer3DUnit;
        float height3d = size[1] / pixelsPerDIP / s2DUnitPer3DUnit;
        transformedX = transformedX / pixelsPerDIP / s2DUnitPer3DUnit;
        transformedY = transformedY / pixelsPerDIP / s2DUnitPer3DUnit;

        // set position.
        setPosition(new float[]{transformedX, transformedY, sZIncrementToAvoidZFighting});

        // TODO: create Flexible interface
        // set the size (either through scale or width/height if the node supports it).
        if (this instanceof VRTImage) {
            VRTImage image = (VRTImage) this;
            image.setWidth(width3d);
            image.setHeight(height3d);
            image.onPropsSet();
        } else if (this instanceof VRTAnimatedImage) {
            VRTAnimatedImage image = (VRTAnimatedImage) this;
            image.setWidth(width3d);
            image.setHeight(height3d);
            image.onPropsSet();
        } else if (this instanceof VRTFlexView) {
            VRTFlexView flexView = (VRTFlexView) this;
            flexView.setWidth(width3d);
            flexView.setHeight(height3d);
        } else if (this instanceof VRTVideoSurface) {
            VRTVideoSurface videoSurface = (VRTVideoSurface)this;
            videoSurface.setWidth(width3d);
            videoSurface.setHeight(height3d);
            videoSurface.onPropsSet();
        } else if (this instanceof VRTQuad) {
            VRTQuad surface = (VRTQuad) this;
            surface.setWidth(width3d);
            surface.setHeight(height3d);
            surface.updateSurface();
        } else if (this instanceof VRTText) {
            VRTText text = (VRTText) this;
            text.setWidth(width3d);
            text.setHeight(height3d);
            text.onPropsSet();
        } else {
            this.setScale(new float[]{width3d, height3d, 1});
        }

        // normalize bounds so that they assume left & top == 0, we shouldn't set the pivots because
        // 1) they're already correct
        // 2) if you set pivots, the view will cease to use its default (center) and use the value you
        //    give it (see View's setPivotX/setPivotY javadocs)
        setLeft(0);
        setTop(0);
        setRight((int) size[0]);
        setBottom((int) size[1]);
    }

    protected void setPosition(float[] position) {
        if (isTornDown()) {
            return;
        }
        if (position.length < 3){
            throw new IllegalArgumentException("Missing a position value: All three " +
                    "[x,y,z] axis value are needed.");
        }

        mPosition = position;
        Vector vPosition = new Vector(position);

        /*
         If this is an anchored node and it's moved, determine if we need to re-anchor the
         node or if we can just move the node. If we just move the node, we have to take into
         the account the anchor's position (e.g. set the Node position to the new position
         minus the anchor's position in order to get the correct aggregate position).
         */
        if (mAnchor != null) {
            if (DEBUG_ANCHORING) {
                Log.i(TAG, "Repositioning anchor " + this + " to " + vPosition + " from " + mAnchor.getPositionRealtime());
            }
            if (vPosition.distance(mAnchor.getPositionRealtime()) > REANCHOR_DISTANCE) {
                if (DEBUG_ANCHORING) {
                    Log.i(TAG, "   Reposition distance greater than REANCHOR_DISTANCE: re-anchoring Node");
                }
                if (mAnchorAttempt != null) {
                    mAnchorAttempt.cancel();
                }
                mAnchorAttempt = new AnchorAttempt(this, vPosition);
                mAnchorAttempt.makeAttempt();
            } else {
                if (DEBUG_ANCHORING) {
                    Log.i(TAG, "   Reposition distance less than REANCHOR_DISTANCE: moving node relative to anchor");
                }
                Vector nodePosition = vPosition.subtract(mAnchor.getPositionRealtime());
                mNodeJni.setPosition(nodePosition);
            }
        } else {
            mNodeJni.setPosition(vPosition);
            // A pending attempt anchors at its own position, which would undo this move.
            if (mAnchorAttempt != null) {
                mAnchorAttempt.setPosition(vPosition);
            }
        }
    }

    protected void setRotation(float[] rotation) {
        if (isTornDown()) {
            return;
        }
        if (rotation.length != 3){
            throw new IllegalArgumentException("Missing a rotation value: All three " +
                    "[x,y,z] axis values are needed.");
        }
        mRotation = rotation;
        mNodeJni.setRotation(Helper.toRadiansVector(rotation));
    }

    protected void setScale(float[] scale) {
        if (isTornDown()) {
            return;
        }
        if (scale.length != 3){
            throw new IllegalArgumentException("Missing a scale value: All three " +
                    "[x,y,z] axis values are needed.");
        }
        mScale = scale;
        mNodeJni.setScale(new Vector(scale));
    }

    protected void setRotationPivot(float[] pivot) {
        if (isTornDown()) {
            return;
        }
        if (pivot.length != 3){
            throw new IllegalArgumentException("Missing a pivot value: All three " +
                    "[x,y,z] axis values are needed.");
        }
        mRotationPivot = pivot;
        mNodeJni.setRotationPivot(new Vector(pivot));
    }

    protected void setScalePivot(float[] pivot) {
        if (isTornDown()) {
            return;
        }
        if (pivot.length != 3){
            throw new IllegalArgumentException("Missing a pivot value: All three " +
                    "[x,y,z] axis values are needed.");
        }
        mScalePivot = pivot;
        mNodeJni.setScalePivot(new Vector(pivot));
    }

    protected void setOpacity(float opacity) {
        if (isTornDown()) {
            return;
        }
        mOpacity = opacity;
        mNodeJni.setOpacity(opacity);
    }

    protected void setVisible(boolean visible) {
        if (isTornDown()) {
            return;
        }
        mVisible = visible;
        handleAppearanceChange();
    }

    protected void setRenderingOrder(int renderingOrder) {
        if (isTornDown()) {
            return;
        }
        mRenderingOrder = renderingOrder;
        mNodeJni.setRenderingOrder(renderingOrder);
    }

    public void setLightReceivingBitMask(int bitMask) {
        if (isTornDown()) {
            return;
        }
        mLightReceivingBitMask = bitMask;
        mNodeJni.setLightReceivingBitMask(bitMask);
    }

    public void setShadowCastingBitMask(int bitMask) {
        if (isTornDown()) {
            return;
        }
        mShadowCastingBitMask = bitMask;
        mNodeJni.setShadowCastingBitMask(bitMask);
    }

    public void setHighAccuracyEvents(boolean highAccuracyEventsEnabled){
        if (isTornDown()) {
            return;
        }
        mHighAccuracyEventsEnabled = highAccuracyEventsEnabled;
        mNodeJni.setHighAccuracyEvents(highAccuracyEventsEnabled);
    }

    protected void setGeometry(Geometry geometry) {
        if (isTornDown()) {
            return;
        }
        // Materials first: each call is a separate renderer task, and a geometry attached before its materials
        // draws a frame with the default white material (a polygon rebuilt at every step of a resize flashes).
        if (mMaterials != null) {
            geometry.copyAndSetMaterials(mMaterials);
            mGeometryHoldsMaterialsProp = true;
        }
        mNodeJni.setGeometry(geometry);
        if (mMaterials != null) {
            setMaterials(mMaterials);
        } else {
            reapplyMaterialLayers(false);
        }
    }

    public void setAnimation(ReadableMap animation) {
        if (mNodeAnimation == null) {
            // Torn down.
            return;
        }
        // Under Fabric a parent re-render with a new but equal `animation` object applies
        // the prop again. Nothing changed, so there is nothing to play, pause or restart.
        // That also keeps a playAnimation or stopAnimation command in place: it holds until
        // the prop's value changes, and the first value that differs ends it.
        VRTAnimationProps props = VRTManagedAnimation.readProps(animation);
        if (props.equals(mAppliedAnimationProps)) {
            return;
        }
        mAppliedAnimationProps = props;
        mNodeAnimation.releaseCommand();

        mNodeAnimation.applyProps(props);
        mNodeAnimation.setAnimationName(props.name);
        onAnimationPropChanged();
    }

    /** Called when the `animation` prop was set to different values. */
    protected void onAnimationPropChanged() {
        mNodeAnimation.updateAnimation();
    }

    /**
     * ViroGameLoopUtils.playAnimation: switch this node's clip without a React render. The name
     * resolves as the prop's does (the model's own clips first where the node has them, then
     * ViroAnimations). An unknown name is a warning and leaves the node as it was.
     *
     * @param durationMs negative for the clip's own duration
     * @param restart    what to do when this clip is already playing: start it over, or keep it
     */
    public void playAnimationCommand(String name, boolean loop, float delayMs, long durationMs,
                                     boolean restart) {
        if (mNodeAnimation == null || isTornDown()) {
            return;
        }
        if (name == null || name.length() == 0) {
            ViroLog.warn(TAG, "playAnimation needs an animation name");
            return;
        }

        if (!restart && name.equals(mNodeAnimation.getAnimationName())) {
            if (mNodeAnimation.isPlaying()) {
                return;
            }
            if (mNodeAnimation.isPaused()) {
                mNodeAnimation.resumeFromCommand(loop);
                return;
            }
        }

        // Resolve the clip before touching what is running, so an unknown name changes nothing.
        String previousName = mNodeAnimation.getAnimationName();
        mNodeAnimation.setAnimationName(name);
        ExecutableAnimation animation = mNodeAnimation.loadAnimation();
        if (animation == null) {
            mNodeAnimation.setAnimationName(previousName);
            ViroLog.warn(TAG, "playAnimation: no animation named [" + name + "] on this node"
                    + " or registered with ViroAnimations");
            return;
        }
        mNodeAnimation.playFromCommand(animation, loop, delayMs, durationMs < 0 ? -1 : durationMs);
    }

    /**
     * ViroGameLoopUtils.stopAnimation. A pause keeps the pose and its place in the clip; a reset
     * ends the clip and returns the node to its rest pose (a model to the pose it loaded in), so
     * the next play starts it over from there.
     */
    public void stopAnimationCommand(boolean reset) {
        if (mNodeAnimation == null || isTornDown()) {
            return;
        }
        mNodeAnimation.stopFromCommand(reset);
    }

    public void setIgnoreEventHandling(boolean ignore){
        mIgnoreEventHandling = ignore;
        mNodeJni.setIgnoreEventHandling(ignore);
    }

    /**
     * Explicitly call setMaterials again with mMaterials. Allows children who override
     * setMaterials to modify them.
     */
    protected void applyMaterials() {
        setMaterials(mMaterials);
    }

    protected void setMaterials(List<Material> materials) {
        if (isTornDown()) {
            return;
        }
        setMaterialsOnRootGeometry(materials);
        reapplyMaterialLayers(false);
    }

    // Puts the materials prop on the root geometry. The caller applies the layers above it.
    protected void setMaterialsOnRootGeometry(List<Material> materials) {
        if (isTornDown()) {
            return;
        }
        mMaterials = materials;
        if (mNodeJni.getGeometry() != null) {
            mNodeJni.getGeometry().copyAndSetMaterials(materials);
            mGeometryHoldsMaterialsProp = materials != null;
        }

        // Register this node for each material it uses (for uniform updates)
        if (materials != null) {
            for (Material mat : materials) {
                String matName = mat.getName();
                if (matName != null && !matName.isEmpty()) {
                    sMaterialUsageRegistry
                        .computeIfAbsent(matName, k -> java.util.Collections.newSetFromMap(
                            new java.util.concurrent.ConcurrentHashMap<>()))
                        .add(new WeakReference<>(this));
                }
            }
        }
    }

    /**
     * Refresh materials from current mMaterials list.
     * Called when shader uniforms are updated to propagate changes to geometry.
     */
    private void refreshMaterialsOnGeometry(String materialName, String uniformName,
                                            String uniformType, Object uniformValue) {
        if (mMaterials != null && mNodeJni != null && mNodeJni.getGeometry() != null) {
            Geometry geometry = mNodeJni.getGeometry();
            geometry.copyAndSetMaterials(mMaterials);
            mGeometryHoldsMaterialsProp = true;
            reapplyMaterialLayers(false);

            // The layers above copied mMaterials at once, while the registered material's new
            // uniform is still queued for the renderer thread, so the copies take it here.
            List<Material> baseline = mNodeShaderBaseline != null ? mNodeShaderBaseline.get(mNodeJni) : null;
            MaterialManager materialManager = getReactContext().getNativeModule(MaterialManager.class);
            if (uniformValue != null && (!mGeometryHoldsMaterialsProp || baseline != null)
                    && !shaderOverrideDefinesUniform(uniformName, materialManager)) {
                setShaderUniformOnCopies(geometry.getMaterials(), materialName, uniformName, uniformType, uniformValue);
                setShaderUniformOnCopies(baseline, materialName, uniformName, uniformType, uniformValue);
                // The node's own values win over the shared material's.
                if (mNodeMaterialUniforms != null && baseline != null && geometry.getMaterials() != null) {
                    for (Material applied : geometry.getMaterials()) {
                        materialManager.applyShaderProps(applied, mNodeMaterialUniforms);
                    }
                }
            }
        }
    }

    // A merged copy takes an override's uniforms natively at once, ahead of any queued setter,
    // so a value set on it afterwards would replace the override's.
    private boolean shaderOverrideDefinesUniform(String uniformName, MaterialManager materialManager) {
        if (mShaderOverrides == null) {
            return false;
        }
        for (String overrideName : mShaderOverrides) {
            MaterialManager.MaterialWrapper wrapper = materialManager.getMaterialWrapper(overrideName);
            ReadableMap source = wrapper != null ? wrapper.getMaterialSource() : null;
            if (source == null) {
                continue;
            }
            for (String key : new String[]{"materialUniforms", "shaderUniforms"}) {
                if (!source.hasKey(key)) {
                    continue;
                }
                if (source.getType(key) == ReadableType.Map) {
                    if (source.getMap(key).hasKey(uniformName)) {
                        return true;
                    }
                } else if (source.getType(key) == ReadableType.Array) {
                    ReadableArray uniforms = source.getArray(key);
                    for (int i = 0; i < uniforms.size(); i++) {
                        if (uniforms.getType(i) == ReadableType.Map && uniforms.getMap(i).hasKey("name")
                                && uniformName.equals(uniforms.getMap(i).getString("name"))) {
                            return true;
                        }
                    }
                }
            }
        }
        return false;
    }

    // `copies` lines up with mMaterials; a copy has no name of its own.
    private void setShaderUniformOnCopies(List<Material> copies, String materialName, String uniformName,
                                          String uniformType, Object value) {
        if (copies == null || copies.size() != mMaterials.size()) {
            return;
        }
        for (int i = 0; i < copies.size(); i++) {
            Material copy = copies.get(i);
            if (copy == mMaterials.get(i) || !materialName.equals(mMaterials.get(i).getName())) {
                continue;
            }
            if ("float".equalsIgnoreCase(uniformType)) {
                copy.setShaderUniform(uniformName, (Float) value);
            } else if ("vec2".equalsIgnoreCase(uniformType)) {
                float[] vec = (float[]) value;
                copy.setShaderUniform(uniformName, vec[0], vec[1]);
            } else if ("vec3".equalsIgnoreCase(uniformType)) {
                float[] vec = (float[]) value;
                copy.setShaderUniform(uniformName, vec[0], vec[1], vec[2]);
            } else if ("vec4".equalsIgnoreCase(uniformType)) {
                float[] vec = (float[]) value;
                copy.setShaderUniform(uniformName, vec[0], vec[1], vec[2], vec[3]);
            } else if ("mat4".equalsIgnoreCase(uniformType)) {
                copy.setShaderUniform(uniformName, (float[]) value);
            } else if ("sampler2D".equalsIgnoreCase(uniformType)) {
                copy.setShaderUniform(uniformName, (Texture) value);
            }
        }
    }

    /**
     * Runs `retry` on the UI thread once a material with this name is registered.
     */
    public void retryWhenMaterialRegisters(String materialName, Runnable retry) {
        cancelAwaitedMaterial();
        mAwaitedMaterialName = materialName;
        mAwaitedMaterialRetry = retry;
        sNodesAwaitingMaterial
            .computeIfAbsent(materialName, k -> new java.util.HashSet<>())
            .add(new WeakReference<>(this));
    }

    public void cancelAwaitedMaterial() {
        if (mAwaitedMaterialName == null) {
            return;
        }
        java.util.Set<WeakReference<VRTNode>> nodes = sNodesAwaitingMaterial.get(mAwaitedMaterialName);
        if (nodes != null) {
            nodes.removeIf(ref -> ref.get() == this || ref.get() == null);
            if (nodes.isEmpty()) {
                sNodesAwaitingMaterial.remove(mAwaitedMaterialName);
            }
        }
        mAwaitedMaterialName = null;
        mAwaitedMaterialRetry = null;
    }

    public static void onMaterialRegistered(String materialName) {
        java.util.Set<WeakReference<VRTNode>> nodes = sNodesAwaitingMaterial.remove(materialName);
        if (nodes == null) {
            return;
        }
        for (WeakReference<VRTNode> nodeRef : nodes) {
            VRTNode node = nodeRef.get();
            if (node == null || node.isTornDown() || node.mAwaitedMaterialRetry == null) {
                continue;
            }
            Runnable retry = node.mAwaitedMaterialRetry;
            node.mAwaitedMaterialName = null;
            node.mAwaitedMaterialRetry = null;
            retry.run();
        }
    }

    /**
     * Static method to refresh all nodes using a specific material.
     * Called from MaterialManager, on the UI thread, when shader uniforms are updated.
     */
    public static void refreshNodesUsingMaterial(String materialName, String uniformName,
                                                 String uniformType, Object uniformValue) {
        java.util.Set<WeakReference<VRTNode>> nodes = sMaterialUsageRegistry.get(materialName);
        if (nodes == null) {
            return;
        }

        // Clean up stale references and refresh live nodes
        nodes.removeIf(ref -> ref.get() == null);
        for (WeakReference<VRTNode> nodeRef : nodes) {
            VRTNode node = nodeRef.get();
            if (node != null && !node.isTornDown()) {
                node.refreshMaterialsOnGeometry(materialName, uniformName, uniformType, uniformValue);
            }
        }
    }

    public void setNodeShaderModifiers(ReadableMap modifiers) {
        mNodeShaderModifiers = modifiers;
        applyNodeShaderProps();
    }

    public void setNodeMaterialUniforms(ReadableMap wrappedUniforms) {
        mNodeMaterialUniforms = wrappedUniforms;
        applyNodeShaderProps();
    }

    /**
     * Whether the shaderModifiers / materialUniforms props reach the geometry of descendant
     * nodes too. Models keep their meshes on child nodes; other nodes' children are their own
     * components.
     */
    protected boolean nodeShaderPropsReachChildren() {
        return false;
    }

    /**
     * Something replaced the geometry's materials: forget the old baseline and apply the
     * node's shader props over the new ones.
     */
    protected void reapplyNodeShaderProps() {
        if (mNodeShaderBaseline != null) {
            mNodeShaderBaseline.clear();
        }
        applyNodeShaderProps();
    }

    /**
     * Something replaced the root geometry's materials, and the child meshes' too when
     * meshesReplaced is set. The shader overrides merge again over the new materials, and the
     * node's shader props go on top of them.
     */
    protected void reapplyMaterialLayers(boolean meshesReplaced) {
        if (mShaderOverrides == null || mShaderOverrides.isEmpty()) {
            reapplyNodeShaderProps();
            return;
        }
        mOriginalEmbeddedMaterials = null;
        if (meshesReplaced && mChildNodeOriginalMaterials != null) {
            mChildNodeOriginalMaterials.clear();
        }
        applyShaderOverrides();
    }

    /**
     * Applies the per-node shaderModifiers and materialUniforms to copies of the geometry's
     * materials. The copies are always made from the materials as they were before any prop
     * was applied, so changing a prop replaces its modifiers instead of stacking them.
     */
    protected void applyNodeShaderProps() {
        if (isTornDown() || mNodeJni == null) {
            return;
        }
        boolean hasProps = mNodeShaderModifiers != null || mNodeMaterialUniforms != null;
        if (!hasProps && (mNodeShaderBaseline == null || mNodeShaderBaseline.isEmpty())) {
            return;
        }
        if (mNodeShaderBaseline == null) {
            mNodeShaderBaseline = new java.util.HashMap<>();
        }
        JavaOnlyMap definition = new JavaOnlyMap();
        if (mNodeShaderModifiers != null) {
            definition.putMap("shaderModifiers", mNodeShaderModifiers);
        }
        if (mNodeMaterialUniforms != null) {
            definition.merge(mNodeMaterialUniforms);
        }
        MaterialManager materialManager = getReactContext().getNativeModule(MaterialManager.class);
        applyNodeShaderPropsTo(mNodeJni, definition, materialManager, hasProps);
    }

    private void applyNodeShaderPropsTo(Node node, ReadableMap definition,
                                        MaterialManager materialManager, boolean hasProps) {
        Geometry geometry = node.getGeometry();
        if (geometry != null) {
            List<Material> baseline = mNodeShaderBaseline.get(node);
            if (baseline == null) {
                List<Material> current = node == mNodeJni && mGeometryHoldsMaterialsProp
                        ? mMaterials : geometry.getMaterials();
                if (current != null && !current.isEmpty()) {
                    baseline = new java.util.ArrayList<>(current);
                    mNodeShaderBaseline.put(node, baseline);
                }
            }
            if (baseline != null) {
                if (hasProps) {
                    java.util.ArrayList<Material> applied = new java.util.ArrayList<>();
                    for (Material original : baseline) {
                        Material copy = new Material(original);
                        materialManager.applyShaderProps(copy, definition);
                        applied.add(copy);
                    }
                    geometry.setMaterials(applied);
                } else {
                    // Both props cleared: put the untouched materials back.
                    geometry.setMaterials(baseline);
                    mNodeShaderBaseline.remove(node);
                }
                geometry.updateSubstrate();
            }
        }
        if (nodeShaderPropsReachChildren()) {
            for (Node child : node.getChildNodes()) {
                applyNodeShaderPropsTo(child, definition, materialManager, hasProps);
            }
        }
    }

    public void setShaderOverrides(List<String> shaderOverrides) {
        Log.d(TAG, "VRTNode.setShaderOverrides called with: " +
              (shaderOverrides != null ? shaderOverrides.size() + " overrides" : "null"));

        mShaderOverrides = shaderOverrides;

        // If clearing shader overrides, unregister from global registry
        if (shaderOverrides == null || shaderOverrides.isEmpty()) {
            Log.d(TAG, "Clearing shader overrides");
            // Remove this node from registry using its ID
            sShaderOverrideNodesRegistry.remove(getId());
            if (mShaderOverrideMap != null) {
                mShaderOverrideMap.clear();
            }

            // Restore original embedded materials when removing all shader overrides
            if (mOriginalEmbeddedMaterials != null && mNodeJni != null) {
                Geometry geometry = mNodeJni.getGeometry();
                if (geometry != null) {
                    // Under the materials prop the saved list is the shared registered materials,
                    // so the geometry takes copies of them, as the prop gives it.
                    if (mMaterials != null) {
                        geometry.copyAndSetMaterials(mMaterials);
                        mGeometryHoldsMaterialsProp = true;
                    } else {
                        geometry.setMaterials(mOriginalEmbeddedMaterials);
                        mGeometryHoldsMaterialsProp = false;
                    }
                    geometry.updateSubstrate();
                }
                // Clear stored materials
                mOriginalEmbeddedMaterials = null;
            }

            // Restore original materials for all child nodes
            if (mChildNodeOriginalMaterials != null && !mChildNodeOriginalMaterials.isEmpty() && mNodeJni != null) {
                restoreChildNodeMaterials(mNodeJni);
                mChildNodeOriginalMaterials.clear();
                mChildNodeOriginalMaterials = null;
            }
            reapplyNodeShaderProps();
        } else {
            Log.d(TAG, "Setting shader overrides: " + shaderOverrides);
            // Register this node for uniform updates (replace any existing entry)
            sShaderOverrideNodesRegistry.put(getId(), new WeakReference<>(this));
            applyShaderOverrides();
        }
    }

    protected void applyShaderOverrides() {
        // A model's meshes are its child nodes; any other node's children are components of
        // their own, with their own materials.
        applyShaderOverridesRecursive(nodeShaderPropsReachChildren());
    }

    protected void applyShaderOverridesRecursive(boolean recursive) {
        Log.d(TAG, "applyShaderOverridesRecursive called, recursive=" + recursive);

        if (mNodeJni == null || mShaderOverrides == null || mShaderOverrides.isEmpty()) {
            Log.d(TAG, "applyShaderOverridesRecursive: early return - mNodeJni=" +
                  (mNodeJni != null) + ", mShaderOverrides=" +
                  (mShaderOverrides != null ? mShaderOverrides.size() : "null"));
            return;
        }

        Log.d(TAG, "Applying shader overrides: " + mShaderOverrides);

        // Initialize shader override map if needed
        if (mShaderOverrideMap == null) {
            mShaderOverrideMap = new java.util.HashMap<>();
        }
        mShaderOverrideMap.clear();

        // Apply to this node's geometry
        // For 3D models (GLB/FBX/VRX), geometry is often on child nodes, not the root
        Geometry geometry = mNodeJni.getGeometry();
        Log.d(TAG, "Node geometry: " + (geometry != null ? "found" : "null"));
        if (geometry != null) {
            // copyAndSetMaterials leaves the Geometry's Java list stale, so under the materials
            // prop the materials it holds are copies of mMaterials. A primitive drawn with its
            // default material has none in the Java list, and the overrides merge onto a default one.
            List<Material> currentMaterials = mGeometryHoldsMaterialsProp ? mMaterials : geometry.getMaterials();
            if ((currentMaterials == null || currentMaterials.isEmpty()) && !nodeShaderPropsReachChildren()) {
                currentMaterials = java.util.Collections.singletonList(new Material());
            }
            Log.d(TAG, "Current materials count: " + (currentMaterials != null ? currentMaterials.size() : "null"));

            // Check if we have materials to work with
            if (currentMaterials == null || currentMaterials.isEmpty()) {
                // Model hasn't loaded yet or has no materials, skip for now
                Log.d(TAG, "No materials yet, skipping root node");
            } else {
                // Store original embedded materials on first call (only if non-empty!)
                // This ensures we always start from the true GLB materials, not previously modified ones
                if (mOriginalEmbeddedMaterials == null) {
                    mOriginalEmbeddedMaterials = new java.util.ArrayList<>(currentMaterials);
                    Log.d(TAG, "Stored " + mOriginalEmbeddedMaterials.size() + " original materials");
                }

                // Always use the stored original embedded materials as the baseline
                List<Material> originalMaterials = mOriginalEmbeddedMaterials;
                Log.d(TAG, "Using " + originalMaterials.size() + " original materials as baseline");
                MaterialManager materialManager = getReactContext().getNativeModule(MaterialManager.class);

                // For each shader override material, extract shader modifiers and uniforms
                for (String shaderMaterialName : mShaderOverrides) {
                    Log.d(TAG, "Processing shader override: " + shaderMaterialName);
                    Material shaderMaterial = materialManager.getMaterial(shaderMaterialName);
                    if (shaderMaterial == null) {
                        Log.e(TAG, "Unknown Shader Material: \"" + shaderMaterialName + "\"");
                        continue;
                    }
                    Log.d(TAG, "Found shader material: " + shaderMaterialName);

                    // Track cloned materials for this shader override
                    java.util.ArrayList<Material> clonedMaterialsList = new java.util.ArrayList<>();

                    // Clone original materials and merge shader modifiers
                    java.util.ArrayList<Material> mergedMaterials = new java.util.ArrayList<>();
                    Log.d(TAG, "Creating merged materials for " + originalMaterials.size() + " original materials");
                    MaterialManager.MaterialWrapper shaderWrapper =
                            materialManager.getMaterialWrapper(shaderMaterialName);

                    for (Material originalMat : originalMaterials) {
                        // Create a new material copying the original (preserves textures)
                        Log.d(TAG, "Copying material via Material(originalMat) constructor");
                        Material mergedMat = new Material(originalMat);
                        Log.d(TAG, "Material copied successfully");

                        // Copy shader modifiers from shader material
                        // Note: Material class doesn't expose getShaderModifiers in Java,
                        // so we rely on C++ copy constructor handling this
                        copyShaderModifiersAndUniforms(shaderMaterial, mergedMat,
                                shaderWrapper != null ? shaderWrapper.getMaterialSource() : null);

                        mergedMaterials.add(mergedMat);
                        clonedMaterialsList.add(mergedMat);
                    }

                    Log.d(TAG, "Created " + mergedMaterials.size() + " merged materials");

                    // Store cloned materials for uniform updates
                    mShaderOverrideMap.put(shaderMaterialName, clonedMaterialsList);

                    // Apply merged materials to geometry
                    Log.d(TAG, "Applying merged materials to geometry");
                    geometry.setMaterials(mergedMaterials);
                    mGeometryHoldsMaterialsProp = false;
                    Log.d(TAG, "Merged materials applied successfully");

                    // Force geometry substrate to reset after shader override materials are applied
                    geometry.updateSubstrate();
                }
            }
        }

        // Recursively apply to children if requested
        if (recursive) {
            for (Node child : mNodeJni.getChildNodes()) {
                applyShaderOverridesToNode(child);
            }
        }

        // The overrides replaced the geometry's materials; the node's own shader props go on top.
        reapplyNodeShaderProps();
    }

    private void applyShaderOverridesToNode(Node node) {
        Geometry geometry = node.getGeometry();
        if (geometry != null) {
            // Initialize child node materials map if needed
            if (mChildNodeOriginalMaterials == null) {
                mChildNodeOriginalMaterials = new java.util.HashMap<>();
            }

            // Store original materials for this child node on first call
            java.util.ArrayList<Material> originalMaterials;
            if (!mChildNodeOriginalMaterials.containsKey(node)) {
                List<Material> currentMaterials = meshOwnMaterials(node, geometry);
                if (currentMaterials != null && !currentMaterials.isEmpty()) {
                    // Save a copy of the original materials (with skinning modifiers, textures, etc.)
                    originalMaterials = new java.util.ArrayList<>(currentMaterials);
                    mChildNodeOriginalMaterials.put(node, originalMaterials);
                    Log.d(TAG, "Stored " + originalMaterials.size() + " original materials for child node");
                } else {
                    return; // No materials to work with
                }
            } else {
                // Use the stored original materials as baseline
                originalMaterials = mChildNodeOriginalMaterials.get(node);
                Log.d(TAG, "Using " + originalMaterials.size() + " stored original materials for child node");
            }

            if (originalMaterials != null && !originalMaterials.isEmpty()) {
                MaterialManager materialManager = getReactContext().getNativeModule(MaterialManager.class);

                for (String shaderMaterialName : mShaderOverrides) {
                    Material shaderMaterial = materialManager.getMaterial(shaderMaterialName);
                    if (shaderMaterial == null) {
                        continue;
                    }

                    java.util.ArrayList<Material> clonedMaterialsList =
                        mShaderOverrideMap.get(shaderMaterialName);
                    if (clonedMaterialsList == null) {
                        clonedMaterialsList = new java.util.ArrayList<>();
                        mShaderOverrideMap.put(shaderMaterialName, clonedMaterialsList);
                    }

                    MaterialManager.MaterialWrapper shaderWrapper =
                            materialManager.getMaterialWrapper(shaderMaterialName);

                    java.util.ArrayList<Material> mergedMaterials = new java.util.ArrayList<>();
                    for (Material originalMat : originalMaterials) {
                        Material mergedMat = new Material(originalMat);
                        mergeMaterialsPropOntoMesh(mergedMat);
                        copyShaderModifiersAndUniforms(shaderMaterial, mergedMat,
                                shaderWrapper != null ? shaderWrapper.getMaterialSource() : null);
                        mergedMaterials.add(mergedMat);
                        clonedMaterialsList.add(mergedMat);
                    }

                    geometry.setMaterials(mergedMaterials);

                    // Force geometry substrate to reset
                    geometry.updateSubstrate();
                }
            }
        }

        // Recurse to children
        for (Node child : node.getChildNodes()) {
            applyShaderOverridesToNode(child);
        }
    }

    // The materials a child mesh had before any merge. Material setters run later on the renderer
    // thread while a copy is made at once, so a copy of a material merged moments ago misses the
    // merge; the overrides copy these instead and merge the materials prop onto the copy themselves.
    protected List<Material> meshOwnMaterials(Node node, Geometry geometry) {
        return geometry.getMaterials();
    }

    // Merges the materials prop onto a copy of a child mesh's own material, for nodes that merge
    // it onto their meshes.
    protected void mergeMaterialsPropOntoMesh(Material copy) {
    }

    private void restoreChildNodeMaterials(Node node) {
        // Recursively restore original materials for all child nodes
        for (Node child : node.getChildNodes()) {
            Geometry geometry = child.getGeometry();
            if (geometry != null && mChildNodeOriginalMaterials != null) {
                List<Material> originalMaterials = mChildNodeOriginalMaterials.get(child);
                if (originalMaterials != null) {
                    geometry.setMaterials(originalMaterials);
                    geometry.updateSubstrate();
                    Log.d(TAG, "Restored " + originalMaterials.size() + " original materials for child node");
                }
            }
            // Recurse to grandchildren
            restoreChildNodeMaterials(child);
        }
    }

    protected void copyShaderModifiersAndUniforms(Material source, Material dest, ReadableMap authored) {
        // Copy shader modifiers and uniforms from source (shader override material)
        // to destination (cloned original material that already has textures)
        Log.d(TAG, "=== copyShaderModifiersAndUniforms START ===");
        Log.d(TAG, "Source material name: " + (source != null ? source.getName() : "null"));
        Log.d(TAG, "Dest material name: " + (dest != null ? dest.getName() : "null"));

        // CRITICAL: Copy lighting model from shader override to override PBR
        // This allows "Constant" lighting to override the VRX model's "PhysicallyBased" lighting
        if (source.getLightingModel() != null) {
            Log.d(TAG, "Setting lighting model: " + source.getLightingModel());
            dest.setLightingModel(source.getLightingModel());
        }

        copyAuthoredMaterialProperties(source, dest, authored);

        // NOTE: We DON'T clear existing shader modifiers because:
        // 1. We always start from a fresh copy of original materials (which have skinning modifiers)
        // 2. Clearing would remove critical system modifiers like skinning
        // 3. No accumulation occurs since each shader change starts from stored originals
        // dest.removeAllShaderModifiers(); // ← REMOVED to preserve skinning modifiers

        Log.d(TAG, "Calling copyShaderModifiers...");
        dest.copyShaderModifiers(source);
        Log.d(TAG, "=== copyShaderModifiersAndUniforms END ===");
    }

    // Copies onto `dest` the properties `authored` names, and only those. A Material
    // reports a white diffuse and a 0.5 roughness whether or not anyone set them, so
    // copying them all would white out a textured model; the dictionary the override
    // was registered from is the only record of what the author asked for. That is why
    // this merge used to carry nothing but the lighting model, and why a diffuseColor
    // reached no model on either platform. VRTNode.mm holds the same rule for iOS.
    //
    // A texture goes across natively: MaterialManager disposes the Java Texture handle as
    // soon as it has built the material, so the source's getters hand back a Texture whose
    // native ref is zero.
    private void copyAuthoredMaterialProperties(Material source, Material dest, ReadableMap authored) {
        if (authored == null) {
            return;
        }
        ReadableMapKeySetIterator iter = authored.keySetIterator();
        while (iter.hasNextKey()) {
            String key = iter.nextKey();
            if ("shininess".equalsIgnoreCase(key)) {
                dest.setShininess(source.getShininess());
            } else if ("blendMode".equalsIgnoreCase(key)) {
                dest.setBlendMode(source.getBlendMode());
            } else if ("transparencyMode".equalsIgnoreCase(key)) {
                dest.setTransparencyMode(source.getTransparencyMode());
            } else if ("cullMode".equalsIgnoreCase(key)) {
                dest.setCullMode(source.getCullMode());
            } else if ("writesToDepthBuffer".equalsIgnoreCase(key)) {
                dest.setWritesToDepthBuffer(source.getWritesToDepthBuffer());
            } else if ("readsFromDepthBuffer".equalsIgnoreCase(key)) {
                dest.setReadsFromDepthBuffer(source.getReadsFromDepthBuffer());
            } else if ("bloomThreshold".equalsIgnoreCase(key)) {
                dest.setBloomThreshold(source.getBloomThreshold());
            } else if ("alpha".equalsIgnoreCase(key)) {
                dest.setTransparency(source.getTransparency());
                if (source.getTransparency() < 1.0f) {
                    // MaterialManager turns depth writing off for a translucent material,
                    // and with no writesToDepthBuffer key nothing else would carry that.
                    dest.setWritesToDepthBuffer(source.getWritesToDepthBuffer());
                }
            } else if ("chromaKeyFilteringColor".equalsIgnoreCase(key)) {
                dest.setChromaKeyFilteringColor(source.getChromaKeyFilteringColor());
                dest.setChromaKeyFilteringEnabled(source.isChromaKeyFilteringEnabled());
            } else {
                // Everything left names a visual facet — diffuse, specular, normal,
                // reflective, emission, multiply, ambient occlusion, self illumination,
                // roughness, metalness. virocore resolves the name and moves that one
                // facet, so this side does not enumerate them: a key it did not know
                // used to be dropped, which is how specularColor and emissionColor
                // reached the iPhone and not the Android.
                //
                // Every other key is named for the facet it writes, but roughness and
                // metalness take either a number or a texture source and MaterialManager
                // writes whichever it was handed.
                boolean writesTexture = key.endsWith("texture") || key.endsWith("Texture");
                if ("roughness".equalsIgnoreCase(key) || "metalness".equalsIgnoreCase(key)) {
                    writesTexture = authored.getType(key) != ReadableType.Number;
                }
                dest.copyProperty(source, key, writesTexture);
            }
        }
    }

    public void updateShaderOverrideUniforms() {
        if (mShaderOverrideMap == null || mShaderOverrideMap.isEmpty()) {
            return;
        }

        for (String shaderMaterialName : mShaderOverrideMap.keySet()) {
            updateShaderOverrideUniformsForMaterial(shaderMaterialName);
        }
    }

    private void updateShaderOverrideUniformsForMaterial(String materialName) {
        if (mShaderOverrideMap == null || !mShaderOverrideMap.containsKey(materialName)) {
            return;
        }

        MaterialManager materialManager = getReactContext().getNativeModule(MaterialManager.class);
        Material shaderMaterial = materialManager.getMaterial(materialName);
        if (shaderMaterial == null) {
            return;
        }

        java.util.ArrayList<Material> clonedMaterialsList = mShaderOverrideMap.get(materialName);
        if (clonedMaterialsList == null) {
            return;
        }

        // Copy all uniforms from source material to cloned materials
        for (Material clonedMaterial : clonedMaterialsList) {
            clonedMaterial.copyShaderUniforms(shaderMaterial);
        }

        Log.d(TAG, "Updated shader override uniforms for material: " + materialName +
                   ", propagated to " + clonedMaterialsList.size() + " cloned materials");
    }

    public static void updateShaderOverridesForMaterial(String materialName) {
        // Update all nodes that have shader overrides with this material
        for (WeakReference<VRTNode> nodeRef : sShaderOverrideNodesRegistry.values()) {
            VRTNode node = nodeRef.get();
            if (node != null && node.mShaderOverrides != null &&
                node.mShaderOverrides.contains(materialName)) {
                node.updateShaderOverrideUniformsForMaterial(materialName);
            }
        }
    }

    /**
     * Update a specific uniform on shader overrides (efficient for real-time animation).
     */
    public static void updateShaderOverrideUniform(String materialName, String uniformName,
                                                   String uniformType, Object value) {
        if (DEBUG_SHADER_UNIFORM) { Log.d(TAG, "updateShaderOverrideUniform: " + materialName + "." + uniformName + " = " + value); }

        int totalUpdated = 0;
        int totalNodesInRegistry = 0;
        int totalNodesWithMaterial = 0;

        // Clean up stale references while iterating (prevent memory leak)
        sShaderOverrideNodesRegistry.values().removeIf(ref -> ref.get() == null);

        // Directly update the uniform on all cloned materials
        for (WeakReference<VRTNode> nodeRef : sShaderOverrideNodesRegistry.values()) {
            VRTNode node = nodeRef.get();
            if (node == null) {
                continue; // Node was garbage collected
            }

            totalNodesInRegistry++;

            if (node.mShaderOverrides == null || !node.mShaderOverrides.contains(materialName)) {
                if (node.mShaderOverrides != null) {
                    if (DEBUG_SHADER_UNIFORM) { Log.d(TAG, "  Node has overrides " + node.mShaderOverrides + " but not " + materialName); }
                }
                continue;
            }

            totalNodesWithMaterial++;

            if (node.mShaderOverrideMap == null || !node.mShaderOverrideMap.containsKey(materialName)) {
                if (DEBUG_SHADER_UNIFORM) { Log.d(TAG, "  Node has material in list but not in map! map=" +
                      (node.mShaderOverrideMap == null ? "null" : node.mShaderOverrideMap.keySet())); }
                continue;
            }

            java.util.ArrayList<Material> clonedMaterialsList = node.mShaderOverrideMap.get(materialName);
            if (clonedMaterialsList == null) {
                continue;
            }

            // Update only this specific uniform on each cloned material
            for (Material clonedMaterial : clonedMaterialsList) {
                if ("float".equalsIgnoreCase(uniformType)) {
                    clonedMaterial.setShaderUniform(uniformName, (Float) value);
                    totalUpdated++;
                } else if ("vec2".equalsIgnoreCase(uniformType)) {
                    float[] vec = (float[]) value;
                    clonedMaterial.setShaderUniform(uniformName, vec[0], vec[1]);
                    totalUpdated++;
                } else if ("vec3".equalsIgnoreCase(uniformType)) {
                    float[] vec = (float[]) value;
                    clonedMaterial.setShaderUniform(uniformName, vec[0], vec[1], vec[2]);
                    totalUpdated++;
                } else if ("vec4".equalsIgnoreCase(uniformType)) {
                    float[] vec = (float[]) value;
                    clonedMaterial.setShaderUniform(uniformName, vec[0], vec[1], vec[2], vec[3]);
                    totalUpdated++;
                } else if ("mat4".equalsIgnoreCase(uniformType)) {
                    clonedMaterial.setShaderUniform(uniformName, (float[]) value);
                    totalUpdated++;
                } else if ("sampler2D".equalsIgnoreCase(uniformType)) {
                    clonedMaterial.setShaderUniform(uniformName, (Texture) value);
                    totalUpdated++;
                }
            }
        }

        if (totalUpdated > 0) {
            if (DEBUG_SHADER_UNIFORM) { Log.d(TAG, "Updated uniform '" + uniformName + "' on " + totalUpdated + " cloned materials for " + materialName +
                  " (registry=" + totalNodesInRegistry + ", withMaterial=" + totalNodesWithMaterial + ")"); }
        } else {
            if (DEBUG_SHADER_UNIFORM) { Log.d(TAG, "NO materials found for " + materialName + "." + uniformName +
                  " (registry=" + totalNodesInRegistry + ", withMaterial=" + totalNodesWithMaterial + ")"); }
        }
    }

    public void setViroContext(ViroContext context) {
        super.setViroContext(context);
        // CCheck if this material has video materials. Reset the materials if we do.
        if (mMaterials != null) {
            boolean materialsChanged = false;
            ArrayList<Material> nativeMaterials = new ArrayList<>();
            MaterialManager materialManager = getReactContext().getNativeModule(MaterialManager.class);
            for (int i = 0; i < mMaterials.size(); i++) {
                String materialName = mMaterials.get(i).getName();
                Material nativeMaterial = materialManager.getMaterial(materialName);
                if (materialManager.isVideoMaterial(materialName)) {
                    MaterialManager.MaterialWrapper materialWrapper = materialManager.getMaterialWrapper(materialName);
                    if (materialWrapper.getVideoTexture() == null) {
                        // Recreate the material with the proper context.
                            VideoTexture videoTexture = new VideoTexture(context, materialWrapper.getVideoTextureURI());
                            materialWrapper.recreate(videoTexture);
                            nativeMaterial = materialWrapper.getNativeMaterial();
                            materialsChanged = true;
                    } else if (mMaterials.get(i) != nativeMaterial) {
                        // Another node recreated this material with its video, disposing the one
                        // this node was given before it had a context.
                        materialsChanged = true;
                    }
                }

                if (nativeMaterial == null) {
                    throw new IllegalArgumentException("Material [" + materialName + "] not found. Did you create it?");
                }

                nativeMaterials.add(nativeMaterial);
            }

            if (materialsChanged) {
                setMaterials(nativeMaterials);
            }
        }

        if (hasPhysicsBody) {
            if (mPhysicsDelegate != null) {
                mNodeJni.getPhysicsBody().setCollisionListener(mPhysicsDelegate);
            } else {
                mNodeJni.getPhysicsBody().setCollisionListener(null);
            }
        }
    }

    protected void setTransformBehaviors(String[] transformBehaviors) {
        if (isTornDown()) {
            return;
        }

        EnumSet<Node.TransformBehavior> behaviors = EnumSet.noneOf(Node.TransformBehavior.class);
        for (int i = 0; i < transformBehaviors.length; i++) {
            Node.TransformBehavior behavior = null;
            if (transformBehaviors[i].equalsIgnoreCase("billboard")) {
                behavior = Node.TransformBehavior.BILLBOARD;
            }
            else if (transformBehaviors[i].equalsIgnoreCase("billboardX")) {
                behavior = Node.TransformBehavior.BILLBOARD_X;
            }
            else if (transformBehaviors[i].equalsIgnoreCase("billboardY")) {
                behavior = Node.TransformBehavior.BILLBOARD_Y;
            }
            else {
                throw new IllegalArgumentException("Received unknown transform behavior [" + transformBehaviors[i] + "]");
            }
            behaviors.add(behavior);
        }
        mNodeJni.setTransformBehaviors(behaviors);
    }

    protected float[] get2DPosition() {
        float[] arr = {getLeft() + getPivotX(), getTop() + getPivotY()};
        return arr;
    }

    protected float[] get2DSize() {
        float[] arr = {getRight() - getLeft(), getBottom() - getTop()};
        return arr;
    }

    protected void store2DBounds() {
        mOldLeft = getLeft();
        mOldTop = getTop();
        mOldRight = getRight();
        mOldBottom = getBottom();
    }

    protected void restore2DBounds() {
        setLeft(mOldLeft);
        setTop(mOldTop);
        setRight(mOldRight);
        setBottom(mOldBottom);
    }

    protected void setCanHover(boolean canHover){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_HOVER, canHover);
    }

    protected void setCanClick(boolean canClick){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_CLICK, canClick);
    }

    protected void setCanTouch(boolean canTouch){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_TOUCH, canTouch);
    }

    protected void setCanScroll(boolean canScroll){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_SCROLL, canScroll);
    }

    protected void setCanSwipe(boolean canSwipe){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_SWIPE, canSwipe);
    }

    protected void setCanDrag(boolean canDrag){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_DRAG, canDrag);
    }

    protected void setCanFuse(boolean canFuse){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_FUSE, canFuse);
    }

    protected void setCanPinch(boolean canPinch){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_PINCH, canPinch);
    }

    protected void setCanRotate(boolean canRotate){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_ROTATE, canRotate);
    }

    protected void setCanCameraHitTest(boolean canCameraHitTest){
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_CAMERA_AR_HIT_TEST, canCameraHitTest);
    }

    protected void setTimeToFuse(float durationInMillis){
        mEventDelegateJni.setTimeToFuse(durationInMillis);
    }

    public void setDragType(String dragType) {
        if (isTornDown()) {
            return;
        }

        mNodeJni.setDragType(Node.DragType.valueFromString(dragType));
    }

    public void setDragPlane(ReadableMap map) {
        if (isTornDown()) {
            return;
        }

        if (map.hasKey("planePoint") && map.hasKey("planeNormal")) {
            ReadableArray planePointArr = map.getArray("planePoint");
            ReadableArray planeNormalArr = map.getArray("planeNormal");
            mNodeJni.setDragPlanePoint(new Vector(
                    planePointArr.getDouble(0), planePointArr.getDouble(1), planePointArr.getDouble(2)));
            mNodeJni.setDragPlaneNormal(new Vector(
                    planeNormalArr.getDouble(0), planeNormalArr.getDouble(1), planeNormalArr.getDouble(2)));
        }

        if (map.hasKey("maxDistance")) {
            mNodeJni.setDragMaxDistance((float) map.getDouble("maxDistance"));
        }

    }

    public void setPhysicsBody(ReadableMap map) {
        // If un-setting the physicsBody, clear it from the node.
        if (map == null) {
            clearPhysicsBody();
            mPhysicsMap = map;
            return;
        }

        // Else update the current physicsBody with the new properties, recreating
        // the body if needed.
        recreatePhysicsBodyIfNeeded(map);
        updatePhysicsBodyProperties(map);
        applyForcesOnBody(map);

        // Finally save a copy of the last known set physics properties.
        mPhysicsMap = map;
    }

    public void setCanCollide(boolean canCollide) {
        if (canCollide && mPhysicsDelegate == null) {
            mPhysicsDelegate = new PhysicsBodyDelegate(this);
        } else if (!canCollide) {
            mPhysicsDelegate = null;
        }

        if (!hasPhysicsBody){
            return;
        }

        if (mPhysicsDelegate != null){
            mNodeJni.getPhysicsBody().setCollisionListener(mPhysicsDelegate);
        } else {
            mNodeJni.getPhysicsBody().setCollisionListener(null);
        }
    }

    public void setViroTag(String tag){
        mNodeJni.setTag(tag);
    }

    private void recreatePhysicsBodyIfNeeded(ReadableMap map){
        float mass = 0;
        if (map.hasKey("mass")){
            mass = (float) map.getDouble("mass");
        }

        // Determine if the physics body type has changed
        String bodyTypeProp = map.getString("type");
        String bodyTypeCurrent = (mPhysicsMap != null && mPhysicsMap.hasKey("type")) ?
                mPhysicsMap.getString("type") : null;
        boolean hasBodyTypeChanged = bodyTypeProp != bodyTypeCurrent;
        if (bodyTypeProp != null){
            hasBodyTypeChanged = !bodyTypeProp.equals(bodyTypeCurrent);
        }

        String bodyTypeError = PhysicsBody.checkIsValidBodyType(bodyTypeProp, mass);
        if (bodyTypeError != null){
            throw new JSApplicationCausedNativeException(bodyTypeError);
        }

        PhysicsBody.RigidBodyType rigidBodyType;
        if (bodyTypeProp.equalsIgnoreCase("Dynamic")) {
            rigidBodyType = PhysicsBody.RigidBodyType.DYNAMIC;
        }
        else if (bodyTypeProp.equalsIgnoreCase("Static")) {
            rigidBodyType = PhysicsBody.RigidBodyType.STATIC;
        }
        else if (bodyTypeProp.equalsIgnoreCase("Kinematic")) {
            rigidBodyType = PhysicsBody.RigidBodyType.KINEMATIC;
        }
        else {
            throw new JSApplicationCausedNativeException("Invalid physics body type [" + bodyTypeProp + "]");
        }

        // Determine if the physics shape has changed
        ReadableMap shapeTypeProp = map.hasKey("shape") ? map.getMap("shape") : null;
        ReadableMap shapeTypeCurrent = (mPhysicsMap != null && mPhysicsMap.hasKey("shape")) ?
                mPhysicsMap.getMap("shape") : null;
        boolean hasShapeChanged = shapeTypeProp != shapeTypeCurrent;
        if (shapeTypeProp != null){
            hasShapeChanged = !shapeTypeProp.equals(shapeTypeCurrent);
        }

        // Create or update the VROPhysicsBody only if needed
        if (!hasPhysicsBody || hasBodyTypeChanged || hasShapeChanged){
            String propShapeType = null;
            float params[] = {};
            PhysicsShape shape = null;

            // Recreate a physics shape with the latest properties by grabbing
            // the current shapeType (required in JS if providing a physics shape)
            if (shapeTypeProp != null) {
                propShapeType = shapeTypeProp.getString("type");
                if (propShapeType.equalsIgnoreCase("compound")) {
                    // A compound's parts are what reaches the renderer, so they
                    // are what is checked; its params key means nothing.
                    params = flattenCompoundShapeChildren(
                            shapeTypeProp.hasKey("children") ? shapeTypeProp.getArray("children") : null);
                } else if (shapeTypeProp.hasKey("params")) {
                    ReadableArray readableParams = shapeTypeProp.getArray("params");
                    params = new float[readableParams.size()];
                    for (int i = 0; i < readableParams.size(); i++) {
                        params[i] = (float) readableParams.getDouble(i);
                    }
                }

                String error = PhysicsBody.checkIsValidShapeType(propShapeType, params);
                if (error != null){
                    throw new JSApplicationCausedNativeException(error);
                }

                if (propShapeType.equalsIgnoreCase("sphere")) {
                    shape = new PhysicsShapeSphere(params[0]);
                }
                else if (propShapeType.equalsIgnoreCase("box")) {
                    shape = new PhysicsShapeBox(params[0], params[1], params[2]);
                }
                else if (propShapeType.equalsIgnoreCase("compound")) {
                    shape = params.length > 0 ? new CompoundPhysicsShape(params)
                                              : new PhysicsShapeAutoCompound();
                }
                else {
                    throw new JSApplicationCausedNativeException("Invalid shape type [" + propShapeType + "]");
                }
            }

            if (!hasPhysicsBody || hasBodyTypeChanged){
                clearPhysicsBody();
                createPhysicsBody(rigidBodyType, mass, shape);
            } else {
                mNodeJni.getPhysicsBody().setShape(shape);
            }
        }
    }

    /*
     Flattens a compound shape's parts into the float list the renderer takes for
     a shape, laid out as VROPhysicsShape::kCompoundChildStride describes. A
     part's rotation is not carried, which is also what the editor simulates.
     */
    private float[] flattenCompoundShapeChildren(ReadableArray children) {
        if (children == null) {
            return new float[0];
        }

        List<Float> params = new ArrayList<>();
        for (int i = 0; i < children.size(); i++) {
            ReadableMap child = children.getMap(i);
            String childType = child.hasKey("type") ? child.getString("type") : null;
            ReadableArray childParams = child.hasKey("params") ? child.getArray("params") : null;
            ReadableArray childPosition = child.hasKey("position") ? child.getArray("position") : null;

            boolean isSphere = "sphere".equalsIgnoreCase(childType);
            if (childParams == null || childParams.size() < (isSphere ? 1 : 3)
                    || childPosition == null || childPosition.size() < 3) {
                ViroLog.warn(TAG, "Ignoring a compound physics shape part with missing dimensions or position");
                continue;
            }

            params.add(isSphere ? 1f : 0f);
            params.add((float) childParams.getDouble(0));
            params.add(isSphere ? 0f : (float) childParams.getDouble(1));
            params.add(isSphere ? 0f : (float) childParams.getDouble(2));
            for (int j = 0; j < 3; j++) {
                params.add((float) childPosition.getDouble(j));
            }
        }

        float[] flattened = new float[params.size()];
        for (int i = 0; i < params.size(); i++) {
            flattened[i] = params.get(i);
        }
        return flattened;
    }

    /*
     Compares two vectors by value. ReadableArray does not define equality, so
     comparing the objects only ever answers whether it is the same instance.
     */
    private static boolean isSameVector(ReadableArray a, ReadableArray b) {
        if (a == null || b == null) {
            return a == b;
        }
        if (a.size() != b.size()) {
            return false;
        }
        for (int i = 0; i < a.size(); i++) {
            if (a.getDouble(i) != b.getDouble(i)) {
                return false;
            }
        }
        return true;
    }

    /*
     The parts of a compound reach the renderer through the shape params, which
     is the only thing a PhysicsShape carries.
     */
    private static class CompoundPhysicsShape implements PhysicsShape {
        private final float[] mParams;

        CompoundPhysicsShape(float[] params) {
            mParams = params;
        }

        @Override
        public String getType() {
            return "Compound";
        }

        @Override
        public float[] getParams() {
            return mParams;
        }
    }

    private void updatePhysicsBodyProperties(ReadableMap map){
        if (map.hasKey("mass")) {
            float mass = (float)map.getDouble("mass");
            String bodyType = map.getString("type");
            String bodyTypeError = PhysicsBody.checkIsValidBodyType(bodyType, mass);
            if (bodyTypeError != null){
                throw new JSApplicationCausedNativeException(bodyTypeError);
            }
            mNodeJni.getPhysicsBody().setMass(mass);
        }

        if (map.hasKey("inertia")){
            ReadableArray paramsArray = map.getArray("inertia");
            float inertiaArray[] = new float[paramsArray.size()];
            for (int i = 0; i < paramsArray.size(); i ++){
                inertiaArray[i] = (float) paramsArray.getDouble(i);
            }

            if (inertiaArray.length != 3){
                throw new JSApplicationCausedNativeException("Incorrect parameters " +
                        "provided for inertia, expected: [x, y, z]!");
            }

            mNodeJni.getPhysicsBody().setMomentOfInertia(new Vector(inertiaArray));
        }

        if (map.hasKey("friction")) {
            mNodeJni.getPhysicsBody().setFriction((float)map.getDouble("friction"));
        }

        if (map.hasKey("restitution")) {
            mNodeJni.getPhysicsBody().setRestitution((float)map.getDouble("restitution"));
        }

        if (map.hasKey("enabled")) {
            mPhysicsEnabled = map.getBoolean("enabled");
        } else {
            mPhysicsEnabled = true;
        }
        mNodeJni.getPhysicsBody().setEnabled(shouldAppear() && mPhysicsEnabled);

        if (map.hasKey("useGravity")) {
            String bodyType = map.getString("type");
            if (!bodyType.equalsIgnoreCase("dynamic")){
                ViroLog.warn(TAG,"Attempted to set useGravity for non-dynamic phsyics bodies.");
            } else {
                mNodeJni.getPhysicsBody().setUseGravity(map.getBoolean("useGravity"));
            }
        }

        // A launch, applied once by the next physics step and then cleared, where
        // the constant velocity below is reasserted every frame. Sent only when
        // it changes, since this runs on every physics prop write.
        if (map.hasKey("instantVelocity")) {
            ReadableArray instantVelocity = map.getArray("instantVelocity");
            if (instantVelocity.size() != 3) {
                throw new JSApplicationCausedNativeException("Incorrect parameters " +
                        "provided for instantVelocity, expected: [x, y, z]!");
            }

            ReadableArray currentInstantVelocity =
                    (mPhysicsMap != null && mPhysicsMap.hasKey("instantVelocity"))
                            ? mPhysicsMap.getArray("instantVelocity") : null;
            if (!isSameVector(instantVelocity, currentInstantVelocity)) {
                float instantArray[] = new float[instantVelocity.size()];
                for (int i = 0; i < instantVelocity.size(); i ++){
                    instantArray[i] = (float) instantVelocity.getDouble(i);
                }
                mNodeJni.getPhysicsBody().setVelocity(new Vector(instantArray), false);
            }
        }

        if (map.hasKey("velocity")) {
            ReadableArray paramsArray = map.getArray("velocity");
            float velocityArray[] = new float[paramsArray.size()];
            for (int i = 0; i < paramsArray.size(); i ++){
                velocityArray[i] = (float) paramsArray.getDouble(i);
            }

            if (velocityArray.length != 3){
                throw new JSApplicationCausedNativeException("Incorrect parameters " +
                        "provided for velocity, expected: [x, y, z]!");
            }

            mNodeJni.getPhysicsBody().setVelocity(new Vector(velocityArray), true);
        } else {
            mNodeJni.getPhysicsBody().setVelocity(new Vector(0, 0, 0), true);
        }
    }

    private void applyForcesOnBody(ReadableMap map){
        // Determine if the applied torque has changed
        ReadableArray torqueProp = map.hasKey("torque") ? map.getArray("torque") : null;
        boolean currentMapHasTorque = mPhysicsMap != null && mPhysicsMap.hasKey("torque");
        ReadableArray currentTorque = currentMapHasTorque ? mPhysicsMap.getArray("torque") : null;
        boolean hasTorqueChanged = torqueProp != currentTorque;
        if (torqueProp != null){
            hasTorqueChanged = !torqueProp.equals(currentTorque);
        }

        // Determine if the applied force has changed
        ArrayList<ReadableMap> forcesListProp = getForcesFromReactMap(map);
        ArrayList<ReadableMap> forcesListCurrent = getForcesFromReactMap(mPhysicsMap);
        boolean hasForceChanged = !forcesListProp.equals(forcesListCurrent);

        // If nothing has changed, return
        if (!hasForceChanged && !hasTorqueChanged){
            return;
        }

        mNodeJni.getPhysicsBody().clearForce();

        // Apply Torque
        if (map.hasKey("torque")){
            ReadableArray paramsArray = map.getArray("torque");
            float torqueArray[] = new float[paramsArray.size()];
            for (int i = 0; i < paramsArray.size(); i ++){
                torqueArray[i] = (float) paramsArray.getDouble(i);
            }

            if (torqueArray.length != 3){
                throw new JSApplicationCausedNativeException("Incorrect parameters " +
                        "provided for torque, expected: [x, y, z]!");
            }

            mNodeJni.getPhysicsBody().applyTorque(new Vector(torqueArray));
        }

        // Apply force
        for (ReadableMap forceMap : forcesListProp){
            float forceArray[];
            if (forceMap.hasKey("value")){
                ReadableArray paramsArray = forceMap.getArray("value");
                forceArray = new float[paramsArray.size()];
                for (int i = 0; i < paramsArray.size(); i ++){
                    forceArray[i] = (float) paramsArray.getDouble(i);
                }

                if (forceArray.length != 3){
                    throw new JSApplicationCausedNativeException("Incorrect parameters " +
                            "provided for force's value, expected: [x, y, z]!");
                }
            } else {
                throw new JSApplicationCausedNativeException("Incorrect parameters: missing" +
                        " value of format [x, y, z] for force!");
            }

            float positionArray[];
            if (forceMap.hasKey("position")){
                ReadableArray paramsArray = forceMap.getArray("position");
                positionArray = new float[paramsArray.size()];
                for (int i = 0; i < paramsArray.size(); i ++){
                    positionArray[i] = (float) paramsArray.getDouble(i);
                }

                if (positionArray.length != 3){
                    throw new JSApplicationCausedNativeException("Incorrect parameters " +
                            "provided for force's position, expected: [x, y, z]!");
                }
            } else {
                // Fallback to a central force if no position is provided
                positionArray = new float[]{0,0,0};
            }

            mNodeJni.getPhysicsBody().applyForce(new Vector(forceArray), new Vector(positionArray));
        }
    }

    // Parse, check and return a list of valid force props from a given Readable map.
    private ArrayList<ReadableMap> getForcesFromReactMap(ReadableMap map){
        ArrayList<ReadableMap> maps = new ArrayList<ReadableMap>();
        if (map != null && map.hasKey("force")){
            ReadableType type = map.getType("force");
            if (type.equals(ReadableType.Array)){
                ReadableArray reactForceArray = map.getArray("force");
                for (int i =0; i < reactForceArray.size(); i ++){
                    maps.add(reactForceArray.getMap(i));
                }
            } else if (type.equals(ReadableType.Map)){
                maps.add(map.getMap("force"));
            } else if (!type.equals(ReadableType.Null)) {
                throw new IllegalViewOperationException("Invalid force format!");
            }
        }
        return maps;
    }

    private void createPhysicsBody(PhysicsBody.RigidBodyType bodyType, float mass, PhysicsShape shape){
        mNodeJni.initPhysicsBody(bodyType, mass, shape);
        if (mViroContext != null) {
            if (mPhysicsDelegate != null) {
                mNodeJni.getPhysicsBody().setCollisionListener(mPhysicsDelegate);
            } else {
                mNodeJni.getPhysicsBody().setCollisionListener(null);
            }
        }
        hasPhysicsBody = true;
    }

    private void clearPhysicsBody(){
        if (mNodeJni.getPhysicsBody() != null && mPhysicsDelegate != null) {
            mNodeJni.getPhysicsBody().setCollisionListener(null);
        }

        mNodeJni.clearPhysicsBody();
        hasPhysicsBody = false;
    }

    @Override
    public void setScene(VRTScene scene) {
        super.setScene(scene);
    }

    public void applyImpulse(float[] force, float[] position){
        if (!hasPhysicsBody){
            ViroLog.error(TAG, "Attempted to set an impulse force on a non-physics node");
            return;
        }
        mNodeJni.getPhysicsBody().applyImpulse(new Vector(force), new Vector(position));
    }

    public void applyTorqueImpulse(float[] torque){
        if (!hasPhysicsBody){
            ViroLog.error(TAG, "Attempted to set an impulse force on a non-physics node");
            return;
        }
        mNodeJni.getPhysicsBody().applyTorqueImpulse(new Vector(torque));
    }

    public void setVelocity(float[] velocity, boolean isConstant){
        if (!hasPhysicsBody){
            ViroLog.error(TAG, "Attempted to set a velocity on a non-physics node");
            return;
        }

        mNodeJni.getPhysicsBody().setVelocity(new Vector(velocity), isConstant);
    }

    protected class PhysicsBodyDelegate implements PhysicsBody.CollisionListener {
        private WeakReference<VRTComponent> weakComponent;
        public PhysicsBodyDelegate(VRTComponent component){
            weakComponent = new WeakReference<VRTComponent>(component);
        }

        @Override
        public void onCollided(String collidedTag, Vector collidedPoint, Vector collidedNormal) {
            VRTComponent node = weakComponent.get();
            if (node == null){
                return;
            }

            WritableArray points = Arguments.createArray();
            points.pushDouble(collidedPoint.x);
            points.pushDouble(collidedPoint.y);
            points.pushDouble(collidedPoint.z);

            WritableArray normals = Arguments.createArray();
            normals.pushDouble(collidedNormal.x);
            normals.pushDouble(collidedNormal.y);
            normals.pushDouble(collidedNormal.z);

            WritableMap event = Arguments.createMap();
            event.putString("viroTag", collidedTag);
            event.putArray("collidedPoint", points);
            event.putArray("collidedNormal", normals);

            ViroEventEmitter.emit(node.getReactContext(), node.getId(),
                    ViroEvents.ON_COLLIDED, event);
        }
    }

    public void setOnNativeTransformDelegate(boolean hasDelegate){
        if (hasDelegate){
            mTransformDelegate = new NodeTransformDelegate(this);
            mNodeJni.setTransformListener(mTransformDelegate, TRANSFORM_DELEGATE_DISTANCE_FILTER);
        } else {
            mTransformDelegate = null;
            mNodeJni.removeTransformListener();
        }
    }

    protected class NodeTransformDelegate implements Node.TransformListener {
        private WeakReference<VRTComponent> weakComponent;
        public NodeTransformDelegate(VRTComponent component){
            weakComponent = new WeakReference<VRTComponent>(component);
        }

        @Override
        public void onPositionUpdate(Vector pos) {
            VRTComponent node = weakComponent.get();
            if (node == null){
                return;
            }

            WritableArray position = Arguments.createArray();
            position.pushDouble(pos.x);
            position.pushDouble(pos.y);
            position.pushDouble(pos.z);

            WritableMap event = Arguments.createMap();
            event.putArray("position", position);

            ViroEventEmitter.emit(node.getReactContext(), node.getId(),
                    ViroEvents.ON_TRANSFORM_DELEGATE, event);
        }
    }
}
