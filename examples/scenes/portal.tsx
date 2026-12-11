/**
 * Sample: a portal in AR. A door frame stands on the floor 2.5 m away and a sunlit meadow shows through
 * it (a ViroPortalScene holding a 360 sky and a few props). Walk through the door to step into that
 * world; the card above the door says whether the camera is Inside or Outside, from onPortalEnter and
 * onPortalExit.
 * Copy from list_assets: shrub, boulder, portal-window
 */
import React, { useState } from "react";
import {
  Viro3DObject,
  Viro360Image,
  ViroARScene,
  ViroBox,
  ViroMaterials,
  ViroPolygon,
  ViroPortal,
  ViroPortalScene,
  ViroQuad,
  ViroSynth,
  ViroUI,
  ViroUICard,
  ViroUIColumn,
  ViroUILightRig,
  ViroUIRow,
  ViroUISlot,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

ViroMaterials.createMaterials({
  portalDotOut: ViroUI.flat("#6B6F76"),
  portalDotIn: ViroUI.flat("#31A24C"),
  portalFrame: ViroUI.surface("oak"),
  portalGrass: ViroUI.surface("grass"),
});

// The floor is at y = -1 in AR. To stand it on a detected surface, place the door and its card on that surface.
const FLOOR_Y = -1;
const DOOR = { z: -2.5, w: 0.9, h: 1.8, post: 0.1, depth: 0.12 };
// The card is read from 2.8 m or more (the camera starts about 2.5 m from the door), so it is drawn at 1.25 times
// the house size: 48 x 0.1 x 1.25 stays at the 6 cm x-height the text needs at 2 x 2.82 m.
const CARD_SCALE = 1.25;
// Inside, the person stands about 1.6 m from the card, where a card of 1.1 m is wider than the view.
const INSIDE_CARD_SCALE = 0.85;
// Four numbers (u0, v0, u1, v1), which is what iOS, Android and the web read: 20 repeats on a 20 m quad
// is one tile a metre. viro 3.4.0's type asks for a list of them, which no platform reads, hence the cast.
const GRASS_UV = [0, 0, 20, 20] as any;

/** Shown above the door for the person outside, and in the meadow once they are in, since the outside card is not drawn from there. */
function StatusCard({ inside, position, scale = CARD_SCALE, anchor }: {
  inside: boolean; position: [number, number, number]; scale?: number; anchor?: "top";
}) {
  return (
    <ViroUICard position={position} scale={scale} anchor={anchor}>
      <ViroUIRow justify="start">
        <ViroUISlot width={0.07} height={0.07}>
          <ViroPolygon vertices={ViroUI.roundedRect(0.07, 0.07, 0.035)} holes={[]} position={[0, 0, 0.002]}
            materials={[inside ? "portalDotIn" : "portalDotOut"]} renderingOrder={ViroUI.ORDER.highlight} shadowCastingBitMask={0} />
        </ViroUISlot>
        <ViroUIColumn>
          <ViroUITitle text="Walk through the door" />
          <ViroUIText text={inside ? "Inside" : "Outside"} />
        </ViroUIColumn>
      </ViroUIRow>
    </ViroUICard>
  );
}

export default function PortalSample() {
  const [inside, setInside] = useState(false);
  const half = DOOR.w / 2 + DOOR.post / 2;
  return (
    <ViroARScene>
      <ViroUILightRig shadowsAt={[0, FLOOR_Y, DOOR.z]} />
      <ViroQuad rotation={[-90, 0, 0]} position={[0, FLOOR_Y + 0.001, DOOR.z]} width={6} height={6} arShadowReceiver shadowCastingBitMask={0} />

      {/* The frame is lit geometry beside the doorway: whatever a ViroPortal holds is the window itself. */}
      <ViroBox position={[-half, FLOOR_Y + DOOR.h / 2, DOOR.z]} width={DOOR.post} height={DOOR.h} length={DOOR.depth}
        materials={["portalFrame"]} />
      <ViroBox position={[half, FLOOR_Y + DOOR.h / 2, DOOR.z]} width={DOOR.post} height={DOOR.h} length={DOOR.depth}
        materials={["portalFrame"]} />
      <ViroBox position={[0, FLOOR_Y + DOOR.h + DOOR.post / 2, DOOR.z]} width={DOOR.w + 2 * DOOR.post} height={DOOR.post} length={DOOR.depth}
        materials={["portalFrame"]} />

      <ViroPortalScene passable onPortalEnter={() => { ViroSynth.play("whoosh"); setInside(true); }} onPortalExit={() => { ViroSynth.play("whoosh"); setInside(false); }}>
        <ViroPortal position={[0, FLOOR_Y + DOOR.h / 2, DOOR.z]}>
          {/* On device a ViroPortal takes only a Viro3DObject (Android crashes on any other child): the pack's
              portal-window, transparent by itself, scaled to the doorway. */}
          <Viro3DObject source={require("./assets/models/portal-window.glb")} type="GLB" scale={[DOOR.w, DOOR.h, 1]}
            shadowCastingBitMask={0} />
        </ViroPortal>
        <Viro360Image source={ViroUI.sky()} />
        <ViroQuad rotation={[-90, 0, 0]} position={[0, FLOOR_Y, DOOR.z - 4]} width={20} height={20} uvCoordinates={GRASS_UV}
          materials={["portalGrass"]} shadowCastingBitMask={0} />
        {/* The shrub is a low ground plant (6 cm tall), so it is scaled up a lot and turned to show its length. */}
        <Viro3DObject source={require("./assets/models/shrub.glb")} type="GLB" position={[-0.35, FLOOR_Y, DOOR.z - 2.2]} rotation={[0, 20, 0]}
          scale={[5, 5, 5]} />
        <Viro3DObject source={require("./assets/models/boulder.glb")} type="GLB" position={[0.3, FLOOR_Y, DOOR.z - 3]} scale={[3, 3, 3]} />
        {inside && <StatusCard inside position={[0, 0.2, DOOR.z - 2.0]} scale={INSIDE_CARD_SCALE} />}
      </ViroPortalScene>

      {/* Hung from the top of the frame, in front of it: above the door it would start past the top of a phone's view. */}
      <StatusCard inside={inside} position={[0, FLOOR_Y + DOOR.h + DOOR.post + 0.08, DOOR.z + DOOR.depth / 2 + 0.01]} anchor="top" />
    </ViroARScene>
  );
}
