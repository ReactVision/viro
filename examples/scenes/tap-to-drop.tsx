/**
 * Template: tap the floor to drop a ball there, which falls, bounces and comes to rest with physics.
 * The tap position is a world position, so the balls go at the scene root, not inside the plane.
 */
import React, { useRef, useState } from "react";
import {
  type Viro3DPoint,
  type ViroAnchor,
  ViroARPlane,
  ViroARScene,
  ViroBox,
  ViroMaterials,
  ViroNode,
  ViroQuad,
  ViroSphere,
  ViroSynth,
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
  dropBallA: ViroUI.lit("#E53935", 0.3),
  dropBallB: ViroUI.lit("#FDD835", 0.3),
  dropBallC: ViroUI.lit("#1E88E5", 0.3),
});

const BALLS = ["dropBallA", "dropBallB", "dropBallC"];
const MAX_BALLS = 12;
type Ball = { id: number; at: Viro3DPoint };

// The floor is the lowest plane facing up, picked as in the measure sample.
function useFloor() {
  const [anchorId, setAnchorId] = useState<string>();
  const lowest = useRef<{ id: string; y: number } | null>(null);
  const onAnchor = (a: ViroAnchor) => {
    if (a.type !== "plane" || (a.alignment !== "Horizontal" && a.alignment !== "HorizontalUpward")) return;
    if ((a.width ?? 0) < 0.5 || (a.height ?? 0) < 0.5) return;
    if (lowest.current && lowest.current.id !== a.anchorId && a.position[1] >= lowest.current.y) return;
    lowest.current = { id: a.anchorId, y: a.position[1] };
    setAnchorId(a.anchorId);
  };
  // Planes merge as tracking improves; when the picked one goes, the next plane found or updated is taken.
  const onAnchorRemoved = (a?: ViroAnchor) => {
    if (a?.anchorId !== lowest.current?.id) return;
    lowest.current = null;
    setAnchorId(undefined);
  };
  return { anchorId, onAnchor, onAnchorRemoved };
}

export default function TapToDropTemplate() {
  const [balls, setBalls] = useState<Ball[]>([]);
  const next = useRef(0);
  const { anchorId: floor, onAnchor, onAnchorRemoved } = useFloor();
  const drop = (position: Viro3DPoint) => {
    // 0.5 m above where the floor was tapped; the oldest ball goes once there are MAX_BALLS.
    setBalls((b) => [...b.slice(-(MAX_BALLS - 1)), { id: next.current++, at: [position[0], position[1] + 0.5, position[2]] }]);
    ViroSynth.play("pop");
  };
  return (
    <ViroARScene physicsWorld={{ gravity: [0, -9.81, 0] }} onAnchorFound={onAnchor} onAnchorUpdated={onAnchor} onAnchorRemoved={onAnchorRemoved}>
      <ViroUILightRig shadowsAt={[-0.04, -0.93, -2.43]} />
      {/* Status card: what to do, how many are down, and a Clear pill that is disabled until there is something to clear. */}
      <ViroUICard anchor="top" position={[0, 0.41, -2.2]}>
        <ViroUIRow>
          <ViroUIColumn>
            <ViroUITitle text={balls.length ? `${balls.length} dropped` : "Tap the floor"} />
            <ViroUIText text={`Up to ${MAX_BALLS} at a time.`} />
          </ViroUIColumn>
          <ViroUIButton label="Clear" width={0.26} disabled={balls.length === 0} onPress={() => setBalls([])} />
        </ViroUIRow>
      </ViroUICard>
      {floor && (
        <ViroARPlane key={floor} anchorId={floor}>
          {/* A Static floor 5 cm thick with its top at the plane, sized by width, height and length, not scale. */}
          {/* Draws nothing but still stops what falls on it. */}
          <ViroBox position={[0, -0.025, 0]} width={6} height={0.05} length={6} materials={["viroUIHit"]}
            physicsBody={{ type: "Static", restitution: 0.5 }} shadowCastingBitMask={0} />
          {/* Takes the taps and shows the balls' shadows on the real floor. */}
          <ViroQuad rotation={[-90, 0, 0]} position={[0, 0.001, 0]} width={6} height={6} arShadowReceiver shadowCastingBitMask={0} onClick={drop} />
        </ViroARPlane>
      )}
      <ViroNode>
        {balls.map((b) => (
          <ViroSphere key={b.id} position={b.at} radius={0.06} materials={[BALLS[b.id % BALLS.length]!]}
            physicsBody={{ type: "Dynamic", mass: 0.3, restitution: 0.5, shape: { type: "Sphere", params: [0.06] } }} />
        ))}
      </ViroNode>
    </ViroARScene>
  );
}
