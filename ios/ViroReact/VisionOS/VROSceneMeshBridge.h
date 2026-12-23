//
//  VROSceneMeshBridge.h
//  ViroReact
//
//  Copyright © 2026 ReactVision. All rights reserved.
//
//  Meeting point between the Swift scene-reconstruction reader (ViroSceneMesh,
//  owned by the ViroReactUI pod) and the React Native module that drives it
//  from JS (VRTVisionOSModule, in this pod). Same shape, and same reason, as
//  VROSharedSpaceBridge: ViroReact cannot see into the pure-Swift pod, so Swift
//  pushes its state and handlers down here.
//
//  What it carries is the room as ARKit has reconstructed it, which a Vision
//  Pro sends to the VPS server to join a location by geometry: visionOS gives
//  apps no camera image to localise with.
//
//  Must stay pure Objective-C, for the reason VROSharedSpaceBridge.h gives.
//

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface VROSceneMeshBridge : NSObject

@property (class, nonatomic, readonly) VROSceneMeshBridge *shared;

/// False until an ImmersiveSpace is open on a device that reconstructs scenes.
@property (nonatomic, assign) BOOL supported;

/// True once scene reconstruction is running.
@property (nonatomic, assign) BOOL running;

/// Mesh anchors held, and their triangles: how much of the room there is so far.
@property (nonatomic, assign) NSInteger anchorCount;
@property (nonatomic, assign) NSInteger triangleCount;

/// Set by Swift. Starts scene reconstruction on the renderer's ARKit session;
/// calls back with nil on success or the reason it could not start.
@property (nonatomic, copy, nullable) void (^startHandler)(void (^done)(NSString * _Nullable error));

/// Set by Swift. The room so far as RVWM v1 bytes, in this session's world
/// (metres, Y up); nil when there is no mesh yet.
@property (nonatomic, copy, nullable) NSData * _Nullable (^snapshotHandler)(void);

/// Cleared when the ImmersiveSpace closes so a stale reader is not addressed.
- (void)reset;

@end

NS_ASSUME_NONNULL_END
