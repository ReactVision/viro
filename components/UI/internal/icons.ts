

// A bar, or a convex polygon of three or more corners.
type Piece = { bar: [number, number, number, number] } | { tri: [number, number][] };
const STROKE = 0.16;
/** A bar from one point to another, as part of an icon drawn in a 1 x 1 box. */
const bar = (x1: number, y1: number, x2: number, y2: number): Piece => ({ bar: [x1, y1, x2, y2] });
const SPEAKER: Piece = { tri: [[-0.42, -0.14], [-0.2, -0.14], [-0.2, 0.14], [-0.42, 0.14]] };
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
} satisfies Record<string, Piece[]>;
export type ViroUIIconName = keyof typeof ICONS;

export function pieceVertices(piece: Piece, size: number): [number, number][] {
  if ("tri" in piece) return piece.tri.map(([px, py]) => [px * size, py * size]);
  const [x1, y1, x2, y2] = piece.bar;
  // Each end runs half a stroke past its point, so two bars meet without a notch.
  const length = Math.hypot(x2 - x1, y2 - y1) + STROKE;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const [cx, cy, c, s] = [(x1 + x2) / 2, (y1 + y2) / 2, Math.cos(a), Math.sin(a)];
  const corners: [number, number][] = [[-length / 2, -STROKE / 2], [length / 2, -STROKE / 2], [length / 2, STROKE / 2], [-length / 2, STROKE / 2]];
  return corners.map(([u, v]) => [(cx + u * c - v * s) * size, (cy + u * s + v * c) * size]);
}
