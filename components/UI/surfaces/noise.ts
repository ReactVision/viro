

export type Rgb = [number, number, number];
export type Texel = { h: number; c: Rgb; r: number; m?: number };

export const rgb = (c: string): Rgb => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export const fract = (t: number) => t - Math.floor(t);
export const TAU = Math.PI * 2;

export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Value noise that repeats every px cells across and py cells down, so the map tiles without a seam.
export function noise(x: number, y: number, px: number, py: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % px) + px) % px;
  const y0 = ((yi % py) + py) % py;
  const x1 = (x0 + 1) % px;
  const y1 = (y0 + 1) % py;
  const a = hash(x0, y0, seed) + (hash(x1, y0, seed) - hash(x0, y0, seed)) * sx;
  const b = hash(x0, y1, seed) + (hash(x1, y1, seed) - hash(x0, y1, seed)) * sx;
  return a + (b - a) * sy;
}

/** Octaves of noise over u, v in 0..1, starting at px by py cells. */
export function fbm(u: number, v: number, px: number, py: number, octaves: number, seed = 0): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0, f = 1; o < octaves; o++, f *= 2) {
    sum += amp * noise(u * px * f, v * py * f, px * f, py * f, seed + o);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

// The distance from u, v to the nearest line of a grid `n` cells across, in cells.
export const grid = (t: number, n: number) => Math.abs(fract(t * n + 0.5) - 0.5);
