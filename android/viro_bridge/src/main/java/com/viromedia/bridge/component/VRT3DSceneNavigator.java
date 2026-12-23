//  Copyright © 2018 Viro Media. All rights reserved.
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

package com.viromedia.bridge.component;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import androidx.localbroadcastmanager.content.LocalBroadcastManager;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableMap;
import com.viromedia.bridge.utility.ViroEventEmitter;
import com.viro.core.RendererConfiguration;
import com.viro.core.ViroContext;

import com.viro.core.ViroView;
import com.viro.core.Vector;
import com.viro.core.ViroViewScene;
import com.viromedia.bridge.ReactViroPackage;
import com.viromedia.bridge.component.node.VRTScene;
import com.viromedia.bridge.module.MaterialManager;
import com.viromedia.bridge.module.RVStudioWatermarkState;
import com.viromedia.bridge.utility.ViroEvents;
import com.viromedia.bridge.module.PerfMonitor;
import com.viromedia.bridge.utility.ViroLog;

import java.lang.ref.WeakReference;
import java.util.ArrayList;

/**
 * VRT3DSceneNavigator manages the various scenes{@link ViroViewScene} that a Viro App can navigate between.
 */
public class VRT3DSceneNavigator extends FrameLayout {
    private static final String TAG = ViroLog.getTag(VRT3DSceneNavigator.class);

    private static final String DAYDREAM = "daydream";

    private static class StartupListener3DScene implements ViroViewScene.StartupListener {

        private WeakReference<VRT3DSceneNavigator> mNavigator;

        public StartupListener3DScene(VRT3DSceneNavigator navigator) {
            mNavigator = new WeakReference<VRT3DSceneNavigator>(navigator);
        }

        @Override
        public void onSuccess() {
            final VRT3DSceneNavigator navigator = mNavigator.get();
            final WeakReference<VRT3DSceneNavigator> navigatorWeakReference =
                    new WeakReference<VRT3DSceneNavigator>(navigator);

            if (navigator == null) {
                return;
            }

            navigator.mGLInitialized = true;
            (new Handler(Looper.getMainLooper())).post(new Runnable() {
                @Override
                public void run() {
                    final VRT3DSceneNavigator sceneNav = navigatorWeakReference.get();
                    sceneNav.mGLInitialized = true;
                    sceneNav.setViroContext();
                }
            });
        }

        @Override
        public void onFailure(ViroViewScene.StartupError startupError, String s) {

        }

    }

    private static class SceneNavigatorLifecycleListener implements LifecycleEventListener {

        private WeakReference<VRT3DSceneNavigator> mNavigator;

        public SceneNavigatorLifecycleListener(VRT3DSceneNavigator navigator) {
            mNavigator = new WeakReference<VRT3DSceneNavigator>(navigator);
        }

        @Override
        public void onHostResume() {
            VRT3DSceneNavigator navigator = mNavigator.get();
            if (navigator == null) {
                return;
            }
            navigator.onHostResume();
        }

        @Override
        public void onHostPause() {
            VRT3DSceneNavigator navigator = mNavigator.get();
            if (navigator == null) {
                return;
            }

            navigator.onHostPause();
        }

        @Override
        public void onHostDestroy() {
            VRT3DSceneNavigator navigator = mNavigator.get();
            if (navigator == null) {
                return;
            }

            navigator.onHostDestroy();
        }
    }

    /**
     * View containing our renderer
     */
    protected ViroView mViroView;

    /**
     * Currently rendered scene
     */
    private int mSelectedSceneIndex = -1;

    /**
     * Array of scenes given by the bridge for the renderer to switch to.
     */
    private final ArrayList<VRTScene> mSceneArray = new ArrayList<VRTScene>();

    /**
     * The platform that the developer has requested.
     */
    protected final ReactViroPackage.ViroPlatform mPlatform;

    /**
     * This SceneNavigator's LifecycleEventListener to register for React LifecycleEvents.
     * Must be deregistered onDestroy.
     */
    private final LifecycleEventListener mLifecycleListener;

    /**
     * Context passed around to views to get render specific information.
     */
    private ViroContext mViroContext;

    protected final ReactContext mReactContext;

    private boolean mViewAdded = false;
    protected boolean mGLInitialized = false;
    // Waking from sleep resumes the host before the headset gives focus back.
    private boolean mInputFocused = true;

    private boolean mHasOnExitViroCallback = false;

    // Free-tier watermark overlay; visibility driven by RVStudioWatermarkState.
    private TextView mWatermarkView;
    private RVStudioWatermarkState.Listener mWatermarkListener;

    /*
     * Renderer configuration parameters.
     */
    private RendererConfiguration mRendererConfig;

    public VRT3DSceneNavigator(ReactContext reactContext,
                             ReactViroPackage.ViroPlatform platform) {
        super(reactContext.getBaseContext(), null, -1);
        mPlatform = platform;
        mReactContext = reactContext;
        mRendererConfig = new RendererConfiguration();

        // Create the ViroView
        mViroView = createViroView(reactContext);

        // Add the ViroView as a child so it's rendered.
        addView((View) mViroView);

        // Added after the ViroView so it layers above the render surface.
        setupWatermarkOverlay();

        mViroContext = mViroView.getViroContext();

        /*
         * Set the view for the debug console.
         */
        PerfMonitor perfMonitor = reactContext.getNativeModule(PerfMonitor.class);
        perfMonitor.setView(mViroView);

        /*
         * Trigger ViroView's onActivityStarted and onActivityResumed of the vrView as
         * React creates it's views within the activity's onResume().
         */
        mViroView.onActivityStarted(reactContext.getCurrentActivity());

        notifyScenePlatformInformation();

        mLifecycleListener = new SceneNavigatorLifecycleListener(this);
        reactContext.addLifecycleEventListener(mLifecycleListener);
    }

    protected ViroView createViroView(ReactContext reactContext) {

        return new ViroViewScene(reactContext.getCurrentActivity(),
                new StartupListener3DScene(this));
    }

    // -----------------------------------------------------------------------
    // Free-tier watermark
    // -----------------------------------------------------------------------

    private void setupWatermarkOverlay() {
        final float density = getResources().getDisplayMetrics().density;

        TextView bar = new TextView(getContext());
        bar.setText("Powered by ReactVision Studio");
        bar.setTextColor(Color.WHITE);
        bar.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        bar.setGravity(Gravity.CENTER_HORIZONTAL);
        int padV = (int) (6 * density);
        bar.setPadding(0, padV, 0, padV);
        bar.setBackgroundColor(Color.argb(153, 0, 0, 0)); // ~60% black

        bar.setOnClickListener(v -> {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW,
                        Uri.parse("https://www.reactvision.xyz/studio/?utm_source=scenenavigator-banner"));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            } catch (Exception ignored) {
                // No browser / activity available.
            }
        });

        bar.setVisibility(View.GONE);

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM);
        lp.bottomMargin = (int) (24 * density);

        // Bypass the addView(View,int) override (which only accepts ViroView /
        // VRTScene children) by calling ViewGroup's 3-arg addView directly.
        super.addView(bar, -1, lp);
        mWatermarkView = bar;

        mWatermarkListener = freeTier -> updateWatermarkVisibility(freeTier);
        RVStudioWatermarkState.getInstance().addListener(mWatermarkListener);
        updateWatermarkVisibility(RVStudioWatermarkState.getInstance().isFreeTier());
    }

    // Listener fires on the rvGetScene background thread; hop to the UI thread.
    private void updateWatermarkVisibility(final boolean freeTier) {
        (new Handler(Looper.getMainLooper())).post(() -> {
            if (mWatermarkView != null) {
                mWatermarkView.setVisibility(freeTier ? View.VISIBLE : View.GONE);
                if (freeTier) {
                    mWatermarkView.bringToFront();
                }
            }
        });
    }

    @Override
    public void addView(View child, int index) {
        if (child instanceof ViroView) {
            // only add a view to the childViews if it's a ViroView. This function is called
            // by the single argument addView(child) method.
            super.addView(child, index);
            return;
        } else if (!(child instanceof VRTScene)) {
            throw new IllegalArgumentException("Attempted to add a non-scene element [" + child.getClass().getSimpleName()
                    + "] to SceneNavigator!");
        }

        VRTScene childScene = (VRTScene)child;
        mSceneArray.add(index, childScene);
        childScene.setPlatformInformation(mViroView.getPlatform(), mViroView.getHeadset(),
                mViroView.getControllerType());
        // Adding the scene view can occur after the prop type is set on the bridge.
        // Thus, refresh the selection of the current scene as needed.
        if (index == mSelectedSceneIndex){
            setCurrentSceneIndex(mSelectedSceneIndex);
        }

        mViewAdded = true;
        super.addView(child, index);
    }

    protected void setViroContext() {
        if (mViroView != null && mViewAdded && mGLInitialized && mSelectedSceneIndex < mSceneArray.size()) {
            // Refresh the cached ViroContext: ViroViewOpenXR creates its
            // ViroContext lazily on the host Activity's first onActivityResumed
            // (deferred to bind OpenXR's session to VRActivity, not MainActivity).
            // The mViroContext captured in the constructor will be null in that
            // case; pick it up now that the renderer is ready.
            if (mViroContext == null) {
                mViroContext = mViroView.getViroContext();
            }
            // Re-publish platform info to all scenes now that getHeadset and
            // getControllerType return real values (they returned "" before the
            // OpenXR renderer existed).
            notifyScenePlatformInformation();
            VRTScene childScene = mSceneArray.get(mSelectedSceneIndex);
            childScene.setViroContext(mViroContext);
            // Please don't delete this line. It's magic. But, legitimate magic.
            childScene.setScene(childScene);
            childScene.setNativeRenderer(mViroView.getRenderer());
        }
    }

    public void setCurrentSceneIndex(int index) {
        mSelectedSceneIndex = index;
        if (index < 0 || index >= mSceneArray.size()){
            // Scene object may not yet have been initialized, so return here.
            return;
        }

        setViroContext();
        mViroView.setScene(mSceneArray.get(mSelectedSceneIndex).getNativeScene());
        mSceneArray.get(mSelectedSceneIndex).parentDidAppear();
    }

    @Override
    public void removeViewAt(int index) {
        View view = getChildAt(index);

        /*
         When removing a scene, force an immediate tear-down of all the
         views of the scene. This deletes their persistent-refs, but also
         prevents the scene's node rendering tree from being deconstructed by
         further removeViewAt calls (the various removeViewAt calls check
         if a component is torn down before modifying the rendering tree).

         We want to prevent the deconstruction of the rendering tree so that
         the scene can appropriately animate out. The scene will still be
         cleaned up (memory-wise), since it still gets cut off from the react
         view-tree from the removeViewAt calls, isolating the rendering tree
         from the bridge, and cutting the VROScene from the scene controller.
         */
        if (view instanceof VRTScene) {
            mSceneArray.remove(view);
            ((VRTScene) view).forceCascadeTearDown();
        }
        super.removeViewAt(index);

        if ((view instanceof VRTComponent)) {
            VRTComponent component = (VRTComponent) view;
            component.onTreeUpdate();
        }
    }

    public void setHasOnExitViroCallback(boolean hasCallback) {
        mHasOnExitViroCallback = hasCallback;
    }

    public void setDebug(boolean debug) {
        mViroView.setDebug(debug);
    }

    private void notifyScenePlatformInformation() {
        for (VRTScene scene: mSceneArray) {
            scene.setPlatformInformation(mViroView.getPlatform(), mViroView.getHeadset(),
                    mViroView.getControllerType());
        }
    }

    public void onPropsSet() {
        // no-op
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        // Navigation takes a covered screen out of the window and puts the same view back later.
        // The renderer went with the first detach, so React has to mount a new view.
        if (mViroView == null) {
            emitTabSwitchEvent();
        }
    }

    /**
     * Tells the React component that this view came back without its renderer, so that it remounts.
     */
    protected void emitTabSwitchEvent() {
        WritableMap event = Arguments.createMap();
        event.putString("type", "tabSwitch");
        ViroEventEmitter.emit(mReactContext, getId(), "onTabSwitch", event);
    }

    @Override
    protected void onDetachedFromWindow() {
        super.onDetachedFromWindow();

        if (mWatermarkListener != null) {
            RVStudioWatermarkState.getInstance().removeListener(mWatermarkListener);
            mWatermarkListener = null;
        }
        mWatermarkView = null;

        for (VRTScene scene : mSceneArray) {
            scene.forceCascadeTearDown();
        }

        /**
         * If we're exiting Viro and destroying the renderer, notify the MaterialManager so that if
         * the application doesn't get killed, then the next time Viro starts, we know to reload the
         * materials.
         */
        MaterialManager materialManager = mReactContext.getNativeModule(MaterialManager.class);
        if (materialManager != null) {
            materialManager.shouldReload();
        }

        if (mViroView != null) {
            android.app.Activity activity = mReactContext.getCurrentActivity();
            if (activity != null) {
                mViroView.onActivityStopped(activity);
            }
            mViroView.dispose();
            mViroView = null;
        }

        // The view is gone for good after dispose, so stop receiving host events.
        mReactContext.removeLifecycleEventListener(mLifecycleListener);
    }

    /**
     * While a headset's system UI holds input focus (its menu, a dialog), the
     * scene is paused as it is for a host pause, which pauses its video and
     * sound, and resumed when focus returns.
     */
    protected void onInputFocusChanged(boolean focused) {
        mInputFocused = focused;
        if (mViewAdded && mGLInitialized && mSelectedSceneIndex < mSceneArray.size()) {
            VRTScene childScene = mSceneArray.get(mSelectedSceneIndex);
            if (focused) {
                childScene.onHostResume();
            } else {
                childScene.onHostPause();
            }
        }
    }

    private void onHostResume() {
        if (mInputFocused && mViewAdded && mGLInitialized && mSelectedSceneIndex < mSceneArray.size()) {
            VRTScene childScene = mSceneArray.get(mSelectedSceneIndex);
            childScene.onHostResume();
        }

        // Skip the cascade for ViroViewOpenXR (Quest dual-Activity).
        // ViroViewOpenXR subscribes to Application.ActivityLifecycleCallbacks
        // directly (see ViroViewOpenXR.init), so it already receives the real
        // VRActivity onResume from Android. The React-host cascade here would
        // pass mReactContext.getCurrentActivity() — which after VR.onResume is
        // VRActivity even when the host is transitioning because of MainActivity.
        // That triggers a false mNativeRenderer.onResume() following an equally
        // false onPause() from the matching cascade in onHostPause, cycling the
        // OpenXR render thread on every ReactHost lifecycle change and producing
        // visible scene flicker in dual-Activity Quest setups.
        if (mViroView != null && !(mViroView instanceof com.viro.core.ViroViewOpenXR)) {
            mViroView.onActivityResumed(mReactContext.getCurrentActivity());
        }
    }

    private void onHostPause() {
        if (mViewAdded && mGLInitialized && mSelectedSceneIndex < mSceneArray.size()) {
            VRTScene childScene = mSceneArray.get(mSelectedSceneIndex);
            childScene.onHostPause();
        }

        // See onHostResume above — same false-cascade rationale. ViroViewOpenXR
        // ignores this path and uses Application.ActivityLifecycleCallbacks for
        // real VRActivity pause events.
        if (mViroView != null && !(mViroView instanceof com.viro.core.ViroViewOpenXR)) {
            mViroView.onActivityPaused(mReactContext.getCurrentActivity());
        }
    }

    private void onHostDestroy() {
        mReactContext.removeLifecycleEventListener(mLifecycleListener);
    }

    public void userDidRequestExitVR(){
        if (!mHasOnExitViroCallback){
            mReactContext.getCurrentActivity().finish();
            return;
        }

        // Notify javascript listeners (for ReactNativeJs to ViroReactJs cases)
        ViroEventEmitter.emit(mReactContext, getId(), ViroEvents.ON_EXIT_VIRO, null);

        // Notify Native listeners (for NativeApp to ViroReactJs cases)
        Intent intent = new Intent();
        intent.setAction(ReactViroPackage.ON_EXIT_VIRO_BROADCAST);
        LocalBroadcastManager.getInstance(mReactContext.getApplicationContext()).sendBroadcast(intent);
    }

    public void recenterTracking() {
        if (mViroView.getHeadset().equalsIgnoreCase(DAYDREAM)) {
            throw new IllegalStateException("recenterTracking should not be invoked on Daydream devices.");
        }
        mViroView.recenterTracking();
    }


    /**
     *  Unproject the given screen coordinates into world coordinates. The given screen coordinate vector must
     *  contain a Z element in the range [0,1], where 0 is the near clipping plane and 1 the far clipping plane.
     * @param point x,y,z vector containing screen coordinates. Z is value from 0 to 1 which represents a range from near
     *              to far clipping plane.
     * @return a {@link Vector} that represents the 3d world position of the screen coordinate. The depth is determined by
     *         the input z value, which interpolates the depth between the near and far clipping plane.
     */
    public Vector unprojectPoint(Vector point) {
        if(mViroView == null || mViroView.getRenderer() == null) {
            throw new IllegalStateException("Unable to invoke unprojectPoint. Renderer is not initalized");
        }
        return mViroView.getRenderer().unprojectPoint(point.x, point.y, point.z);
    }

    /**
     * Project the given world coordinates into screen coordinates.
     * @param point x,y,x world coord to convert into screen cords.
     * @return a {@link Vector} whose x and y values represent the screen coordinates.
     */
    public Vector projectPoint(Vector point) {
        if(mViroView == null || mViroView.getRenderer() == null) {
            throw new IllegalStateException("Unable to invoke unprojectPoint. Renderer is not initalized");
        }

        return  mViroView.getRenderer().projectPoint(point.x, point.y, point.z);
    }

    public void setHDREnabled(boolean enabled) {
        mRendererConfig.setHDREnabled(enabled);
        if (mViroView != null) {
            mViroView.setHDREnabled(enabled);
        }
    }

    public void setPBREnabled(boolean enabled) {
        mRendererConfig.setPBREnabled(enabled);
        if (mViroView != null) {
            mViroView.setPBREnabled(enabled);
        }
    }

    public void setBloomEnabled(boolean enabled) {
        mRendererConfig.setBloomEnabled(enabled);
        if (mViroView != null) {
            mViroView.setBloomEnabled(enabled);
        }
    }

    public void setShadowsEnabled(boolean enabled) {
        mRendererConfig.setShadowsEnabled(enabled);
        if (mViroView != null) {
            mViroView.setShadowsEnabled(enabled);
        }
    }

    public void setMultisamplingEnabled(boolean enabled) {
        mRendererConfig.setMultisamplingEnabled(enabled);
    }

    /**
     * The view rendering this navigator's scenes: a ViroViewOpenXR on Quest, which is
     * what the AR scene module hit-tests through there.
     */
    public ViroView getViroView() {
        return mViroView;
    }
}
