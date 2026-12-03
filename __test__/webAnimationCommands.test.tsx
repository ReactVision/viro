/**
 * ViroGameLoopUtils.playAnimation and stopAnimation on the web: they reach the
 * node's ref, which drives the renderer as the `animation` prop does, and take
 * the animation over from the prop until the prop's value next changes.
 *
 * Copyright © 2026 ReactVision. All rights reserved.
 */
const mockRenderer = {
  setNodeEventHandlers: jest.fn(),
  clearNodeEventHandlers: jest.fn(),
  setNodeAnimationHandlers: jest.fn(),
  clearNodeAnimationHandlers: jest.fn(),
};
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
jest.mock("react-native", () => ({
  Platform: { OS: "web" },
  UIManager: { dispatchViewManagerCommand: jest.fn() },
  findNodeHandle: () => {
    throw new Error("findNodeHandle is not supported on web.");
  },
}));

import * as React from "react";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { useViroNode, type ViroWebNodeHandle, type ViroWebNodeProps } from "../components/Web/useViroNode";
import type { ViroAnimationProp } from "../components/Web/useViroAnimation";
import { registerViroAnimations } from "../components/Web/viroAnimationRegistry";
import { ViroGameLoopUtils } from "../components/ViroGameLoopUtils";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).requestAnimationFrame = (cb: () => void) => setTimeout(cb, 16);
(globalThis as any).cancelAnimationFrame = (id: any) => clearTimeout(id);

const NODE = 5;

function Probe(props: ViroWebNodeProps & { animation?: ViroAnimationProp }) {
  useViroNode(props);
  return null;
}

let tree: TestRenderer.ReactTestRenderer | null = null;
const nodeRef = React.createRef<ViroWebNodeHandle>();

function mount(animation?: ViroAnimationProp) {
  act(() => {
    tree = TestRenderer.create(<Probe ref={nodeRef as any} animation={animation} />);
  });
}
function update(animation?: ViroAnimationProp) {
  act(() => tree!.update(<Probe ref={nodeRef as any} animation={animation} />));
}

const scene = () => mockScene;
const play = (name: string, options?: Parameters<typeof ViroGameLoopUtils.playAnimation>[2]) =>
  act(() => ViroGameLoopUtils.playAnimation(nodeRef, name, options));
const stop = (options?: Parameters<typeof ViroGameLoopUtils.stopAnimation>[1]) =>
  act(() => ViroGameLoopUtils.stopAnimation(nodeRef, options));
/** The handlers the renderer holds for the node now, as it would report to them. */
const handlers = () => {
  const calls = mockRenderer.setNodeAnimationHandlers.mock.calls;
  return calls[calls.length - 1][1];
};

beforeAll(() =>
  registerViroAnimations({
    rise: { duration: 500, properties: { positionY: "+=1" } },
    // Also a clip of the model: the model's wins, as on native.
    Wave: { duration: 500, properties: { scaleX: 2 } },
  }),
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(performance, "now").mockImplementation(() => Date.now());
  jest.clearAllMocks();
  mockSceneBase = {
    createNode: jest.fn(() => NODE),
    supportsAnimationPause: true,
    getAnimationKeys: jest.fn(() => ["Idle", "Run", "Jump", "Wave"]),
  };
});

afterEach(() => {
  if (tree) act(() => tree!.unmount());
  tree = null;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("playAnimation on the web", () => {
  test("plays a model's clip through the node's ref, with no prop events", () => {
    mount();
    play("Run", { loop: true });
    expect(scene().startAnimation).toHaveBeenCalledWith(NODE, "Run", true);
    expect(handlers().onStart).toBeUndefined();
  });

  test("a different clip replaces the running one where it is", () => {
    mount();
    play("Run");
    scene().stopAnimation.mockClear();
    play("Jump");
    expect(scene().stopAnimation).toHaveBeenCalledWith(NODE, false);
    expect(scene().startAnimation).toHaveBeenLastCalledWith(NODE, "Jump", false);
    expect(scene().stopAnimation.mock.invocationCallOrder[0]).toBeLessThan(
      scene().startAnimation.mock.invocationCallOrder[1],
    );
  });

  test("restart, the default, plays a running clip again from the start", () => {
    mount();
    play("Run");
    play("Run");
    expect(scene().startAnimation).toHaveBeenCalledTimes(2);
  });

  test("keep leaves a running clip alone and resumes a paused one", () => {
    mount();
    play("Run");
    play("Run", { ifRunning: "keep" });
    expect(scene().startAnimation).toHaveBeenCalledTimes(1);

    stop();
    expect(scene().pauseAnimation).toHaveBeenCalledWith(NODE);
    play("Run", { ifRunning: "keep" });
    expect(scene().resumeAnimation).toHaveBeenCalledWith(NODE);
    expect(scene().startAnimation).toHaveBeenCalledTimes(1);

    // A different clip is not kept.
    play("Jump", { ifRunning: "keep" });
    expect(scene().startAnimation).toHaveBeenLastCalledWith(NODE, "Jump", false);
  });

  test("keep plays a finished clip again", () => {
    mount();
    play("Run");
    act(() => handlers().onFinish());
    play("Run", { ifRunning: "keep" });
    expect(scene().startAnimation).toHaveBeenCalledTimes(2);
  });

  test("stop reset ends the clip, so the next play starts it over", () => {
    mount();
    play("Run");
    stop({ mode: "reset" });
    expect(scene().stopAnimation).toHaveBeenCalledWith(NODE, false);
    expect(scene().pauseAnimation).not.toHaveBeenCalled();
    play("Run", { ifRunning: "keep" });
    expect(scene().resumeAnimation).not.toHaveBeenCalled();
    expect(scene().startAnimation).toHaveBeenCalledTimes(2);
  });

  test("an unknown name warns and leaves the node as it was", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    mount();
    play("Run");
    scene().stopAnimation.mockClear();
    play("Nope");
    expect(warn.mock.calls.some((c) => String(c[0]).includes('"Nope"'))).toBe(true);
    expect(scene().stopAnimation).not.toHaveBeenCalled();
    expect(scene().startAnimation).toHaveBeenCalledTimes(1);
    // Still the running clip.
    play("Run", { ifRunning: "keep" });
    expect(scene().startAnimation).toHaveBeenCalledTimes(1);
  });

  test("a model's own clip wins over a registered animation of the same name", () => {
    mount();
    play("Wave");
    expect(scene().startAnimation).toHaveBeenCalledWith(NODE, "Wave", false);
    expect(scene().beginAnimation).not.toHaveBeenCalled();
  });

  test("a registered animation runs as the prop's does, with the duration override", () => {
    mount();
    play("rise", { duration: 200 });
    expect(scene().beginAnimation).toHaveBeenCalledWith(NODE, 0.2, 0, false, expect.anything());
    expect(scene().setNodePosition).toHaveBeenLastCalledWith(NODE, 0, 1, 0);
  });

  test("a delay holds the start", () => {
    mount();
    play("Run", { delay: 300 });
    act(() => jest.advanceTimersByTime(250));
    expect(scene().startAnimation).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(100));
    expect(scene().startAnimation).toHaveBeenCalledWith(NODE, "Run", false);
  });

  test("a call for a node that is not mounted is dropped", () => {
    expect(() => {
      ViroGameLoopUtils.playAnimation({ current: null }, "Run");
      ViroGameLoopUtils.stopAnimation({ current: null });
    }).not.toThrow();
  });
});

describe("a command and the animation prop", () => {
  test("a command holds while the prop keeps its value, and the first change applies", () => {
    const onStart = jest.fn();
    const onFinish = jest.fn();
    mount({ name: "Idle", run: true, loop: true, onStart, onFinish });
    expect(scene().startAnimation).toHaveBeenLastCalledWith(NODE, "Idle", true);

    play("Run");
    expect(scene().startAnimation).toHaveBeenLastCalledWith(NODE, "Run", false);

    // A render with an equal (new) object does nothing.
    update({ name: "Idle", run: true, loop: true, onStart, onFinish });
    expect(scene().startAnimation).toHaveBeenCalledTimes(2);

    // The command's clip reports to nobody.
    act(() => handlers().onFinish());
    expect(onFinish).not.toHaveBeenCalled();

    scene().stopAnimation.mockClear();
    update({ name: "Walk", run: true, loop: true, onStart, onFinish });
    expect(scene().stopAnimation).toHaveBeenCalledWith(NODE, false);
    expect(scene().startAnimation).toHaveBeenLastCalledWith(NODE, "Walk", true);
    expect(handlers().onStart).toBe(onStart);
  });

  test("a change to run alone ends the command too", () => {
    mount({ name: "Idle", run: true });
    play("Run");
    update({ name: "Idle", run: false });
    update({ name: "Idle", run: true });
    expect(scene().startAnimation).toHaveBeenLastCalledWith(NODE, "Idle", false);
  });

  test("a stop takes the prop's clip over: it keeps its pose and reports nothing", () => {
    const onFinish = jest.fn();
    mount({ name: "Idle", run: true, onFinish });
    stop();
    expect(scene().pauseAnimation).toHaveBeenCalledWith(NODE);
    act(() => handlers().onFinish());
    expect(onFinish).not.toHaveBeenCalled();
    // The prop re-sent unchanged does not resume it.
    update({ name: "Idle", run: true, onFinish });
    expect(scene().resumeAnimation).not.toHaveBeenCalled();
  });

  test("keep resumes the prop's paused clip and silences its events", () => {
    const onStart = jest.fn();
    const onFinish = jest.fn();
    mount({ name: "rise", run: true, onStart, onFinish });
    expect(onStart).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(100));
    stop();
    play("rise", { ifRunning: "keep" });
    expect(scene().resumeAnimation).toHaveBeenCalledWith(NODE);
    expect(scene().beginAnimation).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(1000));
    expect(onFinish).not.toHaveBeenCalled();
  });

  test("a relative animation played after a delay starts from where the last one was stopped", () => {
    mount();
    play("rise");
    act(() => jest.advanceTimersByTime(250));
    play("rise", { delay: 1000 });
    act(() => jest.advanceTimersByTime(1100));
    // Half of the first pass, then one more: 1.5, not the 2 the first would have reached.
    expect(scene().setNodePosition).toHaveBeenLastCalledWith(NODE, 0, 1.5, 0);
  });
});
