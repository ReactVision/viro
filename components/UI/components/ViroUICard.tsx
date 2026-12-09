import React from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { AreaContext, stack } from "../internal/layout";
import { roundedRect, type Vec } from "../internal/shapes";
import { CARD_W, GAP, ORDER, PAD } from "../ViroUIConstants";

export type ViroUICardProps = {
  height?: number; width?: number; pad?: number; gap?: number; anchor?: "center" | "top" | "bottom"; position?: Vec; scale?: number;
  billboard?: boolean | "y"; children?: React.ReactNode;
};

/**
 * The dark rounded card, with its text, buttons and controls as children. With no `height` it stacks them top
 * to bottom, `gap` apart, and grows to fit; with one, place each child yourself with x and y. `anchor` is the
 * edge its node holds as it grows: "bottom" keeps a button row still when a line appears above it.
 * `pad` is the margin inside its edge: keep PAD, except on a small tile.
 * Every polygon in the kit sets highAccuracyEvents: a tap is otherwise tested against a node's world-axis
 * bounding box, and on a card that is turned (on an image marker, on a wall) the card's box covers its buttons.
 * `billboard` turns it to face the camera every frame, `"y"` about the vertical only (it stays upright).
 */
export function ViroUICard({ height, width = CARD_W, pad = PAD, gap = GAP, anchor = "center", position, scale, billboard, children }: ViroUICardProps) {
  const stacked = height === undefined ? stack(children, width - 2 * pad, gap, "ViroUICard") : null;
  const h = stacked ? stacked.height + 2 * pad : height!;
  const area = { left: -width / 2 + pad, right: width / 2 - pad, bottom: -h / 2 + pad, top: h / 2 - pad, owner: "ViroUICard", pad, cardTop: h / 2, cardBottom: -h / 2 };
  const shift = anchor === "top" ? -h / 2 : anchor === "bottom" ? h / 2 : 0;
  return (
    <ViroNode position={position} scale={scale === undefined ? undefined : [scale, scale, scale]}
      transformBehaviors={billboard === "y" ? ["billboardY"] : billboard ? ["billboard"] : undefined}>
      <ViroNode position={[0, shift, 0]}>
        <ViroPolygon highAccuracyEvents vertices={roundedRect(width, h, 0.06)} holes={[]} materials={["viroUICard"]} renderingOrder={ORDER.card} shadowCastingBitMask={0} />
        <AreaContext.Provider value={area}>{stacked ? stacked.place(area.top) : children}</AreaContext.Provider>
      </ViroNode>
    </ViroNode>
  );
}

Object.assign(ViroUICard, {
  size: (p: { width?: number; height?: number; pad?: number; gap?: number; children?: React.ReactNode }) => {
    const width = p.width ?? CARD_W;
    const pad = p.pad ?? PAD;
    return [width, p.height ?? stack(p.children, width - 2 * pad, p.gap ?? GAP, "ViroUICard").height + 2 * pad];
  },
});
