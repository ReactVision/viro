/**
 * Copyright © 2026 ReactVision
 *
 * How far a web node's `shaderOverrides` reach: as on native, only a
 * Viro3DObject's overrides reach its subtree (where the loaded model's meshes
 * are); every other node merges them onto its own geometry only.
 */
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
  useViroRenderer: () => ({ setNodeEventHandlers: jest.fn(), clearNodeEventHandlers: jest.fn() }),
  useViroParentNode: () => 0,
}));
jest.mock("../components/Web/viroMaterialRegistry", () => ({
  ...jest.requireActual("../components/Web/viroMaterialRegistry"),
  createMaterialFromRegistry: (_scene: unknown, name: string) => (name ? 7 : 0),
}));

import * as React from "react";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { useViroNode, type ViroWebNodeProps } from "../components/Web/useViroNode";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function Probe(props: ViroWebNodeProps) {
  useViroNode(props);
  return null;
}

let roots: TestRenderer.ReactTestRenderer[] = [];
function mount(props: ViroWebNodeProps) {
  act(() => {
    roots.push(TestRenderer.create(<Probe {...props} />));
  });
}

beforeEach(() => {
  mockSceneBase = { createNode: jest.fn(() => 5), setShaderOverrides: jest.fn(() => true) };
});
afterEach(() => {
  act(() => roots.forEach((r) => r.unmount()));
  roots = [];
});

describe("shaderOverrides scope on the web", () => {
  it("keeps a plain node's overrides on the node itself", () => {
    mount({ shaderOverrides: ["glow"] });
    expect(mockSceneBase.setShaderOverrides).toHaveBeenCalledWith(5, [7], false);
  });

  it("reaches the subtree with shaderOverridesReachChildren", () => {
    mount({ shaderOverrides: ["glow"], shaderOverridesReachChildren: true });
    expect(mockSceneBase.setShaderOverrides).toHaveBeenCalledWith(5, [7], true);
  });

  it("passes the scope to applyShaderOverride on a renderer without setShaderOverrides", () => {
    delete mockSceneBase.setShaderOverrides;
    mockSceneBase.setShaderOverrides = undefined;
    mockSceneBase.applyShaderOverride = jest.fn(() => true);
    mount({ shaderOverrides: "glow" });
    expect(mockSceneBase.applyShaderOverride).toHaveBeenCalledWith(5, 7, false);
  });
});
