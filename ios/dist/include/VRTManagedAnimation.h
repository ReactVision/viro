//
//  VRTManagedAnimation.h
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

#import <Foundation/Foundation.h>
#import <ViroKit/ViroKit.h>
#import <React/RCTComponent.h>
#import <memory>

class VROExecutableAnimation;

@interface VRTManagedAnimation : NSObject

@property (nonatomic, assign) float delay;
@property (nonatomic, assign) float durationOverride;
@property (nonatomic, assign) BOOL loop;
@property (nonatomic, assign) BOOL run;
@property (nonatomic, assign) BOOL interruptible;
@property (nonatomic, readwrite) std::weak_ptr<VRONode> node;
@property (nonatomic, copy) RCTDirectEventBlock onStart;
@property (nonatomic, copy) RCTDirectEventBlock onFinish;

/*
 Implemented by subclasses: load the animation to be run. This is 
 invoked just before each time we start the animation, so that the
 animation may be updated between loops.
 */
- (std::shared_ptr<VROExecutableAnimation>)loadAnimation;

/*
 YES if the clip loadAnimation resolves now moves the node's own position,
 rotation or scale (a ViroAnimations clip does), so a reset puts the node's
 transform back as well. A model's own clip moves only the nodes inside the
 model, which rest in the pose they loaded in; subclasses say NO for those.
 */
- (BOOL)clipMovesNode;

/*
 Invoke after updating any animation properties. Changes the running
 state of the animation (e.g. if run is set to true, and the animation
 is not running, will start the animation).
 */
- (void)updateAnimation;

/*
 Parse the properties of this animation from the given dictionary.
 This will populate delay, loop, run, onStart, and onFinish. The
 node and the animation must be set manually.
 */
- (void)parseFromDictionary:(NSDictionary *)dictionary;

#pragma mark - Reconciler-free commands

/*
 These back ViroGameLoopUtils.playAnimation and stopAnimation. A command takes
 the animation over from the `animation` prop: while commandOwned is set the
 prop's onStart and onFinish are not called, and VRTNode ignores an `animation`
 prop equal to the one it last applied. The first prop that differs calls
 releaseCommand and applies as usual.
 */
@property (nonatomic, readonly) BOOL commandOwned;

// A clip is running, or waiting out its delay.
@property (nonatomic, readonly) BOOL isPlaying;
@property (nonatomic, readonly) BOOL isPaused;

/*
 Play the given, already loaded animation from its start, replacing whatever is
 running, scheduled or paused. The caller has set whatever loadAnimation resolves
 (the animation name), so a loop loads the same clip again. Delay and duration
 are milliseconds; a negative duration keeps the clip's own.
 */
- (void)playFromCommand:(std::shared_ptr<VROExecutableAnimation>)animation
                   loop:(BOOL)loop
                  delay:(float)delay
               duration:(float)duration;

// Resume a paused clip where it stopped.
- (void)resumeFromCommand:(BOOL)loop;

// Pause (keeps the pose and the place in the clip), or with reset end the clip
// and return the node to its rest pose, so that the next play starts it over
// from there.
- (void)stopFromCommand:(BOOL)reset;

// End whatever a command left, so the `animation` prop applies from a clean state.
- (void)releaseCommand;

@end
