import type { ViroRecordingResult } from "../Types/ViroEvents";
import { useEffect, useState } from "react";
import { DeviceEventEmitter, NativeModules } from "react-native";
import { VRQuestNavigatorBridge } from "./VRQuestNavigatorBridge";
import { ViroRecordingErrorConstants } from "../ViroConstants";
import {
  ViroSpaceSetupResult,
  toSpaceSetupResult,
  unsupportedSpaceSetup,
} from "./ViroSpaceSetup";

export type { ViroSpaceSetupResult } from "./ViroSpaceSetup";

/**
 * What {@link exitVRScene} did.
 *
 * - `finished`: how many VRActivities were finished. 0 means none was found, and the
 *   wearer is still wherever they were.
 * - `panel`: how the app's panel was brought forward. `"home"`: through Horizon Home,
 *   which places the panel where the wearer left it. `"started"`: started directly.
 *   `"failed"`: neither could be started; the headset view was still closed.
 *   `"none"`: nothing was done, because no VRActivity was found.
 *   `"unknown"`: the native module is older than this result, or absent.
 */
export type ViroExitVRResult = {
  finished: number;
  panel: "home" | "started" | "failed" | "none" | "unknown";
};

export type ViroExitVROptions = {
  /**
   * The route back to the panel that is tried first. `"home"` (the default) goes
   * through Horizon Home, as Meta's hybrid-app sample does. `"direct"` starts the
   * panel activity itself and skips Home. The other is tried if the first cannot be
   * started.
   */
  panel?: "home" | "direct";
};

type VRLauncherExit = {
  exitVRScene?: () => void;
  exitVRSceneWithResult?: (panelRoute: string) => Promise<ViroExitVRResult>;
};

/**
 * Finishes VRActivity and returns the user to the panel (MainActivity).
 * Safe to call on any platform — no-op when VRLauncher is unavailable.
 *
 * Resolves with what happened, and never rejects. The call can still be made and
 * forgotten, as before.
 */
export function exitVRScene(options?: ViroExitVROptions): Promise<ViroExitVRResult> {
  VRQuestNavigatorBridge.setVRActive(false);
  // The activity is on its way out: its entry point must not answer the next intent.
  VRQuestNavigatorBridge.retireEntryPoints();
  const launcher = NativeModules.VRLauncher as VRLauncherExit | undefined;
  const unknown: ViroExitVRResult = { finished: 0, panel: "unknown" };
  if (launcher?.exitVRSceneWithResult) {
    try {
      return Promise.resolve(
        launcher.exitVRSceneWithResult(options?.panel === "direct" ? "direct" : "home")
      ).then(
        (result) => result ?? unknown,
        () => unknown
      );
    } catch {
      // Fall through to the call without a result.
    }
  }
  // A native build from before the result existed.
  try {
    launcher?.exitVRScene?.();
  } catch {
    // Nothing more to try.
  }
  return Promise.resolve(unknown);
}

/** What the native shared-frame calls resolve to. Never rejects — see the module. */
export type VRSharedFrameResult = {
  success: boolean;
  frameId?: string;
  /** Row-major 4x4 as CSV, the pose of the shared anchor in this device's space. */
  transform?: string;
  error?: string;
};

/**
 * What screenshot and stop-recording resolve to, on every navigator. `url` is
 * the local file path on success; `errorCode` is a
 * {@link ViroRecordingErrorConstants} value (`RECORD_ERROR_NONE` on success).
 */
export type ViroCaptureResult = {
  success: boolean;
  url?: string | null;
  errorCode: number;
};

export type VRModuleOpenXRType = {
  recenterTracking?: (viewTag: number) => void;
  /**
   * Ask Horizon OS to run Space Setup (`XR_FB_scene_capture`). Resolves
   * `{ status, code? }` and never rejects; prefer {@link requestSpaceSetup},
   * which also covers a missing module or view tag.
   */
  requestSpaceSetup?: (viewTag: number) => Promise<ViroSpaceSetupResult>;
  /** Left-eye capture of the next frame. Resolves, never rejects. */
  takeScreenshot?: (
    viewTag: number,
    fileName: string,
    saveToCameraRoll: boolean
  ) => Promise<ViroCaptureResult>;
  startVideoRecording?: (
    viewTag: number,
    fileName: string,
    saveToCameraRoll: boolean,
    onError: (errorCode: number) => void
  ) => void;
  stopVideoRecording?: (viewTag: number) => Promise<ViroCaptureResult>;
  /** Session recording from the passthrough camera (MR scenes, Quest 3 / 3S). */
  startRecording?: (viewTag: number, outputDir: string) => Promise<{ success: boolean; error?: string }>;
  stopRecording?: (viewTag: number) => Promise<ViroRecordingResult>;
  /** CL-H: publish this headset's frame to a Meta spatial anchor group. */
  rvCreateSharedFrame?: (viewTag: number, groupId: string) => Promise<VRSharedFrameResult>;
  /** CL-H: recover the frame another headset published to that group. */
  rvJoinSharedFrame?: (viewTag: number, groupId: string) => Promise<VRSharedFrameResult>;
  setPassthroughEnabled?: (viewTag: number, enabled: boolean) => void;
  /**
   * Toggle passthrough hand occlusion on the running VR scene. Only draws
   * while passthrough and hand tracking are both on.
   */
  setHandOcclusion?: (viewTag: number, enabled: boolean) => void;
  /**
   * Toggle the passthrough hand outline on the running VR scene. Only draws
   * while passthrough and hand tracking are both on.
   */
  setHandOutline?: (viewTag: number, enabled: boolean) => void;
  setPassthroughStyle?: (
    viewTag: number,
    opacity: number,
    edgeR: number,
    edgeG: number,
    edgeB: number,
    edgeA: number
  ) => void;
};

/** Options for {@link setPassthroughStyle}. All channels are normalized [0,1]. */
export type ViroPassthroughStyle = {
  /** Texture opacity factor [0,1]. Default 1 (fully opaque passthrough). */
  opacity?: number;
  /** Edge-highlight colour [r,g,b,a]. Alpha 0 (default) disables the edge effect. */
  edgeColor?: [number, number, number, number];
};

/**
 * Style the Quest passthrough layer (XR_FB_passthrough). No-op off-Quest.
 *
 * ```tsx
 * const viewTag = useVRViewTag();
 * if (viewTag != null) {
 *   setPassthroughStyle(viewTag, { opacity: 0.8, edgeColor: [0, 1, 1, 1] });
 * }
 * ```
 */
export function setPassthroughStyle(
  viewTag: number,
  style: ViroPassthroughStyle
): void {
  const opacity = style.opacity ?? 1;
  const [r, g, b, a] = style.edgeColor ?? [0, 0, 0, 0];
  VRModuleOpenXR?.setPassthroughStyle?.(viewTag, opacity, r, g, b, a);
}

/**
 * Typed reference to the VRModuleOpenXR native module.
 * undefined when not running on Meta Quest (no-op calls are safe via optional chaining).
 */
export const VRModuleOpenXR =
  (NativeModules.VRModuleOpenXR as VRModuleOpenXRType | undefined) ?? undefined;

/**
 * Quest: ask Horizon OS to run Space Setup, so the wearer can capture the room
 * model that Quest planes come from (OpenXR `XR_FB_scene_capture`).
 *
 * The same call as `sceneNavigator.requestSpaceSetup()` / the Quest
 * navigator's ref, for apps that build the navigator calls themselves with a
 * view tag (see {@link useVRViewTag}).
 *
 * Resolves, never rejects:
 * - `{ status: "completed" }` when Space Setup finished. The room is queried
 *   again at once, so new planes reach `onAnchorFound` within about a frame.
 * - `{ status: "failed", code }` with the OpenXR `XrResult` when the wearer
 *   cancelled, the runtime refused, or the headset view closed first
 *   (`XR_ERROR_SESSION_LOST`, -17).
 * - `{ status: "unsupported" }` off Quest, before the VR scene has mounted
 *   (`viewTag` null), or when the runtime does not offer the extension.
 * - `{ status: "busy" }` while an earlier request is still waiting.
 *
 * Only while the headset view runs: the request needs the OpenXR session,
 * which exists only in VRActivity. Call it from a button the wearer presses,
 * and explain first why the app wants Space Setup. ViroReact never asks by
 * itself.
 *
 * ```tsx
 * const viewTag = useVRViewTag();
 * const onSetUpRoom = async () => {
 *   const result = await requestSpaceSetup(viewTag);
 *   if (result.status === "completed") setMessage("Room ready");
 * };
 * ```
 */
export function requestSpaceSetup(
  viewTag: number | null | undefined
): Promise<ViroSpaceSetupResult> {
  const fn = VRModuleOpenXR?.requestSpaceSetup;
  if (typeof fn !== "function") {
    return unsupportedSpaceSetup();
  }
  if (viewTag == null) {
    return Promise.resolve({ status: "unsupported" });
  }
  try {
    return Promise.resolve(fn(viewTag)).then(toSpaceSetupResult, () => ({
      status: "unsupported" as const,
    }));
  } catch {
    return Promise.resolve({ status: "unsupported" });
  }
}

/**
 * Quest: called on the frame a recentre takes effect (the headset waking
 * reports one too) with how scene coordinates moved against the room. A point
 * fixed in the room was at p and is now at `move` × p, a column-major 4x4.
 *
 * The scene follows the wearer, as Meta's store requires of a recentre, and
 * room planes stay on their surfaces by themselves. Content placed in the room
 * at scene coordinates, or a shared frame, stays put only if the app applies
 * `move` to it. Never called off Quest. Returns the unsubscribe.
 */
export function onRoomMoved(listener: (move: number[]) => void): () => void {
  if (!VRModuleOpenXR) return () => {};
  const subscription = DeviceEventEmitter.addListener(
    "ViroRoomMoved",
    (move: unknown) => {
      if (
        Array.isArray(move) &&
        move.length === 16 &&
        move.every((v) => typeof v === "number" && Number.isFinite(v))
      ) {
        listener(move);
      }
    }
  );
  return () => subscription.remove();
}

/**
 * Returns the live viewTag of the ViroVRSceneNavigator running in VRActivity,
 * kept in sync via VRQuestNavigatorBridge.  null until ViroQuestEntryPoint has
 * mounted and published the tag.
 *
 * Use this inside VR scenes when you need to call VRModuleOpenXR methods:
 *
 * ```tsx
 * function MyVRScene() {
 *   const viewTag = useVRViewTag();
 *   const recenter = () => {
 *     if (viewTag != null) VRModuleOpenXR?.recenterTracking?.(viewTag);
 *   };
 *   return <ViroScene>...</ViroScene>;
 * }
 * ```
 */
export function useVRViewTag(): number | null {
  const [tag, setTag] = useState<number | null>(
    () => VRQuestNavigatorBridge.getViewTag()
  );
  useEffect(() => VRQuestNavigatorBridge.onViewTag(setTag), []);
  return tag;
}

function captureFailure(errorCode: number): ViroCaptureResult {
  return { success: false, url: null, errorCode };
}

/**
 * Screen capture on the Quest navigator, by view tag, with the same arguments
 * and results as ViroARSceneNavigator's. What the VR scene navigator and the
 * Quest branch of ViroXRSceneNavigator hand scenes as
 * `sceneNavigator.takeScreenshot` / `startVideoRecording` / `stopVideoRecording`.
 *
 * Off Quest (iOS, visionOS, Cardboard on Android) there is no VRModuleOpenXR
 * and every call reports `RECORD_ERROR_UNSUPPORTED_PLATFORM`. A null tag —
 * the VR scene has not mounted — reports `RECORD_ERROR_NOT_READY`, as native
 * does while the XR session has no swapchains.
 *
 * The capture is the left eye, sized to its swapchain. Passthrough is
 * composited by the OS beneath the app's layer, so a mixed-reality capture
 * holds the virtual content only, over black.
 */
export const VRCapture = {
  takeScreenshot(
    viewTag: number | null,
    fileName: string,
    saveToCameraRoll: boolean
  ): Promise<ViroCaptureResult> {
    const fn = VRModuleOpenXR?.takeScreenshot;
    if (typeof fn !== "function") {
      return Promise.resolve(
        captureFailure(ViroRecordingErrorConstants.RECORD_ERROR_UNSUPPORTED_PLATFORM)
      );
    }
    if (viewTag == null) {
      return Promise.resolve(
        captureFailure(ViroRecordingErrorConstants.RECORD_ERROR_NOT_READY)
      );
    }
    return fn(viewTag, fileName, saveToCameraRoll);
  },

  startVideoRecording(
    viewTag: number | null,
    fileName: string,
    saveToCameraRoll: boolean,
    onError: (errorCode: number) => void
  ): void {
    const fn = VRModuleOpenXR?.startVideoRecording;
    if (typeof fn !== "function") {
      onError?.(ViroRecordingErrorConstants.RECORD_ERROR_UNSUPPORTED_PLATFORM);
      return;
    }
    if (viewTag == null) {
      onError?.(ViroRecordingErrorConstants.RECORD_ERROR_NOT_READY);
      return;
    }
    // Native invokes the callback on failure only; a caller without one still
    // records, it just cannot hear why a recording failed.
    fn(viewTag, fileName, saveToCameraRoll, onError ?? (() => {}));
  },

  stopVideoRecording(viewTag: number | null): Promise<ViroCaptureResult> {
    const fn = VRModuleOpenXR?.stopVideoRecording;
    if (typeof fn !== "function") {
      return Promise.resolve(
        captureFailure(ViroRecordingErrorConstants.RECORD_ERROR_UNSUPPORTED_PLATFORM)
      );
    }
    if (viewTag == null) {
      return Promise.resolve(
        captureFailure(ViroRecordingErrorConstants.RECORD_ERROR_NOT_READY)
      );
    }
    return fn(viewTag);
  },
};

/**
 * The same three calls for a navigator that can never capture — the generic
 * ViroSceneNavigator, which visionOS and iOS VR host. They report
 * `RECORD_ERROR_UNSUPPORTED_PLATFORM` rather than leaving a scene written for
 * AR or Quest to call something undefined.
 */
export const unsupportedCapture = {
  takeScreenshot: (_fileName: string, _saveToCameraRoll: boolean): Promise<ViroCaptureResult> =>
    Promise.resolve(
      captureFailure(ViroRecordingErrorConstants.RECORD_ERROR_UNSUPPORTED_PLATFORM)
    ),
  startVideoRecording: (
    _fileName: string,
    _saveToCameraRoll: boolean,
    onError: (errorCode: number) => void
  ): void => {
    onError?.(ViroRecordingErrorConstants.RECORD_ERROR_UNSUPPORTED_PLATFORM);
  },
  stopVideoRecording: (): Promise<ViroCaptureResult> =>
    Promise.resolve(
      captureFailure(ViroRecordingErrorConstants.RECORD_ERROR_UNSUPPORTED_PLATFORM)
    ),
};
