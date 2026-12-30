//
//  VROARSession.h
//  ViroKit
//
//  Created by Raj Advani on 6/6/17.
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

#ifndef VROARSession_h
#define VROARSession_h

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <functional>
#include <memory>
#include <set>
#include <string>
#include "VROLog.h"
#include "VROMatrix4f.h"
#include "VROARImageDatabase.h"
#include "VROGeospatial.h"
#include "VROSemantics.h"
#include "VROARCaptureConditions.h"

class VROARAnchor;
class VROGeospatialAnchor;
class VROARFrame;
class VROTexture;
class VROViewport;
class VROScene;
class VROARNode;
class VRONode;
class VROARSessionDelegate;
class VROARImageTarget;
class VROARObjectTarget;
class VROVisionModel;
enum class VROCameraOrientation; //defined in VROCameraTexture.h

/*
 Determines if the AR session tracks nothinng, tracks orientation only, or
 tracks both orientation and position.
 */
enum class VROTrackingType {
    PrerecordedVideo,   // Tracks nothing, uses pre-recorded video as camera
    Front,              // Tracks orientation, using front-facing camera
    DOF3,               // Tracks orientation, using back-facing camera
    DOF6                // Tracks orientation and position, using back-facing camera
};

/*
 The types of objects the AR session should scan each frame 
 to detect. A VROARAnchor is created for each detected object.
 */
enum class VROAnchorDetection {
    PlanesHorizontal,
    PlanesVertical
};

/*
 The world alignment chosen at the start of the AR Session.
 */
enum class VROWorldAlignment {
    Gravity,
    GravityAndHeading,
    Camera
};

/*
 The video quality that the ARSession should *attempt* to use.
 */
enum class VROVideoQuality {
    Low,
    High
};

/*
 The implementation of image tracking to use.
 */
enum class VROImageTrackingImpl {
    ARCore,
    ARKit,
    None,   // no image tracking (visionOS, web)
};

enum class VROCloudAnchorProvider {
    None,
    ARCore,
    ReactVision,  // ReactVision custom backend (ReactVisionCCA)
};

enum class VROGeospatialAnchorProvider {
    None,
    ARCoreGeospatial,
    ReactVision,  // ReactVision custom backend (RVCCAGeospatialProvider)
};

/*
 The occlusion mode determines how virtual content is occluded
 by real-world objects.
 */
enum class VROOcclusionMode {
    Disabled,       // No occlusion - virtual objects always render on top
    DepthBased,     // Use depth data to occlude virtual objects behind real-world surfaces
    PeopleOnly,     // Only occlude virtual objects behind detected people (iOS 13+/Android with ARCore)
    DepthOnly       // Activates depth sensing WITHOUT occlusion rendering (depth data available, no visual occlusion)
};

/*
 The state of an in-progress (or not-yet-started) AR session recording. See
 startRecording() below.
 */
enum class VROARRecordingStatus {
    None,           // Never started (or stopped and cleaned up)
    Recording,      // Actively writing video.mp4 + session.jsonl
    IOError,        // Recording halted because a write failed
    Unsupported     // This platform/session cannot record
};

/*
 Where an AR session recording is written. See
 ViroWorkspace/plans/viro-ar-recording-playback-plan.md §2.2 for the format
 written into outputDir: video.mp4 (H.264) + session.jsonl (header/imu/pose/
 anchor records, one JSON object per line).
 */
struct VROARRecordingConfig {
    std::string outputDir;

    /*
     Also record the device's depth under depth/ (see session.jsonl's `depth`
     records). Only honoured when the session already has depth capture on, see
     VROARSession::setDepthCaptureEnabled().
     */
    bool depth = false;

    /*
     Longest sensor exposure while recording, in seconds; 0 leaves the camera's
     own choice. In low light the camera exposes up to a whole frame (1/30 s), and
     turning the phone then smears every photo; a cap of 1/60 s halves that blur
     for more noise, which ViroScan can filter. iOS 16 and later; Android cannot
     set ARCore's exposure and ignores it.
     */
    double maxExposureSeconds = 0;

    /*
     Turn the torch on while recording. It lights only a few metres and moves with
     the phone, which changes the shading between photos, so it helps close-up
     scans in the dark and hurts wide ones.
     */
    bool torch = false;

    /*
     Encode video.mp4 as HEVC instead of H.264, where the device has an HEVC
     encoder; noisy low-light video keeps more detail at the same bitrate.
     */
    bool hevc = false;

    /*
     Video bitrate in bits per second; 0 keeps the default (11 Mbps).
     */
    int bitrate = 0;

    /*
     Also capture high-resolution stills while the camera moves (stills/ and
     `still` lines in session.jsonl), which ViroScan prefers to video frames for
     photogrammetry. iOS 16 and later; ignored elsewhere.
     */
    bool stills = false;
};

/*
 What a finished recording wrote, passed to stopRecording()'s callback once
 video.mp4, session.jsonl and any depth files are complete.
 */
struct VROARRecordingResult {
    bool success = false;
    std::string error;        // Empty on success
    double durationSec = 0;   // First to last recorded frame
    int frames = 0;           // Camera frames, one `pose` line each
    int depthFrames = 0;      // `depth` lines (PNG pairs) written
    int gpsFixes = 0;         // `pose` lines carrying a `gps` object
    int stills = 0;           // High-resolution stills written under stills/
    int64_t bytes = -1;       // Size of every file written; < 0 when unknown
};

/*
 Manages the device camera and motion tracking for AR.
 */
class VROARSession {
public:
    
    VROARSession(VROTrackingType trackingType, VROWorldAlignment worldAlignment) :
        _trackingType(trackingType),
        _worldAlignment(worldAlignment) {
#if VRO_PLATFORM_IOS
        _imageTrackingImpl = VROImageTrackingImpl::ARKit;
#elif VRO_PLATFORM_ANDROID
        _imageTrackingImpl = VROImageTrackingImpl::ARCore;
#else
        _imageTrackingImpl = VROImageTrackingImpl::None;
#endif
    }
    virtual ~VROARSession() {}
    
    VROTrackingType getTrackingType() const {
        return _trackingType;
    }
    
    /*
     Change the tracking type used by the AR session. Note this may
     restart the AR session, causing all objects to lose tracking.
     */
    virtual void setTrackingType(VROTrackingType trackingType) = 0;

    VROWorldAlignment getWorldAlignment() const {
        return _worldAlignment;
    }
    
    VROImageTrackingImpl getImageTrackingImpl() const {
        return _imageTrackingImpl;
    }
    
    /*
     The scene associated with this session.
     */
    const std::shared_ptr<VROScene> getScene() const {
        return _scene;
    }
    virtual void setScene(std::shared_ptr<VROScene> scene) {
        _scene = scene;
    }
    
    /*
     The delegate set by the application to respond to events from the
     AR session.
     */
    std::shared_ptr<VROARSessionDelegate> getDelegate() {
        return _delegate.lock();
    }
    virtual void setDelegate(std::shared_ptr<VROARSessionDelegate> delegate) {
        _delegate = delegate;
    }
    
    /*
     Start the session. The session cannot be started until its
     scene, viewport, and orientation have been set.
     */
    virtual void run() = 0;
    
    /*
     Pause the session. No new frames will be created.
     */
    virtual void pause() = 0;

    /*
     Resets the VROARSession depending on the given boolean flags. If no flags
     are set to true, then nothing will happen.
     */
    virtual void resetSession(bool resetTracking, bool removeAnchors) = 0;

    /*
     Returns true if at least one frame has been generated.
     */
    virtual bool isReady() const = 0;
    
    /*
     Set what anchors will be auto-detected by the AR session. Returns true if successful (e.g.
     if the device supports these forms of anchor detection).
     */
    virtual bool setAnchorDetection(std::set<VROAnchorDetection> types) = 0;

    /*
     Set the provider to use for hosting and resolving cloud anchors.
     */
    virtual void setCloudAnchorProvider(VROCloudAnchorProvider provider) = 0;

    /*
     Set the provider to use for geospatial anchors.
     */
    virtual void setGeospatialAnchorProvider(VROGeospatialAnchorProvider provider) {
        _geospatialAnchorProvider = provider;
    }

    VROGeospatialAnchorProvider getGeospatialAnchorProvider() const {
        return _geospatialAnchorProvider;
    }

    /*
     * Set camera's ArFocusMode as AUTO_FOCUS if enabled is true, else set to FIXED_FOCUS
     */
    virtual void setAutofocus(bool enabled) = 0;

    /*
     * Return true if camera's ArFocusMode is set to AUTO_FOCUS;
     */
    virtual bool isCameraAutoFocusEnabled() = 0;

    /*
     Set a number > 0 to enable continuous image tracking (vs static detection).
     (iOS 12+ only)
     */
    virtual void setNumberOfTrackedImages(int numImages) = 0;

    /*
     Enables the user to load in a pre-defined set of AR Image Targets
     */
    virtual void loadARImageDatabase(std::shared_ptr<VROARImageDatabase> arImageDatabase) = 0;

    /*
     Unloads the most recently loaded ARImageDatabase.
     */
    virtual void unloadARImageDatabase() = 0;

    /*
     Adds an image target that should be tracked by this session.
     */
    virtual void addARImageTarget(std::shared_ptr<VROARImageTarget> target) = 0;

    /*
     Removes an image target that should no longer be tracked by this session and the
     corresponding anchor that matched with the target. If the image target has not
     been found yet, then the given anchor should be nullptr
     */
    virtual void removeARImageTarget(std::shared_ptr<VROARImageTarget> target) = 0;

    /*
     Adds an object target that should be tracked by this session.
     */
    virtual void addARObjectTarget(std::shared_ptr<VROARObjectTarget> target) = 0;
    
    /*
     Removes an object target that should no longer be tracked by this session and the
     corresponding anchor that matched with the target.
     */
    virtual void removeARObjectTarget(std::shared_ptr<VROARObjectTarget> target) = 0;

    /*
     Add or remove anchors from the session. These methods are used for
     placing anchors that are *not* auto-detected. The AR session will
     not keep these anchors up to date; that is the responsibility of the
     system that added the anchor.
     */
    virtual void addAnchor(std::shared_ptr<VROARAnchor> anchor) = 0;
    virtual void removeAnchor(std::shared_ptr<VROARAnchor> anchor) = 0;
    
    /*
     Invoke to update the anchor's node with the latest transformation
     data contained in the anchor, alerting delegates in the process.
     */
    virtual void updateAnchor(std::shared_ptr<VROARAnchor> anchor) = 0;

    /*
     Host an anchor on the cloud anchor provider we're using. Hosting an anchor is an
     asynchronous process that will eventually return the hosted anchor to the
     given callback.

     The ttlDays parameter specifies how long the cloud anchor should be stored
     on the cloud anchor service. Valid values range from 1 to 365 days.
     */
    virtual void hostCloudAnchor(std::shared_ptr<VROARAnchor> anchor,
                                 int ttlDays,
                                 std::function<void(std::shared_ptr<VROARAnchor>)> onSuccess,
                                 std::function<void(std::string error)> onFailure) = 0;
    
    /*
     Resolve an anchor with the given cloud identifier. This is an asynchronous process. If found,
     the anchor will be returned in the given callback.
     */
    virtual void resolveCloudAnchor(std::string cloudAnchorId,
                                    std::function<void(std::shared_ptr<VROARAnchor> anchor)> onSuccess,
                                    std::function<void(std::string error)> onFailure) = 0;

    /*
     Progress of the resolve currently running. Returns false when none is,
     which is also the answer from any session with no ReactVision provider.

     Worth having because resolving on a phone is multi-frame SIFT over a 30
     second window: between issuing the resolve and its callback a caller
     otherwise has nothing at all to show, and cannot tell "the anchor has never
     been seen" from "seen once, holding for a second match".
     */
    virtual bool getCloudAnchorStatus(std::string &message, float &progress) {
        return false;
    }
    
    /*
     Invoke each rendering frame. Updates the AR session with the latest
     AR data, and returns this in a VROARFrame. The camera background is
     updated at this point as well.
     */
    virtual std::unique_ptr<VROARFrame> &updateFrame() = 0;
    
    /*
     Get the last frame that was generated via updateFrame().
     */
    virtual std::unique_ptr<VROARFrame> &getLastFrame() = 0;
    
    /*
     Get the background texture for this AR session. The contents of this
     texture are updated after each call to updateFrame().
     */
    virtual std::shared_ptr<VROTexture> getCameraBackgroundTexture() = 0;

    /*
     Get the semantic texture for the current frame. Each pixel is a VROSemanticLabel
     value (0-11, R8 format). Returns nullptr if semantic mode is not enabled or
     the platform does not support it.
     */
    virtual std::shared_ptr<VROTexture> getSemanticTexture() { return nullptr; }

    /*
     Get the confidence texture for the current frame. Each pixel is a confidence value
     (R8, 0=uncertain, 255=certain) corresponding to the label in getSemanticTexture().
     Returns nullptr if not supported; callers should substitute a 1×1 white texture.
     */
    virtual std::shared_ptr<VROTexture> getSemanticConfidenceTexture() { return nullptr; }

    /*
     Invoke when the viewport changes. The AR engine may adjust its camera
     background and projection matrices in response to a viewport change.
     */
    virtual void setViewport(VROViewport viewport) = 0;
    
    /*
     Invoke when orientation changes, so the AR engine can make the 
     necessary adjustments.
     */
    virtual void setOrientation(VROCameraOrientation orientation) = 0;

    /*
     Sets AR world origin to the given transform.
     */
    virtual void setWorldOrigin(VROMatrix4f relativeTransform) = 0;

    /*
     Sets the video quality to use.
     */
    virtual void setVideoQuality(VROVideoQuality quality) = 0;
    
    /*
     Set an underlying computer vision model to receive the camera image
     each frame.
     */
    virtual void setVisionModel(std::shared_ptr<VROVisionModel> visionModel) = 0;

    /*
     Set the occlusion mode for AR rendering. When enabled, virtual objects
     will be properly occluded by real-world surfaces or people.
     */
    virtual void setOcclusionMode(VROOcclusionMode mode) {
        _occlusionMode = mode;
    }

    /*
     Notify the session that world mesh was enabled or disabled.
     Platform implementations use this to activate depth sensing when the
     world mesh needs it (e.g. ARCore must set DepthMode::Automatic).
     */
    virtual void onWorldMeshEnabled(bool enabled) {}

    /*
     Ask the session to measure depth for recording, on devices that can. This
     reconfigures the underlying AR session, so it should be set before a
     recording starts rather than by it. Combined with what occlusion and the
     world mesh need: it never turns their depth off.
     */
    virtual void setDepthCaptureEnabled(bool enabled) {
        _depthCaptureEnabled = enabled;
    }

    bool isDepthCaptureEnabled() const {
        return _depthCaptureEnabled;
    }

    /*
     Get the current occlusion mode.
     */
    VROOcclusionMode getOcclusionMode() const {
        return _occlusionMode;
    }

    /*
     Returns true if occlusion is supported on this device.
     */
    virtual bool isOcclusionSupported() const {
        return false;
    }

    /*
     Returns true if the specified occlusion mode is supported on this device.
     */
    virtual bool isOcclusionModeSupported(VROOcclusionMode mode) const {
        return mode == VROOcclusionMode::Disabled;
    }

    // ========================================================================
    // Geospatial API
    // ========================================================================

    /*
     Set the delegate to receive geospatial tracking updates.
     */
    virtual void setGeospatialDelegate(std::shared_ptr<VROGeospatialDelegate> delegate) {
        _geospatialDelegate = delegate;
    }

    std::shared_ptr<VROGeospatialDelegate> getGeospatialDelegate() {
        return _geospatialDelegate.lock();
    }

    /*
     Returns true if geospatial mode is supported on this device.
     */
    virtual bool isGeospatialModeSupported() const {
        return false;
    }

    /*
     Enable or disable geospatial mode. When enabled, the session will track
     the device's position relative to the Earth using GPS and VPS.
     */
    virtual void setGeospatialModeEnabled(bool enabled) {
        // Default implementation does nothing
    }

    /*
     Get the current Earth tracking state.
     */
    virtual VROEarthTrackingState getEarthTrackingState() const {
        return VROEarthTrackingState::Stopped;
    }

    /*
     Get the current camera geospatial pose. Returns an invalid pose if
     geospatial tracking is not available.
     */
    virtual VROGeospatialPose getCameraGeospatialPose() const {
        return VROGeospatialPose();
    }

    /*
     WS-D: true if the OS has only granted approximate/reduced-accuracy location
     (iOS 14+ "Precise Location" off) and a request for temporary full accuracy
     was denied or is unavailable. When true, horizontalAccuracy will stay at
     the ~km scale and getEarthTrackingState() will never leave Localizing —
     the app should surface an explicit error instead of waiting.
     */
    virtual bool isLocationAccuracyReduced() const {
        return false;
    }

    /*
     Check VPS availability at the specified location.
     The callback will be called with the availability status.
     */
    virtual void checkVPSAvailability(double latitude, double longitude,
                                      std::function<void(VROVPSAvailability)> callback) {
        if (callback) {
            callback(VROVPSAvailability::Unknown);
        }
    }

    /*
     Create a WGS84 geospatial anchor at the specified location.
     WGS84 anchors are positioned using absolute coordinates on the WGS84 ellipsoid.
     */
    virtual void createGeospatialAnchor(double latitude, double longitude, double altitude,
                                        VROQuaternion quaternion,
                                        std::function<void(std::shared_ptr<VROGeospatialAnchor>)> onSuccess,
                                        std::function<void(std::string error)> onFailure) {
        if (onFailure) {
            onFailure("Geospatial anchors not supported");
        }
    }

    virtual void resolveGeospatialAnchor(const std::string& platformUuid, VROQuaternion quaternion,
                                          std::function<void(std::shared_ptr<VROGeospatialAnchor>)> onSuccess,
                                          std::function<void(std::string error)> onFailure) {
        if (onFailure) {
            onFailure("Resolve geospatial anchor not supported");
        }
    }

    // Host a geospatial anchor to the ReactVision backend at the given GPS position.
    // Returns the platform UUID via onSuccess(platformUuid) string callback.
    virtual void hostGeospatialAnchor(double latitude, double longitude, double altitude,
                                       const std::string& altitudeMode,
                                       std::function<void(std::string platformUuid)> onSuccess,
                                       std::function<void(std::string error)> onFailure) {
        if (onFailure) {
            onFailure("Host geospatial anchor not supported");
        }
    }

    /*
     Create a terrain anchor at the specified location.
     Terrain anchors are positioned relative to the terrain surface.
     The altitude parameter specifies meters above the terrain.
     */
    virtual void createTerrainAnchor(double latitude, double longitude, double altitudeAboveTerrain,
                                     VROQuaternion quaternion,
                                     std::function<void(std::shared_ptr<VROGeospatialAnchor>)> onSuccess,
                                     std::function<void(std::string error)> onFailure) {
        if (onFailure) {
            onFailure("Terrain anchors not supported");
        }
    }

    /*
     Create a rooftop anchor at the specified location.
     Rooftop anchors are positioned relative to a building rooftop.
     The altitude parameter specifies meters above the rooftop.
     */
    virtual void createRooftopAnchor(double latitude, double longitude, double altitudeAboveRooftop,
                                     VROQuaternion quaternion,
                                     std::function<void(std::shared_ptr<VROGeospatialAnchor>)> onSuccess,
                                     std::function<void(std::string error)> onFailure) {
        if (onFailure) {
            onFailure("Rooftop anchors not supported");
        }
    }

    /*
     Remove a geospatial anchor from the session.
     */
    virtual void removeGeospatialAnchor(std::shared_ptr<VROGeospatialAnchor> anchor) {
        // Default implementation does nothing
    }

    // ========================================================================
    // ReactVision Cloud Anchor Management API
    // These do not require an active AR frame — they are pure backend operations.
    // ========================================================================

    virtual void rvGetCloudAnchor(
        const std::string& anchorId,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }
    virtual void rvListCloudAnchors(
        int limit, int offset,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }
    virtual void rvUpdateCloudAnchor(
        const std::string& anchorId,
        const std::string& name,
        const std::string& description,
        bool isPublic,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }
    virtual void rvDeleteCloudAnchor(
        const std::string& anchorId,
        std::function<void(bool success, std::string error)> callback) {
        if (callback) callback(false, "Not supported");
    }
    virtual void rvFindNearbyCloudAnchors(
        double lat, double lng, double radius, int limit,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }
    virtual void rvAttachAssetToCloudAnchor(
        const std::string& anchorId,
        const std::string& fileUrl,
        int64_t fileSize,
        const std::string& name,
        const std::string& assetType,
        const std::string& externalUserId,
        std::function<void(bool success, std::string error)> callback) {
        if (callback) callback(false, "Not supported");
    }
    virtual void rvRemoveAssetFromCloudAnchor(
        const std::string& anchorId,
        const std::string& assetId,
        std::function<void(bool success, std::string error)> callback) {
        if (callback) callback(false, "Not supported");
    }
    virtual void rvTrackCloudAnchorResolution(
        const std::string& anchorId,
        bool success, double confidence,
        int matchCount, int inlierCount, int processingTimeMs,
        const std::string& platform, const std::string& externalUserId,
        std::function<void(bool success, std::string error)> callback) {
        if (callback) callback(false, "Not supported");
    }
    virtual void rvGetScene(
        const std::string& sceneId,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }
    virtual void rvGetSceneAssets(
        const std::string& sceneId,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }
    virtual void rvGetProject(
        const std::string& projectId,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }

    // WS-A: room/building-scale scan API — defines its own location frame
    // instead of requiring a hand-placed anchor. rvFinishScan() is the
    // scan-based counterpart to hostCloudAnchor(); see
    // RVCCACloudAnchorProvider::startScan()/finishScan().
    virtual void rvStartScan() {
        // Default implementation does nothing
    }

    /**
     * Cancel the ReactVision provider's pending hosts and resolves, and close an open scan
     * window without hosting it. Each pending operation reports `ErrorCancelled` once; work
     * already running stops at its next checkpoint. An upload already in flight can still
     * leave an anchor behind, which expires with its TTL.
     */
    virtual void rvCancelOperations() {
        // Default implementation does nothing
    }

    /**
     * How the scan in progress is doing, as JSON.
     *
     * JSON rather than a struct because this crosses to Java and Objective-C and on to
     * JavaScript, and every layer in between would otherwise need the same shape written out
     * again. The keys are: scanning, keyframes, viewpointPairs, cameraSpreadMeters,
     * minKeyframes, minViewpointPairs, minSpreadMeters, meetsKeyframes, meetsViewpointPairs,
     * meetsSpread, triangulatedPoints, minTriangulatedPoints (the hosting floor, 300) — plus
     * `available`, false when no provider is configured.
     *
     * Cheap enough to poll: it reads the keyframe buffer's poses, and never triangulates on the
     * calling thread. triangulatedPoints is the last background count, so it trails the scan
     * and is 0 until the first count finishes; compare it to minTriangulatedPoints.
     */
    virtual std::string rvGetScanStatusJson() {
        return "{\"available\":false}";
    }

    /**
     * The numbers behind the last host, scan-based or anchor-placed, as JSON.
     *
     * Keys: valid, keyframes, triangulatedPoints, viewpointPairs, spreadMeters, minPoints,
     * minViewpointPairs, minSpreadMeters, storedFeatures, minStoredFeatures,
     * recommendedStoredFeatures. `valid` is false until a host has finished or failed;
     * storedFeatures is 0 when a gate refused the host before extraction.
     */
    virtual std::string rvGetScanDiagnosticsJson() {
        return "{\"valid\":false}";
    }
    // WS-C: locationTransform is the 16 values of the VROMatrix4f used to host
    // this scan, comma-separated, column-major (VROMatrix4f::getArray() order).
    // Pass it straight through to rvSnapshotWorldMeshToFile() if attaching a
    // mesh — finishScan() has no placed anchor to read a transform from.
    virtual void rvFinishScan(
        int ttlDays,
        std::function<void(bool success, std::string cloudAnchorId,
                            std::string locationTransformCsv, std::string error)> callback) {
        if (callback) callback(false, "", "", "Not supported");
    }

    // ------------------------------------------------------------------
    // Continuous VPS map localisation against a downloaded .rvmap
    // (RVCCACloudAnchorProvider::loadVPSMap()/updateVPSMapFrame()). Separate
    // from the cloud-anchor host/resolve API above: this matches the live
    // camera against a whole map repeatedly, for as long as a map stays
    // loaded, instead of resolving one anchor once.
    // ------------------------------------------------------------------

    /*
     Parse rvmapBytes (a downloaded .rvmap's raw bytes) and load it for
     matching. Returns false if the bytes don't parse as a supported map —
     truncated, empty, or an unsupported format/version.
     */
    virtual bool rvLoadVPSMap(const std::string& rvmapBytes) {
        return false;
    }

    /* Drop whatever rvLoadVPSMap() loaded; per-frame matching becomes a no-op. */
    virtual void rvUnloadVPSMap() {
        // Default implementation does nothing
    }

    virtual bool rvIsVPSMapLoaded() {
        return false;
    }

    /**
     * The latest continuous-localisation result, as JSON — a pollable
     * stand-in for an event callback, same reasoning as rvGetScanStatusJson().
     *
     * Keys: available (false when no ReactVision provider is configured),
     * loaded (a map is currently loaded), converged (the smoothed estimate
     * has accepted at least one pair of agreeing hits — see
     * VROVPSLocalizer::isConverged()), renderPose (16 comma-separated
     * floats, column-major VROMatrix4f::getArray() order — the smoothed
     * T_map_world applied to the session's own current camera pose; only
     * present once converged is true), worldFromMap (same encoding: the
     * inverse of the smoothed T_map_world, as rvGetVPSWorldFromMap() gives
     * it; present once converged is true). worldFromMap is the location's
     * frame in this session's world, which co-location uses as the shared
     * frame when devices of different families meet in a VPS location.
     */
    virtual std::string rvGetVPSLocalizationJson() {
        return "{\"available\":false}";
    }

    /*
     The map-to-world transform the VPS fuser has converged on (the inverse of
     its smoothed T_map_world), for placing things authored in the map's frame,
     such as the location's mesh (VROARScene::setVPSMapMesh()). False until it
     has converged, or without a loaded map. Render thread.
     */
    virtual bool rvGetVPSWorldFromMap(VROMatrix4f &T_world_map) const {
        return false;
    }

    /*
     VPS server mode: the backend localises frames the device sends
     (POST /vps/locations/{id}/localise) instead of the device matching a
     downloaded map. The fuser then runs without a map, fed only by
     rvReportVPSServerFix(), and everything that reads it (anchors, the map
     mesh, rvGetVPSLocalizationJson()'s renderPose) works as with a map.
     Starting unloads any map and resets the fuser; rvGetVPSLocalizationJson()
     reports loaded true and mode "server" until rvStopVPSServerSession() or
     rvLoadVPSMap().
     */
    virtual bool rvStartVPSServerSession() {
        return false;
    }
    virtual void rvStopVPSServerSession() {
        // Default implementation does nothing
    }

    /*
     One fix from the backend: T_map_cam, the camera in the map (OpenCV camera
     axes), solved from a frame captured with sensor pose T_world_cam
     (VROARScene::VPSQueryFrameCallback's). Reported to the fuser as
     vpsServerFixToWorldMap(). False when server mode is off.
     */
    virtual bool rvReportVPSServerFix(const VROMatrix4f &T_world_cam, const VROMatrix4f &T_map_cam,
                                      int inliers) {
        return false;
    }

    /*
     The fuser's input for a server fix: the map-to-world transform, composed
     the way IFeatureMatcher::localize() composes its own hits
     (cam2world · diag(1,-1,-1,1) · T_cam_map): the flip takes OpenCV camera
     axes (y down, z forward) to GL's (y up, z back).
     */
    static VROMatrix4f vpsServerFixToWorldMap(const VROMatrix4f &T_world_cam, const VROMatrix4f &T_map_cam) {
        VROMatrix4f flip;
        flip[5] = -1;
        flip[10] = -1;
        return T_world_cam.multiply(flip).multiply(T_map_cam.invert());
    }

    // ========================================================================
    // Shared coordinate frame — platform-native co-location (CL-H / CL-I)
    //
    // Distinct from cloud anchors on purpose. A cloud anchor is relocalised from
    // camera imagery; these frames come from the platform's own co-location
    // primitive (Meta shared spatial anchors, ARKit shared coordinate spaces),
    // which is what makes them viable on headsets that give no camera access.
    //
    // Both take an app-chosen group id, which is also the room key for the
    // co-location channel: same group, same room, same frame.
    //
    // The callback's transform is 16 comma-separated floats, column-major
    // (VROMatrix4f::getArray() order) — the same encoding resolveCloudAnchor()
    // hands back, so consumers treat the two identically.

    /* True when this session can establish a platform-native shared frame. */
    virtual bool rvSupportsSharedFrame() { return false; }

    /* Establish a frame and publish it to `groupId` for others to join. */
    virtual void rvCreateSharedFrame(
        std::string groupId,
        std::function<void(bool success, std::string frameId,
                            std::string transformCsv, std::string error)> callback) {
        if (callback) callback(false, "", "", "Not supported");
    }

    /* Recover a frame previously published to `groupId` by another device. */
    virtual void rvJoinSharedFrame(
        std::string groupId,
        std::function<void(bool success, std::string frameId,
                            std::string transformCsv, std::string error)> callback) {
        if (callback) callback(false, "", "", "Not supported");
    }

    // ========================================================================
    // ReactVision Geospatial CRUD API
    // These methods route directly to the ReactVision backend and are only
    // meaningful when geospatialAnchorProvider == ReactVision.
    // ========================================================================

    /*
     Retrieve a geospatial anchor record by ID (with linked scene asset / scene data).
     Callback receives (success, jsonData, error).
     */
    virtual void rvGetGeospatialAnchor(
        const std::string& anchorId,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }

    /*
     Find geospatial anchors within radius metres of the given GPS coordinate.
     Callback receives (success, jsonArrayData, error).
     */
    virtual void rvFindNearbyGeospatialAnchors(
        double lat, double lng, double radius, int limit,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }

    /*
     Update an existing geospatial anchor (link scene asset, scene, user asset, or rename).
     Pass empty strings to leave a field unchanged.
     Callback receives (success, jsonData, error).
     */
    virtual void rvUpdateGeospatialAnchor(
        const std::string& anchorId,
        const std::string& sceneAssetId,
        const std::string& sceneId,
        const std::string& name,
        const std::string& userAssetId,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }

    /*
     Upload a file to ReactVision storage and return a user_asset_id.
     filePath must be a local file path readable by the native layer.
     assetType: "3d-model" | "image" | "video" | "audio"
     Callback receives (success, userAssetId, fileUrl, error).
     */
    virtual void rvUploadAsset(
        const std::string& filePath,
        const std::string& assetType,
        const std::string& fileName,
        const std::string& appUserId,
        std::function<void(bool success, std::string userAssetId, std::string fileUrl, std::string error)> callback) {
        if (callback) callback(false, "", "", "Not supported");
    }

    /*
     Permanently delete a geospatial anchor from the ReactVision backend.
     Callback receives (success, error).
     */
    virtual void rvDeleteGeospatialAnchor(
        const std::string& anchorId,
        std::function<void(bool success, std::string error)> callback) {
        if (callback) callback(false, "Not supported");
    }

    /*
     List geospatial anchors for the current project (paginated).
     Callback receives (success, jsonArrayData, error).
     */
    virtual void rvListGeospatialAnchors(
        int limit, int offset,
        std::function<void(bool success, std::string jsonData, std::string error)> callback) {
        if (callback) callback(false, "", "Not supported");
    }

    // ========================================================================
    // Scene Semantics API
    // ========================================================================

    /*
     * Set the delegate to receive semantic updates each frame.
     */
    virtual void setSemanticsDelegate(std::shared_ptr<VROSemanticsDelegate> delegate) {
        _semanticsDelegate = delegate;
    }

    std::shared_ptr<VROSemanticsDelegate> getSemanticsDelegate() {
        return _semanticsDelegate.lock();
    }

    /*
     * Returns true if semantic mode is supported on this device.
     * Scene semantics requires ARCore 1.40+ and specific device capabilities.
     */
    virtual bool isSemanticModeSupported() const {
        return false;
    }

    /*
     * Enable or disable semantic mode. When enabled, the session will
     * provide semantic segmentation data for each frame.
     *
     * Note: Scene semantics is designed for outdoor scenes only and
     * works best in portrait orientation.
     */
    virtual void setSemanticModeEnabled(bool enabled) {
        _semanticModeEnabled = enabled;
    }

    /*
     * Get whether semantic mode is currently enabled.
     */
    virtual bool isSemanticModeEnabled() const {
        return _semanticModeEnabled;
    }

    // ========================================================================
    // AR Session Recording API
    // Records the session to local storage for later offline analysis/replay
    // (see ViroWorkspace/plans/viro-ar-recording-playback-plan.md). This is a
    // capture-only surface — there is no in-app playback; nothing here re-feeds
    // a live session. Default implementation is unsupported; iOS and Android
    // override to actually record.
    // ========================================================================

    /*
     How much the camera image and the scene over it are enlarged around the
     center of the screen, from 1 (not at all) to maxCameraZoom(). The image is
     cropped, not taken with another lens, so tracking, the camera image handed to
     the app and the scene's sizes do not change. Hit tests, occlusion and
     projections follow it. Render thread.
     */
    static float maxCameraZoom() { return 10; }
    void setCameraZoom(float zoom) {
        _cameraZoom = std::isfinite(zoom) ? std::max(1.f, std::min(maxCameraZoom(), zoom)) : 1.f;
    }
    float getCameraZoom() const { return _cameraZoom; }

    /*
     Whether the session's frames follow setCameraZoom().
     */
    virtual bool supportsCameraZoom() const { return false; }

    /*
     Turns the camera's torch on or off. It stays as set through pauses and
     reconfigurations of the session, and a recording that asked for the torch
     (VROARRecordingConfig::torch) leaves it as set here when it stops. Returns
     false, with the reason in outError, where it cannot be done. Render thread on
     Android, any thread on iOS.
     */
    virtual bool setTorchEnabled(bool enabled, std::string *outError) {
        if (outError) {
            *outError = "This AR session cannot use the torch";
        }
        return false;
    }

    /*
     Returns true if this session can record (device + platform support).
     */
    virtual bool isRecordingSupported() const {
        return false;
    }

    /*
     Returns true if this session can also record depth (see
     VROARRecordingConfig::depth): LiDAR on iOS, the Depth API on ARCore.
     */
    virtual bool isRecordingDepthSupported() const {
        return false;
    }

    /*
     Start recording video + IMU + ground-truth pose/anchors to config.outputDir.
     onSuccess is invoked once recording has actually started (files created,
     writers running); onFailure with a message otherwise — including
     immediately, synchronously, if isRecordingSupported() is false.
     */
    virtual void startRecording(const VROARRecordingConfig &config,
                                 std::function<void()> onSuccess,
                                 std::function<void(std::string error)> onFailure) {
        if (onFailure) {
            onFailure("Recording not supported");
        }
    }

    /*
     Stop recording and finalize video.mp4 + session.jsonl. onStopped is invoked
     once the files are complete, with success false (error "Not recording")
     if no recording was running. May block the calling thread while the
     writers finish.
     */
    virtual void stopRecording(std::function<void(const VROARRecordingResult &result)> onStopped) {
        if (onStopped) {
            VROARRecordingResult result;
            result.error = "Recording not supported";
            onStopped(result);
        }
    }

    void stopRecording() {
        stopRecording(nullptr);
    }

    /*
     The current recording state. See VROARRecordingStatus.
     */
    /*
     The camera's conditions for a scan at the last frame: exposure, light,
     tracking, turning speed and the motion blur it gives. Updated every frame,
     recording or not. See VROARCaptureConditions.
     */
    virtual VROARCaptureConditions getCaptureConditions() const {
        return VROARCaptureConditions();
    }

    virtual VROARRecordingStatus getRecordingStatus() const {
        return VROARRecordingStatus::Unsupported;
    }

protected:

    VROTrackingType _trackingType;
    bool _semanticModeEnabled = false;

private:

    VROWorldAlignment _worldAlignment;
    VROImageTrackingImpl _imageTrackingImpl;
    VROOcclusionMode _occlusionMode = VROOcclusionMode::Disabled;
    bool _depthCaptureEnabled = false;
    VROGeospatialAnchorProvider _geospatialAnchorProvider = VROGeospatialAnchorProvider::None;
    std::shared_ptr<VROScene> _scene;

    /*
     See setCameraZoom().
     */
    float _cameraZoom = 1;
    std::weak_ptr<VROARSessionDelegate> _delegate;
    std::weak_ptr<VROGeospatialDelegate> _geospatialDelegate;
    std::weak_ptr<VROSemanticsDelegate> _semanticsDelegate;

};

class VROARSessionDelegate {
public:
    
    /*
     Invoked whenever an anchor is detected by the AR session, or when an 
     anchor is manually added to the session via addAnchor(). The application
     can choose to add a VROARNode to associate virtual content with this
     anchor by setting a VROARNode on the anchor.
     */
    virtual void anchorWasDetected(std::shared_ptr<VROARAnchor> anchor) = 0;
    
    /*
     Invoked just before and after the anchor's node's properties are updated
     to match the current state of the anchor.
     */
    virtual void anchorWillUpdate(std::shared_ptr<VROARAnchor> anchor) = 0;
    virtual void anchorDidUpdate(std::shared_ptr<VROARAnchor> anchor) = 0;
    
    /*
     Invoked when an anchor is removed from the AR session, along with its
     corresponding node (now detached from the scene).
     */
    virtual void anchorWasRemoved(std::shared_ptr<VROARAnchor> anchor) = 0;

};

#endif /* VROARSession_h */
