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

package com.viromedia.bridge.component.node.control;

import android.net.Uri;

import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReadableMap;
import com.viromedia.bridge.module.MaterialManager;
import com.viromedia.bridge.utility.ViroEventEmitter;
import com.viro.core.AsyncObject3DListener;
import com.viro.core.Geometry;
import com.viro.core.ViroContext;
import com.viro.core.internal.ExecutableAnimation;
import com.viro.core.Material;
import com.viro.core.Node;
import com.viro.core.Object3D;
import com.viromedia.bridge.utility.ViroEvents;
import com.viromedia.bridge.utility.Helper;
import com.viromedia.bridge.utility.ViroLog;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import android.util.Pair;

public class VRT3DObject extends VRTControl {
    private static final String TAG = ViroLog.getTag(VRT3DObject.class);

    private static class Object3dAnimation extends NodeAnimation {
        private WeakReference<Node> mNodeWeak;

        public Object3dAnimation(ReactContext context, VRT3DObject parent) {
           super(context, parent);
            mNodeWeak =  new WeakReference<Node>(parent.getNodeJni());
        }

        @Override
        public ExecutableAnimation loadAnimation() {
            Set<String> animationKeys = null;
            if (mNodeWeak.get() != null) {
                animationKeys =  mNodeWeak.get().getAnimationKeys();
            }

            if (mNodeWeak == null || animationKeys.isEmpty()) {
                return super.loadAnimation();
            }

            if (mAnimationName != null) {
                if (animationKeys.contains(mAnimationName) && mNodeWeak.get() != null) {
                    return new ExecutableAnimation(mNodeWeak.get(), mAnimationName);
                }
                else {
                    return super.loadAnimation();
                }
            }
            else {
                return super.loadAnimation();
            }
        }

        // The model's own clips move the nodes inside the model, never this one.
        @Override
        protected boolean clipMovesNode() {
            Node node = mNodeWeak.get();
            if (node == null || mAnimationName == null) {
                return true;
            }
            return !node.getAnimationKeys().contains(mAnimationName);
        }
    }

    private Uri mSource;
    private List<Pair<String, Float>> mMorphTargets;
    private List<String> mResources = null;
    protected boolean mObjLoaded = false;
    private HashMap<Node, List<Material>> mChildMaterialMergeOriginals;
    private boolean mSourceChanged = false;
    private Object3D.Type mType;

    public VRT3DObject(ReactContext reactContext) {
        super(reactContext);
        mNodeAnimation = new Object3dAnimation(reactContext, this);
        mNodeAnimation.setNode(this);
    }

    @Override
    protected Node createNodeJni() {
        return new Object3D();
    }

    @Override
    public void onTearDown() {
        if (isTornDown()) {
            return;
        }
        super.onTearDown();
    }

    private Object3D getObject3D() {
        return (Object3D) getNodeJni();
    }

    public void setType(String type) {
        if (type == null || type.isEmpty()) {
            throw new IllegalArgumentException("Missing required prop [type] for Viro3DObject");
        }

        mType = Object3D.Type.fromString(type);
    }

    public void setSource(String source) {
        if (source == null || source.trim().isEmpty()) {
            throw new IllegalArgumentException("source is a required prop for Viro3DObject");
        }
        mSource = Helper.parseUri(source, mReactContext);
        mSourceChanged = true;
    }

    @Override
    protected void onAnimationPropChanged() {
        updateAnimation();
    }

    public void setResources(List<String> resources) {
        mResources = resources;
    }

    public void setMorphTargets(List<Pair<String, Float>> targets) {
        mMorphTargets = targets;
        if (!mObjLoaded || mMorphTargets == null) {
            return;
        }

        Object3D model = getObject3D();
        Set<String> keys = model.getMorphTargetKeys();
        for (Pair<String, Float> target : targets) {
            if (!keys.contains(target.first)) {
                ViroLog.warn(TAG, "Unknown MorphTarget: " + target.first + "found!");
                continue;
            }

            model.setMorphTargetWeight(target.first, target.second);
        }
    }

    @Override
    protected boolean nodeShaderPropsReachChildren() {
        return true;
    }

    @Override
    public void setMaterials(List<Material> materials) {
        if (mObjLoaded) {
            setMaterialsOnRootGeometry(materials);
            if (materials == null || materials.isEmpty()) {
                restoreChildMaterials();
            } else {
                mergeMaterialOntoChildren(materials);
            }
            // The meshes have fresh materials: the shader overrides and the node's shader props
            // go on top of these.
            reapplyMaterialLayers(true);
        }
        mMaterials = materials;
    }

    @Override
    public void setShaderOverrides(List<String> shaderOverrides) {
        boolean clearing = (shaderOverrides == null || shaderOverrides.isEmpty())
                && mShaderOverrides != null && !mShaderOverrides.isEmpty();
        super.setShaderOverrides(shaderOverrides);
        // Clearing gave each mesh its own material back; under the materials prop it takes the merge again.
        if (clearing && mObjLoaded && mMaterials != null && !mMaterials.isEmpty()) {
            mergeMaterialOntoChildren(mMaterials);
            reapplyNodeShaderProps();
        }
    }

    @Override
    protected List<Material> meshOwnMaterials(Node node, Geometry geometry) {
        List<Material> own = mChildMaterialMergeOriginals != null ? mChildMaterialMergeOriginals.get(node) : null;
        return own != null ? own : geometry.getMaterials();
    }

    @Override
    protected void mergeMaterialsPropOntoMesh(Material copy) {
        if (!mObjLoaded || mMaterials == null || mMaterials.isEmpty()) {
            return;
        }
        Material override = mMaterials.get(0);
        copyShaderModifiersAndUniforms(override, copy, authoredSource(override));
    }

    private ReadableMap authoredSource(Material material) {
        MaterialManager.MaterialWrapper wrapper = getReactContext()
                .getNativeModule(MaterialManager.class).getMaterialWrapper(material.getName());
        return wrapper != null ? wrapper.getMaterialSource() : null;
    }

    // A cleared `materials` prop gives each mesh its own materials back.
    private void restoreChildMaterials() {
        Node root = getNodeJni();
        if (root == null || isTornDown() || mChildMaterialMergeOriginals == null
                || mChildMaterialMergeOriginals.isEmpty()) {
            return;
        }
        restoreChildMaterials(root);
        mChildMaterialMergeOriginals.clear();
    }

    private void restoreChildMaterials(Node node) {
        for (Node child : node.getChildNodes()) {
            Geometry geometry = child.getGeometry();
            List<Material> originals = mChildMaterialMergeOriginals.get(child);
            if (geometry != null && originals != null) {
                geometry.setMaterials(originals);
                geometry.updateSubstrate();
            }
            restoreChildMaterials(child);
        }
    }

    // super.setMaterials replaces the root geometry's materials, but a GLB keeps its geometry
    // on child nodes, so without this merge a `materials` prop reaches nothing a model draws.
    // Each mesh keeps its own material and takes the first material's lighting model, the
    // properties its author named and its shader modifiers, as VRTNode.mm does on iOS.
    private void mergeMaterialOntoChildren(List<Material> materials) {
        Node root = getNodeJni();
        if (root == null || isTornDown() || materials == null || materials.isEmpty()) {
            return;
        }
        Material override = materials.get(0);
        ReadableMap authored = authoredSource(override);
        if (mChildMaterialMergeOriginals == null) {
            mChildMaterialMergeOriginals = new HashMap<>();
        }
        mergeMaterialOntoChildren(root, override, authored);
    }

    private void mergeMaterialOntoChildren(Node node, Material override, ReadableMap authored) {
        for (Node child : node.getChildNodes()) {
            Geometry geometry = child.getGeometry();
            if (geometry != null) {
                // Always merge onto the model's own materials, not onto an earlier merge.
                List<Material> originals = mChildMaterialMergeOriginals.get(child);
                if (originals == null) {
                    // Under shaderOverrides the mesh holds merged copies, and the model's own
                    // materials are what the overrides saved.
                    List<Material> current = mChildNodeOriginalMaterials != null
                            && mChildNodeOriginalMaterials.containsKey(child)
                            ? mChildNodeOriginalMaterials.get(child) : geometry.getMaterials();
                    if (current != null && !current.isEmpty()) {
                        originals = new ArrayList<>(current);
                        mChildMaterialMergeOriginals.put(child, originals);
                    }
                }
                if (originals != null) {
                    ArrayList<Material> merged = new ArrayList<>();
                    for (Material original : originals) {
                        Material copy = new Material(original);
                        copyShaderModifiersAndUniforms(override, copy, authored);
                        merged.add(copy);
                    }
                    geometry.setMaterials(merged);
                    geometry.updateSubstrate();
                }
            }
            mergeMaterialOntoChildren(child, override, authored);
        }
    }

    @Override
    public void setViroContext(ViroContext context) {
        super.setViroContext(context);
        onPropsSet();
    }

    @Override
    protected void onPropsSet() {
        if (mViroContext == null || mSource == null || !mSourceChanged) {
            return;
        }

        if (mType == null) {
            throw new IllegalStateException("`type` property not set on Viro3DObject.");
        }

        super.onPropsSet();

        Node nodeJni = getNodeJni();
        if (nodeJni != null && !isTornDown()){
            nodeJni.removeAllChildNodes();
            mChildMaterialMergeOriginals = null;
        }

        loadDidStart();

        final WeakReference<VRT3DObject> weakVRTRef = new WeakReference<VRT3DObject>(this);
        AsyncObject3DListener listener = new AsyncObject3DListener() {
            @Override
            public void onObject3DLoaded(Object3D object, Object3D.Type type) {
                if (isTornDown()) {
                    return;
                }

                VRT3DObject vrt3DObject = weakVRTRef.get();
                if (vrt3DObject  == null) {
                    return;
                }

                vrt3DObject.mObjLoaded = true;
                // The materials prop, then the shader overrides and the node's shader props,
                // over the loaded meshes.
                if (mMaterials != null) {
                    setMaterials(mMaterials);
                } else {
                    vrt3DObject.reapplyMaterialLayers(true);
                }

                // Set the bitmasks recursively now that the tree is loaded
                object.setLightReceivingBitMask(mLightReceivingBitMask);
                object.setShadowCastingBitMask(mShadowCastingBitMask);
                object.setIgnoreEventHandling(mIgnoreEventHandling);

                vrt3DObject.setMorphTargets(mMorphTargets);
                vrt3DObject.updateAnimation();
                vrt3DObject.loadDidEnd();
            }

            @Override
            public void onObject3DFailed(String error) {
                if (isTornDown()) {
                    return;
                }
                VRT3DObject vrt3dObject = weakVRTRef.get();
                if (vrt3dObject != null) {
                    onError(error);
                }
            }
        };

        // if the source is from resources, then pass in the resources it depends on (if any)
        String scheme = mSource.getScheme();
        if (scheme != null && scheme.equals("res")) {
            Map<String, String> resourceMap = null;
            if (mResources != null) {
                resourceMap = new HashMap<>();
                for (String resource : mResources) {
                    Uri uri = Helper.parseUri(resource, getContext());
                    resourceMap.put(resource, uri.toString());
                }
            }

            // When in release mode, the objects are packaged as resources so we use the
            // resource constructor
            getObject3D().loadModel(mViroContext, mSource.toString(), mType, listener, resourceMap);
        } else {
            // When in debug mode (not release), the objects are loaded as URLs so we use
            // the URL constructor
            getObject3D().loadModel(mViroContext, mSource, mType, listener);
        }
        mSourceChanged = false;
    }

    private void loadDidStart() {
        ViroEventEmitter.emit(mReactContext, getId(), ViroEvents.ON_LOAD_START, null);
    }

    public void loadDidEnd() {
        ViroEventEmitter.emit(mReactContext, getId(), ViroEvents.ON_LOAD_END, null);
    }

    public void updateAnimation() {
        // A playAnimation or stopAnimation command holds until the animation prop changes.
        if (mNodeAnimation.isCommandOwned()) {
            return;
        }
        /*
         If no animation name was specified, then use the first keyframe animation,
         if available.
        */
        if (mNodeAnimation.getAnimationName() == null || mNodeAnimation.getAnimationName().length() == 0) {
            Set<String> animationKeys = getNodeJni().getAnimationKeys();
            if (!animationKeys.isEmpty()) {
                mNodeAnimation.setAnimationName(animationKeys.iterator().next());
            }
        }

        mNodeAnimation.updateAnimation();
    }

}
