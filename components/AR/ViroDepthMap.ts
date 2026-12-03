/**
 * Copyright © 2026 ReactVision
 */

"use strict";

import { base64ToBytes } from "../Utilities/ViroBase64";
import type { ViroDepthMap, ViroDepthMapResult } from "../Types/ViroEvents";

/** Decodes base64 little-endian Float32 values, as the native bridges send them. */
export function base64ToFloat32(base64: string): Float32Array {
  const bytes = base64ToBytes(base64);
  const count = Math.floor(bytes.length / 4);
  const out = new Float32Array(count);
  const view = new DataView(bytes.buffer, bytes.byteOffset, count * 4);
  for (let i = 0; i < count; i++) out[i] = view.getFloat32(i * 4, true);
  return out;
}

/** Turns the native getDepthMap reply into a ViroDepthMapResult with typed arrays. */
export function decodeDepthMapResult(raw: any): ViroDepthMapResult {
  if (!raw || !raw.success || !raw.depthMap) {
    return {
      success: false,
      error: raw?.error ?? "No depth data in the current frame",
    };
  }
  const m = raw.depthMap;
  const depth = base64ToFloat32(m.depth ?? "");
  if (depth.length !== m.width * m.height) {
    return {
      success: false,
      error: "Depth map size does not match its buffer",
    };
  }
  const map: ViroDepthMap = {
    source: m.source,
    width: m.width,
    height: m.height,
    depth,
    confidenceWidth: 0,
    confidenceHeight: 0,
    cameraToWorld: Array.isArray(m.cameraToWorld) ? m.cameraToWorld : [],
  };
  if (m.confidence) {
    const confidence = base64ToFloat32(m.confidence);
    if (confidence.length === m.confidenceWidth * m.confidenceHeight) {
      map.confidence = confidence;
      map.confidenceWidth = m.confidenceWidth;
      map.confidenceHeight = m.confidenceHeight;
    }
  }
  if (m.fx > 0 && m.fy > 0) {
    map.intrinsics = { fx: m.fx, fy: m.fy, cx: m.cx, cy: m.cy };
  }
  return { success: true, depthMap: map };
}
