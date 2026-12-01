/**
 * The one-time "[Viro web]" warnings for scenes that cannot work as written:
 * a malformed transform, an unknown body type, a body that has left the scene
 * and a plane selector nobody feeds.
 */
const mockRenderer = { setNodeEventHandlers: jest.fn(), clearNodeEventHandlers: jest.fn() };
let mockSceneBase: Record<string, any> = {};
// Any scene method a test does not set is a jest.fn returning 0.
const mockScene = new Proxy({} as Record<string, any>, {
  get: (_t, key: string) => {
    if (key in mockSceneBase) return mockSceneBase[key];
    return (mockSceneBase[key] = jest.fn(() => 0));
  },
});
jest.mock("../components/Web/ViroWebContext", () => ({
  useViroScene: () => mockScene,
  useViroRenderer: () => mockRenderer,
  useViroParentNode: () => 0,
}));
jest.mock("../components/Utilities/ViroPlatform", () => ({ isWeb: true, isQuest: false }));
jest.mock("../components/Material/ViroMaterials", () => ({ ViroMaterials: { createMaterials: jest.fn() } }));
jest.mock("../components/ViroNode", () => ({ ViroNode: () => null }));
jest.mock("../components/ViroQuad", () => ({ ViroQuad: () => null }));
jest.mock("../components/ViroPolygon", () => ({ ViroPolygon: () => null }));
jest.mock("../components/AR/ViroARPlane", () => ({ ViroARPlane: () => null }));

import * as React from "react";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { ViroPhysicsBodyType, type ViroSceneApi } from "@reactvision/viro-web-renderer";
import { useViroNode, type ViroWebNodeProps } from "../components/Web/useViroNode";
import { applyPhysicsBody, clearPhysicsBody } from "../components/Web/viroPhysicsBody";
import { resetWebWarnings } from "../components/Web/viroWarnOnce";
import { ViroARPlaneSelector } from "../components/AR/ViroARPlaneSelector";
import { noteSceneAnchorReport } from "../components/Web/viroAnchorReports";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function Probe(props: ViroWebNodeProps) {
  useViroNode(props);
  return null;
}

let warn: jest.SpyInstance;
const warnings = () => warn.mock.calls.map((c) => String(c[0]));

beforeEach(() => {
  jest.clearAllMocks();
  resetWebWarnings();
  mockSceneBase = { createNode: jest.fn(() => 5) };
  warn = jest.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
  jest.useRealTimers();
});

describe("transform props", () => {
  it("warns once per prop when a value is not 3 finite numbers, and keeps applying it", () => {
    const nested = [[0, 1, 2], [3, 4, 5]] as unknown as [number, number, number];
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<Probe position={nested} viroTag="pin" />);
    });
    act(() => {
      tree.update(<Probe position={[[9, 9, 9]] as unknown as [number, number, number]} />);
    });
    act(() => {
      TestRenderer.create(<Probe scale={"0.5" as unknown as [number, number, number]} rotation={[0, NaN, 0]} />);
    });
    expect(warnings()).toEqual([
      '[Viro web] position must be an array of 3 finite numbers, [x, y, z]; got [[0,1,2],[3,4,5]] on the node with viroTag "pin".',
      '[Viro web] rotation must be an array of 3 finite numbers, [x, y, z]; got [0,NaN,0].',
      '[Viro web] scale must be an array of 3 finite numbers, [x, y, z]; got "0.5".',
    ]);
    expect(mockSceneBase.setNodeScale).toHaveBeenCalledWith(5, "0", ".", "5");
  });

  it("says nothing for valid or absent transforms", () => {
    mockSceneBase.setNodeScalePivot = jest.fn(() => true);
    act(() => {
      TestRenderer.create(<Probe position={[0, 1, -2]} rotation={[0, 45, 0]} scalePivot={[0, 0.5, 0]} />);
    });
    act(() => {
      TestRenderer.create(<Probe />);
    });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("physicsBody type", () => {
  it("warns once for an unknown type and treats it as Static", () => {
    applyPhysicsBody(mockScene as unknown as ViroSceneApi, 5, { type: "Rigid" }, "k");
    applyPhysicsBody(mockScene as unknown as ViroSceneApi, 6, { type: "Rigid" }, "k");
    applyPhysicsBody(mockScene as unknown as ViroSceneApi, 7, { type: "dynamic" }, "k");
    applyPhysicsBody(mockScene as unknown as ViroSceneApi, 8, {}, "k");
    expect(warnings()).toEqual([
      '[Viro web] physicsBody type "Rigid" is not Static, Dynamic or Kinematic; it is treated as Static.',
    ]);
    expect(mockSceneBase.setPhysicsBody.mock.calls.map((c: any[]) => c[1])).toEqual([
      ViroPhysicsBodyType.Static,
      ViroPhysicsBodyType.Static,
      ViroPhysicsBodyType.Dynamic,
      ViroPhysicsBodyType.Static,
    ]);
    for (const node of [5, 6, 7, 8]) clearPhysicsBody(mockScene as unknown as ViroSceneApi, node);
  });
});

describe("a Dynamic body leaving the scene", () => {
  // World y and bounding-box top per node handle.
  let world: Map<number, { y: number; top?: number }>;
  const scene = mockScene as unknown as ViroSceneApi;
  const add = (node: number, type: string, y: number, top?: number, viroTag?: string) => {
    world.set(node, { y, top });
    applyPhysicsBody(scene, node, { type }, `k${node}`, () => viroTag);
  };
  const tick = () => act(() => jest.advanceTimersByTime(1000));

  beforeEach(() => {
    jest.useFakeTimers();
    world = new Map();
    mockSceneBase.getNodeWorldTransform = jest.fn((node: number) => {
      const w = world.get(node);
      return w ? { position: [0, w.y, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } : null;
    });
    mockSceneBase.getNodeBoundingBox = jest.fn((node: number) => {
      const w = world.get(node);
      return w ? { minX: 0, maxX: 0, minY: w.y, maxY: w.top ?? w.y, minZ: 0, maxZ: 0 } : null;
    });
  });
  afterEach(() => {
    for (const node of [...world.keys()]) clearPhysicsBody(scene, node);
  });

  it("stays quiet for a body knocked off a table onto the floor", () => {
    add(1, "Static", -1, -0.95);
    add(2, "Static", 0, 0.75);
    add(3, "Dynamic", 0.8, undefined, "ball");
    world.get(3)!.y = -0.9;
    tick();
    tick();
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns once, with its viroTag and start, when it falls 5 m below the lowest Static top", () => {
    add(1, "Static", 0, 0.05);
    add(3, "Dynamic", 0.13, undefined, "ball");
    world.get(3)!.y = -4;
    tick();
    expect(warn).not.toHaveBeenCalled();
    world.get(3)!.y = -6;
    tick();
    tick();
    expect(warnings()).toEqual([
      '[Viro web] A Dynamic physicsBody (viroTag "ball") fell to y=-6.00 m, more than 5 m below the top of the lowest ' +
        "Static body, so it has left the scene. It started at [0.00, 0.13, 0.00].",
    ]);
  });

  it("takes the start from where an anchor moves the body, not the origin it reads first", () => {
    const raf = (globalThis as any).requestAnimationFrame;
    (globalThis as any).requestAnimationFrame = (cb: () => void) => setTimeout(cb, 16);
    try {
      add(9, "Dynamic", 0, undefined, "ball");
      world.get(9)!.y = 0.13;
      act(() => jest.advanceTimersByTime(16));
      world.get(9)!.y = -21;
      tick();
      expect(warnings()[0]).toContain("It started at [0.00, 0.13, 0.00].");
    } finally {
      (globalThis as any).requestAnimationFrame = raf;
    }
  });

  it("uses -20 m when there is no Static body, and ignores Kinematic ones", () => {
    add(1, "Kinematic", 0, 0.05);
    add(4, "Dynamic", 0, undefined);
    world.get(4)!.y = -19;
    tick();
    expect(warn).not.toHaveBeenCalled();
    world.get(4)!.y = -21;
    tick();
    expect(warnings()[0]).toContain("(no viroTag) fell to y=-21.00 m, with no Static body in the scene to land on");
  });

  it("stops checking once the last body is cleared", () => {
    add(3, "Dynamic", 0);
    expect(jest.getTimerCount()).toBe(1);
    clearPhysicsBody(scene, 3);
    expect(jest.getTimerCount()).toBe(0);
    world.clear();
  });
});

describe("ViroARPlaneSelector on the web", () => {
  it("warns when the scene reported planes and none reached it within 3 s", () => {
    jest.useFakeTimers();
    const selector = new ViroARPlaneSelector({});
    selector.componentDidMount();
    jest.advanceTimersByTime(10000);
    expect(warn).not.toHaveBeenCalled();
    noteSceneAnchorReport();
    jest.advanceTimersByTime(2999);
    expect(warn).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]).toContain("ViroARPlaneSelector received none of them");
    selector.componentWillUnmount();
  });

  it("stays quiet once the scene forwards any anchor call, before any report, or after unmount", () => {
    jest.useFakeTimers();
    const fed = new ViroARPlaneSelector({});
    fed.componentDidMount();
    noteSceneAnchorReport();
    fed.handleAnchorUpdated({ type: "plane", anchorId: "floor" } as any);
    const gone = new ViroARPlaneSelector({});
    gone.componentDidMount();
    gone.componentWillUnmount();
    noteSceneAnchorReport();
    const waiting = new ViroARPlaneSelector({});
    waiting.componentDidMount();
    jest.advanceTimersByTime(5000);
    expect(warn).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
    waiting.componentWillUnmount();
  });
});
