import React from "react";
import { ViroGeometry } from "../../ViroGeometry";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { AreaContext, stack } from "../internal/layout";
import { roundedRect, slab, softShadow, type Vec } from "../internal/shapes";
import { CARD_W, GAP, ORDER, PAD } from "../ViroUIConstants";

export type ViroUICardProps = {
  height?: number; width?: number; pad?: number; gap?: number; anchor?: "center" | "top" | "bottom"; position?: Vec; scale?: number;
  billboard?: boolean | "y"; lit?: boolean; children?: React.ReactNode;
};

const LIT_DEPTH = 0.03;

/**
 * The dark rounded card, with its text, buttons and controls as children. With no `height` it stacks them top
 * to bottom, `gap` apart, and grows to fit; with one, place each child yourself with x and y. `anchor` is the
 * edge its node holds as it grows: "bottom" keeps a button row still when a line appears above it.
 * `pad` is the margin inside its edge: keep PAD, except on a small tile.
 * Every polygon in the kit sets highAccuracyEvents: a tap is otherwise tested against a node's world-axis
 * bounding box, and on a card that is turned (on an image marker, on a wall) the card's box covers its buttons.
 * `billboard` turns it to face the camera every frame, `"y"` about the vertical only (it stays upright).
 * `lit` makes it a PBR slab LIT_DEPTH thick that takes the scene's lights and casts their shadows, with a soft
 * shadow under it. It needs lights (ViroUILightRig): with none it renders black.
 */
export function ViroUICard({ height, width = CARD_W, pad = PAD, gap = GAP, anchor = "center", position, scale, billboard, lit = false, children }: ViroUICardProps) {
  const stacked = height === undefined ? stack(children, width - 2 * pad, gap, "ViroUICard") : null;
  const h = stacked ? stacked.height + 2 * pad : height!;
  const area = { left: -width / 2 + pad, right: width / 2 - pad, bottom: -h / 2 + pad, top: h / 2 - pad, owner: "ViroUICard", pad, cardTop: h / 2, cardBottom: -h / 2 };
  const shift = anchor === "top" ? -h / 2 : anchor === "bottom" ? h / 2 : 0;
  const body = lit ? slab(width, h, 0.06, LIT_DEPTH) : null;
  const shadow = lit ? softShadow(width, h, 0.06, 0.07) : null;
  return (
    <ViroNode position={position} scale={scale === undefined ? undefined : [scale, scale, scale]}
      transformBehaviors={billboard === "y" ? ["billboardY"] : billboard ? ["billboard"] : undefined}>
      <ViroNode position={[0, shift, 0]}>
        {shadow && (
          <ViroGeometry position={[0, -0.025, -LIT_DEPTH - 0.004]} vertices={shadow.vertices} normals={shadow.normals} texcoords={shadow.texcoords}
            triangleIndices={shadow.triangleIndices} materials={["viroUIShadow"]} renderingOrder={ORDER.shadow} shadowCastingBitMask={0} lightReceivingBitMask={0} ignoreEventHandling />
        )}
        {body && (
          <ViroGeometry vertices={body.vertices} normals={body.normals} texcoords={body.texcoords} triangleIndices={body.triangleIndices}
            materials={["viroUICardLit"]} renderingOrder={ORDER.card} ignoreEventHandling />
        )}
        <ViroPolygon highAccuracyEvents vertices={roundedRect(width, h, 0.06)} holes={[]} materials={[lit ? "viroUICardLit" : "viroUICard"]} renderingOrder={ORDER.card} shadowCastingBitMask={0} />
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
