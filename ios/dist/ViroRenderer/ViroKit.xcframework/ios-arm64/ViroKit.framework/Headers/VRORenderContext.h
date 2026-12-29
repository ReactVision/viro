//
//  VRORenderContext.hpp
//  ViroRenderer
//
//  Created by Raj Advani on 10/13/15.
//  Copyright © 2015 Viro Media. All rights reserved.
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

#ifndef VRORenderContext_h
#define VRORenderContext_h

#include <stdio.h>
#include <vector>
#include <memory>
#include <functional>
#include "VROFrameListener.h"
#include "VROMatrix4f.h"
#include "VROVector3f.h"
#include "VROQuaternion.h"
#include "VROCamera.h"
#include "VROFrameScheduler.h"
#include "VROARSession.h"
#include "VROViewport.h"

class VROFrameSynchronizer;
class VROTexture;
class VROPencil;
class VROInputControllerBase;
class VRODriver;
enum class VROEyeType;

/*
 Holds data specific to the current frame. Includes things like transformation
 matrices. There is nothing driver or device specific contained here.
 
 Objects should *not* hold onto the VRORenderContext, as it is replaced each
 frame with fresh data.
 */
class VRORenderContext {
    
public:
    
    VRORenderContext(std::shared_ptr<VROFrameSynchronizer> synchronizer) :
        _frame(0),
        _frameSynchronizer(synchronizer),
        _hdrEnabled(true),
        _pbrEnabled(true),
        _bloomEnabled(false) {

    }
    
    int getFrame() const {
        return _frame;
    }
    void setFrame(int frame) {
        _frame = frame;
    }
    
    void setEyeType(VROEyeType eye) {
        _eye = eye;
    }
    VROEyeType getEyeType() const {
        return _eye;
    }
    
    void setZNear(float zNear) {
        _zNear = zNear;
    }
    float getZNear() const {
        return _zNear;
    }
    
    void setZFar(float zFar) {
        _zFar = zFar;
    }
    float getZFar() const {
        return _zFar;
    }
    
    void setProjectionMatrix(VROMatrix4f projectionMatrix) {
        _projectionMatrix = projectionMatrix;
    }
    void setViewMatrix(VROMatrix4f viewMatrix) {
        _viewMatrix = viewMatrix;
    }
    void setEnclosureViewMatrix(VROMatrix4f enclosureViewMatrix) {
        _enclosureViewMatrix = enclosureViewMatrix;
    }
    void setOrthographicMatrix(VROMatrix4f orthographicMatrix) {
        _orthographicMatrix = orthographicMatrix;
    }
    void setCamera(VROCamera camera) {
        _camera = camera;
    }
    void setPreviousCamera(VROCamera camera) {
        _previousCamera = camera;
    }
    
    VROMatrix4f getProjectionMatrix() const {
        return _projectionMatrix;
    }
    VROMatrix4f getViewMatrix() const {
        return _viewMatrix;
    }
    VROMatrix4f getEnclosureViewMatrix() const {
        return _enclosureViewMatrix;
    }
    VROMatrix4f getOrthographicMatrix() const {
        return _orthographicMatrix;
    }
    
    std::shared_ptr<VROTexture> getShadowMap() const {
        return _shadowMap;
    }
    void setShadowMap(std::shared_ptr<VROTexture> shadowMap) {
        _shadowMap = shadowMap;
    }
    
    std::shared_ptr<VROTexture> getIrradianceMap() const {
        return _irradianceMap;
    }
    void setIrradianceMap(std::shared_ptr<VROTexture> irradianceMap) {
        _irradianceMap = irradianceMap;
    }

    std::shared_ptr<VROTexture> getPrefilteredMap() const {
        return _prefilteredMap;
    }
    void setPrefilteredMap(std::shared_ptr<VROTexture> map) {
        _prefilteredMap = map;
    }

    std::shared_ptr<VROTexture> getBRDFMap() const {
        return _brdfMap;
    }
    void setBRDFMap(std::shared_ptr<VROTexture> map) {
        _brdfMap = map;
    }
    
    const VROCamera &getCamera() const {
        return _camera;
    }
    const VROCamera &getPreviousCamera() const {
        return _previousCamera;
    }
    
    std::shared_ptr<VROFrameSynchronizer> getFrameSynchronizer() const {
        return _frameSynchronizer;
    }
    
    void setFPS(double fps) {
        _fps = fps;
    }
    double getFPS() const {
        return _fps;
    }

    void setPencil(std::shared_ptr<VROPencil> pencil){
        _pencil = pencil;
    }
    std::shared_ptr<VROPencil> getPencil() const {
        return _pencil;
    }

    void setInputController(std::shared_ptr<VROInputControllerBase> inputController) {
        _inputController = inputController;
    }
    std::shared_ptr<VROInputControllerBase> getInputController() const {
        return _inputController;
    }
    
    void setHDREnabled(bool enabled) {
        _hdrEnabled = enabled;
    }
    bool isHDREnabled() const {
        return _hdrEnabled;
    }

    void setBloomEnabled(bool enabled) {
        _bloomEnabled = enabled;
    }
    bool isBloomEnabled() const {
        return _bloomEnabled;
    }
    
    void setPBREnabled(bool enabled) {
        _pbrEnabled = enabled;
    }
    bool isPBREnabled() const {
        return _pbrEnabled;
    }

    /*
     Occlusion support - depth texture from AR framework for real-world occlusion.
     */
    void setDepthTexture(std::shared_ptr<VROTexture> depthTexture) {
        _depthTexture = depthTexture;
    }
    std::shared_ptr<VROTexture> getDepthTexture() const {
        return _depthTexture;
    }

    void setDepthIsMonocular(bool monocular) { _depthIsMonocular = monocular; }
    bool isDepthMonocular() const { return _depthIsMonocular; }

    void setSceneDepthTexture(std::shared_ptr<VROTexture> texture) {
        _sceneDepthTexture = texture;
        _sceneDepthRequested = false;
    }
    std::shared_ptr<VROTexture> getSceneDepthTexture() const {
        _sceneDepthRequested = true;
        return _sceneDepthTexture;
    }
    /* Whether anything drawn since setSceneDepthTexture() asked for it. */
    bool isSceneDepthRequested() const {
        return _sceneDepthRequested;
    }

    void setCameraBackgroundTexture(std::shared_ptr<VROTexture> texture) {
        _cameraBackgroundTexture = texture;
    }
    std::shared_ptr<VROTexture> getCameraBackgroundTexture() const {
        return _cameraBackgroundTexture;
    }

    void setSemanticTexture(std::shared_ptr<VROTexture> texture) {
        _semanticTexture = texture;
    }
    std::shared_ptr<VROTexture> getSemanticTexture() const {
        return _semanticTexture;
    }

    void setSemanticConfidenceTexture(std::shared_ptr<VROTexture> texture) {
        _semanticConfidenceTexture = texture;
    }
    std::shared_ptr<VROTexture> getSemanticConfidenceTexture() const {
        return _semanticConfidenceTexture;
    }

    void setCameraImageTransform(VROMatrix4f transform) {
        _cameraImageTransform = transform;
    }
    VROMatrix4f getCameraImageTransform() const {
        return _cameraImageTransform;
    }

    void setDepthTextureTransform(VROMatrix4f transform) {
        _depthTextureTransform = transform;
    }
    VROMatrix4f getDepthTextureTransform() const {
        return _depthTextureTransform;
    }

    void setSemanticTextureTransform(VROMatrix4f transform) {
        _semanticTextureTransform = transform;
    }
    VROMatrix4f getSemanticTextureTransform() const {
        return _semanticTextureTransform;
    }

    void setOcclusionMode(VROOcclusionMode mode) {
        _occlusionMode = mode;
    }
    VROOcclusionMode getOcclusionMode() const {
        return _occlusionMode;
    }

    bool isOcclusionEnabled() const {
        return (_occlusionMode == VROOcclusionMode::DepthBased ||
                _occlusionMode == VROOcclusionMode::PeopleOnly)
               && _depthTexture != nullptr;
    }

    void setViewport(VROViewport viewport) {
        _viewport = viewport;
    }
    VROViewport getViewport() const {
        return _viewport;
    }

    /*
     Depth-only draw run by the base render pass right after it binds and clears
     its target, before any scene geometry: whatever it writes to the depth buffer
     hides the scene behind it. Used on Quest to cut the user's tracked hands out
     of the projection layer so the passthrough hands show through. Empty by
     default; the platform renderer installs it once and it gates itself.

     The callback may change driver state through the VRODriver setters, but
     must leave no shader or vertex array bound.
     */
    typedef std::function<void(const VRORenderContext &, std::shared_ptr<VRODriver> &)> DepthPrepass;
    void setDepthPrepass(DepthPrepass prepass) {
        _depthPrepass = prepass;
    }
    const DepthPrepass &getDepthPrepass() const {
        return _depthPrepass;
    }

    /*
     Draw run by the base render pass after the scene, against the scene's depth, before the pencil. Used on Quest
     to outline the user's tracked hands where scene content covers them. Same contract as the depth prepass.
     */
    typedef std::function<void(const VRORenderContext &, std::shared_ptr<VRODriver> &)> OverlayPass;
    void setOverlayPass(OverlayPass pass) {
        _overlayPass = pass;
    }
    const OverlayPass &getOverlayPass() const {
        return _overlayPass;
    }

private:
    
    int _frame;
    VROEyeType _eye;
    double _fps;
    bool _hdrEnabled;
    bool _pbrEnabled;
    bool _bloomEnabled;
    
    /*
     The standard view and projection matrices. The view matrix is specific for
     the eye currently being rendered (it includes the stereo translation).
     */
    VROMatrix4f _projectionMatrix;
    VROMatrix4f _viewMatrix;
    
    /*
     The view matrix for camera enclosure objects (e.g. skyboxes).
     */
    VROMatrix4f _enclosureViewMatrix;
    
    /*
     The projection matrix used for orthographically rendered geometries.
     */
    VROMatrix4f _orthographicMatrix;
    
    /*
     The camera used for this frame.
     */
    VROCamera _camera;
    
    /*
     The camera used during the previous frame. Useful for computing deltas, if
     required.
     */
    VROCamera _previousCamera;
    
    /*
     The near and far clipping planes.
     */
    float _zNear, _zFar;
    
    /*
     Synchronizer used to add or remove frame listeners.
     */
    std::shared_ptr<VROFrameSynchronizer> _frameSynchronizer;
    
    /*
     The texture containing shadow maps for all lights. This is a depth texture array.
     */
    std::shared_ptr<VROTexture> _shadowMap;
    
    /*
     Diffuse irradiance map used for PBR image-based lighting.
     */
    std::shared_ptr<VROTexture> _irradianceMap;

    /*
     Prefiltered irradiance map used for PBR image-based specular lighting.
     */
    std::shared_ptr<VROTexture> _prefilteredMap;

    /*
     BRDF irradiance map used for PBR image-based specular lighting.
     */
    std::shared_ptr<VROTexture> _brdfMap;

    /*
     VROPencil is used for drawing a list of VROPolylines in a separate render pass,
     after having rendered the scene, mainly for representing debug information.
     */
    std::shared_ptr<VROPencil> _pencil;

    /*
     See setDepthPrepass().
     */
    DepthPrepass _depthPrepass;
    OverlayPass _overlayPass;

    /*
     The input controller being used.
     */
    std::shared_ptr<VROInputControllerBase> _inputController;

    /*
     Depth texture from AR framework for occlusion.
     */
    std::shared_ptr<VROTexture> _depthTexture;
    bool _depthIsMonocular = false;

    /*
     Scene depth texture captured from the previous frame's base render pass.
     Null for the first frame or when HDR rendering is disabled.
     Sampled as raw depth values (no PCF compare mode).
     */
    std::shared_ptr<VROTexture> _sceneDepthTexture;
    mutable bool _sceneDepthRequested = false;

    /*
     Live AR camera background texture. On Android this is GL_TEXTURE_EXTERNAL_OES;
     on iOS it is a standard GL_TEXTURE_2D. Null when no AR session is active.
     */
    std::shared_ptr<VROTexture> _cameraBackgroundTexture;

    /*
     Semantic segmentation texture (R8, per-pixel label 0-11 = VROSemanticLabel).
     Updated each frame when semantic mode is enabled. Null when not available.
     */
    std::shared_ptr<VROTexture> _semanticTexture;

    /*
     Per-pixel confidence for the semantic label (R8, 0=uncertain, 255=certain).
     Updated each frame alongside _semanticTexture. When not provided by the platform
     (e.g. iOS), a 1×1 all-white texture is used so the shader always reads conf=1.0.
     */
    std::shared_ptr<VROTexture> _semanticConfidenceTexture;

    /*
     Transform mapping viewport UV coordinates to camera image UV coordinates.
     This accounts for device orientation and camera crop/zoom.
     */
    VROMatrix4f _cameraImageTransform;

    /*
     Transform to convert from screen UV to depth texture UV.
     */
    VROMatrix4f _depthTextureTransform;

    /*
     Transform to convert from GL screen UV (y=0 bottom) to semantic texture UV.
     Equals getViewportToCameraImageTransform() converted to GL convention.
     Valid on both iOS (ARCore semantics) and Android (ARCore semantics).
     */
    VROMatrix4f _semanticTextureTransform;

    /*
     Current occlusion mode.
     */
    VROOcclusionMode _occlusionMode = VROOcclusionMode::Disabled;

    /*
     Current viewport dimensions.
     */
    VROViewport _viewport;

};

#endif /* VRORenderContext_h */
