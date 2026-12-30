/**
 * ViroMeasure: the hit a point goes to, the lengths and their labels, and what it draws.
 */
jest.mock("../components/ViroNode", () => ({ ViroNode: "ViroNode" }));
jest.mock("../components/ViroPolyline", () => ({ ViroPolyline: "ViroPolyline" }));
jest.mock("../components/ViroSphere", () => ({ ViroSphere: "ViroSphere" }));
jest.mock("../components/ViroText", () => ({ ViroText: "ViroText" }));
jest.mock("../components/Material/ViroMaterials", () => ({ ViroMaterials: { createMaterials: jest.fn() } }));

import * as React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { ViroMeasure } from "../components/AR/ViroMeasure";
import { formatDistance, measurePoints, pickMeasureHit } from "../components/AR/ViroMeasureMath";

const hit = (type: string, position: [number, number, number]) => ({ type, transform: { position } }) as any;

describe("the numbers", () => {
  it("adds up an open and a closed shape", () => {
    const square: [number, number, number][] = [[0, 0, 0], [3, 0, 0], [3, 0, 4]];
    expect(measurePoints(square)).toMatchObject({ distances: [3, 4], total: 7 });
    expect(measurePoints(square, true)).toMatchObject({ distances: [3, 4, 5], total: 12 });
    expect(measurePoints(square.slice(0, 2), true).distances).toEqual([3]);
    expect(measurePoints([])).toEqual({ points: [], distances: [], total: 0 });
  });

  it("writes lengths", () => {
    expect(formatDistance(0.852)).toBe("85.2 cm");
    expect(formatDistance(0.99996)).toBe("1.00 m");
    expect(formatDistance(1.316)).toBe("1.32 m");
    expect(formatDistance(0.1905, "imperial")).toBe("7.5 in");
    expect(formatDistance(1.27, "imperial")).toBe("4′ 2.0″");
    // rounding does not leave 12 inches in the second part
    expect(formatDistance(0.6095, "imperial")).toBe("2′ 0.0″");
  });

  it("goes to the nearest real surface before any guess", () => {
    const camera: [number, number, number] = [0, 0, 0];
    expect(pickMeasureHit([hit("FeaturePoint", [0, 0, -1]), hit("ExistingPlaneUsingExtent", [0, 0, -3]), hit("DepthPoint", [0, 0, -2])], camera)).toEqual([0, 0, -2]);
    expect(pickMeasureHit([hit("EstimatedHorizontalPlane", [0, 0, -4]), hit("FeaturePoint", [0, 0, -1])], camera)).toEqual([0, 0, -1]);
    expect(pickMeasureHit([], camera)).toBeNull();
  });
});

describe("the component", () => {
  const next: any[] = [];
  const scene = {
    current: {
      getCameraOrientationAsync: jest.fn(async () => ({ position: [0, 0, 0], forward: [0, 0, -1] })),
      performARHitTestWithRay: jest.fn(async () => next.shift()),
      performARHitTestWithPoint: jest.fn(async () => next.shift()),
    },
  };

  it("adds, draws and takes away points", async () => {
    const ref = React.createRef<ViroMeasure>();
    const onChange = jest.fn();
    let root!: TestRenderer.ReactTestRenderer;
    act(() => {
      root = TestRenderer.create(<ViroMeasure ref={ref} scene={scene} onChange={onChange} />);
    });
    expect(root.toJSON()).toBeNull();

    next.push([hit("DepthPoint", [1, 0, -2])], [hit("DepthPoint", [1.5, 0, -2])], []);
    await act(async () => {
      expect(await ref.current!.addPoint()).toEqual([1, 0, -2]);
      expect(await ref.current!.addPoint(10, 20)).toEqual([1.5, 0, -2]);
      expect(await ref.current!.addPoint()).toBeNull();
    });
    expect(scene.current.performARHitTestWithRay).toHaveBeenCalledWith([0, 0, -1]);
    expect(scene.current.performARHitTestWithPoint).toHaveBeenCalledWith(10, 20);
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(ref.current!.getMeasurement().total).toBeCloseTo(0.5);
    expect(root.root.findByType("ViroNode" as any).props.position).toEqual([1, 0, -2]);
    expect(root.root.findAllByType("ViroSphere" as any)).toHaveLength(2);
    expect(root.root.findByType("ViroPolyline" as any).props.points).toEqual([[0, 0, 0], [0.5, 0, 0]]);
    expect(root.root.findByType("ViroText" as any).props.text).toBe("50.0 cm");

    act(() => ref.current!.undo());
    expect(root.root.findAllByType("ViroText" as any)).toHaveLength(0);
    act(() => ref.current!.clear());
    expect(root.toJSON()).toBeNull();
    act(() => ref.current!.clear());
    expect(onChange).toHaveBeenCalledTimes(4);
    act(() => root.unmount());
  });
});
