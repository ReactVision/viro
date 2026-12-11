/**
 * Template: a Quest-style list panel in the world: a rounded card with a title, a grey subtitle and rows
 * to choose from. A row lights up under the pointer, a tap selects it (blue, bold label) and a pill
 * button confirms the choice in the footer. Sized to be read from about 2.2 m.
 */
import React, { useState } from "react";
import {
  ViroARScene,
  ViroNode,
  ViroPolygon,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUILightRig,
  ViroUIPanel,
  ViroUIPressable,
  ViroUIRow,
  ViroUISlot,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

const ROW_H = 0.13;
const ROW_GAP = 0.015;
const ROW_W = ViroUI.TEXT_W - 2 * ViroUI.PANEL_PAD;

function ListRow({ label, detail, selected, onSelect }: {
  label: string; detail: string; selected: boolean; onSelect: () => void;
}) {
  const [hover, setHover] = useState(false);
  const { colors, materials } = ViroUI.useTheme();
  const material = selected ? (hover ? materials.buttonLit : materials.button) : hover ? materials.controlLit : materials.control;
  const labelW = 0.52;
  const detailW = 0.28;
  const inset = 0.04;
  return (
    <ViroUIPressable onPress={onSelect} onHover={setHover}>
      <ViroPolygon highAccuracyEvents vertices={ViroUI.roundedRect(ROW_W, ROW_H, 0.03)} holes={[]} materials={[material]} renderingOrder={ViroUI.ORDER.highlight}
        shadowCastingBitMask={0} />
      <ViroUIText text={label} x={-ROW_W / 2 + inset + labelW / 2} y={0} width={labelW} color={colors.text} bold={selected} />
      <ViroUIText text={detail} x={ROW_W / 2 - inset - detailW / 2} y={0} width={detailW} color={selected ? colors.text : colors.secondaryText} />
    </ViroUIPressable>
  );
}

export type MenuItem = { label: string; detail: string };

export function ListMenu({ title, subtitle, items, selected, status, button, onSelect, onConfirm }: {
  title: string;
  subtitle: string;
  items: MenuItem[];
  selected: number;
  status: string;
  button: string;
  onSelect: (index: number) => void;
  onConfirm: () => void;
}) {
  return (
    <ViroUICard>
      <ViroUITitle text={title} />
      <ViroUIText text={subtitle} />
      <ViroUIPanel gap={ROW_GAP}>
        {items.map((item, i) => (
          <ViroUISlot key={item.label} width={ROW_W} height={ROW_H}>
            <ListRow label={item.label} detail={item.detail} selected={i === selected} onSelect={() => onSelect(i)} />
          </ViroUISlot>
        ))}
      </ViroUIPanel>
      <ViroUIRow>
        <ViroUIText text={status} />
        <ViroUIButton label={button} width={ViroUI.BUTTON_W} onPress={onConfirm} />
      </ViroUIRow>
    </ViroUICard>
  );
}

const ROOMS: MenuItem[] = [
  { label: "Living room", detail: "4 items" },
  { label: "Bedroom", detail: "3 items" },
  { label: "Kitchen", detail: "6 items" },
  { label: "Office", detail: "2 items" },
];

export default function ListMenuTemplate() {
  const [selected, setSelected] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const name = ROOMS[selected].label;
  return (
    <ViroARScene>
      <ViroUILightRig />
      {/* At eye height, turned toward the camera. */}
      <ViroNode position={[0, -0.05, -2.2]}>
        <ListMenu
          title="Choose a room"
          subtitle="Pick one, then confirm."
          items={ROOMS}
          selected={selected}
          status={confirmed ? `Confirmed: ${name}` : `Selected: ${name}`}
          button="Confirm"
          onSelect={(i) => {
            setSelected(i);
            setConfirmed(false);
          }}
          onConfirm={() => setConfirmed(true)}
        />
      </ViroNode>
    </ViroARScene>
  );
}
