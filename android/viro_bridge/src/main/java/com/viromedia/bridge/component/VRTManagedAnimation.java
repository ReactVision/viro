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

package com.viromedia.bridge.component;

import android.os.Handler;
import android.os.Looper;
import android.util.Log;


import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReadableMap;
import com.viromedia.bridge.component.node.VRTNode;
import com.viromedia.bridge.utility.ViroEvents;
import com.viromedia.bridge.utility.ViroLog;
import com.viromedia.bridge.utility.ViroEventEmitter;
import com.viro.core.internal.ExecutableAnimation;

import java.lang.ref.WeakReference;

/**
 * Manages the state (play, pause, loop, etc.) of an animation. Abstracts
 * away the loading of the ExecutableAnimation to subclasses.
 */
public abstract class VRTManagedAnimation {
    private static final String TAG = ViroLog.getTag(VRTManagedAnimation.class);

    private enum AnimationState {
        SCHEDULED, RUNNING, PAUSED, TERMINATED
    }

    private ReactContext mReactContext;
    private ExecutableAnimation mExecutableAnimation = null;
    private ExecutableAnimation mPreviousAnimationInterrupted = null; // used to store previous played animation so it can be terminated before destroyed.
    private float mDelayInMilliseconds = 0; // milliseconds
    private long mOverrideDurationInMilliseconds = -1; // overrides the animation's set duration
    private boolean mLoop = false;
    private boolean mRun = false;
    private boolean mInterruptible = false;
    private AnimationState mState = AnimationState.TERMINATED;

    /*
     State for the reconciler-free commands (ViroGameLoopUtils.playAnimation and
     stopAnimation). A command takes the animation over from the `animation` prop until that
     prop next changes; see playFromCommand.
     */
    private boolean mCommandOwned = false;
    // Loaded by a command to check its clip exists; the next start uses it instead of loading again.
    private ExecutableAnimation mPreloadedAnimation = null;
    // True while the node's own transform is captured as its rest pose, from the start of the
    // first command clip that moves the node itself until a reset (or the prop) ends it.
    private boolean mOwnRestPoseCaptured = false;

    /**
     * The node on which the animation is run.
     */
    private VRTNode mNode = null;

    /**
     * The Component on which the onStart and onFinish events are set.
     */
    private VRTComponent mParentComponent;

    /**
     * This is a handler to the main thread where we queue up our delayed runner
     */
    private Handler mMainLoopHandler = new Handler(Looper.getMainLooper());

    /**
     * This runnable is what we use to start animations w/ a delay.
     */
    private Runnable mDelayedRunner = new Runnable() {
        @Override
        public void run() {
            startAnimation();
        }
    };

    public VRTManagedAnimation(ReactContext context, VRTComponent parent) {
        mReactContext = context;
        mParentComponent = parent;
    }

    public void onTearDown() {
        if (mExecutableAnimation != null) {
            mExecutableAnimation.terminate(true);
            mExecutableAnimation.dispose();
        }

        if (mPreviousAnimationInterrupted != null) {
            mPreviousAnimationInterrupted.terminate(true);
            mPreviousAnimationInterrupted.dispose();
        }

        if (mPreloadedAnimation != null) {
            mPreloadedAnimation.dispose();
            mPreloadedAnimation = null;
        }
        mMainLoopHandler.removeCallbacks(mDelayedRunner);
    }

    /**
     * Load the animation. This is invoked each time the animation runs,
     * in case the animation properties changed and need to be refreshed.
     * The ManagedAnimation will own this animation, and will destroy it
     * on tear down.
     *
     * Return null to not run an animation.
     */
    public abstract ExecutableAnimation loadAnimation();

    /**
     * True if the clip loadAnimation resolves now moves this node's own position, rotation or
     * scale (a ViroAnimations clip does), so a reset has to put the node's transform back as
     * well. A model's own clip only moves the nodes inside the model, which rest in the pose
     * they loaded in, and leaves the node itself to the app: subclasses say so here.
     */
    protected boolean clipMovesNode() {
        return true;
    }

    /**
     * Load the animation fresh from its sources. This is only invoked
     * when an animation is scheduled (just before starting). If null is
     * returned by loadAnimation, then we keep the existing animation.
     */
    private void handleLoadAnimation() {
        ExecutableAnimation animation = mPreloadedAnimation;
        mPreloadedAnimation = null;
        if (animation == null) {
            animation = loadAnimation();
        }
        if (mExecutableAnimation != null) {
            mExecutableAnimation.dispose();
        }

        mExecutableAnimation = animation;
    }

    /**
     * Reads the playback values of an `animation` prop. A missing key reads as its
     * default, as does a null map.
     */
    public static VRTAnimationProps readProps(ReadableMap map) {
        String name = map != null && map.hasKey("name") ? map.getString("name") : null;
        boolean run = map != null && map.hasKey("run") && map.getBoolean("run");
        boolean loop = map != null && map.hasKey("loop") && map.getBoolean("loop");
        float delay = map != null && map.hasKey("delay") ? (float) map.getDouble("delay") : -1;
        long duration = map != null && map.hasKey("duration") ? map.getInt("duration") : -1;
        boolean interruptible = map != null && map.hasKey("interruptible")
                && map.getBoolean("interruptible");
        return new VRTAnimationProps(name, run, loop, delay, duration, interruptible);
    }

    /** Stores the values. The name is the subclass's to keep. */
    public void applyProps(VRTAnimationProps props) {
        setDelay(props.delay);
        setOverrideDuration(props.duration);
        setLoop(props.loop);
        setRun(props.run);
        setInterruptible(props.interruptible);
    }

    public void parseFromMap(ReadableMap map) {
        applyProps(readProps(map));
    }

    public void setInterruptible(boolean interruptible) { mInterruptible = interruptible;}

    public void setLoop(boolean loop) {
        mLoop = loop;
    }

    public void setDelay(float delay) {
        mDelayInMilliseconds = delay;
    }

    public void setOverrideDuration(long duration) { mOverrideDurationInMilliseconds = duration; }

    public void setRun(boolean run) {
        mRun = run;
    }

    /**
     * Set the node on which the animation runs.
     */
    public void setNode(VRTNode node) {
        mNode = node;
    }

    public void updateAnimation() {
        if (mRun) {
            playAnimation();
        }
        else {
            pauseAnimation();
        }
    }

    /*
     Reconciler-free commands, backing ViroGameLoopUtils.playAnimation and stopAnimation.

     A command takes the animation over from the `animation` prop. While it owns the animation
     the prop's onStart and onFinish events are not sent, and the node ignores an `animation`
     prop equal to the one it last applied (an unchanged prop can be set again when another
     prop of the view updates). The first prop that differs ends the command; see
     releaseCommand.

     All of this runs on the main thread, as the prop path does.
     */

    public boolean isCommandOwned() {
        return mCommandOwned;
    }

    /** True while a clip is running or waiting out its delay. */
    public boolean isPlaying() {
        return mState == AnimationState.RUNNING || mState == AnimationState.SCHEDULED;
    }

    public boolean isPaused() {
        return mState == AnimationState.PAUSED;
    }

    /**
     * Play the given, already loaded animation from its start, replacing whatever this node is
     * running, scheduled to run or has paused. The caller has set the name that
     * {@link #loadAnimation()} resolves, so a loop loads the same clip again.
     */
    public void playFromCommand(ExecutableAnimation animation, boolean loop, float delayMs,
                                long durationMs) {
        interruptForCommand();
        mCommandOwned = true;
        // Queued on the renderer thread ahead of this clip's execute, so it records the
        // transform the node had before the clip started.
        if (clipMovesNode() && !mOwnRestPoseCaptured && mNode != null && !mNode.isTornDown()) {
            mNode.getNodeJni().captureRestPose(false);
            mOwnRestPoseCaptured = true;
        }
        mPreloadedAnimation = animation;
        mLoop = loop;
        mDelayInMilliseconds = delayMs;
        mOverrideDurationInMilliseconds = durationMs;
        mRun = true;
        // Not playAnimation(): that disposes the animation interruptForCommand has just set
        // aside, before its terminate has reached the renderer thread.
        scheduleStart();
    }

    /** Resume the clip a stop command (or the prop) paused, keeping its place. */
    public void resumeFromCommand(boolean loop) {
        if (mState != AnimationState.PAUSED || mExecutableAnimation == null) {
            return;
        }
        mCommandOwned = true;
        mLoop = loop;
        mRun = true;
        mExecutableAnimation.resume();
        mState = AnimationState.RUNNING;
    }

    /**
     * Stop from a command. A pause keeps the pose and can be resumed; a reset ends the clip and
     * returns the node to its rest pose, so the next play starts it over from there.
     */
    public void stopFromCommand(boolean reset) {
        mCommandOwned = true;
        mRun = false;
        if (reset) {
            interruptForCommand();
            resetToRestPose();
        } else {
            pauseAnimation();
        }
    }

    /**
     * Return the node to its rest pose: the model it shows to the pose it loaded in (a skinned
     * model to its bind pose), and the node itself to the transform it had before the first
     * command clip that moved it. Each call reaches the renderer thread in order, after the
     * terminate interruptForCommand has just queued, so the clip cannot write over the reset.
     */
    private void resetToRestPose() {
        if (mNode == null || mNode.isTornDown()) {
            mOwnRestPoseCaptured = false;
            return;
        }
        mNode.getNodeJni().resetToRestPose();
        releaseOwnRestPose();
    }

    /** Forget the node's own captured transform, so a later reset leaves it to the app. */
    private void releaseOwnRestPose() {
        if (!mOwnRestPoseCaptured) {
            return;
        }
        mOwnRestPoseCaptured = false;
        if (mNode != null && !mNode.isTornDown()) {
            mNode.getNodeJni().clearRestPose();
        }
    }

    /**
     * Called by the prop path when the `animation` prop changes after a command: ends whatever
     * the command left, so the prop applies from a clean state.
     */
    public void releaseCommand() {
        if (!mCommandOwned) {
            return;
        }
        interruptForCommand();
        releaseOwnRestPose();
        mCommandOwned = false;
    }

    /**
     * End the current animation where it is, in any state, leaving TERMINATED. Unlike
     * terminateAnimation this does not jump to the end, so the renderer sends no finish
     * callback and the next clip starts from the pose this one reached.
     */
    private void interruptForCommand() {
        mMainLoopHandler.removeCallbacks(mDelayedRunner);
        if (mPreloadedAnimation != null) {
            mPreloadedAnimation.dispose();
            mPreloadedAnimation = null;
        }

        if ((mState == AnimationState.RUNNING || mState == AnimationState.PAUSED)
                && mExecutableAnimation != null) {
            // The terminate reaches the renderer thread later, so the animation is kept until
            // the next play instead of being disposed under it, as an interruptible prop does.
            if (mPreviousAnimationInterrupted != null) {
                mPreviousAnimationInterrupted.dispose();
            }
            ExecutableAnimation interrupted = mExecutableAnimation;
            mPreviousAnimationInterrupted = interrupted;
            mExecutableAnimation = null;
            interrupted.terminate(false);
        }
        mState = AnimationState.TERMINATED;
    }

    /**
     * This method sets us up to play the animation by scheduling a new animation or starting
     * a paused animation.
     */
    private void playAnimation() {

        // Properly destroy a previous animation if it exists. This animation will only be non-null if it was
        // not interrupted.
        if (mPreviousAnimationInterrupted != null) {
            mPreviousAnimationInterrupted.dispose();
            mPreviousAnimationInterrupted = null;
        }

        // Terminate current animation if it allowed to be interrupted. Store current animation
        // in mPreviousAnimationInterrupted so that terminate() can run to completion in renderer thread.

        if (mState == AnimationState.RUNNING && mInterruptible == true) {
            mExecutableAnimation.terminate(!mInterruptible);
            mState = AnimationState.TERMINATED;
            mPreviousAnimationInterrupted = mExecutableAnimation;
            mExecutableAnimation = null;
        }

        if (mState == AnimationState.PAUSED) {
            mExecutableAnimation.resume();
            mState = AnimationState.RUNNING;
        }
        else if (mState == AnimationState.TERMINATED) {
            scheduleStart();
        }
        else {
            // Already scheduled or running, and not interruptible: nothing to do. Not a
            // warning, because playing an animation that is playing is not a fault.
            if (Log.isLoggable(TAG, Log.VERBOSE)) {
                Log.v(TAG, "Unable to play animation in state " + mState.name());
            }
        }
    }

    /** From TERMINATED: start now, or after the delay. */
    private void scheduleStart() {
        mState = AnimationState.SCHEDULED;
        // invoke startAnimation() right away if there is no delay provided.
        if (mDelayInMilliseconds <= 0) {
            startAnimation();
        } else {
            mMainLoopHandler.postDelayed(mDelayedRunner, (long) mDelayInMilliseconds);
        }
    }

    /**
     * This method pauses a running animation or terminates a scheduled one.
     */
    private void pauseAnimation() {
        if (mExecutableAnimation == null) {
            return;
        }
        if (mState == AnimationState.RUNNING) {
            mExecutableAnimation.pause();
            mState = AnimationState.PAUSED;
        }
        else if (mState == AnimationState.SCHEDULED) {
            mState = AnimationState.TERMINATED;
            mMainLoopHandler.removeCallbacks(mDelayedRunner);
        }
    }

    /**
     * This method terminates any scheduled, running or paused animation and sets the state to
     * terminated.
     */
    private void terminateAnimation() {
        if (mState == AnimationState.SCHEDULED) {
            mMainLoopHandler.removeCallbacks(mDelayedRunner);
        }
        else if (mState == AnimationState.RUNNING || mState == AnimationState.PAUSED) {
            if (mExecutableAnimation != null) {
                mExecutableAnimation.terminate(true);
            }
        }
        mState = AnimationState.TERMINATED;
    }

    /**
     * This method starts a scheduled animation
     */
    private void startAnimation() {
        if (mState != AnimationState.SCHEDULED) {
            ViroLog.info(TAG, "Aborted starting new animation, was no longer scheduled");
            mState = AnimationState.TERMINATED;
            return;
        }
        if (mNode == null) {
            ViroLog.info(TAG, "Aborted starting new animation, no target node specified");
            mState = AnimationState.TERMINATED;
            return;
        }
        // A clip can also finish after its node was garbage collected without a teardown.
        if (mNode.isTornDown() || mNode.getNodeJni() == null
                || mNode.getNodeJni().getNativeRef() == 0) {
            ViroLog.info(TAG, "Aborted starting new animation, node is torn down");
            mState = AnimationState.TERMINATED;
            return;
        }

        handleLoadAnimation();
        if (mExecutableAnimation == null) {
            ViroLog.info(TAG, "Aborted starting new animation, no animation is loaded");
            mState = AnimationState.TERMINATED;
            return;
        }
        // A command's clip sends no prop events; the flag is read now, for this run.
        final boolean sendEvents = !mCommandOwned;
        if (sendEvents) {
            onStartAnimation();
        }

        final WeakReference<VRTManagedAnimation> weakSelf = new WeakReference<>(this);
        if (mOverrideDurationInMilliseconds > -1) {
            mExecutableAnimation.setDuration(mOverrideDurationInMilliseconds / 1000.0f);
        }
        mExecutableAnimation.execute(mNode.getNodeJni(), new ExecutableAnimation.AnimationDelegate() {
            @Override
            public void onFinish(ExecutableAnimation animation) {
                VRTManagedAnimation self = weakSelf.get();
                if (self != null) {
                    self.onFinishAnimation(animation, sendEvents);
                }
            }
        });
        mState = AnimationState.RUNNING;
    }

    /**
     * This method should be called when an animation starts and notifies the JS bridge
     */
    private void onStartAnimation() {
        ViroEventEmitter.emit(mReactContext, mParentComponent.getId(),
                ViroEvents.ON_ANIMATION_START, null);
    }

    /**
     * This method should be called by the JNI layer when the animation ends and notifies the JS
     * bridge. It also handles looping logic.
     */
    private void onFinishAnimation(ExecutableAnimation animation, boolean sendEvents) {
        if (sendEvents) {
            ViroEventEmitter.emit(mReactContext, mParentComponent.getId(),
                    ViroEvents.ON_ANIMATION_FINISH, null);
        }

        // If the animation changed, we won't terminate or loop
        if (mExecutableAnimation == animation) {
            mState = AnimationState.TERMINATED;
            if (mLoop && mRun) {
                playAnimation();
            }
        }
    }
}
