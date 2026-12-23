//
//  VROSceneMeshBridge.mm
//  ViroReact
//
//  Copyright © 2026 ReactVision. All rights reserved.
//

#import "VROSceneMeshBridge.h"

@implementation VROSceneMeshBridge

+ (VROSceneMeshBridge *)shared {
    static VROSceneMeshBridge *instance = nil;
    static dispatch_once_t once;
    dispatch_once(&once, ^{ instance = [[VROSceneMeshBridge alloc] init]; });
    return instance;
}

- (void)reset {
    self.supported       = NO;
    self.running         = NO;
    self.anchorCount     = 0;
    self.triangleCount   = 0;
    self.startHandler    = nil;
    self.snapshotHandler = nil;
}

@end
