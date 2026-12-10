import React, { useRef, useState } from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { ViroQuad } from "../../ViroQuad";
import { AreaContext, useFits, useLayer } from "../internal/layout";
import { roundedRect, type Vec } from "../internal/shapes";
import { BUTTON_H, GAP, TEXT_W } from "../ViroUIConstants";
import { useTheme } from "../ViroUITheme";
import { ViroUIProgressBar } from "./ViroUIProgressBar";
import { ViroUIText } from "./ViroUIText";
import { KNOB } from "./ViroUIToggle";

const VALUE_W = 0.2;

export type ViroUISliderProps = {
  x?: number; y?: number; width?: number; value: number; min?: number; max?: number; steps?: number; format?: (value: number) => string;
  disabled?: boolean; onChange: (value: number) => void; onChangeEnd?: (value: number) => void;
};

/**
 * A bar with a knob that snaps to `steps` even stops from `min` to `max`; tap along it or drag it to move the knob.
 * `onChange` follows the knob and `onChangeEnd` gets the value on release. `format` shows the value at its right
 * end, such as `(v) => `${v} cm``.
 */
export function ViroUISlider({ x = 0, y = 0, width = TEXT_W, value, min = 0, max = 1, steps = 10, format, disabled = false, onChange, onChangeEnd }: ViroUISliderProps) {
  const knob = KNOB;
  const { colors, materials } = useTheme();
  const layer = useLayer();
  useFits("ViroUISlider", x, y, width + knob, knob);
  const barW = format ? width - VALUE_W - GAP : width;
  const barX = format ? -(VALUE_W + GAP) / 2 : 0;
  const at = (t: number) => barX - barW / 2 + t * barW;
  const t = Math.min(1, Math.max(0, (value - min) / (max - min)));
  // The bar's ends in world space, read when a press starts, so a tap or drag maps onto the bar however the card is turned.
  const left = useRef<ViroNode>(null);
  const right = useRef<ViroNode>(null);
  const ends = useRef<Promise<[Vec, Vec] | null> | null>(null);
  const down = useRef<Vec | null>(null);
  // The value last sent, ahead of the render that brings it back as `value`.
  const latest = useRef(value);
  latest.current = value;
  // The drag target moves with the pointer, so it is put back (remounted) when the press ends.
  const [target, setTarget] = useState(0);
  const valueAt = ([l, r]: [Vec, Vec], p: Vec) => {
    const d = [r[0] - l[0], r[1] - l[1], r[2] - l[2]];
    const along = ((p[0] - l[0]) * d[0] + (p[1] - l[1]) * d[1] + (p[2] - l[2]) * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
    const stop = Math.round(Math.min(1, Math.max(0, along)) * steps);
    return Number((min + (stop / steps) * (max - min)).toFixed(10));
  };
  const set = (v: number) => {
    if (v === latest.current) return;
    latest.current = v;
    onChange(v);
  };
  const press = (state: number, position: Vec) => {
    if (disabled) return;
    if (state === 1) {
      down.current = position;
      const read = Promise.all([left.current?.getTransformAsync(), right.current?.getTransformAsync()])
        .then(([l, r]): [Vec, Vec] | null => (l && r ? [l.position as Vec, r.position as Vec] : null))
        .catch(() => null);
      ends.current = read;
      read.then((e) => e && set(valueAt(e, position)));
    } else if (state === 2) {
      down.current = null;
      setTarget((k) => k + 1);
      // After the press's own value, which waits on the ends.
      ends.current?.then(() => onChangeEnd?.(latest.current));
    }
  };
  const drag = (p: Vec) => {
    const start = down.current;
    if (disabled || !start || !ends.current) return;
    ends.current.then((e) => {
      if (!e) return;
      // The target started centred on the bar, so its move from there is the pointer's move from the press.
      const mid = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2, (e[0][2] + e[1][2]) / 2];
      set(valueAt(e, [start[0] + p[0] - mid[0], start[1] + p[1] - mid[1], start[2] + p[2] - mid[2]]));
    });
  };
  return (
    <ViroNode position={[x, y, 0]}>
      <AreaContext.Provider value={null}>
        <ViroUIProgressBar x={barX} y={0} width={barW} progress={t} />
        {format && (
          <ViroNode position={[width / 2 + knob / 2 - VALUE_W / 2, 0, 0]}>
            <ViroUIText text={format(value)} width={VALUE_W} lines={1} color={disabled ? colors.disabledText : colors.text} align="right" />
          </ViroNode>
        )}
      </AreaContext.Provider>
      <ViroNode ref={left} position={[at(0), 0, 0]} />
      <ViroNode ref={right} position={[at(1), 0, 0]} />
      <ViroPolygon highAccuracyEvents position={[at(t), 0, 0.004]} vertices={roundedRect(knob, knob, knob / 2)} holes={[]}
        materials={[disabled ? materials.inkOff : materials.ink]} renderingOrder={layer.text} shadowCastingBitMask={0} />
      {/* A tap goes to what is drawn last, so the target shares the knob's layer and sits nearer than it. */}
      <ViroQuad key={target} position={[barX, 0, 0.008]} width={barW + knob} height={BUTTON_H} materials={["viroUIHit"]} shadowCastingBitMask={0}
        renderingOrder={layer.text} onClickState={press} onDrag={drag} />
    </ViroNode>
  );
}
// In a stack or row its width is the whole bar, knob included.
Object.assign(ViroUISlider, {
  fills: true,
  inset: KNOB,
  size: (p: { width?: number }) => [p.width === undefined ? TEXT_W + KNOB : p.width + KNOB, KNOB],
});
