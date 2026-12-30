/**
 * Copyright © 2026 ReactVision. All rights reserved.
 *
 * The numbers behind ViroMeasure: which hit a point goes to, the distances and their labels.
 */
import { ViroARHitTestResult } from "../Types/ViroEvents";
import { Viro3DPoint } from "../Types/ViroUtils";

export type ViroMeasureUnits = "metric" | "imperial";

export type ViroMeasurement = {
  /** The points in the world, in the order they were added. */
  points: Viro3DPoint[];
  /** The length of each line, in meters; the last one closes the shape when `closed` is set. */
  distances: number[];
  /** All the lines together, in meters. */
  total: number;
};

export function distanceBetween(a: Viro3DPoint, b: Viro3DPoint): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function measurePoints(points: Viro3DPoint[], closed = false): ViroMeasurement {
  const distances = points.slice(1).map((p, i) => distanceBetween(points[i], p));
  // Two points have one line, not one there and one back.
  if (closed && points.length > 2) distances.push(distanceBetween(points[points.length - 1], points[0]));
  return { points, distances, total: distances.reduce((sum, d) => sum + d, 0) };
}

/** "85.2 cm", "1.32 m", "7.5 in" or "4′ 2.1″". */
export function formatDistance(meters: number, units: ViroMeasureUnits = "metric"): string {
  if (units === "imperial") {
    const tenths = Math.round((meters / 0.0254) * 10);
    if (tenths < 120) return `${(tenths / 10).toFixed(1)} in`;
    return `${Math.floor(tenths / 120)}′ ${((tenths % 120) / 10).toFixed(1)}″`;
  }
  return meters < 0.9995 ? `${(meters * 100).toFixed(1)} cm` : `${meters.toFixed(2)} m`;
}

/**
 * The hit a measurement goes to: the nearest real surface (a plane where it was seen, or
 * depth), and without one the nearest of the guesses (a plane's extension, a feature point).
 */
export function pickMeasureHit(
  results: readonly Pick<ViroARHitTestResult, "type" | "transform">[] | null | undefined,
  camera: Viro3DPoint
): Viro3DPoint | null {
  if (!results?.length) return null;
  const surface = results.filter((r) => r.type === "ExistingPlaneUsingExtent" || r.type === "DepthPoint");
  let best: Viro3DPoint | null = null;
  let least = Infinity;
  for (const r of surface.length ? surface : results) {
    const p = r.transform.position;
    const d = distanceBetween(p, camera);
    if (d < least) {
      least = d;
      best = [p[0], p[1], p[2]];
    }
  }
  return best;
}
