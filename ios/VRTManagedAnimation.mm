//
//  VRTManagedAnimation.m
//  ViroReact
//
//  Created by Raj Advani on 7/21/17.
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

#import "VRTManagedAnimation.h"
#if TARGET_OS_VISION
#import "VRORendererBridge.h"
#endif

enum class VRTAnimationState {
    Scheduled,
    Running,
    Paused,
    Terminated
};

/*
 Run a pause, resume or terminate where the renderer's transactions live. On iOS
 that is the main thread, which is where we are. On visionOS they are in the
 render thread's thread_local storage, so a call from here would find no
 transaction and do nothing; the render-thread queue is first in, first out, so a
 terminate queued here still runs before the execute of the clip that replaces it.
 */
static void VRTRunAnimationOp(dispatch_block_t op) {
#if TARGET_OS_VISION
    [VRORendererBridge runOnRenderThread:op];
#else
    op();
#endif
}

@interface VRTManagedAnimation ()

@property (readwrite, nonatomic) VRTAnimationState state;
@property (readwrite, nonatomic) std::shared_ptr<VROExecutableAnimation> executableAnimation;
@property (readwrite, nonatomic) BOOL commandOwned;

@end

@implementation VRTManagedAnimation {
    // Loaded by a command to check its clip exists; the next start uses it
    // instead of loading again.
    std::shared_ptr<VROExecutableAnimation> _preloadedAnimation;
    // Bumped when a command interrupts, so a start still waiting to retry for
    // the animation it replaced gives up instead of resetting the new one's state.
    NSUInteger _startGeneration;
    // YES while the node's own transform is captured as its rest pose, from the
    // start of the first command clip that moves the node itself until a reset
    // (or the prop) ends it.
    BOOL _ownRestPoseCaptured;
}

- (id)init {
    self = [super init];
    if (self) {
        self.delay = -1.0f;
        self.durationOverride = -1.0f;
        self.loop = false;
        self.run = false;
        self.state = VRTAnimationState::Terminated;
        self.interruptible = NO;
    }
    return self;
}

- (void)dealloc {
    // Cleanup any transactions that were paused
    if (self.executableAnimation) {
        self.executableAnimation->terminate(true);
        self.executableAnimation.reset();
    }
}

- (std::shared_ptr<VROExecutableAnimation>)loadAnimation {
    return nullptr;
}

- (BOOL)clipMovesNode {
    return YES;
}

- (void)handleLoadAnimation {
    if (_preloadedAnimation) {
        self.executableAnimation = _preloadedAnimation;
        _preloadedAnimation.reset();
        return;
    }
    self.executableAnimation = [self loadAnimation];
}

#pragma mark - Reconciler-free commands

- (BOOL)isPlaying {
    return self.state == VRTAnimationState::Running || self.state == VRTAnimationState::Scheduled;
}

- (BOOL)isPaused {
    return self.state == VRTAnimationState::Paused;
}

/*
 End the current animation where it is, in any state, leaving Terminated. It does
 not jump to the end, so the renderer calls no finish callback and the next clip
 starts from the pose this one reached.
 */
- (void)interruptForCommand {
    [NSObject cancelPreviousPerformRequestsWithTarget:self selector:@selector(startAnimation) object:self];
    _preloadedAnimation.reset();
    _startGeneration++;

    if ((self.state == VRTAnimationState::Running || self.state == VRTAnimationState::Paused)
        && self.executableAnimation) {
        std::shared_ptr<VROExecutableAnimation> interrupted = self.executableAnimation;
        self.executableAnimation = nullptr;
        VRTRunAnimationOp(^{
            interrupted->terminate(false);
        });
    }
    self.state = VRTAnimationState::Terminated;
}

- (void)playFromCommand:(std::shared_ptr<VROExecutableAnimation>)animation
                   loop:(BOOL)loop
                  delay:(float)delay
               duration:(float)duration {
    [self interruptForCommand];
    self.commandOwned = YES;
    // Run where the clip will execute, ahead of it, so it records the transform
    // the node had before the clip started.
    std::shared_ptr<VRONode> node = self.node.lock();
    if (node && [self clipMovesNode] && !_ownRestPoseCaptured) {
        _ownRestPoseCaptured = YES;
        VRTRunAnimationOp(^{
            node->captureRestPose(false);
        });
    }
    _preloadedAnimation = animation;
    self.loop = loop;
    self.delay = delay;
    self.durationOverride = duration < 0 ? -1 : duration;
    self.run = YES;
    [self playAnimation];
}

- (void)resumeFromCommand:(BOOL)loop {
    if (self.state != VRTAnimationState::Paused || !self.executableAnimation) {
        return;
    }
    self.commandOwned = YES;
    self.loop = loop;
    self.run = YES;
    std::shared_ptr<VROExecutableAnimation> animation = self.executableAnimation;
    VRTRunAnimationOp(^{
        animation->resume();
    });
    self.state = VRTAnimationState::Running;
}

- (void)stopFromCommand:(BOOL)reset {
    self.commandOwned = YES;
    self.run = NO;
    if (reset) {
        [self interruptForCommand];
        [self resetToRestPose];
    }
    else if (self.state == VRTAnimationState::Running && self.executableAnimation) {
        std::shared_ptr<VROExecutableAnimation> animation = self.executableAnimation;
        VRTRunAnimationOp(^{
            animation->pause();
        });
        self.state = VRTAnimationState::Paused;
    }
    else if (self.state == VRTAnimationState::Scheduled) {
        [NSObject cancelPreviousPerformRequestsWithTarget:self selector:@selector(startAnimation) object:self];
        self.state = VRTAnimationState::Terminated;
    }
}

/*
 Return the node to its rest pose: the model it shows to the pose it loaded in
 (a skinned model to its bind pose), and the node itself to the transform it had
 before the first command clip that moved it. Queued after the terminate
 interruptForCommand has just queued, in the same place, so the clip cannot
 write over the reset.
 */
- (void)resetToRestPose {
    BOOL clearOwn = _ownRestPoseCaptured;
    _ownRestPoseCaptured = NO;
    std::shared_ptr<VRONode> node = self.node.lock();
    if (!node) {
        return;
    }
    VRTRunAnimationOp(^{
        node->resetToRestPose();
        if (clearOwn) {
            node->clearRestPose();
        }
    });
}

// Forget the node's own captured transform, so a later reset leaves it to the app.
- (void)releaseOwnRestPose {
    if (!_ownRestPoseCaptured) {
        return;
    }
    _ownRestPoseCaptured = NO;
    std::shared_ptr<VRONode> node = self.node.lock();
    if (!node) {
        return;
    }
    VRTRunAnimationOp(^{
        node->clearRestPose();
    });
}

- (void)releaseCommand {
    if (!self.commandOwned) {
        return;
    }
    [self interruptForCommand];
    [self releaseOwnRestPose];
    self.commandOwned = NO;
}

- (void)parseFromDictionary:(NSDictionary *)dictionary {
    if (!dictionary || [dictionary count] == 0) {
        self.loop = NO;
        self.run = NO;
        self.delay = -1;
        self.durationOverride = -1;
        self.interruptible = NO;
    }
    else {
        id delayValue = [dictionary objectForKey:@"delay"];
        if (delayValue != nil) {
            self.delay = [delayValue floatValue];
        } else {
            self.delay = -1;
        }
        
        id durationValue = [dictionary objectForKey:@"duration"];
        if (durationValue != nil) {
            self.durationOverride = [durationValue floatValue];
        } else {
            self.durationOverride = -1;
        }
        
        self.loop = [[dictionary objectForKey:@"loop"] boolValue];
        self.run = [[dictionary objectForKey:@"run"] boolValue];
        id interruptible = [dictionary objectForKey:@"interruptible"];
        if (interruptible != nil) {
            self.interruptible = [interruptible boolValue];
        }
    }
}

- (void)updateAnimation {
    if (self.run) {
        [self playAnimation];
    }
    else {
        [self pauseAnimation];
    }
}

/*
 Plays the animation. If the animation is paused, resumes the animation.
 Otherwise starts a new animation if is not running. If there is a delay
 associated with this VRTAnimatedComponent, we start a new animation with the
 given delay.
 */
- (void)playAnimation {
    
    //If current animation is running and is allowed to be interrupted, then terminate it.
    if(self.state == VRTAnimationState::Running && self.interruptible == YES) {
        self.executableAnimation->terminate(!self.interruptible);
        self.state = VRTAnimationState::Terminated;
    }
    
    if (self.state == VRTAnimationState::Paused) {
        self.executableAnimation->resume();
        self.state = VRTAnimationState::Running;
    }
    else if (self.state == VRTAnimationState::Terminated) {
        self.state = VRTAnimationState::Scheduled;
        if(self.delay <= 0) {
            // start animation right away if there is no delay.
            [self startAnimation];
        }else {
            [self performSelector:@selector(startAnimation) withObject:self afterDelay:self.delay / 1000.0];
        }
    }
}

- (void)pauseAnimation {
    if (self.state == VRTAnimationState::Running) {
        self.executableAnimation->pause();
        self.state = VRTAnimationState::Paused;
    }
    else if (self.state == VRTAnimationState::Scheduled) {
        [NSObject cancelPreviousPerformRequestsWithTarget:self selector:@selector(startAnimation) object:self];
        self.state = VRTAnimationState::Terminated;
    }
}

- (void)startAnimation {
    [self startAnimationWithRetryCount:0];
}

- (void)startAnimationWithRetryCount:(int)retryCount {
    if (self.state != VRTAnimationState::Scheduled) {
        self.state = VRTAnimationState::Terminated;
        return;
    }

    std::shared_ptr<VRONode> node = self.node.lock();
    if (!node) {
        self.state = VRTAnimationState::Terminated;
        return;
    }

    [self handleLoadAnimation];
    if (!self.executableAnimation) {
        // Animation may not be registered yet (race condition with JS registration)
        // Retry up to 10 times with a longer delay
        if (retryCount < 10) {
            NSUInteger generation = _startGeneration;
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.2 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
                if (generation != self->_startGeneration) {
                    return;
                }
                [self startAnimationWithRetryCount:retryCount + 1];
            });
            return;
        }
        self.state = VRTAnimationState::Terminated;
        return;
    }
    // A command's clip calls no prop callbacks; the flag is read now, for this run.
    BOOL sendEvents = !self.commandOwned;
    if (self.onStart && sendEvents) {
        self.onStart(nil);
    }
    
    __weak VRTManagedAnimation *weakSelf = self;
    std::shared_ptr<VROExecutableAnimation> animation = _executableAnimation;
    
    if (self.durationOverride > -1) {
        animation->setDuration(self.durationOverride / 1000.0f);
    }
    // The completion hop back to the main queue is not incidental: onAnimationFinish fires the
    // onFinish React event and may restart a looping animation, and neither belongs on the
    // render thread.
    auto onFinish = [weakSelf, animation, sendEvents] {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (weakSelf) {
                [weakSelf onAnimationFinish:animation sendEvents:sendEvents];
            }
        });
    };

#if TARGET_OS_VISION
    // VROAnimatable::animate() drops any animation started off the renderer thread — it calls
    // onTermination() and the property snaps to its final value. React starts animations from the
    // main thread, so on visionOS every `animation` prop rendered its node correctly and then sat
    // there without moving. Hand the execute to the render thread, where the transaction it opens
    // lives in the same thread_local storage that update() advances.
    [VRORendererBridge runOnRenderThread:^{
        animation->execute(node, onFinish);
    }];
#else
    animation->execute(node, onFinish);
#endif
    self.state = VRTAnimationState::Running;
}

- (void)onAnimationFinish:(std::shared_ptr<VROExecutableAnimation>)animation sendEvents:(BOOL)sendEvents {
    if (self.onFinish && sendEvents) {
        self.onFinish(nil);
    }
    
    if (self.executableAnimation == animation) {
        self.state = VRTAnimationState::Terminated;
        if (self.loop && self.run) {
            [self playAnimation];
        }
    }
}

@end
