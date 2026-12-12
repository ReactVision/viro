import React from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { fill, useFits, useLayer } from "../internal/layout";
import { roundedRect } from "../internal/shapes";
import { BAR_H, TEXT_W } from "../ViroUIConstants";
import { useTheme } from "../ViroUITheme";

const FILL = { primary: "fill", success: "success", warning: "warning", danger: "danger" } as const;

export type ViroUIProgressBarProps = {
  x?: number; y?: number; width?: number; height?: number; progress: number; tone?: keyof typeof FILL; vertical?: boolean;
};

/**
 * A grey track with a fill from its left end (bottom end when `vertical`); progress runs from 0 to 1. `tone`
 * colours the fill, such as "danger" for a timer running low. A vertical bar is `height` tall.
 */
export function ViroUIProgressBar({ x = 0, y = 0, width = TEXT_W, height = 0.4, progress, tone = "primary", vertical = false }: ViroUIProgressBarProps) {
  const { materials } = useTheme();
  const layer = useLayer();
  const length = vertical ? height : width;
  const fill = Math.max(BAR_H, Math.min(1, progress) * length);
  useFits("ViroUIProgressBar", x, y, vertical ? BAR_H : width, vertical ? height : BAR_H);
  return (
    <ViroNode position={[x, y, 0]} rotation={vertical ? [0, 0, 90] : undefined}>
      <ViroPolygon highAccuracyEvents position={[0, 0, 0.001]} vertices={roundedRect(length, BAR_H, BAR_H / 2)} holes={[]}
        materials={[materials.track]} renderingOrder={layer.highlight} shadowCastingBitMask={0} />
      {progress > 0 && (
        <ViroPolygon highAccuracyEvents position={[-length / 2 + fill / 2, 0, 0.002]} vertices={roundedRect(fill, BAR_H, BAR_H / 2)} holes={[]}
          materials={[materials[FILL[tone]]]} renderingOrder={layer.highlight} shadowCastingBitMask={0} />
      )}
    </ViroNode>
  );
}
Object.assign(ViroUIProgressBar, {
  fills: (p: { vertical?: boolean }) => !p.vertical,
  size: (p: { width?: number; height?: number; vertical?: boolean }) => (p.vertical ? [BAR_H, p.height ?? 0.4] : [p.width ?? TEXT_W, BAR_H]),
});
