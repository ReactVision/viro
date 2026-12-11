import React, { useContext, useState } from "react";
import { ViroNode } from "../../ViroNode";
import { ViroPolygon } from "../../ViroPolygon";
import { ViroQuad } from "../../ViroQuad";
import { AreaContext, LayerContext, useFits, useLayer } from "../internal/layout";
import { roundedRect } from "../internal/shapes";
import { BUTTON_H, ORDER } from "../ViroUIConstants";
import { useTheme } from "../ViroUITheme";
import { ViroUIIcon } from "./ViroUIIcon";
import { ViroUIScrollView } from "./ViroUIScrollView";
import { ViroUIText } from "./ViroUIText";

// The guide's smallest target at 2.2 m.
const ROW_H = 0.13;
// A longer list scrolls.
const MAX_ROWS = 5;
const POPUP_LAYER = { card: ORDER.popup, highlight: ORDER.popup, text: ORDER.popupText };

export type ViroUIDropdownProps = {
  x?: number; y?: number; width?: number; options: string[]; value: string; disabled?: boolean; onChange: (value: string) => void;
};

type OptionProps = { option: string; width?: number; chosen: boolean; onPick: () => void };
// The hover lives in the row: a row removed while hovered (the list closed by a pick, or scrolled out) gets no
// hover-out, so state kept above it would light the row again when it comes back.
function Option({ option, width = 0.5, chosen, onPick }: OptionProps) {
  const [lit, setLit] = useState(false);
  const { colors, materials } = useTheme();
  const layer = useLayer();
  return (
    <ViroNode position={[0, 0, 0.002]} onClick={onPick} onHover={setLit}>
      <ViroPolygon highAccuracyEvents vertices={roundedRect(width - 0.02, ROW_H - 0.01, 0.03)} holes={[]}
        materials={[chosen ? (lit ? materials.buttonLit : materials.button) : lit ? materials.controlLit : materials.control]} renderingOrder={layer.highlight}
        shadowCastingBitMask={0} />
      <ViroUIText text={option} x={0} y={0} width={width - 0.08} color={colors.text} bold={chosen} />
    </ViroNode>
  );
}
Object.assign(Option, { fills: true, size: (p: { width?: number }) => [p.width ?? 0.5, ROW_H] });

/**
 * A field showing the chosen option; tapping it opens the list of options over the card, below the field or above
 * it when its card has more room there. A list of more than five options shows five and scrolls, starting at the
 * chosen one. A tap anywhere else closes the list and does nothing else.
 */
export function ViroUIDropdown({ x = 0, y = 0, width = 0.5, options, value, disabled = false, onChange }: ViroUIDropdownProps) {
  const [open, setOpen] = useState(false);
  const { colors, materials } = useTheme();
  const layer = useLayer();
  useFits(`ViroUIDropdown "${value}"`, x, y, width, BUTTON_H);
  const [hover, setHover] = useState(false);
  const area = useContext(AreaContext);
  const scrolls = options.length > MAX_ROWS;
  const listH = Math.min(options.length, MAX_ROWS) * ROW_H + 0.02;
  const below = area ? y - BUTTON_H / 2 - area.cardBottom : Infinity;
  const above = area ? area.cardTop - (y + BUTTON_H / 2) : 0;
  const up = listH > below && above > below;
  const listY = (up ? 1 : -1) * (BUTTON_H / 2 + 0.01 + listH / 2);
  const option = (o: string) => (
    <Option key={o} option={o} chosen={o === value} onPick={() => { onChange(o); setOpen(false); }} />
  );
  return (
    <ViroNode position={[x, y, 0]}>
      <AreaContext.Provider value={null}>
      <ViroNode position={[0, 0, 0.002]} onClick={() => { if (disabled) return; setOpen((o) => !o); }} onHover={setHover}>
        <ViroPolygon highAccuracyEvents vertices={roundedRect(width, BUTTON_H, 0.04)} holes={[]} materials={[hover && !disabled ? materials.controlLit : materials.control]}
          renderingOrder={layer.highlight} shadowCastingBitMask={0} />
        <ViroUIText text={value} x={-0.03} y={0} width={width - 0.14} color={disabled ? colors.disabledText : colors.text} />
        <ViroUIIcon name={open ? "chevron-up" : "chevron-down"} x={width / 2 - 0.06} y={0} size={0.05} tone={disabled ? "disabled" : "primary"} />
      </ViroNode>
      {open && (
        // Takes every tap that misses the list, so it closes the list and reaches nothing behind it (a control,
        // an AR surface). It draws nothing; the list is nearer, so the list's rows still take theirs.
        <ViroQuad position={[0, 0, 0.015]} width={8} height={8} materials={["viroUIHit"]} renderingOrder={ORDER.popup} shadowCastingBitMask={0}
          onClick={() => setOpen(false)} />
      )}
      {open && scrolls && (
        // A scrolling list's edge strip reaches over the field and takes its taps, so the field gets a target in
        // front of the strip, which closes the list as a tap on the field does.
        <ViroQuad position={[0, 0, 0.025]} width={width} height={BUTTON_H} materials={["viroUIHit"]} renderingOrder={ORDER.popupScrollText}
          shadowCastingBitMask={0} onClick={() => setOpen(false)} />
      )}
      {open && (
        // Nearer the camera than the card's other controls, so the open list takes the taps.
        <ViroNode position={[0, listY, 0.02]}>
          <LayerContext.Provider value={POPUP_LAYER}>
            <ViroPolygon highAccuracyEvents vertices={roundedRect(width, listH, 0.04)} holes={[]} materials={[materials.control]} renderingOrder={ORDER.popup}
              shadowCastingBitMask={0} />
            {scrolls ? (
              <ViroUIScrollView width={width} height={listH - 0.02} gap={0} reveal={Math.max(0, options.indexOf(value))}>
                {options.map(option)}
              </ViroUIScrollView>
            ) : (
              options.map((o, i) => (
                <ViroNode key={o} position={[0, listH / 2 - 0.01 - ROW_H / 2 - i * ROW_H, 0]}>
                  {React.cloneElement(option(o), { width })}
                </ViroNode>
              ))
            )}
          </LayerContext.Provider>
        </ViroNode>
      )}
      </AreaContext.Provider>
    </ViroNode>
  );
}
Object.assign(ViroUIDropdown, { shares: true, size: (p: { width?: number }) => [p.width ?? 0.5, BUTTON_H] });
