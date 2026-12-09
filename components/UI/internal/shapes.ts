

export type Vec = [number, number, number];

export const flat = (diffuseColor: string) => ({ lightingModel: "Constant" as const, diffuseColor, cullMode: "None" as const });
/** An untextured PBR material. The defaults suit an annotation in the world (a ring, a frame, a measuring line). */
export const lit = (diffuseColor: string, roughness = 0.4, metalness = 0.1) => ({ lightingModel: "PBR" as const, diffuseColor, roughness, metalness });
/** Takes taps and draws nothing: a floor to tap or a target larger than what it shows. Registered as "viroUIHit". */
export const hit = { lightingModel: "Constant" as const, diffuseColor: "#000000", colorWriteMask: ["None" as const], writesToDepthBuffer: false };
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

/** A disc centred on the origin, as ViroPolygon vertices. */
export function circle(radius: number, segments = 48): [number, number][] {
  return Array.from({ length: segments }, (_, i) => [radius * Math.cos((2 * Math.PI * i) / segments), radius * Math.sin((2 * Math.PI * i) / segments)]);
}

/** A ring centred on the origin, as ViroPolygon props: `<ViroPolygon {...ViroUI.ring(0.12, 0.1)} />`. */
export function ring(outer: number, inner: number, segments = 48) {
  return { vertices: circle(outer, segments), holes: [circle(inner, segments)] };
}
