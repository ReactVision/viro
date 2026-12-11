import { clamp01, mix, rgb, type Rgb } from "./noise";
import { pngUri } from "./png";

// Each sprite is its coverage at a point of a 128-unit square.
const SPRITES = {
  "soft-dot": (x: number, y: number) => {
    const t = Math.hypot(x - 64, y - 64) / 64;
    return t >= 1 ? 0 : t < 0.45 ? mix1(1, 0.55, t / 0.45) : mix1(0.55, 0, (t - 0.45) / 0.55);
  },
  spark: (x: number, y: number) => {
    if (Math.hypot((x - 64) / 4, (y - 64) / 40) <= 1) return 1;
    return clamp01(1 - Math.hypot((x - 64) / 10, (y - 64) / 60));
  },
  star: (x: number, y: number) => (inPolygon(STAR, x, y) ? 1 : 0),
  ring: (x: number, y: number) => {
    const d = Math.hypot(x - 64, y - 64);
    return d >= 48 && d <= 56 ? 1 : 0;
  },
  confetti: (x: number, y: number) => {
    const qx = Math.abs(x - 64) - 20;
    const qy = Math.abs(y - 64) - 38;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) <= 4 ? 1 : 0;
  },
};

export type ViroUISpriteName = keyof typeof SPRITES;

const STAR = [64, 6, 80, 46, 122, 48, 89, 74, 101, 116, 64, 92, 27, 116, 39, 74, 6, 48, 48, 46];
const mix1 = (a: number, b: number, t: number) => a + (b - a) * t;

function inPolygon(p: number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [p[i]!, p[i + 1]!, p[j]!, p[j + 1]!];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const SPRITE_SIZE = 64;
const SUB = 4;

const made = new Map<string, { uri: string }>();
const once = (key: string, draw: () => string) => {
  let m = made.get(key);
  if (!m) made.set(key, (m = { uri: draw() }));
  return m;
};

/**
 * A white particle sprite on a transparent background, for a ViroParticleEmitter's image source: colour it with
 * the emitter's particleAppearance. Drawn in code, once per name.
 */
export function sprite(name: ViroUISpriteName) {
  return once(`sprite:${name}`, () => {
    const cover = SPRITES[name];
    const n = SPRITE_SIZE;
    const px = new Uint8Array(n * n * 4).fill(255);
    const unit = 128 / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let a = 0;
        for (let sy = 0; sy < SUB; sy++)
          for (let sx = 0; sx < SUB; sx++) a += cover((x + (sx + 0.5) / SUB) * unit, (y + (sy + 0.5) / SUB) * unit);
        px[(y * n + x) * 4 + 3] = Math.round((a / (SUB * SUB)) * 255);
      }
    }
    return pngUri(n, px, n, 4);
  });
}

// Saturn's bands from pole to pole: pale gold stripes, darker towards the poles.
const BANDS: [number, string][] = [
  [0, "#8a7a5c"], [0.06, "#a8946a"], [0.14, "#c9b48a"], [0.22, "#b49d72"], [0.3, "#ddc9a0"],
  [0.38, "#cdb68a"], [0.44, "#e6d4ad"], [0.5, "#e9d8b2"], [0.56, "#e4d1a8"], [0.62, "#cbb388"],
  [0.7, "#dcc79c"], [0.78, "#b39c70"], [0.86, "#c6b087"], [0.94, "#a48f66"], [1, "#867659"],
];
// The rings by radius as a fraction of the image's half width: inner, outer, colour, opacity.
const RINGS: [number, number, string, number][] = [
  [0.47, 0.53, "#7d705a", 0.35], [0.53, 0.66, "#cbb994", 0.85], [0.66, 0.69, "#2a2620", 0.1],
  [0.69, 0.86, "#e2d2ae", 0.95], [0.86, 0.885, "#2a2620", 0.08], [0.885, 0.97, "#bfae8a", 0.7],
];

function saturn(): string {
  const w = 8;
  const h = 256;
  const stops = BANDS.map(([at, c]) => [at, rgb(c)] as const);
  const px = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const i = Math.max(1, stops.findIndex(([at]) => at >= v));
    const [a, ca] = stops[i - 1]!;
    const [b, cb] = stops[i]!;
    const c = mix(ca, cb, (v - a) / (b - a));
    for (let x = 0; x < w; x++) px.set([c[0], c[1], c[2]], (y * w + x) * 3);
  }
  return pngUri(w, px, h);
}

function saturnRings(): string {
  const n = 256;
  const r = n / 2;
  const rings = RINGS.map(([a, b, c, o]) => [a, b, rgb(c), o] as const);
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const t = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
      let alpha = 0;
      const c: Rgb = [0, 0, 0];
      for (const [a, b, rc, o] of rings) {
        const k = clamp01((t - a) * r + 0.5) * clamp01((b - t) * r + 0.5) * o;
        alpha += k;
        for (let j = 0; j < 3; j++) c[j] += rc[j]! * k;
      }
      if (alpha > 0) px.set([c[0] / alpha, c[1] / alpha, c[2] / alpha, Math.min(1, alpha) * 255], (y * n + x) * 4);
    }
  }
  return pngUri(n, px, n, 4);
}

const PLANETS = { saturn, "saturn-rings": saturnRings };
export type ViroUIPlanetName = keyof typeof PLANETS;

/**
 * A planet texture drawn in code: "saturn" is an equirectangular map for a ViroSphere's diffuseTexture, and
 * "saturn-rings" the rings seen from above, with a transparent centre and gaps, for a flat quad.
 */
export function planet(name: ViroUIPlanetName) {
  return once(`planet:${name}`, PLANETS[name]);
}
