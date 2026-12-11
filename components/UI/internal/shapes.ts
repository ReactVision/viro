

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

/** The sides and back of a rounded card `depth` thick behind z 0, as ViroGeometry props, with normals for smooth corners. */
// The outline of roundedRect, each point with its outward normal.
function rim(width: number, height: number, radius: number): [number, number, number, number][] {
  const r = Math.min(radius, width / 2, height * 0.45);
  const [x, y] = [width / 2 - r, height / 2 - r];
  const points: [number, number, number, number][] = [];
  for (const [cx, cy, start] of [[x, y, 0], [-x, y, 90], [-x, -y, 180], [x, -y, 270]] as const) {
    for (let i = 0; i <= 8; i++) {
      const a = ((start + (90 * i) / 8) * Math.PI) / 180;
      points.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]);
    }
  }
  return points;
}

export function slab(width: number, height: number, radius: number, depth: number) {
  const outline = rim(width, height, radius);
  const n = outline.length;
  const vertices: Vec[] = [];
  const normals: Vec[] = [];
  const texcoords: [number, number][] = [];
  const indices: number[] = [];
  outline.forEach(([px, py, nx, ny], i) => {
    vertices.push([px, py, 0], [px, py, -depth]);
    normals.push([nx, ny, 0], [nx, ny, 0]);
    texcoords.push([i / n, 0], [i / n, 1]);
    const [a, b] = [2 * i, 2 * ((i + 1) % n)];
    indices.push(a, a + 1, b + 1, a, b + 1, b);
  });
  const back = vertices.length;
  vertices.push([0, 0, -depth]);
  normals.push([0, 0, -1]);
  texcoords.push([0.5, 0.5]);
  outline.forEach(([px, py], i) => {
    vertices.push([px, py, -depth]);
    normals.push([0, 0, -1]);
    texcoords.push([0.5 + px / width, 0.5 + py / height]);
    indices.push(back, back + 1 + ((i + 1) % n), back + 1 + i);
  });
  return { vertices, normals, texcoords, triangleIndices: [indices] };
}

/**
 * A soft shadow the shape of a rounded card, as ViroGeometry props: solid under the card, fading out over `blur`
 * past its edge. Texture u runs 0 (solid) to 1 (clear), for the "viroUIShadow" gradient.
 */
export function softShadow(width: number, height: number, radius: number, blur: number) {
  const outline = rim(width, height, radius);
  const n = outline.length;
  const vertices: Vec[] = [[0, 0, 0]];
  const texcoords: [number, number][] = [[0, 0.5]];
  const indices: number[] = [];
  outline.forEach(([px, py, nx, ny], i) => {
    vertices.push([px, py, 0], [px + blur * nx, py + blur * ny, 0]);
    texcoords.push([0, 0.5], [1, 0.5]);
    const [a, b] = [1 + 2 * i, 1 + 2 * ((i + 1) % n)];
    indices.push(0, a, b, a, a + 1, b + 1, a, b + 1, b);
  });
  return { vertices, normals: vertices.map((): Vec => [0, 0, 1]), texcoords, triangleIndices: [indices] };
}

/** A disc centred on the origin, as ViroPolygon vertices. */
export function circle(radius: number, segments = 48): [number, number][] {
  return Array.from({ length: segments }, (_, i) => [radius * Math.cos((2 * Math.PI * i) / segments), radius * Math.sin((2 * Math.PI * i) / segments)]);
}

/** A ring centred on the origin, as ViroPolygon props: `<ViroPolygon {...ViroUI.ring(0.12, 0.1)} />`. */
export function ring(outer: number, inner: number, segments = 48) {
  return { vertices: circle(outer, segments), holes: [circle(inner, segments)] };
}

/**
 * An L-shaped band `thickness` wide that follows a rounded corner of `radius`, `offset` outside it, with arms `arm`
 * long down the right edge and along the top edge. The corner's arc is centred on the origin, so the band hugs the
 * top-right corner of a roundedRect whose arc centre is moved to the origin; mirror x or y for the other corners.
 */
export function cornerBand(radius: number, offset: number, thickness: number, arm: number): [number, number][] {
  const inner = radius + offset;
  const outer = inner + thickness;
  const arc = (r: number, from: number, to: number) =>
    Array.from({ length: 9 }, (_, i): [number, number] => {
      const a = ((from + ((to - from) * i) / 8) * Math.PI) / 180;
      return [r * Math.cos(a), r * Math.sin(a)];
    });
  return [[inner, -arm], [outer, -arm], ...arc(outer, 0, 90), [-arm, outer], [-arm, inner], ...arc(inner, 90, 0)];
}
