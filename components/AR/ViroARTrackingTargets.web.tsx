/**
 * Web implementation of ViroARTrackingTargets. The web tracker finds no images,
 * so there is no native module to hand targets to; the targets are kept as they
 * were given, and ViroARImageMarker draws its stand-in print from them under the
 * virtual camera.
 */
export type ViroARTrackingTarget = any;
export type ViroARTrackingTargetsMap = { [key: string]: ViroARTrackingTarget };

const created: ViroARTrackingTargetsMap = {};

export class ViroARTrackingTargets {
  static createTargets(targets: ViroARTrackingTargetsMap) {
    for (const key in targets) {
      const target = targets[key];
      if (target.source == undefined) console.error(`ViroTrackingTarget [${key}] requires a \`source\` property`);
      if ((!target.type || target.type === "Image") && target.physicalWidth == undefined) {
        console.error(`ViroTrackingTarget [${key}] requires a \`physicalWidth\` property`);
      }
      created[key] = { ...target };
    }
  }

  /** A target as `createTargets` was given it, or undefined if no target has that name. */
  static getTarget(targetName: string): ViroARTrackingTarget | undefined {
    return created[targetName];
  }

  static deleteTarget(targetName: string) {
    delete created[targetName];
  }
}
