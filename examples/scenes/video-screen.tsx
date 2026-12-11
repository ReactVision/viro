/**
 * Template: a video screen. A 16:9 ViroVideo sits in a dark wooden frame and starts paused. A card under it holds a
 * play/pause button, a mute button, the elapsed time and a progress bar that follows the video through onUpdateTime.
 * Copy from list_assets: gradient-loop
 */
import React, { useState } from "react";
import {
  ViroARScene,
  ViroBox,
  ViroMaterials,
  ViroPolygon,
  ViroQuad,
  ViroUI,
  ViroUICard,
  ViroUIColumn,
  ViroUIIconButton,
  ViroUILightRig,
  ViroUIProgressBar,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
  ViroVideo,
} from "@reactvision/react-viro";

ViroMaterials.createMaterials({
  vidFrame: ViroUI.surface("dark-wood"),
});

const Z = -2.2;
const SCREEN = { w: 0.96, h: 0.54, y: 0.3 };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}`;

export default function VideoScreenTemplate() {
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState({ now: 0, total: 8 });
  const fraction = Math.min(1, time.now / time.total);
  return (
    <ViroARScene>
      <ViroUILightRig wall shadowsAt={[0, SCREEN.y, Z]} />
      {/* An upright shadow receiver just behind the frame catches its shadow on the wall. */}
      <ViroQuad position={[0, SCREEN.y, Z - 0.05]} width={1.4} height={0.9} arShadowReceiver shadowCastingBitMask={0} />
      <ViroBox position={[0, SCREEN.y, Z]} width={1.02} height={0.6} length={0.04} materials={["vidFrame"]} />
      <ViroPolygon position={[0, SCREEN.y, Z + 0.021]} vertices={ViroUI.roundedRect(1.06, 0.64, 0.05)} holes={[]} materials={["vidFrame"]}
        shadowCastingBitMask={0} />
      {/* A ViroVideo is drawn unlit; it keeps its 16:9 shape because both width and height are set. */}
      <ViroVideo source={require("./assets/videos/gradient-loop.mp4")} position={[0, SCREEN.y, Z + 0.024]} width={SCREEN.w} height={SCREEN.h}
        paused={!playing} muted={muted} loop volume={1} shadowCastingBitMask={0}
        onUpdateTime={(now, total) => {
          if (total > 0) setTime((t) => (Math.abs(t.now - now) < 0.1 && t.total === total ? t : { now, total }));
        }} />
      {/* The controls sit under the picture, as a media player's do. */}
      <ViroUICard anchor="top" position={[0, -0.12, Z]}>
        <ViroUIRow>
          <ViroUIColumn>
            <ViroUITitle text={!started ? "Tap Play" : playing ? "Playing" : "Paused"} />
            <ViroUIText text={`${clock(time.now)} / ${clock(time.total)}`} />
          </ViroUIColumn>
          <ViroUIIconButton icon={playing ? "pause" : "play"} tone="primary" onPress={() => { setStarted(true); setPlaying((p) => !p); }} />
          <ViroUIIconButton icon={muted ? "mute" : "volume"} onPress={() => setMuted((m) => !m)} />
        </ViroUIRow>
        <ViroUIProgressBar progress={fraction} />
      </ViroUICard>
    </ViroARScene>
  );
}
