/**
 * Copyright © 2026 ReactVision
 *
 * Joining a VPS location by geometry: the RVWM encoding, meshes built from
 * planes, the frame recovered from the server's T_map_world, and the frame
 * source's retries.
 */
// react-native itself does not load under this jest config; the module is replaced whole
jest.mock("../components/VisionOS/ViroVisionOSModule", () => ({
  sceneMeshStart: jest.fn(async () => true),
  sceneMeshState: jest.fn(async () => ({ supported: true, running: true, anchors: 3, triangles: 50000 })),
  sceneMeshSnapshot: jest.fn(async () => "UlZXTQE="),
}));
jest.mock("../components/Studio/VRTStudioModule", () => ({
  VRTStudioModule: {
    rvGetAuthHeaders: async () => ({ mode: "none", baseUrl: null, headers: {}, projectId: null }),
  },
}));

import {
  encodeRVWM,
  frameFromMapTransform,
  registerGeometryInLocation,
  vpsGeometryFrameSource,
  vpsLocationRoomKey,
  worldMeshFromPlanes,
  planesMeshCapture,
  visionOSSceneMeshCapture,
} from "../components/AR/ViroVPSGeometry";
import { parseLocationTransform } from "../components/AR/ViroLocationFrame";
import type { ViroAnchor } from "../components/Types/ViroEvents";

const creds = { projectId: "5eed0000-0000-4000-8000-000000000013", apiKey: "k" };
const connection = { serverEndpoint: "https://vps.test", endpoint: "https://vps.test", credentials: creds };

/** Row-major T_map_world: a turn of `deg` about Y, then a translation. */
function mapTransform(deg: number, t: [number, number, number]): number[] {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return [c, 0, s, t[0], 0, 1, 0, t[1], -s, 0, c, t[2], 0, 0, 0, 1];
}

/** Applies a column-major frame token to a point. */
function applyColMajor(csv: string, p: [number, number, number]): number[] {
  const m = parseLocationTransform(csv)!;
  return [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
}

function fitResponse(body: object) {
  return { ok: true, status: 200, json: async () => body, text: async () => "" };
}

describe("encodeRVWM", () => {
  it("writes virocore's snapshot layout", () => {
    const b = encodeRVWM({ vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] });
    const v = new DataView(b.buffer);
    expect(Array.from(b.subarray(0, 5))).toEqual([0x52, 0x56, 0x57, 0x4d, 1]);
    expect([v.getUint32(5, true), v.getUint32(9, true)]).toEqual([3, 1]);
    expect(b.length).toBe(13 + 3 * 12 + 3 * 4 + 3 * 4);
    expect(v.getFloat32(13 + 12, true)).toBe(1); // second vertex x
    expect(v.getFloat32(13 + 36, true)).toBe(1); // confidences are 1
    expect([0, 1, 2].map((i) => v.getInt32(13 + 48 + 4 * i, true))).toEqual([0, 1, 2]);
  });

  it("refuses an index past the vertices and a ragged array", () => {
    expect(() => encodeRVWM({ vertices: [0, 0, 0], indices: [0, 0, 1] })).toThrow();
    expect(() => encodeRVWM({ vertices: [0, 0], indices: [] })).toThrow();
  });
});

describe("worldMeshFromPlanes", () => {
  const wall: ViroAnchor = {
    anchorId: "w",
    type: "plane",
    // a vertical wall: the plane's X-Z turned up by 90° about X, 2 m ahead
    position: [0, 1, -2],
    rotation: [90, 0, 0],
    scale: [1, 1, 1],
    vertices: [
      [-1, 0, -1],
      [1, 0, -1],
      [1, 0, 1],
      [-1, 0, 1],
    ],
  };

  it("places a plane's polygon in the world with its anchor's pose", () => {
    const m = worldMeshFromPlanes([wall]);
    expect(m.indices).toEqual([0, 1, 2, 0, 2, 3]);
    const pts = [0, 1, 2, 3].map((i) => Array.from(m.vertices).slice(3 * i, 3 * i + 3));
    // every vertex on the wall's plane z = -2, spread over y 0..2
    for (const p of pts) expect(p[2]).toBeCloseTo(-2, 6);
    expect(Math.min(...pts.map((p) => p[1]))).toBeCloseTo(0, 6);
    expect(Math.max(...pts.map((p) => p[1]))).toBeCloseTo(2, 6);
  });

  it("falls back to the width x height rectangle, and skips what is not a plane", () => {
    const floor: ViroAnchor = {
      anchorId: "f",
      type: "plane",
      position: [1, 0, 1],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      width: 4,
      height: 2,
    };
    const m = worldMeshFromPlanes([floor, { ...floor, type: "image" }, { ...floor, width: 0 }]);
    expect(m.vertices.length).toBe(12);
    const xs = [0, 3, 6, 9].map((i) => m.vertices[i]);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([-1, 3]);
  });
});

describe("frameFromMapTransform", () => {
  it("is the inverse of T_map_world: the map's origin lands where the device sees it", () => {
    const T = mapTransform(37, [1.3, -1.5, -0.7]);
    const frame = frameFromMapTransform(T);
    // a point in the map, through the frame, then back through T_map_world, is itself
    for (const p of [[0, 0, 0], [1, 2, 3], [-2, 0.5, 4]] as Array<[number, number, number]>) {
      const w = applyColMajor(frame.transform, p);
      const back = [0, 1, 2].map((r) => T[4 * r] * w[0] + T[4 * r + 1] * w[1] + T[4 * r + 2] * w[2] + T[4 * r + 3]);
      back.forEach((v, i) => expect(v).toBeCloseTo(p[i], 9));
    }
    expect(frame.position).toEqual(applyColMajor(frame.transform, [0, 0, 0]));
    expect(frame.rotation[0]).toBeCloseTo(0, 9);
    expect(frame.rotation[1]).toBeCloseTo(-37, 9);
    expect(frame.rotation[2]).toBeCloseTo(0, 9);
  });

  it("refuses what is not 16 finite numbers", () => {
    expect(() => frameFromMapTransform([1, 2, 3])).toThrow();
    expect(() => frameFromMapTransform(new Array(16).fill(NaN))).toThrow();
  });
});

describe("registerGeometryInLocation", () => {
  it("posts the mesh as multipart with the device id", async () => {
    const fetchMock = jest.fn(async (..._args: unknown[]) => fitResponse({ accepted: false, reason: "no-match" }));
    global.fetch = fetchMock as unknown as typeof fetch;
    const mesh = { vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] };
    await registerGeometryInLocation("loc-1", mesh, "vision-1", connection);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://vps.test/vps/locations/loc-1/register-geometry");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-rv-device"]).toBe("vision-1");
    expect(headers["Content-Type"]).toMatch(/^multipart\/form-data; boundary=/);
    const text = Buffer.from(init.body as Uint8Array).toString("latin1");
    expect(text).toContain('name="mesh"; filename="mesh.rvwm"');
    expect(text).toContain("RVWM\u0001");
  });
});

describe("vpsGeometryFrameSource", () => {
  const ok = { accepted: true, reason: "ok", T_map_world: mapTransform(90, [0, 0, 0]) };

  it("names the location's room, and resolves the frame once the server accepts", async () => {
    const answers = [{ accepted: false, reason: "too-little-geometry", T_map_world: null }, ok];
    global.fetch = jest.fn(async () => fitResponse(answers.shift()!)) as unknown as typeof fetch;
    const captureMesh = jest.fn(async () => ({ vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] }));
    const source = vpsGeometryFrameSource("loc-1", { captureMesh, connection, retryMs: 0 });
    expect(source.key).toBe(vpsLocationRoomKey("loc-1"));
    const out = await source.acquire({ arSceneNavigator: {} });
    expect(out.success).toBe(true);
    expect(captureMesh).toHaveBeenCalledTimes(2); // a second, fuller look after "too little"
  });

  it("does not retry a room that is not the location", async () => {
    global.fetch = jest.fn(async () =>
      fitResponse({ accepted: false, reason: "no-match", T_map_world: null })
    ) as unknown as typeof fetch;
    const captureMesh = jest.fn(async () => new Uint8Array([0x52, 0x56, 0x57, 0x4d, 1, 0, 0, 0, 0, 0, 0, 0, 0]));
    const out = await vpsGeometryFrameSource("loc-1", { captureMesh, connection, retryMs: 0 }).acquire({
      arSceneNavigator: {},
    });
    expect(out).toEqual({ success: false, error: "This does not look like the scanned place", state: "ErrorInternal" });
    expect(captureMesh).toHaveBeenCalledTimes(1);
  });
});

describe("capture helpers", () => {
  it("planesMeshCapture reads the planes at each attempt, and refuses none", async () => {
    let planes: ViroAnchor[] = [];
    const capture = planesMeshCapture(() => planes);
    await expect(capture()).rejects.toThrow("No planes yet");
    planes = [
      { anchorId: "f", type: "plane", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], width: 2, height: 2 },
    ];
    expect((await capture()).indices).toEqual([0, 1, 2, 0, 2, 3]);
  });

  it("visionOSSceneMeshCapture starts reconstruction once and returns the snapshot's bytes", async () => {
    const start = require("../components/VisionOS/ViroVisionOSModule").sceneMeshStart as jest.Mock;
    const capture = visionOSSceneMeshCapture();
    expect(Array.from(await capture())).toEqual([0x52, 0x56, 0x57, 0x4d, 1]);
    await capture();
    expect(start).toHaveBeenCalledTimes(1);
  });
});
