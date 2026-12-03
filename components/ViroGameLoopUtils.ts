/**
 * ViroGameLoopUtils — direct node manipulation that bypasses the React reconciler.
 *
 * Call these from inside useGameLoop / onUpdate callbacks for zero-setState
 * updates: transforms, and playing or stopping a node's animation. Each
 * dispatches a view-manager command that writes to the VRONode through the same
 * path the corresponding prop uses — no setState, no diffing, no re-render.
 *
 * The commands are declared on the shared base of every node manager:
 * ViroViewManager on iOS, VRTNodeManager on Android. They must stay in step with
 * VIRO_NODE_COMMANDS below — a command a manager does not declare is a runtime
 * error, not a silent no-op. __test__/nodeCommandParity.test.ts reads all three
 * and fails when one side has a command the others lack.
 *
 * Args are sent flattened and positional, never wrapped in an array or a map: a
 * vector is [x, y, z], and playAnimation is [name, loop, delayMs, durationMs,
 * restart]. The native signatures must match that shape: on iOS each method
 * takes the react tag plus one parameter per arg (the interop layer prepends
 * the tag), and on Android VRTNodeManager reads args by index.
 *
 * On the web there are no view-manager commands. The calls go to the node's
 * ref instead: the transform writes to its setNativeProps, playAnimation and
 * stopAnimation to methods of the same names, which drive the web renderer as
 * the `animation` prop does.
 *
 * Copyright © 2026 ReactVision. All rights reserved.
 */

import { findNodeHandle, Platform, UIManager } from "react-native";
import type React from "react";

/**
 * The command names, as the native managers declare them. Adding one here means
 * adding it to ViroCommands.java and VRTNodeManager.java (Android) and to
 * ViroViewManager.mm (iOS and visionOS) in the same change.
 */
export const VIRO_NODE_COMMANDS = {
  setPosition: "setPosition",
  setRotation: "setRotationEuler",
  setScale: "setScale",
  playAnimation: "playAnimation",
  stopAnimation: "stopAnimation",
} as const;

export type PlayAnimationOptions = {
  /** Play the clip again each time it ends. Default false. */
  loop?: boolean;
  /** Milliseconds before it starts (and before each loop, as with the prop). Default 0. */
  delay?: number;
  /** Override the clip's duration, in milliseconds. Default: the clip's own. */
  duration?: number;
  /**
   * What to do when this node is already playing this clip.
   * "restart" (default): play it again from the start.
   * "keep": leave it running and do nothing. A clip this node has paused is
   * resumed from where it stopped.
   */
  ifRunning?: "restart" | "keep";
};

export type StopAnimationOptions = {
  /**
   * "pause" (default) keeps the pose, and a later playAnimation of the same
   * clip with ifRunning "keep" carries on from there.
   * "reset" ends the clip and returns the node to its rest pose, so the next
   * play starts it over from there:
   * - a Viro3DObject's model goes back to the pose it loaded in: every node in
   *   the model to its own position, rotation and scale, morph targets to their
   *   weights, and a skinned model's skeleton to its bind pose (an FBX model to
   *   the pose it loads in). Morph weights set with the `morphTargets` prop stay.
   * - the node itself goes back to the transform it had before the first
   *   playAnimation that moved it (a ViroAnimations clip). A model's own clips
   *   never move it, so with those its position, rotation and scale stay where
   *   the app put them.
   * Child components mounted under the node are not reset.
   */
  mode?: "pause" | "reset";
};

type CommandArg = string | number | boolean;

// React Native 0.88 types the command id as a number only. The managers declare these commands by
// name, so the name goes through unchanged.
const dispatchCommand = (handle: number, name: string, args: CommandArg[]) =>
  UIManager.dispatchViewManagerCommand(handle, name as unknown as number, args);

const isWeb = Platform.OS === "web";

// On the web a Viro node's ref is its own handle, not a native view, and
// react-native-web's findNodeHandle throws.
const webNode = (nodeRef: React.RefObject<any>) =>
  nodeRef.current as {
    setNativeProps?: (props: object) => void;
    playAnimation?: (name: string, options?: PlayAnimationOptions) => void;
    stopAnimation?: (options?: StopAnimationOptions) => void;
  } | null;

const finite = (value: number | undefined, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

export const ViroGameLoopUtils = {
  /**
   * Set the node's position without going through React state.
   * Equivalent to <ViroNode position={[x,y,z]} /> but synchronous
   * and reconciler-free — safe to call every frame.
   */
  setPosition(
    nodeRef: React.RefObject<any>,
    position: [number, number, number]
  ): void {
    if (isWeb) {
      webNode(nodeRef)?.setNativeProps?.({ position });
      return;
    }
    const handle = findNodeHandle(nodeRef.current);
    if (handle == null) return;
    dispatchCommand(handle, VIRO_NODE_COMMANDS.setPosition, position);
  },

  /**
   * Set Euler rotation (degrees) without going through React state.
   */
  setRotation(
    nodeRef: React.RefObject<any>,
    rotation: [number, number, number]
  ): void {
    if (isWeb) {
      webNode(nodeRef)?.setNativeProps?.({ rotation });
      return;
    }
    const handle = findNodeHandle(nodeRef.current);
    if (handle == null) return;
    dispatchCommand(handle, VIRO_NODE_COMMANDS.setRotation, rotation);
  },

  /**
   * Set uniform or non-uniform scale without going through React state.
   */
  setScale(
    nodeRef: React.RefObject<any>,
    scale: [number, number, number]
  ): void {
    if (isWeb) {
      webNode(nodeRef)?.setNativeProps?.({ scale });
      return;
    }
    const handle = findNodeHandle(nodeRef.current);
    if (handle == null) return;
    dispatchCommand(handle, VIRO_NODE_COMMANDS.setScale, scale);
  },

  /**
   * Play an animation on the node without going through React state: no render
   * and no commit, so it is safe to call from a game loop when a character
   * changes clip many times a second. For an animation that is set once, the
   * `animation` prop is still the right tool.
   *
   * `name` resolves as the prop's `name` does: a clip in the node's own model
   * (a glTF or FBX animation, on Viro3DObject) first, then a name registered
   * with ViroAnimations.registerAnimations. An unknown name is a warning in the
   * native log (the console on the web) and leaves the node as it was; a
   * model's clips are known once it has loaded (onLoadEnd).
   *
   * Playing a different clip replaces the one running, from the pose that one
   * had reached.
   *
   * The result is not written back to React. The node's `animation` prop keeps
   * describing what React asked for and a render that leaves it unchanged does
   * not undo the command; the next time the prop's value changes, the prop
   * wins. The prop's onStart and onFinish are not called for a clip a command
   * played.
   *
   * A call for a node that is not mounted is dropped. On the web `duration`
   * applies to a ViroAnimations animation only: the web renderer plays a
   * model's own clip at its own length.
   */
  playAnimation(
    nodeRef: React.RefObject<any>,
    name: string,
    options?: PlayAnimationOptions
  ): void {
    if (typeof name !== "string" || name.length === 0) {
      console.warn("[Viro] ViroGameLoopUtils.playAnimation needs an animation name.");
      return;
    }
    if (isWeb) {
      webNode(nodeRef)?.playAnimation?.(name, options);
      return;
    }
    const handle = findNodeHandle(nodeRef.current);
    if (handle == null) return;
    const duration = finite(options?.duration, -1);
    dispatchCommand(handle, VIRO_NODE_COMMANDS.playAnimation, [
      name,
      options?.loop === true,
      Math.max(0, finite(options?.delay, 0)),
      duration >= 0 ? duration : -1,
      options?.ifRunning !== "keep",
    ]);
  },

  /**
   * Stop the node's animation without going through React state, whether the
   * `animation` prop or playAnimation started it. See StopAnimationOptions for
   * the two modes. Like playAnimation, it holds until the `animation` prop's
   * value next changes.
   */
  stopAnimation(
    nodeRef: React.RefObject<any>,
    options?: StopAnimationOptions
  ): void {
    if (isWeb) {
      webNode(nodeRef)?.stopAnimation?.(options);
      return;
    }
    const handle = findNodeHandle(nodeRef.current);
    if (handle == null) return;
    dispatchCommand(handle, VIRO_NODE_COMMANDS.stopAnimation, [
      options?.mode === "reset",
    ]);
  },
};
