/**
 * Template: content anchored to a printed picture. A prompt asks for the print until the camera finds
 * it; then a blue frame outlines the print and a Quest-style card stands above it, with a pill that
 * shows more detail. Viro Live has no camera, so it stands a print of the target in front of the
 * viewer and finds it at once; on a phone, point the camera at the real print. Meta Quest has no image tracking,
 * so there the prompt stays up.
 * Copy from list_assets: great-wave
 */
import React, { useState } from "react";
import {
  ViroAnimations,
  ViroARImageMarker,
  ViroARScene,
  ViroARTrackingTargets,
  ViroMaterials,
  ViroNode,
  ViroPolygon,
  ViroSynth,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUILightRig,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

ViroMaterials.createMaterials({
  imgFrame: { lightingModel: "PBR", diffuseColor: "#3D8BFF", roughness: 0.4, metalness: 0.1, cullMode: "None" },
});

ViroAnimations.registerAnimations({
  imgCardIn: { properties: { opacity: 1 }, duration: 250, easing: "EaseOut" },
});

// physicalWidth is the print's real width in metres: tracking measures the world by it.
const PRINT_W = 0.4;
const PRINT_H = PRINT_W * (403 / 600);
ViroARTrackingTargets.createTargets({
  imgGreatWave: { source: require("./assets/images/great-wave.jpg"), orientation: "Up", physicalWidth: PRINT_W, type: "Image" },
});

// The card is drawn at the size the other templates and samples use from 2.2 m and scaled to half, since a
// print is looked at from about a metre.
const CARD_SCALE = 0.5;

function InfoCard() {
  const [more, setMore] = useState(false);
  // The third line makes the card taller; it grows upward, so its bottom edge stays above the print.
  return (
    <ViroNode opacity={0} animation={{ name: "imgCardIn", run: true, loop: false }}>
      <ViroUICard anchor="bottom">
        <ViroUITitle text="The Great Wave" />
        <ViroUIText text="Katsushika Hokusai, about 1831." />
        {more && <ViroUIText text="Woodblock print, 26 x 38 cm." />}
        <ViroUIRow justify="end">
          <ViroUIButton label={more ? "Less" : "Details"} width={ViroUI.BUTTON_W} onPress={() => setMore((m) => !m)} />
        </ViroUIRow>
      </ViroUICard>
    </ViroNode>
  );
}

export default function ImageMarkerTemplate() {
  const [found, setFound] = useState(false);
  return (
    <ViroARScene>
      <ViroUILightRig />

      {!found && (
        <ViroUICard position={[0, 0.25, -2.2]}>
          <ViroUITitle text="Point at the poster" />
          <ViroUIText text="Look at it from about a metre." />
        </ViroUICard>
      )}

      {/* Marker space: the print lies in the XZ plane, +Y comes out of its face and its top is toward
          -Z, so content turned -90 degrees about X faces whoever looks at the print. */}
      <ViroARImageMarker target="imgGreatWave" onAnchorFound={() => { ViroSynth.play("success"); setFound(true); }} onAnchorRemoved={() => setFound(false)}>
        <ViroNode rotation={[-90, 0, 0]}>
          <ViroPolygon position={[0, 0, 0.002]} vertices={ViroUI.roundedRect(PRINT_W + 0.024, PRINT_H + 0.024, 0.012)}
            holes={[ViroUI.roundedRect(PRINT_W + 0.004, PRINT_H + 0.004, 0.004)]} materials={["imgFrame"]} renderingOrder={ViroUI.ORDER.highlight} />
          <ViroNode position={[0, PRINT_H / 2 + 0.03, 0.01]} scale={[CARD_SCALE, CARD_SCALE, CARD_SCALE]}>
            <InfoCard />
          </ViroNode>
        </ViroNode>
      </ViroARImageMarker>
    </ViroARScene>
  );
}
