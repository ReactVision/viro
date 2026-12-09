

export type Vec = [number, number, number];

export const flat = (diffuseColor: string) => ({ lightingModel: "Constant" as const, diffuseColor, cullMode: "None" as const });
// For the project's own texture files: Metro needs each require() path written out, so the three maps are passed in.
export const pbr = (color: number, normal: number, arm: number) => ({
  lightingModel: "PBR" as const,
  diffuseTexture: color,
  normalTexture: normal,
  roughnessTexture: arm,
  metalnessTexture: arm,
  ambientOcclusionTexture: arm,
  wrapS: "Repeat" as const,
  wrapT: "Repeat" as const,
});

/** A rectangle centred on the origin with rounded corners, as ViroPolygon vertices. */
export function roundedRect(width: number, height: number, radius: number): [number, number][] {
  const r = Math.min(radius, width / 2, height * 0.45);
  const x = width / 2 - r;
  const y = height / 2 - r;
  const corners: [number, number, number][] = [[x, y, 0], [-x, y, 90], [-x, -y, 180], [x, -y, 270]];
  const points: [number, number][] = [];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= 8; i++) {
      const a = ((start + (90 * i) / 8) * Math.PI) / 180;
      points.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return points;
}
