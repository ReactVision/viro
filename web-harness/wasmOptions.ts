/**
 * WASM asset-loading options for the harness's Vite bundler (see
 * @reactvision/viro-web-renderer's README on why importGlue/locateFile are
 * needed under bundlers that rewrite import.meta.url). Without them the
 * renderer resolves the WASM at a root-relative `/wasm/viro-web.js`, which
 * 404s against a hashed build.
 */
import glueUrl from "./wasm/viro-web.js?url";
import wasmUrl from "./wasm/viro-web.wasm?url";
import dataUrl from "./wasm/viro-web.data?url";

// The faces text fetches on demand, as asset URLs like the wasm's, so they
// resolve wherever the wasm does (a page served from another origin included).
const faceUrls = import.meta.glob("./wasm/Roboto-*.ttf", { query: "?url", import: "default", eager: true }) as Record<string, string>;

export const webRendererOptions = {
  importGlue: () => import(/* @vite-ignore */ glueUrl),
  locateFile: (path: string) => {
    if (path.endsWith(".wasm")) return wasmUrl;
    if (path.endsWith(".data")) return dataUrl;
    return faceUrls[`./wasm/${path}`] ?? path;
  },
};
