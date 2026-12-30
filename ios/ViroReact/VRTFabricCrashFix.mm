//
//  VRTFabricCrashFix.mm
//  ViroReact
//
//  Fixes for how React Native's interop layer (Fabric) mounts Viro's views
//

#import "VRTFabricCrashFix.h"
#import "VRTView.h"
#import <objc/runtime.h>

@implementation VRTFabricCrashFix

+ (void)installInteropChildMountFix {
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        [self swizzleInteropChildMount];
    });
}

// React Native's interop layer adds a new child to a legacy view at once only when the child
// is the last one. Any other index is queued until the parent's next finalizeUpdates, which
// runs only when the parent's own props change, so a Viro component mounted before a sibling
// that is already there (a card that appears while a later node stays) was never added to its
// parent and drew nothing. A Viro parent takes the child at once at any index it holds.
+ (void)swizzleInteropChildMount {
    Class interopClass = NSClassFromString(@"RCTLegacyViewManagerInteropComponentView");
    SEL selector = NSSelectorFromString(@"mountChildComponentView:index:");
    Method method = class_getInstanceMethod(interopClass, selector);
    Ivar adapterIvar = class_getInstanceVariable(interopClass, "_adapter");
    if (!method || !adapterIvar) {
        return;
    }

    typedef void (*MountIMP)(id, SEL, UIView *, NSInteger);
    MountIMP original = (MountIMP)method_getImplementation(method);
    IMP replacement = imp_implementationWithBlock(^(UIView *parent, UIView *child, NSInteger index) {
        id adapter = object_getIvar(parent, adapterIvar);
        UIView *paperView = adapter ? [adapter valueForKey:@"paperView"] : nil;
        if ([paperView isKindOfClass:[VRTView class]] && index >= 0 &&
            index < (NSInteger)[paperView reactSubviews].count) {
            UIView *target = [child isKindOfClass:interopClass] ? [child valueForKey:@"contentView"] : child;
            if (target) {
                [paperView insertReactSubview:target atIndex:index];
                [paperView didUpdateReactSubviews];
                return;
            }
        }
        original(parent, selector, child, index);
    });
    method_setImplementation(method, replacement);
}

@end
