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

package com.viromedia.bridge.module;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import androidx.core.content.ContextCompat;
import android.util.Base64;
import android.util.Log;
import android.view.PixelCopy;
import android.view.View;

import com.facebook.react.ReactActivity;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Callback;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.Dynamic;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableType;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.PermissionListener;
import com.facebook.react.uimanager.IllegalViewOperationException;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.fabric.FabricUIManager;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.module.annotations.ReactModule;
import com.viro.core.Vector;
import com.viro.core.ViroMediaRecorder;
import com.viro.core.ViroMediaRecorder.Error;
import com.viro.core.ViroViewARCore;
import com.viromedia.bridge.component.VRTARSceneNavigator;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.provider.MediaStore;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@ReactModule(name = "VRTARSceneNavigatorModule")
public class ARSceneNavigatorModule extends ReactContextBaseJavaModule {
    private static final int UNSUPPORTED_PLATFORM_ERROR = MediaCapture.UNSUPPORTED_PLATFORM_ERROR;
    private static final int PERMISSION_REQ_CODE_CAMERA = 3;

    private ReactApplicationContext mContext;
    // Watermark, file, gallery and permission handling for screenshots and
    // video, shared with the Quest navigator (VRModuleOpenXR).
    private final MediaCapture mCapture;
    // https://stackoverflow.com/a/44879687
    @Override
    public boolean canOverrideExistingModule() {
        return true;
    }
    public ARSceneNavigatorModule(ReactApplicationContext context) {
        super(context);
        mContext = context;
        mCapture = new MediaCapture(context);
    }

    @Override
    public String getName() {
        return "VRTARSceneNavigatorModule";
    }

    /**
     * The view for a tag, or null when the tag is stale. resolveView throws for
     * tags Fabric no longer holds, which on the UI thread would crash the app
     * and leave the caller's Promise unsettled.
     */
    private static View resolveViewOrNull(
            com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver, int tag) {
        try {
            return viewResolver.resolveView(tag);
        } catch (RuntimeException e) {
            return null;
        }
    }

    @ReactMethod
    public void startVideoRecording(final int sceneNavTag, final String fileName,
                                    final boolean saveToCameraRool, final Callback reactErrorDelegate) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            reactErrorDelegate.invoke(UNSUPPORTED_PLATFORM_ERROR);
            return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View sceneView = resolveViewOrNull(viewResolver, sceneNavTag);
                if (!(sceneView instanceof VRTARSceneNavigator)) {
                    reactErrorDelegate.invoke(UNSUPPORTED_PLATFORM_ERROR);
                    return;
                }
                VRTARSceneNavigator scene = (VRTARSceneNavigator) sceneView;

                // The AR view is null once the navigator has been detached
                final ViroViewARCore arView = scene.getARView();
                final ViroMediaRecorder recorder = arView == null ? null : arView.getRecorder();
                if (recorder == null){
                    reactErrorDelegate.invoke(UNSUPPORTED_PLATFORM_ERROR);
                    return;
                }
                mCapture.startVideoRecording(recorder, fileName, saveToCameraRool, reactErrorDelegate);
            }
        });
    }

    @ReactMethod
    public void stopVideoRecording(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            promise.resolve(MediaCapture.failure(UNSUPPORTED_PLATFORM_ERROR));
            return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View sceneView = resolveViewOrNull(viewResolver, sceneNavTag);
                if (!(sceneView instanceof VRTARSceneNavigator)) {
                    promise.resolve(MediaCapture.failure(UNSUPPORTED_PLATFORM_ERROR));
                    return;
                }
                VRTARSceneNavigator scene = (VRTARSceneNavigator) sceneView;

                // The AR view is null once the navigator has been detached
                final ViroViewARCore arView = scene.getARView();
                final ViroMediaRecorder recorder = arView == null ? null : arView.getRecorder();
                if (recorder == null){
                    promise.resolve(MediaCapture.failure(UNSUPPORTED_PLATFORM_ERROR));
                    return;
                }
                mCapture.stopVideoRecording(recorder, promise);
            }
        });
    }

    @ReactMethod
    public void takeScreenshot(final int sceneNavTag, final String fileName,
                               final boolean saveToCameraRoll, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            promise.resolve(MediaCapture.failure(UNSUPPORTED_PLATFORM_ERROR));
            return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View sceneView = resolveViewOrNull(viewResolver, sceneNavTag);
                if (!(sceneView instanceof VRTARSceneNavigator)) {
                    promise.resolve(MediaCapture.failure(UNSUPPORTED_PLATFORM_ERROR));
                    return;
                }
                VRTARSceneNavigator scene = (VRTARSceneNavigator) sceneView;
                final ViroViewARCore arView = scene.getARView();

                if (arView == null) {
                    promise.resolve(MediaCapture.failure(UNSUPPORTED_PLATFORM_ERROR));
                    return;
                }

                // Use PixelCopy-based screenshot which properly captures the camera background
                arView.takeScreenshotWithPixelCopy(new ViroViewARCore.PixelCopyScreenshotListener() {
                    @Override
                    public void onSuccess(Bitmap bitmap) {
                        mCapture.resolveScreenshot(bitmap, fileName, saveToCameraRoll, promise);
                    }

                    @Override
                    public void onError(int errorCode) {
                        promise.resolve(MediaCapture.failure(Error.UNKNOWN.toInt()));
                    }
                });
            }
        });
    }

    @ReactMethod
    public void resetARSession(final int sceneNavTag, final boolean resetTracking, final boolean removeAnchors) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                if (view instanceof VRTARSceneNavigator) {
                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    sceneNavigator.resetARSession();
                }
            }
        });
    }

    @ReactMethod
    public void setWorldOrigin(final int sceneNavTag, final ReadableMap worldOrigin) {
        // no-op
    }

    @ReactMethod
    public void project(final int sceneNavTag, final ReadableArray point, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            promise.reject("ERROR", "UIManager not available");
            return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                if (!(view instanceof VRTARSceneNavigator)) {
                    promise.reject("ERROR", "Invalid view type");
                    return;
                }
                try {
                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    float[] projectPoint = {0,0,0};
                    projectPoint[0] = (float)point.getDouble(0);
                    projectPoint[1] = (float)point.getDouble(1);
                    projectPoint[2] = (float)point.getDouble(2);
                    Vector projectedPoint = sceneNavigator.projectPoint(new Vector(projectPoint[0], projectPoint[1], projectPoint[2]));

                    WritableMap returnMap = Arguments.createMap();
                    WritableArray writablePosArray = Arguments.createArray();
                    writablePosArray.pushDouble(projectedPoint.x);
                    writablePosArray.pushDouble(projectedPoint.y);
                    returnMap.putArray("screenPosition", writablePosArray);
                    promise.resolve(returnMap);
                } catch (Exception e) {
                    promise.reject("ERROR", e.getMessage(), e);
                }
            }
        });
    }

    @ReactMethod
    public void unproject(final int sceneNavTag, final ReadableArray point, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            promise.reject("ERROR", "UIManager not available");
            return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                if (!(view instanceof VRTARSceneNavigator)) {
                    promise.reject("ERROR", "Invalid view type");
                    return;
                }
                try {
                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    float[] unprojectPoint = {0,0,0};
                    unprojectPoint[0] = (float)point.getDouble(0);
                    unprojectPoint[1] = (float)point.getDouble(1);
                    unprojectPoint[2] = (float)point.getDouble(2);
                    Vector unProjectedPoint = sceneNavigator.unprojectPoint(new Vector(unprojectPoint[0], unprojectPoint[1], unprojectPoint[2]));

                    WritableMap returnMap = Arguments.createMap();
                    WritableArray writablePosArray = Arguments.createArray();
                    writablePosArray.pushDouble(unProjectedPoint.x);
                    writablePosArray.pushDouble(unProjectedPoint.y);
                    writablePosArray.pushDouble(unProjectedPoint.z);
                    returnMap.putArray("position", writablePosArray);
                    promise.resolve(returnMap);
                } catch (Exception e) {
                    promise.reject("ERROR", e.getMessage(), e);
                }
            }
        });
    }

    @ReactMethod()
    public void isARSupportedOnDevice(final Callback successCallback) {
        ViroViewARCore.ARCoreAvailability availability;
        try {
            availability = ViroViewARCore.isARSupportedOnDevice(getReactApplicationContext());
        } catch (NoClassDefFoundError e) {
            // A build without the AR xRMode (Quest, GVR) leaves the ARCore AAR out.
            availability = ViroViewARCore.ARCoreAvailability.UNSUPPORTED;
        }
        successCallback.invoke(availability.toString());
    }

    @ReactMethod
    public void hostCloudAnchor(final int sceneNavTag, final String anchorId,
                                final int ttlDays, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            result.putString("state", "ErrorInternal");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                if (!(view instanceof VRTARSceneNavigator)) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", view == null
                            ? "AR navigator is not mounted yet"
                            : "Invalid view type");
                    result.putString("state", "ErrorInternal");
                    promise.resolve(result);
                    return;
                }

                VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                sceneNavigator.hostCloudAnchor(anchorId, ttlDays, new CloudAnchorCallback() {
                    @Override
                    public void onSuccess(String cloudAnchorId) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", true);
                        result.putString("cloudAnchorId", cloudAnchorId);
                        result.putString("state", "Success");
                        promise.resolve(result);
                    }

                    @Override
                    public void onFailure(String error, String state) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", error);
                        result.putString("state", state);
                        promise.resolve(result);
                    }
                });
            }
        });
    }

    // React Native checks the argument count of a bridge call, so the call without options and
    // the one with them are two methods.
    @ReactMethod
    public void startRecording(final int sceneNavTag, final String outputDir, final Promise promise) {
        startRecordingInternal(sceneNavTag, outputDir, null, promise);
    }

    @ReactMethod
    public void startRecordingWithOptions(final int sceneNavTag, final String outputDir, final ReadableMap options, final Promise promise) {
        startRecordingInternal(sceneNavTag, outputDir, options, promise);
    }

    // The navigator tag and scene of the recording started last, so a stop that arrives after
    // the navigator's screen has closed can still reach the scene that dispose() stopped.
    private volatile int mRecordingTag = View.NO_ID;
    private volatile com.viro.core.ARScene mRecordingScene;

    private void startRecordingInternal(final int sceneNavTag, final String outputDir, final ReadableMap options, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                if (!(view instanceof VRTARSceneNavigator)) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", "Invalid view type");
                    promise.resolve(result);
                    return;
                }

                mRecordingTag = View.NO_ID;
                mRecordingScene = null;
                final VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                com.viro.core.ARScene.RecordingOptions recordingOptions = new com.viro.core.ARScene.RecordingOptions();
                if (options != null) {
                    recordingOptions.depth = options.hasKey("depth") && options.getBoolean("depth");
                    recordingOptions.torch = options.hasKey("torch") && options.getBoolean("torch");
                    recordingOptions.hevc = options.hasKey("codec") && "hevc".equals(options.getString("codec"));
                    if (options.hasKey("maxExposure") && !options.isNull("maxExposure")) {
                        recordingOptions.maxExposureSeconds = options.getDouble("maxExposure");
                    }
                    if (options.hasKey("bitrate") && !options.isNull("bitrate")) {
                        recordingOptions.bitrate = (int) options.getDouble("bitrate");
                    }
                }
                sceneNavigator.startRecording(outputDir, recordingOptions, new VRTARSceneNavigator.RecordingCallback() {
                    @Override
                    public void onSuccess() {
                        mRecordingScene = sceneNavigator.getRecordingScene();
                        mRecordingTag = sceneNavTag;
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", true);
                        promise.resolve(result);
                    }

                    @Override
                    public void onFailure(String error) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", error);
                        promise.resolve(result);
                    }
                });
            }
        });
    }

    // Resolves once the files are complete, with the same keys as iOS: success, error,
    // durationSec, frames, depthFrames, gpsFixes and bytes (left out when unknown).
    @ReactMethod
    public void stopRecording(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            promise.resolve(recordingFailure("UIManager not available"));
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                com.viro.core.ARScene closedScene = mRecordingTag == sceneNavTag ? mRecordingScene : null;
                if (mRecordingTag == sceneNavTag) {
                    mRecordingTag = View.NO_ID;
                    mRecordingScene = null;
                }
                VRTARSceneNavigator.RecordingStopListener listener = result -> {
                    if (result == null) {
                        promise.resolve(recordingFailure("AR scene not available"));
                        return;
                    }
                    WritableMap map = Arguments.createMap();
                    map.putBoolean("success", result.success);
                    if (result.error != null) {
                        map.putString("error", result.error);
                    }
                    map.putDouble("durationSec", result.durationSec);
                    map.putInt("frames", result.frames);
                    map.putInt("depthFrames", result.depthFrames);
                    map.putInt("gpsFixes", result.gpsFixes);
                    if (result.bytes >= 0) {
                        map.putDouble("bytes", result.bytes);
                    }
                    promise.resolve(map);
                };
                if (view instanceof VRTARSceneNavigator) {
                    ((VRTARSceneNavigator) view).stopRecording(listener);
                } else if (closedScene != null) {
                    new Thread(() -> listener.onStopped(closedScene.stopRecording()), "ViroStopRecording").start();
                } else {
                    promise.resolve(recordingFailure("Invalid view type"));
                }
            }
        });
    }

    private static WritableMap recordingFailure(String error) {
        WritableMap map = Arguments.createMap();
        map.putBoolean("success", false);
        map.putString("error", error);
        map.putDouble("durationSec", 0);
        map.putInt("frames", 0);
        map.putInt("depthFrames", 0);
        map.putInt("gpsFixes", 0);
        return map;
    }

    @ReactMethod
    public void isRecordingSupported(final int sceneNavTag, final ReadableMap options, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            promise.resolve(false);
            return;
        }
        final boolean depth = options != null && options.hasKey("depth") && options.getBoolean("depth");

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                promise.resolve(view instanceof VRTARSceneNavigator
                        && ((VRTARSceneNavigator) view).isRecordingSupported(depth));
            }
        });
    }

    /**
     * The camera's conditions for a scan at the last frame (ViroCaptureConditions); unknown
     * values are left out. Polled from JS, like getCloudAnchorStatus.
     */
    @ReactMethod
    public void getCaptureConditions(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            promise.resolve(invalidCaptureConditions());
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                com.viro.core.ARScene.CaptureConditions c = view instanceof VRTARSceneNavigator
                        ? ((VRTARSceneNavigator) view).getCaptureConditions() : null;
                if (c == null || !c.valid) {
                    promise.resolve(invalidCaptureConditions());
                    return;
                }
                WritableMap map = Arguments.createMap();
                map.putBoolean("valid", true);
                if (c.exposureSeconds >= 0) map.putDouble("exposureSec", c.exposureSeconds);
                if (c.iso >= 0) map.putDouble("iso", c.iso);
                if (c.lightIntensity >= 0) {
                    map.putDouble("lightIntensity", c.lightIntensity);
                    map.putString("lightUnit", "pixel");
                }
                map.putBoolean("trackingNormal", c.trackingNormal);
                map.putDouble("angularSpeedDegPerSec", c.angularSpeedDegPerSec);
                if (c.predictedBlurPx >= 0) map.putDouble("predictedBlurPx", c.predictedBlurPx);
                map.putBoolean("dark", c.dark);
                promise.resolve(map);
            }
        });
    }

    private static WritableMap invalidCaptureConditions() {
        WritableMap map = Arguments.createMap();
        map.putBoolean("valid", false);
        return map;
    }

    @ReactMethod
    public void getRecordingStatus(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            promise.resolve("Unsupported");
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                if (view instanceof VRTARSceneNavigator) {
                    promise.resolve(((VRTARSceneNavigator) view).getRecordingStatus());
                } else {
                    promise.resolve("Unsupported");
                }
            }
        });
    }

    /**
     * Progress of a resolve in flight, as {@code {progress, message}}, or nulls
     * when nothing is resolving. Polled rather than pushed: resolve localisation
     * runs per AR frame and has no event channel to JS.
     */
    @ReactMethod
    public void getCloudAnchorStatus(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            promise.resolve(emptyCloudAnchorStatus());
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                if (!(view instanceof VRTARSceneNavigator)) {
                    promise.resolve(emptyCloudAnchorStatus());
                    return;
                }

                String raw = ((VRTARSceneNavigator) view).getCloudAnchorStatus();
                int split = raw == null ? -1 : raw.indexOf('|');
                if (split < 0) {
                    promise.resolve(emptyCloudAnchorStatus());
                    return;
                }

                WritableMap result = Arguments.createMap();
                result.putBoolean("active", true);
                try {
                    result.putDouble("progress", Double.parseDouble(raw.substring(0, split)));
                } catch (NumberFormatException e) {
                    result.putDouble("progress", 0);
                }
                result.putString("message", raw.substring(split + 1));
                promise.resolve(result);
            }
        });
    }

    private static WritableMap emptyCloudAnchorStatus() {
        WritableMap result = Arguments.createMap();
        result.putBoolean("active", false);
        result.putDouble("progress", 0);
        result.putString("message", "");
        return result;
    }

    @ReactMethod
    public void resolveCloudAnchor(final int sceneNavTag, final String cloudAnchorId,
                                   final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            result.putString("state", "ErrorInternal");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = resolveViewOrNull(viewResolver, sceneNavTag);
                if (!(view instanceof VRTARSceneNavigator)) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    // Null on a scene's first frame, before Fabric has mounted the
                    // navigator. Retryable, so a caller can wait instead of giving up.
                    result.putString("error", view == null
                            ? "AR navigator is not mounted yet"
                            : "Invalid view type");
                    result.putString("state", "ErrorInternal");
                    promise.resolve(result);
                    return;
                }

                VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                sceneNavigator.resolveCloudAnchor(cloudAnchorId, new CloudAnchorResolveCallback() {
                    @Override
                    public void onSuccess(WritableMap anchorData) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", true);
                        result.putMap("anchor", anchorData);
                        result.putString("state", "Success");
                        promise.resolve(result);
                    }

                    @Override
                    public void onFailure(String error, String state) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", error);
                        result.putString("state", state);
                        promise.resolve(result);
                    }
                });
            }
        });
    }

    @ReactMethod
    public void cancelCloudAnchorOperations(final int sceneNavTag) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = viewResolver.resolveView(sceneNavTag);
                if (view instanceof VRTARSceneNavigator) {
                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    sceneNavigator.cancelCloudAnchorOperations();
                }
            }
        });
    }

    /**
     * Callback interface for cloud anchor hosting operations.
     */
    public interface CloudAnchorCallback {
        void onSuccess(String cloudAnchorId);
        void onFailure(String error, String state);
    }

    /**
     * Callback interface for cloud anchor resolve operations.
     */
    public interface CloudAnchorResolveCallback {
        void onSuccess(WritableMap anchorData);
        void onFailure(String error, String state);
    }

    /**
     * Callback interface for geospatial pose retrieval.
     */
    public interface GeospatialPoseCallback {
        void onSuccess(com.viro.core.ARScene.GeospatialPose pose);
        void onFailure(String error);
    }

    /**
     * Callback interface for VPS availability checks.
     */
    public interface VPSAvailabilityCallback {
        void onResult(String availability);
    }

    /**
     * Callback interface for geospatial anchor creation.
     */
    public interface GeospatialAnchorCallback {
        void onSuccess(com.viro.core.ARScene.GeospatialAnchor anchor);
        void onFailure(String error);
    }

    public interface HostGeospatialAnchorCallback {
        void onSuccess(String platformUuid);
        void onFailure(String error);
    }

    // ========================================================================
    // Debugging & Validation Methods
    // ========================================================================

    @ReactMethod
    public void isDepthOcclusionSupported(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("supported", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    WritableMap result = Arguments.createMap();
                    
                    // On Android, depth-based occlusion requires ARCore 1.18+
                    // We report supported=true if ARCore is available, but note the requirement
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        result.putBoolean("supported", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    // Depth occlusion support depends on device having ARCore 1.18+
                    // Most modern Android devices support this
                    result.putBoolean("supported", true);
                    result.putString("minARCoreVersion", "1.18");
                    promise.resolve(result);
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("supported", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void getGeospatialSetupStatus(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("geospatialSupported", false);
            result.putBoolean("locationServicesAvailable", false);
            result.putBoolean("apiKeyConfigured", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    WritableMap result = Arguments.createMap();
                    
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        result.putBoolean("geospatialSupported", false);
                        result.putBoolean("locationServicesAvailable", false);
                        result.putBoolean("apiKeyConfigured", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    
                    // Check geospatial support (requires ARCore and play-services-location)
                    boolean geospatialSupported = sceneNavigator.isGeospatialModeSupported();
                    
                    // Check if location services are enabled
                    android.content.Context context = getReactApplicationContext();
                    boolean locationServicesAvailable = isLocationServicesEnabled(context);
                    
                    // Check if Google Cloud API key is configured in AndroidManifest.xml
                    // This is a basic check - a missing key will cause geospatial to fail
                    String apiKey = getGoogleCloudApiKey(context);
                    boolean apiKeyConfigured = apiKey != null && !apiKey.isEmpty();
                    
                    result.putBoolean("geospatialSupported", geospatialSupported);
                    result.putBoolean("locationServicesAvailable", locationServicesAvailable);
                    result.putBoolean("apiKeyConfigured", apiKeyConfigured);
                    
                    if (!geospatialSupported) {
                        result.putString("error", "Geospatial mode not supported. Ensure play-services-location is included in build.gradle");
                    }
                    if (!apiKeyConfigured) {
                        result.putString("error", "Google Cloud API key not configured. Add com.google.android.geo.API_KEY meta-data to AndroidManifest.xml");
                    }
                    
                    promise.resolve(result);
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("geospatialSupported", false);
                    result.putBoolean("locationServicesAvailable", false);
                    result.putBoolean("apiKeyConfigured", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    /**
     * Check if location services are enabled on this device.
     */
    private boolean isLocationServicesEnabled(android.content.Context context) {
        try {
            android.location.LocationManager locationManager = 
                (android.location.LocationManager) context.getSystemService(android.content.Context.LOCATION_SERVICE);
            if (locationManager == null) {
                return false;
            }
            boolean gpsEnabled = locationManager.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER);
            boolean networkEnabled = locationManager.isProviderEnabled(android.location.LocationManager.NETWORK_PROVIDER);
            return gpsEnabled || networkEnabled;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Get the Google Cloud API key from AndroidManifest.xml metadata.
     */
    private String getGoogleCloudApiKey(android.content.Context context) {
        try {
            android.content.pm.PackageManager pm = context.getPackageManager();
            android.content.pm.ApplicationInfo ai = pm.getApplicationInfo(
                context.getPackageName(), android.content.pm.PackageManager.GET_META_DATA);
            if (ai != null && ai.metaData != null) {
                return ai.metaData.getString("com.google.android.geo.API_KEY");
            }
        } catch (Exception e) {
            // Ignore errors
        }
        return null;
    }

    // ========================================================================
    // Geospatial API Methods
    // ========================================================================

    @ReactMethod
    public void isGeospatialModeSupported(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("supported", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("supported", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    boolean supported = sceneNavigator.isGeospatialModeSupported();

                    WritableMap result = Arguments.createMap();
                    result.putBoolean("supported", supported);
                    promise.resolve(result);
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("supported", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void isLocationAccuracyReduced(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("reduced", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("reduced", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    boolean reduced = sceneNavigator.isLocationAccuracyReduced();

                    WritableMap result = Arguments.createMap();
                    result.putBoolean("reduced", reduced);
                    promise.resolve(result);
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("reduced", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void setGeospatialModeEnabled(final int sceneNavTag, final boolean enabled) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = viewResolver.resolveView(sceneNavTag);
                if (view instanceof VRTARSceneNavigator) {
                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    sceneNavigator.setGeospatialModeEnabled(enabled);
                }
            }
        });
    }

    @ReactMethod
    public void getEarthTrackingState(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putString("state", "Stopped");
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putString("state", "Stopped");
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    String state = sceneNavigator.getEarthTrackingState();

                    WritableMap result = Arguments.createMap();
                    result.putString("state", state);
                    promise.resolve(result);
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putString("state", "Stopped");
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void getCameraGeospatialPose(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    sceneNavigator.getCameraGeospatialPose(new GeospatialPoseCallback() {
                        @Override
                        public void onSuccess(com.viro.core.ARScene.GeospatialPose pose) {
                            WritableMap result = Arguments.createMap();
                            result.putBoolean("success", true);

                            WritableMap poseData = Arguments.createMap();
                            poseData.putDouble("latitude", pose.latitude);
                            poseData.putDouble("longitude", pose.longitude);
                            poseData.putDouble("altitude", pose.altitude);
                            poseData.putDouble("heading", pose.heading);

                            WritableArray quaternion = Arguments.createArray();
                            quaternion.pushDouble(pose.quaternion[0]);
                            quaternion.pushDouble(pose.quaternion[1]);
                            quaternion.pushDouble(pose.quaternion[2]);
                            quaternion.pushDouble(pose.quaternion[3]);
                            poseData.putArray("quaternion", quaternion);

                            poseData.putDouble("horizontalAccuracy", pose.horizontalAccuracy);
                            poseData.putDouble("verticalAccuracy", pose.verticalAccuracy);
                            poseData.putDouble("headingAccuracy", pose.headingAccuracy);
                            poseData.putDouble("orientationYawAccuracy", pose.orientationYawAccuracy);

                            result.putMap("pose", poseData);
                            promise.resolve(result);
                        }

                        @Override
                        public void onFailure(String error) {
                            WritableMap result = Arguments.createMap();
                            result.putBoolean("success", false);
                            result.putString("error", error);
                            promise.resolve(result);
                        }
                    });
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void checkVPSAvailability(final int sceneNavTag, final double latitude,
                                      final double longitude, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putString("availability", "Unknown");
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putString("availability", "Unknown");
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    sceneNavigator.checkVPSAvailability(latitude, longitude, new VPSAvailabilityCallback() {
                        @Override
                        public void onResult(String availability) {
                            WritableMap result = Arguments.createMap();
                            result.putString("availability", availability);
                            promise.resolve(result);
                        }
                    });
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putString("availability", "Unknown");
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void createGeospatialAnchor(final int sceneNavTag, final double latitude,
                                        final double longitude, final double altitude,
                                        final Dynamic quaternion, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        // Parse quaternion upfront (accepts both array [x,y,z,w] and object {x,y,z,w})
        final float[] quat = parseQuaternion(quaternion);

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;

                    sceneNavigator.createGeospatialAnchor(latitude, longitude, altitude, quat,
                        new GeospatialAnchorCallback() {
                            @Override
                            public void onSuccess(com.viro.core.ARScene.GeospatialAnchor anchor) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", true);
                                result.putMap("anchor", mapFromGeospatialAnchor(anchor));
                                promise.resolve(result);
                            }

                            @Override
                            public void onFailure(String error) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", false);
                                result.putString("error", error);
                                promise.resolve(result);
                            }
                        });
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void hostGeospatialAnchor(final int sceneNavTag, final double latitude,
                                      final double longitude, final double altitude,
                                      final String altitudeMode, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }
                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    sceneNavigator.hostGeospatialAnchor(latitude, longitude, altitude, altitudeMode,
                        new HostGeospatialAnchorCallback() {
                            @Override
                            public void onSuccess(String platformUuid) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", true);
                                result.putString("anchorId", platformUuid);
                                promise.resolve(result);
                            }
                            @Override
                            public void onFailure(String error) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", false);
                                result.putString("error", error);
                                promise.resolve(result);
                            }
                        });
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void resolveGeospatialAnchor(final int sceneNavTag, final String platformUuid,
                                         final Dynamic quaternion, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }
        final float[] quat = parseQuaternion(quaternion);
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }
                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    sceneNavigator.resolveGeospatialAnchor(platformUuid, quat,
                        new GeospatialAnchorCallback() {
                            @Override
                            public void onSuccess(com.viro.core.ARScene.GeospatialAnchor anchor) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", true);
                                result.putMap("anchor", mapFromGeospatialAnchor(anchor));
                                promise.resolve(result);
                            }
                            @Override
                            public void onFailure(String error) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", false);
                                result.putString("error", error);
                                promise.resolve(result);
                            }
                        });
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void createTerrainAnchor(final int sceneNavTag, final double latitude,
                                     final double longitude, final double altitudeAboveTerrain,
                                     final Dynamic quaternion, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        // Parse quaternion upfront (accepts both array [x,y,z,w] and object {x,y,z,w})
        final float[] quat = parseQuaternion(quaternion);

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;

                    sceneNavigator.createTerrainAnchor(latitude, longitude, altitudeAboveTerrain, quat,
                        new GeospatialAnchorCallback() {
                            @Override
                            public void onSuccess(com.viro.core.ARScene.GeospatialAnchor anchor) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", true);
                                result.putMap("anchor", mapFromGeospatialAnchor(anchor));
                                promise.resolve(result);
                            }

                            @Override
                            public void onFailure(String error) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", false);
                                result.putString("error", error);
                                promise.resolve(result);
                            }
                        });
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void createRooftopAnchor(final int sceneNavTag, final double latitude,
                                     final double longitude, final double altitudeAboveRooftop,
                                     final Dynamic quaternion, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        // Parse quaternion upfront (accepts both array [x,y,z,w] and object {x,y,z,w})
        final float[] quat = parseQuaternion(quaternion);

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;

                    sceneNavigator.createRooftopAnchor(latitude, longitude, altitudeAboveRooftop, quat,
                        new GeospatialAnchorCallback() {
                            @Override
                            public void onSuccess(com.viro.core.ARScene.GeospatialAnchor anchor) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", true);
                                result.putMap("anchor", mapFromGeospatialAnchor(anchor));
                                promise.resolve(result);
                            }

                            @Override
                            public void onFailure(String error) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("success", false);
                                result.putString("error", error);
                                promise.resolve(result);
                            }
                        });
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void removeGeospatialAnchor(final int sceneNavTag, final String anchorId) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = viewResolver.resolveView(sceneNavTag);
                if (view instanceof VRTARSceneNavigator) {
                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    sceneNavigator.removeGeospatialAnchor(anchorId);
                }
            }
        });
    }

    // ========================================================================
    // ReactVision Geospatial CRUD API Methods
    // ========================================================================

    /** Convert a JSON object string into a WritableMap for React. */
    private WritableMap rvJsonObjectToMap(String json) {
        WritableMap map = Arguments.createMap();
        if (json == null || json.isEmpty()) return map;
        try {
            JSONObject obj = new JSONObject(json);
            java.util.Iterator<String> keys = obj.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                Object v = obj.get(k);
                if (v instanceof Boolean)    map.putBoolean(k, (Boolean) v);
                else if (v instanceof Integer) map.putInt(k, (Integer) v);
                else if (v instanceof Double)  map.putDouble(k, (Double) v);
                else if (v instanceof JSONObject) map.putMap(k, rvJsonObjectToMap(v.toString()));
                else if (v instanceof JSONArray) map.putArray(k, rvJsonArrayToArray(v.toString()));
                else map.putString(k, v.toString());
            }
        } catch (Exception e) {
            map.putString("parseError", e.getMessage());
        }
        return map;
    }

    /** Convert a JSON array string into a WritableArray for React. */
    private WritableArray rvJsonArrayToArray(String json) {
        WritableArray arr = Arguments.createArray();
        if (json == null || json.isEmpty()) return arr;
        try {
            JSONArray jArr = new JSONArray(json);
            for (int i = 0; i < jArr.length(); i++) {
                Object v = jArr.get(i);
                if (v instanceof JSONObject)   arr.pushMap(rvJsonObjectToMap(v.toString()));
                else if (v instanceof JSONArray) arr.pushArray(rvJsonArrayToArray(v.toString()));
                else if (v instanceof Boolean) arr.pushBoolean((Boolean) v);
                else if (v instanceof Number)  arr.pushDouble(((Number) v).doubleValue());
                else arr.pushString(v.toString());
            }
        } catch (Exception e) {
            // Return empty array on parse error
        }
        return arr;
    }

    @ReactMethod
    public void rvGetGeospatialAnchor(final int sceneNavTag, final String anchorId,
                                       final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap r = Arguments.createMap();
            r.putBoolean("success", false); r.putString("error", "UIManager not available");
            promise.resolve(r); return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", false); r.putString("error", "Invalid view type");
                        promise.resolve(r); return;
                    }
                    ((VRTARSceneNavigator) view).rvGetGeospatialAnchor(anchorId, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (success) r.putMap("anchor", rvJsonObjectToMap(jsonData));
                        else         r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) {
                    WritableMap r = Arguments.createMap();
                    r.putBoolean("success", false); r.putString("error", e.getMessage());
                    promise.resolve(r);
                }
            }
        });
    }

    @ReactMethod
    public void rvFindNearbyGeospatialAnchors(final int sceneNavTag,
                                               final double latitude, final double longitude,
                                               final double radius, final int limit,
                                               final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap r = Arguments.createMap();
            r.putBoolean("success", false); r.putString("error", "UIManager not available");
            promise.resolve(r); return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", false); r.putString("error", "Invalid view type");
                        promise.resolve(r); return;
                    }
                    ((VRTARSceneNavigator) view).rvFindNearbyGeospatialAnchors(
                            latitude, longitude, radius, limit, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        r.putArray("anchors", rvJsonArrayToArray(jsonData));
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) {
                    WritableMap r = Arguments.createMap();
                    r.putBoolean("success", false); r.putString("error", e.getMessage());
                    promise.resolve(r);
                }
            }
        });
    }

    @ReactMethod
    public void rvUpdateGeospatialAnchor(final int sceneNavTag, final String anchorId,
                                          final String sceneAssetId, final String sceneId,
                                          final String name, final String userAssetId,
                                          final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap r = Arguments.createMap();
            r.putBoolean("success", false); r.putString("error", "UIManager not available");
            promise.resolve(r); return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", false); r.putString("error", "Invalid view type");
                        promise.resolve(r); return;
                    }
                    ((VRTARSceneNavigator) view).rvUpdateGeospatialAnchor(
                            anchorId, sceneAssetId, sceneId, name, userAssetId, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (success) r.putMap("anchor", rvJsonObjectToMap(jsonData));
                        else         r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) {
                    WritableMap r = Arguments.createMap();
                    r.putBoolean("success", false); r.putString("error", e.getMessage());
                    promise.resolve(r);
                }
            }
        });
    }

    @ReactMethod
    public void rvUploadAsset(final int sceneNavTag, final String filePath,
                               final String assetType, final String fileName,
                               final String appUserId, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvUploadAsset(filePath, assetType, fileName, appUserId,
                            (success, userAssetId, fileUrl, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (success) {
                            r.putString("userAssetId", userAssetId);
                            r.putString("fileUrl", fileUrl);
                        } else {
                            r.putString("error", error);
                        }
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvDeleteGeospatialAnchor(final int sceneNavTag, final String anchorId,
                                          final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap r = Arguments.createMap();
            r.putBoolean("success", false); r.putString("error", "UIManager not available");
            promise.resolve(r); return;
        }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", false); r.putString("error", "Invalid view type");
                        promise.resolve(r); return;
                    }
                    ((VRTARSceneNavigator) view).rvDeleteGeospatialAnchor(anchorId, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) {
                    WritableMap r = Arguments.createMap();
                    r.putBoolean("success", false); r.putString("error", e.getMessage());
                    promise.resolve(r);
                }
            }
        });
    }

    @ReactMethod
    public void rvListGeospatialAnchors(final int sceneNavTag, final int limit, final int offset,
                                         final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvListGeospatialAnchors(limit, offset, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        r.putArray("anchors", rvJsonArrayToArray(jsonData));
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    // ── Cloud anchor management ───────────────────────────────────────────────

    @ReactMethod
    public void rvStartScan(final int sceneNavTag) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) return;
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) return;
                    ((VRTARSceneNavigator) view).rvStartScan();
                } catch (Exception e) { /* no-op — startScan has no promise to reject */ }
            }
        });
    }

    @ReactMethod
    public void rvCreateSharedFrame(final int sceneNavTag, final String groupId, final Promise promise) {
        sharedFrameOp(sceneNavTag, groupId, false, promise);
    }

    @ReactMethod
    public void rvJoinSharedFrame(final int sceneNavTag, final String groupId, final Promise promise) {
        sharedFrameOp(sceneNavTag, groupId, true, promise);
    }

    // create and join differ only in which navigator method runs; everything
    // around it — the UI block, the view check, the result map — is identical.
    private void sharedFrameOp(final int sceneNavTag, final String groupId,
                               final boolean joining, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    com.viro.core.ARScene.RvSharedFrameCallback cb = (success, frameId, transformCsv, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (success) {
                            r.putString("frameId", frameId);
                            r.putString("transform", transformCsv);
                        } else {
                            r.putString("error", error);
                        }
                        promise.resolve(r);
                    };
                    if (joining) ((VRTARSceneNavigator) view).rvJoinSharedFrame(groupId, cb);
                    else         ((VRTARSceneNavigator) view).rvCreateSharedFrame(groupId, cb);
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvFinishScan(final int sceneNavTag, final int ttlDays, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvFinishScan(ttlDays, (success, cloudAnchorId, locationTransformCsv, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (success) {
                            r.putString("cloudAnchorId", cloudAnchorId);
                            r.putString("locationTransform", locationTransformCsv);
                        } else {
                            r.putString("error", error);
                        }
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    /**
     * How the scan in progress is doing. Resolves the renderer's JSON verbatim, parsed on the JS
     * side — the shape is defined once, in VROARSession, rather than restated in three bridges.
     */
    @ReactMethod
    public void rvGetScanStatus(final int sceneNavTag, final Promise promise) {
        rvResolveScanJson(sceneNavTag, false, promise);
    }

    /** The numbers behind the last scan-based host. */
    @ReactMethod
    public void rvGetScanDiagnostics(final int sceneNavTag, final Promise promise) {
        rvResolveScanJson(sceneNavTag, true, promise);
    }

    /**
     * Clears the world mesh. Resolves true once the request reaches a mounted navigator, false
     * otherwise; whether a mesh existed to clear is what rvGetWorldMeshStats says.
     */
    @ReactMethod
    public void rvResetWorldMesh(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(false); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(false);
                        return;
                    }
                    ((VRTARSceneNavigator) view).rvResetWorldMesh();
                    promise.resolve(true);
                } catch (Exception e) {
                    promise.resolve(false);
                }
            }
        });
    }

    /** Whether a world mesh exists and how big it is. Poll it: the update event never fires. */
    @ReactMethod
    public void rvGetWorldMeshStats(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve("{\"available\":false,\"reason\":\"UIManager not available\"}"); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve("{\"available\":false,\"reason\":\"AR navigator is not mounted yet\"}");
                        return;
                    }
                    ((VRTARSceneNavigator) view).rvGetWorldMeshStatsJson(json -> promise.resolve(json));
                } catch (Exception e) {
                    promise.resolve("{\"available\":false,\"reason\":\"" + String.valueOf(e.getMessage()) + "\"}");
                }
            }
        });
    }

    /** The camera image's focal length and principal point in pixels, with its size. Resolves JSON. */
    @ReactMethod
    public void getCameraIntrinsics(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("success", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("success", false, "error", "AR navigator is not mounted yet"));
                        return;
                    }
                    ((VRTARSceneNavigator) view).getCameraIntrinsicsJson(json -> promise.resolve(json));
                } catch (Exception e) {
                    promise.resolve(rvJson("success", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    /**
     * The AR camera's image with its intrinsics, pose and time. options: maxSide, quality (0 to 1),
     * format ("jpeg" or "rgba"), output ("file" or "base64") and fileName. Resolves JSON.
     */
    @ReactMethod
    public void captureCameraFrame(final int sceneNavTag, final ReadableMap options, final Promise promise) {
        final int maxSide = options.hasKey("maxSide") ? options.getInt("maxSide") : 1920;
        final int quality = (int) Math.round(100 * (options.hasKey("quality") ? options.getDouble("quality") : 0.9));
        final boolean raw = options.hasKey("format") && "rgba".equals(options.getString("format"));
        final boolean toFile = !raw && !(options.hasKey("output") && "base64".equals(options.getString("output")));
        final String fileName = options.hasKey("fileName") ? options.getString("fileName") : null;
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("success", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("success", false, "error", "AR navigator is not mounted yet"));
                        return;
                    }
                    final int turn = cameraImageRotation(view, ((VRTARSceneNavigator) view).isFrontCameraEnabled());
                    ((VRTARSceneNavigator) view).captureCameraFrame(maxSide,
                            (rgba, width, height, intrinsics, worldFromCamera, timestamp) -> {
                        if (rgba == null || rgba.length == 0) {
                            promise.resolve(rvJson("success", false, "error", "No camera frame yet"));
                            return;
                        }
                        // Encoded off the UI thread.
                        Thread worker = new Thread(() -> {
                            try {
                                JSONArray pose = new JSONArray();
                                for (float v : worldFromCamera) pose.put((double) v);
                                String key = toFile ? "uri" : "base64";
                                String image;
                                if (raw) {
                                    image = Base64.encodeToString(rgba, Base64.NO_WRAP);
                                } else {
                                    image = encodeCameraJpeg(rgba, width, height, quality, toFile, fileName);
                                }
                                promise.resolve(rvJson("success", true, key, image, "width", width, "height", height,
                                        "fx", (double) intrinsics[0], "fy", (double) intrinsics[1],
                                        "cx", (double) intrinsics[2], "cy", (double) intrinsics[3],
                                        "worldFromCamera", pose, "timestamp", timestamp, "displayRotation", turn));
                            } catch (Throwable e) {
                                // Includes OutOfMemoryError: the Promise must still settle.
                                promise.resolve(rvJson("success", false, "error", "Could not encode the image: " + e));
                            }
                        }, "ViroCameraFrame");
                        worker.setDaemon(true);
                        worker.start();
                    });
                } catch (Exception e) {
                    promise.resolve(rvJson("success", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    /** Degrees to turn the camera's image clockwise for it to be upright on the screen now. */
    private int cameraImageRotation(View view, boolean front) {
        int display = view.getDisplay() != null ? view.getDisplay().getRotation() * 90 : 0;
        int sensor = front ? 270 : 90; // Nearly every phone's
        try {
            android.hardware.camera2.CameraManager manager = (android.hardware.camera2.CameraManager)
                    getReactApplicationContext().getSystemService(Context.CAMERA_SERVICE);
            int wanted = front ? android.hardware.camera2.CameraMetadata.LENS_FACING_FRONT
                    : android.hardware.camera2.CameraMetadata.LENS_FACING_BACK;
            for (String id : manager.getCameraIdList()) {
                android.hardware.camera2.CameraCharacteristics camera = manager.getCameraCharacteristics(id);
                Integer facing = camera.get(android.hardware.camera2.CameraCharacteristics.LENS_FACING);
                Integer angle = camera.get(android.hardware.camera2.CameraCharacteristics.SENSOR_ORIENTATION);
                if (facing != null && facing == wanted && angle != null) {
                    sensor = angle;
                    break;
                }
            }
        } catch (Exception e) {
            // The usual angle stands
        }
        return (front ? sensor + display : sensor - display + 360) % 360;
    }

    /** RGBA pixels as a JPEG: the uri of a file in the cache folder, or base64. */
    private String encodeCameraJpeg(byte[] rgba, int width, int height, int quality, boolean toFile,
                                    String fileName) throws java.io.IOException {
        android.graphics.Bitmap bitmap = android.graphics.Bitmap.createBitmap(width, height,
                android.graphics.Bitmap.Config.ARGB_8888);
        try {
            bitmap.copyPixelsFromBuffer(java.nio.ByteBuffer.wrap(rgba));
            int q = Math.max(1, Math.min(100, quality));
            if (!toFile) {
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG, q, out);
                return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
            }
            String name = fileName == null || fileName.isEmpty()
                    ? "camera-" + java.util.UUID.randomUUID() : new java.io.File(fileName).getName();
            java.io.File file = new java.io.File(getReactApplicationContext().getCacheDir(), name + ".jpg");
            try (java.io.FileOutputStream out = new java.io.FileOutputStream(file)) {
                bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG, q, out);
            }
            return android.net.Uri.fromFile(file).toString();
        } finally {
            bitmap.recycle();
        }
    }

    /** Enlarges the camera image and the scene over it, 1 to 10. Resolves JSON. */
    @ReactMethod
    public void setCameraZoom(final int sceneNavTag, final double zoom, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("success", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("success", false, "error", "AR navigator is not mounted yet"));
                        return;
                    }
                    ((VRTARSceneNavigator) view).setCameraZoomJson((float) zoom, json -> promise.resolve(json));
                } catch (Exception e) {
                    promise.resolve(rvJson("success", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    /** Turns the AR camera's torch on or off. Resolves JSON. */
    @ReactMethod
    public void setTorchEnabled(final int sceneNavTag, final boolean enabled, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("success", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("success", false, "error", "AR navigator is not mounted yet"));
                        return;
                    }
                    ((VRTARSceneNavigator) view).setTorchEnabledJson(enabled, json -> promise.resolve(json));
                } catch (Exception e) {
                    promise.resolve(rvJson("success", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    /** A JSON object string from key/value pairs; values are escaped by JSONObject. */
    private static String rvJson(Object... keyValues) {
        JSONObject object = new JSONObject();
        try {
            for (int i = 0; i + 1 < keyValues.length; i += 2) {
                object.put((String) keyValues[i], keyValues[i + 1]);
            }
        } catch (JSONException e) {
            // Only thrown for non-finite doubles, which nothing here passes.
        }
        return object.toString();
    }

    /**
     * A navigator holds one VPS map and one mesh. Each load and unload request
     * is counted when it arrives here, in call order, and a load is applied
     * only while it is still the newest request for its slot, so an older load
     * that finishes after a newer one never replaces it. {@code load} is the
     * caller's number for a load (ViroVPS counts them per navigator). An unload
     * naming a load that a newer load request has replaced does nothing; 0
     * names no load, and an unload of 0 always runs.
     */
    private static final class VpsSlot {
        long requests;
        double newestLoad;
    }

    private static final String VPS_SUPERSEDED = "Superseded by a newer load or unload";

    /** Keyed by slot and navigator tag. Read and written only while holding its own lock. */
    private final Map<String, VpsSlot> mVpsSlots = new HashMap<>();

    /** Caller holds the lock on {@link #mVpsSlots}. */
    private VpsSlot vpsSlotLocked(String slot, int sceneNavTag) {
        String key = slot + ":" + sceneNavTag;
        VpsSlot s = mVpsSlots.get(key);
        if (s == null) {
            s = new VpsSlot();
            mVpsSlots.put(key, s);
        }
        return s;
    }

    private long requestVpsLoad(String slot, int sceneNavTag, double load) {
        synchronized (mVpsSlots) {
            VpsSlot s = vpsSlotLocked(slot, sceneNavTag);
            s.newestLoad = load;
            return ++s.requests;
        }
    }

    private boolean isNewestVpsRequest(String slot, int sceneNavTag, long request) {
        synchronized (mVpsSlots) {
            return vpsSlotLocked(slot, sceneNavTag).requests == request;
        }
    }

    private boolean requestVpsUnload(String slot, int sceneNavTag, double load) {
        synchronized (mVpsSlots) {
            VpsSlot s = vpsSlotLocked(slot, sceneNavTag);
            if (load != 0 && load != s.newestLoad) return false;
            s.requests++;
            return true;
        }
    }

    /**
     * Loads a downloaded {@code .rvmap}'s raw bytes (base64, same transport as
     * {@code StreamingAudioModule.pushSamples}) for continuous VPS localisation.
     * Resolves the renderer's own JSON verbatim ({@code {"success":...}}),
     * same reasoning as {@link #rvGetScanStatus}.
     *
     * The base64 decode runs here, on the native modules thread, not on the UI
     * or renderer thread. The map parse runs on the renderer thread inside
     * the session (see ARScene.rvLoadVPSMap), which is where the session state
     * it replaces lives.
     */
    @ReactMethod
    public void rvLoadVPSMap(final int sceneNavTag, final String rvmapBase64, final double load,
                             final Promise promise) {
        final long request = requestVpsLoad("map", sceneNavTag, load);
        final byte[] rvmapBytes;
        try {
            rvmapBytes = Base64.decode(rvmapBase64, Base64.NO_WRAP);
        } catch (Exception e) {
            promise.resolve(rvJson("success", false, "error", "Malformed base64 map data"));
            return;
        }
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("success", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    if (!isNewestVpsRequest("map", sceneNavTag, request)) {
                        promise.resolve(rvJson("success", false, "error", VPS_SUPERSEDED));
                        return;
                    }
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("success", false, "error", "Invalid view type"));
                        return;
                    }
                    ((VRTARSceneNavigator) view).rvLoadVPSMap(rvmapBytes, json -> promise.resolve(json));
                } catch (Exception e) {
                    promise.resolve(rvJson("success", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    /**
     * VPS server mode: the backend localises frames, the fuser runs without a map.
     * It takes the "map" slot, so it replaces a loaded map, {@link #rvUnloadVPSMap}
     * ends it, and stale requests are numbered out the same way.
     */
    @ReactMethod
    public void rvStartVPSServerSession(final int sceneNavTag, final double load, final Promise promise) {
        final long request = requestVpsLoad("map", sceneNavTag, load);
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("success", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    if (!isNewestVpsRequest("map", sceneNavTag, request)) {
                        promise.resolve(rvJson("success", false, "error", VPS_SUPERSEDED));
                        return;
                    }
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("success", false, "error", "Invalid view type"));
                        return;
                    }
                    ((VRTARSceneNavigator) view).rvStartVPSServerSession(json -> promise.resolve(json));
                } catch (Exception e) {
                    promise.resolve(rvJson("success", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    /**
     * One backend fix for a frame {@link #rvCaptureVPSQueryFrame} captured: its
     * worldFromCamera as the capture handed it out, and the backend's T_map_cam
     * (16 numbers row-major).
     */
    @ReactMethod
    public void rvReportVPSServerFix(final int sceneNavTag, final ReadableArray worldFromCamera,
                                     final ReadableArray mapFromCamera, final double inliers,
                                     final Promise promise) {
        if (worldFromCamera == null || mapFromCamera == null || worldFromCamera.size() != 16
                || mapFromCamera.size() != 16) {
            promise.resolve(rvJson("success", false, "error", "Both poses are 16 numbers"));
            return;
        }
        final float[] wc = new float[16], mc = new float[16];
        for (int i = 0; i < 16; i++) {
            wc[i] = (float) worldFromCamera.getDouble(i);
            mc[i] = (float) mapFromCamera.getDouble(i);
        }
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("success", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("success", false, "error", "Invalid view type"));
                        return;
                    }
                    ((VRTARSceneNavigator) view).rvReportVPSServerFix(wc, mc, (int) inliers,
                            json -> promise.resolve(json));
                } catch (Exception e) {
                    promise.resolve(rvJson("success", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    /** Drops whatever {@link #rvLoadVPSMap} loaded. Fire-and-forget, same shape as {@link #rvStartScan}. */
    @ReactMethod
    public void rvUnloadVPSMap(final int sceneNavTag, final double load) {
        if (!requestVpsUnload("map", sceneNavTag, load)) return;
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) return;
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) return;
                    ((VRTARSceneNavigator) view).rvUnloadVPSMap();
                } catch (Exception e) { /* no-op */ }
            }
        });
    }

    /**
     * Sets the VPS location's mesh (an RVWM snapshot, base64 like
     * {@link #rvLoadVPSMap}), for occlusion and physics. It appears once VPS
     * localisation converges and follows the map from then on.
     */
    @ReactMethod
    public void rvLoadVPSMapMesh(final int sceneNavTag, final String rvwmBase64,
                                 final boolean occlusion, final boolean physics, final double load,
                                 final Promise promise) {
        final long request = requestVpsLoad("mesh", sceneNavTag, load);
        final byte[] rvwmBytes;
        try {
            rvwmBytes = Base64.decode(rvwmBase64, Base64.NO_WRAP);
        } catch (Exception e) {
            promise.resolve(rvJson("success", false, "error", "Malformed base64 mesh data"));
            return;
        }
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("success", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    if (!isNewestVpsRequest("mesh", sceneNavTag, request)) {
                        promise.resolve(rvJson("success", false, "error", VPS_SUPERSEDED));
                        return;
                    }
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("success", false, "error", "Invalid view type"));
                        return;
                    }
                    boolean ok = ((VRTARSceneNavigator) view).rvLoadVPSMapMesh(rvwmBytes, occlusion, physics);
                    promise.resolve(ok ? rvJson("success", true)
                                       : rvJson("success", false, "error", "Not an RVWM mesh, or no AR scene"));
                } catch (Exception e) {
                    promise.resolve(rvJson("success", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    /**
     * One camera image for a VPS visual query: the latest AR frame's luma plane,
     * sensor-native orientation, longest side at most maxSide, as base64 JPEG
     * with intrinsics to match. Resolves JSON like the other rv* methods.
     */
    @ReactMethod
    public void rvCaptureVPSQueryFrame(final int sceneNavTag, final int maxSide, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("success", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("success", false, "error", "Invalid view type"));
                        return;
                    }
                    ((VRTARSceneNavigator) view).rvCaptureVPSQueryFrame(maxSide,
                            (ok, gray, width, height, fx, fy, cx, cy, worldFromCamera) -> {
                        if (!ok || gray == null || gray.length == 0) {
                            promise.resolve(rvJson("success", false, "error", "No camera frame with intrinsics yet"));
                            return;
                        }
                        // JPEG off the UI thread.
                        Thread worker = new Thread(() -> {
                            String jpeg;
                            try {
                                jpeg = encodeGrayJpeg(gray, width, height);
                            } catch (Throwable e) {
                                // Includes OutOfMemoryError: the Promise must still settle.
                                promise.resolve(rvJson("success", false, "error", "JPEG encoding failed: " + e));
                                return;
                            }
                            if (jpeg == null) {
                                promise.resolve(rvJson("success", false, "error", "JPEG encoding failed"));
                                return;
                            }
                            // NV21 needs even sides: a dropped last row or column leaves the intrinsics as they are.
                            // the frame's sensor pose, column-major: what a server fix for this image is paired with
                            JSONArray pose = new JSONArray();
                            for (float v : worldFromCamera) {
                                try { pose.put((double) v); } catch (JSONException e) { pose.put(0); }
                            }
                            promise.resolve(rvJson("success", true, "image", jpeg,
                                    "width", width & ~1, "height", height & ~1,
                                    "fx", (double) fx, "fy", (double) fy, "cx", (double) cx, "cy", (double) cy,
                                    "worldFromCamera", pose));
                        }, "ViroVPSQueryFrame");
                        worker.setDaemon(true);
                        worker.start();
                    });
                } catch (Exception e) {
                    promise.resolve(rvJson("success", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    /** A width x height luma plane as base64 JPEG, through NV21 with neutral chroma; null on failure. */
    private static String encodeGrayJpeg(byte[] gray, int width, int height) {
        int w = width & ~1, h = height & ~1;
        if (w <= 0 || h <= 0 || gray == null || gray.length < (long) width * height) return null;
        byte[] nv21 = new byte[w * h * 3 / 2];
        for (int row = 0; row < h; row++) {
            System.arraycopy(gray, row * width, nv21, row * w, w);
        }
        java.util.Arrays.fill(nv21, w * h, nv21.length, (byte) 128);
        android.graphics.YuvImage image = new android.graphics.YuvImage(nv21, android.graphics.ImageFormat.NV21, w, h, null);
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        if (!image.compressToJpeg(new android.graphics.Rect(0, 0, w, h), 85, out)) return null;
        return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    }

    /** Removes the mesh {@link #rvLoadVPSMapMesh} set. Fire-and-forget. */
    @ReactMethod
    public void rvUnloadVPSMapMesh(final int sceneNavTag, final double load) {
        if (!requestVpsUnload("mesh", sceneNavTag, load)) return;
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) return;
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) return;
                    ((VRTARSceneNavigator) view).rvUnloadVPSMapMesh();
                } catch (Exception e) { /* no-op */ }
            }
        });
    }

    /**
     * The latest continuous VPS localisation result, as JSON — a pollable
     * stand-in for an onLocalized event. Resolves the renderer's own JSON
     * verbatim, same reasoning as {@link #rvGetScanStatus}.
     */
    @ReactMethod
    public void rvGetVPSLocalization(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve(rvJson("available", false, "error", "UIManager not available")); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve(rvJson("available", false, "error", "AR navigator is not mounted yet"));
                        return;
                    }
                    ((VRTARSceneNavigator) view).rvGetVPSLocalization(json -> promise.resolve(json));
                } catch (Exception e) {
                    promise.resolve(rvJson("available", false, "error", String.valueOf(e.getMessage())));
                }
            }
        });
    }

    // ── VPS scan upload ─────────────────────────────────────────────────────

    /** Off the native modules thread, one call at a time: zipping is disk bound and enqueueing blocks. */
    private static final ExecutorService sVpsUploadExecutor = Executors.newSingleThreadExecutor(r -> {
        Thread thread = new Thread(r, "ViroVPSUpload");
        thread.setDaemon(true);
        return thread;
    });

    /**
     * Zips a ViroReact AR recording (session.jsonl + video.mp4 and every file
     * under depth/ in {@code recordingDir}) into app-private storage that outlives the
     * process. Resolves {success, path, bytes} or {success: false, stage: "zip", error}.
     */
    @ReactMethod
    public void rvPrepareScanRecording(final String recordingDir, final Promise promise) {
        sVpsUploadExecutor.execute(() -> {
            try {
                promise.resolve(VpsScanUpload.prepare(mContext, recordingDir));
            } catch (Throwable e) {
                promise.resolve(rvJson("success", false, "stage", "zip", "error", String.valueOf(e)));
            }
        });
    }

    /**
     * Uploads a prepared zip and completes the scan in WorkManager, so it
     * carries on in the background and after the process dies. Resolves once
     * the work ends, never rejects: {success, stage, scan_id, status?, body?, error?, code?}.
     */
    @ReactMethod
    public void rvTransferScanRecording(final String requestJson, final Promise promise) {
        sVpsUploadExecutor.execute(() -> {
            try {
                VpsScanUpload.transfer(mContext, requestJson, promise);
            } catch (Throwable e) {
                // A second resolve after transfer settled the Promise is ignored by React Native.
                promise.resolve(rvJson("success", false, "stage", "upload", "error", String.valueOf(e)));
            }
        });
    }

    /** Deletes a prepared zip no transfer was started for. Resolves null. */
    @ReactMethod
    public void rvDiscardScanRecording(final String path, final Promise promise) {
        sVpsUploadExecutor.execute(() -> {
            try {
                VpsScanUpload.deletePreparedZip(mContext, path);
            } catch (Throwable e) {
                Log.w("ARSceneNavigatorModule", "Discarding a prepared scan failed: " + e);
            }
            promise.resolve(null);
        });
    }

    private void rvResolveScanJson(final int sceneNavTag, final boolean diagnostics,
                                   final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { promise.resolve("{\"available\":false,\"error\":\"UIManager not available\"}"); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        promise.resolve("{\"available\":false,\"error\":\"AR navigator is not mounted yet\"}");
                        return;
                    }
                    ((VRTARSceneNavigator) view).rvGetScanJson(diagnostics, json -> promise.resolve(json));
                } catch (Exception e) {
                    promise.resolve("{\"available\":false,\"error\":\"" + String.valueOf(e.getMessage()) + "\"}");
                }
            }
        });
    }

    @ReactMethod
    public void rvSnapshotWorldMeshToFile(final int sceneNavTag, final String locationTransform, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvSnapshotWorldMeshToFile(locationTransform, (filePath, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", filePath != null);
                        if (filePath != null) {
                            r.putString("filePath", filePath);
                        } else {
                            r.putString("error", error);
                        }
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvLoadWorldMeshFromFile(final int sceneNavTag, final String filePath,
                                        final String resolvedTransform, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    boolean success = ((VRTARSceneNavigator) view).rvLoadWorldMeshFromFile(filePath, resolvedTransform);
                    WritableMap r = Arguments.createMap();
                    r.putBoolean("success", success);
                    if (!success) {
                        r.putString("error", "Failed to load world mesh (no scene, no world mesh enabled, or malformed file)");
                    }
                    promise.resolve(r);
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvGetCloudAnchor(final int sceneNavTag, final String anchorId, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvGetCloudAnchor(anchorId, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (success) r.putMap("anchor", rvJsonObjectToMap(jsonData));
                        else         r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvListCloudAnchors(final int sceneNavTag, final int limit, final int offset,
                                    final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvListCloudAnchors(limit, offset, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        r.putArray("anchors", rvJsonArrayToArray(jsonData));
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvUpdateCloudAnchor(final int sceneNavTag, final String anchorId,
                                     final String name, final String description,
                                     final boolean isPublic, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvUpdateCloudAnchor(anchorId, name, description, isPublic, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (success) r.putMap("anchor", rvJsonObjectToMap(jsonData));
                        else         r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvDeleteCloudAnchor(final int sceneNavTag, final String anchorId,
                                     final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvDeleteCloudAnchor(anchorId, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvFindNearbyCloudAnchors(final int sceneNavTag, final double latitude,
                                          final double longitude, final double radius,
                                          final int limit, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvFindNearbyCloudAnchors(latitude, longitude, radius, limit, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        r.putArray("anchors", rvJsonArrayToArray(jsonData));
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvGetSceneAssets(final int sceneNavTag, final String sceneId, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvGetSceneAssets(sceneId, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        r.putArray("assets", rvJsonArrayToArray(jsonData));
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvGetProject(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvGetProject((success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (success) r.putString("data", jsonData);
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvGetScene(final int sceneNavTag, final String sceneId, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvGetScene(sceneId, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (success) r.putString("data", jsonData);
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvAttachAssetToCloudAnchor(final int sceneNavTag, final String anchorId,
                                            final String fileUrl, final double fileSize,
                                            final String name, final String assetType,
                                            final String externalUserId, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvAttachAssetToCloudAnchor(anchorId, fileUrl, (long)fileSize,
                            name, assetType, externalUserId, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvRemoveAssetFromCloudAnchor(final int sceneNavTag, final String anchorId,
                                              final String assetId, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvRemoveAssetFromCloudAnchor(anchorId, assetId, (success, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", success);
                        if (!success) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    @ReactMethod
    public void rvTrackCloudAnchorResolution(final int sceneNavTag, final String anchorId,
                                              final boolean success, final double confidence,
                                              final int matchCount, final int inlierCount,
                                              final int processingTimeMs, final String platform,
                                              final String externalUserId, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "UIManager not available"); promise.resolve(r); return; }
        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", "Invalid view type"); promise.resolve(r); return; }
                    ((VRTARSceneNavigator) view).rvTrackCloudAnchorResolution(anchorId, success, confidence,
                            matchCount, inlierCount, processingTimeMs, platform, externalUserId,
                            (ok, jsonData, error) -> {
                        WritableMap r = Arguments.createMap();
                        r.putBoolean("success", ok);
                        if (!ok) r.putString("error", error);
                        promise.resolve(r);
                    });
                } catch (Exception e) { WritableMap r = Arguments.createMap(); r.putBoolean("success", false); r.putString("error", e.getMessage()); promise.resolve(r); }
            }
        });
    }

    // ========================================================================
    // Scene Semantics API Methods
    // ========================================================================

    @ReactMethod
    public void isSemanticModeSupported(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("supported", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("supported", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    boolean supported = sceneNavigator.isSemanticModeSupported();

                    WritableMap result = Arguments.createMap();
                    result.putBoolean("supported", supported);
                    promise.resolve(result);
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("supported", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void setSemanticModeEnabled(final int sceneNavTag, final boolean enabled) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                View view = viewResolver.resolveView(sceneNavTag);
                if (view instanceof VRTARSceneNavigator) {
                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    sceneNavigator.setSemanticModeEnabled(enabled);
                }
            }
        });
    }

    @ReactMethod
    public void getSemanticLabelFractions(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    WritableMap fractions = sceneNavigator.getSemanticLabelFractions();

                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", true);
                    result.putMap("fractions", fractions);
                    promise.resolve(result);
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void getDepthMap(final int sceneNavTag, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    WritableMap depthMap = ((VRTARSceneNavigator) view).getDepthMap();
                    WritableMap result = Arguments.createMap();
                    if (depthMap == null) {
                        result.putBoolean("success", false);
                        result.putString("error", "No depth data in the current frame");
                    } else {
                        result.putBoolean("success", true);
                        result.putMap("depthMap", depthMap);
                    }
                    promise.resolve(result);
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    @ReactMethod
    public void getSemanticLabelFraction(final int sceneNavTag, final String label, final Promise promise) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            WritableMap result = Arguments.createMap();
            result.putBoolean("success", false);
            result.putDouble("fraction", 0.0);
            result.putString("error", "UIManager not available");
            promise.resolve(result);
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (!(view instanceof VRTARSceneNavigator)) {
                        WritableMap result = Arguments.createMap();
                        result.putBoolean("success", false);
                        result.putDouble("fraction", 0.0);
                        result.putString("error", "Invalid view type");
                        promise.resolve(result);
                        return;
                    }

                    VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                    float fraction = sceneNavigator.getSemanticLabelFraction(label);

                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", true);
                    result.putDouble("fraction", fraction);
                    promise.resolve(result);
                } catch (Exception e) {
                    WritableMap result = Arguments.createMap();
                    result.putBoolean("success", false);
                    result.putDouble("fraction", 0.0);
                    result.putString("error", e.getMessage());
                    promise.resolve(result);
                }
            }
        });
    }

    /**
     * Helper method to parse a quaternion from either an array [x, y, z, w] or an object {x, y, z, w}.
     * Returns identity quaternion [0, 0, 0, 1] if input is null or invalid.
     */
    private float[] parseQuaternion(Dynamic quaternion) {
        float[] quat = new float[]{0, 0, 0, 1}; // Default identity quaternion

        if (quaternion == null || quaternion.isNull()) {
            return quat;
        }

        try {
            if (quaternion.getType() == ReadableType.Array) {
                ReadableArray arr = quaternion.asArray();
                if (arr.size() >= 4) {
                    quat[0] = (float) arr.getDouble(0);
                    quat[1] = (float) arr.getDouble(1);
                    quat[2] = (float) arr.getDouble(2);
                    quat[3] = (float) arr.getDouble(3);
                }
            } else if (quaternion.getType() == ReadableType.Map) {
                ReadableMap map = quaternion.asMap();
                if (map.hasKey("x")) quat[0] = (float) map.getDouble("x");
                if (map.hasKey("y")) quat[1] = (float) map.getDouble("y");
                if (map.hasKey("z")) quat[2] = (float) map.getDouble("z");
                if (map.hasKey("w")) quat[3] = (float) map.getDouble("w");
            }
        } catch (Exception e) {
            Log.w("ARSceneNavigatorModule", "Failed to parse quaternion, using identity: " + e.getMessage());
        }

        return quat;
    }

    /**
     * Helper method to convert a GeospatialAnchor to a WritableMap.
     */
    private WritableMap mapFromGeospatialAnchor(com.viro.core.ARScene.GeospatialAnchor anchor) {
        WritableMap anchorData = Arguments.createMap();
        anchorData.putString("anchorId", anchor.anchorId);

        String typeStr = "WGS84";
        if (anchor.type == com.viro.core.ARScene.GeospatialAnchorType.TERRAIN) {
            typeStr = "Terrain";
        } else if (anchor.type == com.viro.core.ARScene.GeospatialAnchorType.ROOFTOP) {
            typeStr = "Rooftop";
        }
        anchorData.putString("type", typeStr);

        anchorData.putDouble("latitude", anchor.latitude);
        anchorData.putDouble("longitude", anchor.longitude);
        anchorData.putDouble("altitude", anchor.altitude);
        anchorData.putDouble("heading", anchor.heading);

        WritableArray position = Arguments.createArray();
        position.pushDouble(anchor.position[0]);
        position.pushDouble(anchor.position[1]);
        position.pushDouble(anchor.position[2]);
        anchorData.putArray("position", position);

        return anchorData;
    }

    @ReactMethod
    public void requestRequiredPermissions(final ReadableArray permissions, final Promise promise) {
        final String[] required = toManifestPermissions(permissions);

        boolean allGranted = true;
        for (String perm : required) {
            if (ContextCompat.checkSelfPermission(mContext, perm) != 0) {
                allGranted = false;
                break;
            }
        }
        if (allGranted) {
            promise.resolve(buildPermissionsResult(permissions));
            return;
        }

        Activity activity = mContext.getCurrentActivity();
        if (activity == null) {
            promise.reject("E_NO_ACTIVITY", "No current activity available");
            return;
        }
        if (!(activity instanceof ReactActivity)) {
            promise.reject("E_NO_REACT_ACTIVITY", "Missing ReactActivity for requesting permissions");
            return;
        }

        ((ReactActivity) activity).requestPermissions(required, PERMISSION_REQ_CODE_CAMERA, new PermissionListener() {
            @Override
            public boolean onRequestPermissionsResult(int requestCode, String[] perms, int[] grantResults) {
                if (requestCode != PERMISSION_REQ_CODE_CAMERA) return false;
                promise.resolve(buildPermissionsResult(permissions));
                return true;
            }
        });
    }

    @ReactMethod
    public void checkPermissions(ReadableArray permissions, final Promise promise) {
        promise.resolve(buildPermissionsResult(permissions));
    }

    private String[] toManifestPermissions(ReadableArray permissions) {
        java.util.List<String> list = new java.util.ArrayList<>();
        for (int i = 0; i < permissions.size(); i++) {
            String name = permissions.getString(i);
            if (name == null) continue;
            switch (name) {
                case "camera":     list.add(Manifest.permission.CAMERA); break;
                case "microphone": list.add(Manifest.permission.RECORD_AUDIO); break;
                // Scoped storage: the permission has no effect from API 29 and is always denied.
                case "storage":
                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                        list.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
                    }
                    break;
                case "location":   list.add(Manifest.permission.ACCESS_FINE_LOCATION); break;
            }
        }
        return list.toArray(new String[0]);
    }

    private WritableMap buildPermissionsResult(ReadableArray permissions) {
        WritableMap result = Arguments.createMap();
        for (int i = 0; i < permissions.size(); i++) {
            String name = permissions.getString(i);
            if (name == null) continue;
            switch (name) {
                case "camera":
                    result.putBoolean("camera", ContextCompat.checkSelfPermission(mContext, Manifest.permission.CAMERA) == 0);
                    break;
                case "microphone":
                    result.putBoolean("microphone", ContextCompat.checkSelfPermission(mContext, Manifest.permission.RECORD_AUDIO) == 0);
                    break;
                case "storage":
                    result.putBoolean("storage", Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                            || ContextCompat.checkSelfPermission(mContext, Manifest.permission.WRITE_EXTERNAL_STORAGE) == 0);
                    break;
                case "location":
                    result.putBoolean("location", ContextCompat.checkSelfPermission(mContext, Manifest.permission.ACCESS_FINE_LOCATION) == 0);
                    break;
            }
        }
        return result;
    }

    // ========================================================================
    // Monocular Depth Estimation Methods (iOS Only)
    // ========================================================================

    /**
     * Check if monocular depth estimation is supported.
     * Note: Monocular depth estimation is iOS-only (requires Apple CoreML).
     * On Android, use ARCore Depth API instead.
     */
    @ReactMethod
    public void isMonocularDepthSupported(final int sceneNavTag, final Promise promise) {
        WritableMap result = Arguments.createMap();
        result.putBoolean("supported", false);
        result.putString("error", "Monocular depth estimation is iOS-only (requires Apple CoreML). " +
                "Use ARCore Depth API for depth sensing on Android.");
        promise.resolve(result);
    }

    /**
     * Check if monocular depth model is available.
     * Note: Monocular depth estimation is iOS-only.
     */
    @ReactMethod
    public void isMonocularDepthModelAvailable(final int sceneNavTag, final Promise promise) {
        WritableMap result = Arguments.createMap();
        result.putBoolean("available", false);
        result.putString("error", "Monocular depth estimation is iOS-only (requires DepthPro CoreML model). " +
                "Use ARCore Depth API for depth sensing on Android.");
        promise.resolve(result);
    }

    /**
     * Enable/disable monocular depth estimation.
     * Note: No-op on Android (iOS-only feature).
     */
    @ReactMethod
    public void setMonocularDepthEnabled(final int sceneNavTag, final boolean enabled) {
        // No-op on Android
        Log.w("ARSceneNavigatorModule", "setMonocularDepthEnabled is iOS-only. Use ARCore Depth API on Android.");
    }

    /**
     * Set whether to prefer monocular depth over LiDAR.
     * Note: No-op on Android (iOS-only feature).
     */
    @ReactMethod
    public void setPreferMonocularDepth(final int sceneNavTag, final boolean prefer) {
        // No-op on Android
        Log.w("ARSceneNavigatorModule", "setPreferMonocularDepth is iOS-only.");
    }

    /**
     * Check if monocular depth is preferred over LiDAR.
     * Note: Monocular depth estimation is iOS-only.
     */
    @ReactMethod
    public void isPreferMonocularDepth(final int sceneNavTag, final Promise promise) {
        WritableMap result = Arguments.createMap();
        result.putBoolean("preferred", false);
        result.putString("error", "Monocular depth estimation is iOS-only.");
        promise.resolve(result);
    }

    // ========================================================================
    // Cleanup Methods
    // ========================================================================

    /**
     * Explicitly cleanup AR resources when React component unmounts.
     * This ensures proper disposal of AR session and GL resources even if
     * onDetachedFromWindow is not called or delayed.
     */
    @ReactMethod
    public void cleanup(final int sceneNavTag) {
        UIManager uiManager = UIManagerHelper.getUIManager(getReactApplicationContext(), sceneNavTag);
        if (uiManager == null) {
            return;
        }

        ((FabricUIManager) uiManager).addUIBlock(new com.facebook.react.fabric.interop.UIBlock() {
            @Override
            public void execute(com.facebook.react.fabric.interop.UIBlockViewResolver viewResolver) {
                try {
                    View view = viewResolver.resolveView(sceneNavTag);
                    if (view instanceof VRTARSceneNavigator) {
                        VRTARSceneNavigator sceneNavigator = (VRTARSceneNavigator) view;
                        // Trigger explicit cleanup to prevent memory leaks
                        // This ensures ARSession is paused and resources are released
                        sceneNavigator.dispose();
                    }
                } catch (Exception e) {
                    Log.w("ARSceneNavigatorModule", "Error during cleanup: " + e.getMessage());
                }
            }
        });
    }
}
