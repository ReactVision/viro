/**
 * Copyright © 2026 ReactVision
 *
 * Joining a VPS location from geometry alone (the VPS server's
 * POST /vps/locations/{id}/register-geometry), for a device whose platform
 * gives apps no camera image to localise with: a Vision Pro, a Quest without
 * camera access. The device sends the mesh of the room it has built and the
 * server registers it against the location's own mesh, so content placed in
 * the location's map lands in the same physical spot as on a phone that
 * localised by image. That is what lets devices of different families share
 * one frame.
 *
 * Every AR world is gravity-aligned with Y up, so the answer is a turn about
 * the vertical and a translation. The server refuses an answer that is not
 * unique (an empty symmetric room, a corridor) rather than guess.
 *
 * Meshes travel as RVWM v1, the format virocore's world-mesh snapshot writes:
 * "RVWM", u8 version 1, u32 vertex count, u32 triangle count, then the
 * positions (f32 x3), confidences (f32) and indices (i32 x3), little-endian.
 */

"use strict";

import type { ViroAnchor } from "../Types/ViroEvents";
import { ViroVPSConnection, resolveVPSServer, vpsJson, vpsServerFetch } from "./ViroVPSClient";
import type {
  ViroFrameOutcome,
  ViroFrameSource,
  ViroFrameSourceContext,
  ViroSharedFrameValue,
} from "./ViroFrameSource";

/** Why the server refused to place the device, when it did. */
export type ViroGeometryRefusal =
  | "too-little-geometry"
  | "no-yaw"
  | "no-match"
  | "poor-fit"
  | "ambiguous";

/** The server's answer. A refusal is an answer: `accepted` false, a `reason`, no transform. */
export type ViroVPSGeometryFit = {
  location_id: string;
  scan_id: string;
  accepted: boolean;
  reason: "ok" | ViroGeometryRefusal;
  /** This device's world into the location's map, 16 numbers row-major; null when refused. */
  T_map_world: number[] | null;
  yaw_deg: number;
  /** Share of this device's mesh that landed on the location's. */
  fitness: number;
  rmse: number;
  /** Near 1: the room fits another pose about as well. */
  ambiguity: number;
};

/** A triangle mesh in this session's world, metres, Y up. */
export type ViroWorldMeshData = {
  /** x, y, z per vertex. */
  vertices: ArrayLike<number>;
  /** Three vertex indices per triangle. */
  indices: ArrayLike<number>;
};

// ---------------------------------------------------------------------------------- RVWM

const RVWM_HEADER = 13;

/** The mesh as RVWM v1 bytes, confidences all 1. */
export function encodeRVWM(mesh: ViroWorldMeshData): Uint8Array {
  const nv = Math.floor(mesh.vertices.length / 3);
  const nf = Math.floor(mesh.indices.length / 3);
  if (nv * 3 !== mesh.vertices.length || nf * 3 !== mesh.indices.length) {
    throw new Error("A world mesh needs three numbers per vertex and three indices per triangle");
  }
  const out = new Uint8Array(RVWM_HEADER + nv * 16 + nf * 12);
  const view = new DataView(out.buffer);
  out.set([0x52, 0x56, 0x57, 0x4d, 1]);
  view.setUint32(5, nv, true);
  view.setUint32(9, nf, true);
  let at = RVWM_HEADER;
  for (let i = 0; i < nv * 3; i++, at += 4) view.setFloat32(at, mesh.vertices[i], true);
  for (let i = 0; i < nv; i++, at += 4) view.setFloat32(at, 1, true);
  for (let i = 0; i < nf * 3; i++, at += 4) {
    const v = mesh.indices[i];
    if (!(v >= 0 && v < nv)) throw new Error(`Triangle index ${v} is not one of the ${nv} vertices`);
    view.setInt32(at, v, true);
  }
  return out;
}

// -------------------------------------------------------------------------------- planes

type Mat3 = [number, number, number, number, number, number, number, number, number];

/**
 * Rotation matrix (row-major) for ViroNode's Euler degrees: R = Rz · Ry · Rx,
 * the order `decomposeCsv` in ViroFrameSource reads back.
 */
function eulerToMatrix([x, y, z]: [number, number, number]): Mat3 {
  const r = Math.PI / 180;
  const [cx, sx, cy, sy, cz, sz] = [
    Math.cos(x * r), Math.sin(x * r),
    Math.cos(y * r), Math.sin(y * r),
    Math.cos(z * r), Math.sin(z * r),
  ];
  return [
    cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
    sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
    -sy, cy * sx, cy * cx,
  ];
}

/**
 * A world mesh from detected planes: what a Quest's scene model (walls, floor,
 * ceiling, tables) gives without camera access, and what a phone gives before
 * it has a depth mesh. Each plane is triangulated as a fan over its boundary
 * polygon (anchor-local, on the plane's own X-Z), or over its width x height
 * rectangle when it has no polygon. Coarse, but walls and furniture tops are
 * what fix a room's turn and position.
 */
export function worldMeshFromPlanes(planes: ViroAnchor[]): ViroWorldMeshData {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const p of planes) {
    if (p.type !== "plane") continue;
    let local: Array<[number, number, number]> = (p.vertices ?? []).filter(
      (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)
    );
    if (local.length < 3) {
      const [cx, cy, cz] = p.center ?? [0, 0, 0];
      const hw = (p.width ?? 0) / 2;
      const hh = (p.height ?? 0) / 2;
      if (!(hw > 0 && hh > 0)) continue;
      local = [
        [cx - hw, cy, cz - hh],
        [cx + hw, cy, cz - hh],
        [cx + hw, cy, cz + hh],
        [cx - hw, cy, cz + hh],
      ];
    }
    const R = eulerToMatrix(p.rotation);
    const [tx, ty, tz] = p.position;
    const s = p.scale ?? [1, 1, 1];
    const base = vertices.length / 3;
    for (const [lx0, ly0, lz0] of local) {
      const lx = lx0 * s[0];
      const ly = ly0 * s[1];
      const lz = lz0 * s[2];
      vertices.push(
        R[0] * lx + R[1] * ly + R[2] * lz + tx,
        R[3] * lx + R[4] * ly + R[5] * lz + ty,
        R[6] * lx + R[7] * ly + R[8] * lz + tz
      );
    }
    // a fan from the polygon's first vertex; boundary polygons are convex or close to it
    for (let i = 1; i + 1 < local.length; i++) indices.push(base, base + i, base + i + 1);
  }
  return { vertices, indices };
}

// -------------------------------------------------------------------------------- server

/** A multipart/form-data body with one binary part. */
function meshMultipart(rvwm: Uint8Array, boundary: string): Uint8Array {
  const ascii = (s: string) => {
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0x7f;
    return out;
  };
  const head = ascii(
    `--${boundary}\r\nContent-Disposition: form-data; name="mesh"; filename="mesh.rvwm"\r\n` +
      "Content-Type: application/octet-stream\r\n\r\n"
  );
  const tail = ascii(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(head.length + rvwm.length + tail.length);
  body.set(head, 0);
  body.set(rvwm, head.length);
  body.set(tail, head.length + rvwm.length);
  return body;
}

/**
 * `POST /vps/locations/{id}/register-geometry`: where this device's world sits
 * in the location's map, from its world mesh (RVWM bytes, or a mesh to encode).
 * `device` is the id this device sends its server-mode frames with, so a
 * request it gave up on gives its place in line to the next. Throws a
 * ViroVPSError with code `NO_WORLD_MESH` when the location's map has no mesh,
 * and `GEOMETRY_UNAVAILABLE` when the server does not register geometry.
 */
export async function registerGeometryInLocation(
  locationId: string,
  mesh: Uint8Array | ViroWorldMeshData,
  device?: string,
  connection?: ViroVPSConnection
): Promise<ViroVPSGeometryFit> {
  const rvwm = mesh instanceof Uint8Array ? mesh : encodeRVWM(mesh);
  const boundary = `viro-vps-${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const server = await resolveVPSServer(connection);
  return (await vpsServerFetch(
    server,
    `/vps/locations/${encodeURIComponent(locationId)}/register-geometry`,
    {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        ...(device ? { "x-rv-device": device } : {}),
      },
      body: meshMultipart(rvwm, boundary) as unknown as BodyInit,
    },
    vpsJson
  )) as ViroVPSGeometryFit;
}

// --------------------------------------------------------------------------------- frame

/**
 * The location's map as a shared frame in this session's world, from the
 * server's T_map_world: the frame's transform is its inverse (world ← map),
 * column-major like every other frame token.
 */
export function frameFromMapTransform(T_map_world: number[]): ViroSharedFrameValue {
  if (T_map_world.length !== 16 || !T_map_world.every(Number.isFinite)) {
    throw new Error("T_map_world must be 16 finite numbers");
  }
  // rigid: inverse is [R^T | -R^T t]
  const R = [
    [T_map_world[0], T_map_world[1], T_map_world[2]],
    [T_map_world[4], T_map_world[5], T_map_world[6]],
    [T_map_world[8], T_map_world[9], T_map_world[10]],
  ];
  const t = [T_map_world[3], T_map_world[7], T_map_world[11]];
  const Ri = [0, 1, 2].map((r) => [0, 1, 2].map((c) => R[c][r]));
  const ti = [0, 1, 2].map((r) => -(Ri[r][0] * t[0] + Ri[r][1] * t[1] + Ri[r][2] * t[2]));
  const colMajor = [
    Ri[0][0], Ri[1][0], Ri[2][0], 0,
    Ri[0][1], Ri[1][1], Ri[2][1], 0,
    Ri[0][2], Ri[1][2], Ri[2][2], 0,
    ti[0], ti[1], ti[2], 1,
  ];
  const deg = 180 / Math.PI;
  // R = Rz · Ry · Rx, read back as decomposeCsv does
  const m20 = Ri[2][0];
  let rx: number, ry: number, rz: number;
  if (Math.abs(m20) < 0.999999) {
    ry = Math.asin(-m20);
    rx = Math.atan2(Ri[2][1], Ri[2][2]);
    rz = Math.atan2(Ri[1][0], Ri[0][0]);
  } else {
    ry = m20 > 0 ? -Math.PI / 2 : Math.PI / 2;
    rx = Math.atan2(-Ri[0][1], Ri[1][1]);
    rz = 0;
  }
  return {
    position: [ti[0], ti[1], ti[2]],
    rotation: [rx * deg, ry * deg, rz * deg],
    scale: [1, 1, 1],
    transform: colMajor.join(","),
  };
}

const REFUSAL_MESSAGES: Record<ViroGeometryRefusal, string> = {
  "too-little-geometry": "Look around the room for longer, walls included",
  "no-yaw": "This does not look like the scanned place",
  "no-match": "This does not look like the scanned place",
  "poor-fit": "The place has changed since it was scanned; look around again",
  ambiguous: "The room fits more than one way; look at furniture, doors or corners",
};

/** What to tell the user about a refusal. */
export function geometryRefusalMessage(reason: string): string {
  return REFUSAL_MESSAGES[reason as ViroGeometryRefusal] ?? "The room could not be matched";
}

export type ViroVPSGeometryFrameOptions = {
  /** This device's room as it has built it so far, in its own world. Called before each attempt. */
  captureMesh: (ctx: ViroFrameSourceContext) => Promise<Uint8Array | ViroWorldMeshData>;
  connection?: ViroVPSConnection;
  /** Attempts while the server answers that it needs more of the room. Default 5. */
  attempts?: number;
  /** Between attempts, to let the device see more. Default 3000 ms. */
  retryMs?: number;
  /** Sent as x-rv-device. */
  device?: string;
};

/**
 * Frame from a VPS location's map, joined by geometry: for devices that
 * cannot localise by image. Its `key` is `vps:<locationId>`, the room key
 * every device in that location shares whatever path got it there, so a
 * Vision Pro joined here and a phone localised by image meet in one room.
 *
 * A refusal for lack of geometry or ambiguity is retried after `retryMs`,
 * since looking around more is what fixes it; the others fail at once.
 */
export function vpsGeometryFrameSource(
  locationId: string,
  options: ViroVPSGeometryFrameOptions
): ViroFrameSource {
  const attempts = Math.max(1, options.attempts ?? 5);
  const retryMs = options.retryMs ?? 3000;
  let last: string | null = null;
  return {
    key: vpsLocationRoomKey(locationId),
    name: "VPS location (geometry)",
    support: { ok: true },

    async acquire(ctx): Promise<ViroFrameOutcome> {
      for (let i = 0; i < attempts; i++) {
        last = i === 0 ? "Matching the room" : "Looking for more of the room";
        let fit: ViroVPSGeometryFit;
        try {
          fit = await registerGeometryInLocation(
            locationId,
            await options.captureMesh(ctx),
            options.device,
            options.connection
          );
        } catch (e) {
          last = null;
          return {
            success: false,
            error: e instanceof Error ? e.message : String(e),
            state: "ErrorInternal",
          };
        }
        if (fit.accepted && fit.T_map_world) {
          last = null;
          return { success: true, frame: frameFromMapTransform(fit.T_map_world) };
        }
        const retry = fit.reason === "too-little-geometry" || fit.reason === "ambiguous";
        if (!retry || i === attempts - 1) {
          last = null;
          return { success: false, error: geometryRefusalMessage(fit.reason), state: "ErrorInternal" };
        }
        last = geometryRefusalMessage(fit.reason);
        await new Promise((r) => setTimeout(r, retryMs));
      }
      return { success: false, error: "The room could not be matched", state: "ErrorInternal" };
    },

    async progress() {
      return last;
    },
  };
}

export type ViroSceneMeshCaptureOptions = {
  /** Triangles of room to wait for before the first snapshot. Default 20000. */
  minTriangles?: number;
  /** Longest wait for them; the snapshot is sent with whatever there is then. Default 8000 ms. */
  waitMs?: number;
};

/**
 * `captureMesh` for vpsGeometryFrameSource on visionOS: starts scene
 * reconstruction the first time, waits for some of the room, and returns
 * ARKit's mesh as RVWM. Each later call returns the room as it has grown,
 * which is what a retry after "too-little-geometry" needs.
 */
export function visionOSSceneMeshCapture(
  options: ViroSceneMeshCaptureOptions = {}
): () => Promise<Uint8Array> {
  const minTriangles = options.minTriangles ?? 20000;
  const waitMs = options.waitMs ?? 8000;
  let started = false;
  return async () => {
    // Imported lazily, as visionOSSharedSpaceFrameSource does: this module loads everywhere.
    const vision = await import("../VisionOS/ViroVisionOSModule");
    const { base64ToBytes } = await import("../Utilities/ViroBase64");
    if (!started) {
      await vision.sceneMeshStart();
      started = true;
    }
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline && (await vision.sceneMeshState()).triangles < minTriangles) {
      await new Promise((r) => setTimeout(r, 250));
    }
    const snapshot = await vision.sceneMeshSnapshot();
    if (!snapshot) throw new Error("No room mesh yet: look around the room, walls included");
    return base64ToBytes(snapshot);
  };
}

/**
 * `captureMesh` for vpsGeometryFrameSource from detected planes, for a Quest
 * without camera access: its scene model's walls, floor and furniture. `planes`
 * returns the plane anchors the scene has found so far (from onAnchorFound /
 * onAnchorUpdated), read at each attempt.
 */
export function planesMeshCapture(planes: () => ViroAnchor[]): () => Promise<ViroWorldMeshData> {
  return async () => {
    const mesh = worldMeshFromPlanes(planes());
    if (mesh.indices.length === 0) throw new Error("No planes yet: the room has not been detected");
    return mesh;
  };
}

/** The co-location room key of a VPS location: one room per location, whatever path each device took. */
export function vpsLocationRoomKey(locationId: string): string {
  return `vps:${locationId}`;
}
