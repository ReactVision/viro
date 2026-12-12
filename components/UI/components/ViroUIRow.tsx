import React from "react";
import { fill, flatten, flexible, Place, sizeOf } from "../internal/layout";
import { GAP, TEXT_W } from "../ViroUIConstants";

export type ViroUIRowProps = {
  width?: number; gap?: number; justify?: "between" | "start" | "center" | "end"; align?: "top" | "center" | "bottom";
  children?: React.ReactNode;
};

/**
 * Puts its parts side by side across `width`. Parts with no width set share the space left. When every part has
 * a width, `justify` says where the space goes: between them (one part is centred), or before or after them all.
 * `align` lines up parts of different heights: a button beside a Column that gains a line stays at its top with "top".
 */
export function ViroUIRow({ width = TEXT_W, gap = GAP, justify = "between", align = "center", children }: ViroUIRowProps) {
  const items = flatten(children);
  const share = justify === "between" && items.length > 1;
  const flex = items.filter((c) => flexible(c, share)).length;
  const fixed = items.reduce((sum, c) => sum + (flexible(c, share) ? 0 : sizeOf(c, "Row")[0]), 0);
  const spare = width - fixed - gap * Math.max(0, items.length - 1);
  const sized = items.map((c) => fill(c, Math.max(0, spare / Math.max(1, flex)), share));
  const spread = !flex && justify === "between" && items.length > 1;
  const between = spread ? gap + spare / (items.length - 1) : gap;
  const lead = flex || spread ? 0 : justify === "start" ? 0 : justify === "end" ? spare : spare / 2;
  const height = Math.max(0, ...sized.map((c) => sizeOf(c, "Row")[1]));
  let x = -width / 2 + lead;
  return (
    <>
      {sized.map((c, i) => {
        const [w, h] = sizeOf(c, "Row");
        const y = align === "top" ? (height - h) / 2 : align === "bottom" ? (h - height) / 2 : 0;
        const node = <Place key={c.key ?? i} x={x + w / 2} y={y}>{c}</Place>;
        x += w + between;
        return node;
      })}
    </>
  );
}
Object.assign(ViroUIRow, {
  fills: true,
  size: (p: { width?: number; children?: React.ReactNode }) => [p.width ?? TEXT_W, Math.max(0, ...flatten(p.children).map((c) => sizeOf(c, "Row")[1]))],
});
