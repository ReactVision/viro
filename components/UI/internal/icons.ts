

// A bar, a convex polygon of three or more corners, or a disc with an optional round hole (centre, radius, hole radius).
type Piece = { bar: [number, number, number, number] } | { tri: [number, number][] } | { round: [number, number, number, number] };
const STROKE = 0.16;
/** A bar from one point to another, as part of an icon drawn in a 1 x 1 box. */
const bar = (x1: number, y1: number, x2: number, y2: number): Piece => ({ bar: [x1, y1, x2, y2] });
const SPEAKER: Piece = { tri: [[-0.42, -0.14], [-0.2, -0.14], [-0.2, 0.14], [-0.42, 0.14]] };
const rad = (deg: number) => (deg * Math.PI) / 180;
/** Part of a circle as `n` bars, from angle `a0` to `a1` in degrees, anticlockwise from +x. */
function arcBars(cx: number, cy: number, r: number, a0: number, a1: number, n: number): Piece[] {
  return Array.from({ length: n }, (_, i) => {
    const [s, e] = [rad(a0 + ((a1 - a0) * i) / n), rad(a0 + ((a1 - a0) * (i + 1)) / n)];
    return bar(cx + r * Math.cos(s), cy + r * Math.sin(s), cx + r * Math.cos(e), cy + r * Math.sin(e));
  });
}
/** A triangle arrowhead on a circle at angle `a`, pointing along it anticlockwise (`dir` 1) or clockwise (-1). */
function arcHead(cx: number, cy: number, r: number, a: number, dir: 1 | -1): Piece {
  const [c, s] = [Math.cos(rad(a)), Math.sin(rad(a))];
  const [px, py, tx, ty] = [cx + r * c, cy + r * s, -s * dir, c * dir];
  return { tri: [[px + 0.17 * c, py + 0.17 * s], [px + 0.2 * tx, py + 0.2 * ty], [px - 0.17 * c, py - 0.17 * s]] };
}
/** The pieces turned anticlockwise about the box centre by a multiple of 90 degrees. */
function turn(pieces: Piece[], quarters: number): Piece[] {
  const t = (x: number, y: number): [number, number] => (quarters % 4 === 1 ? [-y, x] : quarters % 4 === 2 ? [-x, -y] : quarters % 4 === 3 ? [y, -x] : [x, y]);
  return pieces.map((p) => {
    if ("bar" in p) return { bar: [...t(p.bar[0], p.bar[1]), ...t(p.bar[2], p.bar[3])] as [number, number, number, number] };
    if ("tri" in p) return { tri: p.tri.map(([x, y]) => t(x, y)) };
    return { round: [...t(p.round[0], p.round[1]), p.round[2], p.round[3]] as [number, number, number, number] };
  });
}
const ARROW = [bar(-0.38, 0, 0.38, 0), bar(-0.38, 0, -0.08, 0.3), bar(-0.38, 0, -0.08, -0.3)];
// Convex pieces only, so every platform fills them the same way.
export const ICONS = {
  plus: [bar(-0.4, 0, 0.4, 0), bar(0, -0.4, 0, 0.4)],
  minus: [bar(-0.4, 0, 0.4, 0)],
  close: [bar(-0.34, -0.34, 0.34, 0.34), bar(-0.34, 0.34, 0.34, -0.34)],
  check: [bar(-0.38, 0.02, -0.1, -0.28), bar(-0.1, -0.28, 0.4, 0.3)],
  "chevron-down": [bar(-0.34, 0.16, 0, -0.18), bar(0, -0.18, 0.34, 0.16)],
  "chevron-up": [bar(-0.34, -0.16, 0, 0.18), bar(0, 0.18, 0.34, -0.16)],
  "chevron-left": [bar(0.16, -0.34, -0.18, 0), bar(-0.18, 0, 0.16, 0.34)],
  "chevron-right": [bar(-0.16, -0.34, 0.18, 0), bar(0.18, 0, -0.16, 0.34)],
  play: [{ tri: [[-0.3, -0.38], [0.38, 0], [-0.3, 0.38]] }],
  pause: [bar(-0.17, -0.38, -0.17, 0.38), bar(0.17, -0.38, 0.17, 0.38)],
  volume: [SPEAKER, { tri: [[-0.2, -0.14], [0.06, -0.38], [0.06, 0.38], [-0.2, 0.14]] }, bar(0.24, -0.16, 0.24, 0.16), bar(0.4, -0.3, 0.4, 0.3)],
  mute: [SPEAKER, { tri: [[-0.2, -0.14], [0.06, -0.38], [0.06, 0.38], [-0.2, 0.14]] }, bar(0.2, -0.15, 0.42, 0.15), bar(0.2, 0.15, 0.42, -0.15)],
  "arrow-left": ARROW,
  "arrow-up": turn(ARROW, 3),
  "arrow-right": turn(ARROW, 2),
  "arrow-down": turn(ARROW, 1),
  undo: [...arcBars(0.06, -0.08, 0.28, 90, -90, 6), bar(0.06, 0.2, -0.3, 0.2), bar(-0.3, 0.2, -0.08, 0.42), bar(-0.3, 0.2, -0.08, -0.02), bar(0.06, -0.36, -0.2, -0.36)],
  refresh: [...arcBars(0, 0, 0.3, 50, 330, 8), arcHead(0, 0, 0.3, 50, -1)],
  settings: [{ round: [0, 0, 0.27, 0.12] }, ...[0, 45, 90, 135, 180, 225, 270, 315].map((a) => bar(0.3 * Math.cos(rad(a)), 0.3 * Math.sin(rad(a)), 0.38 * Math.cos(rad(a)), 0.38 * Math.sin(rad(a))))],
  info: [{ round: [0, 0, 0.46, 0.33] }, { round: [0, 0.19, 0.07, 0] }, bar(0, -0.22, 0, -0.04)],
  trash: [{ tri: [[-0.3, 0.14], [0.3, 0.14], [0.24, -0.44], [-0.24, -0.44]] }, bar(-0.38, 0.27, 0.38, 0.27), bar(-0.1, 0.42, 0.1, 0.42)],
  // A filled disc as wide as `size`: a status dot, with the success, warning or danger tone.
  dot: [{ round: [0, 0, 0.5, 0] }],
} satisfies Record<string, Piece[]>;
export type ViroUIIconName = keyof typeof ICONS;

const ROUND_SEGMENTS = 24;
const roundPoints = (cx: number, cy: number, r: number, size: number): [number, number][] =>
  Array.from({ length: ROUND_SEGMENTS }, (_, i) => [(cx + r * Math.cos((2 * Math.PI * i) / ROUND_SEGMENTS)) * size, (cy + r * Math.sin((2 * Math.PI * i) / ROUND_SEGMENTS)) * size]);

export function pieceHoles(piece: Piece, size: number): [number, number][][] {
  return "round" in piece && piece.round[3] > 0 ? [roundPoints(piece.round[0], piece.round[1], piece.round[3], size)] : [];
}

export function pieceVertices(piece: Piece, size: number): [number, number][] {
  if ("tri" in piece) return piece.tri.map(([px, py]) => [px * size, py * size]);
  if ("round" in piece) return roundPoints(piece.round[0], piece.round[1], piece.round[2], size);
  const [x1, y1, x2, y2] = piece.bar;
  // Each end runs half a stroke past its point, so two bars meet without a notch.
  const length = Math.hypot(x2 - x1, y2 - y1) + STROKE;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const [cx, cy, c, s] = [(x1 + x2) / 2, (y1 + y2) / 2, Math.cos(a), Math.sin(a)];
  const corners: [number, number][] = [[-length / 2, -STROKE / 2], [length / 2, -STROKE / 2], [length / 2, STROKE / 2], [-length / 2, STROKE / 2]];
  return corners.map(([u, v]) => [(cx + u * c - v * s) * size, (cy + u * s + v * c) * size]);
}
