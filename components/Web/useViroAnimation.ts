/**
 * Drives a node's animation from the Viro `animation` prop
 * ({ name, run, loop, onStart, onFinish }), and from ViroGameLoopUtils'
 * playAnimation and stopAnimation, which reach it through the node's ref.
 *
 * The prop resolves its name against two systems:
 *   1. A declarative ViroAnimation (registered via ViroAnimations) → runs a
 *      transaction from the node's current transform.
 *   2. Otherwise a model animation (skeletal/keyframe) → node->getAnimation.
 *
 * `ready` gates the prop's animations (a model's only exist after it loads).
 * If `name` is omitted or "*", the model's first animation is used.
 *
 * A command takes the animation over from the prop, as on native
 * (VRTManagedAnimation): it holds while the prop keeps its value, however often
 * the node renders, and the first value that differs ends it and applies. While
 * it holds, the prop's onStart and onFinish are not called.
 */
import { useEffect, useMemo, useRef } from "react";
import type { ViroHandle, ViroSceneApi } from "@reactvision/viro-web-renderer";
import type { PlayAnimationOptions, StopAnimationOptions } from "../ViroGameLoopUtils";
import { useViroScene, useViroRenderer } from "./ViroWebContext";
import {
  finishViroAnimationStep,
  forgetViroAnimationState,
  isRelativeDef,
  pauseViroAnimationPass,
  planViroAnimation,
  recordViroAnimationPass,
  resolveViroAnimation,
  resumeViroAnimationPass,
  startViroAnimationStep,
  viroAnimationCurrent,
  type ViroAnimationExec,
  type ViroAnimationStep,
  type ViroBaseTransform,
} from "./viroAnimationRegistry";
import { warnOnce } from "./viroWarnOnce";

export interface ViroAnimationProp {
  name?: string;
  run?: boolean;
  loop?: boolean;
  /** Milliseconds to wait before each pass, as native waits before starting. */
  delay?: number;
  onStart?: () => void;
  onFinish?: () => void;
}

/** ViroGameLoopUtils.playAnimation and stopAnimation, as the node's ref carries them on the web. */
export interface ViroAnimationCommands {
  playAnimation(name: string, options?: PlayAnimationOptions): void;
  stopAnimation(options?: StopAnimationOptions): void;
}

type AnimationRenderer = Pick<ReturnType<typeof useViroRenderer>, "setNodeAnimationHandlers" | "clearNodeAnimationHandlers">;

/** One animation as it plays on a node, from the prop or from a command. */
interface Playback {
  /** The name it was asked for by, as a command compares it. */
  readonly name: string | undefined;
  /** As the prop's `run`: true starts it, or resumes it where it was paused; false pauses it. */
  setRun(on: boolean): void;
  /** Running, or waiting out its delay. */
  isPlaying(): boolean;
  isPaused(): boolean;
  /** Stops calling onStart and onFinish: a command has taken it over. */
  silence(): void;
  /**
   * Ends it where it is. `interrupted` when something plays after it: a pass
   * after a delay then starts from where this one stopped, not from where it
   * would have got to.
   */
  dispose(interrupted?: boolean): void;
}

interface PlaybackSpec {
  scene: ViroSceneApi;
  renderer: AnimationRenderer;
  node: ViroHandle;
  name: string | undefined;
  /** The registered animation, or null for the model's own `name`. */
  exec: ViroAnimationExec | null;
  loop: boolean;
  delay: number | undefined;
  base: ViroBaseTransform;
  material: () => ViroHandle;
  onStart?: () => void;
  onFinish?: () => void;
}

function createPlayback(spec: PlaybackSpec): Playback {
  const { scene, renderer, node, name, exec, loop, delay, base, material } = spec;
  let { onStart, onFinish } = spec;
  let started = false;
  let paused = false;
  let finished = false;
  const common = {
    name,
    isPlaying: () => started && !paused && !finished,
    isPaused: () => started && paused && !finished,
  };

  if (!exec) {
    // A model's own animation, whose start and end the renderer reports.
    const onClipFinish = () => {
      if (!loop) finished = true;
      onFinish?.();
    };
    renderer.setNodeAnimationHandlers(node, { onStart, onFinish: onClipFinish });
    let clipTimer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      started = true;
      finished = false;
      paused = false;
      const animName = !name || name === "*" ? scene.getAnimationKeys(node)[0] : name;
      if (!animName) return;
      // The renderer takes no delay for a model's own animation.
      const startClip = () => {
        clipTimer = undefined;
        scene.startAnimation(node, animName, loop);
      };
      if (delay && delay > 0) clipTimer = setTimeout(startClip, delay);
      else startClip();
    };
    return {
      ...common,
      setRun(on) {
        if (on && (!started || finished)) {
          start();
        } else if (on && paused) {
          paused = false;
          scene.resumeAnimation(node);
        } else if (!on && started && !paused && !finished) {
          if (clipTimer !== undefined) {
            // Paused before its delayed start: start over when resumed.
            clearTimeout(clipTimer);
            clipTimer = undefined;
            started = false;
            return;
          }
          paused = true;
          scene.pauseAnimation(node);
        }
      },
      silence() {
        onStart = undefined;
        onFinish = undefined;
        renderer.setNodeAnimationHandlers(node, { onFinish: onClipFinish });
      },
      dispose() {
        clearTimeout(clipTimer);
        // Before the stop, so the renderer has nobody to report it to.
        renderer.clearNodeAnimationHandlers(node);
        scene.stopAnimation(node, false);
      },
    };
  }

  // The renderer reports neither the start nor the end of a declarative
  // animation, so passes are timed here. As on native, each pass fires
  // onStart and onFinish, and a loop starts the next pass where the last
  // ended, after the delay again.
  const queue: { at: number; run: () => void }[] = [];
  let frame = 0;
  const tick = () => {
    frame = 0;
    const now = performance.now();
    while (queue.length && queue[0]!.at <= now) queue.shift()!.run();
    if (queue.length && !frame) frame = requestAnimationFrame(tick);
  };
  const after = (ms: number, then: () => void) => {
    const at = performance.now() + ms;
    const i = queue.findIndex((q) => q.at > at);
    queue.splice(i < 0 ? queue.length : i, 0, { at, run: then });
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const stopTiming = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    queue.length = 0;
  };
  // One animation looping to fixed values: the renderer's own loop replays it
  // from the start, which native would not, but which the web has always shown.
  const replay = loop && "def" in exec && !isRelativeDef(exec.def);

  const pass = (from: ViroBaseTransform) => {
    const steps: ViroAnimationStep[] = [];
    const { end, ms } = planViroAnimation(exec, from, steps);
    recordViroAnimationPass(node, steps, replay);
    onStart?.();
    for (const step of steps) {
      if (step.at > 0) after(step.at, () => startViroAnimationStep(scene, node, step, replay, material));
      else startViroAnimationStep(scene, node, step, replay, material);
    }
    if (replay) {
      const each = () => {
        onFinish?.();
        onStart?.();
        after(ms, each);
      };
      after(ms, each);
      return;
    }
    after(ms, () => {
      // The renderer may not have drawn the last steps' ends yet.
      for (const step of steps) finishViroAnimationStep(scene, node, step);
      onFinish?.();
      if (loop) after(delay ?? 0, () => pass(end));
      else finished = true;
    });
  };
  const start = () => {
    started = true;
    finished = false;
    paused = false;
    // A relative value carries on from where the node is, as on native.
    const first = () => pass(viroAnimationCurrent(node, base));
    if (delay && delay > 0) after(delay, first);
    else first();
  };
  const canPause = (scene as { supportsAnimationPause?: boolean }).supportsAnimationPause === true;
  let pausedAtMs = 0;
  return {
    ...common,
    setRun(on) {
      if (on && (!started || finished)) {
        start();
      } else if (!on && started && !paused && !finished && !canPause) {
        // A renderer that cannot pause a pass draws it to its end, so its
        // timing is dropped here and run true starts a new pass, as before.
        stopTiming();
        scene.stopAnimation(node, false);
        started = false;
      } else if (on && paused) {
        paused = false;
        const shift = performance.now() - pausedAtMs;
        for (const q of queue) q.at += shift;
        resumeViroAnimationPass(node);
        scene.resumeAnimation(node);
        if (queue.length && !frame) frame = requestAnimationFrame(tick);
      } else if (!on && started && !paused && !finished) {
        paused = true;
        pausedAtMs = performance.now();
        cancelAnimationFrame(frame);
        frame = 0;
        pauseViroAnimationPass(node);
        scene.pauseAnimation(node);
      }
    },
    silence() {
      onStart = undefined;
      onFinish = undefined;
    },
    dispose(interrupted) {
      if (interrupted) pauseViroAnimationPass(node);
      stopTiming();
      scene.stopAnimation(node, false);
    },
  };
}

/** `exec` with every animation in it taking `ms`, as native's setDuration sets each member's. */
function withDuration(exec: ViroAnimationExec, ms: number): ViroAnimationExec {
  if ("def" in exec) return { def: { ...exec.def, duration: ms } };
  return { serial: exec.serial, items: exec.items.map((item) => withDuration(item, ms)) };
}

const finite = (value: number | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Runs the node's `animation` prop, and returns the playAnimation and
 * stopAnimation its ref carries.
 */
export function useViroAnimation(
  node: ViroHandle,
  animation: ViroAnimationProp | undefined,
  base: ViroBaseTransform,
  ready: boolean,
  // The node's own material, for color and material animations.
  ownMaterial?: () => ViroHandle,
): ViroAnimationCommands {
  const scene = useViroScene();
  const renderer = useViroRenderer();

  const name = animation?.name;
  const run = animation?.run !== false;
  const loop = animation?.loop;
  const delay = animation?.delay;
  const baseKey = `${base.position.join()}|${base.rotation.join()}|${base.scale.join()}|${base.opacity}`;
  // The prop's value as native compares it: a command holds until this changes.
  const propKey = animation ? JSON.stringify([name ?? null, run, loop ?? null, delay ?? null]) : "";
  // What the prop's playback is built from; a change starts it over. `run` is
  // not in it: as on native, false pauses what is playing and true resumes it.
  const setupKey = animation && ready ? JSON.stringify([name ?? null, loop ?? null, delay ?? null, baseKey]) : null;

  // Read by the commands, which are made once per node.
  const latest = useRef({ scene, renderer, base, propKey, ownMaterial });
  latest.current = { scene, renderer, base, propKey, ownMaterial };

  const state = useRef<{
    playback: Playback | null;
    owner: "prop" | "command";
    /** The prop's value when a command took over. */
    heldKey: string;
    /** The setupKey the prop's playback was built from; null for none. */
    setupKey: string | null;
    run: boolean;
  }>({ playback: null, owner: "prop", heldKey: "", setupKey: null, run: false });

  // Before the effect below, so a pass after an authored change starts from it.
  useEffect(() => {
    forgetViroAnimationState(node);
    return () => forgetViroAnimationState(node);
  }, [node, baseKey]);

  // After every commit: compares the prop with what was applied, as the deps of
  // an effect would, because a command can change the playback between commits.
  useEffect(() => {
    const s = state.current;
    if (s.owner === "command") {
      if (propKey === s.heldKey) return;
      // The first value that differs ends the command and applies.
      s.playback?.dispose(true);
      s.playback = null;
      s.owner = "prop";
      s.setupKey = null;
    } else if (setupKey === s.setupKey) {
      if (run !== s.run) {
        s.run = run;
        s.playback?.setRun(run);
      }
      return;
    }
    s.playback?.dispose();
    s.playback = null;
    s.setupKey = setupKey;
    s.run = run;
    if (setupKey === null || !animation) return;
    s.playback = createPlayback({
      scene,
      renderer,
      node,
      name,
      exec: name ? resolveViroAnimation(name) : null,
      loop: !!loop,
      delay,
      base,
      material: () => latest.current.ownMaterial?.() ?? 0,
      onStart: animation.onStart,
      onFinish: animation.onFinish,
    });
    s.playback.setRun(run);
  });

  useEffect(
    () => () => {
      const s = state.current;
      s.playback?.dispose();
      s.playback = null;
      s.owner = "prop";
      s.setupKey = null;
    },
    [node],
  );

  return useMemo<ViroAnimationCommands>(() => {
    const takeOver = () => {
      const s = state.current;
      if (s.owner === "command") return;
      s.owner = "command";
      s.heldKey = latest.current.propKey;
      s.playback?.silence();
    };
    return {
      playAnimation(clip, options) {
        if (typeof clip !== "string" || clip.length === 0) {
          console.warn("[Viro] ViroGameLoopUtils.playAnimation needs an animation name.");
          return;
        }
        const s = state.current;
        const { scene: sc, renderer: r, base: b } = latest.current;
        const current = s.playback;
        if (options?.ifRunning === "keep" && current?.name === clip) {
          if (current.isPlaying()) return;
          if (current.isPaused()) {
            takeOver();
            current.setRun(true);
            return;
          }
        }
        // Resolved before anything running is touched, so an unknown name
        // changes nothing. A model's own clips first, as on native.
        const own = sc.getAnimationKeys(node).includes(clip);
        let exec = own ? null : resolveViroAnimation(clip);
        if (!own && !exec) {
          warnOnce(
            `playAnimation ${clip}`,
            `playAnimation: no animation named "${clip}" on this node or registered with ViroAnimations. ` +
              "A model's own animations are known once it has loaded.",
          );
          return;
        }
        const duration = options?.duration;
        if (finite(duration) && duration >= 0) {
          if (exec) exec = withDuration(exec, duration);
          else warnOnce("playAnimation duration", "playAnimation: `duration` is not applied to a model's own animation on the web.");
        }
        const delayMs = options?.delay;
        takeOver();
        current?.dispose(true);
        const next = createPlayback({
          scene: sc,
          renderer: r,
          node,
          name: clip,
          exec,
          loop: options?.loop === true,
          delay: finite(delayMs) && delayMs > 0 ? delayMs : undefined,
          base: b,
          material: () => latest.current.ownMaterial?.() ?? 0,
        });
        s.playback = next;
        next.setRun(true);
      },
      stopAnimation(options) {
        const s = state.current;
        takeOver();
        if (!s.playback) return;
        if (options?.mode === "reset") {
          // Ended where it is, so the next play starts it over.
          s.playback.dispose(true);
          s.playback = null;
        } else {
          s.playback.setRun(false);
        }
      },
    };
  }, [node]);
}
