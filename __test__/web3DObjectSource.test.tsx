/**
 * Copyright © 2026 ReactVision
 *
 * Viro3DObject on the web when its source changes: the previous model goes
 * before the next one loads, and the effects keyed on the load (contentReady)
 * see it go from loaded to not loaded and back, so they run again against the
 * new model.
 */
const mockReady: boolean[] = [];
jest.mock("../components/Web/useViroNode", () => ({
  useViroNode: (_props: any, _geometry: any, contentReady: boolean) => {
    mockReady.push(contentReady);
    return 5;
  },
}));
let mockNextNode = 100;
const mockScene = {
  createNode: jest.fn(() => mockNextNode++),
  addChildNode: jest.fn(),
  removeNodeFromParent: jest.fn(),
  destroyNode: jest.fn(),
};
const mockLoads: Array<{ node: number; resolve: (ok: boolean) => void }> = [];
const mockRenderer = {
  loadModel: jest.fn(
    (node: number) => new Promise<boolean>((resolve) => mockLoads.push({ node, resolve })),
  ),
};
jest.mock("../components/Web/ViroWebContext", () => ({
  ...jest.requireActual("../components/Web/ViroWebContext"),
  useViroScene: () => mockScene,
  useViroRenderer: () => mockRenderer,
}));
jest.mock("../components/Web/viroModelLoader", () => ({
  resolveModelSource: (s: any) => s?.uri ?? null,
  modelFormatFor: () => 0,
  fetchModelBytes: async () => new Uint8Array([1]),
  inlineGltfExternals: async (b: Uint8Array) => b,
  isGlb: () => true,
  resourceName: (u: string) => u,
}));

import * as React from "react";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { Viro3DObject } from "../components/Viro3DObject.web";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

it("removes the previous model and re-runs the load-keyed effects on a new source", async () => {
  let root!: TestRenderer.ReactTestRenderer;
  act(() => {
    root = TestRenderer.create(<Viro3DObject source={{ uri: "a.glb" }} />);
  });
  await flush();
  expect(mockLoads).toHaveLength(1);
  const first = mockLoads[0].node;
  expect(mockScene.addChildNode).toHaveBeenCalledWith(5, first);
  await act(async () => mockLoads[0].resolve(true));
  expect(mockReady[mockReady.length - 1]).toBe(true);

  mockReady.length = 0;
  act(() => {
    root.update(<Viro3DObject source={{ uri: "b.glb" }} />);
  });
  expect(mockScene.removeNodeFromParent).toHaveBeenCalledWith(first);
  expect(mockScene.destroyNode).toHaveBeenCalledWith(first);
  expect(mockReady).toContain(false);
  await flush();
  expect(mockLoads).toHaveLength(2);
  expect(mockLoads[1].node).not.toBe(first);
  await act(async () => mockLoads[1].resolve(true));
  expect(mockReady[mockReady.length - 1]).toBe(true);

  act(() => root.unmount());
  expect(mockScene.destroyNode).toHaveBeenCalledWith(mockLoads[1].node);
});
