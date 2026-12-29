/** A web ViroCamera's children turn with the device in AR, as native's setRefNodeToCopyRotation has them do. */
let mockNext = 10;
const mockScene = new Proxy({} as Record<string, any>, {
  get: (t, key: string) => (t[key] ??= jest.fn(() => (key === "createNode" ? mockNext++ : 0))),
});
const mockRenderer = { setNodeEventHandlers: jest.fn(), clearNodeEventHandlers: jest.fn() };
jest.mock("../components/Web/ViroWebContext", () => {
  const { createContext, useContext } = jest.requireActual("react");
  const ViroParentNodeContext = createContext(1);
  return {
    ViroParentNodeContext,
    useViroScene: () => mockScene,
    useViroRenderer: () => mockRenderer,
    useViroParentNode: () => useContext(ViroParentNodeContext),
  };
});
jest.mock("../components/Utilities/ViroPlatform", () => ({ isWeb: true, isQuest: false }));
jest.mock("../components/Material/ViroMaterials", () => ({ ViroMaterials: { createMaterials: jest.fn() } }));

import * as React from "react";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import type { ViroSceneApi } from "@reactvision/viro-web-renderer";
import { ViroCamera } from "../components/ViroCamera.web";
import { useViroNode } from "../components/Web/useViroNode";
import { setCameraView, type CameraView } from "../components/Web/viroDrag";
import { quatFromEulerDegrees } from "../components/Web/viroMath";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let frames: (() => void)[] = [];
const drawFrame = () => frames.splice(0).forEach((f) => f());
const view = (yaw: number, ar?: true) =>
  ({ position: [0, 0, 0], orientation: quatFromEulerDegrees([0, yaw, 0]), fx: 1, fy: 1, cx: 0, cy: 0, element: {}, ar }) as unknown as CameraView;

let child = 0;
function Child() {
  child = useViroNode({});
  return null;
}
function mount(active: boolean) {
  act(() => {
    TestRenderer.create(<ViroCamera active={active}><Child /></ViroCamera>);
  });
  const parentOf = (node: number) => mockScene.addChildNode.mock.calls.find((c: number[]) => c[1] === node)[0];
  const holder = parentOf(child);
  return { holder, camera: parentOf(holder) };
}
const yaws = (node: number) =>
  mockScene.setNodeRotation.mock.calls.filter((c: number[]) => c[0] === node).map((c: number[]) => Math.round((c[2] * 180) / Math.PI));

beforeEach(() => {
  frames = [];
  mockScene.addChildNode.mockClear();
  mockScene.setNodeRotation.mockClear();
  setCameraView(mockScene as unknown as ViroSceneApi, null);
  (globalThis as any).requestAnimationFrame = (f: () => void) => frames.push(f);
  (globalThis as any).cancelAnimationFrame = () => {};
});

it("copies the device's rotation to the children, once per change, and leaves the camera's own node alone", () => {
  setCameraView(mockScene as unknown as ViroSceneApi, view(30, true));
  const { holder, camera } = mount(true);
  drawFrame();
  setCameraView(mockScene as unknown as ViroSceneApi, view(-90, true));
  drawFrame();
  drawFrame();
  expect(yaws(holder).filter((y: number) => y !== 0)).toEqual([30, -90]);
  expect(yaws(camera)).toEqual([0]);
});

it("leaves them alone outside AR and while the camera is not active", () => {
  setCameraView(mockScene as unknown as ViroSceneApi, view(30));
  const inScene = mount(true);
  drawFrame();
  setCameraView(mockScene as unknown as ViroSceneApi, view(30, true));
  frames = [];
  const idle = mount(false);
  drawFrame();
  expect(yaws(inScene.holder)).toEqual([0]);
  expect(yaws(idle.holder)).toEqual([0]);
});
