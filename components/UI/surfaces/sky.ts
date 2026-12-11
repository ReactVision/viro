import { fbm, mix, rgb, type Rgb, smooth } from "./noise";
import { pngUri } from "./png";

/**
 * A daylight sky with soft clouds as an equirectangular image, for a Viro360Image (the source, not isHdr). Drawn
 * in code, once.
 */
let skyMade: { uri: string } | null = null;
export function sky() {
  if (skyMade) return skyMade;
  const w = 512;
  const h = 256;
  const px = new Uint8Array(w * h * 3);
  const [zenith, horizon, ground, cloud] = [rgb("#3F7FD0"), rgb("#BFD9F2"), rgb("#8C8F86"), rgb("#FFFFFF")];
  for (let y = 0; y < h; y++) {
    const up = 1 - (y + 0.5) / (h / 2);
    for (let x = 0; x < w; x++) {
      let c: Rgb;
      if (up > 0) {
        const puff = smooth(0.5, 0.75, fbm(x / w, y / h, 6, 3, 5, 171)) * smooth(0.02, 0.25, up) * (1 - up * 0.6);
        c = mix(mix(horizon, zenith, Math.pow(up, 0.6)), cloud, puff);
      } else c = mix(horizon, ground, smooth(0, 0.15, -up));
      px.set([c[0], c[1], c[2]], (y * w + x) * 3);
    }
  }
  return (skyMade = { uri: pngUri(w, px, h) });
}
