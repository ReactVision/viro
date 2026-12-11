import React, { useContext, useRef, useState } from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { ViroQuad } from "../../ViroQuad";
import { AreaContext, fill, flatten, LayerContext, Place, sizeOf, useFits, useLayer, warned } from "../internal/layout";
import { roundedRect, type Vec } from "../internal/shapes";
import { GAP, ORDER, TEXT_W } from "../ViroUIConstants";
import { useTheme } from "../ViroUITheme";

// The scrollbar's zone at the right edge, its drawn track (a radius under half its width leaves no duplicate
// vertices where the corner arcs meet), and the shortest thumb.
const BAR_ZONE = 0.07;
const BAR_W = 0.014;
const MIN_THUMB = 0.05;
// Rows are squashed to a tenth of their depth so they all sit behind the clip strips, and the strips behind the
// faces of the parts around the scroll view (a button's face is 0.002 in front of its card).
const ROW_DEPTH = 0.1;
const CLIP_Z = 0.001;

export type ViroUIScrollViewProps = {
  x?: number; y?: number; width?: number; height: number; gap?: number; reveal?: number; children?: React.ReactNode;
};

// The layers a scroll view's rows take and the order of its strips, for a scroll view on a card or in an open dropdown.
function rowLayers(outer: { text: number }) {
  if (outer.text === ORDER.text) return { clip: ORDER.clip, rows: { card: ORDER.scrollCard, highlight: ORDER.scrollHighlight, text: ORDER.scrollText } };
  if (outer.text === ORDER.popupText) {
    return { clip: ORDER.popupClip, rows: { card: ORDER.popupScrollCard, highlight: ORDER.popupScrollHighlight, text: ORDER.popupScrollText } };
  }
  return null;
}

/**
 * A window `height` tall onto a stack of rows that may be taller, with a scrollbar at its right edge: swipe the
 * rows, drag the thumb, or tap the bar to jump there. A swipe that starts on a row is not a tap on it. `reveal` is the index of a row to scroll to when it first shows. Rows past its top and bottom edges are cut off, with a hard straight edge,
 * and take no taps. It has no background of its own: put it on a card, or in a Panel. A scene's own part in a row
 * takes its draw order from ViroUI.useLayer(), or it is not cut off. A scroll view inside another is not cut off.
 * A row that scrolls out of the window is unmounted, so state kept inside it (an open dropdown, hover) starts over
 * when it scrolls back: keep a row's state in the scene.
 */
export function ViroUIScrollView({ x = 0, y = 0, width = TEXT_W, height, gap = GAP, reveal, children }: ViroUIScrollViewProps) {
  useFits("ViroUIScrollView", x, y, width, height);
  const { materials } = useTheme();
  const outer = useLayer();
  const area = useContext(AreaContext);
  const layers = rowLayers(outer);
  if (!layers) {
    const message = "[Viro kit] A ViroUIScrollView inside another scroll view is not cut off at its edges.";
    if (!warned.has(message)) { warned.add(message); console.warn(message); }
  }
  const contentW = width - BAR_ZONE;
  const items = flatten(children).map((c) => fill(c, contentW));
  const sizes = items.map((c) => sizeOf(c, "ViroUIScrollView"));
  const tops: number[] = [];
  let contentH = 0;
  sizes.forEach(([, h], i) => { tops.push(contentH); contentH += h + (i < sizes.length - 1 ? gap : 0); });
  const maxOffset = Math.max(0, contentH - height);
  // A revealed row is centred in the window, as far as the ends allow.
  const [offset, setOffset] = useState(() =>
    reveal === undefined || !sizes[reveal] ? 0 : Math.max(0, tops[reveal]! + sizes[reveal]![1] / 2 - height / 2));
  const off = Math.min(offset, maxOffset);
  const latest = useRef(off);
  latest.current = off;
  const strip = Math.max(0.05, ...sizes.map(([, h]) => h)) + 0.02;

  const thumbH = maxOffset > 0 ? Math.max(MIN_THUMB, (height * height) / contentH) : height;
  const travel = height - thumbH;
  const barX = width / 2 - BAR_ZONE / 2;
  // The bar's ends in world space, read when a press starts, as the slider does.
  const top = useRef<ViroNode>(null);
  const bottom = useRef<ViroNode>(null);
  const swipeNode = useRef<ViroNode>(null);
  const ends = useRef<Promise<[Vec, Vec] | null> | null>(null);
  const down = useRef<Vec | null>(null);
  const [target, setTarget] = useState(0);
  const offsetAt = ([t, b]: [Vec, Vec], p: Vec) => {
    const d = [b[0] - t[0], b[1] - t[1], b[2] - t[2]];
    const len = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    if (len === 0) return latest.current;
    const along = ((p[0] - t[0]) * d[0] + (p[1] - t[1]) * d[1] + (p[2] - t[2]) * d[2]) / len;
    return Math.min(1, Math.max(0, along)) * maxOffset;
  };
  const set = (v: number) => {
    if (Math.abs(v - latest.current) < 1e-4) return;
    latest.current = v;
    setOffset(v);
  };
  const press = (state: number, position: Vec) => {
    if (maxOffset === 0) return;
    if (state === 1) {
      down.current = position;
      const read = Promise.all([top.current?.getTransformAsync(), bottom.current?.getTransformAsync()])
        .then(([t, b]): [Vec, Vec] | null => (t && b ? [t.position as Vec, b.position as Vec] : null))
        .catch(() => null);
      ends.current = read;
      read.then((e) => e && set(offsetAt(e, position)));
    } else if (state === 2) {
      down.current = null;
      setTarget((k) => k + 1);
    }
  };
  // A swipe on the rows: their node's ReportOnly drag reports where the pointer has moved and moves nothing.
  // Each report is the node's own position plus the pointer's travel since the press, and nothing marks a new
  // press: reports are spaced by distance, not time, and a press on a row's own button sends its click states to
  // that button. So a report is measured from the nearer of the last report and the node, which a new press
  // starts at; one that follows the last within 60 ms (no finger lifts and lands that fast) continues it, however
  // fast it passes the node. The 250 ms gap only says when to read the node's place again.
  const swipe = useRef<{
    last: Vec | null; at: number; queue: Promise<void>; frame: Promise<{ o: Vec; up: Vec; perMetre: number } | null> | null;
  }>({ last: null, at: 0, queue: Promise.resolve(), frame: null });
  const onSwipe = (p: Vec) => {
    if (maxOffset === 0) return;
    const sw = swipe.current;
    const now = Date.now();
    const gap = now - sw.at;
    if (!sw.frame || gap > 250) {
      sw.frame = Promise.all([top.current?.getTransformAsync(), bottom.current?.getTransformAsync(), swipeNode.current?.getTransformAsync()])
        .then(([t, b, o]) => {
          if (!t || !b || !o) return null;
          const d = [t.position[0] - b.position[0], t.position[1] - b.position[1], t.position[2] - b.position[2]] as Vec;
          const len = Math.hypot(d[0], d[1], d[2]);
          return len > 0 ? { o: o.position as Vec, up: [d[0] / len, d[1] / len, d[2] / len] as Vec, perMetre: travel / len } : null;
        })
        .catch(() => null);
    }
    sw.at = now;
    const frame = sw.frame;
    // Queued, so reports apply in the order they came whichever read they wait on.
    sw.queue = sw.queue.then(() => frame).then((f) => {
      if (!f) return;
      const to = (from: Vec): Vec => [p[0] - from[0], p[1] - from[1], p[2] - from[2]];
      const fromNode = to(f.o);
      const fromLast = sw.last && to(sw.last);
      const d = fromLast && (gap < 60 || Math.hypot(...fromLast) <= Math.hypot(...fromNode)) ? fromLast : fromNode;
      sw.last = p;
      const along = (d[0] * f.up[0] + d[1] * f.up[1] + d[2] * f.up[2]) * f.perMetre;
      set(Math.min(maxOffset, Math.max(0, latest.current + along)));
    });
  };
  const drag = (p: Vec) => {
    const start = down.current;
    if (!start || !ends.current) return;
    ends.current.then((e) => {
      if (!e) return;
      // The target started centred on the bar, so its move from there is the pointer's move from the press.
      const mid = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2, (e[0][2] + e[1][2]) / 2];
      set(offsetAt(e, [start[0] + p[0] - mid[0], start[1] + p[1] - mid[1], start[2] + p[2] - mid[2]]));
    });
  };

  // Only rows that reach into the window are drawn, so a strip need only be one row tall.
  const rows = items.map((c, i) => {
    const h = sizes[i]![1];
    const cy = height / 2 - tops[i]! - h / 2 + off;
    if (cy - h / 2 > height / 2 || cy + h / 2 < -height / 2) return null;
    return <Place key={c.key ?? i} x={-BAR_ZONE / 2} y={cy}>{c}</Place>;
  });
  const rowArea = area && {
    left: -contentW / 2 - BAR_ZONE / 2, right: contentW / 2 - BAR_ZONE / 2, bottom: -Infinity, top: Infinity, owner: "ViroUIScrollView", pad: 0,
    cardTop: area.cardTop - y, cardBottom: area.cardBottom - y,
  };
  const thumbY = travel / 2 - (maxOffset > 0 ? (off / maxOffset) * travel : 0);
  return (
    <ViroNode position={[x, y, 0.0005]}>
      <ViroNode ref={swipeNode} onDrag={onSwipe} dragType="ReportOnly">
        {/* Behind the rows, so a swipe that starts between two rows scrolls too. */}
        <ViroQuad position={[-BAR_ZONE / 2, 0, 0.0001]} width={contentW} height={height} materials={["viroUIHit"]}
          renderingOrder={(layers ? layers.rows : outer).card} shadowCastingBitMask={0} />
        <ViroNode scale={[1, 1, ROW_DEPTH]}>
          <AreaContext.Provider value={rowArea}>
            <LayerContext.Provider value={layers ? layers.rows : outer}>{rows}</LayerContext.Provider>
          </AreaContext.Provider>
        </ViroNode>
      </ViroNode>
      {layers && [1, -1].map((side) => (
        // Not ignoreEventHandling: a strip takes the taps of the rows behind it.
        <ViroQuad key={side} position={[-BAR_ZONE / 2, side * (height / 2 + strip / 2), CLIP_Z]} width={contentW + 0.04} height={strip}
          materials={["viroUIClip"]} renderingOrder={layers.clip} shadowCastingBitMask={0} />
      ))}
      {maxOffset > 0 && (
        <>
          <ViroPolygon highAccuracyEvents position={[barX, 0, 0.0015]} vertices={roundedRect(BAR_W, height, BAR_W * 0.45)} holes={[]}
            materials={[materials.track]} renderingOrder={outer.highlight} shadowCastingBitMask={0} />
          <ViroPolygon highAccuracyEvents position={[barX, thumbY, 0.0025]} vertices={roundedRect(BAR_W, thumbH, BAR_W * 0.45)} holes={[]}
            materials={[materials.ink]} renderingOrder={outer.text} shadowCastingBitMask={0} />
          <ViroNode ref={top} position={[barX, travel / 2, 0]} />
          <ViroNode ref={bottom} position={[barX, -travel / 2, 0]} />
          {/* The drag target moves with the pointer, so it is put back (remounted) when the press ends. */}
          <ViroQuad key={target} position={[barX, 0, 0.008]} width={BAR_ZONE} height={height} materials={["viroUIHit"]} shadowCastingBitMask={0}
            renderingOrder={outer.text} onClickState={press} onDrag={drag} />
        </>
      )}
    </ViroNode>
  );
}
Object.assign(ViroUIScrollView, {
  fills: true,
  size: (p: { width?: number; height: number }) => [p.width ?? TEXT_W, p.height],
});
