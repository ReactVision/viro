/**
 * Quest one-shot sound validation. See README.md.
 *
 *   adb logcat -s ReactNativeJS Viro
 */
import * as React from "react";
import {
  ViroAmbientLight,
  ViroScene,
  ViroSound,
  ViroSpatialSound,
  ViroText,
  ViroXRSceneNavigator,
} from "@reactvision/react-viro";

const TAG = "[QuestSoundOneShots]";

// Replace with two short clips bundled with the app.
const CLIPS = {
  pop: require("./assets/pop.mp3"),
  chirp: require("./assets/chirp.mp3"),
};

const CUES_PER_SECOND = 20;

function OneShotScene() {
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    ViroSound.preloadSounds(CLIPS as any).then((results) => {
      console.log(TAG, "preload", JSON.stringify(results));
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  // Fires cues around the wearer, far more often than a game would, and measures how
  // late each timer tick runs: a main or JavaScript thread held up by the cues shows
  // as lateness.
  React.useEffect(() => {
    if (!ready) return;
    const counts = { fired: 0, played: 0, refused: 0 };
    let worstLateMs = 0;
    const interval = 1000 / CUES_PER_SECOND;
    let expected = Date.now() + interval;
    const timer = setInterval(() => {
      worstLateMs = Math.max(worstLateMs, Date.now() - expected);
      expected += interval;
      const angle = (counts.fired * 37 * Math.PI) / 180;
      const n = counts.fired++;
      const done = (played: boolean) => (played ? counts.played++ : counts.refused++);
      if (n % 10 === 9) {
        ViroSound.playOneShot("chirp", { volume: 0.4 }).then(done);
      } else {
        ViroSpatialSound.playOneShot(
          "pop",
          [2 * Math.sin(angle), 0, -2 * Math.cos(angle)],
          { volume: 1, rolloffModel: "linear", minDistance: 0.5, maxDistance: 6 }
        ).then(done);
      }
    }, interval);
    const report = setInterval(() => {
      console.log(TAG, JSON.stringify(counts), "worst tick lateness ms", worstLateMs);
      worstLateMs = 0;
    }, 5000);
    return () => {
      clearInterval(timer);
      clearInterval(report);
    };
  }, [ready]);

  return (
    <ViroScene>
      <ViroAmbientLight color="#ffffff" intensity={800} />
      <ViroText
        text={ready ? "Pops should circle you; a chirp every tenth cue." : "Loading sounds"}
        position={[0, 0, -2]}
        width={3}
        height={1}
        style={{ fontSize: 18, color: "#ffffff", textAlign: "center" }}
      />
    </ViroScene>
  );
}

export function QuestSoundOneShots() {
  return <ViroXRSceneNavigator initialScene={{ scene: OneShotScene }} />;
}
