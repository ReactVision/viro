import React from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { ICONS, pieceHoles, pieceVertices, type ViroUIIconName } from "../internal/icons";
import { useFits } from "../internal/layout";
import { ORDER } from "../ViroUIConstants";

const INK = {
  primary: "viroUIInk", secondary: "viroUIInkDim", disabled: "viroUIInkOff", accent: "viroUIButton",
  success: "viroUISuccessLit", warning: "viroUIWarningLit", danger: "viroUIDangerLit",
};

export type ViroUIIconProps = {
  name: ViroUIIconName; x?: number; y?: number; size?: number; tone?: keyof typeof INK; order?: number;
};

/** A line icon drawn from polygons, so it needs no image file. */
export function ViroUIIcon({ name, x = 0, y = 0, size = 0.06, tone = "primary", order = ORDER.text }: ViroUIIconProps) {
  useFits(`ViroUIIcon "${name}"`, x, y, size, size);
  return (
    <ViroNode position={[x, y, 0.004]}>
      {ICONS[name].map((piece, i) => (
        <ViroPolygon highAccuracyEvents key={i} vertices={pieceVertices(piece, size)} holes={pieceHoles(piece, size)} materials={[INK[tone]]} renderingOrder={order} shadowCastingBitMask={0} />
      ))}
    </ViroNode>
  );
}
Object.assign(ViroUIIcon, { size: (p: { size?: number }) => [p.size ?? 0.06, p.size ?? 0.06] });
