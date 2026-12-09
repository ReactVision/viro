/**
 * Template: content placed on a real surface. The person taps a highlighted plane, and the content
 * stands on it, with a pop, its lights and a shadow on the real floor. Until then a prompt says what to do.
 */
import React, { useRef, useState } from "react";
import {
  ViroARPlaneSelector,
  ViroARScene,
  ViroBox,
  ViroMaterials,
  ViroNode,
  ViroQuad,
  ViroSphere,
  ViroSynth,
  ViroUI,
  ViroUICard,
  ViroUILightRig,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

ViroMaterials.createMaterials({
  placedPlinth: ViroUI.surface("marble"),
  placedOrb: { lightingModel: "PBR", diffuseColor: "#FF7043", roughness: 0.25, metalness: 0.1 },
});

/** A prompt card: what to do, in bold, over why, in grey. */
function PromptCard({ title, detail }: { title: string; detail: string }) {
  return (
    <ViroUICard anchor="top" position={[0, 0.41, -2.2]}>
      <ViroUITitle text={title} />
      <ViroUIText text={detail} />
    </ViroUICard>
  );
}

export default function PlacedContentTemplate() {
  // Since ViroReact 2.53 the selector sees planes only through these three forwarded events.
  const selector = useRef<ViroARPlaneSelector>(null);
  const [placed, setPlaced] = useState(false);
  return (
    <ViroARScene
      anchorDetectionTypes={["PlanesHorizontal"]}
      onAnchorFound={(a) => selector.current?.handleAnchorFound(a)}
      onAnchorUpdated={(a) => selector.current?.handleAnchorUpdated(a)}
      onAnchorRemoved={(a) => a && selector.current?.handleAnchorRemoved(a)}
    >
      {!placed && <PromptCard title="Tap a highlighted surface" detail="Move slowly to find the floor." />}
      <ViroARPlaneSelector ref={selector} alignment="Horizontal" onPlaneSelected={() => { ViroSynth.play("pop"); setPlaced(true); }}>
        {/* Lights inside the selector, with the shadow box around the content, not the session origin. */}
        <ViroUILightRig shadowsAt={[0, 0, 0]} />
        {/* Catches the shadows on the real floor and draws nothing else. */}
        <ViroQuad rotation={[-90, 0, 0]} width={2} height={2} arShadowReceiver shadowCastingBitMask={0} />
        <ViroNode>
          <ViroBox position={[0, 0.1, 0]} width={0.3} height={0.2} length={0.3} materials={["placedPlinth"]} />
          <ViroSphere position={[0, 0.32, 0]} radius={0.12} materials={["placedOrb"]} />
        </ViroNode>
      </ViroARPlaneSelector>
    </ViroARScene>
  );
}
