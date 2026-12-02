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

package com.viromedia.bridge.utility;

public class ViroCommands {
    public static final int SEEK_TO_TIME_INDEX = 0;
    public static final String SEEK_TO_TIME_NAME = "seekToTime";
    public static final int PAUSE_INDEX = 1;
    public static final String PAUSE = "pause";

    // Reconciler-free transform writes, backing ViroGameLoopUtils. Available on
    // every node manager.
    public static final int SET_POSITION_INDEX = 2;
    public static final String SET_POSITION_NAME = "setPosition";
    public static final int SET_ROTATION_EULER_INDEX = 3;
    public static final String SET_ROTATION_EULER_NAME = "setRotationEuler";
    public static final int SET_SCALE_INDEX = 4;
    public static final String SET_SCALE_NAME = "setScale";

    // Reconciler-free animation switches, also backing ViroGameLoopUtils and also on
    // every node manager. The names must match ViroGameLoopUtils.ts and
    // ViroViewManager.mm; __test__/nodeCommandParity.test.ts checks that they do.
    // Args: [name, loop, delayMs, durationMs (-1 for the clip's own), restart]
    public static final int PLAY_ANIMATION_INDEX = 5;
    public static final String PLAY_ANIMATION_NAME = "playAnimation";
    // Args: [reset]
    public static final int STOP_ANIMATION_INDEX = 6;
    public static final String STOP_ANIMATION_NAME = "stopAnimation";
}
