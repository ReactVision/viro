/**
 * Template: a VR starter room (ViroScene, not AR): a lit and shadowed room with furniture around the
 * viewer and a Quest-style welcome card that steps through tips, then hides behind a "Show tips" pill.
 * The camera is the viewer's eyes at the origin, so the floor is 1.6 m below it.
 * Copy from list_assets: sofa, wooden-table, potted-plant
 */
import React, { useState } from "react";
import {
  Viro3DObject,
  ViroMaterials,
  ViroNode,
  ViroQuad,
  ViroScene,
  ViroSkyBox,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUILightRig,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

ViroMaterials.createMaterials({
  vroomFloor: ViroUI.surface("wood-floor"),
});

// Four numbers (u0, v0, u1, v1), which is what iOS, Android and the web read: 30 repeats on a 30 m quad
// is one tile a metre. viro 3.4.0's type asks for a list of them, which no platform reads, hence the cast.
const FLOOR_UV = [0, 0, 30, 30] as any;

const TIPS = [
  "Look around to explore the room.",
  "Point at a button, then tap it.",
  "Reopen these tips from Show tips.",
];

export default function VrRoomTemplate() {
  // 0 is the welcome step, 1 to TIPS.length the tips, and null the hidden card.
  const [step, setStep] = useState<number | null>(0);
  const last = step === TIPS.length;
  const title = step === 0 ? "Welcome" : `Tip ${step} of ${TIPS.length}`;
  const detail = step === 0 ? "A quick tour of this room." : TIPS[(step ?? 1) - 1];
  return (
    <ViroScene>
      <ViroSkyBox color="#B9C6D6" />
      <ViroUILightRig shadowsAt={[-0.04, -1.63, -2.83]} />

      {/* Camera at the origin is eye height, so the floor is 1.6 m down. */}
      <ViroQuad position={[0, -1.6, -2]} rotation={[-90, 0, 0]} width={30} height={30} uvCoordinates={FLOOR_UV}
        materials={["vroomFloor"]} shadowCastingBitMask={0} />

      <Viro3DObject source={require("./assets/models/sofa.glb")} type="GLB" position={[-0.25, -1.6, -3.2]} />
      <Viro3DObject source={require("./assets/models/wooden-table.glb")} type="GLB" position={[0.4, -1.6, -2.5]} scale={[0.7, 0.7, 0.7]}
        rotation={[0, 20, 0]} />
      <Viro3DObject source={require("./assets/models/potted-plant.glb")} type="GLB" position={[0.4, -1.6 + 0.549 * 0.7, -2.5]}
        scale={[1.5, 1.5, 1.5]} />

      {/* A VR card sits nearer than an AR one (1.55 m, not 2.2 m), so it still fills the wider headset view. */}
      {step === null ? (
        <ViroNode position={[0, 0.05, -1.55]}>
          <ViroUIButton label="Show tips" width={0.42} x={0} y={0} onPress={() => setStep(0)} />
        </ViroNode>
      ) : (
        <ViroUICard position={[0, 0.05, -1.55]}>
          <ViroUITitle text={title} />
          <ViroUIText text={detail} fontSize={48} />
          <ViroUIRow justify="end">
            <ViroUIButton label={last ? "Done" : "Next"} width={ViroUI.BUTTON_W} onPress={() => setStep(last ? null : (step as number) + 1)} />
          </ViroUIRow>
        </ViroUICard>
      )}
    </ViroScene>
  );
}
