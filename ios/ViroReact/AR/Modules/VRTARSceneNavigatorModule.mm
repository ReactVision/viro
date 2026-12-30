//
//  VRTARSceneNavigatorModule.m
//  ViroReact
//
//  Created by Andy Chu on 7/25/17.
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

#import <React/RCTUIManager.h>
#import "VRTARSceneNavigatorModule.h"
#import "VRTARSceneNavigator.h"
#import <React/RCTUIManagerUtils.h>
#import <React/RCTLog.h>
#import <React/RCTUtils.h>
#import "VRTUtils.h"
#import "VRTVPSUploadSession.h"
#import <CoreLocation/CoreLocation.h>
#import <zlib.h>
#include <stdio.h>
#include <map>
#include <mutex>
#include <string>
#include <vector>

// One navigator's VPS map or mesh slot; see rv_requestVPSLoad:.
struct RVVPSSlot {
    uint64_t requests = 0;   // load and unload requests counted so far
    uint64_t applied = 0;    // the newest request that has changed the slot
    double newestLoad = 0;   // the caller's number for the newest load request
};

@implementation VRTARSceneNavigatorModule {
    std::mutex _vpsSlotsMutex;
    std::map<std::string, RVVPSSlot> _vpsSlots;
}
@synthesize bridge = _bridge;
// Views are looked up through RCTViewRegistry, not the NSDictionary the legacy
// RCTUIManager block hands out: under the new architecture that dictionary
// never contains interop-mounted views, so every method here answered
// "Invalid view type", and the legacy block queue itself only drains when
// something else flushes it (observed 10 to 40 s late in bridgeless mode).
// The registry returns the interop wrapper, hence the paper-view unwrap.
@synthesize viewRegistry_DEPRECATED = _viewRegistry_DEPRECATED;
// Device events (ViroVPSUploadProgress), as RCTEventEmitter sends them.
@synthesize callableJSModules = _callableJSModules;

static const int kRVViewLookupMaxFrames = 60;

// Fabric mounts on the main queue after the JS commit that triggered a call, so
// a method invoked from componentDidMount can run before its navigator view
// exists. Wait up to about a second of frames for the tag to resolve; each
// method's own class check still decides after that, and a miss is logged with
// what the tag actually resolved to.
- (void)rv_withViewForTag:(NSNumber *)reactTag block:(RCTViewRegistryUIBlock)block {
    [self rv_withViewForTag:reactTag attempt:0 block:block];
}

- (void)rv_withViewForTag:(NSNumber *)reactTag attempt:(int)attempt block:(RCTViewRegistryUIBlock)block {
    RCTViewRegistry *registry = self.viewRegistry_DEPRECATED;
    if (registry == nil) {
        RCTLogWarn(@"[ViroAR] viewRegistry_DEPRECATED is nil, view lookup for tag %@ cannot run", reactTag);
        RCTExecuteOnMainQueue(^{ block(nil); });
        return;
    }
    __weak __typeof(self) weakSelf = self;
    [registry addUIBlock:^(RCTViewRegistry *viewRegistry) {
        UIView *found = [viewRegistry viewForReactTag:reactTag];
        if (found == nil && attempt < kRVViewLookupMaxFrames) {
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(16 * NSEC_PER_MSEC)),
                           dispatch_get_main_queue(), ^{
                __typeof(self) strongSelf = weakSelf;
                if (strongSelf) {
                    [strongSelf rv_withViewForTag:reactTag attempt:attempt + 1 block:block];
                } else {
                    // Module is gone; run the block anyway so its promise settles with an error.
                    block(viewRegistry);
                }
            });
            return;
        }
        UIView *view = RCTPaperViewOrCurrentView(found);
        if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
            RCTLogWarn(@"[ViroAR] tag %@ resolved to %@ (unwrapped %@) after %d frames, expected VRTARSceneNavigator",
                       reactTag,
                       found ? NSStringFromClass([found class]) : @"nil",
                       view ? NSStringFromClass([view class]) : @"nil",
                       attempt);
        }
        block(viewRegistry);
    }];
}

static NSString *const kVRTRecordingKeySuccess = @"success";
static NSString *const kVRTRecordingKeyUrl = @"url";
static NSString *const kVRTRecordingKeyErrorCode = @"errorCode";

RCT_EXPORT_MODULE()

- (instancetype)init {
    if ((self = [super init])) {
        // Reconnects the VPS upload session, so transfers an earlier process
        // started are delivered and finished.
        [VRTVPSUploadSession shared];
    }
    return self;
}

+ (BOOL)requiresMainQueueSetup {
    return NO;
}

- (dispatch_queue_t)methodQueue {
    return RCTGetUIManagerQueue();
}

RCT_EXPORT_METHOD(startVideoRecording:(nonnull NSNumber *)reactTag
                             fileName:(NSString *)fileName
                     saveToCameraRoll:(BOOL)saveToCameraRoll
                              callback:(RCTResponseSenderBlock)callback) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                RCTLogError(@"Invalid view returned from registry, expecting VRTARSceneNavigator, got: %@", view);
                callback(@[@(1)]); // Error code 1: Invalid view
                return;
            }
            
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            
            // Check if component is still valid
            if (!component.rootVROView) {
                RCTLogWarn(@"Cannot start video recording: AR view has been unmounted");
                callback(@[@(2)]); // Error code 2: View unmounted
                return;
            }
            
            [component startVideoRecording:fileName saveToCameraRoll:saveToCameraRoll onError:callback];
        } @catch (NSException *exception) {
            RCTLogError(@"Error starting video recording: %@", exception.reason);
            callback(@[@(3)]); // Error code 3: Exception
        }
    }];
}

RCT_EXPORT_METHOD(stopVideoRecording:(nonnull NSNumber *)reactTag
                             resolve:(RCTPromiseResolveBlock)resolve
                              reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                reject(@"invalid_view", @"Invalid view returned from registry, expecting VRTARSceneNavigator", nil);
                return;
            }
            
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            
            // Check if component is still valid
            if (!component.rootVROView) {
                NSMutableDictionary *toReturn = [NSMutableDictionary new];
                [toReturn setObject:@(NO) forKey:kVRTRecordingKeySuccess];
                [toReturn setObject:@(2) forKey:kVRTRecordingKeyErrorCode]; // Error code 2: View unmounted
                resolve(toReturn);
                return;
            }
            
            [component stopVideoRecordingWithHandler:^(BOOL success, NSURL *url, NSURL *gifPath, NSInteger errorCode) {
                NSMutableDictionary *toReturn = [NSMutableDictionary new];
                [toReturn setObject:@(success) forKey:kVRTRecordingKeySuccess];
                if (url) [toReturn setObject:[url path] forKey:kVRTRecordingKeyUrl];
                [toReturn setObject:@(errorCode) forKey:kVRTRecordingKeyErrorCode];
                resolve(toReturn);
            }];
        } @catch (NSException *exception) {
            reject(@"recording_error", [NSString stringWithFormat:@"Error stopping video recording: %@", exception.reason], nil);
        }
    }];
}

RCT_EXPORT_METHOD(takeScreenshot:(nonnull NSNumber *)reactTag
                        fileName:(NSString *)fileName
                saveToCameraRoll:(BOOL)saveToCameraRoll
                         resolve:(RCTPromiseResolveBlock)resolve
                          reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                reject(@"invalid_view", @"Invalid view returned from registry, expecting VRTARSceneNavigator", nil);
                return;
            }
            
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            
            // Check if component is still valid
            if (!component.rootVROView) {
                NSMutableDictionary *toReturn = [NSMutableDictionary new];
                [toReturn setObject:@(NO) forKey:kVRTRecordingKeySuccess];
                [toReturn setObject:@(2) forKey:kVRTRecordingKeyErrorCode]; // Error code 2: View unmounted
                resolve(toReturn);
                return;
            }
            
            [component takeScreenshot:fileName
                     saveToCameraRoll:saveToCameraRoll
                    completionHandler:^(BOOL success, NSURL *url, NSURL *gifPath, NSInteger errorCode) {
                NSMutableDictionary *toReturn = [NSMutableDictionary new];
                [toReturn setObject:@(success) forKey:kVRTRecordingKeySuccess];
                if (url) [toReturn setObject:[url path] forKey:kVRTRecordingKeyUrl];
                [toReturn setObject:@(errorCode) forKey:kVRTRecordingKeyErrorCode];
                resolve(toReturn);
            }];
        } @catch (NSException *exception) {
            reject(@"screenshot_error", [NSString stringWithFormat:@"Error taking screenshot: %@", exception.reason], nil);
        }
    }];
}

RCT_EXPORT_METHOD(resetARSession:(nonnull NSNumber *)reactTag
                  resetTracking:(BOOL)resetTracking
                  removeAnchors:(BOOL)removeAnchors) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
            RCTLogError(@"Invalid view returned from registry, expecting VRTARSceneNavigator, got: %@", view);
        } else {
            @try {
                VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
                VROViewAR *arView = (VROViewAR *)[component rootVROView];
                
                // Check if view and AR session are still valid
                if (!arView) {
                    RCTLogWarn(@"Cannot reset AR session: AR view is nil");
                    return;
                }
                
                std::shared_ptr<VROARSession> arSession = arView.getARSession;
                if (!arSession) {
                    RCTLogWarn(@"Cannot reset AR session: AR session is nil");
                    return;
                }
                
                // Reset the session safely
                arSession->resetSession(resetTracking, removeAnchors);
            } @catch (NSException *exception) {
                RCTLogError(@"Error resetting AR session: %@", exception.reason);
            }
        }
    }];
}

RCT_EXPORT_METHOD(setWorldOrigin:(nonnull NSNumber *)reactTag
                     worldOrigin:(NSDictionary *)worldOrigin) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
            RCTLogError(@"Invalid view returned from registry, expecting VRTARSceneNavigator, got: %@", view);
        } else {
            @try {
                VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
                VROViewAR *arView = (VROViewAR *)[component rootVROView];
                
                // Check if view is still valid
                if (!arView) {
                    RCTLogWarn(@"Cannot set world origin: AR view is nil");
                    return;
                }
                
                std::shared_ptr<VROARSession> session = [arView getARSession];
                if (!session) {
                    RCTLogWarn(@"Cannot set world origin: AR session is nil");
                    return;
                }
                
                NSArray *posArray = [worldOrigin objectForKey:@"position"];
                NSArray *rotArray = [worldOrigin objectForKey:@"rotation"];
                
                VROMatrix4f originMatrix;
                if (posArray) {
                    if ([posArray count] == 3) {
                        float positionValues[3];
                        populateFloatArrayFromNSArray(posArray, positionValues, 3);
                        originMatrix.translate({positionValues[0], positionValues[1], positionValues[2]});
                    } else {
                        RCTLogError(@"[Viro] worldOrigin position requires 3 values");
                    }
                }
                
                if (rotArray) {
                    if ([rotArray count] == 3) {
                        float rotationValues[3];
                        populateFloatArrayFromNSArray(rotArray, rotationValues, 3);
                        originMatrix.rotateX(toRadians(rotationValues[0]));
                        originMatrix.rotateY(toRadians(rotationValues[1]));
                        originMatrix.rotateZ(toRadians(rotationValues[2]));
                    } else {
                        RCTLogError(@"[Viro] worldOrigin rotation requires 3 values");
                    }
                }
                
                session->setWorldOrigin(originMatrix);
            } @catch (NSException *exception) {
                RCTLogError(@"Error setting world origin: %@", exception.reason);
            }
        }
    }];
}


//take 3d position and convert to 2d screen position.
RCT_EXPORT_METHOD(project:(nonnull NSNumber *)reactTag
                  position:(NSArray<NSNumber *> *)position
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            // Validate input parameters
            if (!position || position.count != 3) {
                reject(@"invalid_position", @"Position must be an array of 3 numbers", nil);
                return;
            }
            
            VROVector3f pos = VROVector3f([[position objectAtIndex:0] floatValue],
                                          [[position objectAtIndex:1] floatValue],
                                          [[position objectAtIndex:2] floatValue]);
            
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                reject(@"invalid_view", @"Invalid view returned from registry, expecting VRTARSceneNavigator", nil);
                return;
            }
            
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            
            // Check if component is still valid
            if (!component.rootVROView) {
                reject(@"invalid_state", @"AR view has been unmounted", nil);
                return;
            }
            
            VROVector3f projectedPoint = [component projectPoint:pos];
            resolve(@{
                @"screenPosition" : @[@(projectedPoint.x), @(projectedPoint.y)]
            });
        } @catch (NSException *exception) {
            reject(@"projection_error", [NSString stringWithFormat:@"Error projecting point: %@", exception.reason], nil);
        }
    }];
}

// take 2d screen position and project into 3d
RCT_EXPORT_METHOD(unproject:(nonnull NSNumber *)reactTag
                  position:(NSArray<NSNumber *> *)position
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            // Validate input parameters
            if (!position || position.count != 3) {
                reject(@"invalid_position", @"Position must be an array of 3 numbers", nil);
                return;
            }

            VROVector3f pos = VROVector3f([[position objectAtIndex:0] floatValue],
                                          [[position objectAtIndex:1] floatValue],
                                          [[position objectAtIndex:2] floatValue]);

            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                reject(@"invalid_view", @"Invalid view returned from registry, expecting VRTARSceneNavigator", nil);
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;

            // Check if component is still valid
            if (!component.rootVROView) {
                reject(@"invalid_state", @"AR view has been unmounted", nil);
                return;
            }

            VROVector3f unprojectedPoint = [component unprojectPoint:pos];
            resolve(@{
                @"position" : @[@(unprojectedPoint.x), @(unprojectedPoint.y), @(unprojectedPoint.z)]
            });
        } @catch (NSException *exception) {
            reject(@"unprojection_error", [NSString stringWithFormat:@"Error unprojecting point: %@", exception.reason], nil);
        }
    }];
}

#pragma mark - Cloud Anchor Methods

RCT_EXPORT_METHOD(hostCloudAnchor:(nonnull NSNumber *)reactTag
                         anchorId:(NSString *)anchorId
                          ttlDays:(NSInteger)ttlDays
                          resolve:(RCTPromiseResolveBlock)resolve
                           reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                NSDictionary *result = @{
                    @"success": @NO,
                    @"error": @"Invalid view type",
                    @"state": @"ErrorInternal"
                };
                resolve(result);
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;

            if (!component.rootVROView) {
                NSDictionary *result = @{
                    @"success": @NO,
                    @"error": @"AR view has been unmounted",
                    @"state": @"ErrorInternal"
                };
                resolve(result);
                return;
            }

            [component hostCloudAnchor:anchorId
                               ttlDays:ttlDays
                     completionHandler:^(BOOL success,
                                        NSString *cloudAnchorId,
                                        NSString *error,
                                        NSString *state) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                [result setObject:state forKey:@"state"];
                if (cloudAnchorId) {
                    [result setObject:cloudAnchorId forKey:@"cloudAnchorId"];
                }
                if (error) {
                    [result setObject:error forKey:@"error"];
                }
                resolve(result);
            }];
        } @catch (NSException *exception) {
            NSDictionary *result = @{
                @"success": @NO,
                @"error": [NSString stringWithFormat:@"Exception: %@", exception.reason],
                @"state": @"ErrorInternal"
            };
            resolve(result);
        }
    }];
}

#pragma mark - AR Session Recording Methods

// React Native checks the argument count of a bridge call, so the call without options and
// the one with them are two methods.
RCT_EXPORT_METHOD(startRecording:(nonnull NSNumber *)reactTag
                        outputDir:(NSString *)outputDir
                          resolve:(RCTPromiseResolveBlock)resolve
                           reject:(RCTPromiseRejectBlock)reject) {
    [self rv_startRecording:reactTag outputDir:outputDir options:nil resolve:resolve];
}

RCT_EXPORT_METHOD(startRecordingWithOptions:(nonnull NSNumber *)reactTag
                                  outputDir:(NSString *)outputDir
                                    options:(NSDictionary *)options
                                    resolve:(RCTPromiseResolveBlock)resolve
                                     reject:(RCTPromiseRejectBlock)reject) {
    [self rv_startRecording:reactTag outputDir:outputDir options:options resolve:resolve];
}

- (void)rv_startRecording:(NSNumber *)reactTag
                outputDir:(NSString *)outputDir
                  options:(NSDictionary *)options
                  resolve:(RCTPromiseResolveBlock)resolve {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                NSDictionary *result = @{ @"success": @NO, @"error": @"Invalid view type" };
                resolve(result);
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [VRTARSceneNavigator forgetRecordingForTag:nil];
            if (!component.rootVROView) {
                NSDictionary *result = @{ @"success": @NO, @"error": @"AR view has been unmounted" };
                resolve(result);
                return;
            }

            [component startRecording:outputDir
                              options:options
                     completionHandler:^(BOOL success, NSString *error) {
                if (success) {
                    [component rememberRecordingForTag:reactTag];
                }
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                if (error) {
                    [result setObject:error forKey:@"error"];
                }
                resolve(result);
            }];
        } @catch (NSException *exception) {
            NSDictionary *result = @{
                @"success": @NO,
                @"error": [NSString stringWithFormat:@"Exception: %@", exception.reason]
            };
            resolve(result);
        }
    }];
}

// Resolves once the files are complete; see VRTARSceneNavigator's stopRecording: for the keys.
RCT_EXPORT_METHOD(stopRecording:(nonnull NSNumber *)reactTag
                         resolve:(RCTPromiseResolveBlock)resolve
                          reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
            if ([VRTARSceneNavigator stopRecordingForTag:reactTag completionHandler:^(NSDictionary *result) {
                resolve(result);
            }]) {
                return;
            }
            resolve(@{ @"success": @NO, @"error": @"Invalid view type", @"durationSec": @0,
                       @"frames": @0, @"depthFrames": @0, @"gpsFixes": @0 });
            return;
        }
        [VRTARSceneNavigator forgetRecordingForTag:reactTag];
        [(VRTARSceneNavigator *)view stopRecording:^(NSDictionary *result) {
            resolve(result);
        }];
    }];
}

RCT_EXPORT_METHOD(isRecordingSupported:(nonnull NSNumber *)reactTag
                               options:(NSDictionary *)options
                               resolve:(RCTPromiseResolveBlock)resolve
                                reject:(RCTPromiseRejectBlock)reject) {
    BOOL depth = [options[@"depth"] boolValue];
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        BOOL supported = [view isKindOfClass:[VRTARSceneNavigator class]] &&
                         [(VRTARSceneNavigator *)view isRecordingSupported:depth];
        resolve(@(supported));
    }];
}

RCT_EXPORT_METHOD(getCaptureConditions:(nonnull NSNumber *)reactTag
                                resolve:(RCTPromiseResolveBlock)resolve
                                 reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if ([view isKindOfClass:[VRTARSceneNavigator class]]) {
            resolve([(VRTARSceneNavigator *)view captureConditions]);
        } else {
            resolve(@{ @"valid": @NO });
        }
    }];
}

RCT_EXPORT_METHOD(getRecordingStatus:(nonnull NSNumber *)reactTag
                              resolve:(RCTPromiseResolveBlock)resolve
                               reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if ([view isKindOfClass:[VRTARSceneNavigator class]]) {
            resolve([(VRTARSceneNavigator *)view getRecordingStatus]);
        } else {
            resolve(@"Unsupported");
        }
    }];
}

static NSDictionary *VRTEmptyCloudAnchorStatus(void) {
    return @{ @"active": @NO, @"progress": @0, @"message": @"" };
}

RCT_EXPORT_METHOD(getCloudAnchorStatus:(nonnull NSNumber *)reactTag
                               resolve:(RCTPromiseResolveBlock)resolve
                                reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
            resolve(VRTEmptyCloudAnchorStatus());
            return;
        }

        NSDictionary *status = [(VRTARSceneNavigator *)view cloudAnchorStatus];
        if (!status) {
            resolve(VRTEmptyCloudAnchorStatus());
            return;
        }
        resolve(@{
            @"active": @YES,
            @"progress": status[@"progress"] ?: @0,
            @"message": status[@"message"] ?: @""
        });
    }];
}

RCT_EXPORT_METHOD(resolveCloudAnchor:(nonnull NSNumber *)reactTag
                       cloudAnchorId:(NSString *)cloudAnchorId
                             resolve:(RCTPromiseResolveBlock)resolve
                              reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                NSDictionary *result = @{
                    @"success": @NO,
                    @"error": @"Invalid view type",
                    @"state": @"ErrorInternal"
                };
                resolve(result);
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;

            if (!component.rootVROView) {
                NSDictionary *result = @{
                    @"success": @NO,
                    @"error": @"AR view has been unmounted",
                    @"state": @"ErrorInternal"
                };
                resolve(result);
                return;
            }

            [component resolveCloudAnchor:cloudAnchorId
                        completionHandler:^(BOOL success,
                                           NSDictionary *anchorData,
                                           NSString *error,
                                           NSString *state) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                [result setObject:state forKey:@"state"];
                if (anchorData) {
                    [result setObject:anchorData forKey:@"anchor"];
                }
                if (error) {
                    [result setObject:error forKey:@"error"];
                }
                resolve(result);
            }];
        } @catch (NSException *exception) {
            NSDictionary *result = @{
                @"success": @NO,
                @"error": [NSString stringWithFormat:@"Exception: %@", exception.reason],
                @"state": @"ErrorInternal"
            };
            resolve(result);
        }
    }];
}

RCT_EXPORT_METHOD(cancelCloudAnchorOperations:(nonnull NSNumber *)reactTag) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if ([view isKindOfClass:[VRTARSceneNavigator class]]) {
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [component cancelCloudAnchorOperations];
        }
    }];
}

#pragma mark - Geospatial API Methods

RCT_EXPORT_METHOD(isGeospatialModeSupported:(nonnull NSNumber *)reactTag
                                    resolve:(RCTPromiseResolveBlock)resolve
                                     reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"supported": @NO, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            BOOL supported = [component isGeospatialModeSupported];
            resolve(@{@"supported": @(supported)});
        } @catch (NSException *exception) {
            resolve(@{@"supported": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(isLocationAccuracyReduced:(nonnull NSNumber *)reactTag
                                     resolve:(RCTPromiseResolveBlock)resolve
                                      reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"reduced": @NO, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            BOOL reduced = [component isLocationAccuracyReduced];
            resolve(@{@"reduced": @(reduced)});
        } @catch (NSException *exception) {
            resolve(@{@"reduced": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(setGeospatialModeEnabled:(nonnull NSNumber *)reactTag
                                   enabled:(BOOL)enabled) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if ([view isKindOfClass:[VRTARSceneNavigator class]]) {
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [component setGeospatialModeEnabled:enabled];
        }
    }];
}

RCT_EXPORT_METHOD(getEarthTrackingState:(nonnull NSNumber *)reactTag
                                resolve:(RCTPromiseResolveBlock)resolve
                                 reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"state": @"Stopped", @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            NSString *state = [component getEarthTrackingState];
            resolve(@{@"state": state});
        } @catch (NSException *exception) {
            resolve(@{@"state": @"Stopped", @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(getCameraGeospatialPose:(nonnull NSNumber *)reactTag
                                  resolve:(RCTPromiseResolveBlock)resolve
                                   reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;

            if (!component.rootVROView) {
                resolve(@{@"success": @NO, @"error": @"AR view has been unmounted"});
                return;
            }

            [component getCameraGeospatialPose:^(BOOL success, NSDictionary *poseData, NSString *error) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                if (poseData) {
                    [result setObject:poseData forKey:@"pose"];
                }
                if (error) {
                    [result setObject:error forKey:@"error"];
                }
                resolve(result);
            }];
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(checkVPSAvailability:(nonnull NSNumber *)reactTag
                              latitude:(double)latitude
                             longitude:(double)longitude
                               resolve:(RCTPromiseResolveBlock)resolve
                                reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"availability": @"Unknown", @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;

            [component checkVPSAvailability:latitude
                                  longitude:longitude
                          completionHandler:^(NSString *availability) {
                resolve(@{@"availability": availability});
            }];
        } @catch (NSException *exception) {
            resolve(@{@"availability": @"Unknown", @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(createGeospatialAnchor:(nonnull NSNumber *)reactTag
                                latitude:(double)latitude
                               longitude:(double)longitude
                                altitude:(double)altitude
                              quaternion:(NSArray *)quaternion
                                 resolve:(RCTPromiseResolveBlock)resolve
                                  reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;

            if (!component.rootVROView) {
                resolve(@{@"success": @NO, @"error": @"AR view has been unmounted"});
                return;
            }

            [component createGeospatialAnchor:latitude
                                    longitude:longitude
                                     altitude:altitude
                                   quaternion:quaternion
                            completionHandler:^(BOOL success, NSDictionary *anchorData, NSString *error) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                if (anchorData) {
                    [result setObject:anchorData forKey:@"anchor"];
                }
                if (error) {
                    [result setObject:error forKey:@"error"];
                }
                resolve(result);
            }];
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(createTerrainAnchor:(nonnull NSNumber *)reactTag
                             latitude:(double)latitude
                            longitude:(double)longitude
                  altitudeAboveTerrain:(double)altitudeAboveTerrain
                           quaternion:(NSArray *)quaternion
                              resolve:(RCTPromiseResolveBlock)resolve
                               reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;

            if (!component.rootVROView) {
                resolve(@{@"success": @NO, @"error": @"AR view has been unmounted"});
                return;
            }

            [component createTerrainAnchor:latitude
                                 longitude:longitude
                       altitudeAboveTerrain:altitudeAboveTerrain
                                 quaternion:quaternion
                          completionHandler:^(BOOL success, NSDictionary *anchorData, NSString *error) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                if (anchorData) {
                    [result setObject:anchorData forKey:@"anchor"];
                }
                if (error) {
                    [result setObject:error forKey:@"error"];
                }
                resolve(result);
            }];
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(createRooftopAnchor:(nonnull NSNumber *)reactTag
                             latitude:(double)latitude
                            longitude:(double)longitude
                 altitudeAboveRooftop:(double)altitudeAboveRooftop
                           quaternion:(NSArray *)quaternion
                              resolve:(RCTPromiseResolveBlock)resolve
                               reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;

            if (!component.rootVROView) {
                resolve(@{@"success": @NO, @"error": @"AR view has been unmounted"});
                return;
            }

            [component createRooftopAnchor:latitude
                                 longitude:longitude
                      altitudeAboveRooftop:altitudeAboveRooftop
                                 quaternion:quaternion
                          completionHandler:^(BOOL success, NSDictionary *anchorData, NSString *error) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                if (anchorData) {
                    [result setObject:anchorData forKey:@"anchor"];
                }
                if (error) {
                    [result setObject:error forKey:@"error"];
                }
                resolve(result);
            }];
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(hostGeospatialAnchor:(nonnull NSNumber *)reactTag
                            latitude:(double)latitude
                           longitude:(double)longitude
                            altitude:(double)altitude
                        altitudeMode:(NSString *)altitudeMode
                            resolver:(RCTPromiseResolveBlock)resolve
                            rejecter:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTARSceneNavigator *component = (VRTARSceneNavigator *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if (!component || ![component isKindOfClass:[VRTARSceneNavigator class]]) {
            resolve(@{@"success": @NO, @"error": @"Invalid component"});
            return;
        }
        [component hostGeospatialAnchor:latitude
                              longitude:longitude
                               altitude:altitude
                           altitudeMode:altitudeMode
                      completionHandler:^(BOOL success, NSString *platformUuid, NSString *error) {
            if (success) {
                resolve(@{@"success": @YES, @"anchorId": platformUuid});
            } else {
                resolve(@{@"success": @NO, @"error": error ?: @"Unknown error"});
            }
        }];
    }];
}

RCT_EXPORT_METHOD(resolveGeospatialAnchor:(nonnull NSNumber *)reactTag
                          platformUuid:(NSString *)platformUuid
                             quaternion:(id)quaternion
                               resolver:(RCTPromiseResolveBlock)resolve
                               rejecter:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTARSceneNavigator *component = (VRTARSceneNavigator *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if (!component || ![component isKindOfClass:[VRTARSceneNavigator class]]) {
            resolve(@{@"success": @NO, @"error": @"Invalid component"});
            return;
        }
        [component resolveGeospatialAnchor:platformUuid
                                 quaternion:quaternion
                         completionHandler:^(BOOL success, NSDictionary *anchorData, NSString *error) {
            if (success) {
                resolve(@{@"success": @YES, @"anchor": anchorData});
            } else {
                resolve(@{@"success": @NO, @"error": error ?: @"Unknown error"});
            }
        }];
    }];
}

RCT_EXPORT_METHOD(removeGeospatialAnchor:(nonnull NSNumber *)reactTag
                                anchorId:(NSString *)anchorId) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if ([view isKindOfClass:[VRTARSceneNavigator class]]) {
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [component removeGeospatialAnchor:anchorId];
        }
    }];
}

RCT_EXPORT_METHOD(rvGetGeospatialAnchor:(nonnull NSNumber *)reactTag
                               anchorId:(NSString *)anchorId
                                resolve:(RCTPromiseResolveBlock)resolve
                                 reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [component rvGetGeospatialAnchor:anchorId
                           completionHandler:^(BOOL success, NSDictionary *anchorData, NSString *error) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                if (anchorData) [result setObject:anchorData forKey:@"anchor"];
                if (error)      [result setObject:error      forKey:@"error"];
                resolve(result);
            }];
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(rvFindNearbyGeospatialAnchors:(nonnull NSNumber *)reactTag
                                       latitude:(double)latitude
                                      longitude:(double)longitude
                                         radius:(double)radius
                                          limit:(int)limit
                                        resolve:(RCTPromiseResolveBlock)resolve
                                         reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [component rvFindNearbyGeospatialAnchors:latitude
                                           longitude:longitude
                                              radius:radius
                                               limit:limit
                                   completionHandler:^(BOOL success, NSArray *anchors, NSString *error) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                [result setObject:anchors ?: @[] forKey:@"anchors"];
                if (error) [result setObject:error forKey:@"error"];
                resolve(result);
            }];
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"anchors": @[], @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(rvUpdateGeospatialAnchor:(nonnull NSNumber *)reactTag
                                  anchorId:(NSString *)anchorId
                              sceneAssetId:(NSString *)sceneAssetId
                                   sceneId:(NSString *)sceneId
                                      name:(NSString *)name
                               userAssetId:(NSString *)userAssetId
                                   resolve:(RCTPromiseResolveBlock)resolve
                                    reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [component rvUpdateGeospatialAnchor:anchorId
                                   sceneAssetId:sceneAssetId
                                        sceneId:sceneId
                                           name:name
                                    userAssetId:userAssetId
                              completionHandler:^(BOOL success, NSDictionary *anchorData, NSString *error) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                if (anchorData) [result setObject:anchorData forKey:@"anchor"];
                if (error)      [result setObject:error      forKey:@"error"];
                resolve(result);
            }];
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(rvUploadAsset:(nonnull NSNumber *)reactTag
                       filePath:(NSString *)filePath
                      assetType:(NSString *)assetType
                       fileName:(NSString *)fileName
                      appUserId:(NSString *)appUserId
                        resolve:(RCTPromiseResolveBlock)resolve
                         reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvUploadAsset:filePath assetType:assetType
                fileName:fileName appUserId:appUserId
                completionHandler:^(BOOL success, NSString *userAssetId, NSString *fileUrl, NSString *error) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                if (userAssetId) [result setObject:userAssetId forKey:@"userAssetId"];
                if (fileUrl)     [result setObject:fileUrl     forKey:@"fileUrl"];
                if (error)       [result setObject:error       forKey:@"error"];
                resolve(result);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvSnapshotWorldMeshToFile:(nonnull NSNumber *)reactTag
                        locationTransform:(NSString *)locationTransformCsv
                                     resolve:(RCTPromiseResolveBlock)resolve
                                      reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvSnapshotWorldMeshToFile:locationTransformCsv
                                                       completion:^(NSString *filePath, NSString *error) {
                if (filePath) {
                    resolve(@{@"success": @YES, @"filePath": filePath});
                } else {
                    resolve(@{@"success": @NO, @"error": error});
                }
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvLoadWorldMeshFromFile:(nonnull NSNumber *)reactTag
                                  filePath:(NSString *)filePath
                        resolvedTransform:(NSString *)resolvedTransformCsv
                                   resolve:(RCTPromiseResolveBlock)resolve
                                    reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            BOOL success = [(VRTARSceneNavigator *)view rvLoadWorldMeshFromFile:filePath
                                                              resolvedTransform:resolvedTransformCsv];
            if (success) {
                resolve(@{@"success": @YES});
            } else {
                resolve(@{@"success": @NO, @"error": @"Failed to load world mesh (no scene, no world mesh enabled, or malformed file)"});
            }
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvDeleteGeospatialAnchor:(nonnull NSNumber *)reactTag
                                  anchorId:(NSString *)anchorId
                                   resolve:(RCTPromiseResolveBlock)resolve
                                    reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [component rvDeleteGeospatialAnchor:anchorId
                              completionHandler:^(BOOL success, NSString *error) {
                NSMutableDictionary *result = [NSMutableDictionary new];
                [result setObject:@(success) forKey:@"success"];
                if (error) [result setObject:error forKey:@"error"];
                resolve(result);
            }];
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(rvListGeospatialAnchors:(nonnull NSNumber *)reactTag
                                    limit:(NSInteger)limit
                                   offset:(NSInteger)offset
                                  resolve:(RCTPromiseResolveBlock)resolve
                                   reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvListGeospatialAnchors:(int)limit offset:(int)offset
                completionHandler:^(BOOL success, NSArray *anchors, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                [r setObject:(success && anchors) ? anchors : @[] forKey:@"anchors"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

// ── Cloud anchor management ───────────────────────────────────────────────────

RCT_EXPORT_METHOD(rvStartScan:(nonnull NSNumber *)reactTag) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) return;
            [(VRTARSceneNavigator *)view rvStartScan];
        } @catch (NSException *ex) { /* no-op — startScan has no promise to reject */ }
    }];
}

RCT_EXPORT_METHOD(rvFinishScan:(nonnull NSNumber *)reactTag
                        ttlDays:(NSInteger)ttlDays
                        resolve:(RCTPromiseResolveBlock)resolve
                         reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvFinishScan:ttlDays
                completionHandler:^(BOOL success, NSString *cloudAnchorId,
                                    NSString *locationTransformCsv, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                if (cloudAnchorId)         [r setObject:cloudAnchorId         forKey:@"cloudAnchorId"];
                if (locationTransformCsv)  [r setObject:locationTransformCsv  forKey:@"locationTransform"];
                if (error)                 [r setObject:error                forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

// How the scan in progress is doing, and why the last one ended as it did.
//
// Both resolve the renderer's own JSON string, parsed on the JS side. The shape is defined once,
// in VROARSession, instead of being restated in each bridge and drifting between them.
RCT_EXPORT_METHOD(rvResetWorldMesh:(nonnull NSNumber *)reactTag
                           resolve:(RCTPromiseResolveBlock)resolve
                            reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@NO); return;
            }
            [(VRTARSceneNavigator *)view rvResetWorldMesh];
            resolve(@YES);
        } @catch (NSException *ex) {
            resolve(@NO);
        }
    }];
}

RCT_EXPORT_METHOD(rvGetWorldMeshStats:(nonnull NSNumber *)reactTag
                              resolve:(RCTPromiseResolveBlock)resolve
                               reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"available": @NO, @"reason": @"AR navigator is not mounted yet"}); return;
            }
            resolve([(VRTARSceneNavigator *)view rvGetWorldMeshStats]);
        } @catch (NSException *ex) {
            resolve(@{@"available": @NO, @"reason": ex.reason ?: @"unknown error"});
        }
    }];
}

static NSString *RVJsonString(NSDictionary *object);

RCT_EXPORT_METHOD(rvGetScanStatus:(nonnull NSNumber *)reactTag
                          resolve:(RCTPromiseResolveBlock)resolve
                           reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@"{\"available\":false,\"error\":\"AR navigator is not mounted yet\"}"); return;
            }
            resolve([(VRTARSceneNavigator *)view rvGetScanStatusJson]);
        } @catch (NSException *ex) {
            resolve(RVJsonString(@{@"available": @NO, @"error": ex.reason ?: ex.name}));
        }
    }];
}

RCT_EXPORT_METHOD(rvGetScanDiagnostics:(nonnull NSNumber *)reactTag
                               resolve:(RCTPromiseResolveBlock)resolve
                                reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@"{\"valid\":false}"); return;
            }
            resolve([(VRTARSceneNavigator *)view rvGetScanDiagnosticsJson]);
        } @catch (NSException *ex) {
            resolve(@"{\"valid\":false}");
        }
    }];
}

// JSON for a promise that resolves a JSON string. Built with
// NSJSONSerialization so exception reasons and server bodies are escaped.
static NSString *RVJsonString(NSDictionary *object) {
    NSData *data = object ? [NSJSONSerialization dataWithJSONObject:object options:0 error:nil] : nil;
    NSString *json = data ? [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] : nil;
    return json ?: @"{\"success\":false,\"error\":\"Could not encode the result\"}";
}

// A navigator holds one VPS map and one mesh. Each load and unload request is
// counted when it arrives here, in call order, and a load is applied only
// while it is still the newest request for its slot: the decodes run on a
// concurrent queue, so an older load can finish after a newer one and must
// not replace it. An unload is skipped once a load requested after it has
// been applied, since rv_withViewForTag can retry its block past that load's.
// `load` is the caller's number for a load (<ViroVPS> counts them per
// navigator). An unload naming a load that a newer load request has replaced
// does nothing; 0 names no load, and an unload of 0 always runs.
static NSString *const kRVVPSSuperseded = @"Superseded by a newer load or unload";

static std::string RVVPSSlotKey(const char *slot, NSNumber *reactTag) {
    return std::string(slot) + ":" + std::to_string(reactTag.longLongValue);
}

- (uint64_t)rv_requestVPSLoad:(const char *)slot tag:(NSNumber *)reactTag load:(double)load {
    std::lock_guard<std::mutex> lock(_vpsSlotsMutex);
    RVVPSSlot &s = _vpsSlots[RVVPSSlotKey(slot, reactTag)];
    s.newestLoad = load;
    return ++s.requests;
}

- (BOOL)rv_isNewestVPSRequest:(uint64_t)request slot:(const char *)slot tag:(NSNumber *)reactTag {
    std::lock_guard<std::mutex> lock(_vpsSlotsMutex);
    return _vpsSlots[RVVPSSlotKey(slot, reactTag)].requests == request;
}

- (void)rv_noteVPSApplied:(uint64_t)request slot:(const char *)slot tag:(NSNumber *)reactTag {
    std::lock_guard<std::mutex> lock(_vpsSlotsMutex);
    RVVPSSlot &s = _vpsSlots[RVVPSSlotKey(slot, reactTag)];
    if (request > s.applied) s.applied = request;
}

// 0 when the unload does nothing; requests are numbered from 1.
- (uint64_t)rv_requestVPSUnload:(const char *)slot tag:(NSNumber *)reactTag load:(double)load {
    std::lock_guard<std::mutex> lock(_vpsSlotsMutex);
    RVVPSSlot &s = _vpsSlots[RVVPSSlotKey(slot, reactTag)];
    if (load != 0 && load != s.newestLoad) return 0;
    return ++s.requests;
}

- (BOOL)rv_claimVPSUnload:(uint64_t)request slot:(const char *)slot tag:(NSNumber *)reactTag {
    std::lock_guard<std::mutex> lock(_vpsSlotsMutex);
    RVVPSSlot &s = _vpsSlots[RVVPSSlotKey(slot, reactTag)];
    if (s.applied > request) return NO;
    s.applied = request;
    return YES;
}

// Loads a downloaded .rvmap's raw bytes (base64, same transport
// VRTStreamingAudioModule.pushSamples uses) for continuous VPS localisation.
// Resolves the renderer's own JSON verbatim ({"success":...}), same reasoning
// as rvGetScanStatus above.
//
// The base64 decode (several MB) runs on a background queue. The map parse
// itself still runs inside VROARSessioniOS::rvLoadVPSMap on the main thread.
// The session state that call resets is locked, so the parse could move to a
// background queue too; that has not been done or measured yet.
RCT_EXPORT_METHOD(rvLoadVPSMap:(nonnull NSNumber *)reactTag
                    rvmapBase64:(NSString *)rvmapBase64
                           load:(double)load
                        resolve:(RCTPromiseResolveBlock)resolve
                         reject:(RCTPromiseRejectBlock)reject) {
    uint64_t request = [self rv_requestVPSLoad:"map" tag:reactTag load:load];
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        NSData *rvmapData = rvmapBase64
            ? [[NSData alloc] initWithBase64EncodedString:rvmapBase64 options:0]
            : nil;
        if (!rvmapData || rvmapData.length == 0) {
            resolve(RVJsonString(@{@"success": @NO, @"error": @"Empty or malformed base64 map data"}));
            return;
        }
        dispatch_async(RCTGetUIManagerQueue(), ^{
            [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
                @try {
                    if (![self rv_isNewestVPSRequest:request slot:"map" tag:reactTag]) {
                        resolve(RVJsonString(@{@"success": @NO, @"error": kRVVPSSuperseded})); return;
                    }
                    VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
                    if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                        resolve(RVJsonString(@{@"success": @NO, @"error": @"Invalid view type"})); return;
                    }
                    BOOL ok = [(VRTARSceneNavigator *)view rvLoadVPSMap:rvmapData];
                    if (ok) [self rv_noteVPSApplied:request slot:"map" tag:reactTag];
                    resolve(RVJsonString(@{@"success": @(ok)}));
                } @catch (NSException *ex) {
                    resolve(RVJsonString(@{@"success": @NO, @"error": ex.reason ?: ex.name}));
                }
            }];
        });
    });
}

RCT_EXPORT_METHOD(rvUnloadVPSMap:(nonnull NSNumber *)reactTag load:(double)load) {
    uint64_t request = [self rv_requestVPSUnload:"map" tag:reactTag load:load];
    if (request == 0) return;
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            if (![self rv_claimVPSUnload:request slot:"map" tag:reactTag]) return;
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) return;
            [(VRTARSceneNavigator *)view rvUnloadVPSMap];
        } @catch (NSException *ex) { /* no-op — unload has no promise to reject */ }
    }];
}

// The VPS location's mesh, base64 like rvLoadVPSMap. Decoded off the main
// thread; the scene installs it on the render thread.
RCT_EXPORT_METHOD(rvLoadVPSMapMesh:(nonnull NSNumber *)reactTag
                        rvwmBase64:(NSString *)rvwmBase64
                         occlusion:(BOOL)occlusion
                           physics:(BOOL)physics
                              load:(double)load
                           resolve:(RCTPromiseResolveBlock)resolve
                            reject:(RCTPromiseRejectBlock)reject) {
    uint64_t request = [self rv_requestVPSLoad:"mesh" tag:reactTag load:load];
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        NSData *rvwmData = rvwmBase64
            ? [[NSData alloc] initWithBase64EncodedString:rvwmBase64 options:0]
            : nil;
        if (!rvwmData || rvwmData.length == 0) {
            resolve(RVJsonString(@{@"success": @NO, @"error": @"Empty or malformed base64 mesh data"}));
            return;
        }
        dispatch_async(RCTGetUIManagerQueue(), ^{
            [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
                @try {
                    if (![self rv_isNewestVPSRequest:request slot:"mesh" tag:reactTag]) {
                        resolve(RVJsonString(@{@"success": @NO, @"error": kRVVPSSuperseded})); return;
                    }
                    VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
                    if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                        resolve(RVJsonString(@{@"success": @NO, @"error": @"Invalid view type"})); return;
                    }
                    BOOL ok = [(VRTARSceneNavigator *)view rvLoadVPSMapMesh:rvwmData
                                                                  occlusion:occlusion
                                                                    physics:physics];
                    if (ok) [self rv_noteVPSApplied:request slot:"mesh" tag:reactTag];
                    resolve(ok ? RVJsonString(@{@"success": @YES})
                               : RVJsonString(@{@"success": @NO, @"error": @"Not an RVWM mesh, or no AR scene"}));
                } @catch (NSException *ex) {
                    resolve(RVJsonString(@{@"success": @NO, @"error": ex.reason ?: ex.name}));
                }
            }];
        });
    });
}

// VPS server mode. It takes the "map" slot: a server session replaces a loaded map
// and rvUnloadVPSMap ends it, with the same numbering against stale requests.
RCT_EXPORT_METHOD(rvStartVPSServerSession:(nonnull NSNumber *)reactTag
                                     load:(double)load
                                  resolve:(RCTPromiseResolveBlock)resolve
                                   reject:(RCTPromiseRejectBlock)reject) {
    uint64_t request = [self rv_requestVPSLoad:"map" tag:reactTag load:load];
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            if (![self rv_isNewestVPSRequest:request slot:"map" tag:reactTag]) {
                resolve(RVJsonString(@{@"success": @NO, @"error": kRVVPSSuperseded})); return;
            }
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(RVJsonString(@{@"success": @NO, @"error": @"Invalid view type"})); return;
            }
            BOOL ok = [(VRTARSceneNavigator *)view rvStartVPSServerSession];
            if (ok) [self rv_noteVPSApplied:request slot:"map" tag:reactTag];
            resolve(RVJsonString(@{@"success": @(ok)}));
        } @catch (NSException *ex) {
            resolve(RVJsonString(@{@"success": @NO, @"error": ex.reason ?: ex.name}));
        }
    }];
}

// One backend fix for a frame rvCaptureVPSQueryFrame captured.
RCT_EXPORT_METHOD(rvReportVPSServerFix:(nonnull NSNumber *)reactTag
                       worldFromCamera:(NSArray<NSNumber *> *)worldFromCamera
                         mapFromCamera:(NSArray<NSNumber *> *)mapFromCamera
                               inliers:(double)inliers
                               resolve:(RCTPromiseResolveBlock)resolve
                                reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(RVJsonString(@{@"success": @NO, @"error": @"Invalid view type"})); return;
            }
            BOOL ok = [(VRTARSceneNavigator *)view rvReportVPSServerFix:worldFromCamera
                                                           mapFromCamera:mapFromCamera
                                                                 inliers:(int)inliers];
            resolve(RVJsonString(@{@"success": @(ok)}));
        } @catch (NSException *ex) {
            resolve(RVJsonString(@{@"success": @NO, @"error": ex.reason ?: ex.name}));
        }
    }];
}

// One camera image for a VPS visual query; JSON like the other rv* methods.
RCT_EXPORT_METHOD(rvCaptureVPSQueryFrame:(nonnull NSNumber *)reactTag
                                 maxSide:(nonnull NSNumber *)maxSide
                                 resolve:(RCTPromiseResolveBlock)resolve
                                  reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(RVJsonString(@{@"success": @NO, @"error": @"Invalid view type"})); return;
            }
            [(VRTARSceneNavigator *)view rvCaptureVPSQueryFrame:[maxSide intValue] completion:^(NSDictionary *result) {
                resolve(RVJsonString(result));
            }];
        } @catch (NSException *ex) {
            resolve(RVJsonString(@{@"success": @NO, @"error": ex.reason ?: ex.name}));
        }
    }];
}

// The camera image's focal length and principal point; JSON like the rv* methods.
RCT_EXPORT_METHOD(getCameraIntrinsics:(nonnull NSNumber *)reactTag
                              resolve:(RCTPromiseResolveBlock)resolve
                               reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(RVJsonString(@{@"success": @NO, @"error": @"AR navigator is not mounted yet"})); return;
            }
            [(VRTARSceneNavigator *)view getCameraIntrinsics:^(NSDictionary *result) {
                resolve(RVJsonString(result));
            }];
        } @catch (NSException *ex) {
            resolve(RVJsonString(@{@"success": @NO, @"error": ex.reason ?: ex.name}));
        }
    }];
}

// The AR camera's image with its pose; JSON like the rv* methods.
RCT_EXPORT_METHOD(captureCameraFrame:(nonnull NSNumber *)reactTag
                             options:(NSDictionary *)options
                             resolve:(RCTPromiseResolveBlock)resolve
                               reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(RVJsonString(@{@"success": @NO, @"error": @"AR navigator is not mounted yet"})); return;
            }
            [(VRTARSceneNavigator *)view captureCameraFrame:options completion:^(NSDictionary *result) {
                resolve(RVJsonString(result));
            }];
        } @catch (NSException *ex) {
            resolve(RVJsonString(@{@"success": @NO, @"error": ex.reason ?: ex.name}));
        }
    }];
}

// Enlarges the camera image and the scene; JSON like the rv* methods.
RCT_EXPORT_METHOD(setCameraZoom:(nonnull NSNumber *)reactTag
                             zoom:(double)zoom
                          resolve:(RCTPromiseResolveBlock)resolve
                           reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(RVJsonString(@{@"success": @NO, @"error": @"AR navigator is not mounted yet"})); return;
            }
            resolve(RVJsonString([(VRTARSceneNavigator *)view setCameraZoom:(float)zoom]));
        } @catch (NSException *ex) {
            resolve(RVJsonString(@{@"success": @NO, @"error": ex.reason ?: ex.name}));
        }
    }];
}

// Turns the AR camera's torch on or off; JSON like the rv* methods.
RCT_EXPORT_METHOD(setTorchEnabled:(nonnull NSNumber *)reactTag
                          enabled:(BOOL)enabled
                          resolve:(RCTPromiseResolveBlock)resolve
                           reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(RVJsonString(@{@"success": @NO, @"error": @"AR navigator is not mounted yet"})); return;
            }
            resolve(RVJsonString([(VRTARSceneNavigator *)view setTorchEnabled:enabled]));
        } @catch (NSException *ex) {
            resolve(RVJsonString(@{@"success": @NO, @"error": ex.reason ?: ex.name}));
        }
    }];
}

RCT_EXPORT_METHOD(rvUnloadVPSMapMesh:(nonnull NSNumber *)reactTag load:(double)load) {
    uint64_t request = [self rv_requestVPSUnload:"mesh" tag:reactTag load:load];
    if (request == 0) return;
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            if (![self rv_claimVPSUnload:request slot:"mesh" tag:reactTag]) return;
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) return;
            [(VRTARSceneNavigator *)view rvUnloadVPSMapMesh];
        } @catch (NSException *ex) { /* no-op */ }
    }];
}

// A pollable stand-in for an onLocalized event — see rvGetScanStatus above
// for the same "resolve the renderer's JSON verbatim" reasoning.
RCT_EXPORT_METHOD(rvGetVPSLocalization:(nonnull NSNumber *)reactTag
                                resolve:(RCTPromiseResolveBlock)resolve
                                 reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(RVJsonString(@{@"available": @NO, @"error": @"AR navigator is not mounted yet"})); return;
            }
            resolve([(VRTARSceneNavigator *)view rvGetVPSLocalizationJson]);
        } @catch (NSException *ex) {
            resolve(RVJsonString(@{@"available": @NO, @"error": ex.reason ?: ex.name}));
        }
    }];
}

#pragma mark - VPS scan upload

// The files of a ViroReact AR recording, in the order they go in the zip: the
// two every recording has, then the PNGs depth/ holds, in name order. A missing
// depth/ is a recording made without depth; one that cannot be read sets `error`
// and returns nil. The depth PNGs are already compressed, so they go in stored
// like everything else here.
static NSArray<NSString *> *RVScanRecordingFiles(NSString *dir, NSString **error) {
    NSMutableArray<NSString *> *names = [@[@"session.jsonl", @"video.mp4"] mutableCopy];
    NSFileManager *fm = [NSFileManager defaultManager];
    NSString *depthDir = [dir stringByAppendingPathComponent:@"depth"];
    BOOL depthIsDir = NO;
    if (![fm fileExistsAtPath:depthDir isDirectory:&depthIsDir]) return names;
    NSError *readError = nil;
    NSArray<NSString *> *depthNames = depthIsDir ? [fm contentsOfDirectoryAtPath:depthDir error:&readError] : nil;
    if (!depthNames) {
        if (error) {
            *error = [NSString stringWithFormat:@"Could not read %@: %@", depthDir,
                      readError.localizedDescription ?: @"not a directory"];
        }
        return nil;
    }
    for (NSString *depthName in [depthNames sortedArrayUsingSelector:@selector(compare:)]) {
        if (![depthName.pathExtension isEqualToString:@"png"]) continue;
        NSString *name = [@"depth" stringByAppendingPathComponent:depthName];
        BOOL isDir = NO;
        if ([fm fileExistsAtPath:[dir stringByAppendingPathComponent:name] isDirectory:&isDir] && !isDir) {
            [names addObject:name];
        }
    }
    return names;
}

static void RVPutLE16(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v & 0xff);
    p[1] = (uint8_t)((v >> 8) & 0xff);
}

static void RVPutLE32(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v & 0xff);
    p[1] = (uint8_t)((v >> 8) & 0xff);
    p[2] = (uint8_t)((v >> 16) & 0xff);
    p[3] = (uint8_t)((v >> 24) & 0xff);
}

// Writes a stored (uncompressed) zip of `names` from `dir` to `zipPath`,
// streaming each file through a fixed buffer: local header, data, then the
// central directory and end record. The CRC-32 is computed with zlib while
// copying and patched into the local header afterwards; sizes are known up
// front because stored entries are copied verbatim. No zip64, so the whole
// archive must stay under 4 GiB (Studio caps recordings at 2 GiB).
// Returns nil on success, or why it failed; a partial zip is removed.
static NSString *RVWriteStoredZip(NSString *zipPath, NSString *dir, NSArray<NSString *> *names) {
    NSFileManager *fm = [NSFileManager defaultManager];
    // The end record counts entries in 16 bits and there is no zip64.
    if (names.count > 0xFFFF) {
        return @"The recording has too many files to upload (depth frames are two files each, so about 54 minutes of depth at most)";
    }
    std::vector<uint64_t> sizes;
    uint64_t total = 22;
    for (NSString *name in names) {
        NSString *path = [dir stringByAppendingPathComponent:name];
        BOOL isDir = NO;
        if (![fm fileExistsAtPath:path isDirectory:&isDir] || isDir) {
            return [NSString stringWithFormat:@"%@ is missing from %@", name, dir];
        }
        if (![fm isReadableFileAtPath:path]) {
            return [NSString stringWithFormat:@"%@ is not readable", name];
        }
        NSDictionary *attrs = [fm attributesOfItemAtPath:path error:nil];
        uint64_t size = [attrs[NSFileSize] unsignedLongLongValue];
        sizes.push_back(size);
        total += 30 + 46 + 2 * (uint64_t)[name lengthOfBytesUsingEncoding:NSUTF8StringEncoding] + size;
    }
    if (total >= 0xFFFFFFFFull) {
        return @"The recording is too large to upload (over 4 GiB)";
    }

    FILE *out = fopen(zipPath.fileSystemRepresentation, "wb");
    if (!out) return [NSString stringWithFormat:@"Could not create %@", zipPath];

    NSDate *now = [NSDate date];
    NSDateComponents *c = [[NSCalendar currentCalendar]
        components:NSCalendarUnitYear | NSCalendarUnitMonth | NSCalendarUnitDay |
                   NSCalendarUnitHour | NSCalendarUnitMinute | NSCalendarUnitSecond
          fromDate:now];
    uint32_t dosTime = (uint32_t)((c.hour << 11) | (c.minute << 5) | (c.second / 2));
    uint32_t dosDate = (uint32_t)((MAX(0, (int)c.year - 1980) << 9) | (c.month << 5) | c.day);

    std::vector<uint32_t> crcs;
    std::vector<uint32_t> offsets;
    const size_t kBufSize = 1 << 20;
    std::vector<uint8_t> buf(kBufSize);
    NSString *failure = nil;

    for (NSUInteger i = 0; i < names.count && !failure; i++) {
        NSString *name = names[i];
        NSData *nameData = [name dataUsingEncoding:NSUTF8StringEncoding];
        uint32_t size = (uint32_t)sizes[i];
        uint32_t offset = (uint32_t)ftello(out);

        uint8_t header[30];
        RVPutLE32(header + 0, 0x04034b50);
        RVPutLE16(header + 4, 20);        // version needed to extract
        RVPutLE16(header + 6, 0);         // flags
        RVPutLE16(header + 8, 0);         // method: stored
        RVPutLE16(header + 10, dosTime);
        RVPutLE16(header + 12, dosDate);
        RVPutLE32(header + 14, 0);        // CRC-32, patched below
        RVPutLE32(header + 18, size);     // compressed size
        RVPutLE32(header + 22, size);     // uncompressed size
        RVPutLE16(header + 26, (uint32_t)nameData.length);
        RVPutLE16(header + 28, 0);        // extra length
        if (fwrite(header, 1, sizeof(header), out) != sizeof(header) ||
            fwrite(nameData.bytes, 1, nameData.length, out) != nameData.length) {
            failure = @"Could not write the zip";
            break;
        }

        NSString *path = [dir stringByAppendingPathComponent:name];
        FILE *in = fopen(path.fileSystemRepresentation, "rb");
        if (!in) { failure = [NSString stringWithFormat:@"Could not open %@", name]; break; }
        uLong crc = crc32(0L, Z_NULL, 0);
        uint64_t copied = 0;
        size_t n;
        while ((n = fread(buf.data(), 1, kBufSize, in)) > 0) {
            crc = crc32(crc, buf.data(), (uInt)n);
            if (fwrite(buf.data(), 1, n, out) != n) { failure = @"Could not write the zip"; break; }
            copied += n;
        }
        if (!failure && ferror(in)) failure = [NSString stringWithFormat:@"Could not read %@", name];
        fclose(in);
        if (failure) break;
        if (copied != sizes[i]) {
            failure = [NSString stringWithFormat:@"%@ changed while it was being zipped", name];
            break;
        }

        uint8_t crcBytes[4];
        RVPutLE32(crcBytes, (uint32_t)crc);
        if (fseeko(out, (off_t)offset + 14, SEEK_SET) != 0 ||
            fwrite(crcBytes, 1, 4, out) != 4 ||
            fseeko(out, 0, SEEK_END) != 0) {
            failure = @"Could not write the zip";
            break;
        }
        crcs.push_back((uint32_t)crc);
        offsets.push_back(offset);
    }

    if (!failure) {
        uint32_t cdOffset = (uint32_t)ftello(out);
        for (NSUInteger i = 0; i < names.count && !failure; i++) {
            NSData *nameData = [names[i] dataUsingEncoding:NSUTF8StringEncoding];
            uint32_t size = (uint32_t)sizes[i];
            uint8_t cd[46];
            RVPutLE32(cd + 0, 0x02014b50);
            RVPutLE16(cd + 4, 20);        // version made by
            RVPutLE16(cd + 6, 20);        // version needed
            RVPutLE16(cd + 8, 0);         // flags
            RVPutLE16(cd + 10, 0);        // method: stored
            RVPutLE16(cd + 12, dosTime);
            RVPutLE16(cd + 14, dosDate);
            RVPutLE32(cd + 16, crcs[i]);
            RVPutLE32(cd + 20, size);
            RVPutLE32(cd + 24, size);
            RVPutLE16(cd + 28, (uint32_t)nameData.length);
            RVPutLE16(cd + 30, 0);        // extra length
            RVPutLE16(cd + 32, 0);        // comment length
            RVPutLE16(cd + 34, 0);        // disk number start
            RVPutLE16(cd + 36, 0);        // internal attributes
            RVPutLE32(cd + 38, 0);        // external attributes
            RVPutLE32(cd + 42, offsets[i]);
            if (fwrite(cd, 1, sizeof(cd), out) != sizeof(cd) ||
                fwrite(nameData.bytes, 1, nameData.length, out) != nameData.length) {
                failure = @"Could not write the zip";
            }
        }
        if (!failure) {
            uint32_t cdSize = (uint32_t)ftello(out) - cdOffset;
            uint8_t eocd[22];
            RVPutLE32(eocd + 0, 0x06054b50);
            RVPutLE16(eocd + 4, 0);
            RVPutLE16(eocd + 6, 0);
            RVPutLE16(eocd + 8, (uint32_t)names.count);
            RVPutLE16(eocd + 10, (uint32_t)names.count);
            RVPutLE32(eocd + 12, cdSize);
            RVPutLE32(eocd + 16, cdOffset);
            RVPutLE16(eocd + 20, 0);      // comment length
            if (fwrite(eocd, 1, sizeof(eocd), out) != sizeof(eocd)) failure = @"Could not write the zip";
        }
    }

    if (fclose(out) != 0 && !failure) failure = @"Could not write the zip";
    if (failure) [fm removeItemAtPath:zipPath error:nil];
    return failure;
}

// Zips a ViroReact AR recording (session.jsonl + video.mp4, and depth/ if it has
// one, in outputDir) into
// the uploads directory, where it survives the app being suspended or
// relaunched until rvTransferScanRecording sends it. Resolves a JSON string:
// {success: true, path, bytes} or {success: false, stage: "zip", error}.
// Not tied to a navigator view: it only reads and writes files.
RCT_EXPORT_METHOD(rvPrepareScanRecording:(NSString *)outputDir
                                 resolve:(RCTPromiseResolveBlock)resolve
                                  reject:(RCTPromiseRejectBlock)reject) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
        if (outputDir.length == 0) {
            resolve(RVJsonString(@{@"success": @NO, @"stage": @"zip",
                                   @"error": @"Invalid recording directory"}));
            return;
        }
        NSString *dirError = nil;
        NSString *zipPath = [VRTVPSUploadSession makeZipPath:&dirError];
        if (!zipPath) {
            resolve(RVJsonString(@{@"success": @NO, @"stage": @"zip", @"error": dirError ?: @""}));
            return;
        }
        NSString *zipError = nil;
        NSArray<NSString *> *files = RVScanRecordingFiles(outputDir, &zipError);
        if (files) zipError = RVWriteStoredZip(zipPath, outputDir, files);
        if (zipError) {
            resolve(RVJsonString(@{@"success": @NO, @"stage": @"zip", @"error": zipError}));
            return;
        }
        NSNumber *bytes = [[NSFileManager defaultManager] attributesOfItemAtPath:zipPath error:nil][NSFileSize];
        if (bytes == nil) {
            [[NSFileManager defaultManager] removeItemAtPath:zipPath error:nil];
            resolve(RVJsonString(@{@"success": @NO, @"stage": @"zip", @"error": @"Could not read the zip's size"}));
            return;
        }
        resolve(RVJsonString(@{@"success": @YES, @"path": zipPath, @"bytes": bytes}));
    });
}

// PUTs a prepared zip to Storage on a background NSURLSession, then POSTs
// complete_url; see VRTVPSUploadSession. Resolves, never rejects, a JSON
// string: {success, stage: "upload"|"complete", scan_id, status?, body?,
// error?, code?}. With "progress": true in the request, emits the device
// event ViroVPSUploadProgress {scan_id, sent, total} while the zip is sent.
RCT_EXPORT_METHOD(rvTransferScanRecording:(NSString *)requestJson
                                  resolve:(RCTPromiseResolveBlock)resolve
                                   reject:(RCTPromiseRejectBlock)reject) {
    __weak __typeof(self) weakSelf = self;
    [[VRTVPSUploadSession shared] transfer:requestJson ?: @""
                                  progress:^(NSString *scanId, int64_t sent, int64_t total) {
        [weakSelf.callableJSModules invokeModule:@"RCTDeviceEventEmitter"
                                          method:@"emit"
                                        withArgs:@[@"ViroVPSUploadProgress",
                                                   @{@"scan_id": scanId, @"sent": @(sent), @"total": @(total)}]];
    }
                                completion:^(NSString *resultJson) {
        resolve(resultJson);
    }];
}

// Deletes a prepared zip whose upload will never start. Only a zip in the
// uploads directory that no transfer is using is deleted.
RCT_EXPORT_METHOD(rvDiscardScanRecording:(NSString *)path
                                 resolve:(RCTPromiseResolveBlock)resolve
                                  reject:(RCTPromiseRejectBlock)reject) {
    [[VRTVPSUploadSession shared] discardZip:path ?: @"" completion:^{
        resolve(nil);
    }];
}

RCT_EXPORT_METHOD(rvGetCloudAnchor:(nonnull NSNumber *)reactTag
                           anchorId:(NSString *)anchorId
                            resolve:(RCTPromiseResolveBlock)resolve
                             reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvGetCloudAnchor:anchorId
                completionHandler:^(BOOL success, NSDictionary *anchorData, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                if (anchorData) [r setObject:anchorData forKey:@"anchor"];
                if (error)      [r setObject:error      forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvListCloudAnchors:(nonnull NSNumber *)reactTag
                               limit:(NSInteger)limit
                              offset:(NSInteger)offset
                             resolve:(RCTPromiseResolveBlock)resolve
                              reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvListCloudAnchors:(int)limit offset:(int)offset
                completionHandler:^(BOOL success, NSArray *anchors, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                [r setObject:(success && anchors) ? anchors : @[] forKey:@"anchors"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvUpdateCloudAnchor:(nonnull NSNumber *)reactTag
                               anchorId:(NSString *)anchorId
                                   name:(NSString *)name
                            description:(NSString *)description
                               isPublic:(BOOL)isPublic
                                resolve:(RCTPromiseResolveBlock)resolve
                                 reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvUpdateCloudAnchor:anchorId name:name description:description
                isPublic:isPublic completionHandler:^(BOOL success, NSDictionary *anchorData, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                if (anchorData) [r setObject:anchorData forKey:@"anchor"];
                if (error)      [r setObject:error      forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvDeleteCloudAnchor:(nonnull NSNumber *)reactTag
                              anchorId:(NSString *)anchorId
                               resolve:(RCTPromiseResolveBlock)resolve
                                reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvDeleteCloudAnchor:anchorId
                completionHandler:^(BOOL success, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvFindNearbyCloudAnchors:(nonnull NSNumber *)reactTag
                                  latitude:(double)latitude
                                 longitude:(double)longitude
                                    radius:(double)radius
                                     limit:(NSInteger)limit
                                   resolve:(RCTPromiseResolveBlock)resolve
                                    reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvFindNearbyCloudAnchors:latitude longitude:longitude
                radius:radius limit:(int)limit
                completionHandler:^(BOOL success, NSArray *anchors, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                [r setObject:(success && anchors) ? anchors : @[] forKey:@"anchors"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvGetProject:(nonnull NSNumber *)reactTag
                    resolve:(RCTPromiseResolveBlock)resolve
                     reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvGetProject:^(BOOL success, NSString *data, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                if (success && data) [r setObject:data forKey:@"data"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvGetScene:(nonnull NSNumber *)reactTag
                    sceneId:(NSString *)sceneId
                    resolve:(RCTPromiseResolveBlock)resolve
                     reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvGetScene:sceneId
                completionHandler:^(BOOL success, NSString *data, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                if (success && data) [r setObject:data forKey:@"data"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvGetSceneAssets:(nonnull NSNumber *)reactTag
                            sceneId:(NSString *)sceneId
                             resolve:(RCTPromiseResolveBlock)resolve
                              reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvGetSceneAssets:sceneId
                completionHandler:^(BOOL success, NSArray *assets, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                [r setObject:success ? assets : @[] forKey:@"assets"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvAttachAssetToCloudAnchor:(nonnull NSNumber *)reactTag
                                    anchorId:(NSString *)anchorId
                                     fileUrl:(NSString *)fileUrl
                                    fileSize:(double)fileSize
                                        name:(NSString *)name
                                   assetType:(NSString *)assetType
                              externalUserId:(NSString *)externalUserId
                                     resolve:(RCTPromiseResolveBlock)resolve
                                      reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvAttachAssetToCloudAnchor:anchorId fileUrl:fileUrl
                fileSize:(int64_t)fileSize name:name assetType:assetType externalUserId:externalUserId
                completionHandler:^(BOOL success, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvRemoveAssetFromCloudAnchor:(nonnull NSNumber *)reactTag
                                       anchorId:(NSString *)anchorId
                                        assetId:(NSString *)assetId
                                        resolve:(RCTPromiseResolveBlock)resolve
                                         reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvRemoveAssetFromCloudAnchor:anchorId assetId:assetId
                completionHandler:^(BOOL success, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(success) forKey:@"success"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

RCT_EXPORT_METHOD(rvTrackCloudAnchorResolution:(nonnull NSNumber *)reactTag
                                       anchorId:(NSString *)anchorId
                                        success:(BOOL)success
                                     confidence:(double)confidence
                                     matchCount:(NSInteger)matchCount
                                    inlierCount:(NSInteger)inlierCount
                               processingTimeMs:(NSInteger)processingTimeMs
                                       platform:(NSString *)platform
                                 externalUserId:(NSString *)externalUserId
                                        resolve:(RCTPromiseResolveBlock)resolve
                                         reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"}); return;
            }
            [(VRTARSceneNavigator *)view rvTrackCloudAnchorResolution:anchorId success:success
                confidence:confidence matchCount:(int)matchCount inlierCount:(int)inlierCount
                processingTimeMs:(int)processingTimeMs platform:platform externalUserId:externalUserId
                completionHandler:^(BOOL ok, NSString *error) {
                NSMutableDictionary *r = [NSMutableDictionary new];
                [r setObject:@(ok) forKey:@"success"];
                if (error) [r setObject:error forKey:@"error"];
                resolve(r);
            }];
        } @catch (NSException *ex) { resolve(@{@"success": @NO, @"error": ex.reason ?: ex.name}); }
    }];
}

#pragma mark - Scene Semantics API Methods

RCT_EXPORT_METHOD(isSemanticModeSupported:(nonnull NSNumber *)reactTag
                                  resolve:(RCTPromiseResolveBlock)resolve
                                   reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"supported": @NO, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            BOOL supported = [component isSemanticModeSupported];
            resolve(@{@"supported": @(supported)});
        } @catch (NSException *exception) {
            resolve(@{@"supported": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(setSemanticModeEnabled:(nonnull NSNumber *)reactTag
                                 enabled:(BOOL)enabled) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if ([view isKindOfClass:[VRTARSceneNavigator class]]) {
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [component setSemanticModeEnabled:enabled];
        }
    }];
}

RCT_EXPORT_METHOD(getSemanticLabelFractions:(nonnull NSNumber *)reactTag
                                    resolve:(RCTPromiseResolveBlock)resolve
                                     reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            NSDictionary *fractions = [component getSemanticLabelFractions];

            NSMutableDictionary *result = [NSMutableDictionary new];
            [result setObject:@YES forKey:@"success"];
            [result setObject:fractions forKey:@"fractions"];
            resolve(result);
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(getDepthMap:(nonnull NSNumber *)reactTag
                      resolve:(RCTPromiseResolveBlock)resolve
                       reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"error": @"Invalid view type"});
                return;
            }

            NSDictionary *depthMap = [(VRTARSceneNavigator *)view getDepthMap];
            if (!depthMap) {
                resolve(@{@"success": @NO, @"error": @"No depth data in the current frame"});
                return;
            }
            resolve(@{@"success": @YES, @"depthMap": depthMap});
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(getSemanticLabelFraction:(nonnull NSNumber *)reactTag
                                     label:(NSString *)label
                                   resolve:(RCTPromiseResolveBlock)resolve
                                    reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"success": @NO, @"fraction": @0.0, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            float fraction = [component getSemanticLabelFraction:label];

            NSMutableDictionary *result = [NSMutableDictionary new];
            [result setObject:@YES forKey:@"success"];
            [result setObject:@(fraction) forKey:@"fraction"];
            resolve(result);
        } @catch (NSException *exception) {
            resolve(@{@"success": @NO, @"fraction": @0.0, @"error": exception.reason ?: exception.name});
        }
    }];
}

#pragma mark - Monocular Depth Estimation API Methods

RCT_EXPORT_METHOD(setPreferMonocularDepth:(nonnull NSNumber *)reactTag
                                   prefer:(BOOL)prefer) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
        if ([view isKindOfClass:[VRTARSceneNavigator class]]) {
            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            [component setPreferMonocularDepth:prefer];
        }
    }];
}

RCT_EXPORT_METHOD(isPreferMonocularDepth:(nonnull NSNumber *)reactTag
                                 resolve:(RCTPromiseResolveBlock)resolve
                                  reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"preferred": @NO, @"error": @"Invalid view type"});
                return;
            }

            VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;
            BOOL preferred = [component isPreferMonocularDepth];
            resolve(@{@"preferred": @(preferred)});
        } @catch (NSException *exception) {
            resolve(@{@"preferred": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

#pragma mark - Debugging & Validation Methods

RCT_EXPORT_METHOD(isDepthOcclusionSupported:(nonnull NSNumber *)reactTag
                                   resolve:(RCTPromiseResolveBlock)resolve
                                    reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{@"supported": @NO, @"error": @"Invalid view type - component not found or not initialized"});
                return;
            }

            // On iOS, depth occlusion is always supported (via monocular depth or LiDAR)
            resolve(@{@"supported": @YES});
        } @catch (NSException *exception) {
            resolve(@{@"supported": @NO, @"error": exception.reason ?: exception.name});
        }
    }];
}

RCT_EXPORT_METHOD(getGeospatialSetupStatus:(nonnull NSNumber *)reactTag
                                  resolve:(RCTPromiseResolveBlock)resolve
                                   reject:(RCTPromiseRejectBlock)reject) {
    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if (![view isKindOfClass:[VRTARSceneNavigator class]]) {
                resolve(@{
                    @"geospatialSupported": @NO,
                    @"locationServicesAvailable": @NO,
                    @"apiKeyConfigured": @YES,
                    @"error": @"Invalid view type"
                });
                return;
            }

            // On iOS:
            // - Geospatial is supported on iOS 15+
            // - Location services must be enabled by user
            // - No API key configuration needed (uses Apple's location services)
            
            BOOL geospatialSupported = [NSProcessInfo processInfo].operatingSystemVersion.majorVersion >= 15;
            BOOL locationServicesAvailable = [CLLocationManager locationServicesEnabled];
            
            resolve(@{
                @"geospatialSupported": @(geospatialSupported),
                @"locationServicesAvailable": @(locationServicesAvailable),
                @"apiKeyConfigured": @YES  // Always true on iOS
            });
        } @catch (NSException *exception) {
            resolve(@{
                @"geospatialSupported": @NO,
                @"locationServicesAvailable": @NO,
                @"apiKeyConfigured": @YES,
                @"error": exception.reason ?: exception.name
            });
        }
    }];
}

#pragma mark - Cleanup Methods

RCT_EXPORT_METHOD(cleanup:(nonnull NSNumber *)reactTag) {
    // This method is called from componentWillUnmount to ensure proper cleanup
    // of AR resources before the native view is deallocated.

    [self rv_withViewForTag:reactTag block:^(RCTViewRegistry *viewRegistry) {
        @try {
            VRTView *view = (VRTView *)RCTPaperViewOrCurrentView([viewRegistry viewForReactTag:reactTag]);
            if ([view isKindOfClass:[VRTARSceneNavigator class]]) {
                VRTARSceneNavigator *component = (VRTARSceneNavigator *)view;

                // Trigger explicit cleanup to prevent memory leaks
                // This ensures ARSession is paused and GL resources are released
                // even if willMoveToSuperview: is not called (e.g., in Fabric)
                [component cleanupViroResources];

                // Force removal from superview to trigger deallocation
                if (component.superview) {
                    [component removeFromSuperview];
                }

                // Try to manually call invalidate
                [component invalidate];
            }
        } @catch (NSException *exception) {
            NSLog(@"ERROR during cleanup: %@", exception.reason);
        }
    }];
}

@end
