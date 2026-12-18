/**
 * Copyright © 2026 ReactVision
 *
 * ViroFlexView on the web: its background is a node of its own, so it takes the
 * light and shadow masks the FlexView is given, as the container does.
 */
let mockNextNode = 10;
let mockSceneBase: Record<string, any> = {};
const mockScene = new Proxy({} as Record<string, any>, {
  get: (_t, key: string) => {
    if (key in mockSceneBase) return mockSceneBase[key];
    return (mockSceneBase[key] = jest.fn(() => 0));
  },
});
jest.mock("../components/Web/useViroNode", () => ({ useViroNode: () => 5 }));
jest.mock("../components/Web/ViroWebContext", () => ({
  ...jest.requireActual("../components/Web/ViroWebContext"),
  useViroScene: () => mockScene,
}));
jest.mock("../components/Web/viroColor", () => ({ parseColorToRGBA: () => [1, 1, 1, 1] }));

import * as React from "react";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { ViroFlexView } from "../components/ViroFlexView.web";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  mockNextNode = 10;
  mockSceneBase = { createNode: jest.fn(() => mockNextNode++) };
});

it("gives the background node the FlexView's light and shadow masks", () => {
  let root!: TestRenderer.ReactTestRenderer;
  act(() => {
    root = TestRenderer.create(
      <ViroFlexView style={{ backgroundColor: "#fff" }} lightReceivingBitMask={2} shadowCastingBitMask={4} />,
    );
  });
  const bg = mockSceneBase.setNodeGeometry.mock.calls[0][0];
  expect(mockSceneBase.setNodeLightReceivingBitMask).toHaveBeenCalledWith(bg, 2, false);
  expect(mockSceneBase.setNodeShadowCastingBitMask).toHaveBeenCalledWith(bg, 4, false);

  act(() => {
    root.update(<ViroFlexView style={{ backgroundColor: "#fff" }} lightReceivingBitMask={8} shadowCastingBitMask={4} />);
  });
  expect(mockSceneBase.setNodeLightReceivingBitMask).toHaveBeenLastCalledWith(bg, 8, false);
  act(() => root.unmount());
});
