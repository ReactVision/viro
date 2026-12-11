import React from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { ICONS, pieceHoles, pieceVertices, type ViroUIIconName } from "../internal/icons";
import { useFits, useLayer } from "../internal/layout";
import { useTheme } from "../ViroUITheme";

const INK = {
  primary: "ink", secondary: "inkDim", disabled: "inkOff", accent: "button", success: "successLit", warning: "warningLit", danger: "dangerLit",
} as const;

export type ViroUIIconProps = {
  name: ViroUIIconName; x?: number; y?: number; size?: number; tone?: keyof typeof INK; order?: number;
};

/** A line icon drawn from polygons, so it needs no image file. */
export function ViroUIIcon({ name, x = 0, y = 0, size = 0.06, tone = "primary", order }: ViroUIIconProps) {
  useFits(`ViroUIIcon "${name}"`, x, y, size, size);
  const { materials } = useTheme();
  const layer = useLayer();
  return (
    <ViroNode position={[x, y, 0.004]}>
      {ICONS[name].map((piece, i) => (
        <ViroPolygon highAccuracyEvents key={i} vertices={pieceVertices(piece, size)} holes={pieceHoles(piece, size)} materials={[materials[INK[tone]]]} renderingOrder={order ?? layer.text} shadowCastingBitMask={0} />
      ))}
    </ViroNode>
  );
}
Object.assign(ViroUIIcon, { size: (p: { size?: number }) => [p.size ?? 0.06, p.size ?? 0.06] });
