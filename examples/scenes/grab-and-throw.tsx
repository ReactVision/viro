/**
 * Sample: pick up blocks with a drag and put them down somewhere else. Each block is a Dynamic physics body
 * with onDrag: it is held while dragged and let go with the speed it had, so it lands, slides or tips over by
 * itself. A card counts the drops and a Reset pill, disabled until a block has moved, puts every block back.
 */
import React, { useRef, useState } from "react";
import {
  ViroARScene,
  ViroBox,
  ViroMaterials,
  ViroQuad,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUIColumn,
  ViroUILightRig,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

ViroMaterials.createMaterials({
  // Draws nothing but still stops what falls on it.
  grabFloor: { lightingModel: "Constant", diffuseColor: "#000000", colorWriteMask: ["None"], writesToDepthBuffer: false },
  grabTable: ViroUI.surface("oak"),
  grabBlock0: ViroUI.surface("cardboard"),
  grabBlock1: ViroUI.surface("dark-wood"),
  grabBlock2: ViroUI.surface("wood-floor"),
});
const SIZE = 0.14;
const FLOOR_Y = -1;
const TABLE = { x: 0, z: -2.3, w: 0.7, h: 0.3, d: 0.5 };
const TABLE_TOP = FLOOR_Y + TABLE.h;
const rest = (x: number, y: number, z: number): [number, number, number] => [x, y + SIZE / 2 + 0.002, z];
// Two blocks on the table, one on the floor beside it.
const START: [number, number, number][] = [
  rest(-0.15, TABLE_TOP, TABLE.z),
  rest(0.15, TABLE_TOP, TABLE.z),
  rest(0.5, FLOOR_Y, TABLE.z + 0.15),
];

export default function GrabAndThrowSample() {
  const [moved, setMoved] = useState(0);
  // Remounting the blocks with a new key puts each body back at its start position, speed zero.
  const [round, setRound] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // onDrag has no end event: a drop is the moment the stream of drag updates stops.
  const dragging = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMoved((m) => m + 1), 700);
  };
  const reset = () => {
    if (timer.current) clearTimeout(timer.current);
    setMoved(0);
    setRound((r) => r + 1);
  };
  return (
    <ViroARScene physicsWorld={{ gravity: [0, -9.81, 0] }}>
      <ViroUILightRig shadowsAt={[TABLE.x, FLOOR_Y, TABLE.z]} />
      <ViroUICard anchor="top" position={[0, 0.41, -2.2]}>
        <ViroUIRow>
          <ViroUIColumn>
            <ViroUITitle text={moved ? `Moved ${moved}` : "Drag a block"} />
            <ViroUIText text="Let go to drop it." />
          </ViroUIColumn>
          <ViroUIButton label="Reset" width={0.26} disabled={moved === 0} onPress={reset} />
        </ViroUIRow>
      </ViroUICard>
      {/* The floor is at y = -1 in AR. To stand it on a detected surface, place this node the way placed-content does. */}
      {/* Static bodies get real thickness, set by width, height and length, never by scale. */}
      <ViroBox position={[0, FLOOR_Y - 0.025, TABLE.z]} width={6} height={0.05} length={6} materials={["grabFloor"]}
        physicsBody={{ type: "Static", restitution: 0.3, friction: 0.8 }} shadowCastingBitMask={0} />
      <ViroQuad rotation={[-90, 0, 0]} position={[0, FLOOR_Y + 0.001, TABLE.z]} width={6} height={6} arShadowReceiver shadowCastingBitMask={0} />
      <ViroBox position={[TABLE.x, FLOOR_Y + TABLE.h / 2, TABLE.z]} width={TABLE.w} height={TABLE.h} length={TABLE.d} materials={["grabTable"]}
        physicsBody={{ type: "Static", restitution: 0.2, friction: 0.8 }} />
      {START.map((at, i) => (
        <ViroBox key={`${round}-${i}`} position={at} width={SIZE} height={SIZE} length={SIZE} materials={[`grabBlock${i}`]}
          dragType="FixedToWorld" onDrag={dragging}
          physicsBody={{ type: "Dynamic", mass: 0.5, restitution: 0.2, friction: 0.8, shape: { type: "Box", params: [SIZE, SIZE, SIZE] } }} />
      ))}
    </ViroARScene>
  );
}
