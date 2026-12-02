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

#import "ViroViewManager.h"

#import <objc/runtime.h>
#import <React/RCTBridge.h>
#import <React/RCTConvert.h>
#import <React/RCTEventDispatcher.h>
#import <React/RCTLog.h>
#import <React/RCTShadowView.h>
#import <React/RCTUIManager.h>
#import <React/RCTUIManagerUtils.h>
#import <React/RCTUtils.h>
#import <React/RCTView.h>
#import <React/UIView+React.h>

#import "VRTView.h"
#import "VRTShadowView.h"
#import "VRTNode.h"
#import "VRTFabricCrashFix.h"

// Inline Fabric crash fix implementation
@interface ViroCrashFix : NSObject
+ (void)installCrashFix;
@end

@implementation ViroCrashFix

+ (void)installCrashFix {
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        [self swizzleRemoveFromSuperview];
    });
}

+ (void)swizzleRemoveFromSuperview {
    Class viewClass = [UIView class];
    SEL originalSelector = @selector(removeFromSuperview);
    SEL swizzledSelector = @selector(viro_safeRemoveFromSuperview);
    
    Method originalMethod = class_getInstanceMethod(viewClass, originalSelector);
    Method swizzledMethod = class_getInstanceMethod(viewClass, swizzledSelector);
    
    if (originalMethod && swizzledMethod) {
        method_exchangeImplementations(originalMethod, swizzledMethod);
    }
}

@end

@implementation UIView (ViroCrashFix)

- (void)viro_safeRemoveFromSuperview {
    @try {
        if (!self) {
            return;
        }

        // Same reasoning as VRTFabricCrashFix: this swizzles UIView itself, so it must leave
        // Apple's own views untouched.
        if (!VRTIsAppleOwnedClass([self class])) {
            // Clear pointer interactions that cause the crash
            if ([self respondsToSelector:@selector(interactions)]) {
                @try {
                    self.interactions = @[];
                } @catch (NSException *exception) {
                    // Only log errors for debugging
                    NSLog(@"VRT: Error clearing interactions: %@", exception.reason);
                }
            }
        }

        // Load-bearing, as in VRTFabricCrashFix: see issue #324.
        if (!self.superview) {
            return; // Already removed
        }
        
        [self viro_safeRemoveFromSuperview]; // This calls the original method
        
    } @catch (NSException *exception) {
        // Log critical errors that would have caused crashes
        NSLog(@"VRT: Prevented crash in removeFromSuperview: %@", exception.reason);
    }
}

@end


@implementation RCTConvert(UIAccessibilityTraits)

RCT_MULTI_ENUM_CONVERTER(UIAccessibilityTraits, (@{
                                                   @"none": @(UIAccessibilityTraitNone),
                                                   @"button": @(UIAccessibilityTraitButton),
                                                   @"link": @(UIAccessibilityTraitLink),
                                                   @"header": @(UIAccessibilityTraitHeader),
                                                   @"search": @(UIAccessibilityTraitSearchField),
                                                   @"image": @(UIAccessibilityTraitImage),
                                                   @"selected": @(UIAccessibilityTraitSelected),
                                                   @"plays": @(UIAccessibilityTraitPlaysSound),
                                                   @"key": @(UIAccessibilityTraitKeyboardKey),
                                                   @"text": @(UIAccessibilityTraitStaticText),
                                                   @"summary": @(UIAccessibilityTraitSummaryElement),
                                                   @"disabled": @(UIAccessibilityTraitNotEnabled),
                                                   @"frequentUpdates": @(UIAccessibilityTraitUpdatesFrequently),
                                                   @"startsMedia": @(UIAccessibilityTraitStartsMediaSession),
                                                   @"adjustable": @(UIAccessibilityTraitAdjustable),
                                                   @"allowsDirectInteraction": @(UIAccessibilityTraitAllowsDirectInteraction),
                                                   @"pageTurn": @(UIAccessibilityTraitCausesPageTurn),
                                                   @"switch": @(SwitchAccessibilityTrait),
                                                   @"tabbar": @(UIAccessibilityTraitTabBar),
                                                   @"tablist" : @(UIAccessibilityTraitNone),
                                                   }), UIAccessibilityTraitNone, unsignedLongLongValue)

@end

@implementation ViroViewManager


RCT_EXPORT_MODULE()

- (dispatch_queue_t)methodQueue
{
    
    return RCTGetUIManagerQueue();
}

- (VRTView *)viewWithProps:(NSDictionary *)props
{
    return [self view];
}

- (VRTView *)view
{
    // Install the Fabric crash fix on first view creation
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        [ViroCrashFix installCrashFix];
    });
    
    VRTView *view = [VRTView new];
    // Add a flag to track if we're in recycling mode - for Fabric compatibility
    objc_setAssociatedObject(view, "ViroSafeForRecycling", @YES, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    return view;
}

- (VRTShadowView *)shadowView
{
    return [VRTShadowView new];
}

- (NSArray *)customBubblingEventTypes
{
    return @[
             
             // Generic events
             @"press",
             @"change",
             @"change",
             @"focus",
             @"blur",
             @"submitEditing",
             @"endEditing",
             
             // Touch events
             @"touchStart",
             @"touchMove",
             @"touchCancel",
             @"touchEnd",
             ];
}

- (NSArray *)customDirectEventTypes
{
    return @[
             @"layout",
             @"accessibilityTap",
             @"magicTap",
             ];
}

-(BOOL)isRootFlexBoxPanel {
    return NO;
}

#pragma mark - ViroView properties

RCT_EXPORT_VIEW_PROPERTY(transformBehaviors, NSArray<NSString *>)

#pragma mark - View properties


#pragma mark - ShadowView properties

RCT_EXPORT_SHADOW_PROPERTY(top, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(right, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(bottom, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(left, YGValue);

RCT_EXPORT_SHADOW_PROPERTY(width, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(height, YGValue)

RCT_EXPORT_SHADOW_PROPERTY(minWidth, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(maxWidth, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(minHeight, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(maxHeight, YGValue)

RCT_EXPORT_SHADOW_PROPERTY(borderTopWidth, float)
RCT_EXPORT_SHADOW_PROPERTY(borderRightWidth, float)
RCT_EXPORT_SHADOW_PROPERTY(borderBottomWidth, float)
RCT_EXPORT_SHADOW_PROPERTY(borderLeftWidth, float)
RCT_EXPORT_SHADOW_PROPERTY(borderWidth, float)

RCT_EXPORT_SHADOW_PROPERTY(marginTop, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(marginRight, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(marginBottom, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(marginLeft, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(marginVertical, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(marginHorizontal, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(margin, YGValue)

RCT_EXPORT_SHADOW_PROPERTY(paddingTop, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(paddingRight, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(paddingBottom, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(paddingLeft, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(paddingVertical, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(paddingHorizontal, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(padding, YGValue)


RCT_EXPORT_SHADOW_PROPERTY(flex, float)
RCT_EXPORT_SHADOW_PROPERTY(flexGrow, float)
RCT_EXPORT_SHADOW_PROPERTY(flexShrink, float)
RCT_EXPORT_SHADOW_PROPERTY(flexBasis, YGValue)
RCT_EXPORT_SHADOW_PROPERTY(flexDirection, YGFlexDirection)
RCT_EXPORT_SHADOW_PROPERTY(flexWrap, YGWrap)
RCT_EXPORT_SHADOW_PROPERTY(justifyContent, YGJustify)
RCT_EXPORT_SHADOW_PROPERTY(alignItems, YGAlign)
RCT_EXPORT_SHADOW_PROPERTY(alignSelf, YGAlign)
RCT_EXPORT_SHADOW_PROPERTY(position, NSNumberArray)
RCT_EXPORT_SHADOW_PROPERTY(aspectRatio, float)

RCT_EXPORT_SHADOW_PROPERTY(overflow, YGOverflow)

RCT_EXPORT_SHADOW_PROPERTY(onLayout, BOOL)

RCT_EXPORT_SHADOW_PROPERTY(direction, NSNumberArray)

#pragma mark - Reconciler-free commands

/*
 These back ViroGameLoopUtils. They exist so a per-frame transform update, or a
 switch of animation clip, does not have to go through setState and the
 reconciler: the setters below write straight to the VRONode, and the animation
 commands drive the node's VRTNodeAnimation as the `animation` prop does.

 The names are shared with ViroGameLoopUtils.ts and with ViroCommands.java and
 VRTNodeManager.java on Android; __test__/nodeCommandParity.test.ts fails if one
 side adds a command alone.

 They live on ViroViewManager rather than on each node manager because every
 node manager inherits from it, and RCTModuleData walks the class hierarchy when
 it collects exported methods.
 */

static void VRTDispatchNodeCommand(RCTBridge *bridge, NSNumber *reactTag, NSString *name,
                                   void (^apply)(VRTNode *node)) {
    [bridge.uiManager addUIBlock:^(__unused RCTUIManager *uiManager,
                                   NSDictionary<NSNumber *, UIView *> *viewRegistry) {
        UIView *view = viewRegistry[reactTag];
        if (view == nil) {
            // The node unmounted between the call and this block: drop the command.
            return;
        }
        if (![view isKindOfClass:[VRTNode class]]) {
            RCTLogError(@"%@ expects a Viro node, got: %@", name, view);
            return;
        }
        apply((VRTNode *)view);
    }];
}

// The command args arrive flattened ([x, y, z]), matching ViroGameLoopUtils.ts and
// VRTNodeManager on Android. The interop layer prepends the react tag, so each method
// takes the tag plus three numbers. Keep these three in step with both of those.
RCT_EXPORT_METHOD(setPosition:(nonnull NSNumber *)reactTag
                            x:(nonnull NSNumber *)x
                            y:(nonnull NSNumber *)y
                            z:(nonnull NSNumber *)z)
{
    NSArray<NSNumber *> *position = @[x, y, z];
    VRTDispatchNodeCommand(self.bridge, reactTag, @"setPosition", ^(VRTNode *node) {
        node.position = position;
    });
}

// Euler degrees, matching the rotation prop.
RCT_EXPORT_METHOD(setRotationEuler:(nonnull NSNumber *)reactTag
                                 x:(nonnull NSNumber *)x
                                 y:(nonnull NSNumber *)y
                                 z:(nonnull NSNumber *)z)
{
    NSArray<NSNumber *> *rotation = @[x, y, z];
    VRTDispatchNodeCommand(self.bridge, reactTag, @"setRotationEuler", ^(VRTNode *node) {
        node.rotation = rotation;
    });
}

RCT_EXPORT_METHOD(setScale:(nonnull NSNumber *)reactTag
                         x:(nonnull NSNumber *)x
                         y:(nonnull NSNumber *)y
                         z:(nonnull NSNumber *)z)
{
    NSArray<NSNumber *> *scale = @[x, y, z];
    VRTDispatchNodeCommand(self.bridge, reactTag, @"setScale", ^(VRTNode *node) {
        node.scale = scale;
    });
}

// Args, flattened as above: [name, loop, delayMs, durationMs (-1 for the clip's
// own), restart]. Booleans arrive as NSNumber.
RCT_EXPORT_METHOD(playAnimation:(nonnull NSNumber *)reactTag
                           name:(NSString *)name
                           loop:(nonnull NSNumber *)loop
                        delayMs:(nonnull NSNumber *)delayMs
                     durationMs:(nonnull NSNumber *)durationMs
                        restart:(nonnull NSNumber *)restart)
{
    VRTDispatchNodeCommand(self.bridge, reactTag, @"playAnimation", ^(VRTNode *node) {
        [node playAnimationCommand:name
                              loop:[loop boolValue]
                             delay:[delayMs floatValue]
                          duration:[durationMs floatValue]
                           restart:[restart boolValue]];
    });
}

// Args: [reset]. False pauses and keeps the pose; true ends the clip.
RCT_EXPORT_METHOD(stopAnimation:(nonnull NSNumber *)reactTag
                          reset:(nonnull NSNumber *)reset)
{
    VRTDispatchNodeCommand(self.bridge, reactTag, @"stopAnimation", ^(VRTNode *node) {
        [node stopAnimationCommand:[reset boolValue]];
    });
}

@end
