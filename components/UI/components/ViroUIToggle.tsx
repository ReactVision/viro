import React, { useState } from "react";
import { ViroPolygon } from "../../ViroPolygon";
import { useFits, useLayer } from "../internal/layout";
import { roundedRect } from "../internal/shapes";
import { BUTTON_H } from "../ViroUIConstants";
import { TONE, useTheme } from "../ViroUITheme";
import { ViroUIPressable } from "./ViroUIPressable";

// As tall as a button: the guide's smallest target at 2.2 m is about 0.13 m.
const TOGGLE_W = 0.24;
const TOGGLE_H = BUTTON_H;
export const KNOB = 0.075;

export type ViroUIToggleProps = {
  x?: number; y?: number; value: boolean; disabled?: boolean; onChange: (value: boolean) => void;
};

/** An on/off switch. Put a Text beside it saying what it switches. */
export function ViroUIToggle({ x = 0, y = 0, value, disabled = false, onChange }: ViroUIToggleProps) {
  const [hover, setHover] = useState(false);
  useFits("ViroUIToggle", x, y, TOGGLE_W, TOGGLE_H);
  const { materials } = useTheme();
  const layer = useLayer();
  const track = disabled ? materials.buttonOff : materials[TONE[value ? "primary" : "secondary"][hover ? 1 : 0]];
  const knob = TOGGLE_H * 0.76;
  return (
    <ViroUIPressable x={x} y={y} disabled={disabled} onPress={() => onChange(!value)} onHover={setHover}>
      <ViroPolygon highAccuracyEvents vertices={roundedRect(TOGGLE_W, TOGGLE_H, TOGGLE_H / 2)} holes={[]} materials={[track]} renderingOrder={layer.highlight}
        shadowCastingBitMask={0} />
      <ViroPolygon highAccuracyEvents position={[(value ? 1 : -1) * (TOGGLE_W - TOGGLE_H) / 2, 0, 0.002]} vertices={roundedRect(knob, knob, knob / 2)} holes={[]}
        materials={[disabled ? materials.inkOff : materials.ink]} renderingOrder={layer.text} shadowCastingBitMask={0} />
    </ViroUIPressable>
  );
}
Object.assign(ViroUIToggle, { size: () => [TOGGLE_W, TOGGLE_H] });
