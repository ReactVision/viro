/**
 * Sample: measure a distance on the floor. Tap two points on the floor: a line joins them and a label
 * at its middle reads the length in centimetres. The card says what to tap next, then shows the length,
 * and a Clear pill starts over. Until a floor plane is found it asks to point at the floor.
 * The tap position is a world position, so markers and line go at the scene root.
 */
import React, { useRef, useState } from "react";
import {
  type Viro3DPoint,
  type ViroAnchor,
  ViroARPlane,
  ViroARScene,
  ViroMaterials,
  ViroNode,
  ViroPolygon,
  ViroPolyline,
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
  measureLine: ViroUI.lit("#3D8BFF"),
  measurePin: ViroUI.surface("gold"),
});

const PIN = 0.045;

// The floor is the lowest plane facing up. A bare ViroARPlane takes the first plane found, and on
// Meta Quest the room's planes arrive nearest first, so it took a desk and the taps landed on that.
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

export default function MeasureSample() {
  const { materials } = ViroUI.useTheme();
  const [points, setPoints] = useState<Viro3DPoint[]>([]);
  const { anchorId: floor, onAnchor, onAnchorRemoved } = useFloor();
  const done = points.length === 2;
  // Markers sit on the floor and the line runs through their centres.
  const [a, b] = points.map((p): Viro3DPoint => [p[0], p[1] + PIN, p[2]]);
  const cm = a && b ? Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 100) : 0;

  const tap = (position: Viro3DPoint) => {
    if (points.length >= 2) return;
    // A pop for the first point, a chime when the second one gives the length.
    ViroSynth.play(points.length === 1 ? "success" : "pop");
    setPoints((p) => (p.length < 2 ? [...p, position] : p));
  };

  const title = done ? `${cm} cm` : !floor ? "Point at the floor" : points.length ? "Tap point two" : "Tap point one";
  const detail = done ? "Clear to start over." : !floor ? "Move slowly to find it." : "Taps land on the floor.";

  return (
    <ViroARScene onAnchorFound={onAnchor} onAnchorUpdated={onAnchor} onAnchorRemoved={onAnchorRemoved}>
      <ViroUILightRig shadowsAt={[0, -1, -2.2]} />

      <ViroUICard anchor="top" position={[0, 0.41, -2.2]}>
        <ViroUIRow>
          <ViroUIColumn>
            <ViroUITitle text={title} />
            <ViroUIText text={detail} />
          </ViroUIColumn>
          <ViroUIButton label="Clear" width={0.26} disabled={points.length === 0} onPress={() => setPoints([])} />
        </ViroUIRow>
      </ViroUICard>

      {floor && (
        <ViroARPlane key={floor} anchorId={floor}>
          {/* Takes the floor taps (world positions) and shows the markers' shadows on the real floor. */}
          <ViroQuad rotation={[-90, 0, 0]} position={[0, 0.001, 0]} width={6} height={6} arShadowReceiver shadowCastingBitMask={0} onClick={tap} />
        </ViroARPlane>
      )}

      {a && <ViroSphere position={a} radius={PIN} materials={["measurePin"]} />}
      {b && <ViroSphere position={b} radius={PIN} materials={["measurePin"]} />}
      {a && b && (
        <>
          <ViroPolyline points={[a, b]} thickness={0.016} materials={["measureLine"]} />
          {/* Half a metre of text is read from about 2 m: billboardY keeps it facing the camera. */}
          <ViroNode position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.14, (a[2] + b[2]) / 2]} transformBehaviors={["billboardY"]}>
            <ViroPolygon vertices={ViroUI.roundedRect(0.4, 0.14, 0.06)} holes={[]} materials={[materials.card]} renderingOrder={ViroUI.ORDER.card} shadowCastingBitMask={0} />
            <ViroUIText text={`${cm} cm`} width={0.4} y={0} fontSize={60} color="#FFFFFF" bold align="center" />
          </ViroNode>
        </>
      )}
    </ViroARScene>
  );
}
