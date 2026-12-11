/**
 * Sample: a timed game round on ViroGameLoop. A Start card, then 15 seconds of orbs that appear one at
 * a time at spots from a fixed list; each tap scores, pops with a particle burst and a sound made in code
 * (ViroSynth, no audio file), and the next orb appears. A HUD shows the score and the time left, and an
 * end card, with a short fanfare, offers another round.
 */
import React, { useRef, useState } from "react";
import {
  ViroAnimations,
  ViroARScene,
  ViroGameLoop,
  ViroMaterials,
  ViroNode,
  ViroParticleEmitter,
  ViroQuad,
  ViroSphere,
  ViroSynth,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUILightRig,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from "@reactvision/react-viro";

const orb = (diffuseColor: string) => ViroUI.lit(diffuseColor, 0.25);
ViroMaterials.createMaterials({
  roundOrbA: orb("#2DD4FF"),
  roundOrbB: orb("#FF5CA8"),
  roundOrbC: orb("#FFD23F"),
});
const ORBS = ["roundOrbA", "roundOrbB", "roundOrbC"];

// Each orb scales up from a dot; the animation runs on a node at scale 1 after mount.
ViroAnimations.registerAnimations({
  roundAppear: { properties: { scaleX: 1, scaleY: 1, scaleZ: 1 }, duration: 160, easing: "Bounce" },
});

const ROUND_SECONDS = 15;
// Fixed spots in order, so a round always starts the same way. Metres from where the session began.
const SPOTS: [number, number, number][] = [
  [0, -0.15, -1.8], [-0.4, 0.05, -2.1], [0.4, -0.3, -2.0], [0, 0.2, -2.3], [-0.35, -0.4, -1.9], [0.35, 0, -2.2],
];

type Phase = "ready" | "playing" | "over";

export default function GameRoundSample() {
  const [phase, setPhase] = useState<Phase>("ready");
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(ROUND_SECONDS);
  const [spot, setSpot] = useState(0);
  const [pop, setPop] = useState<{ id: number; at: [number, number, number] } | null>(null);
  const remaining = useRef(ROUND_SECONDS);
  const shownLeft = useRef(ROUND_SECONDS);
  const popId = useRef(0);
  // Frames and taps can arrive before the next render, so these refs, not state, stop a second end or score.
  const ended = useRef(false);
  const scored = useRef(-1);

  const start = () => {
    remaining.current = ROUND_SECONDS;
    shownLeft.current = ROUND_SECONDS;
    ended.current = false;
    scored.current = -1;
    setLeft(ROUND_SECONDS);
    setScore(0);
    setSpot(0);
    setPop(null);
    setPhase("playing");
  };

  // The clock runs on frame time; state changes only when the shown second does.
  const onUpdate = ({ dt }: { dt: number }) => {
    if (phase !== "playing" || ended.current) return;
    remaining.current -= dt;
    const seconds = Math.max(0, Math.ceil(remaining.current));
    if (seconds !== shownLeft.current) {
      shownLeft.current = seconds;
      setLeft(seconds);
    }
    if (remaining.current <= 0) {
      ended.current = true;
      setPhase("over");
      ViroSynth.play("success");
    }
  };

  const hit = () => {
    if (scored.current === spot) return;
    scored.current = spot;
    ViroSynth.play("pop");
    setScore((s) => s + 1);
    setPop({ id: popId.current++, at: SPOTS[spot % SPOTS.length]! });
    setSpot((i) => i + 1);
  };

  const at = SPOTS[spot % SPOTS.length]!;
  return (
    <ViroARScene>
      <ViroGameLoop onUpdate={onUpdate} />
      <ViroUILightRig shadowsAt={[0, -1, -2.2]} />
      <ViroQuad rotation={[-90, 0, 0]} position={[0, -1, -2.2]} width={4} height={4} arShadowReceiver shadowCastingBitMask={0} />

      {phase === "ready" && (
        <ViroUICard position={[0, -0.05, -2.2]}>
          <ViroUITitle text="Pop the orbs" />
          <ViroUIText text="Tap each orb as it appears." />
          <ViroUIRow justify="end">
            <ViroUIButton label="Start" width={ViroUI.BUTTON_W} onPress={start} />
          </ViroUIRow>
        </ViroUICard>
      )}

      {phase === "playing" && (
        <>
          <ViroUICard position={[0, 0.87, -2.2]} anchor="top">
            <ViroUITitle text={`Score ${score}`} />
            <ViroUIText text={`${left} s left`} />
          </ViroUICard>
          <ViroNode key={spot} position={at}>
            <ViroNode scale={[0.01, 0.01, 0.01]} animation={{ name: "roundAppear", run: true, loop: false }}>
              <ViroSphere radius={0.11} materials={[ORBS[spot % ORBS.length]!]} onClick={hit} />
            </ViroNode>
          </ViroNode>
        </>
      )}

      {phase === "over" && (
        <ViroUICard position={[0, -0.05, -2.2]}>
          <ViroUITitle text="Round over" />
          <ViroUIText text={`You scored ${score}`} />
          <ViroUIRow justify="end">
            <ViroUIButton label="Play again" width={0.38} onPress={start} />
          </ViroUIRow>
        </ViroUICard>
      )}

      {pop && (
        <ViroNode key={pop.id} position={pop.at}>
          <ViroParticleEmitter run loop={false} duration={600} image={{ source: ViroUI.sprite("spark"), width: 0.05, height: 0.05 }}
            spawnBehavior={{ particleLifetime: [400, 600], maxParticles: 24, emissionBurst: [{ time: 0, min: 20, max: 24, cycles: 1, cooldownPeriod: 1000 }] }}
            particlePhysics={{ explosiveImpulse: { impulse: 0.6, position: [0, 0, 0], decelerationPeriod: 0.4 } }}
            particleAppearance={{ color: { initialRange: ["#FFFFFF", "#9BE7FF"] }, opacity: { initialRange: [1, 1], interpolation: [{ interval: [300, 600], endValue: 0 }] } }}
            shadowCastingBitMask={0} />
        </ViroNode>
      )}
    </ViroARScene>
  );
}
