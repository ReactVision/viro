//
//  VRTARSceneNavigator.mm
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

#import <ViroKit/ViroKit.h>
#import <ARKit/ARKit.h>
#import <AVFoundation/AVFoundation.h>
#import <ViroKit/VROARSessioniOS.h>
#import "VRTARSceneNavigator.h"
#import "RVStudioWatermarkState.h"
#import "VRTStudioModule.h"
#import <React/RCTAssert.h>
#import <React/RCTConvert.h>
#import <React/RCTLog.h>
#import "VRTARScene.h"
#import "VRTNotifications.h"
#import <React/RCTRootView.h>
#import <React/RCTUtils.h>
#import "VRTPerfMonitor.h"
#import "VRTMaterialManager.h"
#import <ViroKit/VROGeospatialAnchor.h>
#import <ViroKit/VROSemantics.h>
#import <ViroKit/VROARScene.h>
#import <ViroKit/VROCameraImage.h>
#import <ViroKit/VROARWorldMesh.h>

// Notification name that VRTObjectDetectorView subscribes to in AR mode.
static NSString * const kVROARFrameNotification = @"VROARDetectorFrame";

// Converting a nil NSString through UTF8String into std::string is undefined; map nil to empty.
static inline std::string RVStdString(NSString *value) {
    return value ? std::string([value UTF8String]) : std::string();
}

// Free-tier "Powered by ReactVision Studio" watermark target.
static NSString * const kRVWatermarkURL =
    @"https://www.reactvision.xyz/studio/?utm_source=scenenavigator-banner";

@implementation VRTARSceneNavigator {
    id <VROView> _vroView;
    NSInteger _currentStackPosition;
    RCTBridge *_bridge;
    VROVideoQuality _vroVideoQuality;
    BOOL _hasCleanedUp;
    EAGLContext *_eaglContext;

    // Pending configuration for features that may be set before session is ready
    BOOL _pendingSemanticModeEnabled;
    BOOL _needsSemanticModeApply;
    BOOL _pendingGeospatialModeEnabled;
    BOOL _needsGeospatialModeApply;

    // Monocular depth preference set before the view existed
    BOOL _pendingPreferMonocularDepth;
    BOOL _hasPendingPreferMonocularDepth;

    // World mesh configuration
    BOOL _pendingWorldMeshEnabled;
    BOOL _needsWorldMeshApply;
    VROWorldMeshConfig _worldMeshConfigCpp;

    // depthEnabled: activate depth sensing without occlusion rendering
    BOOL _depthEnabled;

    // AR frame distribution for ViroObjectDetector (useARSession mode).
    CADisplayLink *_detectorLink;
    // Bodies went out in the last event, so an empty one is due once they leave.
    BOOL _sentBodies;

    // Free-tier watermark overlay; visibility driven by RVStudioWatermarkState,
    // laid out manually in layoutSubviews.
    UIView *_watermarkView;
    UILabel *_watermarkLabel;
}

- (instancetype)initWithBridge:(RCTBridge *)bridge {
    self = [super initWithBridge:bridge];
    if (self) {
        [self setFrame:CGRectMake(0, 0,
                                  [[UIScreen mainScreen] bounds].size.width,
                                  [[UIScreen mainScreen] bounds].size.height)];
        self.currentViews = [[NSMutableArray alloc] init];
        _currentStackPosition = -1;

        _bridge = bridge;
        _autofocus = YES;
        _vroVideoQuality = VROVideoQuality::High;
        _numberOfTrackedImages = 0; // disable this
        _hdrEnabled = YES;
        _pbrEnabled = YES;
        _bloomEnabled = YES;
        _shadowsEnabled = YES;
        _multisamplingEnabled = NO;
        _depthEnabled = NO;
    }
    return self;
}

- (void)setAutofocus:(BOOL)autofocus {
    _autofocus = autofocus;
    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
        arSession->setAutofocus(_autofocus);
    }
}

- (void)setVideoQuality:(NSString *)videoQuality {
    _videoQuality = videoQuality;
    // [nil caseInsensitiveCompare:] returns NSOrderedSame, so nil must be excluded explicitly.
    if (videoQuality != nil && [videoQuality caseInsensitiveCompare:@"Low"] == NSOrderedSame) {
        _vroVideoQuality = VROVideoQuality::Low;
    } else {
        _vroVideoQuality = VROVideoQuality::High;
    }
    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
        arSession->setVideoQuality(_vroVideoQuality);
    }
}

/*
 ARKit fails quietly when the camera is denied or the device cannot track: the view stays
 black and JS hears nothing. Report both as onARSessionError, with the error names Android
 uses, and ask for the camera first when nobody has yet.
 */
- (void)checkARSessionCanStart {
    if (![ARWorldTrackingConfiguration isSupported]) {
        [self emitARSessionError:@"AR_NOT_SUPPORTED"
                         message:@"This device does not support ARKit world tracking."];
        return;
    }
    AVAuthorizationStatus status = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo];
    if (status == AVAuthorizationStatusDenied || status == AVAuthorizationStatusRestricted) {
        [self emitARSessionError:@"CAMERA_PERMISSIONS_NOT_GRANTED"
                         message:@"Camera access is denied or restricted for this app."];
    } else if (status == AVAuthorizationStatusNotDetermined) {
        __weak VRTARSceneNavigator *weakSelf = self;
        [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL granted) {
            if (granted) {
                return;
            }
            dispatch_async(dispatch_get_main_queue(), ^{
                [weakSelf emitARSessionError:@"CAMERA_PERMISSIONS_NOT_GRANTED"
                                     message:@"Camera access was not granted."];
            });
        }];
    }
}

- (void)emitARSessionError:(NSString *)error message:(NSString *)message {
    if (self.onARSessionError) {
        self.onARSessionError(@{ @"error" : error, @"message" : message ?: @"" });
    }
}

- (void)didSetProps:(NSArray<NSString *> *)changedProps {
    // if we haven't created the VROView, then create it now that
    // all the props have been set.
    if (!_vroView) {
        VROWorldAlignment worldAlignment = VROWorldAlignment::Gravity;
        if (_worldAlignment) {
            if ([_worldAlignment caseInsensitiveCompare:@"Gravity"] == NSOrderedSame) {
                worldAlignment = VROWorldAlignment::Gravity;
            } else if ([_worldAlignment caseInsensitiveCompare:@"GravityAndHeading"] == NSOrderedSame) {
                worldAlignment = VROWorldAlignment::GravityAndHeading;
            } else if ([_worldAlignment caseInsensitiveCompare:@"Camera"] == NSOrderedSame) {
                worldAlignment = VROWorldAlignment::Camera;
            }
        }
        
        _eaglContext = [[EAGLContext alloc] initWithAPI:kEAGLRenderingAPIOpenGLES3];

        VRORendererConfiguration config;
        config.enableHDR = _hdrEnabled;
        config.enablePBR = _pbrEnabled;
        config.enableBloom = _bloomEnabled;
        config.enableShadows = _shadowsEnabled;
        config.enableMultisampling = _multisamplingEnabled;
        
        _vroView = [[VROViewAR alloc] initWithFrame:CGRectMake(0, 0,
                                                               [[UIScreen mainScreen] bounds].size.width,
                                                               [[UIScreen mainScreen] bounds].size.height)
                                             config:config
                                            context:_eaglContext
                                     worldAlignment:worldAlignment];

        if (_currentScene != nil) {
            [_currentScene setView:_vroView];
        }

        VROViewAR *viewAR = (VROViewAR *) _vroView;
        [viewAR setAutoresizingMask:UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight];
        _vroView.renderDelegate = self;
        
        [self addSubview:(UIView *)_vroView];

        // Added after _vroView so it layers above the AR surface.
        [self setupWatermarkOverlay];

        [self checkARSessionCanStart];

        [(VRTPerfMonitor *)[_bridge moduleForClass:[VRTPerfMonitor class]] setView:_vroView];

        // set the scene if it was set before this view was created (not likely)
        if (_currentScene) {
            [_vroView setSceneController:[_currentScene sceneController]];
        }

        std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
        arSession->setAutofocus(_autofocus);
        arSession->setVideoQuality(_vroVideoQuality);
        arSession->setNumberOfTrackedImages(_numberOfTrackedImages);

        // Apply initial occlusion mode (considers both occlusionMode and depthEnabled)
        {
            VROOcclusionMode mode = [self computeEffectiveOcclusionMode];
            if (mode != VROOcclusionMode::Disabled || _occlusionMode != nil || _depthEnabled) {
                arSession->setOcclusionMode(mode);
            }
        }

        // Depth for recording is asked for now, before any recording starts, since it
        // reconfigures the AR session
        if (_depthCaptureEnabled) {
            arSession->setDepthCaptureEnabled(true);
        }

        // Apply initial depth debug setting if set
        if (_depthDebugEnabled) {
            [viewAR setDepthDebugEnabled:_depthDebugEnabled opacity:0.7f];
        }

        // Apply initial monocular depth scale if set
        if (_monocularDepthScale != 0.0f && _monocularDepthScale != 1.0f) {
            [viewAR setMonocularDepthScale:_monocularDepthScale];
        }

        if (_monocularDepthTargetFPS > 0) {
            [viewAR setMonocularDepthTargetFPS:_monocularDepthTargetFPS];
        }

        if (_hasPendingPreferMonocularDepth) {
            [viewAR setPreferMonocularDepth:_pendingPreferMonocularDepth];
            _hasPendingPreferMonocularDepth = NO;
        }

        // Apply front camera setting if enabled before view was ready
        if (_frontCameraEnabled) {
            [viewAR setFrontCameraEnabled:YES];
        }

        if (_bodyTrackingEnabled) {
            [self applyBodyTracking];
        }

        [viewAR setPreferredFrameRate:_maxFrameRate];

        // Apply initial semantic debug setting if set
        if (_semanticDebugEnabled) {
            [viewAR setSemanticDebugEnabled:_semanticDebugEnabled];
        }

        // Apply cloud anchor provider if it was set before view was ready
        if (_cloudAnchorProvider) {
            [self setCloudAnchorProvider:_cloudAnchorProvider];
        }

        // Apply geospatial anchor provider if it was set before view was ready
        if (_geospatialAnchorProvider) {
            [self setGeospatialAnchorProvider:_geospatialAnchorProvider];
        }

        // Apply pending semantic mode if set before view was ready
        if (_needsSemanticModeApply) {
            [self applySemanticModeEnabled];
            _needsSemanticModeApply = NO;
        }

        // Apply pending geospatial mode if set before view was ready
        if (_needsGeospatialModeApply) {
            [self applyGeospatialModeEnabled];
            _needsGeospatialModeApply = NO;
        }

        // Start the AR frame distribution link for ViroObjectDetector (useARSession mode).
        // Must be called here (after _vroView and ARSession are ready) rather than in
        // setupRendererWithDriver: which VROViewAR does not call on the render delegate.
        [self _startDetectorLink];
    }
}

- (UIView *)rootVROView {
    return (UIView *)_vroView;
}

#pragma mark - Free-tier watermark

- (void)setupWatermarkOverlay {
    if (_watermarkView) {
        [self bringSubviewToFront:_watermarkView];
        return;
    }

    UIView *pill = [[UIView alloc] init];
    pill.backgroundColor = [UIColor colorWithWhite:0.0 alpha:0.6];
    pill.userInteractionEnabled = YES;

    UILabel *label = [[UILabel alloc] init];
    label.text = @"Powered by ReactVision Studio";
    label.textColor = [UIColor whiteColor];
    label.font = [UIFont systemFontOfSize:12 weight:UIFontWeightMedium];
    label.textAlignment = NSTextAlignmentCenter;
    [pill addSubview:label];

    UITapGestureRecognizer *tap =
        [[UITapGestureRecognizer alloc] initWithTarget:self action:@selector(_watermarkTapped)];
    [pill addGestureRecognizer:tap];

    [self addSubview:pill];
    _watermarkView = pill;
    _watermarkLabel = label;

    [self _updateWatermarkVisibility:nil];
    [self setNeedsLayout];

    [[NSNotificationCenter defaultCenter] addObserver:self
                                             selector:@selector(_updateWatermarkVisibility:)
                                                 name:RVStudioWatermarkDidChangeNotification
                                               object:nil];
}

// Manual layout: RN sets frames directly (Yoga), so Auto Layout on this native
// subview never runs. Full-width bar pinned to the bottom; text centred.
- (void)layoutSubviews {
    [super layoutSubviews];
    if (!_watermarkView || !_watermarkLabel) {
        return;
    }
    const CGFloat padY = 6.0, bottomMargin = 16.0;
    CGSize textSize = [_watermarkLabel.text sizeWithAttributes:@{ NSFontAttributeName: _watermarkLabel.font }];
    CGFloat labelH = ceil(textSize.height);
    CGFloat barW = self.bounds.size.width;
    CGFloat barH = labelH + padY * 2;
    CGFloat y = self.bounds.size.height - self.safeAreaInsets.bottom - bottomMargin - barH;
    _watermarkView.frame = CGRectMake(0, y, barW, barH);
    _watermarkLabel.frame = CGRectMake(0, padY, barW, labelH);
}

- (void)_updateWatermarkVisibility:(NSNotification *)note {
    BOOL show = [RVStudioWatermarkState sharedState].freeTier;
    dispatch_async(dispatch_get_main_queue(), ^{
        self->_watermarkView.hidden = !show;
        if (show) {
            [self bringSubviewToFront:self->_watermarkView];
        }
    });
}

- (void)_watermarkTapped {
    NSURL *url = [NSURL URLWithString:kRVWatermarkURL];
    if (url) {
        [[UIApplication sharedApplication] openURL:url options:@{} completionHandler:nil];
    }
}

//VROComponent overrides...
- (void)insertReactSubview:(UIView *)subview atIndex:(NSInteger)atIndex {
    VRT_RETURN_IF_NIL_SUBVIEW(subview, atIndex);
    RCTAssert([subview isKindOfClass:[VRTARScene class]], @"VRTARNavigator only accepts VRTARScene subviews");
    [super insertReactSubview:subview atIndex:atIndex];
    
    VRTARScene *sceneView = (VRTARScene *)subview;
    
    [sceneView setView:_vroView];
    [self.currentViews insertObject:sceneView atIndex:atIndex];
    
    if (self.currentSceneIndex == atIndex){
        [self setSceneView:sceneView];
    }
}

-(void)setCurrentSceneIndex:(NSInteger)index {
    int currentViewsLength = (int)[_currentViews count];
    _currentSceneIndex = index;
    
    if (_currentSceneIndex < 0 || _currentSceneIndex > (currentViewsLength - 1)){
        // setCurrentSceneTag may be set before insertReactSubView class.
        // In this case, just return.
        return;
    }

    VRTScene *sceneView = [_currentViews objectAtIndex:index];
    [self setSceneView:sceneView];
}

- (void)removeReactSubview:(UIView *)subview {
    VRTARScene *sceneView = (VRTARScene *)subview;
    [self.currentViews removeObject:sceneView];
    [super removeReactSubview:subview];
}

- (NSArray *)reactSubviews {
    return self.currentViews;
}

- (UIView *)reactSuperview {
    return nil;
}

#pragma mark - VRORenderDelegate methods

- (void)setupRendererWithDriver:(std::shared_ptr<VRODriver>)driver {
    // VROViewAR does not call this on the render delegate — startup moved to didSetProps:.
}

#pragma mark - AR frame distribution (ViroObjectDetector useARSession support)

- (void)_startDetectorLink {
    if (_detectorLink) return;
    _detectorLink = [CADisplayLink displayLinkWithTarget:self
                                               selector:@selector(_detectorTick:)];
    // 30 fps cap — VRTObjectDetectorView throttles to its own maxFPS.
    _detectorLink.preferredFramesPerSecond = 30;
    [_detectorLink addToRunLoop:[NSRunLoop mainRunLoop]
                        forMode:NSRunLoopCommonModes];
}

- (void)_stopDetectorLink {
    [_detectorLink invalidate];
    _detectorLink = nil;
}

- (void)_detectorTick:(CADisplayLink *)link {
    if (!_vroView) return;

    [self sendBodies];

    VROViewAR *viewAR = (VROViewAR *)_vroView;
    std::shared_ptr<VROARSession> session = [viewAR getARSession];
    if (!session) return;

    // Use static_pointer_cast instead of dynamic_pointer_cast.
    // ViroKit may be compiled with -fno-rtti, which makes dynamic_pointer_cast
    // always return nullptr. On iOS with ARKit available the session is always
    // VROARSessioniOS, so the static cast is safe.
    std::shared_ptr<VROARSessioniOS> sessioniOS =
        std::static_pointer_cast<VROARSessioniOS>(session);

    ARSession *nativeSession = sessioniOS->getARSession();
    if (!nativeSession || !nativeSession.currentFrame) return;

    static dispatch_once_t firstFire;
    dispatch_once(&firstFire, ^{
        NSLog(@"[ViroObjDet] _detectorTick firing — ARSession ready");
    });

    [[NSNotificationCenter defaultCenter]
        postNotificationName:kVROARFrameNotification
                      object:nil
                    userInfo:@{@"session": nativeSession,
                               @"viewport": [NSValue valueWithCGSize:viewAR.bounds.size],
                               @"zoom": @(sessioniOS->getCameraZoom())}];
}

- (void)startVideoRecording:(NSString *)fileName
           saveToCameraRoll:(BOOL)saveToCameraRoll
                    onError:(RCTResponseSenderBlock)onError {
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    void (^errorBlock)(NSInteger) = ^(NSInteger errorCode) {
        onError(@[@(errorCode)]);
    };

    // The UIView overlay isn't captured by the GL recorder, so bake the mark
    // into the encoded video.
    if ([RVStudioWatermarkState sharedState].freeTier) {
        CGSize viewSize = self.bounds.size;
        UIImage *mark = [self watermarkBarOfWidth:viewSize.width fontSize:12.0];
        // Frame is in view points, full-width just above the bottom.
        CGRect frame = CGRectMake(0,
                                  viewSize.height - mark.size.height - 24.0,
                                  mark.size.width, mark.size.height);
        [viewAR startVideoRecording:fileName
                      withWatermark:mark
                          withFrame:frame
                   saveToCameraRoll:saveToCameraRoll
                         errorBlock:errorBlock];
    } else {
        [viewAR startVideoRecording:fileName
                   saveToCameraRoll:saveToCameraRoll
                         errorBlock:errorBlock];
    }
}

// Full-width watermark bar of the given width with centred text. Larger fonts
// (for screenshots) stay legible; vertical padding scales off the 12pt baseline.
- (UIImage *)watermarkBarOfWidth:(CGFloat)width fontSize:(CGFloat)fontSize {
    NSString *text = @"Powered by ReactVision Studio";
    UIFont *font = [UIFont systemFontOfSize:fontSize weight:UIFontWeightMedium];
    NSMutableParagraphStyle *para = [NSMutableParagraphStyle new];
    para.alignment = NSTextAlignmentCenter;
    NSDictionary *attrs = @{ NSFontAttributeName: font,
                             NSForegroundColorAttributeName: [UIColor whiteColor],
                             NSParagraphStyleAttributeName: para };
    CGFloat padY = 6.0 * (fontSize / 12.0);
    CGFloat labelH = ceil([text sizeWithAttributes:attrs].height);
    CGSize size = CGSizeMake(width, labelH + padY * 2);

    UIGraphicsImageRenderer *renderer =
        [[UIGraphicsImageRenderer alloc] initWithSize:size];
    return [renderer imageWithActions:^(UIGraphicsImageRendererContext *ctx) {
        [[UIColor colorWithWhite:0.0 alpha:0.6] setFill];
        UIRectFill(CGRectMake(0, 0, size.width, size.height));
        [text drawInRect:CGRectMake(0, padY, size.width, labelH) withAttributes:attrs];
    }];
}

- (UIImage *)imageByWatermarking:(UIImage *)source {
    CGSize imgSize = source.size;
    CGFloat fontSize = MAX(14.0, imgSize.width * 0.030);
    UIImage *bar = [self watermarkBarOfWidth:imgSize.width fontSize:fontSize];

    UIGraphicsImageRendererFormat *fmt = [UIGraphicsImageRendererFormat defaultFormat];
    fmt.scale = source.scale;
    fmt.opaque = YES;
    UIGraphicsImageRenderer *renderer =
        [[UIGraphicsImageRenderer alloc] initWithSize:imgSize format:fmt];
    return [renderer imageWithActions:^(UIGraphicsImageRendererContext *ctx) {
        [source drawInRect:CGRectMake(0, 0, imgSize.width, imgSize.height)];
        CGFloat margin = imgSize.width * 0.04;
        CGRect barRect = CGRectMake(0,
                                    imgSize.height - bar.size.height - margin,
                                    bar.size.width, bar.size.height);
        [bar drawInRect:barRect];
    }];
}

- (void)stopVideoRecordingWithHandler:(VROViewWriteMediaFinishBlock)completionHandler {
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    [viewAR stopVideoRecordingWithHandler:completionHandler];
}

- (void)takeScreenshot:(NSString *)fileName
      saveToCameraRoll:(BOOL)saveToCameraRoll
     completionHandler:(VROViewWriteMediaFinishBlock)completionHandler {
    VROViewAR *viewAR = (VROViewAR *) _vroView;

    if (![RVStudioWatermarkState sharedState].freeTier) {
        [viewAR takeScreenshot:fileName saveToCameraRoll:saveToCameraRoll withCompletionHandler:completionHandler];
        return;
    }

    // The core screenshot has no withWatermark: path, so capture to a file only
    // (saveToCameraRoll:NO), burn the mark in, then save that to the camera roll
    // ourselves. Otherwise the core writes an unmarked copy.
    [viewAR takeScreenshot:fileName saveToCameraRoll:NO withCompletionHandler:
        ^(BOOL success, NSURL *filePath, NSURL *gifPath, NSInteger errorCode) {
            UIImage *shot = (success && filePath) ? [UIImage imageWithContentsOfFile:filePath.path] : nil;
            if (shot == nil) {
                completionHandler(success, filePath, gifPath, errorCode);
                return;
            }
            UIImage *marked = [self imageByWatermarking:shot];
            NSData *jpeg = UIImageJPEGRepresentation(marked, 1.0);
            [jpeg writeToURL:filePath atomically:YES];
            if (saveToCameraRoll) {
                UIImageWriteToSavedPhotosAlbum(marked, nil, nil, nil);
            }
            completionHandler(YES, filePath, gifPath, errorCode);
        }];
}

- (void)setSceneView:(VRTScene *)sceneView {
    if (_currentScene == sceneView) {
        return;
    }

    if (_vroView) {
        if (_currentScene == nil) {
            [_vroView setSceneController:[sceneView sceneController]];
        } else {
            [_vroView setSceneController:[sceneView sceneController] duration:1 timingFunction:VROTimingFunctionType::EaseIn];
        }
    }

    _currentScene = sceneView;

    // Apply pending world mesh configuration if set before scene was ready
    if (_needsWorldMeshApply) {
        [self applyWorldMeshEnabled];
    }
}

- (void)willMoveToSuperview:(UIView *)newSuperview {
    if (newSuperview == nil) {
        // View is being removed
        [self cleanupViroResources];

        // Critical: Clear pointer interactions to prevent crashes
        @try {
            self.interactions = @[];
        } @catch (NSException *exception) {
            NSLog(@"Error clearing interactions: %@", exception.reason);
        }
    } else {
        // View is being added - reset cleanup flag for potential reuse (Paper architecture)
        _hasCleanedUp = NO;
    }
    [super willMoveToSuperview:newSuperview];
}

- (void)cleanupViroResources {
    // Only cleanup once per instance
    if (_hasCleanedUp) {
        return;
    }
    _hasCleanedUp = YES;

    [[NSNotificationCenter defaultCenter] removeObserver:self
                                                    name:RVStudioWatermarkDidChangeNotification
                                                  object:nil];
    _watermarkView = nil;
    _watermarkLabel = nil;

    // Verification log: if this does NOT appear when leaving the AR screen, the navigator
    // (and the VROViewAR it owns) is being retained and deleteGL never runs → GPU stays.
    NSLog(@"[Viro] cleanupViroResources ran (releasing AR view + GPU resources)");

    // CRITICAL: Clear currentViews to break retain cycle
    if (_currentViews) {
        [_currentViews removeAllObjects];
        _currentViews = nil;
    }

    // Clear event blocks
    _onExitViro = nil;
    _onWorldMeshUpdated = nil;
    _onBodyTracking = nil;
    _sentBodies = NO;

    // Clear current scene
    _currentScene = nil;

    // Clear bridge reference (was strong, creating cycle)
    if (_bridge) {
        VRTMaterialManager *materialManager = [_bridge moduleForClass:[VRTMaterialManager class]];
        [materialManager clearAllMaterials];
        [(VRTPerfMonitor *)[_bridge moduleForClass:[VRTPerfMonitor class]] forgetView:_vroView];
        _bridge = nil;
    }

    [self parentDidDisappear];

    // Clear render delegate to break potential cycles
    if (_vroView) {
        _vroView.renderDelegate = nil;
    }

    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *)_vroView;

        // First pause the AR session
        [viewAR setPaused:YES];

        // Terminate AR session explicitly - synchronous cleanup for Fabric
        @try {
            std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
            if (arSession) {
                arSession->pause();

                // Synchronous cleanup to prevent race conditions in Fabric
                @try {
                    [viewAR deleteGL];
                } @catch (NSException *exception) {
                    NSLog(@"Error during AR view cleanup: %@", exception.reason);
                }
            } else {
                [viewAR deleteGL];
            }
        } @catch (NSException *exception) {
            NSLog(@"Error terminating AR session: %@", exception.reason);
            // Still try to delete GL resources
            @try {
                [viewAR deleteGL];
            } @catch (NSException *innerException) {
                NSLog(@"Error during AR view cleanup: %@", innerException.reason);
            }
        }

        // Remove the view from hierarchy before clearing reference
        [(UIView *)_vroView removeFromSuperview];

        // Clear the view reference to prevent dangling pointer
        _vroView = nil;
    }
    [self _stopDetectorLink];

    // Destroy the EAGLContext to release GPU resources
    // This must happen after deleteGL since GL operations require a valid context
    if (_eaglContext) {
        // Clear the current context if it's ours
        if ([EAGLContext currentContext] == _eaglContext) {
            [EAGLContext setCurrentContext:nil];
        }
        _eaglContext = nil;
    }
}

- (void)removeFromSuperview{
    // Fabric may call removeFromSuperview after willMoveToSuperview
    // So we need to handle cleanup in both places
    [self cleanupViroResources];
    
    // Clear any remaining pointer interactions before calling super
    @try {
        self.interactions = @[];
        
        // Also clear any gesture recognizers that might cause issues
        for (UIGestureRecognizer *gesture in self.gestureRecognizers) {
            [self removeGestureRecognizer:gesture];
        }
    } @catch (NSException *exception) {
        NSLog(@"Error clearing interactions/gestures: %@", exception.reason);
    }
    
    [super removeFromSuperview];
}

- (void)dealloc {
    // Final safety net for cleanup
    [self cleanupViroResources];
}

#pragma mark - Fabric Compatibility

- (void)prepareForRecycle {
    // Called by Fabric architecture before reusing the view
    // We must clean up all resources here to prevent memory leaks
    [self cleanupViroResources];

    // Reset state flags for potential reuse
    _hasCleanedUp = NO;

    [super prepareForRecycle];
}

- (void)setNumberOfTrackedImages:(NSInteger)numberOfTrackedImages {
    _numberOfTrackedImages = numberOfTrackedImages;
    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
        arSession->setNumberOfTrackedImages(numberOfTrackedImages);
    }
}

- (void)setHdrEnabled:(BOOL)hdrEnabled {
    _hdrEnabled = hdrEnabled;
    if (_vroView) {
        [_vroView setHDREnabled:hdrEnabled];
    }
}

- (void)setPbrEnabled:(BOOL)pbrEnabled {
    _pbrEnabled = pbrEnabled;
    if (_vroView) {
        [_vroView setPBREnabled:pbrEnabled];
    }
}

- (void)setBloomEnabled:(BOOL)bloomEnabled {
    _bloomEnabled = bloomEnabled;
    if (_vroView) {
        [_vroView setBloomEnabled:bloomEnabled];
    }
}

- (void)setShadowsEnabled:(BOOL)shadowsEnabled {
    _shadowsEnabled = shadowsEnabled;
    if (_vroView) {
        [_vroView setShadowsEnabled:shadowsEnabled];
    }
}

- (void)setMultisamplingEnabled:(BOOL)multisamplingEnabled {
    _multisamplingEnabled = multisamplingEnabled;
}

- (VROOcclusionMode)computeEffectiveOcclusionMode {
    // Explicit occlusionMode prop always takes precedence.
    // Guard against nil: in ObjC [nil caseInsensitiveCompare:] returns 0 == NSOrderedSame,
    // which would incorrectly match "depthBased" when the prop is not set.
    if (_occlusionMode != nil && [_occlusionMode caseInsensitiveCompare:@"depthBased"] == NSOrderedSame)
        return VROOcclusionMode::DepthBased;
    if (_occlusionMode != nil && [_occlusionMode caseInsensitiveCompare:@"peopleOnly"] == NSOrderedSame)
        return VROOcclusionMode::PeopleOnly;
    // depthEnabled activates depth sensing without occlusion rendering
    if (_depthEnabled)
        return VROOcclusionMode::DepthOnly;
    return VROOcclusionMode::Disabled;
}

- (void)setOcclusionMode:(NSString *)occlusionMode {
    _occlusionMode = occlusionMode;
    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
        if (arSession) {
            arSession->setOcclusionMode([self computeEffectiveOcclusionMode]);
        }
    }
}

- (void)setDepthEnabled:(BOOL)depthEnabled {
    _depthEnabled = depthEnabled;
    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
        if (arSession) {
            arSession->setOcclusionMode([self computeEffectiveOcclusionMode]);
        }
    }
}

- (void)setDepthCaptureEnabled:(BOOL)depthCaptureEnabled {
    _depthCaptureEnabled = depthCaptureEnabled;
    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
        if (arSession) {
            arSession->setDepthCaptureEnabled(depthCaptureEnabled);
        }
    }
}

- (void)setDepthDebugEnabled:(BOOL)depthDebugEnabled {
    _depthDebugEnabled = depthDebugEnabled;
    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        [viewAR setDepthDebugEnabled:depthDebugEnabled opacity:0.7f];
    }
}

- (void)setSemanticDebugEnabled:(BOOL)semanticDebugEnabled {
    _semanticDebugEnabled = semanticDebugEnabled;
    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        [viewAR setSemanticDebugEnabled:semanticDebugEnabled];
    }
}

- (void)setSemanticConfidenceThreshold:(float)threshold {
    _semanticConfidenceThreshold = threshold;
    // iOS: ARKit semantic segmentation is temporally smoothed by the OS; no-op here.
}

/*
 Unproject the given screen coordinates into world coordinates. The given screen coordinate vector must
 contain a Z element in the range [0,1], where 0 is the near clipping plane and 1 the far clipping plane.
 */
-(VROVector3f) unprojectPoint:(VROVector3f)point {
    if(_vroView == nil || _vroView.renderer == nil) {
        RCTLogError(@"Unable to unproject. Renderer not intialized");
    }
    
    VROVector3f unprojectedPoint = [_vroView unprojectPoint:point];
    return unprojectedPoint;
}

// Project the given world coordinates into screen coordinates.
-(VROVector3f) projectPoint:(VROVector3f)point {
    if(_vroView == nil || _vroView.renderer == nil) {
        RCTLogError(@"Unable to unproject. Renderer not intialized");
    }
    
    VROVector3f projectedPoint = [_vroView projectPoint:point];
    return projectedPoint;
}

#pragma mark - Cloud Anchor Helpers

/**
 * Improvement 2: split "message|StateString" encoded by the C++ layer
 * (encodeError in VROCloudAnchorProviderReactVision.mm) into separate components.
 * Falls back to [raw, "ErrorInternal"] when the separator is absent (ARCore path).
 */
static void splitErrorState(NSString *raw, NSString * __autoreleasing *outMsg, NSString * __autoreleasing *outState) {
    NSRange sep = [raw rangeOfString:@"|" options:NSBackwardsSearch];
    if (sep.location != NSNotFound) {
        *outMsg   = [raw substringToIndex:sep.location];
        *outState = [raw substringFromIndex:sep.location + 1];
    } else {
        *outMsg   = raw;
        *outState = @"ErrorInternal";
    }
}

// WS-C: mirrors rvMatrixToCsv() (virocore, VROARSessioniOS.cpp) so a resolved
// anchor's transform can be threaded into loadWorldMeshFromFile().
static NSString *rvMatrixToCsv(const VROMatrix4f &m) {
    const float *a = m.getArray();
    NSMutableString *csv = [NSMutableString stringWithCapacity:16 * 12];
    for (int i = 0; i < 16; i++) {
        [csv appendFormat:i == 0 ? @"%g" : @",%g", a[i]];
    }
    return csv;
}

#pragma mark - Cloud Anchor Methods

- (void)setCloudAnchorProvider:(NSString *)cloudAnchorProvider {
    _cloudAnchorProvider = cloudAnchorProvider;

    RCTLogInfo(@"[ViroAR] Setting cloud anchor provider: %@", cloudAnchorProvider ?: @"none");

    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
        if (arSession) {
            if (cloudAnchorProvider != nil && [cloudAnchorProvider caseInsensitiveCompare:@"arcore"] == NSOrderedSame) {
                arSession->setCloudAnchorProvider(VROCloudAnchorProvider::ARCore);
                RCTLogInfo(@"[ViroAR] ARCore Cloud Anchors provider enabled");

                // Check if API key is configured
                NSString *apiKey = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"GARAPIKey"];
                if (apiKey && apiKey.length > 0) {
                    RCTLogInfo(@"[ViroAR] GARAPIKey found in Info.plist (length: %lu)", (unsigned long)apiKey.length);
                } else {
                    RCTLogWarn(@"[ViroAR] WARNING: GARAPIKey not found in Info.plist. Cloud anchors will not work!");
                }
            } else if (cloudAnchorProvider != nil && [cloudAnchorProvider caseInsensitiveCompare:@"reactvision"] == NSOrderedSame) {
                arSession->setCloudAnchorProvider(VROCloudAnchorProvider::ReactVision);
                RCTLogInfo(@"[ViroAR] ReactVision Cloud Anchors provider enabled");

                // A Studio session stands in for both manifest keys; the project
                // then comes from rvSetCloudAnchorProject.
                if (!VRTStudioHasSession()) {
                    NSString *rvApiKey = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"RVApiKey"];
                    NSString *rvProjectId = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"RVProjectId"];
                    if (!rvApiKey || rvApiKey.length == 0) {
                        RCTLogWarn(@"[ViroAR] WARNING: RVApiKey not found in Info.plist. ReactVision cloud anchors will not work!");
                    }
                    if (!rvProjectId || rvProjectId.length == 0) {
                        RCTLogWarn(@"[ViroAR] WARNING: RVProjectId not found in Info.plist. ReactVision cloud anchors will not work!");
                    }
                }
            } else {
                arSession->setCloudAnchorProvider(VROCloudAnchorProvider::None);
                RCTLogInfo(@"[ViroAR] Cloud Anchors disabled");
            }
        } else {
            RCTLogWarn(@"[ViroAR] AR session not available, cannot set cloud anchor provider");
        }
    } else {
        RCTLogInfo(@"[ViroAR] VROView not ready yet, cloud anchor provider will be set later");
    }
}

- (void)hostCloudAnchor:(NSString *)anchorId
                ttlDays:(NSInteger)ttlDays
      completionHandler:(CloudAnchorHostCompletionHandler)completionHandler {
    if (!_vroView) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR view not initialized", @"ErrorInternal");
        }
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR session not available", @"ErrorInternal");
        }
        return;
    }

    // Find the anchor by ID
    std::string anchorIdStr = RVStdString(anchorId);
    std::shared_ptr<VROARAnchor> anchor = nullptr;

    // Search through frame anchors
    std::unique_ptr<VROARFrame> &frame = arSession->getLastFrame();
    if (frame) {
        const std::vector<std::shared_ptr<VROARAnchor>> &anchors = frame->getAnchors();
        for (const auto &a : anchors) {
            if (a->getId() == anchorIdStr) {
                anchor = a;
                break;
            }
        }
    }

    if (!anchor) {
        if (completionHandler) {
            completionHandler(NO, nil, @"Anchor not found in session", @"ErrorCloudIdNotFound");
        }
        return;
    }

    // Host the anchor with TTL
    arSession->hostCloudAnchor(anchor,
        (int)ttlDays,
        [completionHandler](std::shared_ptr<VROARAnchor> hostedAnchor) {
            // Success callback
            if (completionHandler) {
                NSString *cloudId = [NSString stringWithUTF8String:hostedAnchor->getCloudAnchorId().c_str()];
                completionHandler(YES, cloudId, nil, @"Success");
            }
        },
        [completionHandler](std::string error) {
            // Failure callback — Improvement 2: parse encoded "|StateString"
            if (completionHandler) {
                NSString *raw = [NSString stringWithUTF8String:error.c_str()];
                NSString *msg, *state;
                splitErrorState(raw, &msg, &state);
                completionHandler(NO, nil, msg, state);
            }
        }
    );
}

- (void)startRecording:(NSString *)outputDir
               options:(NSDictionary *)options
      completionHandler:(RecordingStartCompletionHandler)completionHandler {
    if (!_vroView) {
        if (completionHandler) {
            completionHandler(NO, @"AR view not initialized");
        }
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) {
            completionHandler(NO, @"AR session not available");
        }
        return;
    }

    if (!outputDir) {
        if (completionHandler) {
            completionHandler(NO, @"Recording output directory is required");
        }
        return;
    }

    VROARRecordingConfig config;
    config.outputDir = RVStdString(outputDir);
    config.depth = [options[@"depth"] boolValue];
    if ([options[@"maxExposure"] isKindOfClass:[NSNumber class]]) {
        config.maxExposureSeconds = [options[@"maxExposure"] doubleValue];
    }
    config.torch = [options[@"torch"] boolValue];
    config.hevc = [options[@"codec"] isKindOfClass:[NSString class]] && [options[@"codec"] isEqualToString:@"hevc"];
    if ([options[@"bitrate"] isKindOfClass:[NSNumber class]]) {
        config.bitrate = [options[@"bitrate"] intValue];
    }
    config.stills = [options[@"stills"] boolValue];

    arSession->startRecording(config,
        [completionHandler] {
            if (completionHandler) {
                completionHandler(YES, nil);
            }
        },
        [completionHandler](std::string error) {
            if (completionHandler) {
                NSString *errorStr = [NSString stringWithUTF8String:error.c_str()];
                completionHandler(NO, errorStr);
            }
        }
    );
}

static NSDictionary *rvRecordingResultDictionary(const VROARRecordingResult &result) {
    NSMutableDictionary *dictionary = [NSMutableDictionary new];
    dictionary[@"success"] = @(result.success);
    if (!result.error.empty()) {
        dictionary[@"error"] = [NSString stringWithUTF8String:result.error.c_str()] ?: @"Unknown error";
    }
    dictionary[@"durationSec"] = @(result.durationSec);
    dictionary[@"frames"] = @(result.frames);
    dictionary[@"depthFrames"] = @(result.depthFrames);
    dictionary[@"gpsFixes"] = @(result.gpsFixes);
    dictionary[@"stills"] = @(result.stills);
    if (result.bytes >= 0) {
        dictionary[@"bytes"] = @(result.bytes);
    }
    return dictionary;
}

// Kept past the navigator's teardown, which only pauses the session, until the stop or the next start.
static NSNumber *sRecordingTag;
static std::shared_ptr<VROARSession> sRecordingSession;

- (void)rememberRecordingForTag:(NSNumber *)reactTag {
    std::shared_ptr<VROARSession> arSession = _vroView ? [(VROViewAR *)_vroView getARSession] : nullptr;
    @synchronized ([VRTARSceneNavigator class]) {
        sRecordingTag = arSession ? reactTag : nil;
        sRecordingSession = arSession;
    }
}

// Nil forgets any.
+ (void)forgetRecordingForTag:(NSNumber *)reactTag {
    @synchronized ([VRTARSceneNavigator class]) {
        if (!reactTag || [sRecordingTag isEqualToNumber:reactTag]) {
            sRecordingTag = nil;
            sRecordingSession = nullptr;
        }
    }
}

+ (BOOL)stopRecordingForTag:(NSNumber *)reactTag
          completionHandler:(RecordingStopCompletionHandler)completionHandler {
    std::shared_ptr<VROARSession> arSession;
    @synchronized ([VRTARSceneNavigator class]) {
        if (![sRecordingTag isEqualToNumber:reactTag]) {
            return NO;
        }
        arSession = sRecordingSession;
        sRecordingTag = nil;
        sRecordingSession = nullptr;
    }
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        arSession->stopRecording([completionHandler](const VROARRecordingResult &result) {
            if (completionHandler) {
                completionHandler(rvRecordingResultDictionary(result));
            }
        });
    });
    return YES;
}

- (void)stopRecording:(RecordingStopCompletionHandler)completionHandler {
    std::shared_ptr<VROARSession> arSession = _vroView ? [(VROViewAR *)_vroView getARSession] : nullptr;
    if (!arSession) {
        VROARRecordingResult result;
        result.error = "AR session not available";
        if (completionHandler) {
            completionHandler(rvRecordingResultDictionary(result));
        }
        return;
    }
    // Finishing the files can take hundreds of milliseconds; keep it off the main thread.
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        arSession->stopRecording([completionHandler](const VROARRecordingResult &result) {
            if (completionHandler) {
                completionHandler(rvRecordingResultDictionary(result));
            }
        });
    });
}

- (NSDictionary *)captureConditions {
    std::shared_ptr<VROARSession> arSession = _vroView ? [(VROViewAR *)_vroView getARSession] : nullptr;
    if (!arSession) {
        return @{ @"valid": @NO };
    }
    VROARCaptureConditions c = arSession->getCaptureConditions();
    if (!c.valid) {
        return @{ @"valid": @NO };
    }
    NSMutableDictionary *d = [NSMutableDictionary new];
    d[@"valid"] = @YES;
    if (c.exposureSeconds >= 0) d[@"exposureSec"] = @(c.exposureSeconds);
    if (c.iso >= 0) d[@"iso"] = @(c.iso);
    if (c.lightIntensity >= 0) {
        d[@"lightIntensity"] = @(c.lightIntensity);
        d[@"lightUnit"] = c.lightInLumens ? @"lumen" : @"pixel";
    }
    d[@"trackingNormal"] = @(c.trackingNormal);
    d[@"angularSpeedDegPerSec"] = @(c.angularSpeedDegPerSec);
    if (c.predictedBlurPx >= 0) d[@"predictedBlurPx"] = @(c.predictedBlurPx);
    d[@"dark"] = @(c.dark);
    return d;
}

- (BOOL)isRecordingSupported:(BOOL)depth {
    std::shared_ptr<VROARSession> arSession = _vroView ? [(VROViewAR *)_vroView getARSession] : nullptr;
    if (!arSession || !arSession->isRecordingSupported()) {
        return NO;
    }
    return !depth || arSession->isRecordingDepthSupported();
}

- (NSString *)getRecordingStatus {
    if (!_vroView) {
        return @"Unsupported";
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return @"Unsupported";
    }
    switch (arSession->getRecordingStatus()) {
        case VROARRecordingStatus::Recording: return @"Recording";
        case VROARRecordingStatus::IOError: return @"IOError";
        case VROARRecordingStatus::Unsupported: return @"Unsupported";
        case VROARRecordingStatus::None:
        default: return @"None";
    }
}

- (NSDictionary *)cloudAnchorStatus {
    if (!_vroView) {
        return nil;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return nil;
    }

    std::string message;
    float progress = 0.0f;
    if (!arSession->getCloudAnchorStatus(message, progress)) {
        return nil;
    }
    return @{
        @"progress": @(progress),
        @"message": [NSString stringWithUTF8String:message.c_str()]
    };
}

- (void)resolveCloudAnchor:(NSString *)cloudAnchorId
         completionHandler:(CloudAnchorResolveCompletionHandler)completionHandler {
    if (!_vroView) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR view not initialized", @"ErrorInternal");
        }
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR session not available", @"ErrorInternal");
        }
        return;
    }

    std::string cloudIdStr = RVStdString(cloudAnchorId);

    // Resolve the anchor
    arSession->resolveCloudAnchor(cloudIdStr,
        [completionHandler](std::shared_ptr<VROARAnchor> resolvedAnchor) {
            // Success callback - convert anchor to dictionary
            if (completionHandler) {
                VROMatrix4f transform = resolvedAnchor->getTransform();
                VROVector3f position = transform.extractTranslation();
                VROVector3f scale = transform.extractScale();
                VROVector3f rotation = transform.extractRotation(scale).toEuler();

                NSDictionary *anchorData = @{
                    @"anchorId": [NSString stringWithUTF8String:resolvedAnchor->getId().c_str()],
                    @"cloudAnchorId": [NSString stringWithUTF8String:resolvedAnchor->getCloudAnchorId().c_str()],
                    @"state": @"Success",
                    @"position": @[@(position.x), @(position.y), @(position.z)],
                    @"rotation": @[@(toDegrees(rotation.x)), @(toDegrees(rotation.y)), @(toDegrees(rotation.z))],
                    @"scale": @[@(scale.x), @(scale.y), @(scale.z)],
                    // WS-C: lets the caller thread this straight into loadWorldMeshFromFile().
                    @"resolvedTransform": rvMatrixToCsv(transform)
                };
                completionHandler(YES, anchorData, nil, @"Success");
            }
        },
        [completionHandler](std::string error) {
            // Failure callback — Improvement 2: parse encoded "|StateString"
            if (completionHandler) {
                NSString *raw = [NSString stringWithUTF8String:error.c_str()];
                NSString *msg, *state;
                splitErrorState(raw, &msg, &state);
                completionHandler(NO, nil, msg, state);
            }
        }
    );
}

- (void)cancelCloudAnchorOperations {
    // Cancels ReactVision hosts, resolves and an open scan window; each pending one reports
    // ErrorCancelled. ARCore's own cloud anchor tasks have no cancel and run to their end.
    if (!_vroView) return;
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) return;
    arSession->rvCancelOperations();
}

#pragma mark - Geospatial API Methods

- (void)setGeospatialAnchorProvider:(NSString *)geospatialAnchorProvider {
    _geospatialAnchorProvider = geospatialAnchorProvider;

    RCTLogInfo(@"[ViroAR] Setting geospatial anchor provider: %@", geospatialAnchorProvider ?: @"none");

    if (_vroView) {
        VROViewAR *viewAR = (VROViewAR *) _vroView;
        std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
        if (arSession) {
            if (geospatialAnchorProvider != nil && [geospatialAnchorProvider caseInsensitiveCompare:@"arcore"] == NSOrderedSame) {
                arSession->setGeospatialAnchorProvider(VROGeospatialAnchorProvider::ARCoreGeospatial);
                RCTLogInfo(@"[ViroAR] ARCore Geospatial provider enabled");

                // Check if API key is configured
                NSString *apiKey = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"GARAPIKey"];
                if (apiKey && apiKey.length > 0) {
                    RCTLogInfo(@"[ViroAR] GARAPIKey found in Info.plist (length: %lu)", (unsigned long)apiKey.length);
                } else {
                    RCTLogWarn(@"[ViroAR] WARNING: GARAPIKey not found in Info.plist. Geospatial features will not work!");
                }
            } else if (geospatialAnchorProvider != nil && [geospatialAnchorProvider caseInsensitiveCompare:@"reactvision"] == NSOrderedSame) {
                arSession->setGeospatialAnchorProvider(VROGeospatialAnchorProvider::ReactVision);
                RCTLogInfo(@"[ViroAR] ReactVision Geospatial provider enabled");

                // Check that credentials are present in Info.plist
                NSString *rvApiKey = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"RVApiKey"];
                if (rvApiKey && rvApiKey.length > 0) {
                    RCTLogInfo(@"[ViroAR] RVApiKey found in Info.plist");
                } else {
                    RCTLogWarn(@"[ViroAR] WARNING: RVApiKey not found in Info.plist. ReactVision Geospatial will not work!");
                }
            } else {
                arSession->setGeospatialAnchorProvider(VROGeospatialAnchorProvider::None);
                RCTLogInfo(@"[ViroAR] Geospatial provider disabled");
            }
        } else {
            RCTLogWarn(@"[ViroAR] AR session not available, cannot set geospatial provider");
        }
    } else {
        RCTLogInfo(@"[ViroAR] VROView not ready yet, geospatial provider will be set later");
    }
}

- (BOOL)isGeospatialModeSupported {
    if (!_vroView) {
        return NO;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return NO;
    }

    return arSession->isGeospatialModeSupported();
}

- (BOOL)isLocationAccuracyReduced {
    if (!_vroView) {
        return NO;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return NO;
    }

    return arSession->isLocationAccuracyReduced();
}

- (void)setGeospatialModeEnabled:(BOOL)enabled {
    _pendingGeospatialModeEnabled = enabled;

    if (!_vroView) {
        _needsGeospatialModeApply = YES;
        RCTLogInfo(@"[ViroAR] Geospatial mode queued for later: %@", enabled ? @"enabled" : @"disabled");
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        _needsGeospatialModeApply = YES;
        RCTLogInfo(@"[ViroAR] Geospatial mode queued for later: %@", enabled ? @"enabled" : @"disabled");
        return;
    }

    [self applyGeospatialModeEnabled];
}

- (void)applyGeospatialModeEnabled {
    if (!_vroView) {
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return;
    }

    arSession->setGeospatialModeEnabled(_pendingGeospatialModeEnabled);
    _needsGeospatialModeApply = NO;
    RCTLogInfo(@"[ViroAR] Geospatial mode applied: %@", _pendingGeospatialModeEnabled ? @"enabled" : @"disabled");
}

- (NSString *)getEarthTrackingState {
    if (!_vroView) {
        return @"Stopped";
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return @"Stopped";
    }

    VROEarthTrackingState state = arSession->getEarthTrackingState();
    switch (state) {
        case VROEarthTrackingState::Enabled:
            return @"Enabled";
        case VROEarthTrackingState::Paused:
            return @"Paused";
        case VROEarthTrackingState::Localizing:
            return @"Localizing";
        case VROEarthTrackingState::Stopped:
        default:
            return @"Stopped";
    }
}

- (void)getCameraGeospatialPose:(GeospatialPoseCompletionHandler)completionHandler {
    if (!_vroView) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR view not initialized");
        }
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR session not available");
        }
        return;
    }

    VROGeospatialPose pose = arSession->getCameraGeospatialPose();

    // Check if pose is valid (latitude and longitude are non-zero)
    if (pose.latitude == 0 && pose.longitude == 0) {
        if (completionHandler) {
            completionHandler(NO, nil, @"Geospatial pose not available");
        }
        return;
    }

    NSDictionary *poseData = @{
        @"latitude": @(pose.latitude),
        @"longitude": @(pose.longitude),
        @"altitude": @(pose.altitude),
        @"heading": @(pose.heading),
        @"quaternion": @[@(pose.quaternion.X), @(pose.quaternion.Y),
                         @(pose.quaternion.Z), @(pose.quaternion.W)],
        @"horizontalAccuracy": @(pose.horizontalAccuracy),
        @"verticalAccuracy": @(pose.verticalAccuracy),
        @"headingAccuracy": @(pose.headingAccuracy),
        @"orientationYawAccuracy": @(pose.orientationYawAccuracy)
    };

    if (completionHandler) {
        completionHandler(YES, poseData, nil);
    }
}

- (void)checkVPSAvailability:(double)latitude
                   longitude:(double)longitude
           completionHandler:(VPSAvailabilityCompletionHandler)completionHandler {
    if (!_vroView) {
        if (completionHandler) {
            completionHandler(@"Unknown");
        }
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) {
            completionHandler(@"Unknown");
        }
        return;
    }

    arSession->checkVPSAvailability(latitude, longitude, [completionHandler](VROVPSAvailability availability) {
        NSString *availabilityString;
        switch (availability) {
            case VROVPSAvailability::Available:
                availabilityString = @"Available";
                break;
            case VROVPSAvailability::Unavailable:
                availabilityString = @"Unavailable";
                break;
            case VROVPSAvailability::Unknown:
            default:
                availabilityString = @"Unknown";
                break;
        }
        if (completionHandler) {
            completionHandler(availabilityString);
        }
    });
}

// Helper method to parse quaternion from either array [x, y, z, w] or dictionary {x, y, z, w}
- (VROQuaternion)parseQuaternion:(id)quaternion {
    VROQuaternion quat(0, 0, 0, 1); // Default identity quaternion

    if (!quaternion) {
        return quat;
    }

    @try {
        if ([quaternion isKindOfClass:[NSArray class]]) {
            NSArray *arr = (NSArray *)quaternion;
            if (arr.count >= 4) {
                quat = VROQuaternion([[arr objectAtIndex:0] floatValue],
                                     [[arr objectAtIndex:1] floatValue],
                                     [[arr objectAtIndex:2] floatValue],
                                     [[arr objectAtIndex:3] floatValue]);
            }
        } else if ([quaternion isKindOfClass:[NSDictionary class]]) {
            NSDictionary *dict = (NSDictionary *)quaternion;
            float x = dict[@"x"] ? [dict[@"x"] floatValue] : 0;
            float y = dict[@"y"] ? [dict[@"y"] floatValue] : 0;
            float z = dict[@"z"] ? [dict[@"z"] floatValue] : 0;
            float w = dict[@"w"] ? [dict[@"w"] floatValue] : 1;
            quat = VROQuaternion(x, y, z, w);
        }
    } @catch (NSException *exception) {
        NSLog(@"[VRTARSceneNavigator] Failed to parse quaternion, using identity: %@", exception.reason);
    }

    return quat;
}

- (void)createGeospatialAnchor:(double)latitude
                     longitude:(double)longitude
                      altitude:(double)altitude
                    quaternion:(id)quaternion
             completionHandler:(GeospatialAnchorCompletionHandler)completionHandler {
    if (!_vroView) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR view not initialized");
        }
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR session not available");
        }
        return;
    }

    // Parse quaternion (accepts both array [x, y, z, w] and dictionary {x, y, z, w})
    VROQuaternion quat = [self parseQuaternion:quaternion];

    arSession->createGeospatialAnchor(latitude, longitude, altitude, quat,
        [completionHandler](std::shared_ptr<VROGeospatialAnchor> anchor) {
            // Success callback
            if (completionHandler) {
                VROMatrix4f transform = anchor->getTransform();
                VROVector3f position = transform.extractTranslation();

                NSDictionary *anchorData = @{
                    @"anchorId": [NSString stringWithUTF8String:anchor->getId().c_str()],
                    @"type": @"WGS84",
                    @"latitude": @(anchor->getLatitude()),
                    @"longitude": @(anchor->getLongitude()),
                    @"altitude": @(anchor->getAltitude()),
                    @"heading": @(anchor->getHeading()),
                    @"position": @[@(position.x), @(position.y), @(position.z)]
                };
                completionHandler(YES, anchorData, nil);
            }
        },
        [completionHandler](std::string error) {
            // Failure callback
            if (completionHandler) {
                NSString *errorStr = [NSString stringWithUTF8String:error.c_str()];
                completionHandler(NO, nil, errorStr);
            }
        }
    );
}

- (void)hostGeospatialAnchor:(double)latitude
                   longitude:(double)longitude
                    altitude:(double)altitude
               altitudeMode:(NSString *)altitudeMode
           completionHandler:(void (^)(BOOL success, NSString *platformUuid, NSString *error))completionHandler {
    if (!_vroView) {
        if (completionHandler) completionHandler(NO, nil, @"AR view not initialized");
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) completionHandler(NO, nil, @"AR session not available");
        return;
    }
    std::string modeStr = altitudeMode ? std::string([altitudeMode UTF8String]) : "street_level";
    arSession->hostGeospatialAnchor(latitude, longitude, altitude, modeStr,
        [completionHandler](std::string platformUuid) {
            if (completionHandler) {
                completionHandler(YES, [NSString stringWithUTF8String:platformUuid.c_str()], nil);
            }
        },
        [completionHandler](std::string error) {
            if (completionHandler) {
                completionHandler(NO, nil, [NSString stringWithUTF8String:error.c_str()]);
            }
        }
    );
}

- (void)resolveGeospatialAnchor:(NSString *)platformUuid
                      quaternion:(id)quaternion
              completionHandler:(GeospatialAnchorCompletionHandler)completionHandler {
    if (!_vroView) {
        if (completionHandler) completionHandler(NO, nil, @"AR view not initialized");
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) completionHandler(NO, nil, @"AR session not available");
        return;
    }
    VROQuaternion quat = [self parseQuaternion:quaternion];
    std::string uuidStr = RVStdString(platformUuid);
    arSession->resolveGeospatialAnchor(uuidStr, quat,
        [completionHandler](std::shared_ptr<VROGeospatialAnchor> anchor) {
            if (completionHandler) {
                VROMatrix4f transform = anchor->getTransform();
                VROVector3f position = transform.extractTranslation();
                NSDictionary *anchorData = @{
                    @"anchorId": [NSString stringWithUTF8String:anchor->getId().c_str()],
                    @"type": @"WGS84",
                    @"latitude": @(anchor->getLatitude()),
                    @"longitude": @(anchor->getLongitude()),
                    @"altitude": @(anchor->getAltitude()),
                    @"heading": @(anchor->getHeading()),
                    @"position": @[@(position.x), @(position.y), @(position.z)]
                };
                completionHandler(YES, anchorData, nil);
            }
        },
        [completionHandler](std::string error) {
            if (completionHandler) {
                completionHandler(NO, nil, [NSString stringWithUTF8String:error.c_str()]);
            }
        }
    );
}

- (void)createTerrainAnchor:(double)latitude
                  longitude:(double)longitude
        altitudeAboveTerrain:(double)altitudeAboveTerrain
                  quaternion:(id)quaternion
           completionHandler:(GeospatialAnchorCompletionHandler)completionHandler {
    if (!_vroView) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR view not initialized");
        }
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR session not available");
        }
        return;
    }

    // Parse quaternion (accepts both array [x, y, z, w] and dictionary {x, y, z, w})
    VROQuaternion quat = [self parseQuaternion:quaternion];

    arSession->createTerrainAnchor(latitude, longitude, altitudeAboveTerrain, quat,
        [completionHandler](std::shared_ptr<VROGeospatialAnchor> anchor) {
            if (completionHandler) {
                VROMatrix4f transform = anchor->getTransform();
                VROVector3f position = transform.extractTranslation();

                NSDictionary *anchorData = @{
                    @"anchorId": [NSString stringWithUTF8String:anchor->getId().c_str()],
                    @"type": @"Terrain",
                    @"latitude": @(anchor->getLatitude()),
                    @"longitude": @(anchor->getLongitude()),
                    @"altitude": @(anchor->getAltitude()),
                    @"heading": @(anchor->getHeading()),
                    @"position": @[@(position.x), @(position.y), @(position.z)]
                };
                completionHandler(YES, anchorData, nil);
            }
        },
        [completionHandler](std::string error) {
            if (completionHandler) {
                NSString *errorStr = [NSString stringWithUTF8String:error.c_str()];
                completionHandler(NO, nil, errorStr);
            }
        }
    );
}

- (void)createRooftopAnchor:(double)latitude
                  longitude:(double)longitude
       altitudeAboveRooftop:(double)altitudeAboveRooftop
                  quaternion:(id)quaternion
           completionHandler:(GeospatialAnchorCompletionHandler)completionHandler {
    if (!_vroView) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR view not initialized");
        }
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) {
            completionHandler(NO, nil, @"AR session not available");
        }
        return;
    }

    // Parse quaternion (accepts both array [x, y, z, w] and dictionary {x, y, z, w})
    VROQuaternion quat = [self parseQuaternion:quaternion];

    arSession->createRooftopAnchor(latitude, longitude, altitudeAboveRooftop, quat,
        [completionHandler](std::shared_ptr<VROGeospatialAnchor> anchor) {
            if (completionHandler) {
                VROMatrix4f transform = anchor->getTransform();
                VROVector3f position = transform.extractTranslation();

                NSDictionary *anchorData = @{
                    @"anchorId": [NSString stringWithUTF8String:anchor->getId().c_str()],
                    @"type": @"Rooftop",
                    @"latitude": @(anchor->getLatitude()),
                    @"longitude": @(anchor->getLongitude()),
                    @"altitude": @(anchor->getAltitude()),
                    @"heading": @(anchor->getHeading()),
                    @"position": @[@(position.x), @(position.y), @(position.z)]
                };
                completionHandler(YES, anchorData, nil);
            }
        },
        [completionHandler](std::string error) {
            if (completionHandler) {
                NSString *errorStr = [NSString stringWithUTF8String:error.c_str()];
                completionHandler(NO, nil, errorStr);
            }
        }
    );
}

- (void)removeGeospatialAnchor:(NSString *)anchorId {
    if (!_vroView) {
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return;
    }

    // Geospatial anchors are not in the ARKit frame anchor list (they are GPS-computed,
    // not ARKit-tracked). Construct a minimal anchor with just the ID and delegate
    // removal to the session, which uses getId() for the backend API call.
    std::string anchorIdStr = RVStdString(anchorId);
    auto geoAnchor = std::make_shared<VROGeospatialAnchor>(
        VROGeospatialAnchorType::WGS84, 0, 0, 0, VROQuaternion());
    geoAnchor->setId(anchorIdStr);
    arSession->removeGeospatialAnchor(geoAnchor);
}

static NSDictionary *rvParseAnchorJson(NSString *json) {
    NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
    if (!data) return nil;
    return [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
}

static NSArray *rvParseAnchorArrayJson(NSString *json) {
    NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
    if (!data) return @[];
    id obj = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
    return [obj isKindOfClass:[NSArray class]] ? obj : @[];
}

- (void)rvGetGeospatialAnchor:(NSString *)anchorId
            completionHandler:(void (^)(BOOL success, NSDictionary *anchorData, NSString *error))completionHandler {
    if (!_vroView) {
        if (completionHandler) completionHandler(NO, nil, @"AR view not initialized");
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) completionHandler(NO, nil, @"AR session not available");
        return;
    }
    arSession->rvGetGeospatialAnchor(
        RVStdString(anchorId),
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                if (success) {
                    NSString *jsonStr = [NSString stringWithUTF8String:jsonData.c_str()];
                    completionHandler(YES, rvParseAnchorJson(jsonStr), nil);
                } else {
                    completionHandler(NO, nil, [NSString stringWithUTF8String:error.c_str()]);
                }
            }
        });
}

- (void)rvFindNearbyGeospatialAnchors:(double)latitude
                            longitude:(double)longitude
                               radius:(double)radius
                                limit:(int)limit
                    completionHandler:(void (^)(BOOL success, NSArray *anchors, NSString *error))completionHandler {
    if (!_vroView) {
        if (completionHandler) completionHandler(NO, @[], @"AR view not initialized");
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) completionHandler(NO, @[], @"AR session not available");
        return;
    }
    arSession->rvFindNearbyGeospatialAnchors(latitude, longitude, radius, limit,
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                if (success) {
                    NSString *jsonStr = [NSString stringWithUTF8String:jsonData.c_str()];
                    completionHandler(YES, rvParseAnchorArrayJson(jsonStr), nil);
                } else {
                    completionHandler(NO, @[], [NSString stringWithUTF8String:error.c_str()]);
                }
            }
        });
}

- (void)rvUpdateGeospatialAnchor:(NSString *)anchorId
                    sceneAssetId:(NSString *)sceneAssetId
                         sceneId:(NSString *)sceneId
                            name:(NSString *)name
                     userAssetId:(NSString *)userAssetId
               completionHandler:(void (^)(BOOL success, NSDictionary *anchorData, NSString *error))completionHandler {
    if (!_vroView) {
        if (completionHandler) completionHandler(NO, nil, @"AR view not initialized");
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) completionHandler(NO, nil, @"AR session not available");
        return;
    }
    arSession->rvUpdateGeospatialAnchor(
        RVStdString(anchorId),
        sceneAssetId ? std::string([sceneAssetId UTF8String]) : "",
        sceneId      ? std::string([sceneId UTF8String])      : "",
        name         ? std::string([name UTF8String])         : "",
        userAssetId  ? std::string([userAssetId UTF8String])  : "",
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                if (success) {
                    NSString *jsonStr = [NSString stringWithUTF8String:jsonData.c_str()];
                    completionHandler(YES, rvParseAnchorJson(jsonStr), nil);
                } else {
                    completionHandler(NO, nil, [NSString stringWithUTF8String:error.c_str()]);
                }
            }
        });
}

- (void)rvUploadAsset:(NSString *)filePath
            assetType:(NSString *)assetType
             fileName:(NSString *)fileName
           appUserId:(NSString *)appUserId
    completionHandler:(void (^)(BOOL success, NSString *userAssetId, NSString *fileUrl, NSString *error))completionHandler {
    if (!_vroView) {
        if (completionHandler) completionHandler(NO, nil, nil, @"AR view not initialized");
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) completionHandler(NO, nil, nil, @"AR session not available");
        return;
    }
    if (!filePath) {
        if (completionHandler) completionHandler(NO, nil, nil, @"File path is required");
        return;
    }
    arSession->rvUploadAsset(
        RVStdString(filePath),
        assetType  ? std::string([assetType UTF8String])  : "",
        fileName   ? std::string([fileName UTF8String])   : "",
        appUserId  ? std::string([appUserId UTF8String])  : "",
        [completionHandler](bool success, std::string assetId, std::string fileUrl, std::string error) {
            if (completionHandler) {
                if (success) {
                    completionHandler(YES,
                        [NSString stringWithUTF8String:assetId.c_str()],
                        [NSString stringWithUTF8String:fileUrl.c_str()],
                        nil);
                } else {
                    completionHandler(NO, nil, nil, [NSString stringWithUTF8String:error.c_str()]);
                }
            }
        });
}

- (void)rvDeleteGeospatialAnchor:(NSString *)anchorId
               completionHandler:(void (^)(BOOL success, NSString *error))completionHandler {
    if (!_vroView) {
        if (completionHandler) completionHandler(NO, @"AR view not initialized");
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        if (completionHandler) completionHandler(NO, @"AR session not available");
        return;
    }
    arSession->rvDeleteGeospatialAnchor(
        RVStdString(anchorId),
        [completionHandler](bool success, std::string error) {
            if (completionHandler) {
                completionHandler(success, success ? nil : [NSString stringWithUTF8String:error.c_str()]);
            }
        });
}

- (void)rvListGeospatialAnchors:(int)limit
                         offset:(int)offset
              completionHandler:(void (^)(BOOL, NSArray *, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, @[], @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, @[], @"AR session not available"); return; }
    arSession->rvListGeospatialAnchors(limit, offset,
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                NSString *jsonStr = [NSString stringWithUTF8String:jsonData.c_str()];
                completionHandler(success, success ? rvParseAnchorArrayJson(jsonStr) : @[],
                    success ? nil : [NSString stringWithUTF8String:error.c_str()]);
            }
        });
}

// ── Cloud anchor management ───────────────────────────────────────────────────

- (void)rvStartScan {
    if (!_vroView) return;
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) return;
    arSession->rvStartScan();
}

- (void)rvResetWorldMesh {
    if (!_vroView || !_currentScene) {
        return;
    }
    std::shared_ptr<VROSceneController> sceneController = [_currentScene sceneController];
    if (!sceneController) {
        return;
    }
    std::shared_ptr<VROARScene> arScene = std::dynamic_pointer_cast<VROARScene>(sceneController->getScene());
    if (!arScene) {
        return;
    }
    std::shared_ptr<VROARWorldMesh> worldMesh = arScene->getWorldMesh();
    if (worldMesh) {
        worldMesh->resetAccumulation();
    }
}

- (NSDictionary *)rvGetWorldMeshStats {
    if (!_vroView || !_currentScene) {
        return @{@"available": @NO, @"reason": @"The AR view is not ready"};
    }

    std::shared_ptr<VROSceneController> sceneController = [_currentScene sceneController];
    if (!sceneController) {
        return @{@"available": @NO, @"reason": @"No scene is mounted"};
    }

    std::shared_ptr<VROARScene> arScene = std::dynamic_pointer_cast<VROARScene>(sceneController->getScene());
    if (!arScene) {
        return @{@"available": @NO, @"reason": @"The mounted scene is not a ViroARScene"};
    }

    if (!arScene->getWorldMesh()) {
        return @{@"available": @NO, @"enabled": @NO,
                 @"reason": @"World mesh capture is off - set worldMeshEnabled"};
    }

    VROWorldMeshStats stats = arScene->getWorldMeshStats();
    return @{@"available": @YES,
             @"enabled": @(arScene->isWorldMeshEnabled()),
             @"vertexCount": @(stats.vertexCount),
             @"triangleCount": @(stats.triangleCount),
             @"source": [NSString stringWithUTF8String:VROWorldMeshSourceToString(stats.source)],
             @"accumulated": @(stats.accumulated),
             @"averageConfidence": @(stats.averageConfidence),
             @"lastUpdateTimeMs": @(stats.lastUpdateTimeMs),
             @"isStale": @(stats.isStale)};
}

- (NSString *)rvGetScanStatusJson {
    if (!_vroView) return @"{\"available\":false,\"error\":\"AR view not initialized\"}";
    std::shared_ptr<VROARSession> arSession = [(VROViewAR *)_vroView getARSession];
    if (!arSession) return @"{\"available\":false,\"error\":\"AR session not available\"}";
    return [NSString stringWithUTF8String:arSession->rvGetScanStatusJson().c_str()];
}

- (NSString *)rvGetScanDiagnosticsJson {
    if (!_vroView) return @"{\"valid\":false}";
    std::shared_ptr<VROARSession> arSession = [(VROViewAR *)_vroView getARSession];
    if (!arSession) return @"{\"valid\":false}";
    return [NSString stringWithUTF8String:arSession->rvGetScanDiagnosticsJson().c_str()];
}

- (void)rvFinishScan:(NSInteger)ttlDays
   completionHandler:(void (^)(BOOL, NSString *, NSString *, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, nil, nil, @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, nil, nil, @"AR session not available"); return; }
    arSession->rvFinishScan((int)ttlDays,
        [completionHandler](bool success, std::string cloudAnchorId,
                             std::string locationTransformCsv, std::string error) {
            if (completionHandler) {
                completionHandler(success,
                    success ? [NSString stringWithUTF8String:cloudAnchorId.c_str()] : nil,
                    success ? [NSString stringWithUTF8String:locationTransformCsv.c_str()] : nil,
                    success ? nil : [NSString stringWithUTF8String:error.c_str()]);
            }
        });
}

- (BOOL)rvLoadVPSMap:(NSData *)rvmapData {
    if (!_vroView || !rvmapData || rvmapData.length == 0) return NO;
    std::shared_ptr<VROARSession> arSession = [(VROViewAR *)_vroView getARSession];
    if (!arSession) return NO;
    std::string rvmapBytes((const char *)rvmapData.bytes, rvmapData.length);
    return arSession->rvLoadVPSMap(rvmapBytes);
}

- (void)rvUnloadVPSMap {
    if (!_vroView) return;
    std::shared_ptr<VROARSession> arSession = [(VROViewAR *)_vroView getARSession];
    if (!arSession) return;
    arSession->rvUnloadVPSMap();
}

- (std::shared_ptr<VROARScene>)rv_currentARScene {
    if (!_currentScene) return nullptr;
    std::shared_ptr<VROSceneController> sceneController = [_currentScene sceneController];
    if (!sceneController) return nullptr;
    return std::dynamic_pointer_cast<VROARScene>(sceneController->getScene());
}

- (BOOL)rvLoadVPSMapMesh:(NSData *)rvwmData occlusion:(BOOL)occlusion physics:(BOOL)physics {
    std::shared_ptr<VROARScene> arScene = [self rv_currentARScene];
    if (!arScene || !rvwmData || rvwmData.length == 0) return NO;
    const uint8_t *bytes = (const uint8_t *)rvwmData.bytes;
    std::vector<uint8_t> rvwm(bytes, bytes + rvwmData.length);
    return arScene->setVPSMapMesh(rvwm, occlusion, physics);
}

- (void)rvUnloadVPSMapMesh {
    std::shared_ptr<VROARScene> arScene = [self rv_currentARScene];
    if (arScene) arScene->clearVPSMapMesh();
}

- (void)rvCaptureVPSQueryFrame:(int)maxSide completion:(void (^)(NSDictionary *result))completion {
    std::shared_ptr<VROARScene> arScene = [self rv_currentARScene];
    if (!arScene) {
        completion(@{@"success": @NO, @"error": @"No AR scene"});
        return;
    }
    arScene->captureVPSQueryFrame(maxSide, [completion](bool ok, std::vector<uint8_t> gray, int w, int h,
                                                        float fx, float fy, float cx, float cy,
                                                        const VROMatrix4f &T_world_cam) {
        if (!ok || gray.empty()) {
            completion(@{@"success": @NO, @"error": @"No camera frame with intrinsics yet"});
            return;
        }
        NSData *pixels = [NSData dataWithBytes:gray.data() length:gray.size()];
        CGDataProviderRef provider = CGDataProviderCreateWithCFData((__bridge CFDataRef)pixels);
        CGColorSpaceRef space = CGColorSpaceCreateDeviceGray();
        CGImageRef cgImage = CGImageCreate(w, h, 8, 8, w, space, kCGBitmapByteOrderDefault | kCGImageAlphaNone,
                                           provider, NULL, false, kCGRenderingIntentDefault);
        CGColorSpaceRelease(space);
        CGDataProviderRelease(provider);
        NSData *jpeg = nil;
        if (cgImage) {
            jpeg = UIImageJPEGRepresentation([UIImage imageWithCGImage:cgImage], 0.85);
            CGImageRelease(cgImage);
        }
        if (!jpeg) {
            completion(@{@"success": @NO, @"error": @"JPEG encoding failed"});
            return;
        }
        // the frame's sensor pose, column-major: what a server fix for this image is paired with
        NSMutableArray<NSNumber *> *pose = [NSMutableArray arrayWithCapacity:16];
        for (int i = 0; i < 16; ++i) [pose addObject:@(T_world_cam.getArray()[i])];
        completion(@{@"success": @YES,
                     @"image": [jpeg base64EncodedStringWithOptions:0],
                     @"width": @(w), @"height": @(h),
                     @"fx": @(fx), @"fy": @(fy), @"cx": @(cx), @"cy": @(cy),
                     @"worldFromCamera": pose});
    });
}

- (void)captureCameraFrame:(NSDictionary *)options completion:(void (^)(NSDictionary *result))completion {
    std::shared_ptr<VROARScene> arScene = [self rv_currentARScene];
    if (!arScene) {
        completion(@{@"success": @NO, @"error": @"No AR scene"});
        return;
    }
    int maxSide = options[@"maxSide"] ? [options[@"maxSide"] intValue] : 1920;
    CGFloat quality = options[@"quality"] ? [options[@"quality"] doubleValue] : 0.9;
    BOOL raw = [options[@"format"] isEqual:@"rgba"];
    BOOL toFile = !raw && ![options[@"output"] isEqual:@"base64"];
    NSString *name = [options[@"fileName"] isKindOfClass:[NSString class]] ? options[@"fileName"] : nil;
    name = name.length > 0 ? name.lastPathComponent : [NSString stringWithFormat:@"camera-%@", [NSUUID UUID].UUIDString];

    arScene->captureCameraFrame(maxSide, [=](std::shared_ptr<VROCameraFrame> frame) {
        if (!frame || frame->rgba.empty()) {
            completion(@{@"success": @NO, @"error": @"No camera frame yet"});
            return;
        }
        NSMutableArray<NSNumber *> *pose = [NSMutableArray arrayWithCapacity:16];
        for (int i = 0; i < 16; ++i) [pose addObject:@(frame->worldFromCamera.getArray()[i])];
        NSMutableDictionary *result = [@{
            @"success": @YES, @"width": @(frame->width), @"height": @(frame->height),
            @"fx": @(frame->fx), @"fy": @(frame->fy), @"cx": @(frame->cx), @"cy": @(frame->cy),
            @"worldFromCamera": pose, @"timestamp": @(frame->timestamp), @"displayRotation": @(frame->displayRotation)} mutableCopy];
        NSData *pixels = [NSData dataWithBytesNoCopy:frame->rgba.data() length:frame->rgba.size() freeWhenDone:NO];
        if (raw) {
            result[@"base64"] = [pixels base64EncodedStringWithOptions:0];
            completion(result);
            return;
        }
        CGDataProviderRef provider = CGDataProviderCreateWithCFData((__bridge CFDataRef)pixels);
        CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
        CGImageRef cgImage = CGImageCreate(frame->width, frame->height, 8, 32, frame->width * 4, space,
                                           kCGBitmapByteOrderDefault | kCGImageAlphaNoneSkipLast,
                                           provider, NULL, false, kCGRenderingIntentDefault);
        CGColorSpaceRelease(space);
        CGDataProviderRelease(provider);
        NSData *jpeg = cgImage ? UIImageJPEGRepresentation([UIImage imageWithCGImage:cgImage], quality) : nil;
        if (cgImage) CGImageRelease(cgImage);
        if (!jpeg) {
            completion(@{@"success": @NO, @"error": @"JPEG encoding failed"});
            return;
        }
        if (toFile) {
            NSString *caches = NSSearchPathForDirectoriesInDomains(NSCachesDirectory, NSUserDomainMask, YES).firstObject;
            NSURL *url = [NSURL fileURLWithPath:[[caches stringByAppendingPathComponent:name] stringByAppendingPathExtension:@"jpg"]];
            NSError *error = nil;
            if (![jpeg writeToURL:url options:NSDataWritingAtomic error:&error]) {
                completion(@{@"success": @NO, @"error": error.localizedDescription ?: @"Could not write the image"});
                return;
            }
            result[@"uri"] = url.absoluteString;
        } else {
            result[@"base64"] = [jpeg base64EncodedStringWithOptions:0];
        }
        completion(result);
    });
}

- (NSDictionary *)setCameraZoom:(float)zoom {
    std::shared_ptr<VROARSession> arSession = _vroView ? [(VROViewAR *)_vroView getARSession] : nullptr;
    if (!arSession) {
        return @{@"success": @NO, @"error": @"No active AR session"};
    }
    if (!arSession->supportsCameraZoom()) {
        return @{@"success": @NO, @"error": @"This AR session has no camera image to enlarge"};
    }
    // The main thread is iOS's render thread
    arSession->setCameraZoom(zoom);
    return @{@"success": @YES, @"zoom": @(arSession->getCameraZoom())};
}

- (NSDictionary *)setTorchEnabled:(BOOL)enabled {
    std::shared_ptr<VROARSession> arSession = _vroView ? [(VROViewAR *)_vroView getARSession] : nullptr;
    if (!arSession) {
        return @{@"success": @NO, @"error": @"No active AR session"};
    }
    std::string error;
    if (arSession->setTorchEnabled(enabled, &error)) {
        return @{@"success": @YES};
    }
    return @{@"success": @NO, @"error": [NSString stringWithUTF8String:error.c_str()] ?: @"Could not change the torch"};
}

- (void)getCameraIntrinsics:(void (^)(NSDictionary *result))completion {
    std::shared_ptr<VROARScene> arScene = [self rv_currentARScene];
    if (!arScene) {
        completion(@{@"success": @NO, @"error": @"No AR scene"});
        return;
    }
    arScene->getCameraIntrinsics([completion](bool ok, float fx, float fy, float cx, float cy,
                                              int width, int height) {
        if (!ok) {
            completion(@{@"success": @NO, @"error": @"No camera frame with intrinsics yet"});
            return;
        }
        completion(@{@"success": @YES, @"fx": @(fx), @"fy": @(fy), @"cx": @(cx), @"cy": @(cy),
                     @"width": @(width), @"height": @(height)});
    });
}

- (BOOL)rvStartVPSServerSession {
    if (!_vroView) return NO;
    std::shared_ptr<VROARSession> arSession = [(VROViewAR *)_vroView getARSession];
    return arSession ? arSession->rvStartVPSServerSession() : NO;
}

- (BOOL)rvReportVPSServerFix:(NSArray<NSNumber *> *)worldFromCamera
               mapFromCamera:(NSArray<NSNumber *> *)mapFromCamera
                     inliers:(int)inliers {
    if (!_vroView || worldFromCamera.count != 16 || mapFromCamera.count != 16) return NO;
    std::shared_ptr<VROARSession> arSession = [(VROViewAR *)_vroView getARSession];
    if (!arSession) return NO;
    float wc[16], mc[16];
    for (int i = 0; i < 16; ++i) wc[i] = worldFromCamera[i].floatValue;
    for (int r = 0; r < 4; ++r) {
        for (int c = 0; c < 4; ++c) mc[c * 4 + r] = mapFromCamera[r * 4 + c].floatValue;   // row- to column-major
    }
    return arSession->rvReportVPSServerFix(VROMatrix4f(wc), VROMatrix4f(mc), inliers);
}

- (NSString *)rvGetVPSLocalizationJson {
    if (!_vroView) return @"{\"available\":false,\"error\":\"AR view not initialized\"}";
    std::shared_ptr<VROARSession> arSession = [(VROViewAR *)_vroView getARSession];
    if (!arSession) return @"{\"available\":false,\"error\":\"AR session not available\"}";
    return [NSString stringWithUTF8String:arSession->rvGetVPSLocalizationJson().c_str()];
}

- (void)rvGetCloudAnchor:(NSString *)anchorId
       completionHandler:(void (^)(BOOL, NSDictionary *, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, nil, @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, nil, @"AR session not available"); return; }
    arSession->rvGetCloudAnchor(RVStdString(anchorId),
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                NSString *jsonStr = [NSString stringWithUTF8String:jsonData.c_str()];
                completionHandler(success, success ? rvParseAnchorJson(jsonStr) : nil,
                    success ? nil : [NSString stringWithUTF8String:error.c_str()]);
            }
        });
}

- (void)rvListCloudAnchors:(int)limit
                    offset:(int)offset
         completionHandler:(void (^)(BOOL, NSArray *, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, @[], @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, @[], @"AR session not available"); return; }
    arSession->rvListCloudAnchors(limit, offset,
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                NSString *jsonStr = [NSString stringWithUTF8String:jsonData.c_str()];
                completionHandler(success, success ? rvParseAnchorArrayJson(jsonStr) : @[],
                    success ? nil : [NSString stringWithUTF8String:error.c_str()]);
            }
        });
}

- (void)rvUpdateCloudAnchor:(NSString *)anchorId
                       name:(NSString *)name
                description:(NSString *)description
                   isPublic:(BOOL)isPublic
          completionHandler:(void (^)(BOOL, NSDictionary *, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, nil, @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, nil, @"AR session not available"); return; }
    arSession->rvUpdateCloudAnchor(
        RVStdString(anchorId),
        name        ? std::string([name UTF8String])        : "",
        description ? std::string([description UTF8String]) : "",
        (bool)isPublic,
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                NSString *jsonStr = [NSString stringWithUTF8String:jsonData.c_str()];
                completionHandler(success, success ? rvParseAnchorJson(jsonStr) : nil,
                    success ? nil : [NSString stringWithUTF8String:error.c_str()]);
            }
        });
}

- (void)rvDeleteCloudAnchor:(NSString *)anchorId
          completionHandler:(void (^)(BOOL, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, @"AR session not available"); return; }
    arSession->rvDeleteCloudAnchor(RVStdString(anchorId),
        [completionHandler](bool success, std::string error) {
            if (completionHandler)
                completionHandler(success, success ? nil : [NSString stringWithUTF8String:error.c_str()]);
        });
}

- (void)rvFindNearbyCloudAnchors:(double)latitude
                       longitude:(double)longitude
                          radius:(double)radius
                           limit:(int)limit
               completionHandler:(void (^)(BOOL, NSArray *, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, @[], @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, @[], @"AR session not available"); return; }
    arSession->rvFindNearbyCloudAnchors(latitude, longitude, radius, limit,
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                NSString *jsonStr = [NSString stringWithUTF8String:jsonData.c_str()];
                completionHandler(success, success ? rvParseAnchorArrayJson(jsonStr) : @[],
                    success ? nil : [NSString stringWithUTF8String:error.c_str()]);
            }
        });
}

- (void)rvGetProject:(void (^)(BOOL, NSString *, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, nil, @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, nil, @"AR session not available"); return; }
    NSString *projectId = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"RVProjectId"];
    if (projectId.length == 0) {
        if (completionHandler) completionHandler(NO, nil, @"RVProjectId not set in Info.plist");
        return;
    }
    arSession->rvGetProject(
        RVStdString(projectId),
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                NSString *dataStr = success ? [NSString stringWithUTF8String:jsonData.c_str()] : nil;
                NSString *errStr  = success ? nil : [NSString stringWithUTF8String:error.c_str()];
                completionHandler(success, dataStr, errStr);
            }
        });
}

- (void)rvGetScene:(NSString *)sceneId
 completionHandler:(void (^)(BOOL, NSString *, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, nil, @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, nil, @"AR session not available"); return; }
    arSession->rvGetScene(
        RVStdString(sceneId),
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                NSString *dataStr = success ? [NSString stringWithUTF8String:jsonData.c_str()] : nil;
                NSString *errStr  = success ? nil : [NSString stringWithUTF8String:error.c_str()];
                completionHandler(success, dataStr, errStr);
            }
        });
}

- (void)rvGetSceneAssets:(NSString *)sceneId
      completionHandler:(void (^)(BOOL, NSArray *, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, @[], @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, @[], @"AR session not available"); return; }
    arSession->rvGetSceneAssets(
        RVStdString(sceneId),
        [completionHandler](bool success, std::string jsonData, std::string error) {
            if (completionHandler) {
                NSString *jsonStr = [NSString stringWithUTF8String:jsonData.c_str()];
                completionHandler(success, success ? rvParseAnchorArrayJson(jsonStr) : @[],
                    success ? nil : [NSString stringWithUTF8String:error.c_str()]);
            }
        });
}

- (void)rvAttachAssetToCloudAnchor:(NSString *)anchorId
                           fileUrl:(NSString *)fileUrl
                          fileSize:(int64_t)fileSize
                              name:(NSString *)name
                         assetType:(NSString *)assetType
                    externalUserId:(NSString *)externalUserId
                 completionHandler:(void (^)(BOOL, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, @"AR session not available"); return; }
    arSession->rvAttachAssetToCloudAnchor(
        RVStdString(anchorId),
        RVStdString(fileUrl),
        fileSize,
        name           ? std::string([name UTF8String])           : "",
        assetType      ? std::string([assetType UTF8String])      : "",
        externalUserId ? std::string([externalUserId UTF8String]) : "",
        [completionHandler](bool success, std::string error) {
            if (completionHandler)
                completionHandler(success, success ? nil : [NSString stringWithUTF8String:error.c_str()]);
        });
}

- (void)rvRemoveAssetFromCloudAnchor:(NSString *)anchorId
                             assetId:(NSString *)assetId
                   completionHandler:(void (^)(BOOL, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, @"AR session not available"); return; }
    arSession->rvRemoveAssetFromCloudAnchor(
        RVStdString(anchorId),
        RVStdString(assetId),
        [completionHandler](bool success, std::string error) {
            if (completionHandler)
                completionHandler(success, success ? nil : [NSString stringWithUTF8String:error.c_str()]);
        });
}

- (void)rvTrackCloudAnchorResolution:(NSString *)anchorId
                             success:(BOOL)success
                          confidence:(double)confidence
                          matchCount:(int)matchCount
                         inlierCount:(int)inlierCount
                    processingTimeMs:(int)processingTimeMs
                            platform:(NSString *)platform
                      externalUserId:(NSString *)externalUserId
                   completionHandler:(void (^)(BOOL, NSString *))completionHandler {
    if (!_vroView) { if (completionHandler) completionHandler(NO, @"AR view not initialized"); return; }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) { if (completionHandler) completionHandler(NO, @"AR session not available"); return; }
    arSession->rvTrackCloudAnchorResolution(
        RVStdString(anchorId),
        (bool)success, confidence, matchCount, inlierCount, processingTimeMs,
        platform       ? std::string([platform UTF8String])       : "",
        externalUserId ? std::string([externalUserId UTF8String]) : "",
        [completionHandler](bool ok, std::string error) {
            if (completionHandler)
                completionHandler(ok, ok ? nil : [NSString stringWithUTF8String:error.c_str()]);
        });
}

#pragma mark - Scene Semantics API Methods

- (BOOL)isSemanticModeSupported {
    if (!_vroView) {
        return NO;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return NO;
    }

    return arSession->isSemanticModeSupported();
}

- (void)setSemanticModeEnabled:(BOOL)enabled {
    _pendingSemanticModeEnabled = enabled;

    if (!_vroView) {
        _needsSemanticModeApply = YES;
        RCTLogInfo(@"[ViroAR] Scene Semantics mode queued for later: %@", enabled ? @"enabled" : @"disabled");
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        _needsSemanticModeApply = YES;
        RCTLogInfo(@"[ViroAR] Scene Semantics mode queued for later: %@", enabled ? @"enabled" : @"disabled");
        return;
    }

    [self applySemanticModeEnabled];
}

- (void)applySemanticModeEnabled {
    if (!_vroView) {
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return;
    }

    arSession->setSemanticModeEnabled(_pendingSemanticModeEnabled);
    _needsSemanticModeApply = NO;
    RCTLogInfo(@"[ViroAR] Scene Semantics mode applied: %@", _pendingSemanticModeEnabled ? @"enabled" : @"disabled");
}

- (NSDictionary *)getSemanticLabelFractions {
    NSMutableDictionary *fractions = [NSMutableDictionary new];

    if (!_vroView) {
        return fractions;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return fractions;
    }

    // Get the current frame and extract semantic fractions
    std::unique_ptr<VROARFrame> &frame = arSession->getLastFrame();
    if (!frame) {
        return fractions;
    }

    // Get fractions for all semantic labels
    NSArray *labels = @[@"unlabeled", @"sky", @"building", @"tree", @"road",
                        @"sidewalk", @"terrain", @"structure", @"object",
                        @"vehicle", @"person", @"water"];

    for (int i = 0; i < labels.count; i++) {
        VROSemanticLabel label = static_cast<VROSemanticLabel>(i);
        float fraction = frame->getSemanticLabelFraction(label);
        [fractions setObject:@(fraction) forKey:labels[i]];
    }

    return fractions;
}

/*
 The current frame's whole depth map, with float buffers as base64 Float32 (little-endian),
 or nil when the frame has no depth.
 */
- (NSDictionary *)getDepthMap {
    if (!_vroView) {
        return nil;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return nil;
    }
    std::unique_ptr<VROARFrame> &frame = arSession->getLastFrame();
    VROARDepthMap map;
    if (!frame || !frame->getDepthMap(&map) || map.depth.empty()) {
        return nil;
    }

    NSMutableDictionary *result = [NSMutableDictionary new];
    result[@"source"] = [NSString stringWithUTF8String:map.source.c_str()];
    result[@"width"] = @(map.width);
    result[@"height"] = @(map.height);
    result[@"depth"] = [[NSData dataWithBytes:map.depth.data() length:map.depth.size() * sizeof(float)]
                        base64EncodedStringWithOptions:0];
    bool hasConfidence = !map.confidence.empty();
    result[@"confidenceWidth"] = @(hasConfidence ? map.confidenceWidth : 0);
    result[@"confidenceHeight"] = @(hasConfidence ? map.confidenceHeight : 0);
    if (hasConfidence) {
        result[@"confidence"] = [[NSData dataWithBytes:map.confidence.data()
                                                length:map.confidence.size() * sizeof(float)]
                                 base64EncodedStringWithOptions:0];
    }
    result[@"fx"] = @(map.fx);
    result[@"fy"] = @(map.fy);
    result[@"cx"] = @(map.cx);
    result[@"cy"] = @(map.cy);
    NSMutableArray *pose = [NSMutableArray arrayWithCapacity:16];
    for (int i = 0; i < 16; i++) {
        [pose addObject:@(map.cameraToWorld[i])];
    }
    result[@"cameraToWorld"] = pose;
    return result;
}

- (float)getSemanticLabelFraction:(NSString *)label {
    if (!_vroView) {
        return 0.0f;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
    if (!arSession) {
        return 0.0f;
    }

    std::unique_ptr<VROARFrame> &frame = arSession->getLastFrame();
    if (!frame) {
        return 0.0f;
    }

    // Convert label string to VROSemanticLabel enum
    VROSemanticLabel semanticLabel = VROSemanticLabel::Unlabeled;
    if ([label caseInsensitiveCompare:@"unlabeled"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Unlabeled;
    } else if ([label caseInsensitiveCompare:@"sky"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Sky;
    } else if ([label caseInsensitiveCompare:@"building"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Building;
    } else if ([label caseInsensitiveCompare:@"tree"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Tree;
    } else if ([label caseInsensitiveCompare:@"road"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Road;
    } else if ([label caseInsensitiveCompare:@"sidewalk"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Sidewalk;
    } else if ([label caseInsensitiveCompare:@"terrain"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Terrain;
    } else if ([label caseInsensitiveCompare:@"structure"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Structure;
    } else if ([label caseInsensitiveCompare:@"object"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Object;
    } else if ([label caseInsensitiveCompare:@"vehicle"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Vehicle;
    } else if ([label caseInsensitiveCompare:@"person"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Person;
    } else if ([label caseInsensitiveCompare:@"water"] == NSOrderedSame) {
        semanticLabel = VROSemanticLabel::Water;
    } else {
        RCTLogWarn(@"[ViroAR] Unknown semantic label: %@", label);
        return 0.0f;
    }

    return frame->getSemanticLabelFraction(semanticLabel);
}

#pragma mark - World Mesh API Methods

// WS-C: parses the CSV produced by rvMatrixToCsv() (virocore, VROARSessioniOS.cpp)
// back into a VROMatrix4f. Returns identity (and logs) if malformed.
static VROMatrix4f rvParseMatrixCsv(NSString *csv) {
    NSArray<NSString *> *parts = [csv componentsSeparatedByString:@","];
    if (parts.count != 16) {
        RCTLogWarn(@"[ViroAR] rvSnapshotWorldMeshToFile: malformed locationTransformCsv (%lu values, expected 16)",
                   (unsigned long)parts.count);
        return VROMatrix4f();
    }
    float values[16];
    for (int i = 0; i < 16; i++) {
        values[i] = [parts[i] floatValue];
    }
    return VROMatrix4f(values);
}

// WS-C: serialize the current world mesh to a temp file, ready to pass straight into
// rvUploadAsset(). The mesh is the one at the time of the call; simplifying and writing it happen
// on a background queue, since a whole room can take half a second or more. completion is called
// once, on any thread, with the path or with nil and the reason.
//
// The reason says which precondition failed: "the scene is not an AR scene" and "the mesh has no
// geometry yet" call for opposite responses from the caller.
- (void)rvSnapshotWorldMeshToFile:(NSString *)locationTransformCsv
                       completion:(void (^)(NSString *filePath, NSString *error))completion {
    if (!_vroView || !_currentScene || !locationTransformCsv) {
        completion(nil, @"The AR view is not ready, or no locationTransform was given");
        return;
    }

    std::shared_ptr<VROSceneController> sceneController = [_currentScene sceneController];
    if (!sceneController) {
        completion(nil, @"No scene is mounted");
        return;
    }

    std::shared_ptr<VROARScene> arScene = std::dynamic_pointer_cast<VROARScene>(sceneController->getScene());
    if (!arScene) {
        completion(nil, @"The mounted scene is not a ViroARScene");
        return;
    }

    std::shared_ptr<VROARWorldMesh> worldMesh = arScene->getWorldMesh();
    if (!worldMesh) {
        completion(nil, @"World mesh capture is off - set worldMeshEnabled before scanning");
        return;
    }

    // The block holds the mesh and not the VROARWorldMesh, which must not be destroyed there.
    std::shared_ptr<VROARDepthMesh> mesh = worldMesh->getCurrentMesh();
    const float voxelSize = worldMesh->getConfig().voxelSize;
    const VROMatrix4f locationTransform = rvParseMatrixCsv(locationTransformCsv);

    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        std::vector<uint8_t> bytes = VROARWorldMesh::serializeMesh(mesh, locationTransform, voxelSize);
        if (bytes.empty()) {
            completion(nil, @"The world mesh is still empty - this device needs LiDAR, and the mesh takes "
                             "a few seconds of looking around to accumulate");
            return;
        }

        NSData *data = [NSData dataWithBytesNoCopy:bytes.data() length:bytes.size() freeWhenDone:NO];
        NSString *fileName = [NSString stringWithFormat:@"rvmesh_%@.bin", [[NSUUID UUID] UUIDString]];
        NSString *filePath = [NSTemporaryDirectory() stringByAppendingPathComponent:fileName];
        if (![data writeToFile:filePath atomically:YES]) {
            completion(nil, @"Could not write the mesh to the temporary directory");
            return;
        }
        completion(filePath, nil);
    });
}

// WS-C: reverse of rvSnapshotWorldMeshToFile — load a resolved mesh snapshot
// and attach it for physics + visual occlusion. See VROARWorldMesh::
// attachResolvedMesh() for the (compile-verified only, not visually tested)
// occlusion geometry construction.
- (BOOL)rvLoadWorldMeshFromFile:(NSString *)filePath
              resolvedTransform:(NSString *)resolvedTransformCsv {
    if (!_vroView || !_currentScene || !filePath || !resolvedTransformCsv) {
        return NO;
    }

    std::shared_ptr<VROSceneController> sceneController = [_currentScene sceneController];
    if (!sceneController) {
        return NO;
    }

    std::shared_ptr<VROARScene> arScene = std::dynamic_pointer_cast<VROARScene>(sceneController->getScene());
    if (!arScene) {
        return NO;
    }

    std::shared_ptr<VROARWorldMesh> worldMesh = arScene->getWorldMesh();
    if (!worldMesh) {
        RCTLogWarn(@"[ViroAR] rvLoadWorldMeshFromFile: no world mesh — call setWorldMeshEnabled(true) first");
        return NO;
    }

    NSData *data = [NSData dataWithContentsOfFile:filePath];
    if (!data) {
        return NO;
    }
    std::vector<uint8_t> bytes((const uint8_t *)data.bytes, (const uint8_t *)data.bytes + data.length);

    VROMatrix4f resolvedTransform = rvParseMatrixCsv(resolvedTransformCsv);
    std::shared_ptr<VROARDepthMesh> mesh = VROARWorldMesh::loadMeshSnapshot(bytes, resolvedTransform);
    if (!mesh) {
        return NO;
    }

    worldMesh->attachResolvedMesh(mesh, arScene);
    return YES;
}

- (void)setWorldMeshEnabled:(BOOL)worldMeshEnabled {
    _worldMeshEnabled = worldMeshEnabled;
    _pendingWorldMeshEnabled = worldMeshEnabled;

    if (!_vroView || !_currentScene) {
        _needsWorldMeshApply = YES;
        RCTLogInfo(@"[ViroAR] World mesh mode queued for later: %@", worldMeshEnabled ? @"enabled" : @"disabled");
        return;
    }

    [self applyWorldMeshEnabled];
}

- (void)setWorldMeshConfig:(NSDictionary *)worldMeshConfig {
    _worldMeshConfig = worldMeshConfig;

    if (worldMeshConfig) {
        // Parse config from dictionary
        if (worldMeshConfig[@"stride"]) {
            _worldMeshConfigCpp.stride = [worldMeshConfig[@"stride"] intValue];
        }
        if (worldMeshConfig[@"minConfidence"]) {
            _worldMeshConfigCpp.minConfidence = [worldMeshConfig[@"minConfidence"] floatValue];
        }
        if (worldMeshConfig[@"maxDepth"]) {
            _worldMeshConfigCpp.maxDepth = [worldMeshConfig[@"maxDepth"] floatValue];
        }
        if (worldMeshConfig[@"updateIntervalMs"]) {
            _worldMeshConfigCpp.updateIntervalMs = [worldMeshConfig[@"updateIntervalMs"] doubleValue];
        }
        if (worldMeshConfig[@"meshPersistenceMs"]) {
            _worldMeshConfigCpp.meshPersistenceMs = [worldMeshConfig[@"meshPersistenceMs"] doubleValue];
        }
        if (worldMeshConfig[@"friction"]) {
            _worldMeshConfigCpp.friction = [worldMeshConfig[@"friction"] floatValue];
        }
        if (worldMeshConfig[@"restitution"]) {
            _worldMeshConfigCpp.restitution = [worldMeshConfig[@"restitution"] floatValue];
        }
        if (worldMeshConfig[@"collisionTag"]) {
            _worldMeshConfigCpp.collisionTag = std::string([worldMeshConfig[@"collisionTag"] UTF8String]);
        }
        if (worldMeshConfig[@"debugDrawEnabled"]) {
            _worldMeshConfigCpp.debugDrawEnabled = [worldMeshConfig[@"debugDrawEnabled"] boolValue];
        }
        if (worldMeshConfig[@"debugDrawColor"]) {
            CGFloat red, green, blue, alpha;
            UIColor *color = [RCTConvert UIColor:worldMeshConfig[@"debugDrawColor"]];
            if ([color getRed:&red green:&green blue:&blue alpha:&alpha]) {
                _worldMeshConfigCpp.debugDrawColor = VROVector3f(red, green, blue);
            }
        }
        // Fusion across frames. Only the depth-image and monocular paths use these; on a LiDAR
        // device ARKit owns the accumulation and they are ignored. A voxel size or budget of 0
        // keeps the current value, as on Android — a 0 MB budget used to reach the volume as 1 MB
        // here and start evicting the room almost at once.
        if (worldMeshConfig[@"accumulate"]) {
            _worldMeshConfigCpp.accumulate = [worldMeshConfig[@"accumulate"] boolValue];
        }
        if (worldMeshConfig[@"voxelSize"] && [worldMeshConfig[@"voxelSize"] floatValue] > 0) {
            _worldMeshConfigCpp.voxelSize = [worldMeshConfig[@"voxelSize"] floatValue];
        }
        if (worldMeshConfig[@"maxMemoryMB"] && [worldMeshConfig[@"maxMemoryMB"] intValue] > 0) {
            _worldMeshConfigCpp.maxMemoryMB = [worldMeshConfig[@"maxMemoryMB"] intValue];
        }
    }

    // Apply to AR scene if ready
    if (_vroView && _currentScene) {
        std::shared_ptr<VROSceneController> sceneController = [_currentScene sceneController];
        if (sceneController) {
            std::shared_ptr<VROARScene> arScene = std::dynamic_pointer_cast<VROARScene>(sceneController->getScene());
            if (arScene) {
                arScene->setWorldMeshConfig(_worldMeshConfigCpp);
            }
        }
    }
}

- (void)applyWorldMeshEnabled {
    if (!_vroView || !_currentScene) {
        return;
    }

    std::shared_ptr<VROSceneController> sceneController = [_currentScene sceneController];
    if (!sceneController) {
        return;
    }

    std::shared_ptr<VROARScene> arScene = std::dynamic_pointer_cast<VROARScene>(sceneController->getScene());
    if (!arScene) {
        return;
    }

    // Apply config first, then enable
    arScene->setWorldMeshConfig(_worldMeshConfigCpp);
    arScene->setWorldMeshEnabled(_pendingWorldMeshEnabled);
    _needsWorldMeshApply = NO;

    RCTLogInfo(@"[ViroAR] World mesh applied: %@", _pendingWorldMeshEnabled ? @"enabled" : @"disabled");
}

#pragma mark - Monocular Depth Estimation API Methods

- (void)setPreferMonocularDepth:(BOOL)prefer {
    if (!_vroView) {
        _pendingPreferMonocularDepth = prefer;
        _hasPendingPreferMonocularDepth = YES;
        return;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    [viewAR setPreferMonocularDepth:prefer];
    RCTLogInfo(@"[ViroAR] Prefer monocular depth %@", prefer ? @"enabled" : @"disabled");
}

- (void)setMonocularDepthScale:(float)scale {
    if (!_vroView) {
        _monocularDepthScale = scale;
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    [viewAR setMonocularDepthScale:scale];
}

- (void)setMonocularDepthTargetFPS:(int)fps {
    if (!_vroView) {
        _monocularDepthTargetFPS = fps;
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    [viewAR setMonocularDepthTargetFPS:fps];
}

- (void)setMaxFrameRate:(NSInteger)maxFrameRate {
    _maxFrameRate = maxFrameRate;
    [(VROViewAR *) _vroView setPreferredFrameRate:maxFrameRate];
}

#pragma mark - Body tracking

- (void)setBodyTrackingEnabled:(BOOL)enabled {
    if (enabled == _bodyTrackingEnabled) {
        return;
    }
    _bodyTrackingEnabled = enabled;
    if (_vroView) {
        [self applyBodyTracking];
    }
}

- (void)applyBodyTracking {
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    [viewAR setBodyTrackingEnabled:_bodyTrackingEnabled];

    // The new configuration starts from ARKit's defaults.
    std::shared_ptr<VROARSession> session = [viewAR getARSession];
    if (session) {
        session->setAutofocus(_autofocus);
        session->setVideoQuality(_vroVideoQuality);
        session->setNumberOfTrackedImages(_numberOfTrackedImages);
    }

    if (_bodyTrackingEnabled && !VROARSessioniOS::isBodyTrackingSupported()) {
        // onBodyTracking may be set after this prop, in the same update.
        __weak VRTARSceneNavigator *weakSelf = self;
        dispatch_async(dispatch_get_main_queue(), ^{
            VRTARSceneNavigator *navigator = weakSelf;
            if (navigator.onBodyTracking) {
                navigator.onBodyTracking(@{@"supported" : @NO, @"bodies" : @[]});
            }
        });
    }
}

// Called 30 times a second.
- (void)sendBodies {
    if (!self.onBodyTracking || (!_bodyTrackingEnabled && !_sentBodies)) {
        return;
    }
    std::shared_ptr<VROARSessioniOS> session =
        std::static_pointer_cast<VROARSessioniOS>([(VROViewAR *) _vroView getARSession]);
    if (!session) {
        return;
    }

    NSMutableArray *bodies = [NSMutableArray array];
    for (const VROARSessioniOS::Body &body : session->getBodies()) {
        NSMutableDictionary *joints = [NSMutableDictionary dictionary];
        for (const VROARSessioniOS::BodyJoint &joint : body.joints) {
            VROVector3f position = joint.transform.extractTranslation();
            VROQuaternion rotation = joint.transform.extractRotation(joint.transform.extractScale());
            NSMutableDictionary *entry = [@{
                @"position" : @[@(position.x), @(position.y), @(position.z)],
                @"rotation" : @[@(rotation.X), @(rotation.Y), @(rotation.Z), @(rotation.W)],
            } mutableCopy];
            if (joint.parent) {
                entry[@"parent"] = @(joint.parent);
            }
            joints[@(joint.name)] = entry;
        }
        [bodies addObject:@{@"id" : @(body.id.c_str()),
                            @"tracked" : @(body.tracked),
                            @"scale" : @(body.scale),
                            @"joints" : joints}];
    }
    if (bodies.count == 0 && !_sentBodies) {
        return;
    }
    _sentBodies = bodies.count > 0;
    self.onBodyTracking(@{@"supported" : @YES, @"bodies" : bodies});
}

- (void)setFrontCameraEnabled:(BOOL)enabled {
    if (!_vroView) {
        _frontCameraEnabled = enabled;
        return;
    }
    VROViewAR *viewAR = (VROViewAR *) _vroView;
    [viewAR setFrontCameraEnabled:enabled];
}

- (BOOL)isPreferMonocularDepth {
    if (!_vroView) {
        return NO;
    }

    VROViewAR *viewAR = (VROViewAR *) _vroView;
    return [viewAR isPreferMonocularDepth];
}

#pragma mark RCTInvalidating methods

- (void)invalidate {
    if (_vroView) {
        // pause the view before removing it.
        VROViewAR *viewAR = (VROViewAR *)_vroView;
        [viewAR setPaused:YES];

        // Properly terminate the AR session and clean up GL resources
        @try {
            std::shared_ptr<VROARSession> arSession = [viewAR getARSession];
            if (arSession) {
                arSession->pause();
            }
            // Always call deleteGL to ensure proper resource cleanup
            [viewAR deleteGL];
        } @catch (NSException *exception) {
            NSLog(@"Error terminating AR session during invalidate: %@", exception.reason);
        }
    }

    // Destroy the EAGLContext to release GPU resources
    if (_eaglContext) {
        if ([EAGLContext currentContext] == _eaglContext) {
            [EAGLContext setCurrentContext:nil];
        }
        _eaglContext = nil;
    }

    //NOTE: DO NOT NULL OUT _currentViews here, that will cause a memory leak and prevent child views from being released.
    _currentScene = nil;
    _vroView = nil;
    _childViews = nil;
}
@end
