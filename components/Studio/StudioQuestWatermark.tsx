/**
 * Copyright © 2026 ReactVision
 *
 * The free-tier watermark inside a Quest scene. On phones it is a native bar
 * over the view (VRTARSceneNavigator / VRT3DSceneNavigator), but on Quest that
 * bar is an Android View under VRActivity, which OpenXR's compositor never
 * shows, so free-tier sessions went unmarked. Captures were already marked: the
 * recorder composites the watermark itself.
 */
import * as React from "react";
import { ViroNode } from "../ViroNode";
import {
  computeHeadLockedTransform,
  CameraPose,
  QUEST_PANEL_ORDER,
  QUEST_PANEL_SCALE,
} from "./domain/questHeadLockedTransform";
import { StudioQuestText } from "./StudioQuestText";

export const STUDIO_WATERMARK_TEXT = "Powered by ReactVision Studio";

/**
 * Low in the view and a little further than the panels, so it stays readable
 * without covering what the wearer looks at. It follows the head, as the phone
 * bar stays on screen.
 */
export function questWatermarkTransform(pose: CameraPose) {
  return computeHeadLockedTransform(pose, { distanceM: 1.4, verticalOffsetM: -0.45 });
}

type Props = {
  /** Latest cached camera pose; nothing is drawn before the first one. */
  cameraPose: CameraPose | null;
  /** StudioSceneResponse.is_free_tier. */
  freeTier: boolean;
};

export function StudioQuestWatermark({ cameraPose, freeTier }: Props) {
  if (!freeTier || !cameraPose) return null;
  const { position, rotation } = questWatermarkTransform(cameraPose);
  return (
    <ViroNode
      position={position}
      rotation={rotation}
      scale={[QUEST_PANEL_SCALE, QUEST_PANEL_SCALE, QUEST_PANEL_SCALE]}
    >
      <StudioQuestText
        text={STUDIO_WATERMARK_TEXT}
        position={[0, 0, 0]}
        width={3}
        height={0.4}
        fontSize={10}
        renderingOrder={QUEST_PANEL_ORDER.watermark + 2}
        depthPlate
        style={{ color: "#FFFFFF", textAlign: "center", textAlignVertical: "center" }}
      />
    </ViroNode>
  );
}
