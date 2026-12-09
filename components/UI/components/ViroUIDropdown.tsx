import React, { useContext, useState } from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { ViroQuad } from "../../ViroQuad";
import { AreaContext, useFits } from "../internal/layout";
import { roundedRect } from "../internal/shapes";
import { BUTTON_H, ORDER } from "../ViroUIConstants";
import { THEME } from "../ViroUITheme";
import { ViroUIIcon } from "./ViroUIIcon";
import { ViroUIText } from "./ViroUIText";

// The guide's smallest target at 2.2 m.
const ROW_H = 0.13;

export type ViroUIDropdownProps = {
  x?: number; y?: number; width?: number; options: string[]; value: string; disabled?: boolean; onChange: (value: string) => void;
};

/**
 * A field showing the chosen option; tapping it opens the list of options over the card, below the field or above
 * it when its card has more room there. A tap anywhere else closes the list and does nothing else.
 */
export function ViroUIDropdown({ x = 0, y = 0, width = 0.5, options, value, disabled = false, onChange }: ViroUIDropdownProps) {
  const [open, setOpen] = useState(false);
  useFits(`ViroUIDropdown "${value}"`, x, y, width, BUTTON_H);
  const [hover, setHover] = useState(false);
  const [hoverRow, setHoverRow] = useState<number | null>(null);
  const area = useContext(AreaContext);
  const listH = options.length * ROW_H + 0.02;
  const below = area ? y - BUTTON_H / 2 - area.cardBottom : Infinity;
  const above = area ? area.cardTop - (y + BUTTON_H / 2) : 0;
  const up = listH > below && above > below;
  const listY = (up ? 1 : -1) * (BUTTON_H / 2 + 0.01 + listH / 2);
  return (
    <ViroNode position={[x, y, 0]}>
      <AreaContext.Provider value={null}>
      <ViroNode position={[0, 0, 0.002]} onClick={() => { if (disabled) return; setOpen((o) => !o); }} onHover={setHover}>
        <ViroPolygon highAccuracyEvents vertices={roundedRect(width, BUTTON_H, 0.04)} holes={[]} materials={[hover && !disabled ? "viroUIControlLit" : "viroUIControl"]}
          renderingOrder={ORDER.highlight} shadowCastingBitMask={0} />
        <ViroUIText text={value} x={-0.03} y={0} width={width - 0.14} color={disabled ? THEME.disabledText : THEME.text} />
        <ViroUIIcon name={open ? "chevron-up" : "chevron-down"} x={width / 2 - 0.06} y={0} size={0.05} tone={disabled ? "disabled" : "primary"} />
      </ViroNode>
      {open && (
        // Takes every tap that misses the list, so it closes the list and reaches nothing behind it (a control,
        // an AR surface). It draws nothing; the list is nearer, so the list's rows still take theirs.
        <ViroQuad position={[0, 0, 0.015]} width={8} height={8} materials={["viroUIHit"]} renderingOrder={ORDER.popup} shadowCastingBitMask={0}
          onClick={() => setOpen(false)} />
      )}
      {open && (
        // Nearer the camera than the card's other controls, so the open list takes the taps.
        <ViroNode position={[0, listY, 0.02]}>
          <ViroPolygon highAccuracyEvents vertices={roundedRect(width, listH, 0.04)} holes={[]} materials={["viroUIControl"]} renderingOrder={ORDER.popup}
            shadowCastingBitMask={0} />
          {options.map((option, i) => {
            const chosen = option === value;
            const lit = hoverRow === i;
            return (
              <ViroNode key={option} position={[0, listH / 2 - 0.01 - ROW_H / 2 - i * ROW_H, 0.002]}
                onClick={() => { onChange(option); setOpen(false); }} onHover={(on: boolean) => setHoverRow((h) => (on ? i : h === i ? null : h))}>
                <ViroPolygon highAccuracyEvents vertices={roundedRect(width - 0.02, ROW_H - 0.01, 0.03)} holes={[]}
                  materials={[chosen ? (lit ? "viroUIButtonLit" : "viroUIButton") : lit ? "viroUIControlLit" : "viroUIControl"]} renderingOrder={ORDER.popup}
                  shadowCastingBitMask={0} />
                <ViroUIText text={option} x={0} y={0} width={width - 0.08} color={THEME.text} bold={chosen} order={ORDER.popupText} />
              </ViroNode>
            );
          })}
        </ViroNode>
      )}
      </AreaContext.Provider>
    </ViroNode>
  );
}
Object.assign(ViroUIDropdown, { shares: true, size: (p: { width?: number }) => [p.width ?? 0.5, BUTTON_H] });
