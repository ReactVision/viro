import React, { useEffect, useMemo, useRef, useState } from "react";
import { ViroGeometry } from "../../ViroGeometry";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { ViroQuad } from "../../ViroQuad";
import { AreaContext, stack } from "../internal/layout";
import { cornerBand, roundedRect, slab, softShadow, type Vec } from "../internal/shapes";
import { CARD_W, GAP, ORDER, PAD, READ_AT } from "../ViroUIConstants";
import { useTheme } from "../ViroUITheme";

export type ViroUICardProps = {
  height?: number; width?: number; pad?: number; gap?: number; anchor?: "center" | "top" | "bottom"; position?: Vec; scale?: number; readFrom?: number;
  billboard?: boolean | "y"; lit?: boolean; movable?: boolean; resizable?: boolean; minWidth?: number;
  onResize?: (width: number, height: number) => void; children?: React.ReactNode;
};

const LIT_DEPTH = 0.03;
// A movable card's grab bar, under its bottom edge, and the larger target around it.
const GRAB_W = 0.28;
const GRAB_H = 0.024;
const GRAB_GAP = 0.05;
const noop = () => {};
// A resizable card's corner handles: a band around each rounded corner, just outside it, and a square target.
const CORNER_R = 0.06;
const BAND_OFF = 0.02;
const BAND_T = 0.016;
const BAND_ARM = 0.06;
const CORNER_HIT = 0.14;
const MAX_W = 3.3;
const MIN_H = 0.25;
const MAX_H = 3;
// Reference points for reading the card's axes in world space, this far along its x and y.
const AXIS = 0.1;
type Box = { w: number; h: number; cx: number; cy: number };
type Frame = { o: Vec; x: Vec; y: Vec };
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The band shows only while its corner is hovered, as XR Blocks does. The node sits at the card's corner, so a
// ReportOnly drag reports where that corner is taken: the press's start point plus the pointer's travel.
function Corner({ sx, sy, w, h, onPress, onDrag }: {
  sx: 1 | -1; sy: 1 | -1; w: number; h: number; onPress: (state: number) => void; onDrag: (p: Vec) => void;
}) {
  const { materials } = useTheme();
  const [hot, setHot] = useState(false);
  const r = Math.min(CORNER_R, w / 2, h * 0.45);
  const band = useMemo(
    () => cornerBand(r, BAND_OFF, BAND_T, BAND_ARM).map(([x, y]): [number, number] => [sx * (x - r), sy * (y - r)]),
    [r, sx, sy]);
  return (
    <ViroNode position={[(sx * w) / 2, (sy * h) / 2, 0]} onHover={setHot} onClickState={onPress} onDrag={onDrag} dragType="ReportOnly">
      <ViroPolygon highAccuracyEvents visible={hot} vertices={band} holes={[]} materials={[materials.ink]}
        renderingOrder={ORDER.highlight} shadowCastingBitMask={0} />
      <ViroQuad position={[sx * 0.03, sy * 0.03, 0.004]} width={CORNER_HIT} height={CORNER_HIT} materials={["viroUIHit"]}
        renderingOrder={ORDER.highlight} shadowCastingBitMask={0} />
    </ViroNode>
  );
}

/**
 * The dark rounded card, with its text, buttons and controls as children. With no `height` it stacks them top
 * to bottom, `gap` apart, and grows to fit; with one, place each child yourself with x and y. `anchor` is the
 * edge its node holds as it grows: "bottom" keeps a button row still when a line appears above it.
 * `pad` is the margin inside its edge: keep PAD, except on a small tile.
 * Every polygon in the kit sets highAccuracyEvents: a tap is otherwise tested against a node's world-axis
 * bounding box, and on a card that is turned (on an image marker, on a wall) the card's box covers its buttons.
 * `readFrom` is the distance in metres it is read from: the card is drawn for READ_AT (2.2 m), and scales by
 * readFrom / 2.2, so its text stays as legible at 4 m as at 2.2 m. `scale` multiplies on top.
 * `billboard` turns it to face the camera every frame, `"y"` about the vertical only (it stays upright).
 * `lit` makes it a PBR slab LIT_DEPTH thick that takes the scene's lights and casts their shadows, with a soft
 * shadow under it. It needs lights (ViroUILightRig): with none it renders black.
 * `movable` adds a grab bar under its bottom edge: drag the bar to move the card around you. The drag keeps the
 * card's distance from the viewer, so it keeps its size on screen and needs no rescaling. Once moved, the card
 * turns about the vertical to face the viewer, unless `billboard` says otherwise. A drag on the card itself, or on
 * its buttons, does not move it.
 * `resizable` adds a handle at each corner, shown while the pointer is on that corner: drag one to resize the card while the opposite corner stays put. The
 * width changes and the parts inside are laid out again across it; a card with no `height` keeps at least the
 * height its parts need (narrower makes it taller), and one with a `height` takes the dragged height. `minWidth`
 * is the narrowest it goes (default 0.5 m, or the widest part with its own width): set it when a row of parts needs
 * more. Once resized the card keeps its new size and place until `width` or `height` changes, and `onResize` gets
 * each new size.
 */
export function ViroUICard({
  height, width = CARD_W, pad = PAD, gap = GAP, anchor = "center", position, scale, readFrom, billboard, lit = false, movable = false,
  resizable = false, minWidth, onResize, children,
}: ViroUICardProps) {
  const { materials } = useTheme();
  const [moved, setMoved] = useState(false);
  const [grabLit, setGrabLit] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  // A parent that feeds onResize's size back as `width` or `height` keeps the box: only another value drops it.
  const sent = useRef<[number, number] | null>(null);
  const prev = useRef([width, height]);
  useEffect(() => {
    const [pw, ph] = prev.current;
    prev.current = [width, height];
    const echo = sent.current && (width === pw || width === sent.current[0]) && (height === ph || height === sent.current[1]);
    if (!echo) setBox(null);
  }, [width, height]);
  const s = (scale ?? 1) * (readFrom === undefined ? 1 : readFrom / READ_AT);
  const w = box?.w ?? width;
  const contentH = (cw: number) => stack(children, cw - 2 * pad, gap, "ViroUICard").height + 2 * pad;
  const stacked = height === undefined ? stack(children, w - 2 * pad, gap, "ViroUICard") : null;
  const h = stacked ? Math.max(stacked.height + 2 * pad, box?.h ?? 0) : box?.h ?? height!;
  const area = { left: -w / 2 + pad, right: w / 2 - pad, bottom: -h / 2 + pad, top: h / 2 - pad, owner: "ViroUICard", pad, cardTop: h / 2, cardBottom: -h / 2 };
  const shift = anchor === "top" ? -h / 2 : anchor === "bottom" ? h / 2 : 0;
  const [cx, cy] = box ? [box.cx, box.cy] : [0, shift];
  const body = lit ? slab(w, h, 0.06, LIT_DEPTH) : null;
  const shadow = lit ? softShadow(w, h, 0.06, 0.07) : null;
  const turn = billboard ?? (moved ? "y" : undefined);
  const behaviors = turn === "y" ? ["billboardY" as const] : turn ? ["billboard" as const] : undefined;

  // Resizing works in the card's own frame (the face's parent), read in world space from three reference nodes
  // when a corner is pressed, so it holds however the card is placed, turned or scaled.
  const refs = [useRef<ViroNode>(null), useRef<ViroNode>(null), useRef<ViroNode>(null)];
  const drag = useRef<{ sx: number; sy: number; opp: [number, number]; frame: Promise<Frame | null>; last: Box } | null>(null);
  const narrowest = Math.max(minWidth ?? 0.5, ...React.Children.toArray(children).map((c) =>
    React.isValidElement(c) && (c.props as { width?: number }).width !== undefined ? (c.props as { width: number }).width + 2 * pad : 0));
  const press = (sx: 1 | -1, sy: 1 | -1) => (state: number) => {
    if (state !== 1) return;
    const frame = Promise.all(refs.map((r) => r.current?.getTransformAsync()))
      .then(([o, x, y]): Frame | null => (o && x && y ? { o: o.position as Vec, x: sub(x.position as Vec, o.position as Vec), y: sub(y.position as Vec, o.position as Vec) } : null))
      .catch(() => null);
    drag.current = { sx, sy, opp: [cx - (sx * w) / 2, cy - (sy * h) / 2], frame, last: { w, h, cx, cy } };
  };
  const resize = (p: Vec) => {
    const d = drag.current;
    if (!d) return;
    d.frame.then((f) => {
      if (!f || drag.current !== d) return;
      const rel = sub(p, f.o);
      const lx = (dot(rel, f.x) / dot(f.x, f.x)) * AXIS;
      const ly = (dot(rel, f.y) / dot(f.y, f.y)) * AXIS;
      const nw = Math.min(MAX_W, Math.max(narrowest, d.sx * (lx - d.opp[0])));
      const dragged = Math.min(MAX_H, Math.max(MIN_H, d.sy * (ly - d.opp[1])));
      const nh = height === undefined ? Math.max(contentH(nw), dragged) : dragged;
      if (Math.abs(nw - d.last.w) < 0.003 && Math.abs(nh - d.last.h) < 0.003) return;
      d.last = { w: nw, h: nh, cx: d.opp[0] + (d.sx * nw) / 2, cy: d.opp[1] + (d.sy * nh) / 2 };
      setBox({ ...d.last, h: height === undefined ? dragged : nh });
      sent.current = [nw, nh];
      onResize?.(nw, nh);
    });
  };
  const corners = resizable && ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([sx, sy]) => (
    <Corner key={`${sx}${sy}`} sx={sx} sy={sy} w={w} h={h} onPress={press(sx, sy)} onDrag={resize} />
  ));
  const frameRefs = resizable && (
    <>
      <ViroNode ref={refs[0]} />
      <ViroNode ref={refs[1]} position={[AXIS, 0, 0]} />
      <ViroNode ref={refs[2]} position={[0, AXIS, 0]} />
    </>
  );
  const face = (
    <ViroNode position={[cx, cy, 0]}>
      {shadow && (
        <ViroGeometry position={[0, -0.025, -LIT_DEPTH - 0.004]} vertices={shadow.vertices} normals={shadow.normals} texcoords={shadow.texcoords}
          triangleIndices={shadow.triangleIndices} materials={["viroUIShadow"]} renderingOrder={ORDER.shadow} shadowCastingBitMask={0} lightReceivingBitMask={0} ignoreEventHandling />
      )}
      {body && (
        <ViroGeometry vertices={body.vertices} normals={body.normals} texcoords={body.texcoords} triangleIndices={body.triangleIndices}
          materials={[materials.cardLit]} renderingOrder={ORDER.card} ignoreEventHandling />
      )}
      <ViroPolygon highAccuracyEvents vertices={roundedRect(w, h, 0.06)} holes={[]} materials={[lit ? materials.cardLit : materials.card]} renderingOrder={ORDER.card} shadowCastingBitMask={0} />
      <AreaContext.Provider value={area}>{stacked ? stacked.place(area.top) : children}</AreaContext.Provider>
      {corners}
    </ViroNode>
  );
  const scaled = scale === undefined && readFrom === undefined ? undefined : ([s, s, s] as Vec);
  if (!movable) {
    return <ViroNode position={position} scale={scaled} transformBehaviors={behaviors}>{frameRefs}{face}</ViroNode>;
  }
  // The outer node keeps `position`; the drag moves the node inside it, so a new `position` still places the card.
  // A drag that starts on the face reaches the node around it first, whose drag type with no plane leaves it where
  // it is, so only a drag on the bar moves the card. It sits above the turning node: a node being dragged keeps its
  // world rotation, and one under a turning node would keep a turn it made while held.
  return (
    <ViroNode position={position} scale={scaled}>
      <ViroNode onDrag={() => { if (!moved) setMoved(true); }} dragType="FixedDistance">
        <ViroNode onDrag={noop} dragType="FixedToPlane">
          <ViroNode transformBehaviors={behaviors}>{frameRefs}{face}</ViroNode>
        </ViroNode>
        <ViroNode transformBehaviors={behaviors}>
          <ViroNode position={[cx, cy - h / 2 - GRAB_GAP, 0]} onHover={setGrabLit}>
            <ViroPolygon highAccuracyEvents vertices={roundedRect(GRAB_W, GRAB_H, GRAB_H / 2)} holes={[]} materials={[grabLit ? materials.ink : materials.inkDim]}
              renderingOrder={ORDER.highlight} shadowCastingBitMask={0} />
            <ViroQuad position={[0, 0, 0.004]} width={GRAB_W + 0.2} height={GRAB_GAP * 2} materials={["viroUIHit"]} renderingOrder={ORDER.highlight} shadowCastingBitMask={0} />
          </ViroNode>
        </ViroNode>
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
