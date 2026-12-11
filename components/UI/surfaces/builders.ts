import { clamp01, fbm, fract, grid, hash, mix, noise, rgb, smooth, TAU, type Texel } from "./noise";

// Straight grain running across u: growth lines `rings` to a tile, gently bent, over fine fibres.
export function wood(light: string, dark: string, rings: number, seed: number, rough = 0.6) {
  const [l, d] = [rgb(light), rgb(dark)];
  return (u: number, v: number): Texel => {
    const bend = fbm(u, v, 2, 2, 3, seed) * 1.2;
    const ring = Math.sin((v * rings + bend) * TAU) * 0.5 + 0.5;
    const fibre = noise(u * 6, v * 200, 6, 200, seed + 9);
    const streak = fbm(u, v, 3, 24, 3, seed + 5);
    const grain = clamp01(ring * ring * 0.3 + fibre * 0.3 + streak * 0.45 - 0.05);
    return { h: 0.65 - grain * 0.3, c: mix(l, d, grain), r: rough + grain * 0.1 };
  };
}

export function speckle(base: string, alt: string, scale: number, octaves: number, contrast: number, rough: number, seed: number) {
  const [a, b] = [rgb(base), rgb(alt)];
  return (u: number, v: number): Texel => {
    const n = fbm(u, v, scale, scale, octaves, seed);
    const t = clamp01((n - 0.5) * contrast + 0.5);
    return { h: n, c: mix(a, b, t), r: rough };
  };
}

export function brushed(color: string, metal: number, rough: number, seed: number) {
  const c = rgb(color);
  return (u: number, v: number): Texel => {
    const n = noise(u * 3, v * 220, 3, 220, seed) * 0.6 + fbm(u, v, 4, 4, 3, seed + 3) * 0.4;
    return { h: 0.5 + (n - 0.5) * 0.2, c: mix(c, [c[0] * 0.9, c[1] * 0.9, c[2] * 0.9], n), r: rough + (n - 0.5) * 0.1, m: metal };
  };
}

// Rows of bricks or tiles, each a slightly different shade, with mortar between.
export function bond(rows: number, cols: number, stagger: boolean, joint: number, face: [string, string], mortar: string, rough: [number, number], seed: number) {
  const [f0, f1, mo] = [rgb(face[0]), rgb(face[1]), rgb(mortar)];
  return (u: number, v: number): Texel => {
    const row = Math.floor(v * rows);
    const shifted = stagger && row % 2 ? u + 0.5 / cols : u;
    const col = Math.floor(fract(shifted) * cols);
    const edge = Math.min(grid(shifted, cols) / cols, grid(v, rows) / rows);
    const inJoint = 1 - smooth(joint * 0.5, joint, edge);
    const shade = hash(col, row, seed);
    const n = fbm(u, v, 16, 16, 4, seed + 1);
    const c = mix(mix(f0, f1, shade * 0.7 + n * 0.3), mo, inJoint);
    return { h: (1 - inJoint) * (0.7 + n * 0.3), c, r: rough[0] + (rough[1] - rough[0]) * inJoint };
  };
}
