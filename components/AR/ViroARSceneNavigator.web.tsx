/**
 * Web implementation of ViroARSceneNavigator. Owns the <canvas> + ViroWebRenderer
 * (WASM host, virocore) and drives a ViroArSession which runs slam-wasm to track
 * the device and inject poses into the renderer. Scenes render their children as
 * C-API-backed nodes via context, exactly like Viro3DSceneNavigator.web.
 *
 * Web AR needs a user gesture: getUserMedia and (on iOS Safari) DeviceMotion
 * permission can only be requested from a tap. So we render a "Start AR" overlay
 * and begin tracking on tap.
 *
 * The tracking engine is loaded as a classic <script> exposing a global
 * `SlamModule` factory (MODULARIZE + EXPORT_NAME='SlamModule'). That engine is
 * tinyvio, built through its platforms/slam drop-in C API — the name is the
 * interface's, not the implementation's, and keeping it is why this file did
 * not change when the engine did. Override via `loadSlam` for ESM setups.
 *
 * MVP scope: single scene; camera + 6-DoF pose tracking. Planes/hit-test are a
 * follow-up.
 */
import * as React from "react";
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  ViroWebRenderer,
  ViroArSession,
  ViroTrackingState,
  TrackingReason,
  requestDeviceMotionPermission,
  type ViroHandle,
  type ViroWebRendererOptions,
  type ViroArSessionOptions,
  type SlamWasmFactory,
} from "@reactvision/viro-web-renderer";
import {
  ViroRendererContext,
  ViroParentNodeContext,
  ViroARContext,
} from "../Web/ViroWebContext";
import type { ArPlaneAnchor } from "@reactvision/viro-web-renderer";
import { resetMaterialCache } from "../Web/viroMaterialRegistry";
import { useViroContextRestore } from "../Web/useViroContextRestore";
import { sessionCameraView, setCameraView } from "../Web/viroDrag";
import { projectPoint, requireScene, unprojectPoint } from "../Web/viroProjection";
import { useViroWebCapture } from "../Web/viroCapture";
import { unsupportedSpaceSetup } from "../Utilities/ViroSpaceSetup";
import { warnUnsupported } from "../Utilities/ViroUnsupported";
import { useViroUsagePing } from "../Utilities/ViroUsagePing";
import { trackingReasonToConstant, trackingStateToConstant } from "../Web/viroTracking";
import {
  useViroRendererEffects,
  type ViroRendererEffectProps,
} from "../Web/useViroRendererEffects";
import {
  attachVirtualCamera,
  virtualAnchors,
  type ViroVirtualCameraOptions,
} from "../Web/viroVirtualCamera";

import {
  jumpToScene,
  popScenes,
  pushScene,
  replaceScene,
  type WebSceneEntry,
} from "../Web/webSceneStack";
import { warnUnsupportedARProps } from "../Web/viroARUnsupportedProps";
import { webRendererStartMessage } from "../Web/viroStartError";

type SceneEntry = { scene: React.ComponentType<any>; passProps?: Record<string, unknown> };

/** AR capture/tuning knobs forwarded to the ViroArSession. */
type ArOptions = Partial<
  Pick<
    ViroArSessionOptions,
    | "captureWidth"
    | "captureHeight"
    | "feedWidth"
    | "feedHeight"
    | "poseSmoothing"
    | "facingMode"
    | "intrinsics"
    | "intrinsicsSize"
    | "tuning"
    | "showCameraBackground"
    | "maxFrameRate"
    | "detectPlanes"
    | "maxPlanes"
    | "renderWhileLimited"
    | "hideContentWhenLost"
    | "playback"
  >
>;

type Props = {
  initialScene: { scene: React.ComponentType<any> };
  viroAppProps?: any;
  /**
   * WASM renderer asset-loading options (bundler/ESM). See Viro3DSceneNavigator.web.
   * `maxPixelRatio` defaults to 2.5 here.
   */
  webRendererOptions?: Omit<ViroWebRendererOptions, "canvas">;
  /** Web only: the renderer could not start. See Viro3DSceneNavigator.web. */
  onWebRendererError?: (error: unknown) => void;
  /**
   * URL to the tracking engine's glue (tinyvio-slam.js), injected as a <script>.
   *
   * Optional. `@reactvision/viro-web-renderer` ships the engine, and that copy
   * is used when neither this nor `loadSlam` is given. Set this only to serve a
   * different build, or one hosted somewhere your bundler put it.
   */
  slamScriptUrl?: string;
  /** Override how the tracking-engine factory is obtained (e.g. an ESM import()). */
  loadSlam?: ViroArSessionOptions["loadSlam"];
  /** Capture/tuning options for tracking. */
  arOptions?: ArOptions;
  /**
   * Called once the AR session is running, with the session itself.
   *
   * For hosts that drive the session rather than only observe it — replaying a
   * recording means stepping frames by hand, which needs the session object.
   * Live hosts do not need this; the session is also on ViroARContext.
   */
  onSessionReady?: (session: ViroArSession) => void;
  /** Overlay label for the start button. */
  startLabel?: string;
  /**
   * Called when AR cannot track for want of motion data: the viewer denied
   * motion access (the session is then not started), or it was granted and no
   * events arrive. The tracker needs gravity from the IMU before it can start,
   * so without motion it never leaves "initializing".
   */
  onMotionUnavailable?: (reason: "denied" | "no-events") => void;
  /**
   * Render without a camera or tracking, from a camera the viewer moves (right
   * or middle drag, the wheel, two fingers). For previewing an AR scene where
   * there is no camera to track with, such as a desktop browser. No session
   * starts and no permission is asked for; a floor plane is reported to
   * ViroARPlane unless `floorY` is null.
   */
  virtualCamera?: boolean | ViroVirtualCameraOptions;
  /** The scene's tracking updates, as its ViroARScene's onTrackingUpdated receives them. */
  onTrackingUpdated?: (state: number, reason: number) => void;
  /** "Low" asks the camera for 640x480 unless arOptions sets the feed size. */
  videoQuality?: "High" | "Low";
  /** Accepted for parity; the web cannot turn the camera's autofocus off. */
  autofocus?: boolean;
  /** Accepted for parity; the web tracker aligns to gravity only. */
  worldAlignment?: "Gravity" | "GravityAndHeading" | "Camera";
  [key: string]: any;
} & ViroRendererEffectProps;

const containerStyle: React.CSSProperties = {
  position: "relative",
  width: "100%",
  height: "100%",
  overflow: "hidden",
};
const canvasStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  height: "100%",
  touchAction: "none",
};
const overlayStyle: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 12,
  background: "rgba(0,0,0,0.55)",
  color: "#fff",
  font: "500 16px system-ui, sans-serif",
  textAlign: "center",
  padding: 24,
};
const buttonStyle: React.CSSProperties = {
  padding: "12px 28px",
  fontSize: 16,
  fontWeight: 600,
  color: "#000",
  background: "#fff",
  border: "none",
  borderRadius: 999,
  cursor: "pointer",
};
const statusStyle: React.CSSProperties = {
  position: "absolute",
  top: 12,
  left: "50%",
  transform: "translateX(-50%)",
  padding: "6px 14px",
  borderRadius: 999,
  background: "rgba(0,0,0,0.5)",
  color: "#fff",
  font: "500 13px system-ui, sans-serif",
  pointerEvents: "none",
  whiteSpace: "nowrap",
};

// Load slam-wasm as a classic script exposing a global `SlamModule` factory.
let slamScriptPromise: Promise<SlamWasmFactory> | null = null;
function loadSlamViaScript(url: string): Promise<SlamWasmFactory> {
  if (slamScriptPromise) return slamScriptPromise;
  slamScriptPromise = new Promise<SlamWasmFactory>((resolve, reject) => {
    const existing = (globalThis as any).SlamModule as SlamWasmFactory | undefined;
    if (existing) {
      resolve(existing);
      return;
    }
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.onload = () => {
      const factory = (globalThis as any).SlamModule as SlamWasmFactory | undefined;
      if (factory) resolve(factory);
      else reject(new Error(`slam script loaded but global 'SlamModule' is missing: ${url}`));
    };
    script.onerror = () => reject(new Error(`failed to load slam script: ${url}`));
    document.head.appendChild(script);
  });
  return slamScriptPromise;
}

/*
 * A status readout, so it reports the state rather than guessing at a cause.
 * Limited is not only a startup condition — ARKit and ARCore also report it for
 * poor light or fast motion — so calling it "initializing" would be wrong every
 * time it happens mid-session.
 */
const MOTION_DENIED =
  "Motion access was denied. AR needs the motion sensors to track: allow " +
  "Motion & Orientation Access for this site and try again.";
const MOTION_MISSING = "No motion sensor data. AR can't start tracking on this device.";
/** How long NoGravity may last before the tracker is taken to have no IMU. */
const NO_MOTION_AFTER_MS = 3000;
/**
 * At a phone's full devicePixelRatio (3 and above) the GPU cannot draw the
 * camera feed and the scene in one display frame, and camera frames are lost.
 */
const MAX_PIXEL_RATIO = 2.5;

// What the viewer can do about limited tracking, where the tracker gives a reason.
const LIMITED_HINTS: Partial<Record<TrackingReason, string>> = {
  [TrackingReason.InsufficientParallax]: "Move your phone slowly from side to side",
  [TrackingReason.InsufficientFeatures]: "Point at a surface with more detail",
  [TrackingReason.InsufficientLight]: "More light is needed to track",
  [TrackingReason.ExcessiveMotion]: "Move your phone more slowly",
};

function trackingLabel(state: ViroTrackingState, reason: TrackingReason): string {
  switch (state) {
    case ViroTrackingState.Normal:
      return "Tracking";
    case ViroTrackingState.Limited:
      return LIMITED_HINTS[reason] ?? "Tracking limited";
    default:
      return "No tracking";
  }
}

export function ViroARSceneNavigator(props: Props) {
  useViroUsagePing("ar", {
    detect_planes: props.arOptions?.detectPlanes ?? true,
    facing_mode: props.arOptions?.facingMode,
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const capture = useViroWebCapture(canvasRef);
  const containerRef = useRef<HTMLDivElement>(null);
  const virtual = props.virtualCamera
    ? props.virtualCamera === true
      ? {}
      : props.virtualCamera
    : null;
  const virtualRef = useRef(virtual);
  virtualRef.current = virtual;
  const [renderer, setRenderer] = useState<ViroWebRenderer | null>(null);
  useViroRendererEffects(renderer, props);
  const [rootNode, setRootNode] = useState<ViroHandle>(0);
  const sessionRef = useRef<ViroArSession | null>(null);

  const [started, setStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rendererFailed, setRendererFailed] = useState(false);
  const [tracking, setTracking] = useState<ViroTrackingState>(ViroTrackingState.Unavailable);
  const [trackingReason, setTrackingReason] = useState<TrackingReason>(TrackingReason.None);
  const [motionMissing, setMotionMissing] = useState(false);
  const noGravitySinceRef = useRef<number | null>(null);
  const motionMissingRef = useRef(false);
  const [anchors, setAnchors] = useState<ArPlaneAnchor[]>([]);

  const generation = useViroContextRestore(renderer, () => {
    setRenderer(null);
    setRootNode(0);
    // The camera needs a new start, from a tap as before (or on its own for playback).
    setStarted(false);
    setStarting(false);
  });
  useEffect(() => {
    let cancelled = false;
    let created: ViroWebRenderer | null = null;
    (async () => {
      if (!canvasRef.current) return;
      try {
        created = await ViroWebRenderer.create({
          canvas: canvasRef.current,
          maxPixelRatio: MAX_PIXEL_RATIO,
          ...props.webRendererOptions,
        });
        if (cancelled) {
          created.dispose();
          return;
        }
        setRootNode(created.scene.getRootNode());
        setRenderer(created);
      } catch (err) {
        console.error("[Viro web AR] failed to initialize renderer:", err);
        if (cancelled) return;
        setError(webRendererStartMessage(err));
        setRendererFailed(true);
        props.onWebRendererError?.(err);
      }
    })();
    return () => {
      cancelled = true;
      sessionRef.current?.stop();
      sessionRef.current = null;
      created?.dispose();
      resetMaterialCache();
    };
  }, [generation]);

  // Keep the renderer's viewport in sync with the canvas size.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!renderer || !canvas) return;
    const observer = new ResizeObserver(() => renderer.resize());
    observer.observe(canvas);
    renderer.resize();
    return () => observer.disconnect();
  }, [renderer]);

  const virtualOn = virtual !== null;
  useEffect(() => {
    const container = containerRef.current;
    const opts = virtualRef.current;
    if (!renderer || !container || !opts) return;
    setTracking(ViroTrackingState.Normal);
    return attachVirtualCamera(renderer.scene, container, opts);
  }, [renderer, virtualOn]);

  const virtualPlanes = virtual?.planes;
  const virtualFloorY = virtual?.floorY;
  useEffect(() => {
    const opts = virtualRef.current;
    if (renderer && opts) setAnchors(virtualAnchors(opts));
  }, [renderer, virtualOn, virtualPlanes, virtualFloorY]);

  const resolveLoadSlam = useCallback((): ViroArSessionOptions["loadSlam"] => {
    if (props.loadSlam) return props.loadSlam;
    const url = props.slamScriptUrl;
    if (url) return () => loadSlamViaScript(url);
    // Neither given: let the renderer load the engine it ships with. Returning
    // undefined is what selects that path -- it is the default, not a failure.
    // A host that injected the <script> itself is still served, because the
    // bundled loader reuses an existing `SlamModule` global rather than
    // fetching a second copy of a 265 KB module to arrive at the same object.
    return undefined;
  }, [props.loadSlam, props.slamScriptUrl]);

  const startAR = useCallback(async () => {
    if (!renderer || starting || started) return;
    setStarting(true);
    setError(null);
    // Replay needs neither: no camera to open, no motion events to subscribe to.
    // Asking anyway would put a permission prompt in front of a preview that
    // cannot use the answer.
    if (!props.arOptions?.playback) {
      // Request DeviceMotion permission from within this tap (required on iOS).
      // The answer used to be ignored: a denial started the session anyway,
      // with no IMU, and the tracker then never left "initializing" while the
      // screen said nothing about why. renderWhileLimited is the one caller
      // that wants to go on regardless (a desktop preview has no IMU at all).
      const motion = await requestDeviceMotionPermission();
      if (!motion && !props.arOptions?.renderWhileLimited) {
        setError(MOTION_DENIED);
        setStarting(false);
        props.onMotionUnavailable?.("denied");
        return;
      }
    }
    noGravitySinceRef.current = null;
    motionMissingRef.current = false;
    setMotionMissing(false);
    const lowVideo =
      props.videoQuality === "Low" && props.arOptions?.feedWidth === undefined && props.arOptions?.feedHeight === undefined;
    const session = new ViroArSession({
      sceneApi: renderer.scene,
      loadSlam: resolveLoadSlam(),
      ...(lowVideo ? { feedWidth: 640, feedHeight: 480 } : null),
      ...props.arOptions,
      // Native detects horizontal and vertical planes unless anchorDetectionTypes narrows them.
      detectPlanes: props.arOptions?.detectPlanes ?? true,
      onStatus: (state, _quality, detail) => {
        setTracking(state);
        setTrackingReason(detail?.reason ?? TrackingReason.None);
        // Granted is not the same as arriving: some browsers grant and then
        // deliver nothing. NoGravity past a few seconds means no IMU at all.
        if (detail?.reason === TrackingReason.NoGravity) {
          const now = performance.now();
          noGravitySinceRef.current ??= now;
          if (!motionMissingRef.current && now - noGravitySinceRef.current > NO_MOTION_AFTER_MS) {
            motionMissingRef.current = true;
            setMotionMissing(true);
            props.onMotionUnavailable?.("no-events");
          }
        } else if (noGravitySinceRef.current !== null) {
          noGravitySinceRef.current = null;
          motionMissingRef.current = false;
          setMotionMissing(false);
        }
      },
      onAnchorsUpdated: (next) => setAnchors(next),
      onError: (err) => {
        console.error("[Viro web AR] session error:", err);
        setError(err.message);
        setStarted(false);
        setStarting(false);
      },
    });
    sessionRef.current = session;
    // start() rejects when it cannot start, having already called onError with
    // the reason. Swallow the rejection here rather than letting it escape an
    // onClick handler, and above all do not fall through to setStarted(true):
    // that used to run even on a denied camera, undoing the state onError had
    // just set and leaving the UI claiming a session that does not exist.
    try {
      await session.start();
    } catch {
      sessionRef.current = null;
      return;
    }
    setStarted(true);
    setStarting(false);
    props.onSessionReady?.(session);
  }, [
    renderer,
    starting,
    started,
    resolveLoadSlam,
    props.arOptions,
    props.videoQuality,
    props.onSessionReady,
    props.onMotionUnavailable,
  ]);

  // The state is debounced and the reason is not, and the virtual camera sets
  // Normal without a session: a reason only ever qualifies a degraded state.
  const reportedReason = tracking === ViroTrackingState.Normal ? TrackingReason.None : trackingReason;

  // Native relays the top scene's updates; only the top scene is mounted here.
  const trackingConst = trackingStateToConstant(tracking);
  const reasonConst = trackingReasonToConstant(reportedReason);
  const onTrackingUpdatedRef = useRef(props.onTrackingUpdated);
  onTrackingUpdatedRef.current = props.onTrackingUpdated;
  useEffect(() => {
    onTrackingUpdatedRef.current?.(trackingConst, reasonConst);
  }, [trackingConst, reasonConst]);

  useEffect(() => {
    if (props.autofocus === false) {
      warnUnsupported("ViroARSceneNavigator autofocus={false}", "the web", "Browsers keep the camera's own focus mode.");
    }
  }, [props.autofocus]);
  useEffect(() => {
    if (props.worldAlignment && props.worldAlignment !== "Gravity") {
      warnUnsupported(
        `ViroARSceneNavigator worldAlignment="${props.worldAlignment}"`,
        "the web",
        "The web tracker aligns the world to gravity only.",
      );
    }
  }, [props.worldAlignment]);
  // Every render: each warning prints once, and the check is a handful of comparisons.
  useEffect(() => warnUnsupportedARProps(props));

  // What dragging casts its rays through once the session runs; the virtual
  // camera publishes its own.
  useEffect(() => {
    const session = sessionRef.current;
    const canvas = canvasRef.current;
    if (!started || !renderer || !session || !canvas) return;
    setCameraView(renderer.scene, sessionCameraView(session, canvas));
    return () => setCameraView(renderer.scene, null);
  }, [started, renderer]);

  // A hidden page draws no frames, so the tracker has lost the world by the time
  // it returns, and Chrome on Android keeps a hidden tab's camera open, where a
  // second tab's getUserMedia then never settles. The session stops, and the
  // viewer starts it again with a tap.
  useEffect(() => {
    if (!started || props.arOptions?.playback) return;
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") return;
      sessionRef.current?.stop();
      sessionRef.current = null;
      setAnchors([]);
      setTracking(ViroTrackingState.Unavailable);
      setTrackingReason(TrackingReason.None);
      setStarted(false);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [started, props.arOptions?.playback]);

  // Replay starts on its own. The button exists to satisfy a browser that will
  // not open a camera without a gesture; there is no camera here, and a preview
  // that waits for a click nobody is there to make would simply never render.
  useEffect(() => {
    // Waits for rootNode, not just for the renderer: the live path starts from a
    // tap, which happens long after the scene has mounted, and matching that
    // ordering costs nothing.
    if (props.arOptions?.playback && renderer && rootNode && !started && !starting) {
      void startAR();
    }
  }, [props.arOptions?.playback, renderer, rootNode, started, starting, startAR]);

  // Only the top scene is mounted; native keeps the others, but nothing here
  // can show them while they are covered.
  const [history, setHistory] = useState<WebSceneEntry[]>(() =>
    props.initialScene?.scene
      ? [{ key: "initial", scene: props.initialScene.scene, passProps: (props.initialScene as SceneEntry).passProps }]
      : [],
  );
  const sceneNavigator = {
    push: (a?: unknown, b?: unknown) => setHistory((h) => pushScene(h, a, b)),
    replace: (a?: unknown, b?: unknown) => setHistory((h) => replaceScene(h, a, b)),
    jump: (a?: unknown, b?: unknown) => setHistory((h) => jumpToScene(h, a, b)),
    pop: () => setHistory((h) => popScenes(h, 1)),
    popN: (n: number) => setHistory((h) => popScenes(h, n)),
    // Restarting the tracker is the only reset it has: a new world origin at the
    // camera, and its planes gone with the old one.
    resetARSession: (resetTracking?: boolean, removeAnchors?: boolean) => {
      const session = sessionRef.current;
      if (!session || !started || props.arOptions?.playback) return;
      if (!resetTracking) {
        if (removeAnchors) {
          warnUnsupported(
            "resetARSession with removeAnchors but not resetTracking",
            "the web",
            "The tracker keeps its planes until tracking is reset.",
          );
        }
        return;
      }
      session.stop();
      setAnchors([]);
      setTracking(ViroTrackingState.Unavailable);
      setTrackingReason(TrackingReason.None);
      session.start().catch(() => {
        // onError has reported it and marked the session stopped.
        if (sessionRef.current === session) sessionRef.current = null;
      });
    },
    setWorldOrigin: () =>
      warnUnsupported("setWorldOrigin", "the web", "The web tracker cannot move its world origin."),
    project: async (point: number[]) => projectPoint(requireScene(renderer), point),
    unproject: async (point: number[]) => unprojectPoint(requireScene(renderer), point),
    // Space Setup is Meta Quest only: resolves { status: "unsupported" }, warning once.
    requestSpaceSetup: unsupportedSpaceSetup,
    takeScreenshot: capture.takeScreenshot,
    startVideoRecording: capture.startVideoRecording,
    stopVideoRecording: capture.stopVideoRecording,
    viroAppProps: props.viroAppProps ?? {},
  };
  useImperativeHandle(props.ref, () => ({ arSceneNavigator: sceneNavigator, sceneNavigator }));
  const top = history[history.length - 1];
  const SceneComponent = top?.scene;

  return (
    <div ref={containerRef} style={containerStyle}>
      <canvas ref={canvasRef} style={canvasStyle} />

      {renderer && rootNode && SceneComponent ? (
        <ViroRendererContext.Provider value={renderer}>
          <ViroARContext.Provider
            value={{
              session: sessionRef.current,
              anchors,
              trackingState: tracking,
              trackingReason: reportedReason,
              playback: !!props.arOptions?.playback,
              virtual: virtualOn,
            }}
          >
            <ViroParentNodeContext.Provider value={rootNode}>
              {/* Under both names, as the Quest and visionOS hosts do: native
                  scenes reach for `arSceneNavigator`. The methods the web
                  cannot run stay absent rather than stubbed, because callers
                  feature-test them (`nav?.resolveCloudAnchor`). */}
              <SceneComponent
                key={top.key}
                sceneNavigator={sceneNavigator}
                arSceneNavigator={sceneNavigator}
                {...props.viroAppProps}
                {...top.passProps}
              />
            </ViroParentNodeContext.Provider>
          </ViroARContext.Provider>
        </ViroRendererContext.Provider>
      ) : null}

      {virtual ? null : started ? (
        <div style={statusStyle}>
          {motionMissing && !props.arOptions?.renderWhileLimited
            ? MOTION_MISSING
            : trackingLabel(tracking, trackingReason)}
        </div>
      ) : (
        <div style={overlayStyle}>
          {error ? <div style={{ color: "#ff8080" }}>{error}</div> : null}
          {rendererFailed ? null : (
            <>
              <div>{props.startLabel ?? "AR needs access to your camera."}</div>
              <button
                type="button"
                style={buttonStyle}
                disabled={!renderer || starting}
                onClick={startAR}
              >
                {starting ? "Starting…" : "Start AR"}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
