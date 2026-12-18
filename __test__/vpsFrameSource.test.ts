/**
 * Copyright © 2026 ReactVision
 *
 * vpsLocationFrameSource: which path each platform takes to a VPS location,
 * and the image path reading the map's frame back from getVPSLocalization().
 */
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

type Platform = { isQuest: boolean; isVisionOS: boolean; isWeb: boolean };
const PHONE: Platform = { isQuest: false, isVisionOS: false, isWeb: false };
const QUEST: Platform = { ...PHONE, isQuest: true };
const VISION: Platform = { ...PHONE, isVisionOS: true };
const WEB: Platform = { ...PHONE, isWeb: true };

/** The module as it loads on `platform`: the flags are read once, at import. */
function load(platform: Platform): typeof import("../components/AR/ViroVPSFrameSource") {
  let mod: any;
  jest.isolateModules(() => {
    jest.doMock("../components/Utilities/ViroPlatform", () => platform);
    mod = require("../components/AR/ViroVPSFrameSource");
  });
  return mod;
}

const connection = {
  serverEndpoint: "https://vps.test",
  endpoint: "https://vps.test",
  credentials: { projectId: "5eed0000-0000-4000-8000-000000000013", apiKey: "k" },
};
// the map's origin 2 m ahead and turned 90° about Y, column-major
const WORLD_FROM_MAP = "0,0,-1,0,0,1,0,0,1,0,0,0,0,0,-2,1";
const T_MAP_WORLD = [0, 0, 1, 2, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1]; // its inverse, row-major

const floor = {
  anchorId: "f",
  type: "plane" as const,
  position: [0, 0, 0] as [number, number, number],
  rotation: [0, 0, 0] as [number, number, number],
  scale: [1, 1, 1] as [number, number, number],
  width: 2,
  height: 2,
};

function navAnswering(...answers: object[]) {
  const queue = [...answers];
  return {
    getVPSLocalization: jest.fn(async () => (queue.length > 1 ? queue.shift() : queue[0])),
  };
}

function geometryAnswer(body: object) {
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => body, text: async () => "" })) as any;
}

afterEach(() => {
  delete (global as any).fetch;
});

describe("vpsVisualFrameSource", () => {
  it("waits for <ViroVPS> to converge and takes worldFromMap as the frame", async () => {
    const { vpsVisualFrameSource } = load(PHONE);
    const nav = navAnswering(
      { available: true, loaded: false, converged: false },
      { available: true, loaded: true, converged: false },
      { available: true, loaded: true, converged: true, renderPose: "x", worldFromMap: WORLD_FROM_MAP }
    );
    const out = await vpsVisualFrameSource("loc-1", { pollMs: 0 }).acquire({ arSceneNavigator: nav });
    expect(out.success).toBe(true);
    if (!out.success) return;
    expect(out.frame.transform).toBe(WORLD_FROM_MAP);
    expect(out.frame.position).toEqual([0, 0, -2]);
    expect(out.frame.rotation[1]).toBeCloseTo(90, 6);
    expect(nav.getVPSLocalization).toHaveBeenCalledTimes(3);
  });

  it("says so when the renderer predates worldFromMap, instead of waiting it out", async () => {
    const { vpsVisualFrameSource } = load(PHONE);
    const nav = navAnswering({ available: true, loaded: true, converged: true, renderPose: "x" });
    const out = await vpsVisualFrameSource("loc-1", { pollMs: 0 }).acquire({ arSceneNavigator: nav });
    expect(out).toMatchObject({ success: false, state: "ErrorNotSupported" });
    expect(nav.getVPSLocalization).toHaveBeenCalledTimes(1);
  });

  it("tells a location that never loaded from a place that was not recognised", async () => {
    const { vpsVisualFrameSource } = load(PHONE);
    const notLoaded = await vpsVisualFrameSource("loc-1", { timeoutMs: 0, pollMs: 0 }).acquire({
      arSceneNavigator: navAnswering({ available: true, loaded: false, converged: false }),
    });
    expect(notLoaded).toMatchObject({ success: false, error: expect.stringMatching(/mount <ViroVPS>/) });
    const notFound = await vpsVisualFrameSource("loc-1", { timeoutMs: 0, pollMs: 0 }).acquire({
      arSceneNavigator: navAnswering({ available: true, loaded: true, converged: false }),
    });
    expect(notFound).toMatchObject({ success: false, error: expect.stringMatching(/not recognised/) });
  });

  it("is unsupported on headsets and the web", () => {
    for (const p of [QUEST, VISION, WEB]) expect(load(p).vpsVisualFrameSource("loc-1").support.ok).toBe(false);
  });
});

describe("vpsLocationFrameSource", () => {
  it("has one room key on every platform", () => {
    for (const p of [PHONE, QUEST, VISION]) {
      expect(load(p).vpsLocationFrameSource("loc-1", { planes: () => [] }).key).toBe("vps:loc-1");
    }
  });

  it("takes the image on a phone", async () => {
    const { vpsLocationFrameSource } = load(PHONE);
    global.fetch = jest.fn() as any;
    const source = vpsLocationFrameSource("loc-1", { planes: () => [floor], connection, visual: { pollMs: 0 } });
    const out = await source.acquire({
      arSceneNavigator: navAnswering({ available: true, loaded: true, converged: true, worldFromMap: WORLD_FROM_MAP }),
    });
    expect(out.success).toBe(true);
    expect(source.path).toBe("image");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("falls back to geometry on a phone when the image does not localise, but reports the image's failure if both fail", async () => {
    const { vpsLocationFrameSource } = load(PHONE);
    const nav = navAnswering({ available: true, loaded: true, converged: false });
    geometryAnswer({ accepted: true, reason: "ok", T_map_world: T_MAP_WORLD });
    const source = vpsLocationFrameSource("loc-1", {
      planes: () => [floor],
      connection,
      retryMs: 0,
      visual: { timeoutMs: 0, pollMs: 0 },
    });
    const out = await source.acquire({ arSceneNavigator: nav });
    expect(out.success).toBe(true);
    expect(source.path).toBe("geometry");

    geometryAnswer({ accepted: false, reason: "no-match", T_map_world: null });
    const failed = await source.acquire({ arSceneNavigator: nav });
    expect(failed).toMatchObject({ success: false, error: expect.stringMatching(/not recognised/) });
  });

  it("on a phone with no way to capture the room, the image is the only path", async () => {
    const { vpsLocationFrameSource } = load(PHONE);
    const source = vpsLocationFrameSource("loc-1", { visual: { timeoutMs: 0, pollMs: 0 } });
    expect(source.support.ok).toBe(true);
    const out = await source.acquire({ arSceneNavigator: navAnswering({ available: true, loaded: true }) });
    expect(out.success).toBe(false);
  });

  it("registers ARKit's scene mesh on visionOS without being told how", async () => {
    const { vpsLocationFrameSource } = load(VISION);
    geometryAnswer({ accepted: true, reason: "ok", T_map_world: T_MAP_WORLD });
    const source = vpsLocationFrameSource("loc-1", { connection, sceneMesh: { waitMs: 0 } });
    const out = await source.acquire({ arSceneNavigator: {} });
    expect(out.success).toBe(true);
    expect(source.path).toBe("geometry");
    const { sceneMeshStart } = require("../components/VisionOS/ViroVisionOSModule");
    expect(sceneMeshStart).toHaveBeenCalled();
  });

  it("registers the planes on a Quest, and needs them", async () => {
    const { vpsLocationFrameSource } = load(QUEST);
    expect(vpsLocationFrameSource("loc-1").support).toEqual({ ok: false, reason: expect.stringMatching(/planes/) });
    geometryAnswer({ accepted: true, reason: "ok", T_map_world: T_MAP_WORLD });
    const source = vpsLocationFrameSource("loc-1", { planes: () => [floor], connection });
    const out = await source.acquire({ arSceneNavigator: {} });
    expect(out.success).toBe(true);
    expect(source.path).toBe("geometry");
  });

  it("is unsupported on the web for now", () => {
    expect(load(WEB).vpsLocationFrameSource("loc-1").support.ok).toBe(false);
  });
});
