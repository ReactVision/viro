/**
 * Copyright © 2026 ReactVision
 *
 * The free-tier watermark inside a Quest scene: drawn only for a free-tier scene once
 * the camera pose is known, low in the view and in front of the wearer.
 */
jest.mock("../components/ViroNode", () => ({
  ViroNode: ({ children }: { children?: unknown }) => children ?? null,
}));
jest.mock("../components/Studio/StudioQuestText", () => ({
  StudioQuestText: () => null,
}));

import * as React from "react";
import TestRenderer, { act } from "react-test-renderer";
import {
  questWatermarkTransform,
  StudioQuestWatermark,
  STUDIO_WATERMARK_TEXT,
} from "../components/Studio/StudioQuestWatermark";

const pose = { position: [0, 1.6, 0] as [number, number, number], forward: [0, 0, -1] as [number, number, number] };

describe("questWatermarkTransform", () => {
  it("sits in front of the wearer, below eye level, facing back", () => {
    const { position, rotation } = questWatermarkTransform(pose);
    expect(position[2]).toBeCloseTo(-1.4);
    expect(position[1]).toBeLessThan(1.6);
    expect(Math.abs(rotation[1] % 360)).toBeCloseTo(0, 5);
  });
});

describe("StudioQuestWatermark", () => {
  const texts = (el: React.ReactElement) => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(el);
    });
    return tree.root.findAll((n) => n.props.text === STUDIO_WATERMARK_TEXT);
  };

  it("shows on a free-tier scene", () => {
    expect(texts(<StudioQuestWatermark cameraPose={pose} freeTier />).length).toBeGreaterThan(0);
  });
  it("hides on a paid scene and before the first pose", () => {
    expect(texts(<StudioQuestWatermark cameraPose={pose} freeTier={false} />)).toHaveLength(0);
    expect(texts(<StudioQuestWatermark cameraPose={null} freeTier />)).toHaveLength(0);
  });
});
