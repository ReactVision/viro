import React, { useEffect, useState } from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { type ViroUIIconName } from "../internal/icons";
import { useFits, useLayer, warned } from "../internal/layout";
import { roundedRect } from "../internal/shapes";
import { BOLD_W, EM, ems } from "../internal/textMetrics";
import { BUTTON_H, BUTTON_W, TEXT_SCALE } from "../ViroUIConstants";
import { TONE, useTheme, type ViroUITone } from "../ViroUITheme";
import { ViroUIIcon } from "./ViroUIIcon";
import { ViroUIPressable } from "./ViroUIPressable";
import { ViroUIText } from "./ViroUIText";

const ICON_GAP = 0.025;
const BUTTON_ICON = BUTTON_H * 0.4;
// The margin between a pill's end and its label.
const BUTTON_INSET = 0.06;
const labelWidth = (label: string) => ems(label) * 48 * EM * BOLD_W * TEXT_SCALE;
const iconWidth = (icon?: ViroUIIconName) => (icon ? BUTTON_ICON + ICON_GAP : 0);
/** The width a Button needs for its label and icon, and never less than BUTTON_W. */
const buttonWidth = (label: string, icon?: ViroUIIconName) => Math.max(BUTTON_W, labelWidth(label) + iconWidth(icon) + 2 * BUTTON_INSET);

export type ViroUIButtonProps = {
  label: string; icon?: ViroUIIconName; x?: number; y?: number; width?: number; tone?: ViroUITone; disabled?: boolean; onPress: () => void;
};

/**
 * A pill that lights under the pointer and dips when pressed: blue by default, or another `tone` ("secondary" grey
 * for a lesser action or an unselected choice, "success", "warning", "danger"). An action not available yet stays as
 * a grey disabled pill. With no `width` it is as wide as its label needs. `icon` goes before the label.
 */
export function ViroUIButton({ label, icon, x = 0, y = 0, width, tone = "primary", disabled = false, onPress }: ViroUIButtonProps) {
  const [hover, setHover] = useState(false);
  const { colors, materials } = useTheme();
  const layer = useLayer();
  const w = width ?? buttonWidth(label, icon);
  useFits(`ViroUIButton "${label}"`, x, y, w, BUTTON_H);
  useEffect(() => {
    const need = labelWidth(label) + iconWidth(icon) + BUTTON_INSET;
    if (width === undefined || need <= width) return;
    const message = `[Viro kit] ViroUIButton "${label}" needs about ${need.toFixed(2)} m for its label but is ${width} m wide. Leave width out, or shorten the label.`;
    if (!warned.has(message)) { warned.add(message); console.warn(message); }
  }, [label, icon, width]);
  const ink = disabled ? colors.disabledText : colors.text;
  // The label and icon are centred together; the label's own x and y stay 0 so the scene check can read them.
  const shift = icon ? (BUTTON_ICON + ICON_GAP) / 2 : 0;
  const labelW = w - iconWidth(icon);
  return (
    <ViroUIPressable x={x} y={y} disabled={disabled} onPress={onPress} onHover={setHover}>
      <ViroPolygon highAccuracyEvents vertices={roundedRect(w, BUTTON_H, BUTTON_H / 2)} holes={[]}
        materials={[disabled ? materials.buttonOff : materials[TONE[tone][hover ? 1 : 0]]]} renderingOrder={layer.highlight} shadowCastingBitMask={0} />
      {icon && <ViroUIIcon name={icon} x={shift - Math.min(labelWidth(label), labelW) / 2 - ICON_GAP - BUTTON_ICON / 2} y={0} size={BUTTON_ICON} tone={disabled ? "disabled" : "primary"} />}
      <ViroNode position={[shift, 0, 0]}>
        <ViroUIText text={label} width={labelW} y={0} lines={1} color={ink} bold align="center" />
      </ViroNode>
    </ViroUIPressable>
  );
}
Object.assign(ViroUIButton, { shares: true, size: (p: { width?: number; label: string; icon?: ViroUIIconName }) => [p.width ?? buttonWidth(p.label, p.icon), BUTTON_H] });
