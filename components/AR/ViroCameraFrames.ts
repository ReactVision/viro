/**
 * Copyright © 2026 ReactVision. All rights reserved.
 *
 * The AR camera's image with its pose: captureCameraFrame() and startCameraFrames().
 */
import {
  ViroCameraFrame,
  ViroCameraFrameOptions,
  ViroCameraFrameResult,
  ViroCameraFramesOptions,
} from "../Types/ViroEvents";

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** The options as the native side takes them: known keys only, in range. */
export function cameraFrameOptions(options: ViroCameraFrameOptions = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {
    maxSide: finite(options.maxSide) ? Math.max(16, Math.round(options.maxSide)) : 1920,
    quality: finite(options.quality) ? Math.min(1, Math.max(0, options.quality)) : 0.9,
    format: options.format === "rgba" ? "rgba" : "jpeg",
    output: options.output === "base64" ? "base64" : "file",
  };
  if (typeof options.fileName === "string" && options.fileName) out.fileName = options.fileName;
  return out;
}

/** What the native side answers to captureCameraFrame(), checked. */
export function parseCameraFrame(json: string | null | undefined): ViroCameraFrameResult {
  let parsed: any = null;
  try {
    parsed = typeof json === "string" ? JSON.parse(json) : null;
  } catch {
    // reported below
  }
  if (parsed?.success === false) {
    return { success: false, error: String(parsed.error ?? "Could not capture a camera frame") };
  }
  const image = parsed?.uri ?? parsed?.base64;
  const pose = parsed?.worldFromCamera;
  if (
    parsed?.success !== true ||
    typeof image !== "string" ||
    !image ||
    !["width", "height", "fx", "fy", "cx", "cy", "timestamp"].every((k) => finite(parsed[k])) ||
    !["width", "height", "fx", "fy"].every((k) => parsed[k] > 0) ||
    !Array.isArray(pose) ||
    pose.length !== 16 ||
    !pose.every(finite)
  ) {
    return { success: false, error: "Malformed camera frame result" };
  }
  const { width, height, fx, fy, cx, cy, timestamp } = parsed;
  return {
    success: true,
    ...(parsed.uri ? { uri: parsed.uri } : { base64: parsed.base64 }),
    width,
    height,
    fx,
    fy,
    cx,
    cy,
    worldFromCamera: pose,
    timestamp,
    displayRotation: ([0, 90, 180, 270] as const).find((d) => d === parsed.displayRotation) ?? 0,
  };
}

/**
 * Hands frames to onFrame, at most options.fps a second, until the returned function is
 * called. One frame at a time: the next is asked for once onFrame is done with the last,
 * its Promise included, so a slow reader gets fewer frames instead of a queue.
 */
export function runCameraFrames(
  capture: (options: ViroCameraFrameOptions) => Promise<ViroCameraFrameResult>,
  options: ViroCameraFramesOptions,
  onFrame: (frame: ViroCameraFrame) => void | Promise<void>,
  onError?: (error: string) => void
): () => void {
  const { fps, ...rest } = options;
  const period = 1000 / (finite(fps) && fps > 0 ? Math.min(fps, 30) : 5);
  const frameOptions: ViroCameraFrameOptions = { maxSide: 640, output: "base64", ...rest };
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastTimestamp: number | undefined;

  const next = async () => {
    const started = Date.now();
    try {
      const result = await capture(frameOptions);
      if (stopped) return;
      if (!result.success) {
        onError?.(result.error);
      } else if (result.timestamp !== lastTimestamp) {
        // The session repeats its last frame while it is paused.
        lastTimestamp = result.timestamp;
        await onFrame(result);
      }
    } catch (error) {
      if (!stopped) onError?.(String(error));
    }
    if (!stopped) timer = setTimeout(next, Math.max(0, period - (Date.now() - started)));
  };
  next();

  return () => {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
  };
}
