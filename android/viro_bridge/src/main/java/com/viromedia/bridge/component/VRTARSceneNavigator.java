//  Copyright © 2017 Viro Media. All rights reserved.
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

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.View;

import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.viromedia.bridge.utility.ViroEventEmitter;
import com.viro.core.ARAnchor;
import com.viro.core.ARNode;
import com.viro.core.ARScene;
import com.viro.core.ViroViewARCore;
import com.viro.core.ViroView;
import com.viromedia.bridge.ReactViroPackage;
import com.viromedia.bridge.component.node.VRTARScene;
import com.viromedia.bridge.module.ARSceneNavigatorModule;
import com.viromedia.bridge.module.VRTStudioModule;
import com.viromedia.bridge.utility.ARUtils;
import com.viromedia.bridge.utility.DisplayRotationListener;

import java.lang.ref.WeakReference;

/**
 * ARSceneNavigator manages the various AR scenes that a Viro App can navigate between.
 */
public class VRTARSceneNavigator extends VRT3DSceneNavigator {

    private DisplayRotationListener mRotationListener;
    private boolean mAutoFocusEnabled = false;
    private boolean mNeedsAutoFocusToggle = false;
    private ARScene.OcclusionMode mOcclusionMode = ARScene.OcclusionMode.DISABLED;
    private boolean mNeedsOcclusionModeToggle = false;
    private boolean mDepthEnabled = false;
    private boolean mNeedsDepthEnabledToggle = false;

    // Pending configuration for features that may be set before session is ready
    private boolean mSemanticModeEnabled = false;
    private boolean mNeedsSemanticModeToggle = false;
    private boolean mSemanticDebugEnabled = false;
    private float mSemanticConfidenceThreshold = 0.0f;
    private boolean mGeospatialModeEnabled = false;
    private boolean mNeedsGeospatialModeToggle = false;

    // Track if we were detached from window (for tab switching detection)
    // This is separate from VRTComponent's mDetached which tracks React tree detachment
    private boolean mWasDetachedFromWindow = false;

    private static class StartupListenerARCore implements ViroViewARCore.StartupListener {

        private WeakReference<VRTARSceneNavigator> mNavigator;

        public StartupListenerARCore(VRTARSceneNavigator navigator) {
            mNavigator = new WeakReference<VRTARSceneNavigator>(navigator);
        }

        @Override
        public void onSuccess() {
            final VRTARSceneNavigator navigator = mNavigator.get();
            final WeakReference<VRTARSceneNavigator> navigatorWeakReference =
                    new WeakReference<VRTARSceneNavigator>(navigator);

            if (navigator == null) {
                return;
            }

            navigator.mGLInitialized = true;
            (new Handler(Looper.getMainLooper())).post(new Runnable() {
                @Override
                public void run() {
                    VRTARSceneNavigator nav = navigatorWeakReference.get();
                    if (nav != null) {
                        nav.mGLInitialized = true;
                        nav.setViroContext();
                    }
                }
            });

            if (navigator.mNeedsAutoFocusToggle) {
                navigator.setAutoFocusEnabled(navigator.mAutoFocusEnabled);
                navigator.mNeedsAutoFocusToggle = false;
            }

            // Apply frontCameraEnabled before the first ARCore config runs.
            // This must happen after GL init but before any VRTARScene child
            // calls setOcclusionMode (which triggers updateARCoreConfig).
            if (navigator.mFrontCameraEnabled) {
                for (int i = 0; i < navigator.getChildCount(); i++) {
                    android.view.View child = navigator.getChildAt(i);
                    if (child instanceof com.viromedia.bridge.component.node.VRTARScene) {
                        ((com.viromedia.bridge.component.node.VRTARScene) child)
                            .setFrontCameraEnabled(true);
                    }
                }
            }

            // Apply pending occlusion mode configuration
            if (navigator.mNeedsOcclusionModeToggle) {
                navigator.applyOcclusionMode();
                navigator.mNeedsOcclusionModeToggle = false;
            }

            // Apply pending depthEnabled configuration
            if (navigator.mNeedsDepthEnabledToggle) {
                navigator.applyOcclusionMode();
                navigator.mNeedsDepthEnabledToggle = false;
            }

            // Apply pending semantic mode configuration
            if (navigator.mNeedsSemanticModeToggle) {
                navigator.applySemanticModeEnabled();
                navigator.mNeedsSemanticModeToggle = false;
            }

            // Apply pending geospatial mode configuration
            if (navigator.mNeedsGeospatialModeToggle) {
                navigator.applyGeospatialModeEnabled();
                navigator.mNeedsGeospatialModeToggle = false;
            }

            // Apply initial semantic debug / confidence threshold if set
            if (navigator.mSemanticDebugEnabled) {
                navigator.setSemanticDebugEnabled(navigator.mSemanticDebugEnabled);
            }
            if (navigator.mSemanticConfidenceThreshold > 0.0f) {
                navigator.setSemanticConfidenceThreshold(navigator.mSemanticConfidenceThreshold);
            }

            // Apply pending world mesh configuration
            if (navigator.mNeedsWorldMeshToggle) {
                navigator.applyWorldMeshEnabled();
                navigator.mNeedsWorldMeshToggle = false;
            }

            // Depth for recording is asked for now, before any recording starts, since it
            // reconfigures the ARCore session
            if (navigator.mNeedsDepthCaptureToggle) {
                navigator.applyDepthCaptureEnabled();
                navigator.mNeedsDepthCaptureToggle = false;
            }
        }

        @Override
        public void onFailure(ViroViewARCore.StartupError error, String errorMessage) {
            Log.e("Viro", "onRendererFailed [error: " + error + "], message [" + errorMessage + "]");
            // Tell JS, which otherwise sees a blank view for good: a denied camera, ARCore
            // missing or declined, or a device ARCore does not support.
            final VRTARSceneNavigator navigator = mNavigator.get();
            if (navigator == null) {
                return;
            }
            final String code = error != null ? error.name() : "ARCORE_UNKNOWN";
            final String message = errorMessage != null ? errorMessage : "";
            (new Handler(Looper.getMainLooper())).post(new Runnable() {
                @Override
                public void run() {
                    navigator.emitARSessionError(code, message);
                }
            });
        }
    }

    public VRTARSceneNavigator(ReactContext context) {
        super(context, ReactViroPackage.ViroPlatform.AR);
        final  WeakReference<VRTARSceneNavigator> weakSceneARRef = new WeakReference<VRTARSceneNavigator>(this);
        mRotationListener = new DisplayRotationListener(context) {
            @Override
            public void onDisplayRotationChanged(int rotation) {
                VRTARSceneNavigator navigator = weakSceneARRef.get();
                if (navigator != null) {
                    ViroViewARCore view = navigator.getARView();
                    if (view != null) {
                        view.setCameraRotation(rotation);
                    }
                }
            }
        };
        mRotationListener.enable();
    }

    /*
     Override the parent method to use the ViroARView.
     */
    @Override
    protected ViroView createViroView(ReactContext reactContext) {
        return new ViroViewARCore(reactContext.getCurrentActivity(),
                new StartupListenerARCore(this));
    }

    @Override
    public void addView(View child, int index) {
        // This view only accepts ARScene and VrView children!
        if (!(child instanceof VRTARScene) && !(child instanceof ViroView)) {
            throw new IllegalArgumentException("Attempted to add a non-ARScene element ["
                    + child.getClass().getSimpleName() + "] to ARSceneNavigator!");
        }
        super.addView(child, index);

        // Apply current effective occlusion mode to newly added ARScenes
        if (child instanceof VRTARScene) {
            ((VRTARScene) child).setOcclusionMode(computeEffectiveOcclusionMode());
            if (mFrontCameraEnabled) {
                ((VRTARScene) child).setFrontCameraEnabled(true);
            }
            if (mDepthCaptureEnabled) {
                ((VRTARScene) child).setDepthCaptureEnabled(true);
            }
        }
    }

    public ViroViewARCore getARView() {
        return (ViroViewARCore) mViroView;
    }

    public void resetARSession() {
        ViroViewARCore arView = getARView();
        // No-op for now.
    }

    @Override
    protected void onAttachedToWindow() {
        android.util.Log.i(TAG, "=== onAttachedToWindow START ===");
        android.util.Log.i(TAG, "  mWasDetachedFromWindow: " + mWasDetachedFromWindow);
        android.util.Log.i(TAG, "  mViroView: " + (mViroView != null ? "NOT NULL" : "NULL"));

        // Detect tab switch scenario: we were detached before and ViroView was disposed
        if (mWasDetachedFromWindow && mViroView == null) {
            android.util.Log.i(TAG, "  TAB SWITCH DETECTED - Emitting event to React");

            // Emit event to React side to trigger remount
            emitTabSwitchEvent();

            // Reset flag
            mWasDetachedFromWindow = false;

            // Don't call super - React will remount us with a fresh key
            android.util.Log.i(TAG, "=== onAttachedToWindow END (waiting for React remount) ===");
            return;
        }

        // Normal attach (first time or after resume without disposal)
        super.onAttachedToWindow();

        // An AR session runs without touches (walking a scan, say), and a
        // screen timeout pauses the activity. A view's flag, unlike the
        // window's, leaves a host's own keep-awake alone on detach.
        setKeepScreenOn(true);

        // Re-enable rotation listener when view is reattached
        if (mRotationListener != null) {
            mRotationListener.enable();
            android.util.Log.i(TAG, "  Rotation listener enabled");
        }

        android.util.Log.i(TAG, "=== onAttachedToWindow END (normal) ===");
    }

    @Override
    protected void onDetachedFromWindow() {
        android.util.Log.i(TAG, "=== onDetachedFromWindow START ===");
        android.util.Log.i(TAG, "  mViroView: " + (mViroView != null ? "NOT NULL" : "NULL"));

        // Mark that we were detached - used to detect tab switches
        mWasDetachedFromWindow = true;

        setKeepScreenOn(false);

        // Disable rotation listener
        if (mRotationListener != null) {
            mRotationListener.disable();
            android.util.Log.i(TAG, "  Rotation listener disabled");
        }

        // Stop GPS/sensor callbacks before disposal to avoid use-after-free in pushLocationToNative
        stopRVLocationUpdates();

        // Pause AR session before disposal
        ViroViewARCore arView = getARView();
        if (arView != null) {
            // The React context has no current activity while the host is already
            // gone; the view was built on that activity, so pause against it.
            android.app.Activity activity = mReactContext.getCurrentActivity();
            if (activity == null) {
                android.content.Context context = arView.getContext();
                while (context instanceof android.content.ContextWrapper) {
                    if (context instanceof android.app.Activity) {
                        activity = (android.app.Activity) context;
                        break;
                    }
                    context = ((android.content.ContextWrapper) context).getBaseContext();
                }
            }
            if (activity != null) {
                android.util.Log.i(TAG, "  Pausing AR session");
                arView.onActivityPaused(activity);
                arView.onActivityStopped(activity);
            }
        }

        // Call parent to dispose ViroView normally
        // This is correct for both tab switching and component unmount
        super.onDetachedFromWindow();

        android.util.Log.i(TAG, "=== onDetachedFromWindow END ===");
    }

    /**
     * onARSessionError: the AR session could not start. {@code error} is one of
     * ViroViewARCore.StartupError's names (CAMERA_PERMISSIONS_NOT_GRANTED, ARCORE_NOT_SUPPORTED,
     * ARCORE_NOT_INSTALLED, ARCORE_USER_DECLINED_INSTALL, ...).
     */
    void emitARSessionError(String error, String message) {
        WritableMap event = Arguments.createMap();
        event.putString("error", error);
        event.putString("message", message);
        try {
            ViroEventEmitter.emit(mReactContext, getId(), "onARSessionError", event);
        } catch (Exception e) {
            android.util.Log.e(TAG, "Failed to emit onARSessionError: " + e.getMessage());
        }
    }

    public void dispose() {
        // Clear the window detachment flag since this is a permanent disposal
        mWasDetachedFromWindow = false;
        mRecordingScene = null;

        // Disable rotation listener
        if (mRotationListener != null) {
            mRotationListener.disable();
            mRotationListener = null;
        }

        // The parent's onDetachedFromWindow() will be called by the view system
        // when the component is actually removed, so we don't need to call it here
    }

    public void setAutoFocusEnabled(boolean enabled) {
        mAutoFocusEnabled = enabled;
        // mGLInitialized can be true while the AR view has already been torn down (e.g. the
        // renderer-start callback fires after a background/foreground transition or after the
        // navigator was detached). Guard against a null view to avoid an NPE in
        // setCameraAutoFocusEnabled (GitHub #478); defer until the view is available again.
        ViroViewARCore arView = getARView();
        if (mGLInitialized && arView != null) {
            arView.setCameraAutoFocusEnabled(mAutoFocusEnabled);
        } else {
            mNeedsAutoFocusToggle = true;
        }
    }

    public void setOcclusionMode(String mode) {
        android.util.Log.i(TAG, "[OCCLUSION] setOcclusionMode called with mode string: '" + mode + "'");
        mOcclusionMode = ARScene.OcclusionMode.DISABLED;
        if (mode != null) {
            String modeLower = mode.toLowerCase();
            android.util.Log.i(TAG, "[OCCLUSION] mode.toLowerCase(): '" + modeLower + "'");
            switch (modeLower) {
                case "depthbased":
                    mOcclusionMode = ARScene.OcclusionMode.DEPTH_BASED;
                    android.util.Log.i(TAG, "[OCCLUSION] Set to DEPTH_BASED");
                    break;
                case "peopleonly":
                    mOcclusionMode = ARScene.OcclusionMode.PEOPLE_ONLY;
                    android.util.Log.i(TAG, "[OCCLUSION] Set to PEOPLE_ONLY");
                    break;
                case "disabled":
                default:
                    mOcclusionMode = ARScene.OcclusionMode.DISABLED;
                    android.util.Log.i(TAG, "[OCCLUSION] Set to DISABLED (matched case: '" + modeLower + "')");
                    break;
            }
        } else {
            android.util.Log.i(TAG, "[OCCLUSION] mode was NULL, using DISABLED");
        }
        android.util.Log.i(TAG, "[OCCLUSION] Final mOcclusionMode: " + mOcclusionMode + ", mGLInitialized: " + mGLInitialized);
        // If GL is initialized, apply immediately; otherwise queue for later
        if (mGLInitialized) {
            applyOcclusionMode();
        } else {
            mNeedsOcclusionModeToggle = true;
        }
    }

    private boolean mFrontCameraEnabled = false;

    public boolean isFrontCameraEnabled() {
        return mFrontCameraEnabled;
    }

    public void setFrontCameraEnabled(boolean enabled) {
        mFrontCameraEnabled = enabled;
        for (int i = 0; i < getChildCount(); i++) {
            android.view.View child = getChildAt(i);
            if (child instanceof com.viromedia.bridge.component.node.VRTARScene) {
                ((com.viromedia.bridge.component.node.VRTARScene) child).setFrontCameraEnabled(enabled);
            }
        }
    }

    public void setDepthEnabled(boolean enabled) {
        mDepthEnabled = enabled;
        android.util.Log.i(TAG, "[OCCLUSION] setDepthEnabled: " + enabled + ", mGLInitialized: " + mGLInitialized);
        if (mGLInitialized) {
            applyOcclusionMode();
        } else {
            mNeedsDepthEnabledToggle = true;
        }
    }

    /**
     * Compute the effective occlusion mode based on occlusionMode prop and depthEnabled prop.
     * Explicit occlusionMode always takes precedence over depthEnabled.
     */
    private ARScene.OcclusionMode computeEffectiveOcclusionMode() {
        if (mOcclusionMode == ARScene.OcclusionMode.DEPTH_BASED) return ARScene.OcclusionMode.DEPTH_BASED;
        if (mOcclusionMode == ARScene.OcclusionMode.PEOPLE_ONLY) return ARScene.OcclusionMode.PEOPLE_ONLY;
        if (mDepthEnabled) return ARScene.OcclusionMode.DEPTH_ONLY;
        return ARScene.OcclusionMode.DISABLED;
    }

    /**
     * Apply effective occlusion mode to all existing ARScenes.
     * Called either immediately when GL is ready, or deferred via onSuccess callback.
     */
    private void applyOcclusionMode() {
        ARScene.OcclusionMode effective = computeEffectiveOcclusionMode();
        android.util.Log.i(TAG, "[OCCLUSION] applyOcclusionMode: applying effective mode " + effective + " to " + getChildCount() + " children");
        for (int i = 0; i < getChildCount(); i++) {
            View child = getChildAt(i);
            if (child instanceof VRTARScene) {
                android.util.Log.i(TAG, "[OCCLUSION] applyOcclusionMode: applying to VRTARScene child " + i);
                ((VRTARScene) child).setOcclusionMode(effective);
            }
        }
    }

    /**
     * Get the current effective occlusion mode. Used when adding new scenes so they
     * inherit the navigator's occlusion setting.
     */
    public ARScene.OcclusionMode getOcclusionMode() {
        return computeEffectiveOcclusionMode();
    }

    // Cloud Anchor Support

    private String mCloudAnchorProvider = "none";
    private String mRvApiKey = null;
    private String mRvProjectId = null;
    private String mRvEndpoint = null;
    private boolean mGeoProviderApplied = false;
    private static final String TAG = "ViroAR";
    // Below this horizontal component (about 80 degrees of pitch) the camera's
    // forward axis has no useful compass bearing.
    private static final double CAMERA_HEADING_MIN_HORIZONTAL = 0.17;

    // ReactVision GPS pose support
    private LocationManager mLocationManager = null;
    private LocationListener mLocationListener = null;
    private SensorManager mSensorManager = null;
    private SensorEventListener mSensorListener = null;
    private double mLastHeading = 0.0;
    // -1 until the first rotation-vector event: native treats a negative
    // accuracy as "no valid heading" rather than a perfect one.
    private double mLastHeadingAccuracy = -1.0;
    // Compass bearing of the back camera's forward axis, for AR recordings.
    // Accuracy -1 while there is none, or the camera points too far up or down
    // for a bearing to mean anything.
    private double mLastCameraHeading = 0.0;
    private double mLastCameraHeadingAccuracy = -1.0;
    private double mLastLat = 0.0;
    private double mLastLng = 0.0;
    private double mLastAlt = 0.0;
    private double mLastHorizAcc = 0.0;
    private double mLastVertAcc = 0.0;
    // WS-D: Android equivalent of iOS's "reduced accuracy" (Precise Location off) —
    // only ACCESS_COARSE_LOCATION granted, forcing NETWORK_PROVIDER instead of GPS_PROVIDER,
    // so horizontalAccuracy will stay coarse and never cross the geospatial threshold.
    private boolean mLocationAccuracyReduced = false;

    public void setCloudAnchorProvider(String provider) {
        mCloudAnchorProvider = provider != null ? provider.toLowerCase() : "none";

        Log.i(TAG, "Setting cloud anchor provider: " + mCloudAnchorProvider);

        if ("arcore".equals(mCloudAnchorProvider)) {
            Log.i(TAG, "ARCore Cloud Anchors provider enabled");

            // Check if API key is configured in AndroidManifest
            try {
                android.content.pm.ApplicationInfo ai = getContext().getPackageManager()
                    .getApplicationInfo(getContext().getPackageName(), android.content.pm.PackageManager.GET_META_DATA);
                if (ai.metaData != null) {
                    String apiKey = ai.metaData.getString("com.google.android.ar.API_KEY");
                    if (apiKey != null && !apiKey.isEmpty()) {
                        Log.i(TAG, "ARCore API key found in AndroidManifest.xml (length: " + apiKey.length() + ")");
                    } else {
                        Log.w(TAG, "WARNING: com.google.android.ar.API_KEY not found in AndroidManifest.xml. Cloud anchors will not work!");
                    }
                } else {
                    Log.w(TAG, "WARNING: No meta-data found in AndroidManifest.xml. Cloud anchors may not work!");
                }
            } catch (Exception e) {
                Log.w(TAG, "Could not check for ARCore API key: " + e.getMessage());
            }
        } else if ("reactvision".equals(mCloudAnchorProvider)) {
            Log.i(TAG, "ReactVision Cloud Anchors provider enabled");
            // libreactvisioncca.so is a dynamic dependency of libviro_renderer.so and is
            // loaded transitively by the linker, but Android only calls JNI_OnLoad for
            // libraries explicitly loaded via System.loadLibrary. Without this call g_jvm
            // stays null and all JNI network calls fail with "JNI unavailable".
            try {
                System.loadLibrary("reactvisioncca");
            } catch (UnsatisfiedLinkError e) {
                Log.w(TAG, "Could not load libreactvisioncca.so: " + e.getMessage());
            }

            // Read ReactVision credentials from AndroidManifest meta-data. A Studio
            // session stands in for them, so their absence is only worth a warning
            // without one.
            boolean hasSession = VRTStudioModule.hasStudioSession();
            try {
                android.content.pm.ApplicationInfo ai = getContext().getPackageManager()
                    .getApplicationInfo(getContext().getPackageName(), android.content.pm.PackageManager.GET_META_DATA);
                if (ai.metaData != null) {
                    mRvApiKey = ai.metaData.getString("com.reactvision.RVApiKey");
                    mRvProjectId = ai.metaData.getString("com.reactvision.RVProjectId");
                    mRvEndpoint = ai.metaData.getString("com.reactvision.RVEndpoint");
                    if (mRvApiKey != null && !mRvApiKey.isEmpty()) {
                        Log.i(TAG, "ReactVision API key found in AndroidManifest.xml");
                    } else if (!hasSession) {
                        Log.w(TAG, "WARNING: com.reactvision.RVApiKey not found in AndroidManifest.xml. ReactVision cloud anchors will not work!");
                    }
                } else if (!hasSession) {
                    Log.w(TAG, "WARNING: No meta-data found in AndroidManifest.xml. ReactVision cloud anchors may not work!");
                }
            } catch (Exception e) {
                Log.w(TAG, "Could not check for ReactVision credentials: " + e.getMessage());
            }

            // Configure the AR scene if it is already available; otherwise the credentials
            // are stored in mRvApiKey/mRvProjectId and applied lazily in host/resolve.
            ARScene arScene = getCurrentARScene();
            ensureRvConfigApplied(arScene);
        } else {
            Log.i(TAG, "Cloud Anchors disabled");
        }
    }

    /**
     * Get the current ARScene from the active VRTARScene child.
     */
    private ARScene getCurrentARScene() {
        VRTARScene currentScene = null;
        for (int i = 0; i < getChildCount(); i++) {
            View child = getChildAt(i);
            if (child instanceof VRTARScene) {
                currentScene = (VRTARScene) child;
                break;
            }
        }
        // A detach (tab switch, screen pushed on top) tears the scene down and zeroes its
        // native ref while the view stays a child until React drops it. Handing that
        // ARScene to a queued module call made the JNI dereference null (SIGSEGV).
        if (currentScene != null && !currentScene.isTornDown()) {
            return (ARScene) currentScene.getNativeScene();
        }
        return null;
    }

    // Re-sent on every call rather than latched. The native side now queues the
    // config until the AR session exists, but a latch once masked a dropped call
    // and left the session without credentials for the navigator's life. The
    // C++ setter is idempotent, so re-sending is cheap.
    // Sent without a key while a Studio session exists: the renderer then
    // creates the provider on the session, and one set after the first call is
    // picked up by the next. With neither, the renderer would warn per call.
    private void ensureRvConfigApplied(ARScene arScene) {
        if (!"reactvision".equals(mCloudAnchorProvider)) return;
        if (arScene == null) return;
        if ((mRvApiKey == null || mRvApiKey.isEmpty()) && !VRTStudioModule.hasStudioSession()) return;
        arScene.setReactVisionConfig(mRvApiKey != null ? mRvApiKey : "",
                mRvProjectId != null ? mRvProjectId : "",
                mRvEndpoint != null ? mRvEndpoint : "");
    }

    private void ensureGeoProviderApplied(ARScene arScene) {
        if (mGeoProviderApplied) return;
        if (!"reactvision".equals(mGeospatialAnchorProvider)) return;
        if (arScene == null) return;
        if (mRvApiKey == null || mRvApiKey.isEmpty()) return;
        // setReactVisionConfig queues credentials on renderer thread first;
        // setGeospatialAnchorProvider queues provider init after it (FIFO).
        arScene.setReactVisionConfig(mRvApiKey, mRvProjectId != null ? mRvProjectId : "",
                mRvEndpoint != null ? mRvEndpoint : "");
        arScene.setGeospatialAnchorProvider("reactvision");
        mGeoProviderApplied = true;
    }

    /**
     * Improvement 2: split the "message|StateString" encoding produced by the C++ layer
     * (encodeError in VROCloudAnchorProviderReactVision.cpp) into a [message, state] pair.
     * Falls back to [raw, "ErrorInternal"] if the separator is absent (e.g. ARCore errors).
     */
    private static String[] splitErrorState(String raw) {
        if (raw == null) return new String[]{"Unknown error", "ErrorInternal"};
        int sep = raw.lastIndexOf('|');
        if (sep >= 0) {
            return new String[]{raw.substring(0, sep), raw.substring(sep + 1)};
        }
        return new String[]{raw, "ErrorInternal"};
    }

    public void hostCloudAnchor(String anchorId, int ttlDays,
                                ARSceneNavigatorModule.CloudAnchorCallback callback) {
        if (!"arcore".equals(mCloudAnchorProvider) && !"reactvision".equals(mCloudAnchorProvider)) {
            callback.onFailure("Cloud anchor provider not configured. Set cloudAnchorProvider='arcore' or 'reactvision' to enable.",
                               "ErrorInternal");
            return;
        }

        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFailure("AR scene not available", "ErrorInternal");
            return;
        }

        ensureRvConfigApplied(arScene);

        // Host the anchor via the configured cloud anchor provider
        // The native layer handles anchor lookup by ID
        arScene.hostCloudAnchorById(anchorId, ttlDays, new ARScene.CloudAnchorHostListener() {
            @Override
            public void onSuccess(ARAnchor cloudAnchor, ARNode arNode) {
                // RVCA sets anchor.setId(cloudId) alongside setCloudAnchorId(cloudId).
                // On Android, getCloudAnchorId() can be null due to VROARAnchorARCore
                // field shadowing; fall back to getAnchorId() which is set to cloudId
                // via the non-shadowed VROARAnchor::_id field.
                String cloudId = cloudAnchor.getCloudAnchorId();
                if (cloudId == null || cloudId.isEmpty()) {
                    cloudId = cloudAnchor.getAnchorId();
                }
                callback.onSuccess(cloudId);
            }

            @Override
            public void onFailure(String error) {
                // Improvement 2: split "message|StateString" encoded by C++ layer
                String[] parts = splitErrorState(error);
                callback.onFailure(parts[0], parts[1]);
            }
        });
    }

    // The scene the running recording was started on. Its screen can close before the stop
    // arrives: the scene's dispose() then finishes the files, and stopRecording() still has
    // to reach that scene to hand back their result, since getCurrentARScene() no longer can.
    private volatile ARScene mRecordingScene;

    public interface RecordingCallback {
        void onSuccess();
        void onFailure(String error);
    }

    /**
     * Records the AR session (video + IMU + tracked pose) to local storage — see
     * ViroWorkspace/plans/viro-ar-recording-playback-plan.md. Not to be confused with
     * startVideoRecording/stopVideoRecording above, which capture the rendered screen only.
     */
    public void startRecording(String outputDir, boolean depth, RecordingCallback callback) {
        ARScene.RecordingOptions options = new ARScene.RecordingOptions();
        options.depth = depth;
        startRecording(outputDir, options, callback);
    }

    public void startRecording(String outputDir, ARScene.RecordingOptions options, RecordingCallback callback) {
        mRecordingScene = null;
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFailure("AR scene not available");
            return;
        }
        arScene.startRecording(outputDir, getContext(), options, new ARScene.RecordingStartListener() {
            @Override
            public void onSuccess() {
                mRecordingScene = arScene;
                callback.onSuccess();
            }

            @Override
            public void onFailure(String error) {
                callback.onFailure(error);
            }
        });
    }

    public interface RecordingStopListener {
        /** Null when there was no AR scene to stop. */
        void onStopped(ARScene.RecordingResult result);
    }

    /**
     * Call on the UI thread. Finishing the files can take hundreds of milliseconds, so it
     * runs on a background thread, which calls the listener.
     */
    public void stopRecording(final RecordingStopListener listener) {
        final ARScene recordingScene = mRecordingScene;
        mRecordingScene = null;
        final ARScene arScene = recordingScene != null ? recordingScene : getCurrentARScene();
        if (arScene == null) {
            listener.onStopped(null);
            return;
        }
        new Thread(() -> listener.onStopped(arScene.stopRecording()), "ViroStopRecording").start();
    }

    /** The scene of the recording started last, until it is stopped. */
    public ARScene getRecordingScene() {
        return mRecordingScene;
    }

    /** Null when there is no AR scene. */
    public ARScene.CaptureConditions getCaptureConditions() {
        ARScene arScene = getCurrentARScene();
        return arScene != null ? arScene.getCaptureConditions() : null;
    }

    public boolean isRecordingSupported(boolean depth) {
        ARScene arScene = getCurrentARScene();
        return arScene != null && arScene.isRecordingSupported(depth);
    }

    /**
     * The recording state, in the vocabulary JS declares.
     *
     * This used to return the Java enum's own name — NONE/RECORDING/IO_ERROR/UNSUPPORTED —
     * while iOS returned None/Recording/IOError/Unsupported, so the same call answered
     * differently per platform and no JS code could switch on it. Mapped by hand here,
     * the way getEarthTrackingState() below already does.
     */
    public String getRecordingStatus() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return "Unsupported";
        }
        switch (arScene.getRecordingStatus()) {
            case RECORDING:
                return "Recording";
            case IO_ERROR:
                return "IOError";
            case UNSUPPORTED:
                return "Unsupported";
            case NONE:
            default:
                return "None";
        }
    }

    /** "progress|message" for a resolve in flight, empty when none is. */
    public String getCloudAnchorStatus() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return "";
        }
        return arScene.getCloudAnchorStatus();
    }

    public void resolveCloudAnchor(String cloudAnchorId,
                                   ARSceneNavigatorModule.CloudAnchorResolveCallback callback) {
        if (!"arcore".equals(mCloudAnchorProvider) && !"reactvision".equals(mCloudAnchorProvider)) {
            callback.onFailure("Cloud anchor provider not configured. Set cloudAnchorProvider='arcore' or 'reactvision' to enable.",
                               "ErrorInternal");
            return;
        }

        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFailure("AR scene not available", "ErrorInternal");
            return;
        }

        ensureRvConfigApplied(arScene);

        // Resolve the cloud anchor via the configured provider
        arScene.resolveCloudAnchor(cloudAnchorId, new ARScene.CloudAnchorResolveListener() {
            @Override
            public void onSuccess(ARAnchor anchor, ARNode arNode, String resolvedTransform) {
                WritableMap anchorData = ARUtils.mapFromARAnchor(anchor);
                // WS-C: lets the caller thread this straight into loadWorldMeshFromFile().
                anchorData.putString("resolvedTransform", resolvedTransform);
                callback.onSuccess(anchorData);
            }

            @Override
            public void onFailure(String error) {
                // Improvement 2: split "message|StateString" encoded by C++ layer
                String[] parts = splitErrorState(error);
                callback.onFailure(parts[0], parts[1]);
            }
        });
    }

    public void cancelCloudAnchorOperations() {
        // Cancels ReactVision hosts, resolves and an open scan window; each pending one reports
        // ErrorCancelled. ARCore's own cloud anchor tasks have no cancel and run to their end.
        ARScene arScene = getCurrentARScene();
        if (arScene == null) return;
        arScene.rvCancelOperations();
    }

    // ========================================================================
    // Geospatial API Support
    // ========================================================================

    private String mGeospatialAnchorProvider = "none";

    public void setGeospatialAnchorProvider(String provider) {
        mGeoProviderApplied = false;
        mGeospatialAnchorProvider = provider != null ? provider.toLowerCase() : "none";

        Log.i(TAG, "Setting geospatial anchor provider: " + mGeospatialAnchorProvider);

        if ("arcore".equals(mGeospatialAnchorProvider)) {
            Log.i(TAG, "ARCore Geospatial provider enabled");
            stopRVLocationUpdates();

            // Check if API key is configured in AndroidManifest
            try {
                android.content.pm.ApplicationInfo ai = getContext().getPackageManager()
                    .getApplicationInfo(getContext().getPackageName(), android.content.pm.PackageManager.GET_META_DATA);
                if (ai.metaData != null) {
                    String apiKey = ai.metaData.getString("com.google.android.ar.API_KEY");
                    if (apiKey != null && !apiKey.isEmpty()) {
                        Log.i(TAG, "ARCore API key found in AndroidManifest.xml (length: " + apiKey.length() + ")");
                    } else {
                        Log.w(TAG, "WARNING: com.google.android.ar.API_KEY not found in AndroidManifest.xml. Geospatial features will not work!");
                    }
                } else {
                    Log.w(TAG, "WARNING: No meta-data found in AndroidManifest.xml. Geospatial features may not work!");
                }
            } catch (Exception e) {
                Log.w(TAG, "Could not check for ARCore API key: " + e.getMessage());
            }
        } else if ("reactvision".equals(mGeospatialAnchorProvider)) {
            Log.i(TAG, "ReactVision Geospatial provider enabled");

            // Read ReactVision credentials from AndroidManifest meta-data
            try {
                android.content.pm.ApplicationInfo ai = getContext().getPackageManager()
                    .getApplicationInfo(getContext().getPackageName(), android.content.pm.PackageManager.GET_META_DATA);
                if (ai.metaData != null) {
                    String rvApiKey   = ai.metaData.getString("com.reactvision.RVApiKey");
                    String rvProjectId = ai.metaData.getString("com.reactvision.RVProjectId");
                    String rvEndpoint = ai.metaData.getString("com.reactvision.RVEndpoint");
                    if (rvApiKey != null && !rvApiKey.isEmpty()) {
                        Log.i(TAG, "ReactVision API key found in AndroidManifest.xml");
                        // Push credentials then activate the geospatial provider.
                        // Both calls dispatch to the renderer thread in FIFO order, so
                        // setGeospatialAnchorProvider always runs after setReactVisionConfig.
                        ARScene arScene = getCurrentARScene();
                        if (arScene != null) {
                            arScene.setReactVisionConfig(rvApiKey,
                                rvProjectId != null ? rvProjectId : "",
                                rvEndpoint != null ? rvEndpoint : "");
                            arScene.setGeospatialAnchorProvider("reactvision");
                        } else {
                            // Store for lazy application once the scene becomes available.
                            mRvApiKey     = rvApiKey;
                            mRvProjectId  = rvProjectId != null ? rvProjectId : "";
                        }
                    } else {
                        Log.w(TAG, "WARNING: com.reactvision.RVApiKey not found in AndroidManifest.xml. ReactVision Geospatial will not work!");
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "Could not check for ReactVision credentials: " + e.getMessage());
            }
            // Start GPS + compass updates for getCameraGeospatialPose()
            startRVLocationUpdates();
        } else {
            Log.i(TAG, "Geospatial provider disabled");
            stopRVLocationUpdates();
        }
    }

    /**
     * WS-D: true if only approximate location is granted (ACCESS_COARSE_LOCATION
     * without ACCESS_FINE_LOCATION) — horizontalAccuracy will stay coarse and
     * geospatial tracking will never leave Localizing. App should surface an
     * explicit error instead of waiting.
     */
    public boolean isLocationAccuracyReduced() {
        return mLocationAccuracyReduced;
    }

    public boolean isGeospatialModeSupported() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return false;
        }
        return arScene.isGeospatialModeSupported();
    }

    public void setGeospatialModeEnabled(boolean enabled) {
        mGeospatialModeEnabled = enabled;
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            // Queue for later when scene becomes available
            mNeedsGeospatialModeToggle = true;
            Log.i(TAG, "Geospatial mode queued for later: " + (enabled ? "enabled" : "disabled"));
            return;
        }
        applyGeospatialModeEnabled();
    }

    private void applyGeospatialModeEnabled() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            Log.w(TAG, "Cannot apply geospatial mode: AR scene not available");
            return;
        }
        arScene.setGeospatialModeEnabled(mGeospatialModeEnabled);
        Log.i(TAG, "Geospatial mode applied: " + (mGeospatialModeEnabled ? "enabled" : "disabled"));
    }

    private void startRVLocationUpdates() {
        if (mLocationManager != null) return; // already started
        try {
            android.content.Context ctx = getContext();
            mLocationManager = (LocationManager) ctx.getSystemService(android.content.Context.LOCATION_SERVICE);
            if (mLocationManager == null) return;

            mLocationListener = new LocationListener() {
                @Override
                public void onLocationChanged(Location location) {
                    mLastLat      = location.getLatitude();
                    mLastLng      = location.getLongitude();
                    mLastAlt      = location.getAltitude();
                    mLastHorizAcc = location.getAccuracy();
                    mLastVertAcc  = location.hasVerticalAccuracy()
                                    ? location.getVerticalAccuracyMeters() : mLastHorizAcc;
                    pushLocationToNative();
                }
                @Override public void onStatusChanged(String p, int s, Bundle e) {}
                @Override public void onProviderEnabled(String p) {}
                @Override public void onProviderDisabled(String p) {}
            };

            boolean hasFine = ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                              == PackageManager.PERMISSION_GRANTED;
            boolean hasCoarse = ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                                == PackageManager.PERMISSION_GRANTED;
            if (hasFine) {
                mLocationAccuracyReduced = false;
                // Some devices have no GPS provider, or have it switched off.
                String provider = mLocationManager.getAllProviders().contains(LocationManager.GPS_PROVIDER)
                        && mLocationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)
                        ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
                mLocationManager.requestLocationUpdates(provider,
                        1000L, 0f, mLocationListener, Looper.getMainLooper());
            } else if (hasCoarse) {
                mLocationAccuracyReduced = true;
                mLocationManager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER,
                        1000L, 0f, mLocationListener, Looper.getMainLooper());
            } else {
                Log.w(TAG, "No location permission — ReactVision GPS pose unavailable");
                mLocationManager = null;
                mLocationListener = null;
                return;
            }

            // Heading from rotation vector sensor (fuses gyro + compass)
            mSensorManager = (SensorManager) ctx.getSystemService(android.content.Context.SENSOR_SERVICE);
            if (mSensorManager != null) {
                Sensor rotSensor = mSensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
                if (rotSensor != null) {
                    mSensorListener = new SensorEventListener() {
                        private final float[] rotMatrix = new float[9];
                        private final float[] orientation = new float[3];
                        @Override
                        public void onSensorChanged(SensorEvent event) {
                            SensorManager.getRotationMatrixFromVector(rotMatrix, event.values);
                            SensorManager.getOrientation(rotMatrix, orientation);
                            double azimuthRad = orientation[0]; // radians, North=0, clockwise
                            double heading = Math.toDegrees(azimuthRad);
                            if (heading < 0) heading += 360.0;
                            mLastHeading = heading;
                            // Accuracy from sensor accuracy level (approximate degrees)
                            mLastHeadingAccuracy = event.accuracy == SensorManager.SENSOR_STATUS_ACCURACY_HIGH ? 5.0
                                    : event.accuracy == SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM ? 15.0 : 45.0;
                            // The camera looks along the device's -Z axis. rotMatrix maps
                            // device axes into East-North-Up, so its third column is +Z
                            // in ENU and the camera's forward is minus that.
                            double east = -rotMatrix[2];
                            double north = -rotMatrix[5];
                            if (Math.hypot(east, north) < CAMERA_HEADING_MIN_HORIZONTAL) {
                                mLastCameraHeadingAccuracy = -1.0;
                            } else {
                                double bearing = Math.toDegrees(Math.atan2(east, north));
                                mLastCameraHeading = bearing < 0 ? bearing + 360.0 : bearing;
                                // values[4] is the sensor's own heading accuracy in
                                // radians, where the device reports one
                                mLastCameraHeadingAccuracy = event.values.length > 4 && event.values[4] > 0
                                        ? Math.toDegrees(event.values[4]) : mLastHeadingAccuracy;
                            }
                            pushLocationToNative();
                        }
                        @Override public void onAccuracyChanged(Sensor s, int a) {}
                    };
                    mSensorManager.registerListener(mSensorListener, rotSensor,
                            SensorManager.SENSOR_DELAY_UI, new Handler(Looper.getMainLooper()));
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Failed to start location updates: " + e.getMessage());
            // Release what was registered and clear the fields so a later start can retry.
            stopRVLocationUpdates();
        }
    }

    private void stopRVLocationUpdates() {
        if (mLocationManager != null && mLocationListener != null) {
            try { mLocationManager.removeUpdates(mLocationListener); } catch (Exception ignored) {}
        }
        if (mSensorManager != null && mSensorListener != null) {
            mSensorManager.unregisterListener(mSensorListener);
        }
        mLocationManager = null;
        mLocationListener = null;
        mSensorManager = null;
        mSensorListener = null;
    }

    private void pushLocationToNative() {
        ARScene arScene = getCurrentARScene();
        if (arScene != null) {
            arScene.setLastKnownLocation(mLastLat, mLastLng, mLastAlt,
                                         mLastHorizAcc, mLastVertAcc,
                                         mLastHeading, mLastHeadingAccuracy);
            arScene.setCameraHeading(mLastCameraHeading, mLastCameraHeadingAccuracy);
        }
    }

    public String getEarthTrackingState() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return "Stopped";
        }
        ARScene.EarthTrackingState state = arScene.getEarthTrackingState();
        switch (state) {
            case ENABLED:
                return "Enabled";
            case PAUSED:
                return "Paused";
            case LOCALIZING:
                return "Localizing";
            case STOPPED:
            default:
                return "Stopped";
        }
    }

    public void getCameraGeospatialPose(ARSceneNavigatorModule.GeospatialPoseCallback callback) {
        if ("none".equals(mGeospatialAnchorProvider)) {
            callback.onFailure("Geospatial provider not configured. Set geospatialAnchorProvider to enable.");
            return;
        }

        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFailure("AR scene not available");
            return;
        }

        ensureGeoProviderApplied(arScene);
        arScene.getCameraGeospatialPose(new ARScene.GeospatialPoseListener() {
            @Override
            public void onSuccess(ARScene.GeospatialPose pose) {
                callback.onSuccess(pose);
            }

            @Override
            public void onFailure(String error) {
                callback.onFailure(error);
            }
        });
    }

    public void checkVPSAvailability(double latitude, double longitude,
                                      ARSceneNavigatorModule.VPSAvailabilityCallback callback) {
        if ("none".equals(mGeospatialAnchorProvider)) {
            callback.onResult("Unknown");
            return;
        }

        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onResult("Unknown");
            return;
        }

        arScene.checkVPSAvailability(latitude, longitude, new ARScene.VPSAvailabilityListener() {
            @Override
            public void onResult(ARScene.VPSAvailability availability) {
                switch (availability) {
                    case AVAILABLE:
                        callback.onResult("Available");
                        break;
                    case UNAVAILABLE:
                        callback.onResult("Unavailable");
                        break;
                    default:
                        callback.onResult("Unknown");
                        break;
                }
            }
        });
    }

    public void createGeospatialAnchor(double latitude, double longitude, double altitude,
                                        float[] quaternion,
                                        ARSceneNavigatorModule.GeospatialAnchorCallback callback) {
        if ("none".equals(mGeospatialAnchorProvider)) {
            callback.onFailure("Geospatial provider not configured. Set geospatialAnchorProvider prop to enable.");
            return;
        }

        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFailure("AR scene not available");
            return;
        }

        ensureGeoProviderApplied(arScene);
        arScene.createGeospatialAnchor(latitude, longitude, altitude, quaternion,
            new ARScene.GeospatialAnchorListener() {
                @Override
                public void onSuccess(ARScene.GeospatialAnchor anchor) {
                    callback.onSuccess(anchor);
                }

                @Override
                public void onFailure(String error) {
                    callback.onFailure(error);
                }
            });
    }

    public void hostGeospatialAnchor(double latitude, double longitude, double altitude,
                                      String altitudeMode,
                                      ARSceneNavigatorModule.HostGeospatialAnchorCallback callback) {
        if (!"reactvision".equals(mGeospatialAnchorProvider)) {
            callback.onFailure("hostGeospatialAnchor requires the ReactVision geospatial provider.");
            return;
        }
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFailure("AR scene not available");
            return;
        }
        ensureGeoProviderApplied(arScene);
        arScene.hostGeospatialAnchor(latitude, longitude, altitude, altitudeMode,
            new ARScene.HostGeospatialAnchorListener() {
                @Override public void onSuccess(String platformUuid) { callback.onSuccess(platformUuid); }
                @Override public void onFailure(String error) { callback.onFailure(error); }
            });
    }

    public void resolveGeospatialAnchor(String platformUuid, float[] quaternion,
                                         ARSceneNavigatorModule.GeospatialAnchorCallback callback) {
        if (!"reactvision".equals(mGeospatialAnchorProvider)) {
            callback.onFailure("resolveGeospatialAnchor requires the ReactVision geospatial provider.");
            return;
        }
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFailure("AR scene not available");
            return;
        }
        ensureGeoProviderApplied(arScene);
        arScene.resolveGeospatialAnchor(platformUuid, quaternion,
            new ARScene.GeospatialAnchorListener() {
                @Override public void onSuccess(ARScene.GeospatialAnchor anchor) { callback.onSuccess(anchor); }
                @Override public void onFailure(String error) { callback.onFailure(error); }
            });
    }

    public void createTerrainAnchor(double latitude, double longitude, double altitudeAboveTerrain,
                                     float[] quaternion,
                                     ARSceneNavigatorModule.GeospatialAnchorCallback callback) {
        if ("none".equals(mGeospatialAnchorProvider)) {
            callback.onFailure("Geospatial provider not configured. Set geospatialAnchorProvider prop to enable.");
            return;
        }

        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFailure("AR scene not available");
            return;
        }

        arScene.createTerrainAnchor(latitude, longitude, altitudeAboveTerrain, quaternion,
            new ARScene.GeospatialAnchorListener() {
                @Override
                public void onSuccess(ARScene.GeospatialAnchor anchor) {
                    callback.onSuccess(anchor);
                }

                @Override
                public void onFailure(String error) {
                    callback.onFailure(error);
                }
            });
    }

    public void createRooftopAnchor(double latitude, double longitude, double altitudeAboveRooftop,
                                     float[] quaternion,
                                     ARSceneNavigatorModule.GeospatialAnchorCallback callback) {
        if ("none".equals(mGeospatialAnchorProvider)) {
            callback.onFailure("Geospatial provider not configured. Set geospatialAnchorProvider prop to enable.");
            return;
        }

        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFailure("AR scene not available");
            return;
        }

        arScene.createRooftopAnchor(latitude, longitude, altitudeAboveRooftop, quaternion,
            new ARScene.GeospatialAnchorListener() {
                @Override
                public void onSuccess(ARScene.GeospatialAnchor anchor) {
                    callback.onSuccess(anchor);
                }

                @Override
                public void onFailure(String error) {
                    callback.onFailure(error);
                }
            });
    }

    public void removeGeospatialAnchor(String anchorId) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return;
        }
        arScene.removeGeospatialAnchor(anchorId);
    }

    public void rvGetGeospatialAnchor(String anchorId, ARScene.RvGeospatialCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) callback.onResult(false, "", "AR scene not available");
            return;
        }
        ensureGeoProviderApplied(arScene);
        arScene.rvGetGeospatialAnchor(anchorId, callback);
    }

    public void rvFindNearbyGeospatialAnchors(double lat, double lng, double radius, int limit,
                                               ARScene.RvGeospatialCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) callback.onResult(false, "", "AR scene not available");
            return;
        }
        ensureGeoProviderApplied(arScene);
        arScene.rvFindNearbyGeospatialAnchors(lat, lng, radius, limit, callback);
    }

    public void rvUpdateGeospatialAnchor(String anchorId, String sceneAssetId, String sceneId,
                                          String name, String userAssetId,
                                          ARScene.RvGeospatialCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) callback.onResult(false, "", "AR scene not available");
            return;
        }
        ensureGeoProviderApplied(arScene);
        arScene.rvUpdateGeospatialAnchor(anchorId, sceneAssetId, sceneId, name, userAssetId, callback);
    }

    public void rvUploadAsset(String filePath, String assetType, String fileName,
                               String appUserId, ARScene.RvUploadAssetCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) callback.onResult(false, "", "", "AR scene not available");
            return;
        }
        ensureGeoProviderApplied(arScene);
        arScene.rvUploadAsset(filePath, assetType, fileName, appUserId, callback);
    }

    public void rvDeleteGeospatialAnchor(String anchorId, ARScene.RvGeospatialCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) callback.onResult(false, "", "AR scene not available");
            return;
        }
        ensureGeoProviderApplied(arScene);
        arScene.rvDeleteGeospatialAnchor(anchorId, callback);
    }

    public void rvListGeospatialAnchors(int limit, int offset, ARScene.RvGeospatialCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureGeoProviderApplied(arScene);
        arScene.rvListGeospatialAnchors(limit, offset, callback);
    }

    // Cloud anchor management
    public void rvStartScan() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) return;
        ensureRvConfigApplied(arScene);
        arScene.rvStartScan();
    }

    public void rvFinishScan(int ttlDays, ARScene.RvFinishScanCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvFinishScan(ttlDays, callback);
    }

    /**
     * Scan status or diagnostics, whichever was asked for, as the renderer's own JSON.
     *
     * No ensureRvConfigApplied: this reads state, and a reader should not be the thing that
     * configures the provider — if there is none, saying so is the answer.
     */
    public void rvGetScanJson(boolean diagnostics, ARScene.RvScanJsonCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) {
                callback.onResult(diagnostics ? "{\"valid\":false}"
                                              : "{\"available\":false,\"error\":\"AR scene not available\"}");
            }
            return;
        }
        if (diagnostics) {
            arScene.rvGetScanDiagnostics(callback);
        } else {
            arScene.rvGetScanStatus(callback);
        }
    }

    /**
     * Clears the world mesh so the next scan starts from an empty room. On the depth-image and
     * monocular paths that empties the fused room; Android has no mesh-anchor path. Does nothing
     * when no AR scene is mounted.
     */
    public void rvResetWorldMesh() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return;
        }
        arScene.resetWorldMesh();
    }

    /**
     * Whether a world mesh exists and how big it is, as JSON.
     *
     * Separate from {@link #rvGetScanJson} rather than a third flag on it: mesh capture is scene
     * state and answers even with no AR session, while the scan getters need one.
     */
    public void rvGetWorldMeshStatsJson(ARScene.RvScanJsonCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) {
                callback.onResult("{\"available\":false,\"reason\":\"AR scene not available\"}");
            }
            return;
        }
        arScene.rvGetWorldMeshStats(callback);
    }

    /**
     * Loads a downloaded {@code .rvmap}'s raw bytes for continuous VPS
     * localisation against the live camera. Resolves {@code {"success":...}}
     * as JSON, same shape as {@link #rvGetScanJson}.
     */
    public void rvLoadVPSMap(byte[] rvmapBytes, ARScene.RvScanJsonCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) callback.onResult("{\"success\":false,\"error\":\"AR scene not available\"}");
            return;
        }
        ensureRvConfigApplied(arScene);
        arScene.rvLoadVPSMap(rvmapBytes, callback);
    }

    /** Drops whatever {@link #rvLoadVPSMap} loaded. No ensureRvConfigApplied — same reasoning as {@link #rvGetScanJson}. */
    public void rvUnloadVPSMap() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) return;
        arScene.rvUnloadVPSMap();
    }

    /** The VPS location's mesh; see {@link ARScene#setVPSMapMesh}. False without a scene or for bytes that are not RVWM. */
    public boolean rvLoadVPSMapMesh(byte[] rvwmBytes, boolean occlusion, boolean physics) {
        ARScene arScene = getCurrentARScene();
        return arScene != null && arScene.setVPSMapMesh(rvwmBytes, occlusion, physics);
    }

    public void rvUnloadVPSMapMesh() {
        ARScene arScene = getCurrentARScene();
        if (arScene != null) arScene.clearVPSMapMesh();
    }

    /** The camera image's focal length and principal point, as JSON; see {@link ARScene#getCameraIntrinsics}. */
    public void getCameraIntrinsicsJson(ARScene.RvScanJsonCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onResult("{\"success\":false,\"error\":\"AR scene not available\"}");
            return;
        }
        arScene.getCameraIntrinsics(callback);
    }

    /** One AR camera image with its pose; see {@link ARScene#captureCameraFrame}. */
    public void captureCameraFrame(int maxSide, ARScene.CameraFrameCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFrame(null, 0, 0, null, null, 0);
            return;
        }
        arScene.captureCameraFrame(maxSide, callback);
    }

    // What setCameraZoom last set, for what draws over the view
    private volatile float mCameraZoom = 1;

    public float getCameraZoom() {
        return mCameraZoom;
    }

    /** Enlarges the camera image and the scene, as JSON; see {@link ARScene#setCameraZoom}. */
    public void setCameraZoomJson(float zoom, ARScene.RvScanJsonCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onResult("{\"success\":false,\"error\":\"AR scene not available\"}");
            return;
        }
        arScene.setCameraZoom(zoom, json -> {
            try {
                org.json.JSONObject result = new org.json.JSONObject(json);
                if (result.optBoolean("success")) mCameraZoom = (float) result.getDouble("zoom");
            } catch (org.json.JSONException e) {
                // The caller gets the answer as it came
            }
            callback.onResult(json);
        });
    }

    /** Turns the camera's torch on or off, as JSON; see {@link ARScene#setTorchEnabled}. */
    public void setTorchEnabledJson(boolean enabled, ARScene.RvScanJsonCallback callback) {
        if (enabled && !getContext().getPackageManager()
                .hasSystemFeature(android.content.pm.PackageManager.FEATURE_CAMERA_FLASH)) {
            callback.onResult("{\"success\":false,\"error\":\"This device has no torch\"}");
            return;
        }
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onResult("{\"success\":false,\"error\":\"AR scene not available\"}");
            return;
        }
        arScene.setTorchEnabled(enabled, callback);
    }

    /** One camera image for a VPS visual query; see {@link ARScene#captureVPSQueryFrame}. */
    public void rvCaptureVPSQueryFrame(int maxSide, ARScene.VPSQueryFrameCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onFrame(false, new byte[0], 0, 0, 0, 0, 0, 0, new float[16]);
            return;
        }
        arScene.captureVPSQueryFrame(maxSide, callback);
    }

    /** VPS server mode; see {@link ARScene#rvStartVPSServerSession}. */
    public void rvStartVPSServerSession(ARScene.RvScanJsonCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) callback.onResult("{\"success\":false,\"error\":\"AR scene not available\"}");
            return;
        }
        ensureRvConfigApplied(arScene);
        arScene.rvStartVPSServerSession(callback);
    }

    /** One backend fix; see {@link ARScene#rvReportVPSServerFix}. */
    public void rvReportVPSServerFix(float[] worldFromCamera, float[] mapFromCamera, int inliers,
                                     ARScene.RvScanJsonCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) callback.onResult("{\"success\":false,\"error\":\"AR scene not available\"}");
            return;
        }
        arScene.rvReportVPSServerFix(worldFromCamera, mapFromCamera, inliers, callback);
    }

    /** The latest continuous VPS localisation result, as JSON. No ensureRvConfigApplied — a reader shouldn't configure the provider. */
    public void rvGetVPSLocalization(ARScene.RvScanJsonCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            if (callback != null) callback.onResult("{\"available\":false,\"error\":\"AR scene not available\"}");
            return;
        }
        arScene.rvGetVPSLocalization(callback);
    }

    // CL-H: platform-native shared frames (Quest). No ensureRvConfigApplied —
    // these never reach the ReactVision backend, so the API key and project id
    // that cloud anchors need are irrelevant here.
    public void rvCreateSharedFrame(String groupId, ARScene.RvSharedFrameCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "", "AR scene not available"); return; }
        arScene.rvCreateSharedFrame(groupId, callback);
    }

    public void rvJoinSharedFrame(String groupId, ARScene.RvSharedFrameCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "", "AR scene not available"); return; }
        arScene.rvJoinSharedFrame(groupId, callback);
    }

    /** Receives the saved world mesh's path, or null and the reason. Called once, on any thread. */
    public interface WorldMeshFileCallback {
        void onResult(String filePath, String error);
    }

    /**
     * WS-C: serialize the current world mesh to a cache file, ready to pass straight into
     * rvUploadAsset(). locationTransformCsv is the value {@link ARScene.RvFinishScanCallback}
     * returned. The mesh is the one at the time of the call; simplifying and writing it happen on
     * a background thread, since a whole room can take half a second or more.
     *
     * The error says which precondition failed: "there is no AR scene" and "the mesh has no
     * geometry yet" ask the caller for opposite things.
     */
    public void rvSnapshotWorldMeshToFile(String locationTransformCsv, WorldMeshFileCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            callback.onResult(null, "No AR scene is mounted");
            return;
        }

        final java.io.File cacheDir = getContext().getCacheDir();
        arScene.rvSnapshotWorldMeshAsync(locationTransformCsv, bytes -> {
            if (bytes == null || bytes.length == 0) {
                callback.onResult(null, "The world mesh is still empty - this device needs depth support, "
                        + "and the mesh takes a few seconds of looking around to accumulate");
                return;
            }

            java.io.File outFile = new java.io.File(cacheDir,
                    "rvmesh_" + java.util.UUID.randomUUID().toString() + ".bin");
            try (java.io.FileOutputStream fos = new java.io.FileOutputStream(outFile)) {
                fos.write(bytes);
            } catch (java.io.IOException e) {
                Log.w(TAG, "rvSnapshotWorldMeshToFile: failed to write cache file", e);
                outFile.delete();
                callback.onResult(null, "Could not write the mesh to the cache directory");
                return;
            }
            callback.onResult(outFile.getAbsolutePath(), null);
        });
    }

    /**
     * WS-C: reverse of {@link #rvSnapshotWorldMeshToFile} — read a resolved
     * mesh snapshot from a local file (downloaded by the app from the
     * resolved anchor's asset fileUrl) and attach it for physics + visual
     * occlusion. Requires world mesh to be enabled.
     */
    public boolean rvLoadWorldMeshFromFile(String filePath, String resolvedTransformCsv) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) return false;

        java.io.File inFile = new java.io.File(filePath);
        byte[] bytes = new byte[(int) inFile.length()];
        try (java.io.FileInputStream fis = new java.io.FileInputStream(inFile)) {
            int totalRead = 0;
            while (totalRead < bytes.length) {
                int n = fis.read(bytes, totalRead, bytes.length - totalRead);
                if (n < 0) break;
                totalRead += n;
            }
            return arScene.rvLoadWorldMesh(bytes, resolvedTransformCsv);
        } catch (java.io.IOException e) {
            Log.w(TAG, "rvLoadWorldMeshFromFile: failed to read file", e);
            return false;
        }
    }

    public void rvGetCloudAnchor(String anchorId, ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvGetCloudAnchor(anchorId, callback);
    }

    public void rvListCloudAnchors(int limit, int offset, ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvListCloudAnchors(limit, offset, callback);
    }

    public void rvUpdateCloudAnchor(String anchorId, String name, String description,
                                     boolean isPublic, ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvUpdateCloudAnchor(anchorId, name, description, isPublic, callback);
    }

    public void rvDeleteCloudAnchor(String anchorId, ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvDeleteCloudAnchor(anchorId, callback);
    }

    public void rvFindNearbyCloudAnchors(double lat, double lng, double radius, int limit,
                                          ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvFindNearbyCloudAnchors(lat, lng, radius, limit, callback);
    }

    public void rvGetProject(ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        if (mRvProjectId == null || mRvProjectId.isEmpty()) {
            if (callback != null) callback.onResult(false, "", "com.reactvision.RVProjectId not set in AndroidManifest.xml");
            return;
        }
        ensureRvConfigApplied(arScene);
        arScene.rvGetProject(mRvProjectId, callback);
    }

    public void rvGetScene(String sceneId, ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvGetScene(sceneId, callback);
    }

    public void rvGetSceneAssets(String sceneId, ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvGetSceneAssets(sceneId, callback);
    }

    public void rvAttachAssetToCloudAnchor(String anchorId, String fileUrl, long fileSize,
                                            String name, String assetType, String externalUserId,
                                            ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvAttachAssetToCloudAnchor(anchorId, fileUrl, fileSize, name, assetType, externalUserId, callback);
    }

    public void rvRemoveAssetFromCloudAnchor(String anchorId, String assetId,
                                              ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvRemoveAssetFromCloudAnchor(anchorId, assetId, callback);
    }

    public void rvTrackCloudAnchorResolution(String anchorId, boolean success, double confidence,
                                              int matchCount, int inlierCount, int processingTimeMs,
                                              String platform, String externalUserId,
                                              ARScene.RvCloudAnchorCallback callback) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) { if (callback != null) callback.onResult(false, "", "AR scene not available"); return; }
        ensureRvConfigApplied(arScene);
        arScene.rvTrackCloudAnchorResolution(anchorId, success, confidence, matchCount, inlierCount,
                processingTimeMs, platform, externalUserId, callback);
    }

    // ========================================================================
    // World Mesh API Support
    // ========================================================================

    private boolean mWorldMeshEnabled = false;
    private boolean mNeedsWorldMeshToggle = false;
    private int mWorldMeshStride = 4;
    private float mWorldMeshMinConfidence = 0.3f;
    private boolean mWorldMeshAccumulate = true;
    private float mWorldMeshVoxelSize = 0.0f;      // 0 = keep the renderer's default
    private int mWorldMeshMaxMemoryMB = 0;         // 0 = keep the renderer's default
    private float mWorldMeshMaxDepth = 5.0f;
    private double mWorldMeshUpdateIntervalMs = 100.0;
    private double mWorldMeshPersistenceMs = 500.0;
    private float mWorldMeshFriction = 0.5f;
    private float mWorldMeshRestitution = 0.3f;
    private String mWorldMeshCollisionTag = "world";
    private boolean mWorldMeshDebugDrawEnabled = false;
    private int mWorldMeshDebugDrawColor = Color.RED;

    public void setWorldMeshEnabled(boolean enabled) {
        mWorldMeshEnabled = enabled;
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            mNeedsWorldMeshToggle = true;
            Log.i(TAG, "World mesh mode queued for later: " + (enabled ? "enabled" : "disabled"));
            return;
        }
        applyWorldMeshEnabled();
    }

    private boolean mDepthCaptureEnabled = false;
    private boolean mNeedsDepthCaptureToggle = false;

    public void setDepthCaptureEnabled(boolean enabled) {
        mDepthCaptureEnabled = enabled;
        if (getCurrentARScene() == null) {
            // Nothing to turn off on a session that has not started; a scene added later
            // gets the value when it is added.
            mNeedsDepthCaptureToggle = enabled;
            return;
        }
        applyDepthCaptureEnabled();
    }

    private void applyDepthCaptureEnabled() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            Log.w(TAG, "Cannot apply depth capture: AR scene not available");
            return;
        }
        arScene.setDepthCaptureEnabled(mDepthCaptureEnabled);
        // Keeps what a scene applies when it appears in step with the prop.
        for (int i = 0; i < getChildCount(); i++) {
            View child = getChildAt(i);
            if (child instanceof VRTARScene) {
                ((VRTARScene) child).setDepthCaptureEnabled(mDepthCaptureEnabled);
            }
        }
        mNeedsDepthCaptureToggle = false;
    }

    public void setWorldMeshConfig(com.facebook.react.bridge.ReadableMap config) {
        if (config == null) {
            return;
        }

        if (config.hasKey("stride")) {
            mWorldMeshStride = config.getInt("stride");
        }
        if (config.hasKey("minConfidence")) {
            mWorldMeshMinConfidence = (float) config.getDouble("minConfidence");
        }
        if (config.hasKey("maxDepth")) {
            mWorldMeshMaxDepth = (float) config.getDouble("maxDepth");
        }
        if (config.hasKey("updateIntervalMs")) {
            mWorldMeshUpdateIntervalMs = config.getDouble("updateIntervalMs");
        }
        if (config.hasKey("meshPersistenceMs")) {
            mWorldMeshPersistenceMs = config.getDouble("meshPersistenceMs");
        }
        if (config.hasKey("friction")) {
            mWorldMeshFriction = (float) config.getDouble("friction");
        }
        if (config.hasKey("restitution")) {
            mWorldMeshRestitution = (float) config.getDouble("restitution");
        }
        if (config.hasKey("collisionTag")) {
            mWorldMeshCollisionTag = config.getString("collisionTag");
        }
        if (config.hasKey("debugDrawEnabled")) {
            mWorldMeshDebugDrawEnabled = config.getBoolean("debugDrawEnabled");
        }
        // A number, unless the app passed a PlatformColor, which arrives as a map.
        if (config.hasKey("debugDrawColor") && config.getType("debugDrawColor") == com.facebook.react.bridge.ReadableType.Number) {
            mWorldMeshDebugDrawColor = (int) config.getDouble("debugDrawColor");
        }
        // Fusion across frames. Sent separately from the positional setWorldMeshConfig below,
        // whose signature is public API on ARScene.
        if (config.hasKey("accumulate")) {
            mWorldMeshAccumulate = config.getBoolean("accumulate");
        }
        if (config.hasKey("voxelSize")) {
            mWorldMeshVoxelSize = (float) config.getDouble("voxelSize");
        }
        if (config.hasKey("maxMemoryMB")) {
            mWorldMeshMaxMemoryMB = config.getInt("maxMemoryMB");
        }

        // Apply to ARScene if available
        ARScene arScene = getCurrentARScene();
        if (arScene != null) {
            arScene.setWorldMeshConfig(
                mWorldMeshStride,
                mWorldMeshMinConfidence,
                mWorldMeshMaxDepth,
                mWorldMeshUpdateIntervalMs,
                mWorldMeshPersistenceMs,
                mWorldMeshFriction,
                mWorldMeshRestitution,
                mWorldMeshCollisionTag,
                mWorldMeshDebugDrawEnabled
            );
            arScene.setWorldMeshFusion(mWorldMeshAccumulate, mWorldMeshVoxelSize, mWorldMeshMaxMemoryMB);
            arScene.setWorldMeshDebugDrawColor(mWorldMeshDebugDrawColor);
        }
    }

    private void applyWorldMeshEnabled() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            Log.w(TAG, "Cannot apply world mesh: AR scene not available");
            return;
        }

        // Apply config first
        arScene.setWorldMeshConfig(
            mWorldMeshStride,
            mWorldMeshMinConfidence,
            mWorldMeshMaxDepth,
            mWorldMeshUpdateIntervalMs,
            mWorldMeshPersistenceMs,
            mWorldMeshFriction,
            mWorldMeshRestitution,
            mWorldMeshCollisionTag,
            mWorldMeshDebugDrawEnabled
        );
        arScene.setWorldMeshFusion(mWorldMeshAccumulate, mWorldMeshVoxelSize, mWorldMeshMaxMemoryMB);
        arScene.setWorldMeshDebugDrawColor(mWorldMeshDebugDrawColor);

        // Then enable/disable
        arScene.setWorldMeshEnabled(mWorldMeshEnabled);
        mNeedsWorldMeshToggle = false;
        Log.i(TAG, "World mesh applied: " + (mWorldMeshEnabled ? "enabled" : "disabled"));
    }

    // ========================================================================
    // Scene Semantics API Support
    // ========================================================================

    public boolean isSemanticModeSupported() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return false;
        }
        return arScene.isSemanticModeSupported();
    }

    public void setSemanticModeEnabled(boolean enabled) {
        mSemanticModeEnabled = enabled;
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            // Queue for later when scene becomes available
            mNeedsSemanticModeToggle = true;
            Log.i(TAG, "Scene Semantics mode queued for later: " + (enabled ? "enabled" : "disabled"));
            return;
        }
        applySemanticModeEnabled();
    }

    private void applySemanticModeEnabled() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            Log.w(TAG, "Cannot apply semantic mode: AR scene not available");
            return;
        }
        arScene.setSemanticModeEnabled(mSemanticModeEnabled);
        Log.i(TAG, "Scene Semantics mode applied: " + (mSemanticModeEnabled ? "enabled" : "disabled"));
    }

    public void setSemanticDebugEnabled(boolean enabled) {
        mSemanticDebugEnabled = enabled;
        ViroViewARCore arView = getARView();
        if (arView != null) {
            arView.setSemanticDebugEnabled(enabled);
        }
    }

    public void setSemanticConfidenceThreshold(float threshold) {
        mSemanticConfidenceThreshold = threshold;
        ViroViewARCore arView = getARView();
        if (arView != null) {
            arView.setSemanticConfidenceThreshold(threshold);
        }
    }

    /**
     * Get the fraction of pixels for each semantic label in the current frame.
     * Returns a map with label names as keys and fractions (0.0-1.0) as values.
     */
    public WritableMap getSemanticLabelFractions() {
        WritableMap fractions = Arguments.createMap();

        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return fractions;
        }

        // Get fractions for all semantic labels
        String[] labels = {"unlabeled", "sky", "building", "tree", "road",
                           "sidewalk", "terrain", "structure", "object",
                           "vehicle", "person", "water"};

        for (int i = 0; i < labels.length; i++) {
            float fraction = arScene.getSemanticLabelFraction(i);
            fractions.putDouble(labels[i], fraction);
        }

        return fractions;
    }

    /**
     * The current frame's whole depth map, with float buffers as base64 little-endian Float32,
     * or null when the frame has no depth.
     */
    public WritableMap getDepthMap() {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return null;
        }
        ARScene.DepthMap map = arScene.getDepthMap();
        if (map == null || map.depth == null) {
            return null;
        }
        WritableMap result = Arguments.createMap();
        result.putString("source", "arcore");
        result.putInt("width", map.width);
        result.putInt("height", map.height);
        result.putString("depth", encodeFloats(map.depth));
        result.putInt("confidenceWidth", map.confidence != null ? map.confidenceWidth : 0);
        result.putInt("confidenceHeight", map.confidence != null ? map.confidenceHeight : 0);
        if (map.confidence != null) {
            result.putString("confidence", encodeFloats(map.confidence));
        }
        result.putDouble("fx", map.fx);
        result.putDouble("fy", map.fy);
        result.putDouble("cx", map.cx);
        result.putDouble("cy", map.cy);
        com.facebook.react.bridge.WritableArray pose = Arguments.createArray();
        for (float v : map.cameraToWorld) {
            pose.pushDouble(v);
        }
        result.putArray("cameraToWorld", pose);
        return result;
    }

    private static String encodeFloats(float[] values) {
        java.nio.ByteBuffer buffer = java.nio.ByteBuffer.allocate(values.length * 4)
                .order(java.nio.ByteOrder.LITTLE_ENDIAN);
        buffer.asFloatBuffer().put(values);
        return android.util.Base64.encodeToString(buffer.array(), android.util.Base64.NO_WRAP);
    }

    /**
     * Get the fraction of pixels for a specific semantic label.
     * @param label The semantic label name (e.g., "sky", "building", "road")
     * @return The fraction of pixels with that label (0.0-1.0)
     */
    public float getSemanticLabelFraction(String label) {
        ARScene arScene = getCurrentARScene();
        if (arScene == null) {
            return 0.0f;
        }

        int labelIndex = getLabelIndexFromName(label);
        if (labelIndex < 0) {
            Log.w(TAG, "Unknown semantic label: " + label);
            return 0.0f;
        }

        return arScene.getSemanticLabelFraction(labelIndex);
    }

    /**
     * Convert a semantic label name to its index.
     */
    private int getLabelIndexFromName(String label) {
        if (label == null) return -1;

        switch (label.toLowerCase()) {
            case "unlabeled": return 0;
            case "sky": return 1;
            case "building": return 2;
            case "tree": return 3;
            case "road": return 4;
            case "sidewalk": return 5;
            case "terrain": return 6;
            case "structure": return 7;
            case "object": return 8;
            case "vehicle": return 9;
            case "person": return 10;
            case "water": return 11;
            default: return -1;
        }
    }
}
