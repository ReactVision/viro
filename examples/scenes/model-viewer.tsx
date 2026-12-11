/**
 * Sample: a product viewer in AR. A model stands on a plinth with studio lighting and a soft shadow
 * on the floor. A Horizon-style card gives its name, material and real size; "Turn" spins the model
 * a quarter turn, "Size" shows or hides a dimension line beside it. Pinch anywhere to scale it on a phone.
 * Copy from list_assets: wooden-chair
 */
import React, { useState } from "react";
import {
  Viro3DObject,
  ViroAnimations,
  ViroARScene,
  ViroBox,
  ViroMaterials,
  ViroNode,
  ViroPinchStateTypes,
  ViroPolygon,
  ViroQuad,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUILightRig,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

ViroMaterials.createMaterials({
  mvDimension: ViroUI.lit("#3D8BFF"),
  mvPlinth: ViroUI.surface("marble"),
});

// "+=90" turns from wherever the node is, so the node's own rotation prop is never set.
ViroAnimations.registerAnimations({
  mvTurn: { properties: { rotateY: "+=90" }, duration: 500, easing: "EaseInEaseOut" },
});

const MODEL = { name: "Painted wooden chair", material: "Painted wood", size: [0.432, 0.956, 0.54] as const };
const PLINTH_H = 0.1;

export default function ModelViewerSample() {
  const [turns, setTurns] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [showSize, setShowSize] = useState(false);
  const [baseScale, setBaseScale] = useState(1);
  // The pinch's factor while the fingers move, so the chair follows them; committed when they lift.
  const [pinch, setPinch] = useState(1);
  const clamp = (s: number) => Math.min(2, Math.max(0.5, s));
  const scale = clamp(baseScale * pinch);
  const height = MODEL.size[1] * scale;
  const dims = `${(MODEL.size[0] * scale).toFixed(2)} x ${height.toFixed(2)} x ${(MODEL.size[2] * scale).toFixed(2)} m`;
  return (
    <ViroARScene
      onPinch={(state, factor) => {
        if (state === ViroPinchStateTypes.PINCH_END) {
          setBaseScale((s) => clamp(s * factor));
          setPinch(1);
        } else setPinch(factor);
      }}>
      <ViroUILightRig shadowsAt={[0, -1, -2.2]} />

      {/* The floor is at y = -1 in AR. To stand it on a detected surface, place this node the way placed-content does. */}
      <ViroNode position={[0, -1, -2.2]}>
        <ViroQuad rotation={[-90, 0, 0]} width={3} height={3} arShadowReceiver shadowCastingBitMask={0} />
        <ViroBox position={[0, PLINTH_H / 2, 0]} width={0.7} height={PLINTH_H} length={0.7} materials={["mvPlinth"]} />
        <ViroNode position={[0, PLINTH_H, 0]} scale={[scale, scale, scale]}>
          {/* The spin runs on its own node: pinch scales the parent, the animation never sets scale. */}
          <ViroNode animation={{ name: "mvTurn", run: spinning, loop: false, onFinish: () => setSpinning(false) }}>
            {/* Taps go by bounding box, and past about 1.25x the chair's box is in front of the card's buttons, so the
                chair takes no events and the scene takes the pinch. */}
            <Viro3DObject source={require("./assets/models/wooden-chair.glb")} type="GLB" ignoreEventHandling />
          </ViroNode>
        </ViroNode>
        {showSize && (
          <ViroNode position={[0.42, PLINTH_H, 0]}>
            <ViroPolygon position={[0, height / 2, 0]} vertices={ViroUI.roundedRect(0.012, height, 0.006)} holes={[]} materials={["mvDimension"]}
              renderingOrder={ViroUI.ORDER.highlight} shadowCastingBitMask={0} />
            {[0, height].map((y) => (
              <ViroPolygon key={y} position={[0, y, 0]} vertices={ViroUI.roundedRect(0.07, 0.012, 0.006)} holes={[]} materials={["mvDimension"]}
                renderingOrder={ViroUI.ORDER.highlight} shadowCastingBitMask={0} />
            ))}
          </ViroNode>
        )}
      </ViroNode>

      {/* anchor="bottom": the node is the card's lower edge, so the buttons stay put when the size line appears. */}
      <ViroUICard position={[0, 0.3, -2.2]} anchor="bottom">
        <ViroUITitle text={MODEL.name} />
        <ViroUIText text={`${MODEL.material}, ${dims}`} />
        <ViroUIText text={`Facing ${(turns * 90) % 360} deg`} />
        {showSize && <ViroUIText text={`${height.toFixed(2)} m tall`} color="#3D8BFF" bold />}
        <ViroUIRow>
          <ViroUIButton label="Turn" width={ViroUI.BUTTON_W} disabled={spinning} onPress={() => { setTurns((t) => t + 1); setSpinning(true); }} />
          <ViroUIButton label="Size" width={ViroUI.BUTTON_W} onPress={() => setShowSize((s) => !s)} />
        </ViroUIRow>
      </ViroUICard>
    </ViroARScene>
  );
}
