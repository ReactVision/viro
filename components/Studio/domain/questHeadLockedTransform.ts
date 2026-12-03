import type { Viro3DPoint, ViroRotation } from "../../Types/ViroUtils";

const RAD_TO_DEG = 180 / Math.PI;

/**
 * Every Studio panel on Quest is drawn at this scale. Their layouts are in
 * unscaled metres, so an offset they ask for here is scaled by it too.
 */
export const QUEST_PANEL_SCALE = 0.25;

/**
 * Scene content is at renderingOrder 0, and the renderer sorts on it before
 * depth or transparency, so a panel drawn at these with depth reads off is
 * never hidden by a nearer object. A panel takes three consecutive values:
 * background, highlight, text. An alert's band is above the menu's.
 */
export const QUEST_PANEL_ORDER = { hud: 1000, alert: 1010, prompt: 1020, watermark: 1030 } as const;

export type CameraPose = {
  position: Viro3DPoint;
  forward: Viro3DPoint;
  /** Optional — only needed for a vertical offset (see verticalOffsetM). */
  up?: Viro3DPoint;
};

/**
 * World position + yaw-only rotation for a panel that should sit `distanceM`
 * in front of wherever the camera is currently looking, facing back toward
 * it. Pitch/roll are left at 0 so the panel always stays upright and legible
 * rather than tilting with head pitch — same yaw-only simplification already
 * used for anchor rotation elsewhere in this codebase (VPS-Lite's
 * computeLocationTransform), not a full look-at quaternion.
 *
 * Quest has no 2D overlay surface — this is the only way to keep in-scene VR
 * UI (alerts, exit/scene-name/plane-status HUD) readable regardless of where
 * the user is looking.
 *
 * NOT verified on real hardware: assumes a 2D plane (ViroFlexView/ViroText)
 * faces +Z by default, same as the camera's own forward convention, which is
 * why the panel is rotated 180° from the camera's yaw so its front faces the
 * user instead of matching the camera's own facing. If the panel renders
 * backwards (invisible / mirrored text) on device, drop the `+ 180`.
 */
export function computeHeadLockedTransform(
  pose: CameraPose,
  opts: { distanceM?: number; verticalOffsetM?: number } = {}
): { position: Viro3DPoint; rotation: ViroRotation } {
  const { distanceM = 1.2, verticalOffsetM = 0 } = opts;
  const [px, py, pz] = pose.position;
  const [fx, fy, fz] = pose.forward;
  const [ux, uy, uz] = pose.up ?? [0, 1, 0];
  const position: Viro3DPoint = [
    px + fx * distanceM + ux * verticalOffsetM,
    py + fy * distanceM + uy * verticalOffsetM,
    pz + fz * distanceM + uz * verticalOffsetM,
  ];
  const yawDeg = Math.atan2(fx, fz) * RAD_TO_DEG + 180;
  return { position, rotation: [0, yawDeg, 0] };
}
