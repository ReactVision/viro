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

import android.view.View;
import android.view.ViewGroup;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.JSApplicationCausedNativeException;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.viromedia.bridge.utility.ViroEventEmitter;
import com.viro.core.EventDelegate;
import com.viro.core.internal.CameraCallback;
import com.viro.core.Node;
import com.viro.core.PhysicsShape;
import com.viro.core.PhysicsWorld;
import com.viro.core.Scene;
import com.viro.core.Texture;
import com.viro.core.Vector;
import com.viro.core.ViroContext;
import com.viromedia.bridge.module.SoundModule;
import com.viro.core.VideoTexture;
import com.viro.core.Renderer;
import com.viromedia.bridge.utility.Helper;
import com.viromedia.bridge.utility.ViroEvents;

public class VRTScene extends VRTNode implements Scene.VisibilityListener {
    private static final String TAG = VRTScene.class.getSimpleName();
    private static final String SIZE_KEY = "size";
    private static final String WALL_MATERIAL_KEY = "wallMaterial";
    private static final String CEILING_MATERIAL_KEY = "ceilingMaterial";
    private static final String FLOOR_MATERIAL_KEY = "floorMaterial";
    private static final String DEFAULT_MATERIAL = "transparent";
    private static final float[] DEFAULT_SIZE = {0,0,0};

    protected Scene mNativeScene;
    private boolean mToneMappingEnabled = true;
    private Renderer mNativeRenderer;
    private VRTCamera mCamera;
    // The React tag of the camera JS asked for, or 0 for the default camera. See setActiveCameraTag.
    private int mActiveCameraTag = 0;
    private float[] mSoundRoomSize = DEFAULT_SIZE;
    private String mWallMaterial;
    private String mCeilingMaterial;
    private String mFloorMaterial;

    // Platform Information (set by SceneNavigator.java)
    private String mPlatform;
    private String mHeadset;
    private String mController;

    public VRTScene(ReactContext reactContext) {
        super(reactContext);
        mVisible = true; // Scenes are always visible!
        mParentHasAppeared = true;
    }

    @Override
    protected Node createNodeJni() {
        mNativeScene = createSceneJni();
        return mNativeScene.getRootNode();
    }

    /*
     This function creates and returns a Scene. Child classes
     should override to return a different Scene if desired.
     */
    protected Scene createSceneJni() {
        Scene sceneJni = new Scene();
        sceneJni.setVisibilityListener(this);
        return sceneJni;
    }

    @Override
    public void onTearDown() {
        if (!isTornDown()) {
            mNativeScene.dispose();
        }
        super.onTearDown();
    }

    @Override
    public void setViroContext(ViroContext context) {
        super.setViroContext(context);
        // ViroSound.playOneShot has no component to take a context from: it plays
        // through the renderer of the scene mounted most recently.
        SoundModule.setActiveViroContext(context);
    }

    public Scene getNativeScene() {
        return mNativeScene;
    }

    public void setBackgroundVideoTexture(VideoTexture videoTexture) {
        mNativeScene.setBackgroundTexture(videoTexture);
    }

    public void setNativeRenderer(Renderer nativeRenderer) {
        mNativeRenderer = nativeRenderer;
        setCameraIfPossible();
    }

    public void setBackgroundImageTexture(Texture texture) {
        mNativeScene.setBackgroundTexture(texture);
    }

    public void setBackgroundRotation(float[] rotation) {
        mNativeScene.setBackgroundRotation(Helper.toRadiansVector(rotation));
    }

    public void setBackgroundCubeImageTexture(Texture texture) {
        mNativeScene.setBackgroundCubeTexture(texture);
    }

    public void setBackgroundCubeWithColor(long color) {
        mNativeScene.setBackgroundCubeWithColor(color);
    }

    public void setSoundRoom(ReadableMap soundRoom) {
        mSoundRoomSize = soundRoom.hasKey(SIZE_KEY) ? Helper.toFloatArray(soundRoom.getArray(SIZE_KEY)) : DEFAULT_SIZE;
        mWallMaterial = soundRoom.hasKey(WALL_MATERIAL_KEY) ? soundRoom.getString(WALL_MATERIAL_KEY) : DEFAULT_MATERIAL;
        mCeilingMaterial = soundRoom.hasKey(CEILING_MATERIAL_KEY) ? soundRoom.getString(CEILING_MATERIAL_KEY) : DEFAULT_MATERIAL;
        mFloorMaterial = soundRoom.hasKey(FLOOR_MATERIAL_KEY) ? soundRoom.getString(FLOOR_MATERIAL_KEY) : DEFAULT_MATERIAL;
        if (mViroContext != null) {
            mNativeScene.setSoundRoom(mViroContext, new Vector(mSoundRoomSize),
                    Scene.AudioMaterial.valueFromString(mWallMaterial),
                    Scene.AudioMaterial.valueFromString(mCeilingMaterial),
                    Scene.AudioMaterial.valueFromString(mFloorMaterial));
        }
    }

    public void setPostProcessEffects(ReadableArray effects){
        if (effects == null || effects.size() == 0){
            mNativeScene.setEffects(null);
            return;
        }

        String nativeEffects[] = new String[effects.size()];
        for (int i = 0; i < effects.size(); i ++){
            String effect = effects.getString(i);
            nativeEffects[i] = effect;
        }
        if (!mNativeScene.setEffects(nativeEffects)){
            onError("Viro: Attempted to set an invalid effect!");
        }
    }

    // PBR rides on HDR in the choreographer (isPBREnabled returns _hdrEnabled &&
    // _pbrEnabled), so an app that switches HDR off to stop the default Hable curve
    // moving every colour it renders also drops every PBR material back to Blinn,
    // losing roughness, metalness and the ambient occlusion map with it. This is the
    // other lever: HDR stays on and the tone mapping pass passes colour through.
    public void setToneMappingEnabled(boolean toneMappingEnabled) {
        mToneMappingEnabled = toneMappingEnabled;
        if (mNativeScene != null) {
            mNativeScene.setToneMappingEnabled(toneMappingEnabled);
        }
    }

    public void setCanCameraTransformUpdate(boolean canCameraTransformUpdate) {
        mEventDelegateJni.setEventEnabled(EventDelegate.EventAction.ON_CAMERA_TRANSFORM_UPDATE, canCameraTransformUpdate);
    }

    @Override
    public void addView(View child, int index) {
        super.addView(child, index);
    }

    private void setCameraIfPossible() {
        if (mCamera != null && mNativeRenderer != null && !isTornDown()) {
            mNativeRenderer.setPointOfView(mCamera.getNodeRootTransformCamera().getNodeJni());
        }
    }

    public void setCamera(VRTCamera camera) {
        mCamera = camera;
        mActiveCameraTag = camera != null ? camera.getId() : 0;
        setCameraIfPossible();
    }

    public void removeCamera(VRTCamera camera) {
        if (mCamera != camera) {
            return;
        }

        if (mNativeRenderer != null && !isTornDown()) {
            mNativeRenderer.setPointOfView(null);
        }
        mCamera = null;
        if (camera != null && mActiveCameraTag == camera.getId()) {
            mActiveCameraTag = 0;
        }
    }

    /**
     * The React tag of the camera this scene has been asked to draw from, or 0 for the scene's
     * default camera. JS sets it through the {@code activeCameraTag} prop (CameraModule sets it
     * too).
     *
     * The camera's view may not be in the tree when the tag arrives: on iOS React Native's
     * legacy interop holds back a child inserted anywhere but at the end of its parent until
     * that parent next updates, and the prop is what makes the scene update. So the tag is
     * kept, and a camera that is not here yet is attached by {@link #cameraDidJoinScene} as it
     * joins the tree. Until then the scene keeps drawing from the camera it has.
     */
    public void setActiveCameraTag(int tag) {
        mActiveCameraTag = tag;
        if (tag == 0) {
            if (mCamera != null) {
                removeCamera(mCamera);
            }
            return;
        }
        if (mCamera != null && mCamera.getId() == tag) {
            return;
        }
        VRTCamera camera = findCameraWithTag(this, tag);
        if (camera != null) {
            setCamera(camera);
        }
    }

    public int getActiveCameraTag() {
        return mActiveCameraTag;
    }

    /**
     * Called by a VRTCamera as it joins this scene's tree (its scene is set). Attaches it if it
     * is the requested camera.
     */
    public void cameraDidJoinScene(VRTCamera camera) {
        if (mActiveCameraTag != 0 && camera != mCamera && camera.getId() == mActiveCameraTag) {
            setCamera(camera);
        }
    }

    private static VRTCamera findCameraWithTag(ViewGroup root, int tag) {
        for (int i = 0; i < root.getChildCount(); i++) {
            View child = root.getChildAt(i);
            if (child instanceof VRTCamera && child.getId() == tag) {
                return (VRTCamera) child;
            }
            if (child instanceof ViewGroup) {
                VRTCamera camera = findCameraWithTag((ViewGroup) child, tag);
                if (camera != null) {
                    return camera;
                }
            }
        }
        return null;
    }

    public void getCameraPositionAsync(CameraCallback callback) {
        if (mViroContext == null || isTornDown()) {
            callback.onGetCameraOrientation(0,0,0,0,0,0,0,0,0,0,0,0);
        }
        else {
            mViroContext.getCameraOrientation(callback);
        }
    }

    /**
     * Override the setId function to notify the JS layer of the platform information. We do this
     * here because if you can't emit events to the JS layer before ID is set.
     */
    @Override
    public void setId(int id) {
        super.setId(id);
        // make sure platform info was set before we go notifying js of nothing.
        if (mPlatform != null) {
            notifyPlatformInformation();
        }
    }

    /**
     * This method is called to set the platform information on the Scene so that it can call
     * the listener in javascript to let developers listen for the platform.
     */
    public void setPlatformInformation(String platform, String headset, String controller) {
        mPlatform = platform;
        mHeadset = headset;
        mController = controller;

        if (getId() != View.NO_ID) {
            notifyPlatformInformation();
        }
    }

    private void notifyPlatformInformation() {
        WritableMap event = Arguments.createMap();
        event.putString("platform", mPlatform);
        event.putString("headset", mHeadset);
        event.putString("controller", mController);
        WritableMap eventContainer = Arguments.createMap();
        eventContainer.putMap("platformInfoViro", event);
        ViroEventEmitter.emit(mReactContext, getId(), ViroEvents.ON_PLATFORM_UPDATE, eventContainer);
    }

    public void setPhysicsWorld(ReadableMap map){
        if (map == null){
            return;
        }

        if (map.hasKey("gravity")){
            ReadableArray readableParams = map.getArray("gravity");
            if (readableParams.size() != 3){
                throw new JSApplicationCausedNativeException("Incorrect parameters provided " +
                        "for gravity, expected: [x, y, z]!");
            } else {
                float params[] = new float[readableParams.size()];
                for (int i = 0; i < readableParams.size(); i ++){
                    params[i] = (float) readableParams.getDouble(i);
                }
                mNativeScene.getPhysicsWorld().setGravity(new Vector(params));
            }
        }

        if (map.hasKey("drawBounds")) {
            mNativeScene.getPhysicsWorld().setDebugDraw(map.getBoolean("drawBounds"));
        } else {
            mNativeScene.getPhysicsWorld().setDebugDraw(false);
        }
    }

    public void findCollisionsWithRayAsync(float[] fromPos, float toPos[], boolean closest,
                                           String tag,
                                           PhysicsWorld.HitTestListener callback) {
        mNativeScene.getPhysicsWorld().findCollisionsWithRayAsync(new Vector(fromPos), new Vector(toPos),
                closest, tag, callback);
    }

    public void findCollisionsWithShapeAsync(float[] from, float[] to, PhysicsShape shape, String tag,
                                             PhysicsWorld.HitTestListener callback) {
        mNativeScene.getPhysicsWorld().findCollisionsWithShapeAsync(new Vector(from), new Vector(to),
                shape, tag, callback);
    }

    /**
     * Attach Renderer Delegate callbacks to the Scene to be propagated
     * across all of it's child views.
     */
    @Override
    public void onSceneWillAppear() {
        // Posted from the render thread, so it can arrive after onTearDown disposed the scene.
        if (isTornDown()) {
            return;
        }
        // Re-asserted here because a Scene opens tone-mapped whatever the last one was
        // told, the same reason the post-process effects are reset on appear.
        if (mNativeScene != null) {
            mNativeScene.setToneMappingEnabled(mToneMappingEnabled);
        }
        sceneWillAppear();
    }

    @Override
    public void onSceneDidAppear() {
        sceneDidAppear();
    }

    @Override
    public void onSceneWillDisappear() {
        sceneWillDisappear();
    }

    @Override
    public void onSceneDidDisappear() {
        sceneDidDisappear();
    }
}
