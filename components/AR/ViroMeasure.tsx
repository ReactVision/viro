/**
 * Copyright © 2026 ReactVision. All rights reserved.
 */
import * as React from "react";
import { ViroMaterials } from "../Material/ViroMaterials";
import { ViroARHitTestResult } from "../Types/ViroEvents";
import { Viro3DPoint } from "../Types/ViroUtils";
import { ViroNode } from "../ViroNode";
import { ViroPolyline } from "../ViroPolyline";
import { ViroSphere } from "../ViroSphere";
import { ViroText } from "../ViroText";
import {
  formatDistance,
  measurePoints,
  pickMeasureHit,
  ViroMeasurement,
  ViroMeasureUnits,
} from "./ViroMeasureMath";

/** What ViroMeasure needs of the ViroARScene it is in. */
export type ViroMeasureScene = {
  performARHitTestWithPoint: (x: number, y: number) => Promise<any>;
  performARHitTestWithRay: (ray: any) => Promise<any>;
  getCameraOrientationAsync: () => Promise<{ position: number[]; forward: number[] }>;
};

export type ViroMeasureProps = {
  /** The ref of the ViroARScene this is a child of: its hit tests find the surfaces. */
  scene: React.RefObject<ViroMeasureScene | null>;
  /** Default "metric": centimeters under a meter, meters from there. */
  units?: ViroMeasureUnits;
  /** Joins the last point to the first one, from three points on. */
  closed?: boolean;
  /** The points and lines, a hex color. Default "#ffffff". */
  color?: string;
  /** The lines' thickness in meters; the points are three times as wide. Default 0.004. */
  thickness?: number;
  /** Writes each line's length over it. Default true. */
  showLabels?: boolean;
  /** The text of a label, from meters. */
  formatLabel?: (meters: number) => string;
  onChange?: (measurement: ViroMeasurement) => void;
};

type State = { points: Viro3DPoint[] };

/**
 * Measures real things in AR: points on the surfaces the device sees, the lines that join
 * them and their lengths. Call `addPoint()` through its ref, from a button or a tap.
 *
 * ```tsx
 * <ViroARScene ref={scene}>
 *   <ViroMeasure ref={measure} scene={scene} onChange={(m) => setTotal(m.total)} />
 * </ViroARScene>
 *
 * await measure.current?.addPoint();
 * ```
 *
 * It is as exact as the device's idea of the surface: best with LiDAR or on a detected
 * plane, and a few centimeters off on a feature point.
 */
export class ViroMeasure extends React.Component<ViroMeasureProps, State> {
  state: State = { points: [] };
  // The points now: setState settles later than two quick taps.
  _points: Viro3DPoint[] = [];

  /**
   * Adds the point of the surface at (x, y) of the view, or at its center without them.
   * Resolves the point in the world, or null when there is no surface there.
   */
  addPoint = async (x?: number, y?: number): Promise<Viro3DPoint | null> => {
    const scene = this.props.scene.current;
    if (!scene) return null;
    const { position, forward } = await scene.getCameraOrientationAsync();
    const results: ViroARHitTestResult[] =
      x === undefined || y === undefined
        ? await scene.performARHitTestWithRay(forward)
        : await scene.performARHitTestWithPoint(x, y);
    const point = pickMeasureHit(results, [position[0], position[1], position[2]]);
    if (point) this._set([...this._points, point]);
    return point;
  };

  /** Takes the last point away. */
  undo = () => {
    if (this._points.length) this._set(this._points.slice(0, -1));
  };

  clear = () => {
    if (this._points.length) this._set([]);
  };

  /** The points, the length of each line and their total, in meters. */
  getMeasurement = (): ViroMeasurement => measurePoints(this._points, this.props.closed);

  _set(points: Viro3DPoint[]) {
    this._points = points;
    this.setState({ points });
    this.props.onChange?.(this.getMeasurement());
  }

  render() {
    const { points } = this.state;
    if (!points.length) return null;
    const { closed, units, color = "#ffffff", thickness = 0.004, showLabels = true } = this.props;
    const { distances } = measurePoints(points, closed);
    const label = this.props.formatLabel ?? ((m: number) => formatDistance(m, units));
    const material = measureMaterial(color);
    // Around the first point, where the scene's anchor for this node is.
    const origin = points[0];
    const local = points.map((p): Viro3DPoint => [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]]);

    return (
      <ViroNode position={origin}>
        {local.map((p, i) => (
          <ViroSphere
            key={`point-${i}`}
            position={p}
            radius={thickness * 1.5}
            widthSegmentCount={12}
            heightSegmentCount={12}
            materials={[material]}
            ignoreEventHandling
          />
        ))}
        {distances.map((meters, i) => {
          const from = local[i];
          const to = local[(i + 1) % local.length];
          return (
            <React.Fragment key={`line-${i}`}>
              <ViroPolyline points={[from, to]} thickness={thickness} materials={[material]} ignoreEventHandling />
              {showLabels && (
                <ViroText
                  text={label(meters)}
                  position={[
                    (from[0] + to[0]) / 2,
                    (from[1] + to[1]) / 2 + 0.02 + thickness,
                    (from[2] + to[2]) / 2,
                  ]}
                  transformBehaviors={["billboard"]}
                  width={0.5}
                  height={0.1}
                  scale={[0.15, 0.15, 0.15]}
                  style={{ fontSize: 24, color, textAlign: "center", textAlignVertical: "center" }}
                  ignoreEventHandling
                />
              )}
            </React.Fragment>
          );
        })}
      </ViroNode>
    );
  }
}

const made = new Set<string>();

function measureMaterial(color: string): string {
  const name = `viro_measure_${color}`;
  if (!made.has(name)) {
    made.add(name);
    ViroMaterials.createMaterials({ [name]: { diffuseColor: color, lightingModel: "Constant" } });
  }
  return name;
}
