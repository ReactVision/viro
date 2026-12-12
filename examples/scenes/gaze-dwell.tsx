/**
 * Sample: choose by looking. Three option tiles hang in front of the camera; keep the centre of the view on
 * one for 1.5 s and a bar under it fills, then the card above shows the choice. A tap selects at once.
 * The dwell is computed from the camera's forward ray, because onFuse on a phone only follows a finger.
 * A Reset pill clears it.
 */
import React, { useRef, useState } from "react";
import {
  type Viro3DPoint,
  ViroARScene,
  ViroBox,
  ViroGameLoop,
  ViroMaterials,
  ViroNode,
  ViroPolygon,
  ViroQuad,
  ViroSynth,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUIColumn,
  ViroUILightRig,
  ViroUIProgressBar,
  ViroUIRow,
  ViroUISlot,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

ViroMaterials.createMaterials({
  gazeOak: ViroUI.surface("oak"),
  gazeConcrete: ViroUI.surface("concrete"),
  gazeLeather: ViroUI.surface("leather"),
});

const DWELL = 1.5;
// The bar redraws only when it grows one step, not every frame.
const STEPS = 24;
const PICTURE_H = 0.36;
// A tile's card: a picture slot, the name and a bar (or an empty slot of the bar's height).
const tileCard = (name: string, picture: React.ReactNode, bar: React.ReactNode) => (
  <ViroUICard width={0.3} pad={0.02}>
    <ViroUISlot height={PICTURE_H}>{picture}</ViroUISlot>
    <ViroUIText text={name} color="#FFFFFF" bold align="center" />
    {bar}
  </ViroUICard>
);
// The tile's size as its card stacks it, which the ring and the gaze targets use.
const [TILE_W, TILE_H] = ViroUI.measure(tileCard("", null, <ViroUISlot height={ViroUI.BAR_H} />));
const TILE = { w: TILE_W, h: TILE_H, y: -0.45 };
const TILES = [
  { id: "oak", name: "Oak", material: "gazeOak", x: -0.35 },
  { id: "concrete", name: "Concrete", material: "gazeConcrete", x: 0 },
  { id: "leather", name: "Leather", material: "gazeLeather", x: 0.35 },
];
const CARD_Y = 0.25;
const RESET_X = 0.35;
const RESET_W = 0.26;
// What the gaze can land on: WORLD positions on the wall at z = Z. Keep the tiles and the card unparented at the
// scene root; under a moved parent node the camera ray must first be taken into that parent's frame.
const TARGETS = [
  ...TILES.map((t) => ({ id: t.id, x: t.x, y: TILE.y, hw: TILE.w / 2, hh: TILE.h / 2 })),
  // The button sits above the bar slot under it, so above the card's centre by half that slot and its gap.
  { id: "reset", x: RESET_X, y: CARD_Y + (ViroUI.BAR_H + ViroUI.GAP) / 2, hw: RESET_W / 2, hh: ViroUI.BUTTON_H / 2 },
];
const Z = -2.2;

export default function GazeDwellSample() {
  const { materials } = ViroUI.useTheme();
  const [chosen, setChosen] = useState<string | null>(null);
  const [gaze, setGaze] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const camera = useRef<{ at: Viro3DPoint; forward: Viro3DPoint } | null>(null);
  const dwell = useRef({ id: null as string | null, t: 0, fired: false, step: 0 });

  const choose = (id: string) => {
    ViroSynth.play(id === "reset" ? "tap" : "success");
    setChosen(id === "reset" ? null : id);
  };
  // A tap ends the running dwell, so the tile under the gaze counts again only after the gaze leaves and returns.
  const tap = (id: string) => {
    dwell.current = { ...dwell.current, fired: true };
    setStep(0);
    setGaze(null);
    choose(id);
  };

  // Runs every frame, on a phone and in a headset too: onCameraTransformUpdate gives the head or phone pose.
  const onUpdate = ({ dt }: { dt: number }) => {
    const cam = camera.current;
    const d = dwell.current;
    let id: string | null = null;
    if (cam && cam.forward[2] < -0.05) {
      // Where the view's centre line meets the wall the tiles hang on.
      const k = (Z - cam.at[2]) / cam.forward[2];
      const x = cam.at[0] + cam.forward[0] * k;
      const y = cam.at[1] + cam.forward[1] * k;
      const hit = TARGETS.find((t) => Math.abs(x - t.x) < t.hw + 0.02 && Math.abs(y - t.y) < t.hh + 0.02);
      // Nothing to do on the tile already chosen, or on Reset while nothing is.
      id = hit && hit.id !== chosen && (hit.id !== "reset" || chosen) ? hit.id : null;
    }
    if (id !== d.id) {
      dwell.current = { id, t: 0, fired: false, step: 0 };
      setGaze(id);
      setStep(0);
      return;
    }
    if (!id || d.fired) return;
    d.t += Math.min(dt, 0.1);
    if (d.t >= DWELL) {
      d.fired = true;
      setStep(0);
      choose(id);
      return;
    }
    const next = Math.floor((d.t / DWELL) * STEPS);
    if (next !== d.step) {
      d.step = next;
      setStep(next);
    }
  };

  const picked = TILES.find((t) => t.id === chosen);
  const progress = step / STEPS;
  const looking = TILES.find((t) => t.id === gaze);
  return (
    <ViroARScene
      onCameraTransformUpdate={({ position, forward }: { position: Viro3DPoint; forward: Viro3DPoint }) => {
        camera.current = { at: position, forward };
      }}
    >
      <ViroGameLoop onUpdate={onUpdate} />
      <ViroUILightRig wall shadowsAt={[0, TILE.y, Z]} />
      <ViroQuad position={[0, 0, Z - 0.1]} width={3} height={2} arShadowReceiver shadowCastingBitMask={0} />

      <ViroUICard position={[0, CARD_Y, Z]}>
        <ViroUIRow>
          <ViroUIColumn>
            <ViroUITitle text={picked ? `${picked.name} selected` : "Choose by looking"} />
            <ViroUIText text={looking ? `Hold: ${looking.name}` : picked ? "Look at another." : "Look at a tile."} />
          </ViroUIColumn>
          <ViroUIColumn width={RESET_W}>
            <ViroUIButton label="Reset" width={RESET_W} disabled={!chosen} onPress={() => tap("reset")} />
            {gaze === "reset" ? <ViroUIProgressBar progress={progress} /> : <ViroUISlot width={RESET_W} height={ViroUI.BAR_H} />}
          </ViroUIColumn>
        </ViroUIRow>
      </ViroUICard>

      {TILES.map((t) => {
        const on = gaze === t.id;
        return (
          <ViroNode key={t.id} position={[t.x, TILE.y, Z]} onClick={() => tap(t.id)}>
            {(on || chosen === t.id) && (
              <ViroPolygon vertices={ViroUI.roundedRect(TILE.w + 0.03, TILE.h + 0.03, 0.075)} holes={[ViroUI.roundedRect(TILE.w, TILE.h, 0.06)]}
                materials={[materials.button]} renderingOrder={ViroUI.ORDER.highlight} shadowCastingBitMask={0} />
            )}
            {tileCard(
              t.name,
              <ViroBox position={[0, 0, 0.04]} rotation={[-10, 25, 0]} width={0.2} height={0.2} length={0.05} materials={[t.material]} />,
              on ? <ViroUIProgressBar progress={progress} /> : <ViroUISlot height={ViroUI.BAR_H} />,
            )}
          </ViroNode>
        );
      })}
    </ViroARScene>
  );
}
