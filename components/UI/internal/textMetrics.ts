import { TEXT_SCALE, TEXT_W } from "../ViroUIConstants";

// Viro cannot measure text, so a line's length is estimated from glyph widths in ems (Roboto's, near enough for
// other sans-serif fonts). A text unit holds EM x fontSize ems, measured from Viro Live's pictures.
export const EM = 0.0099;
export const BOLD_W = 1.04;
const glyphEms = (c: string) =>
  c === " " ? 0.25 : "ijl.,:;'!|".includes(c) ? 0.24 : "frtI()-\"/".includes(c) ? 0.33 : "mwMW%@".includes(c) ? 0.85 : c !== c.toLowerCase() ? 0.65 : 0.54;
export const ems = (s: string) => [...s].reduce((sum, c) => sum + glyphEms(c), 0);

/** The lines `text` wraps to in a box `width` metres wide, breaking at spaces and at "\n". An estimate. */
export function linesFor(text: string, width = TEXT_W, fontSize = 48, bold = false): number {
  const box = width / TEXT_SCALE / (fontSize * EM * (bold ? BOLD_W : 1));
  // No glyph fits a box under 0.24 em (float subtraction in a parent can leave a width like 1e-16), and NaN
  // or a width of 0 or less has no line count at all.
  if (!(box >= 0.24)) return text.split("\n").length;
  let lines = 0;
  for (const paragraph of text.split("\n")) {
    lines++;
    let used = 0;
    for (const word of paragraph.split(" ")) {
      const w = ems(word);
      if (used > 0 && used + 0.25 + w <= box) used += 0.25 + w;
      else {
        if (used > 0) lines++;
        used = w;
      }
      // A word longer than a line is broken inside it.
      if (used > box) {
        const extra = Math.ceil(used / box) - 1;
        lines += extra;
        used -= extra * box;
      }
    }
  }
  return lines;
}
