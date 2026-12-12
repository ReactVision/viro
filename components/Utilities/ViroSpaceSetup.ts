/**
 * Copyright © 2026 ReactVision. All rights reserved.
 *
 * `requestSpaceSetup()`: ask Horizon OS to run Space Setup on Meta Quest.
 *
 * Quest planes come only from the room model the wearer makes in Space Setup
 * (`XR_FB_scene`); there is no live plane detection on Meta's runtime. With no
 * room, `onAnchorFound` never fires. This asks the system to run Space Setup
 * (OpenXR `XR_FB_scene_capture`) from inside the headset view, and when it
 * finishes the room is queried again at once, so the new planes reach
 * `onAnchorFound` / `onAnchorUpdated` / `onAnchorRemoved` without waiting for
 * the renderer's periodic query.
 *
 * No react-native import here: the web navigators use the unsupported answer.
 */

/**
 * What {@link requestSpaceSetup} resolves to. It never rejects.
 *
 * - `completed`: Space Setup finished (`XR_SUCCESS` in the completion event).
 * - `failed`: it did not finish, or the request was refused. `code` is the
 *   OpenXR `XrResult`, from the completion event or from the call itself. A
 *   request still waiting when the headset view closes is `failed` with
 *   `XR_ERROR_SESSION_LOST` (-17).
 * - `unsupported`: not Quest, the runtime has no `XR_FB_scene_capture`, there
 *   is no room-model session, or the headset view is not running.
 * - `busy`: a request from this app is already waiting.
 */
export type ViroSpaceSetupResult =
  | { status: "completed" }
  | { status: "failed"; code: number }
  | { status: "unsupported" }
  | { status: "busy" };

/** `XR_ERROR_SESSION_LOST`, the code a request gets when the session ends first. */
export const XR_ERROR_SESSION_LOST = -17;

let warnedUnsupported = false;

/**
 * Resolves `{ status: "unsupported" }` and warns once per process. What every
 * navigator off Quest hands its scenes as `requestSpaceSetup`.
 */
export function unsupportedSpaceSetup(): Promise<ViroSpaceSetupResult> {
  if (!warnedUnsupported) {
    warnedUnsupported = true;
    console.warn(
      "[Viro] requestSpaceSetup() is only supported on Meta Quest, while the headset " +
        "view is running. It resolves { status: \"unsupported\" } here."
    );
  }
  return Promise.resolve({ status: "unsupported" });
}

/** Test seam: forgets that the unsupported warning was logged. */
export function resetSpaceSetupWarning(): void {
  warnedUnsupported = false;
}

/**
 * Turns whatever native resolved with into a {@link ViroSpaceSetupResult}.
 * Anything unrecognised (an older native module, a malformed map) is
 * `unsupported` rather than a throw.
 */
export function toSpaceSetupResult(raw: unknown): ViroSpaceSetupResult {
  const value = (raw ?? {}) as { status?: unknown; code?: unknown };
  switch (value.status) {
    case "completed":
      return { status: "completed" };
    case "busy":
      return { status: "busy" };
    case "failed":
      return {
        status: "failed",
        code:
          typeof value.code === "number" && Number.isFinite(value.code)
            ? value.code
            : 0,
      };
    default:
      return { status: "unsupported" };
  }
}
