//
//  VRTARSceneNavigator.h
//  ViroReact
//
//  Created by Andy Chu on 6/12/17.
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
//

#import <Foundation/Foundation.h>
#import <React/RCTBridge.h>
#import <React/RCTInvalidating.h>
#import "VRTNode.h"

@class VRTScene;

@interface VRTARSceneNavigator : VRTView<VRORenderDelegate, RCTInvalidating>

@property (nonatomic, assign) NSInteger currentSceneIndex;
@property (nonatomic, readwrite, strong) NSMutableArray<VRTScene *> *currentViews;
@property (readwrite, nonatomic) VRTScene *currentScene;
@property (nonatomic, copy) NSString *worldAlignment;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onExitViro;
@property (nonatomic, assign) BOOL autofocus;
@property (nonatomic, copy) NSString *videoQuality;
@property (nonatomic, assign) NSInteger numberOfTrackedImages;
@property (nonatomic, readwrite) BOOL hdrEnabled;
@property (nonatomic, readwrite) BOOL pbrEnabled;
@property (nonatomic, readwrite) BOOL bloomEnabled;
@property (nonatomic, readwrite) BOOL shadowsEnabled;
@property (nonatomic, readwrite) BOOL multisamplingEnabled;
@property (nonatomic, copy) NSString *occlusionMode;
@property (nonatomic, assign) BOOL depthEnabled;
@property (nonatomic, assign) BOOL depthCaptureEnabled;
@property (nonatomic, assign) BOOL depthDebugEnabled;
@property (nonatomic, assign) BOOL semanticDebugEnabled;
@property (nonatomic, assign) float monocularDepthScale;
@property (nonatomic, assign) int monocularDepthTargetFPS;
@property (nonatomic, assign) BOOL frontCameraEnabled;
@property (nonatomic, assign) BOOL bodyTrackingEnabled;
// { supported, bodies }, while bodyTrackingEnabled is on.
@property (nonatomic, copy, nullable) RCTDirectEventBlock onBodyTracking;
// 0 for the system's choice.
@property (nonatomic, assign) NSInteger maxFrameRate;
@property (nonatomic, assign) float semanticConfidenceThreshold;
@property (nonatomic, copy) NSString *cloudAnchorProvider;
@property (nonatomic, copy) NSString *geospatialAnchorProvider;

// World mesh properties
@property (nonatomic, assign) BOOL worldMeshEnabled;
@property (nonatomic, copy, nullable) NSDictionary *worldMeshConfig;
@property (nonatomic, copy, nullable) RCTDirectEventBlock onWorldMeshUpdated;
// The AR session could not start: { error, message }, with the error names Android uses.
@property (nonatomic, copy, nullable) RCTDirectEventBlock onARSessionError;

- (instancetype)initWithBridge:(RCTBridge *)bridge;
- (void)insertReactSubview:(UIView *)subview atIndex:(NSInteger)atIndex;
- (void)removeReactSubview:(UIView *)subview;
- (NSArray *)reactSubviews;
- (UIView *)reactSuperview;
- (UIView *)rootVROView;
- (void)invalidate;
- (void)cleanupViroResources;
- (VROVector3f)unprojectPoint:(VROVector3f)point;
- (VROVector3f)projectPoint:(VROVector3f)point;

- (void)startVideoRecording:(NSString *)fileName
           saveToCameraRoll:(BOOL)saveToCameraRoll
                    onError:(RCTResponseSenderBlock)onError;

- (void)stopVideoRecordingWithHandler:(VROViewWriteMediaFinishBlock)completionHandler;

- (void)takeScreenshot:(NSString *)fileName
      saveToCameraRoll:(BOOL)saveToCameraRoll
     completionHandler:(VROViewWriteMediaFinishBlock)completionHandler;

#pragma mark - Cloud Anchor Methods

// Cloud Anchor completion handler types
typedef void (^CloudAnchorHostCompletionHandler)(BOOL success,
                                                  NSString * _Nullable cloudAnchorId,
                                                  NSString * _Nullable error,
                                                  NSString * _Nonnull state);

typedef void (^CloudAnchorResolveCompletionHandler)(BOOL success,
                                                     NSDictionary * _Nullable anchorData,
                                                     NSString * _Nullable error,
                                                     NSString * _Nonnull state);

- (void)hostCloudAnchor:(NSString *)anchorId
                ttlDays:(NSInteger)ttlDays
      completionHandler:(CloudAnchorHostCompletionHandler)completionHandler;

- (void)resolveCloudAnchor:(NSString *)cloudAnchorId
         completionHandler:(CloudAnchorResolveCompletionHandler)completionHandler;

// Progress of a resolve in flight, or nil when none is. Polled rather than
// pushed: resolve localisation runs per AR frame with no event channel to JS.
- (NSDictionary *)cloudAnchorStatus;

- (void)cancelCloudAnchorOperations;

#pragma mark - AR Session Recording Methods

// Records the AR session (video + IMU + tracked pose) to local storage — see
// ViroWorkspace/plans/viro-ar-recording-playback-plan.md. Not to be confused
// with startVideoRecording/stopVideoRecording, which capture the rendered
// screen only.
typedef void (^RecordingStartCompletionHandler)(BOOL success,
                                                 NSString * _Nullable error);

// options (ViroRecordingOptions): depth also records the device's depth (only when
// depthCaptureEnabled was on before the recording started); maxExposure (seconds),
// torch, codec ("h264" or "hevc"), bitrate (bits per second) and stills.
- (void)startRecording:(NSString *)outputDir
               options:(NSDictionary * _Nullable)options
      completionHandler:(RecordingStartCompletionHandler)completionHandler;

// The camera's conditions for a scan at the last frame (ViroCaptureConditions):
// valid, exposureSec, iso, lightIntensity, lightUnit, trackingNormal,
// angularSpeedDegPerSec, predictedBlurPx and dark; unknown values are left out.
- (NSDictionary * _Nonnull)captureConditions;

// Called once video.mp4, session.jsonl and any depth files are complete, with
// success, error, durationSec, frames, depthFrames, gpsFixes and bytes (left
// out when unknown). Called on a background queue.
typedef void (^RecordingStopCompletionHandler)(NSDictionary * _Nonnull result);

- (void)stopRecording:(RecordingStopCompletionHandler)completionHandler;

// The recording started last, by navigator tag, so a stop that arrives after the
// navigator's screen has closed can still finish and report it.
- (void)rememberRecordingForTag:(NSNumber *)reactTag;
+ (void)forgetRecordingForTag:(NSNumber * _Nullable)reactTag;
// NO, without calling the handler, when no recording was remembered for this tag.
+ (BOOL)stopRecordingForTag:(NSNumber *)reactTag
          completionHandler:(RecordingStopCompletionHandler)completionHandler;

// depth also asks whether the device can record depth (LiDAR).
- (BOOL)isRecordingSupported:(BOOL)depth;

// One of "None", "Recording", "IOError", "Unsupported" — mirrors
// VROARRecordingStatus (VROARSession.h).
- (NSString *)getRecordingStatus;

#pragma mark - Geospatial API Methods

// Geospatial completion handler types
typedef void (^GeospatialPoseCompletionHandler)(BOOL success,
                                                  NSDictionary * _Nullable poseData,
                                                  NSString * _Nullable error);

typedef void (^VPSAvailabilityCompletionHandler)(NSString * _Nonnull availability);

typedef void (^GeospatialAnchorCompletionHandler)(BOOL success,
                                                    NSDictionary * _Nullable anchorData,
                                                    NSString * _Nullable error);

// Geospatial mode
- (BOOL)isGeospatialModeSupported;
- (BOOL)isLocationAccuracyReduced;
- (void)setGeospatialModeEnabled:(BOOL)enabled;

// Earth tracking state
- (NSString *)getEarthTrackingState;

// Camera geospatial pose
- (void)getCameraGeospatialPose:(GeospatialPoseCompletionHandler)completionHandler;

// VPS availability
- (void)checkVPSAvailability:(double)latitude
                   longitude:(double)longitude
           completionHandler:(VPSAvailabilityCompletionHandler)completionHandler;

// Geospatial anchors
// Note: quaternion accepts both array [x, y, z, w] and dictionary {x, y, z, w}
- (void)createGeospatialAnchor:(double)latitude
                     longitude:(double)longitude
                      altitude:(double)altitude
                    quaternion:(id)quaternion
             completionHandler:(GeospatialAnchorCompletionHandler)completionHandler;

- (void)createTerrainAnchor:(double)latitude
                  longitude:(double)longitude
        altitudeAboveTerrain:(double)altitudeAboveTerrain
                  quaternion:(id)quaternion
           completionHandler:(GeospatialAnchorCompletionHandler)completionHandler;

- (void)createRooftopAnchor:(double)latitude
                  longitude:(double)longitude
       altitudeAboveRooftop:(double)altitudeAboveRooftop
                  quaternion:(id)quaternion
           completionHandler:(GeospatialAnchorCompletionHandler)completionHandler;

- (void)removeGeospatialAnchor:(NSString *)anchorId;

// ReactVision-specific: save GPS anchor to backend (returns platform UUID), no local AR anchor
- (void)hostGeospatialAnchor:(double)latitude
                   longitude:(double)longitude
                    altitude:(double)altitude
               altitudeMode:(NSString *)altitudeMode
           completionHandler:(void (^)(BOOL success, NSString * _Nullable platformUuid, NSString * _Nullable error))completionHandler;

// ReactVision-specific: fetch GPS coords from backend by UUID + create local AR anchor
- (void)resolveGeospatialAnchor:(NSString *)platformUuid
                      quaternion:(id)quaternion
              completionHandler:(GeospatialAnchorCompletionHandler)completionHandler;

// ReactVision Geospatial CRUD
- (void)rvGetGeospatialAnchor:(NSString *)anchorId
            completionHandler:(void (^)(BOOL success, NSDictionary *anchorData, NSString *error))completionHandler;
- (void)rvFindNearbyGeospatialAnchors:(double)latitude
                            longitude:(double)longitude
                               radius:(double)radius
                                limit:(int)limit
                    completionHandler:(void (^)(BOOL success, NSArray *anchors, NSString *error))completionHandler;
- (void)rvUpdateGeospatialAnchor:(NSString *)anchorId
                    sceneAssetId:(NSString *)sceneAssetId
                         sceneId:(NSString *)sceneId
                            name:(NSString *)name
                     userAssetId:(NSString *)userAssetId
               completionHandler:(void (^)(BOOL success, NSDictionary *anchorData, NSString *error))completionHandler;
- (void)rvUploadAsset:(NSString *)filePath
            assetType:(NSString *)assetType
             fileName:(NSString *)fileName
           appUserId:(NSString *)appUserId
    completionHandler:(void (^)(BOOL success, NSString *userAssetId, NSString *fileUrl, NSString *error))completionHandler;
// WS-C: serialize the current world mesh to a temp file — pass the path
// straight into rvUploadAsset(). locationTransformCsv is the value
// finishScan()'s success callback returned (16 comma-separated floats);
// there is no placed anchor for a finishScan()-hosted mesh to read a
// transform from otherwise. The work happens on a background queue, and
// completion is called once, on any thread, with the path or with nil and
// which precondition failed.
- (void)rvSnapshotWorldMeshToFile:(NSString *)locationTransformCsv
                       completion:(void (^)(NSString *filePath, NSString *error))completion;
// WS-C: load a mesh snapshot (downloaded to filePath by the app from the
// resolved anchor's asset fileUrl) and attach it for both physics collision
// and visual occlusion. resolvedTransformCsv is the resolved anchor's
// transform (16 comma-separated floats). Requires worldMeshEnabled to be
// true. Returns NO if there is no AR scene, no world mesh, or the file is
// malformed.
- (BOOL)rvLoadWorldMeshFromFile:(NSString *)filePath
              resolvedTransform:(NSString *)resolvedTransformCsv;
- (void)rvDeleteGeospatialAnchor:(NSString *)anchorId
               completionHandler:(void (^)(BOOL success, NSString *error))completionHandler;
- (void)rvListGeospatialAnchors:(int)limit
                         offset:(int)offset
              completionHandler:(void (^)(BOOL success, NSArray *anchors, NSString *error))completionHandler;

// Cloud anchor management
- (void)rvStartScan;
/** Scan status as the renderer's JSON; `{"available":false}` when there is no session. */
// Whether a world mesh exists and how big it is. Polled, because the `onWorldMeshUpdated`
// event prop never fires: VROARScene calls its delegate, but neither VROARSceneDelegateiOS nor
// VRTARScene forwards that call, so the chain to JS was never finished.
- (NSDictionary *)rvGetWorldMeshStats;

/* Clears the fused world mesh, so the next scan starts from an empty room. */
- (void)rvResetWorldMesh;

- (NSString *)rvGetScanStatusJson;
/** Last scan-based host's measurements as the renderer's JSON. */
- (NSString *)rvGetScanDiagnosticsJson;

- (void)rvFinishScan:(NSInteger)ttlDays
   completionHandler:(void (^)(BOOL success, NSString *cloudAnchorId,
                               NSString *locationTransformCsv, NSString *error))completionHandler;

// Continuous VPS map localisation against a downloaded .rvmap
/** Parses rvmapData and loads it for matching. Returns NO if it doesn't parse as a supported map. */
- (BOOL)rvLoadVPSMap:(NSData *)rvmapData;
/** Drops whatever rvLoadVPSMap: loaded; per-frame matching becomes a no-op. */
- (void)rvUnloadVPSMap;
/**
 The VPS location's mesh (an RVWM snapshot in the map's frame), for occlusion
 and physics. Hidden until VPS localisation converges, then follows the map.
 NO for bytes that are not RVWM, or without a mounted AR scene.
 */
- (BOOL)rvLoadVPSMapMesh:(NSData *)rvwmData occlusion:(BOOL)occlusion physics:(BOOL)physics;
/** Removes the mesh rvLoadVPSMapMesh: set. */
- (void)rvUnloadVPSMapMesh;
/**
 One camera image for a VPS visual query: the latest AR frame's luma plane,
 sensor-native orientation, longest side at most maxSide, as base64 JPEG with
 intrinsics to match. The completion runs on a background queue with
 { success, image, width, height, fx, fy, cx, cy } or { success: NO, error }.
 */
- (void)rvCaptureVPSQueryFrame:(int)maxSide completion:(void (^)(NSDictionary *result))completion;
/**
 The camera image's focal length and principal point in pixels, with its size. The completion runs on
 a background queue with { success, fx, fy, cx, cy, width, height } or { success: NO, error }.
 */
// The AR camera's image with its intrinsics, pose and time. options: maxSide, quality (0 to 1),
// format ("jpeg" or "rgba"), output ("file" or "base64") and fileName.
- (void)captureCameraFrame:(NSDictionary *)options completion:(void (^)(NSDictionary *result))completion;
// Enlarges the camera image and the scene, 1 to 10: {success, zoom} or {success, error}.
- (NSDictionary *)setCameraZoom:(float)zoom;
// Turns the camera's torch on or off: {success} or {success, error}.
- (NSDictionary *)setTorchEnabled:(BOOL)enabled;
- (void)getCameraIntrinsics:(void (^)(NSDictionary *result))completion;
/** Latest continuous-localisation result as the renderer's JSON; `{"available":false}` with no session. */
- (NSString *)rvGetVPSLocalizationJson;
/** VPS server mode: the fuser runs without a map, fed by rvReportVPSServerFix:. Unloads any map. */
- (BOOL)rvStartVPSServerSession;
/**
 One backend fix. worldFromCamera: the capture's 16 numbers as rvCaptureVPSQueryFrame handed them out
 (column-major). mapFromCamera: the backend's T_map_cam, 16 numbers row-major, OpenCV camera axes.
 NO outside server mode or for malformed input.
 */
- (BOOL)rvReportVPSServerFix:(NSArray<NSNumber *> *)worldFromCamera
               mapFromCamera:(NSArray<NSNumber *> *)mapFromCamera
                     inliers:(int)inliers;
- (void)rvGetCloudAnchor:(NSString *)anchorId
       completionHandler:(void (^)(BOOL success, NSDictionary *anchorData, NSString *error))completionHandler;
- (void)rvListCloudAnchors:(int)limit
                    offset:(int)offset
         completionHandler:(void (^)(BOOL success, NSArray *anchors, NSString *error))completionHandler;
- (void)rvUpdateCloudAnchor:(NSString *)anchorId
                       name:(NSString *)name
                description:(NSString *)description
                   isPublic:(BOOL)isPublic
          completionHandler:(void (^)(BOOL success, NSDictionary *anchorData, NSString *error))completionHandler;
- (void)rvDeleteCloudAnchor:(NSString *)anchorId
          completionHandler:(void (^)(BOOL success, NSString *error))completionHandler;
- (void)rvFindNearbyCloudAnchors:(double)latitude
                       longitude:(double)longitude
                          radius:(double)radius
                           limit:(int)limit
               completionHandler:(void (^)(BOOL success, NSArray *anchors, NSString *error))completionHandler;
- (void)rvGetProject:(void (^)(BOOL success, NSString *data, NSString *error))completionHandler;
- (void)rvGetScene:(NSString *)sceneId
 completionHandler:(void (^)(BOOL success, NSString *data, NSString *error))completionHandler;
- (void)rvGetSceneAssets:(NSString *)sceneId
      completionHandler:(void (^)(BOOL success, NSArray *assets, NSString *error))completionHandler;
- (void)rvAttachAssetToCloudAnchor:(NSString *)anchorId
                           fileUrl:(NSString *)fileUrl
                          fileSize:(int64_t)fileSize
                              name:(NSString *)name
                         assetType:(NSString *)assetType
                    externalUserId:(NSString *)externalUserId
                 completionHandler:(void (^)(BOOL success, NSString *error))completionHandler;
- (void)rvRemoveAssetFromCloudAnchor:(NSString *)anchorId
                             assetId:(NSString *)assetId
                   completionHandler:(void (^)(BOOL success, NSString *error))completionHandler;
- (void)rvTrackCloudAnchorResolution:(NSString *)anchorId
                             success:(BOOL)success
                          confidence:(double)confidence
                          matchCount:(int)matchCount
                         inlierCount:(int)inlierCount
                    processingTimeMs:(int)processingTimeMs
                            platform:(NSString *)platform
                      externalUserId:(NSString *)externalUserId
                   completionHandler:(void (^)(BOOL success, NSString *error))completionHandler;

#pragma mark - Scene Semantics API Methods

// Check if Scene Semantics mode is supported on this device
- (BOOL)isSemanticModeSupported;

// Enable or disable Scene Semantics mode
- (void)setSemanticModeEnabled:(BOOL)enabled;

// Get the fraction of pixels for each semantic label
// Returns a dictionary with label names (sky, building, etc.) as keys
- (NSDictionary *)getSemanticLabelFractions;
- (NSDictionary *)getDepthMap;

// Get the fraction of pixels for a specific semantic label
// @param label The semantic label name (e.g., "sky", "building", "road")
// @return The fraction of pixels (0.0-1.0)
- (float)getSemanticLabelFraction:(NSString *)label;

#pragma mark - Monocular Depth Estimation API Methods

// When enabled, monocular depth will be used even on devices with LiDAR
// This allows consistency across device types, testing, or depth beyond LiDAR's ~5m range
- (void)setPreferMonocularDepth:(BOOL)prefer;

// Check if monocular depth is preferred over LiDAR
- (BOOL)isPreferMonocularDepth;

@end
