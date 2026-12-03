/**
 * Quest input validation scene. See README.md for what each log line should show.
 *
 * Mount <QuestInputValidation /> as a screen of a Quest build (xRMode: ["QUEST"]) and
 * read the output with:
 *
 *   adb shell setprop log.tag.ViroInput VERBOSE
 *   adb logcat -s ReactNativeJS ViroInput Viro VRLauncher
 */
import * as React from "react";
import {
  ViroAmbientLight,
  ViroAnimations,
  ViroARScene,
  ViroBox,
  ViroController,
  ViroText,
  ViroXRSceneNavigator,
} from "@reactvision/react-viro";

const TAG = "[QuestInputValidation]";

ViroAnimations.registerAnimations({
  questValidationSpin: { properties: { rotateY: "+=90" }, duration: 1000 },
});

const CLICK_STATES: Record<number, string> = { 1: "ClickDown", 2: "ClickUp", 3: "Clicked" };

// Sources a Quest controller reports: triggers, A/B/X/Y and the menu button.
const SOURCES: Record<number, string> = {
  1: "right trigger",
  3: "B",
  4: "left trigger",
  5: "A",
  6: "X",
  7: "Y",
  13: "menu",
};

let mounts = 0;

// React Native emits every native event here as it reaches JavaScript, before it looks
// for a handler, whichever event dispatcher is in use. A click logged here that no
// onClickState handler then reports was lost inside React Native, not in ViroReact:
// React Native 0.88 turned on a new dispatcher (enableNativeEventTargetEventDispatching).
// A private module, so it is looked up defensively.
function traceRawClicks(): () => void {
  try {
    const RawEventEmitter =
      require("react-native/Libraries/Core/RawEventEmitter").default;
    const sub = RawEventEmitter.addListener("topClickViro", (event: any) =>
      console.log(
        TAG,
        "raw topClickViro reached JS, source",
        event?.nativeEvent?.source,
        "state",
        event?.nativeEvent?.clickState
      )
    );
    return () => sub.remove();
  } catch (error) {
    console.log(TAG, "RawEventEmitter is not available:", String(error));
    return () => {};
  }
}

function ValidationScene() {
  const controller = React.useRef<ViroController>(null);
  const [renders, setRenders] = React.useState(0);
  const animationStarts = React.useRef(0);

  // Counts mounted scenes: one per headset view, also after leaving and re-entering.
  React.useEffect(() => {
    console.log(TAG, "scene mounted, now", ++mounts);
    return () => console.log(TAG, "scene unmounted, now", --mounts);
  }, []);

  React.useEffect(traceRawClicks, []);

  // Which event dispatcher React Native is using; see the README's flag-off check.
  React.useEffect(() => {
    const enabled = (globalThis as any).RN$isNativeEventTargetEventDispatchingEnabled;
    console.log(
      TAG,
      "EventTarget dispatching:",
      typeof enabled === "function" ? enabled() : "unknown (not React Native 0.88?)"
    );
  }, []);

  // Asks for a ray in the same tick as mount and keeps asking, with no settling
  // delay. Every request must settle: the early ones reject with
  // E_CONTROLLER_NOT_READY, the later ones resolve.
  React.useEffect(() => {
    let live = true;
    const counts = { asked: 0, resolved: 0, notReady: 0, timedOut: 0, otherError: 0 };
    const ask = () => {
      if (!live) return;
      counts.asked++;
      const pending = controller.current?.getControllerRayAsync(1 as any);
      if (!pending) {
        counts.notReady++;
        setTimeout(ask, 0);
        return;
      }
      pending
        .then(() => counts.resolved++)
        .catch((error: { code?: string }) => {
          if (error?.code === "E_CONTROLLER_NOT_READY") counts.notReady++;
          else if (error?.code === "E_CONTROLLER_TIMEOUT") counts.timedOut++;
          else counts.otherError++;
        })
        .then(() => setTimeout(ask, 0));
    };
    ask();
    const report = setInterval(() => {
      const settled =
        counts.resolved + counts.notReady + counts.timedOut + counts.otherError;
      console.log(TAG, "rays", JSON.stringify(counts), "unsettled", counts.asked - settled);
    }, 2000);
    return () => {
      live = false;
      clearInterval(report);
    };
  }, []);

  // Re-renders the box 100 times with an inline, equal `animation` object.
  React.useEffect(() => {
    if (renders >= 100) {
      console.log(TAG, "100 re-renders done, animation starts:", animationStarts.current);
      return;
    }
    const t = setTimeout(() => setRenders(renders + 1), 50);
    return () => clearTimeout(t);
  }, [renders]);

  const logClick = (route: string) => (state: number, _position: unknown, source: number) =>
    console.log(
      TAG,
      "onClickState via",
      route,
      CLICK_STATES[state] ?? state,
      "source",
      source,
      SOURCES[source] ?? ""
    );

  return (
    <ViroARScene onClickState={logClick("ViroARScene") as any}>
      <ViroAmbientLight color="#ffffff" intensity={800} />
      <ViroController ref={controller} onClickState={logClick("ViroController") as any} />
      <ViroText
        text="Pull each trigger, then A, B, X, Y and menu: at this text, at the box, at nothing."
        position={[0, 0.4, -2]}
        width={3}
        height={1}
        style={{ fontSize: 16, color: "#ffffff", textAlign: "center" }}
      />
      {/* No handlers: a click on it must still reach ViroController. */}
      <ViroBox
        position={[0, -0.2, -1.5]}
        scale={[0.3, 0.3, 0.3]}
        animation={{ name: "questValidationSpin", run: true, loop: true }}
        onAnimationStart={() => animationStarts.current++}
      />
    </ViroARScene>
  );
}

// onHandUpdate arrives up to 30 times a second; the log line is once a second.
const handUpdates = { count: 0, loggedAt: 0 };

export function QuestInputValidation() {
  return (
    <ViroXRSceneNavigator
      initialScene={{ scene: ValidationScene }}
      passthroughEnabled
      handTrackingEnabled
      handOcclusion
      onHandUpdate={(event) => {
        const { left, right } = event.nativeEvent;
        handUpdates.count++;
        // Once a second, and at once when neither hand is tracked any longer.
        const now = Date.now();
        if (now - handUpdates.loggedAt >= 1000 || (left == null && right == null)) {
          console.log(
            TAG,
            "onHandUpdate left",
            left != null,
            "right",
            right != null,
            "updates/s",
            Math.round((handUpdates.count * 1000) / Math.max(1, now - handUpdates.loggedAt)),
            "right index tip",
            right?.indexTip.position.map((v) => v.toFixed(2)).join(", ")
          );
          handUpdates.count = 0;
          handUpdates.loggedAt = now;
        }
      }}
    />
  );
}
