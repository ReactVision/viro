import { bond, brushed, speckle, wood } from "./builders";
import { clamp01, fbm, fract, grid, hash, mix, noise, type Rgb, rgb, smooth, TAU, type Texel } from "./noise";
import { pngUri } from "./png";

const PLANKS = [0, 1, 2, 3, 4].map((i) => wood("#9C7A55", "#5E4126", 3, i + 3));

const surfaces = <T extends Record<string, (u: number, v: number) => Texel>>(s: T) => s;

/** The surfaces, by name: what each looks like and how rough it is. Tint a pale one with a diffuseColor. */
const SURFACES = surfaces({
  oak: wood("#C9A271", "#8E6A40", 18, 1),
  "dark-wood": wood("#6A3B22", "#2F190C", 22, 2, 0.55),
  "wood-floor": (u: number, v: number): Texel => {
    const rows = PLANKS.length;
    const row = Math.floor(v * rows);
    const shift = hash(row, 0, 7);
    const plank = PLANKS[row]!(fract(u + shift), fract(v * rows) / rows);
    // Long boards: a seam along each and one butt joint, set at a different place on each board.
    const seam = 1 - smooth(0.0015, 0.005, Math.min(grid(v, rows) / rows, grid(fract(u + shift), 1)));
    const tone = 0.88 + hash(row, 1, 5) * 0.24;
    return { h: plank.h * (1 - seam * 0.8), c: mix(plank.c.map((x) => x * tone) as Rgb, [48, 33, 20], seam * 0.8), r: plank.r };
  },
  marble: (u: number, v: number): Texel => {
    const w = fbm(u, v, 3, 3, 5, 11);
    const vein = 1 - smooth(0, 0.18, Math.abs(Math.sin((u * 2 + v + w * 2.2) * TAU)));
    const fine = 1 - smooth(0, 0.08, Math.abs(Math.sin((u + v * 3 + w * 3.1) * TAU * 2)));
    const cloud = fbm(u, v, 4, 4, 4, 12);
    const t = Math.max(vein * 0.55, fine * 0.3) + cloud * 0.25;
    const joint = 1 - smooth(0.002, 0.005, Math.min(grid(u, 2), grid(v, 2)) / 2);
    return { h: 1 - joint * 0.8, c: mix(mix(rgb("#E4D9C6"), rgb("#9A8D7B"), t), rgb("#A59A8A"), joint), r: 0.2 + joint * 0.6 };
  },
  concrete: (u: number, v: number): Texel => {
    const n = fbm(u, v, 6, 6, 6, 21);
    const pit = smooth(0.82, 0.9, noise(u * 90, v * 90, 90, 90, 22));
    const stain = fbm(u, v, 3, 3, 3, 23);
    return { h: n * 0.6 + 0.4 - pit * 0.4, c: mix(mix(rgb("#9A968F"), rgb("#6E6A63"), n * 0.6 + stain * 0.4), rgb("#4E4B47"), pit), r: 0.9 };
  },
  plaster: speckle("#EAE6DE", "#D3CEC4", 8, 6, 1.4, 0.92, 31),
  brick: bond(10, 4, true, 0.01, ["#8E4430", "#5E2C1E"], "#9A938A", [0.85, 0.95], 41),
  rock: (u: number, v: number): Texel => {
    const n = 1 - Math.abs(fbm(u, v, 4, 4, 6, 51) * 2 - 1);
    const grit = noise(u * 140, v * 140, 140, 140, 52);
    const t = n * 0.6 + grit * 0.4;
    return { h: t, c: mix(rgb("#4E4943"), rgb("#8A8277"), t), r: 0.85 };
  },
  grass: (u: number, v: number): Texel => {
    const blades = noise(u * 160, v * 24, 160, 24, 61);
    const clump = fbm(u, v, 6, 6, 4, 62);
    const t = clamp01(blades * 0.7 + clump * 0.5 - 0.1);
    return { h: t, c: mix(rgb("#2E5218"), rgb("#86AB3E"), t), r: 0.9 };
  },
  sand: (u: number, v: number): Texel => {
    const ripple = Math.sin((v * 14 + fbm(u, v, 3, 3, 3, 71) * 2) * TAU) * 0.5 + 0.5;
    const grain = noise(u * 200, v * 200, 200, 200, 72);
    const t = ripple * 0.5 + grain * 0.5;
    return { h: t, c: mix(rgb("#C9B184"), rgb("#E0CDA4"), t), r: 0.95 };
  },
  linen: (u: number, v: number): Texel => {
    const threads = 96;
    const over = (Math.floor(u * threads) + Math.floor(v * threads)) % 2;
    const thread = over ? Math.sin(fract(v * threads) * Math.PI) : Math.sin(fract(u * threads) * Math.PI);
    const slub = fbm(u, v, 8, 64, 3, 81);
    const t = thread * 0.6 + slub * 0.4;
    return { h: t, c: mix(rgb("#BDB3A1"), rgb("#DCD3C4"), t), r: 0.95 };
  },
  leather: (u: number, v: number): Texel => {
    const crease = 1 - Math.abs(fbm(u, v, 10, 10, 4, 91) * 2 - 1);
    const pore = noise(u * 180, v * 180, 180, 180, 92);
    const t = crease * 0.75 + pore * 0.25;
    return { h: t, c: mix(rgb("#3F2515"), rgb("#74482A"), t), r: 0.55 + (1 - t) * 0.2 };
  },
  "ceramic-tiles": bond(4, 4, false, 0.008, ["#EFEFEC", "#E2E2DE"], "#A8A49D", [0.15, 0.9], 101),
  "plastic-white": speckle("#F4F4F4", "#E6E6E6", 6, 3, 0.6, 0.35, 111),
  "plastic-black": speckle("#1E1E1E", "#151515", 6, 3, 0.6, 0.25, 112),
  // Metalness stops at 0.4: with no lighting environment a full metal reflects nothing and reads dark.
  silver: brushed("#C8CACD", 0.4, 0.3, 121),
  gold: brushed("#E8B53A", 0.4, 0.3, 122),
  paper: (u: number, v: number): Texel => {
    const crease = 1 - Math.abs(fbm(u, v, 3, 3, 3, 131) * 2 - 1);
    const fibre = noise(u * 220, v * 60, 220, 60, 132);
    return { h: crease * 0.7 + fibre * 0.3, c: mix(rgb("#DCD8CF"), rgb("#F4F1EA"), crease * 0.6 + fibre * 0.4), r: 0.9 };
  },
  cardboard: (u: number, v: number): Texel => {
    const flute = Math.sin(v * 48 * TAU) * 0.5 + 0.5;
    const fibre = fbm(u, v, 32, 8, 4, 141);
    const t = fibre * 0.8 + flute * 0.2;
    return { h: flute * 0.3 + fibre * 0.7, c: mix(rgb("#9C7244"), rgb("#C29361"), t), r: 0.85 };
  },
  felt: speckle("#E8E8E8", "#CFCFCF", 64, 4, 1.2, 1, 151),
  "rusty-metal": (u: number, v: number): Texel => {
    const n = fbm(u, v, 5, 5, 6, 161);
    const rust = smooth(0.45, 0.6, n);
    const metal = brushed("#80848A", 0.4, 0.4, 162)(u, v);
    const flake = noise(u * 120, v * 120, 120, 120, 163);
    return { h: 0.5 + rust * (flake - 0.5) * 0.8, c: mix(metal.c, mix(rgb("#5E2C12"), rgb("#9A5527"), flake), rust), r: 0.4 + rust * 0.5, m: 0.4 * (1 - rust) };
  },
});
export type ViroUISurfaceName = keyof typeof SURFACES;

const SURFACE_SIZE = 256;
const made = new Map<ViroUISurfaceName, ReturnType<typeof makeSurface>>();

function makeSurface(name: ViroUISurfaceName) {
  const n = SURFACE_SIZE;
  const draw = SURFACES[name] as (u: number, v: number) => Texel;
  const height = new Float32Array(n * n);
  const color = new Uint8Array(n * n * 3);
  const arm = new Uint8Array(n * n * 3);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const t = draw(x / n, y / n);
      const i = y * n + x;
      height[i] = t.h;
      color.set([t.c[0], t.c[1], t.c[2]], i * 3);
      arm.set([(0.7 + 0.3 * t.h) * 255, clamp01(t.r) * 255, (t.m ?? 0) * 255], i * 3);
    }
  }
  // Normals from the height's slope, wrapping at the edges like the texture does.
  const normal = new Uint8Array(n * n * 3);
  const at = (x: number, y: number) => height[((y + n) % n) * n + ((x + n) % n)]!;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 4;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 4;
      const len = Math.hypot(dx, dy, 1);
      normal.set([(-dx / len) * 127.5 + 127.5, (dy / len) * 127.5 + 127.5, (1 / len) * 127.5 + 127.5], (y * n + x) * 3);
    }
  }
  const armUri = { uri: pngUri(n, arm) };
  return {
    lightingModel: "PBR" as const,
    diffuseTexture: { uri: pngUri(n, color) },
    normalTexture: { uri: pngUri(n, normal) },
    roughnessTexture: armUri,
    metalnessTexture: armUri,
    ambientOcclusionTexture: armUri,
    wrapS: "Repeat" as const,
    wrapT: "Repeat" as const,
  };
}

/**
 * A lit material with colour, normal and ARM maps drawn in code: wood, stone, fabric, metal, plastic, paper.
 * One copy of the texture covers a face of a box or a quad; drawn once per name, about 0.1 s each.
 */
export function surface(name: ViroUISurfaceName) {
  let m = made.get(name);
  if (!m) made.set(name, (m = makeSurface(name)));
  return m;
}
