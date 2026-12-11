/**
 * Template: place content with a reticle. A flat ring follows the surface under the screen centre and
 * hides while nothing is hit; a tap puts a model there, facing the camera, with a shadow on the floor.
 * An Undo pill removes the last one, and is disabled until one is placed. The card says what to do,
 * then how many are placed. Meta Quest has no AR hit test, so there the reticle never shows and a tap places nothing.
 * Copy from list_assets: potted-plant
 */
import React, { useRef, useState } from "react";
import {
  Viro3DObject,
  type Viro3DPoint,
  ViroARScene,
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
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

ViroMaterials.createMaterials({
  reticleRing: { ...ViroUI.lit("#3D8BFF"), cullMode: "None" as const },
});

const circle = (radius: number): [number, number][] =>
  Array.from({ length: 40 }, (_, i) => [radius * Math.cos((i / 40) * 2 * Math.PI), radius * Math.sin((i / 40) * 2 * Math.PI)]);

const MAX_PLACED = 5;
// The centre hit test also returns feature points, on walls and furniture; only these are a surface to stand on.
const SURFACES = ["ExistingPlaneUsingExtent", "ExistingPlane", "EstimatedHorizontalPlane"];

type Placed = { id: number; at: Viro3DPoint; turn: number };

export default function ReticlePlaceTemplate() {
  const [hit, setHit] = useState<Viro3DPoint | null>(null);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const last = useRef<{ at: Viro3DPoint; camera: Viro3DPoint } | null>(null);
  const lastUpdate = useRef(0);
  const next = useRef(0);
  const full = placed.length >= MAX_PLACED;

  // Runs every frame: keep the latest hit in a ref and only re-render about ten times a second.
  const onHitTest = (e: { hitTestResults?: { type: string; transform: { position: Viro3DPoint } }[]; cameraOrientation?: { position: Viro3DPoint } }) => {
    const first = e?.hitTestResults?.find((r) => SURFACES.includes(r.type));
    last.current = first ? { at: first.transform.position, camera: e.cameraOrientation?.position ?? [0, 0, 0] } : null;
    const now = Date.now();
    if (now - lastUpdate.current < 100 && !!first === !!hit) return;
    lastUpdate.current = now;
    setHit(first ? first.transform.position : null);
  };

  const place = () => {
    const h = last.current;
    if (!h || full) return;
    const turn = (Math.atan2(h.camera[0] - h.at[0], h.camera[2] - h.at[2]) * 180) / Math.PI;
    setPlaced((p) => [...p, { id: next.current++, at: h.at, turn }]);
    ViroSynth.play("pop");
  };

  const title = placed.length ? `${placed.length} placed` : hit ? "Tap to place" : "Point at the floor";
  const detail = full ? "Limit reached, undo one" : hit ? "Tap anywhere to place." : "Aim at the ground.";

  return (
    <ViroARScene onCameraARHitTest={onHitTest} onClick={place} anchorDetectionTypes={["PlanesHorizontal"]}>
      <ViroUILightRig shadowsAt={[0, -1, -2.2]} />

      <ViroUICard anchor="top" position={[0, 0.41, -2.2]}>
        <ViroUIRow>
          <ViroUIColumn>
            <ViroUITitle text={title} />
            <ViroUIText text={detail} />
          </ViroUIColumn>
          <ViroUIButton label="Undo" width={0.26} disabled={placed.length === 0} onPress={() => setPlaced((p) => p.slice(0, -1))} />
        </ViroUIRow>
      </ViroUICard>

      {/* A thin ring lying flat on the hit, lifted 3 mm so it does not z-fight with the floor. */}
      {hit && !full && (
        <ViroPolygon position={[hit[0], hit[1] + 0.003, hit[2]]} rotation={[-90, 0, 0]} vertices={circle(0.12)} holes={[circle(0.1)]}
          materials={["reticleRing"]} shadowCastingBitMask={0} />
      )}

      {placed.map((p) => (
        <ViroNode key={p.id} position={p.at} rotation={[0, p.turn, 0]}>
          <ViroQuad rotation={[-90, 0, 0]} position={[0, 0.001, 0]} width={0.8} height={0.8} arShadowReceiver shadowCastingBitMask={0} />
          <Viro3DObject source={require("./assets/models/potted-plant.glb")} type="GLB" scale={[1.6, 1.6, 1.6]} />
        </ViroNode>
      ))}
    </ViroARScene>
  );
}
