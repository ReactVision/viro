import React, { useContext } from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { AreaContext, stack, useFits, useLayer } from "../internal/layout";
import { roundedRect } from "../internal/shapes";
import { GAP, PANEL_PAD, TEXT_W } from "../ViroUIConstants";
import { useTheme } from "../ViroUITheme";

export type ViroUIPanelProps = {
  width?: number; height?: number; x?: number; y?: number; gap?: number; children?: React.ReactNode;
};

/** A lighter rounded area inside a card that groups a few rows. Like Card, with no `height` it stacks its children. */
export function ViroUIPanel({ width = TEXT_W, height, x = 0, y = 0, gap = GAP, children }: ViroUIPanelProps) {
  const stacked = height === undefined ? stack(children, width - 2 * PANEL_PAD, gap, "ViroUIPanel") : null;
  const h = stacked ? stacked.height + 2 * PANEL_PAD : height!;
  useFits("ViroUIPanel", x, y, width, h);
  const outer = useContext(AreaContext);
  const { materials } = useTheme();
  const layer = useLayer();
  const area = {
    left: -width / 2 + PANEL_PAD, right: width / 2 - PANEL_PAD, bottom: -h / 2 + PANEL_PAD, top: h / 2 - PANEL_PAD, owner: "ViroUIPanel", pad: PANEL_PAD,
    cardTop: outer ? outer.cardTop - y : h / 2, cardBottom: outer ? outer.cardBottom - y : -h / 2,
  };
  return (
    <ViroNode position={[x, y, 0.001]}>
      <ViroPolygon highAccuracyEvents vertices={roundedRect(width, h, 0.04)} holes={[]} materials={[materials.panel]} renderingOrder={layer.card} shadowCastingBitMask={0} />
      <AreaContext.Provider value={area}>{stacked ? stacked.place(area.top) : children}</AreaContext.Provider>
    </ViroNode>
  );
}
Object.assign(ViroUIPanel, {
  fills: true,
  size: (p: { width?: number; height?: number; gap?: number; children?: React.ReactNode }) => {
    const width = p.width ?? TEXT_W;
    return [width, p.height ?? stack(p.children, width - 2 * PANEL_PAD, p.gap ?? GAP, "ViroUIPanel").height + 2 * PANEL_PAD];
  },
});
