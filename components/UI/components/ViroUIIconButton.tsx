import React, { useState } from "react";
import { ViroPolygon } from "../../ViroPolygon";
import { type ViroUIIconName } from "../internal/icons";
import { useFits, useLayer } from "../internal/layout";
import { roundedRect } from "../internal/shapes";
import { BUTTON_H } from "../ViroUIConstants";
import { TONE, useTheme, type ViroUITone } from "../ViroUITheme";
import { ViroUIIcon } from "./ViroUIIcon";
import { ViroUIPressable } from "./ViroUIPressable";

export type ViroUIIconButtonProps = {
  icon: ViroUIIconName; x?: number; y?: number; size?: number; tone?: ViroUITone; disabled?: boolean; onPress: () => void;
};

/** A round button with an icon: grey by default, or another `tone` ("primary" blue). A close button is `icon="close"`. */
export function ViroUIIconButton({ icon, x = 0, y = 0, size = BUTTON_H, tone = "secondary", disabled = false, onPress }: ViroUIIconButtonProps) {
  const [hover, setHover] = useState(false);
  useFits(`ViroUIIconButton "${icon}"`, x, y, size, size);
  const { materials } = useTheme();
  const layer = useLayer();
  const face = disabled ? materials.buttonOff : materials[TONE[tone][hover ? 1 : 0]];
  return (
    <ViroUIPressable x={x} y={y} disabled={disabled} onPress={onPress} onHover={setHover}>
      <ViroPolygon highAccuracyEvents vertices={roundedRect(size, size, size / 2)} holes={[]} materials={[face]} renderingOrder={layer.highlight} shadowCastingBitMask={0} />
      <ViroUIIcon name={icon} y={0} size={size * 0.45} tone={disabled ? "disabled" : "primary"} />
    </ViroUIPressable>
  );
}
Object.assign(ViroUIIconButton, { size: (p: { size?: number }) => [p.size ?? BUTTON_H, p.size ?? BUTTON_H] });
