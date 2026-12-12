import React from "react";
import { ViroAmbientLight } from "../../ViroAmbientLight";
import { ViroDirectionalLight } from "../../ViroDirectionalLight";
import { type Vec } from "../internal/shapes";

const FLOOR_KEY: Vec = [0.6, -1, 0.4];
const WALL_KEY: Vec = [0.3, -0.8, -0.6];

export type ViroUILightRigProps = {
  shadowsAt?: Vec; wall?: boolean; direction?: Vec; brightness?: number; color?: string; shadowSize?: number; shadowOpacity?: number;
};

/**
 * Ambient, key and fill lights. `shadowsAt` is the point the content sits around: the key casts shadows
 * from a box `shadowSize` metres across, 3 m back up the light from it. Leave it out when there is nothing in
 * the world to shadow. `wall` aims the key into content standing on a wall instead of down at the floor;
 * `direction` aims it anywhere. `brightness` scales all three lights (0.4 for a night scene) and `color` tints them.
 */
export function ViroUILightRig({ shadowsAt, wall = false, direction, brightness = 1, color = "#FFFFFF", shadowSize = 4, shadowOpacity = 0.7 }: ViroUILightRigProps) {
  const key = direction ?? (wall ? WALL_KEY : FLOOR_KEY);
  const length = Math.hypot(...key);
  const from = shadowsAt && (shadowsAt.map((v, i) => v - (3 * key[i]!) / length) as Vec);
  return (
    <>
      <ViroAmbientLight color={color} intensity={250 * brightness} />
      {from ? (
        <ViroDirectionalLight color={color} direction={key} intensity={900 * brightness} castsShadow
          shadowOrthographicPosition={from} shadowOrthographicSize={shadowSize} shadowMapSize={2048} shadowNearZ={0.5} shadowFarZ={8}
          shadowOpacity={shadowOpacity} />
      ) : (
        <ViroDirectionalLight color={color} direction={key} intensity={900 * brightness} />
      )}
      <ViroDirectionalLight color={color} direction={[-0.4, -0.5, -1]} intensity={300 * brightness} />
    </>
  );
}
