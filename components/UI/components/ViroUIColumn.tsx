import React from "react";
import { stack } from "../internal/layout";
import { GAP, TEXT_W } from "../ViroUIConstants";

export type ViroUIColumnProps = { width?: number; gap?: number; children?: React.ReactNode };

/** Stacks parts top to bottom with no background, as a title over its detail line beside a button in a Row. */
export function ViroUIColumn({ width = TEXT_W, gap = GAP, children }: ViroUIColumnProps) {
  const { height, place } = stack(children, width, gap, "ViroUIColumn");
  return <>{place(height / 2)}</>;
}
Object.assign(ViroUIColumn, {
  fills: true,
  size: (p: { width?: number; gap?: number; children?: React.ReactNode }) =>
    [p.width ?? TEXT_W, stack(p.children, p.width ?? TEXT_W, p.gap ?? GAP, "ViroUIColumn").height],
});
