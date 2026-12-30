/**
 * Copyright (c) 2024-present, Viro Media, Inc.
 * All rights reserved.
 *
 * This source code is licensed under the BSD-style license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ColorValue } from "react-native";

/**
 * Configuration for world mesh generation and physics properties.
 */
export type ViroWorldMeshConfig = {
  /**
   * Sample every Nth pixel from the depth image.
   * Lower values = more detail but higher cost.
   * @default 4
   */
  stride?: number;

  /**
   * Minimum confidence threshold for depth samples (0.0-1.0).
   *
   * **iOS:** samples below this are excluded from the mesh.
   *
   * **Android: not a cutoff.** ARCore pairs its confidence image with the *raw* depth estimate,
   * while the depth used for the mesh is the dense, smoothed one, which has no confidence image
   * of its own — ARCore has already filled its gaps, so a pixel is either valid or zero. Applying
   * the raw image's confidence as a cutoff discarded most of a well-lit wall at this default. The
   * value is kept as a per-sample weight for fusion instead, where it still carries signal.
   *
   * @default 0.3
   */
  minConfidence?: number;

  /**
   * Maximum depth distance in meters.
   * Samples beyond this distance are excluded from the mesh.
   * @default 5.0
   */
  maxDepth?: number;

  /**
   * Minimum time between mesh updates in milliseconds.
   * @default 100
   */
  updateIntervalMs?: number;

  /**
   * Time to keep the mesh after depth data is lost, in milliseconds.
   * After this time, the mesh is marked as stale.
   * @default 500
   */
  meshPersistenceMs?: number;

  /**
   * Friction coefficient for the physics surface (0.0-1.0).
   * Higher values = more friction.
   * @default 0.5
   */
  friction?: number;

  /**
   * Restitution (bounciness) of the physics surface (0.0-1.0).
   * 0 = no bounce, 1 = full bounce.
   * @default 0.3
   */
  restitution?: number;

  /**
   * Tag used to identify world mesh collisions in onCollision events.
   * @default "world"
   */
  collisionTag?: string;

  /**
   * Enable wireframe visualization of the depth mesh.
   * Useful for debugging and understanding the collision surface.
   * @default false
   */
  debugDrawEnabled?: boolean;

  /**
   * Color of the lines `debugDrawEnabled` draws. Its alpha is ignored.
   * @default "red"
   */
  debugDrawColor?: ColorValue;

  /**
   * Fuse depth frames into a surface that persists across them, instead of rebuilding from the
   * current frame.
   *
   * Only affects the `"depth"` and `"monocular"` sources. ARKit already accumulates behind
   * `"lidar"`, and `"plane"` has nothing to average. Without this, a room scan and the snapshot
   * taken from it are whatever the camera last pointed at.
   *
   * @default true
   */
  accumulate?: boolean;

  /**
   * Voxel edge for the fused volume, in meters. Smaller keeps more detail and costs more memory.
   * Changing it once a room has been fused starts a new room at the new size. 0 keeps the current
   * value.
   * @default 0.04
   */
  voxelSize?: number;

  /**
   * Budget for the fused volume. Blocks past it are dropped least-recently-seen first, so walking
   * away from part of a room eventually forgets it rather than growing without bound. Changing it
   * once a room has been fused starts a new room. 0 keeps the current value.
   * @default 64
   */
  maxMemoryMB?: number;
};

/**
 * The data source behind a world mesh. See {@link ViroWorldMeshStats.source}.
 */
export type ViroWorldMeshSource =
  | "lidar"
  | "depth"
  | "monocular"
  | "plane"
  | "unknown";

/**
 * Statistics about the current world mesh state.
 */
export type ViroWorldMeshStats = {
  /**
   * Number of vertices in the current mesh.
   */
  vertexCount: number;

  /**
   * Number of triangles in the current mesh.
   */
  triangleCount: number;

  /**
   * Which path produced the mesh, so an app can tell a real surface from the fallback.
   *
   * - `"lidar"` — ARKit mesh anchors. ARKit accumulates them.
   * - `"depth"` — ARCore's depth camera image. Fused across frames unless
   *   `worldMeshConfig.accumulate` is off.
   * - `"monocular"` — estimated depth on a non-LiDAR iPhone. Fused the same way.
   * - `"plane"` — triangulated AR plane anchors. Flat polygons, not a scanned surface.
   */
  source?: ViroWorldMeshSource;

  /**
   * Whether the mesh covers more than the current view — fused here on the depth paths, or
   * accumulated by ARKit on `"lidar"`. `false` with a `"depth"` or `"monocular"` source means a
   * snapshot taken now holds one frame, not the room walked: check `worldMeshConfig.accumulate`.
   */
  accumulated?: boolean;

  /**
   * Average confidence of depth samples used to generate the mesh (0.0-1.0).
   */
  averageConfidence: number;

  /**
   * Timestamp of the last mesh update in milliseconds.
   */
  lastUpdateTimeMs: number;

  /**
   * True if depth data hasn't been received recently and the mesh may be outdated.
   */
  isStale: boolean;
};

/**
 * What `getWorldMeshStats()` answers.
 *
 * Poll it. The navigator's `onWorldMeshUpdated` prop looks like the way to learn this, but it
 * never fires: `VROARScene` calls its delegate on every mesh update and neither the iOS nor the
 * Android bridge forwards that call, so the event has been dead since it was added.
 *
 * `available: false` is an ordinary answer — capture off, or no AR scene mounted yet — and
 * `reason` says which, so a caller can tell "turn it on" apart from "keep looking around".
 */
export type ViroWorldMeshStatsResult =
  | ({ available: true; enabled: boolean } & ViroWorldMeshStats)
  | { available: false; enabled?: boolean; reason: string };

/**
 * Event fired when the world mesh is updated.
 */
export type ViroWorldMeshUpdatedEvent = {
  /**
   * Current mesh statistics.
   */
  stats: ViroWorldMeshStats;
};
