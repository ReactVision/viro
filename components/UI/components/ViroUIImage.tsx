import React from "react";
import { ViroImage } from "../../ViroImage";
import { useFits } from "../internal/layout";
import { useLayer } from "../internal/layout";

export type ViroUIImageProps = { source: any; x?: number; y?: number; width: number; height: number };

/** A picture on a card, such as a thumbnail; `source` is a require() or a { uri }. */
export function ViroUIImage({ source, x = 0, y = 0, width, height }: ViroUIImageProps) {
  useFits("ViroUIImage", x, y, width, height);
  return (
    <ViroImage source={source} position={[x, y, 0.002]} width={width} height={height} renderingOrder={useLayer().highlight} shadowCastingBitMask={0} />
  );
}
Object.assign(ViroUIImage, { size: (p: { width: number; height: number }) => [p.width, p.height] });
