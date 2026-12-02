/**
 * ViroGameLoopUtils.playAnimation and stopAnimation: what goes over the wire.
 *
 * The native managers read the args by position (iOS takes them as method
 * parameters), so the order, the count and the defaults are the contract.
 *
 * Copyright © 2026 ReactVision. All rights reserved.
 */
const mockPlatform = { OS: "android" };
const mockDispatch = jest.fn();
const mockFindNodeHandle = jest.fn();

jest.mock("react-native", () => ({
  Platform: mockPlatform,
  UIManager: { dispatchViewManagerCommand: (...a: unknown[]) => mockDispatch(...a) },
  findNodeHandle: (...a: unknown[]) => mockFindNodeHandle(...a),
}));

type Utils = typeof import("../components/ViroGameLoopUtils");

function load(os: string): Utils {
  mockPlatform.OS = os;
  let utils!: Utils;
  jest.isolateModules(() => {
    utils = require("../components/ViroGameLoopUtils");
  });
  return utils;
}

const node = { current: {} };

beforeEach(() => {
  mockDispatch.mockReset();
  mockFindNodeHandle.mockReset();
  mockFindNodeHandle.mockReturnValue(42);
});

describe.each(["android", "ios"])("playAnimation on %s", (os) => {
  it("sends [name, loop, delayMs, durationMs, restart] with the defaults", () => {
    load(os).ViroGameLoopUtils.playAnimation(node, "hit");
    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(42, "playAnimation", ["hit", false, 0, -1, true]);
  });

  it("sends the options in the same positions", () => {
    load(os).ViroGameLoopUtils.playAnimation(node, "run", {
      loop: true,
      delay: 120,
      duration: 800,
      ifRunning: "keep",
    });
    expect(mockDispatch).toHaveBeenCalledWith(42, "playAnimation", ["run", true, 120, 800, false]);
  });

  it("keeps the args flat and typed, whatever the options hold", () => {
    load(os).ViroGameLoopUtils.playAnimation(node, "run", {
      loop: undefined,
      delay: -5,
      duration: Number.NaN,
      ifRunning: "restart",
    });
    const args = mockDispatch.mock.calls[0]![2] as unknown[];
    expect(args).toEqual(["run", false, 0, -1, true]);
    expect(args.map((a) => typeof a)).toEqual(["string", "boolean", "number", "number", "boolean"]);
  });

  it("treats a negative duration as the clip's own", () => {
    load(os).ViroGameLoopUtils.playAnimation(node, "run", { duration: -200 });
    expect(mockDispatch.mock.calls[0]![2][3]).toBe(-1);
  });

  it("drops a call for a node that is not mounted", () => {
    mockFindNodeHandle.mockReturnValue(null);
    const { ViroGameLoopUtils } = load(os);
    ViroGameLoopUtils.playAnimation({ current: null }, "hit");
    ViroGameLoopUtils.stopAnimation({ current: null });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it("warns and sends nothing without a name", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    load(os).ViroGameLoopUtils.playAnimation(node, "");
    load(os).ViroGameLoopUtils.playAnimation(node, undefined as unknown as string);
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});

describe.each(["android", "ios"])("stopAnimation on %s", (os) => {
  it("pauses by default", () => {
    load(os).ViroGameLoopUtils.stopAnimation(node);
    expect(mockDispatch).toHaveBeenCalledWith(42, "stopAnimation", [false]);
  });

  it("sends reset as one boolean", () => {
    const { ViroGameLoopUtils } = load(os);
    ViroGameLoopUtils.stopAnimation(node, { mode: "reset" });
    ViroGameLoopUtils.stopAnimation(node, { mode: "pause" });
    expect(mockDispatch.mock.calls.map((c) => c[2])).toEqual([[true], [false]]);
  });
});

describe("the transform commands", () => {
  it("still send their vector flat under the same names", () => {
    const { ViroGameLoopUtils } = load("android");
    ViroGameLoopUtils.setPosition(node, [1, 2, 3]);
    ViroGameLoopUtils.setRotation(node, [0, 90, 0]);
    ViroGameLoopUtils.setScale(node, [2, 2, 2]);
    expect(mockDispatch.mock.calls).toEqual([
      [42, "setPosition", [1, 2, 3]],
      [42, "setRotationEuler", [0, 90, 0]],
      [42, "setScale", [2, 2, 2]],
    ]);
  });
});

describe("on the web", () => {
  // react-native-web's findNodeHandle throws, and there are no view-manager commands.
  beforeEach(() => {
    mockFindNodeHandle.mockImplementation(() => {
      throw new Error("findNodeHandle is not supported on web.");
    });
  });

  it("playAnimation and stopAnimation go to the node's ref, with the options as given", () => {
    const playAnimation = jest.fn();
    const stopAnimation = jest.fn();
    const { ViroGameLoopUtils } = load("web");
    const webNode = { current: { playAnimation, stopAnimation } };
    ViroGameLoopUtils.playAnimation(webNode, "hit");
    ViroGameLoopUtils.playAnimation(webNode, "run", { loop: true, ifRunning: "keep" });
    ViroGameLoopUtils.stopAnimation(webNode, { mode: "reset" });
    expect(playAnimation.mock.calls).toEqual([
      ["hit", undefined],
      ["run", { loop: true, ifRunning: "keep" }],
    ]);
    expect(stopAnimation.mock.calls).toEqual([[{ mode: "reset" }]]);
    expect(() => {
      ViroGameLoopUtils.playAnimation({ current: null }, "hit");
      ViroGameLoopUtils.stopAnimation({ current: null });
    }).not.toThrow();
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(mockFindNodeHandle).not.toHaveBeenCalled();
  });

  it("playAnimation without a name warns and reaches nothing", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const playAnimation = jest.fn();
    load("web").ViroGameLoopUtils.playAnimation({ current: { playAnimation } }, "");
    expect(playAnimation).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("the transform writes go to the node's setNativeProps", () => {
    const setNativeProps = jest.fn();
    const { ViroGameLoopUtils } = load("web");
    const webNode = { current: { setNativeProps } };
    ViroGameLoopUtils.setPosition(webNode, [1, 2, 3]);
    ViroGameLoopUtils.setRotation(webNode, [0, 90, 0]);
    ViroGameLoopUtils.setScale(webNode, [2, 2, 2]);
    expect(setNativeProps.mock.calls.map((c) => c[0])).toEqual([
      { position: [1, 2, 3] },
      { rotation: [0, 90, 0] },
      { scale: [2, 2, 2] },
    ]);
    expect(() => ViroGameLoopUtils.setPosition({ current: null }, [0, 0, 0])).not.toThrow();
    expect(mockFindNodeHandle).not.toHaveBeenCalled();
  });
});
