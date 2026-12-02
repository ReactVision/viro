/**
 * Copyright © 2026 ReactVision. All rights reserved.
 *
 * onHandUpdate on Quest: the bridge sends each hand as the renderer's flat
 * array, and this names its joints.
 */
import type { ViroHandJoints, ViroHandUpdateEvent } from "../Types/ViroEvents";

/**
 * The joints of a hand in the order the renderer sends them:
 * XR_EXT_hand_tracking's, from the wrist (the palm is left out).
 */
export const VIRO_HAND_JOINT_NAMES: ReadonlyArray<keyof ViroHandJoints> = [
  "wrist",
  "thumbMetacarpal",
  "thumbProximal",
  "thumbDistal",
  "thumbTip",
  "indexMetacarpal",
  "indexProximal",
  "indexIntermediate",
  "indexDistal",
  "indexTip",
  "middleMetacarpal",
  "middleProximal",
  "middleIntermediate",
  "middleDistal",
  "middleTip",
  "ringMetacarpal",
  "ringProximal",
  "ringIntermediate",
  "ringDistal",
  "ringTip",
  "littleMetacarpal",
  "littleProximal",
  "littleIntermediate",
  "littleDistal",
  "littleTip",
];

/** x, y, z and radius of each joint. */
const FLOATS_PER_JOINT = 4;

/** What the bridge sends: per hand, 4 numbers per joint, or null. */
export type ViroHandUpdateNativeEvent = {
  left: ReadonlyArray<number> | null;
  right: ReadonlyArray<number> | null;
};

/**
 * One hand's flat array as named joints. Null when the hand is not tracked,
 * or when the array is too short to hold every joint.
 */
export function unpackHandJoints(
  flat: ReadonlyArray<number> | null | undefined
): ViroHandJoints | null {
  if (
    flat == null ||
    flat.length < VIRO_HAND_JOINT_NAMES.length * FLOATS_PER_JOINT
  ) {
    return null;
  }
  const hand = {} as ViroHandJoints;
  VIRO_HAND_JOINT_NAMES.forEach((name, joint) => {
    const i = joint * FLOATS_PER_JOINT;
    hand[name] = {
      position: [flat[i], flat[i + 1], flat[i + 2]],
      radius: flat[i + 3],
    };
  });
  return hand;
}

/** The bridge's event as the `ViroHandUpdateEvent` handlers are given. */
export function unpackHandUpdate(
  nativeEvent: ViroHandUpdateNativeEvent
): ViroHandUpdateEvent {
  return {
    left: unpackHandJoints(nativeEvent?.left),
    right: unpackHandJoints(nativeEvent?.right),
  };
}
