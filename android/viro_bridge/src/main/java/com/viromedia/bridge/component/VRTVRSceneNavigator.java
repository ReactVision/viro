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

package com.viromedia.bridge.component;

import android.os.Handler;
import android.os.Looper;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.viro.core.ViroViewGVR;
import com.viro.core.ViroViewOVR;
import com.viro.core.ViroViewOpenXR;
import com.viro.core.ViroView;
import com.viro.core.ARScene;
import com.viromedia.bridge.component.node.VRTARScene;
import android.view.View;
import com.viromedia.bridge.ReactViroPackage;
import com.viromedia.bridge.utility.ViroEventEmitter;
import com.viromedia.bridge.utility.ViroEvents;
import com.viromedia.bridge.utility.ViroLog;

import java.lang.ref.WeakReference;

public class VRTVRSceneNavigator extends VRT3DSceneNavigator {
    private static final String TAG = ViroLog.getTag(VRTVRSceneNavigator.class);

    // keeps track if we should call setVrModeEnabled on the ViroView in onPropsSet(). We always
    // need to set it the first time because we want to start with "false" and then switch to "true"
    // in order to prevent the disabling of low persistence mode when entering 360 mode.
    private boolean mNeedsSetVrMode = true;
    private boolean mVrMode = true;

    // Its view managers do not export the event, and React refuses one it does not know.
    @Override
    protected void emitTabSwitchEvent() {
    }

    private static class StartupListenerGVR implements ViroViewGVR.StartupListener {

        private WeakReference<VRTVRSceneNavigator> mNavigator;

        public StartupListenerGVR(VRTVRSceneNavigator navigator) {
            mNavigator = new WeakReference<VRTVRSceneNavigator>(navigator);
        }

        @Override
        public void onSuccess() {
            final VRTVRSceneNavigator navigator = mNavigator.get();
            final WeakReference<VRTVRSceneNavigator> navigatorWeakReference =
                    new WeakReference<VRTVRSceneNavigator>(navigator);

            if (navigator == null) {
                return;
            }

            navigator.mGLInitialized = true;
            (new Handler(Looper.getMainLooper())).post(new Runnable() {
                @Override
                public void run() {
                    final VRTVRSceneNavigator sceneNav = navigatorWeakReference.get();
                    if(sceneNav != null) {
                        sceneNav.mGLInitialized = true;
                        sceneNav.setViroContext();
                    }
                }
            });
        }

        @Override
        public void onFailure(ViroViewGVR.StartupError startupError, String s) {

        }
    }

    private static class StartupListenerOVR implements ViroViewOVR.StartupListener {

        private WeakReference<VRTVRSceneNavigator> mNavigator;

        public StartupListenerOVR(VRTVRSceneNavigator navigator) {
            mNavigator = new WeakReference<VRTVRSceneNavigator>(navigator);
        }

        @Override
        public void onSuccess() {
            final VRTVRSceneNavigator navigator = mNavigator.get();
            if (navigator == null) {
                return;
            }

            navigator.mGLInitialized = true;
            (new Handler(Looper.getMainLooper())).post(new Runnable() {
                @Override
                public void run() {
                    navigator.mGLInitialized = true;
                    navigator.setViroContext();
                }
            });
        }

        @Override
        public void onFailure(ViroViewOVR.StartupError startupError, String s) {

        }
    }

    private static class StartupListenerOpenXR implements ViroViewOpenXR.StartupListener {

        private WeakReference<VRTVRSceneNavigator> mNavigator;

        public StartupListenerOpenXR(VRTVRSceneNavigator navigator) {
            mNavigator = new WeakReference<VRTVRSceneNavigator>(navigator);
        }

        @Override
        public void onSuccess() {
            final VRTVRSceneNavigator navigator = mNavigator.get();
            if (navigator == null) {
                return;
            }

            navigator.mGLInitialized = true;
            (new Handler(Looper.getMainLooper())).post(new Runnable() {
                @Override
                public void run() {
                    navigator.mGLInitialized = true;
                    navigator.setViroContext();
                }
            });
        }

        @Override
        public void onFailure(ViroViewOpenXR.StartupError error, String message) {
            // TODO: propagate failure to JS via onError event
        }
    }

    private static class InputFocusListenerOpenXR implements ViroViewOpenXR.InputFocusListener {

        private WeakReference<VRTVRSceneNavigator> mNavigator;

        public InputFocusListenerOpenXR(VRTVRSceneNavigator navigator) {
            mNavigator = new WeakReference<VRTVRSceneNavigator>(navigator);
        }

        @Override
        public void onInputFocusChanged(boolean focused) {
            VRTVRSceneNavigator navigator = mNavigator.get();
            if (navigator != null) {
                navigator.onInputFocusChanged(focused);
            }
        }
    }

    // A device event rather than a view event: what an app keeps in the room
    // need not be under the navigator.
    private static class RoomMoveListenerOpenXR implements ViroViewOpenXR.RoomMoveListener {

        private WeakReference<VRTVRSceneNavigator> mNavigator;

        public RoomMoveListenerOpenXR(VRTVRSceneNavigator navigator) {
            mNavigator = new WeakReference<VRTVRSceneNavigator>(navigator);
        }

        @Override
        public void onRoomMoved(float[] move) {
            VRTVRSceneNavigator navigator = mNavigator.get();
            if (navigator == null) {
                return;
            }
            WritableArray matrix = Arguments.createArray();
            for (float value : move) {
                matrix.pushDouble(value);
            }
            navigator.mReactContext.emitDeviceEvent(ROOM_MOVED_EVENT, matrix);
        }
    }

    // onHandUpdate: the renderer sends at most 30 updates a second, on the UI
    // thread. Each hand goes to JS as the renderer's flat array (x, y, z,
    // radius per joint, from the wrist) or null; ViroVRSceneNavigator names the
    // joints. One array per hand rather than a map per joint keeps each
    // update to two arrays of 100 numbers.
    private static class HandUpdateListenerOpenXR implements ViroViewOpenXR.HandUpdateListener {

        private WeakReference<VRTVRSceneNavigator> mNavigator;

        public HandUpdateListenerOpenXR(VRTVRSceneNavigator navigator) {
            mNavigator = new WeakReference<VRTVRSceneNavigator>(navigator);
        }

        @Override
        public void onHandUpdate(float[] left, float[] right) {
            VRTVRSceneNavigator navigator = mNavigator.get();
            if (navigator == null) {
                return;
            }
            WritableMap event = Arguments.createMap();
            putHand(event, "left", left);
            putHand(event, "right", right);
            ViroEventEmitter.emit(navigator.mReactContext, navigator.getId(),
                    ViroEvents.ON_HAND_UPDATE, event);
        }

        private static void putHand(WritableMap event, String key, float[] joints) {
            if (joints == null) {
                event.putNull(key);
                return;
            }
            WritableArray array = Arguments.createArray();
            for (float value : joints) {
                array.pushDouble(value);
            }
            event.putArray(key, array);
        }
    }

    /** JS: `onRoomMoved` in components/Utilities/VRModuleOpenXR.ts. */
    private static final String ROOM_MOVED_EVENT = "ViroRoomMoved";

    public VRTVRSceneNavigator(ReactContext reactContext,
                               ReactViroPackage.ViroPlatform platform) {
        super(reactContext, platform);
    }

    protected ViroView createViroView(ReactContext reactContext) {
        switch (mPlatform) {
            case OVR_MOBILE:
                // Deprecated in 2.57.3: the Oculus Mobile SDK (VrApi) path targets EOL hardware
                // (GearVR / Oculus Go) and its libvrapi.so is not 16 KB page-size compliant
                // (viro#491). Use the QUEST (OpenXR) platform instead. ViroViewOVR no longer
                // creates a native renderer.
                ViroLog.warn(TAG, "ViroPlatform.OVR_MOBILE is deprecated and no longer supported; "
                        + "use ViroPlatform.QUEST (OpenXR) for Meta headsets.");
                return new ViroViewOVR(reactContext.getCurrentActivity(),
                        new StartupListenerOVR(this));
            case QUEST:
                ViroViewOpenXR view = new ViroViewOpenXR(reactContext.getCurrentActivity(),
                        new StartupListenerOpenXR(this));
                view.setInputFocusListener(new InputFocusListenerOpenXR(this));
                view.setRoomMoveListener(new RoomMoveListenerOpenXR(this));
                return view;
            case GVR:
                // default case is to use GVR
            default:
                return new ViroViewGVR(reactContext.getCurrentActivity(),
                        new StartupListenerGVR(this), new OnGVRExitListener(this), null, false);
        }
    }

    public void setVrModeEnabled(boolean vrModeEnabled) {
        mVrMode = vrModeEnabled;
        mNeedsSetVrMode = true;
    }

    /**
     * Enable or disable XR_FB_passthrough mixed-reality mode.
     * No-op when the underlying view is not a {@link ViroViewOpenXR}.
     */
    /**
     * The ARScene this navigator is showing, if it is showing one.
     *
     * Quest mounts a plain {@code ViroScene} for VR and a {@code ViroARScene} for mixed
     * reality, so this is null half the time by design. When it is not null the OpenXR
     * renderer has already wired the AR session into it — see
     * VROSceneRendererOpenXR::attachAR — which is what makes the calls below reach
     * Meta's spatial anchors without any new native code.
     */
    private ARScene getCurrentARScene() {
        for (int i = 0; i < getChildCount(); i++) {
            View child = getChildAt(i);
            // Torn-down scenes are skipped for the reason in VRTARSceneNavigator.getCurrentARScene.
            if (child instanceof VRTARScene && !((VRTARScene) child).isTornDown()) {
                return (ARScene) ((VRTARScene) child).getNativeScene();
            }
        }
        return null;
    }

    /**
     * CL-H: publish this device's frame to {@code groupId} as a Meta spatial anchor.
     *
     * The native half has been ready since the OpenXR session learned group sharing;
     * what was missing was any way to ask for it from JavaScript, because the AR
     * navigator owns those methods and Quest does not mount one.
     *
     * Requires a mixed-reality scene. A VR scene has no AR session and therefore no
     * anchor to share, which is a real limitation rather than an oversight: co-location
     * means agreeing on a room, and a fully virtual scene has no room to agree on.
     */
    public void rvCreateSharedFrame(String groupId, ARScene.RvSharedFrameCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) {
                callback.onResult(false, "", "",
                        "Co-location needs a mixed-reality scene. This navigator is showing a VR "
                        + "scene — root it in ViroARScene so the OpenXR session is running.");
            }
            return;
        }
        arScene.rvCreateSharedFrame(groupId, callback);
    }

    /**
     * Records the session the way the AR navigator's startRecording does (video.mp4 +
     * session.jsonl), with the frames from the left passthrough camera, each posed with the
     * head pose at its exposure. Needs a mixed-reality scene (ViroARScene root) and a headset
     * with the Passthrough Camera API (Quest 3 / 3S, Horizon OS v74+). No depth.
     */
    public void startRecording(String outputDir, ARScene.RecordingStartListener listener) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            listener.onFailure("Recording needs a mixed-reality scene: root it in ViroARScene.");
            return;
        }
        arScene.startRecording(outputDir, getContext(), false, listener);
    }

    /** Finishing the files can take hundreds of milliseconds: the result comes on a background thread. */
    public void stopRecording(final java.util.function.Consumer<ARScene.RecordingResult> listener) {
        final ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            listener.accept(null);
            return;
        }
        new Thread(() -> listener.accept(arScene.stopRecording()), "ViroStopRecording").start();
    }

    /** CL-H: recover the frame another headset published to {@code groupId}. */
    public void rvJoinSharedFrame(String groupId, ARScene.RvSharedFrameCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) {
                callback.onResult(false, "", "",
                        "Co-location needs a mixed-reality scene. This navigator is showing a VR "
                        + "scene — root it in ViroARScene so the OpenXR session is running.");
            }
            return;
        }
        arScene.rvJoinSharedFrame(groupId, callback);
    }

    public void setPassthroughEnabled(boolean enabled) {
        if (mViroView instanceof ViroViewOpenXR) {
            ((ViroViewOpenXR) mViroView).setPassthroughEnabled(enabled);
        }
    }

    /**
     * Style the passthrough layer (opacity + edge-highlight colour).
     * No-op when the underlying view is not a {@link ViroViewOpenXR}.
     */
    public void setPassthroughStyle(float opacity, float edgeR, float edgeG,
                                    float edgeB, float edgeA) {
        if (mViroView instanceof ViroViewOpenXR) {
            ((ViroViewOpenXR) mViroView).setPassthroughStyle(opacity, edgeR, edgeG, edgeB, edgeA);
        }
    }

    /**
     * Enable or disable skeletal hand tracking.
     * No-op when the underlying view is not a {@link ViroViewOpenXR}.
     */
    public void setHandTrackingEnabled(boolean enabled) {
        if (mViroView instanceof ViroViewOpenXR) {
            ((ViroViewOpenXR) mViroView).setHandTrackingEnabled(enabled);
        }
    }

    /**
     * Send onHandUpdate while JS has a handler for it. Without one the renderer
     * copies and sends nothing.
     * No-op when the underlying view is not a {@link ViroViewOpenXR}.
     */
    public void setHasOnHandUpdateCallback(boolean hasCallback) {
        if (mViroView instanceof ViroViewOpenXR) {
            ((ViroViewOpenXR) mViroView).setHandUpdateListener(
                    hasCallback ? new HandUpdateListenerOpenXR(this) : null);
        }
    }

    /**
     * Enable or disable hand occlusion: the tracked hands are drawn depth-only
     * so the real (passthrough) hands show through virtual content. Only takes
     * effect while passthrough and hand tracking are both on.
     * No-op when the underlying view is not a {@link ViroViewOpenXR}.
     */
    public void setHandOcclusionEnabled(boolean enabled) {
        if (mViroView instanceof ViroViewOpenXR) {
            ((ViroViewOpenXR) mViroView).setHandOcclusionEnabled(enabled);
        }
    }

    /**
     * Draw the tracked hands as a white outline over virtual content.
     * No-op when the underlying view is not a {@link ViroViewOpenXR}.
     */
    public void setHandOutlineEnabled(boolean enabled) {
        if (mViroView instanceof ViroViewOpenXR) {
            ((ViroViewOpenXR) mViroView).setHandOutlineEnabled(enabled);
        }
    }

    /**
     * Hand occlusion geometry: "mesh" (default) or "capsules". A null mode
     * (prop removed) resets to "mesh".
     * No-op when the underlying view is not a {@link ViroViewOpenXR}.
     */
    public void setHandOcclusionMode(String mode) {
        if (mViroView instanceof ViroViewOpenXR) {
            ((ViroViewOpenXR) mViroView).setHandOcclusionMode(mode != null ? mode : "mesh");
        }
    }

    /**
     * How far the hand occluder is inflated past the tracked hand, in
     * millimetres (default 2).
     * No-op when the underlying view is not a {@link ViroViewOpenXR}.
     */
    public void setHandOcclusionInflateMm(float mm) {
        if (mViroView instanceof ViroViewOpenXR) {
            ((ViroViewOpenXR) mViroView).setHandOcclusionInflateMm(mm);
        }
    }

    @Override
    public void onPropsSet() {
        if (mNeedsSetVrMode) {
            mViroView.setVRModeEnabled(mVrMode);
            mNeedsSetVrMode = false;
        }
    }

    private static class OnGVRExitListener implements Runnable {
        private WeakReference<VRTVRSceneNavigator> mSceneNavWeak;
        public OnGVRExitListener(VRTVRSceneNavigator sceneNav) {
            mSceneNavWeak = new WeakReference<VRTVRSceneNavigator>(sceneNav);
        }

        @Override
        public void run() {
            VRTVRSceneNavigator view = mSceneNavWeak.get();
            if (view == null) {
                return;
            }

            view.userDidRequestExitVR();
        }
    }
}
