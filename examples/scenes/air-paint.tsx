/**
 * Sample: paint in the air. Dragging anywhere on an invisible drawing surface 1.7 m away draws a stroke
 * with ViroPolyline, one point per move. Three swatch pills pick the colour, Undo removes the last stroke
 * and Clear removes all of them (both are disabled until there is a stroke); a card counts the strokes.
 * Strokes are lit PBR, so they take the key light and cast a shadow.
 */
import React, { useRef, useState } from "react";
import {
  type Viro3DPoint,
  ViroARScene,
  ViroBox,
  ViroClickStateTypes,
  ViroMaterials,
  ViroNode,
  ViroPolygon,
  ViroPolyline,
  ViroQuad,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUIColumn,
  ViroUILightRig,
  ViroUIPressable,
  ViroUIRow,
  ViroUISlot,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

const ink = (diffuseColor: string) => ({ lightingModel: "PBR" as const, diffuseColor, roughness: 0.35, metalness: 0.1 });
const COLOURS = [
  { name: "Red", hex: "#E5484D", lit: "#F27A7E" },
  { name: "Green", hex: "#1F9D55", lit: "#3DBE78" },
  { name: "Violet", hex: "#8E4EC6", lit: "#AB7AD8" },
];

ViroMaterials.createMaterials({
  paintRing: ViroUI.flat("#FFFFFF"),
  // Draws nothing, but a drag that starts on it is still reported.
  paintPad: { lightingModel: "Constant", diffuseColor: "#000000", colorWriteMask: ["None"], writesToDepthBuffer: false },
  paintShelf: ViroUI.surface("oak"),
  ...Object.fromEntries(COLOURS.map((c, i) => [`paintSwatch${i}`, ViroUI.flat(c.hex)])),
  ...Object.fromEntries(COLOURS.map((c, i) => [`paintSwatchLit${i}`, ViroUI.flat(c.lit)])),
  ...Object.fromEntries(COLOURS.map((c, i) => [`paintInk${i}`, ink(c.hex)])),
});

const PAD_Z = -1.7;
// The card is nearer than the pad, so the pad ends at the card's top edge as seen from the camera (-0.25 * 1.7 / 1.5)
// and strokes never run behind the card.
const PAD_BOTTOM = -0.27;
const PAD_HEIGHT = 3;
const PAD_AT = [0, PAD_BOTTOM + PAD_HEIGHT / 2];
const CARD_SCALE = 0.68;
const SWATCH_W = 0.28;

type Stroke = { id: number; colour: number; points: Viro3DPoint[] };

function Swatch({ index, selected, onPress }: { index: number; selected: boolean; onPress: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <ViroUIPressable onPress={onPress} onHover={setHover}>
      {selected && (
        <ViroPolygon vertices={ViroUI.roundedRect(SWATCH_W + 0.03, ViroUI.BUTTON_H + 0.03, ViroUI.BUTTON_H / 2 + 0.015)} holes={[ViroUI.roundedRect(SWATCH_W, ViroUI.BUTTON_H, ViroUI.BUTTON_H / 2)]}
          materials={["paintRing"]} renderingOrder={ViroUI.ORDER.highlight} shadowCastingBitMask={0} />
      )}
      <ViroPolygon vertices={ViroUI.roundedRect(SWATCH_W, ViroUI.BUTTON_H, ViroUI.BUTTON_H / 2)} holes={[]}
        materials={[hover ? `paintSwatchLit${index}` : `paintSwatch${index}`]} renderingOrder={ViroUI.ORDER.highlight} shadowCastingBitMask={0} />
      <ViroUIText text={COLOURS[index].name} width={SWATCH_W} y={0} color="#FFFFFF" bold align="center" />
    </ViroUIPressable>
  );
}

export default function AirPaintSample() {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [colour, setColour] = useState(0);
  // The pad follows the finger while it is dragged; a new key puts it back when the finger lifts.
  const [pad, setPad] = useState(0);
  const fresh = useRef(false);
  // The pad is dragged, and onDrag reports where the pad goes, so the finger is that plus where the pad was grabbed.
  const grab = useRef<number[]>([0, 0]);
  const next = useRef(0);
  const count = strokes.filter((s) => s.points.length > 1).length;

  const draw = (world: number[]) => {
    const p: Viro3DPoint = [world[0] - PAD_AT[0] + grab.current[0], Math.max(PAD_BOTTOM, world[1] - PAD_AT[1] + grab.current[1]), PAD_Z];
    if (fresh.current) {
      fresh.current = false;
      const id = next.current++;
      setStrokes((s) => [...s, { id, colour, points: [p] }]);
      return;
    }
    setStrokes((s) => {
      const last = s[s.length - 1];
      const q = last?.points[last.points.length - 1];
      if (!last || !q || Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.008) return s;
      return [...s.slice(0, -1), { ...last, points: [...last.points, p] }];
    });
  };
  const padState = (state: number, at: number[]) => {
    if (state === ViroClickStateTypes.CLICK_DOWN) {
      fresh.current = true;
      grab.current = at;
    }
    if (state === ViroClickStateTypes.CLICK_UP) {
      fresh.current = false;
      setStrokes((s) => s.filter((x) => x.points.length > 1));
      setPad((k) => k + 1);
    }
  };

  return (
    <ViroARScene>
      <ViroUILightRig shadowsAt={[-0.04, -0.13, -1.63]} />

      {/* Its bottom edge sits on the stand, whatever height the stack comes to. */}
      <ViroUICard anchor="bottom" position={[0, -0.59, -1.5]} scale={CARD_SCALE}>
        <ViroUIRow>
          <ViroUIColumn>
            <ViroUITitle text={count ? `${count} ${count === 1 ? "stroke" : "strokes"}` : "Air paint"} />
            <ViroUIText text="Drag to draw" />
          </ViroUIColumn>
          <ViroUIButton label="Undo" width={0.26} disabled={!strokes.length} onPress={() => setStrokes((s) => s.slice(0, -1))} />
          <ViroUIButton label="Clear" width={0.26} disabled={!strokes.length} onPress={() => setStrokes([])} />
        </ViroUIRow>
        <ViroUIRow justify="center">
          {COLOURS.map((c, i) => (
            <ViroUISlot key={c.name} width={SWATCH_W} height={ViroUI.BUTTON_H}>
              <Swatch index={i} selected={colour === i} onPress={() => setColour(i)} />
            </ViroUISlot>
          ))}
        </ViroUIRow>
      </ViroUICard>

      {/* An oak stand from the floor up to the card. */}
      <ViroBox position={[0, -0.795, -1.5]} width={ViroUI.CARD_W * CARD_SCALE} height={0.41} length={0.2} materials={["paintShelf"]} />
      <ViroQuad rotation={[-90, 0, 0]} position={[0, -1, -1.8]} width={3} height={3} arShadowReceiver shadowCastingBitMask={0} />

      <ViroQuad key={pad} position={[PAD_AT[0], PAD_AT[1], PAD_Z]} width={5} height={PAD_HEIGHT} materials={["paintPad"]} shadowCastingBitMask={0}
        dragType="FixedToPlane" dragPlane={{ planePoint: [0, 0, PAD_Z], planeNormal: [0, 0, 1], maxDistance: 5 }}
        onDrag={draw} onClickState={padState} />
      {strokes.map((s) => (
        <ViroPolyline key={s.id} points={s.points} thickness={0.03} materials={[`paintInk${s.colour}`]} />
      ))}
    </ViroARScene>
  );
}
