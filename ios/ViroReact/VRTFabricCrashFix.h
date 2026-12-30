//
//  VRTFabricCrashFix.h
//  ViroReact
//
//  Fixes for how React Native's interop layer (Fabric) mounts Viro's views
//

#import <Foundation/Foundation.h>

@interface VRTFabricCrashFix : NSObject

/// Installed with the first Viro view, whatever its navigator.
+ (void)installInteropChildMountFix;

@end
