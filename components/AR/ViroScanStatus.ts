/**
 * Copyright © 2026 ReactVision. All rights reserved.
 *
 * Parsing and shaping for the VPS-Lite scan observability calls.
 *
 * The renderer answers with a JSON string rather than a structured object: the same shape crosses
 * Objective-C, JNI and the React Native bridge, and defining it once in `VROARSession` is what
 * keeps the three from drifting. The cost is that the JS side is handed text from native code,
 * which can be malformed in ways a typed bridge could not be — so it is parsed here, in one
 * place, where the failure modes can be tested.
 */

import type {
  ViroFinishScanResult,
  ViroHostCloudAnchorResult,
  ViroScanDiagnostics,
  ViroScanStatus,
  ViroVPSLocalizationResult,
  ViroVPSMapLoadResult,
  ViroCameraIntrinsicsResult,
  ViroVPSQueryFrameResult,
} from "../Types/ViroEvents";
import type { ViroWorldMeshStatsResult } from "../Types/ViroWorldMesh";

/**
 * @param json what the native module resolved with
 * @returns the status, or an unavailable one carrying the reason — never a throw. A status poll
 *          runs on a timer while someone walks a room, and an exception there would take down the
 *          screen over a reading that is allowed to be missing.
 */
export function parseScanStatus(
  json: string | null | undefined
): ViroScanStatus {
  if (typeof json !== "string" || json.length === 0) {
    return { available: false, error: "No response from the renderer" };
  }
  try {
    const parsed = JSON.parse(json);
    if (parsed == null || typeof parsed !== "object") {
      return { available: false, error: "Malformed scan status" };
    }
    return parsed as ViroScanStatus;
  } catch {
    return { available: false, error: "Malformed scan status" };
  }
}

/** Same contract as {@link parseScanStatus}: never throws, absence is `valid: false`. */
export function parseScanDiagnostics(
  json: string | null | undefined
): ViroScanDiagnostics {
  if (typeof json !== "string" || json.length === 0) {
    return { valid: false };
  }
  try {
    const parsed = JSON.parse(json);
    if (parsed == null || typeof parsed !== "object") {
      return { valid: false };
    }
    return parsed as ViroScanDiagnostics;
  } catch {
    return { valid: false };
  }
}

/**
 * Attaches the gate's measurements to a failed scan.
 *
 * Only to a failure, and only when the diagnostics are real: a success already says everything
 * the caller needs, and `valid: false` means no scan has been through the gate yet, so attaching
 * it would dress up an absence as a measurement.
 */
export function withScanDiagnostics(
  result: ViroFinishScanResult,
  diagnostics: ViroScanDiagnostics
): ViroFinishScanResult {
  if (result?.success) return result;
  if (!diagnostics?.valid) return result;
  return { ...result, diagnostics };
}

/**
 * Attaches the host's measurements to a hostCloudAnchor() result: to a success, where few stored
 * features would otherwise go unnoticed, and to a failure for too few features. Any other failure
 * can come before the host reached a gate, when the numbers would be an earlier host's.
 * `valid: false` is left off, as in {@link withScanDiagnostics}.
 */
export function withHostDiagnostics(
  result: ViroHostCloudAnchorResult,
  diagnostics: ViroScanDiagnostics
): ViroHostCloudAnchorResult {
  if (!diagnostics?.valid) return result;
  if (!result?.success && result?.state !== "ErrorHostingInsufficientVisualFeatures") {
    return result;
  }
  return { ...result, diagnostics };
}

/**
 * Whether a string is a location transform this API produced, rather than an empty placeholder.
 *
 * `snapshotWorldMeshToFile` and `loadWorldMeshFromFile` both take one, and both are meaningless
 * without it: the mesh has to be written in the same frame the scan was hosted in, or it lands
 * somewhere arbitrary on the device that loads it. Calling them before `finishScan()` has
 * returned one used to reach native with an empty string and fail there, or worse, not fail.
 *
 * The check is deliberately shallow — 16 comma-separated finite numbers, the shape
 * `VROMatrix4f::getArray()` produces. It is not a validity test for the matrix itself; it exists
 * to catch "nothing", "undefined" and a truncated value, which is what actually happens.
 */
export function isLocationTransform(value: unknown): value is string {
  if (typeof value !== "string" || value.trim().length === 0) return false;
  const parts = value.split(",");
  if (parts.length !== 16) return false;
  return parts.every((p) => {
    const n = Number(p);
    return p.trim().length > 0 && Number.isFinite(n);
  });
}

/** Same contract as {@link parseScanStatus}: never throws. `success: false` with no `error` is malformed JSON. */
export function parseVPSMapLoadResult(
  json: string | null | undefined
): ViroVPSMapLoadResult {
  if (typeof json !== "string" || json.length === 0) {
    return { success: false, error: "No response from the renderer" };
  }
  try {
    const parsed = JSON.parse(json);
    if (parsed == null || typeof parsed !== "object") {
      return { success: false, error: "Malformed map load result" };
    }
    return parsed as ViroVPSMapLoadResult;
  } catch {
    return { success: false, error: "Malformed map load result" };
  }
}

/** Same contract as {@link parseScanStatus}: never throws; anything incomplete is `success: false`. */
export function parseVPSQueryFrame(json: string | null | undefined): ViroVPSQueryFrameResult {
  if (typeof json !== "string" || json.length === 0) {
    return { success: false, error: "No response from the renderer" };
  }
  let parsed: any;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { success: false, error: "Malformed query frame result" };
  }
  if (parsed == null || typeof parsed !== "object") {
    return { success: false, error: "Malformed query frame result" };
  }
  if (parsed.success !== true) {
    return { success: false, error: typeof parsed.error === "string" ? parsed.error : "Could not capture a camera frame" };
  }
  const numbers = ["width", "height", "fx", "fy", "cx", "cy"];
  if (
    typeof parsed.image !== "string" ||
    parsed.image.length === 0 ||
    !numbers.every((k) => typeof parsed[k] === "number" && Number.isFinite(parsed[k])) ||
    parsed.width <= 0 ||
    parsed.height <= 0 ||
    parsed.fx <= 0 ||
    parsed.fy <= 0
  ) {
    return { success: false, error: "Malformed query frame result" };
  }
  return {
    success: true,
    image: parsed.image,
    width: parsed.width,
    height: parsed.height,
    fx: parsed.fx,
    fy: parsed.fy,
    cx: parsed.cx,
    cy: parsed.cy,
    ...(Array.isArray(parsed.worldFromCamera) &&
    parsed.worldFromCamera.length === 16 &&
    parsed.worldFromCamera.every((v: unknown) => typeof v === "number" && Number.isFinite(v))
      ? { worldFromCamera: parsed.worldFromCamera as number[] }
      : {}),
  };
}

/** Same contract as {@link parseScanStatus}: never throws; anything incomplete is `success: false`. */
export function parseCameraIntrinsics(json: string | null | undefined): ViroCameraIntrinsicsResult {
  if (typeof json !== "string" || json.length === 0) {
    return { success: false, error: "No response from the renderer" };
  }
  let parsed: any;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { success: false, error: "Malformed camera intrinsics" };
  }
  if (parsed == null || typeof parsed !== "object") {
    return { success: false, error: "Malformed camera intrinsics" };
  }
  if (parsed.success !== true) {
    return {
      success: false,
      error: typeof parsed.error === "string" ? parsed.error : "Could not read the camera intrinsics",
    };
  }
  const { fx, fy, cx, cy, width, height } = parsed;
  if (
    ![fx, fy, cx, cy, width, height].every((v) => typeof v === "number" && Number.isFinite(v)) ||
    fx <= 0 ||
    fy <= 0 ||
    width <= 0 ||
    height <= 0
  ) {
    return { success: false, error: "Malformed camera intrinsics" };
  }
  return { success: true, fx, fy, cx, cy, width, height };
}

/** Same contract as {@link parseScanStatus}: never throws, absence is `available: false`. */
export function parseVPSLocalization(
  json: string | null | undefined
): ViroVPSLocalizationResult {
  if (typeof json !== "string" || json.length === 0) {
    return { available: false, error: "No response from the renderer" };
  }
  try {
    const parsed = JSON.parse(json);
    if (parsed == null || typeof parsed !== "object") {
      return { available: false, error: "Malformed localization result" };
    }
    return parsed as ViroVPSLocalizationResult;
  } catch {
    return { available: false, error: "Malformed localization result" };
  }
}

/**
 * Mesh stats, from either bridge.
 *
 * The two platforms disagree on the wire: Android answers with a JSON string, because the value
 * crosses JNI as one, while iOS resolves a dictionary straight from the C++ struct. Neither is
 * worth a native round trip to align, so the difference is absorbed here — the one place that
 * already exists for turning what native says into what the app sees.
 *
 * Never throws, on the same reasoning as {@link parseScanStatus}: this is polled on a timer.
 */
export function parseWorldMeshStats(
  raw: string | Record<string, unknown> | null | undefined
): ViroWorldMeshStatsResult {
  if (raw == null) {
    return { available: false, reason: "No response from the renderer" };
  }
  if (typeof raw === "object") {
    return raw as ViroWorldMeshStatsResult;
  }
  if (typeof raw !== "string" || raw.length === 0) {
    return { available: false, reason: "No response from the renderer" };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed == null || typeof parsed !== "object") {
      return { available: false, reason: "Malformed world mesh stats" };
    }
    return parsed as ViroWorldMeshStatsResult;
  } catch {
    return { available: false, reason: "Malformed world mesh stats" };
  }
}
