/**
 * Copyright © 2026 ReactVision
 *
 * One frame source for a VPS location on every platform.
 *
 * A VPS location is the frame devices of different families share: its map
 * has a visual layer that phones localise against and a mesh that headsets
 * register their room against, both in the map's coordinates. Which layer a
 * device can use is a platform question, so this source answers it and the app
 * does not have to:
 *
 *   - phones   → by image, through the `<ViroVPS>` the app has mounted for the
 *                location (on the device or on the server, as its
 *                `localization` prop says); by geometry if that fails and the
 *                app gave a way to capture the room
 *   - visionOS → by geometry: ARKit's scene reconstruction
 *   - Quest    → by geometry: the detected planes the app passes in (a Quest 3
 *                by camera comes later)
 *   - web      → not yet
 *
 * Every path ends in the same frame and the same room key, `vps:<locationId>`.
 * See `plans/plan-trabajo-colocation-multiplataforma.md` (F2.1).
 *
 * @providesModule ViroVPSFrameSource
 */

"use strict";

import type { ViroAnchor, ViroVPSLocalizationResult } from "../Types/ViroEvents";
import { isQuest, isVisionOS, isWeb } from "../Utilities/ViroPlatform";
import type { ViroVPSConnection } from "./ViroVPSClient";
import {
  decomposeCsv,
  ViroFrameOutcome,
  ViroFrameSource,
  ViroFrameSourceContext,
  ViroFrameSupport,
} from "./ViroFrameSource";
import { parseLocationTransform } from "./ViroLocationFrame";
import {
  planesMeshCapture,
  ViroSceneMeshCaptureOptions,
  ViroVPSGeometryFrameOptions,
  visionOSSceneMeshCapture,
  vpsGeometryFrameSource,
  vpsLocationRoomKey,
} from "./ViroVPSGeometry";

export type ViroVPSVisualFrameOptions = {
  /** How long to wait for `<ViroVPS>` to converge. Default 30000 ms. */
  timeoutMs?: number;
  /** Between polls of getVPSLocalization(). Default 250 ms. */
  pollMs?: number;
};

/**
 * Frame from a VPS location, by image: what a phone's `<ViroVPS>` has
 * converged on, read back as the map's frame in this session's world.
 *
 * It does not start localisation. Mount `<ViroVPS>` for the same location;
 * this source waits for it. It cannot tell which location `<ViroVPS>` tracks,
 * so a source and a `<ViroVPS>` for different locations give a wrong frame.
 */
export function vpsVisualFrameSource(
  locationId: string,
  options: ViroVPSVisualFrameOptions = {}
): ViroFrameSource {
  const timeoutMs = options.timeoutMs ?? 30000;
  const pollMs = options.pollMs ?? 250;
  let last: string | null = null;
  return {
    key: vpsLocationRoomKey(locationId),
    name: "VPS location (image)",
    support: visualSupport(),

    async acquire(ctx: ViroFrameSourceContext): Promise<ViroFrameOutcome> {
      const nav = ctx.arSceneNavigator;
      if (!nav?.getVPSLocalization) {
        return { success: false, error: "This navigator does not expose getVPSLocalization", state: "ErrorInternal" };
      }
      const deadline = Date.now() + timeoutMs;
      let state: ViroVPSLocalizationResult = { available: false };
      try {
        while (true) {
          state = await nav.getVPSLocalization();
          if (!state.available) {
            return {
              success: false,
              error: state.error ?? "VPS is not available in this build",
              state: "ErrorNotSupported",
            };
          }
          if (state.converged && state.renderPose && !state.worldFromMap) {
            // converged, but the native side predates worldFromMap
            return {
              success: false,
              error: "This build's renderer does not report worldFromMap; update react-viro",
              state: "ErrorNotSupported",
            };
          }
          if (state.converged && parseLocationTransform(state.worldFromMap)) {
            last = null;
            const csv = state.worldFromMap!;
            return { success: true, frame: { ...decomposeCsv(csv), transform: csv } };
          }
          last = state.loaded ? "Looking for the place" : "Waiting for <ViroVPS> to load the location";
          if (Date.now() >= deadline) break;
          await new Promise((r) => setTimeout(r, pollMs));
        }
      } catch (e) {
        last = null;
        return { success: false, error: e instanceof Error ? e.message : String(e), state: "ErrorInternal" };
      }
      last = null;
      return {
        success: false,
        error: state.loaded
          ? "The place was not recognised; point the camera at what was scanned"
          : "No location is loaded: mount <ViroVPS> for this location",
        state: "ErrorInternal",
      };
    },

    async progress() {
      return last;
    },
  };
}

export type ViroVPSLocationFrameOptions = Omit<ViroVPSGeometryFrameOptions, "captureMesh"> & {
  /**
   * This device's room, for the geometry path. Defaults: ARKit's scene mesh on
   * visionOS, `planes` elsewhere. On a phone it is only the fallback when the
   * image does not localise.
   */
  captureMesh?: ViroVPSGeometryFrameOptions["captureMesh"];
  /** The plane anchors the scene has found so far (onAnchorFound / onAnchorUpdated), read at each attempt. */
  planes?: () => ViroAnchor[];
  /** For visionOS's default capture. */
  sceneMesh?: ViroSceneMeshCaptureOptions;
  /** For the image path on phones. */
  visual?: ViroVPSVisualFrameOptions;
};

export type ViroVPSFramePath = "image" | "geometry";

export interface ViroVPSLocationFrameSource extends ViroFrameSource {
  /** The path the last successful acquire() took; null before one has. */
  readonly path: ViroVPSFramePath | null;
}

/**
 * Frame from a VPS location, on whatever device this runs: by image on a
 * phone, by geometry on a headset. Its key is `vps:<locationId>` on every
 * path, so the devices that joined each way are in one co-location room.
 */
export function vpsLocationFrameSource(
  locationId: string,
  options: ViroVPSLocationFrameOptions = {}
): ViroVPSLocationFrameSource {
  const { planes, sceneMesh, visual, captureMesh: given, ...geometryOptions } = options;
  const captureMesh =
    given ?? (isVisionOS ? visionOSSceneMeshCapture(sceneMesh) : planes ? planesMeshCapture(planes) : undefined);
  const image = isPhone() ? vpsVisualFrameSource(locationId, visual) : null;
  const geometry = captureMesh ? vpsGeometryFrameSource(locationId, { ...geometryOptions, captureMesh }) : null;

  const support = locationSupport(image, geometry);
  let path: ViroVPSFramePath | null = null;
  let current: ViroFrameSource | null = null;

  return {
    key: vpsLocationRoomKey(locationId),
    name: "VPS location",
    support,
    get path() {
      return path;
    },

    async acquire(ctx: ViroFrameSourceContext): Promise<ViroFrameOutcome> {
      let failure: ViroFrameOutcome | null = null;
      for (const [kind, source] of [
        ["image", image],
        ["geometry", geometry],
      ] as Array<[ViroVPSFramePath, ViroFrameSource | null]>) {
        if (!source) continue;
        current = source;
        const outcome = await source.acquire(ctx);
        current = null;
        if (outcome.success) {
          path = kind;
          return outcome;
        }
        // the image's answer is the one worth showing: geometry on a phone is only the fallback
        failure = failure ?? outcome;
      }
      if (failure) return failure;
      return { success: false, error: support.ok ? "No path to the location" : support.reason, state: "ErrorNotSupported" };
    },

    async progress(ctx: ViroFrameSourceContext) {
      return current?.progress ? current.progress(ctx) : null;
    },
  };
}

function isPhone(): boolean {
  return !isQuest && !isVisionOS && !isWeb;
}

function visualSupport(): ViroFrameSupport {
  if (isPhone()) return { ok: true };
  return {
    ok: false,
    reason: isWeb
      ? "VPS on the web is not supported yet."
      : "This device gives no camera image to localise with; join the location by geometry.",
  };
}

function locationSupport(image: ViroFrameSource | null, geometry: ViroFrameSource | null): ViroFrameSupport {
  if (image || geometry) return { ok: true };
  if (isWeb) return { ok: false, reason: "VPS on the web is not supported yet." };
  return {
    ok: false,
    reason: "Pass `planes` (the scene's plane anchors) or `captureMesh` to join the location by geometry.",
  };
}
