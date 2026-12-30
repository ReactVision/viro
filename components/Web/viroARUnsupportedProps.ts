/**
 * ViroARSceneNavigator props the web drops: the browser gives no depth, room
 * mesh or segmentation. A prop that only tunes one of these (worldMeshConfig,
 * semanticConfidenceThreshold, preferMonocularDepth and monocularDepth*) is
 * left to the warning for the feature it tunes, since it does nothing on its
 * own on native either. multisamplingEnabled is not here: the web renderer
 * always antialiases.
 */
import { warnUnsupported } from "../Utilities/ViroUnsupported";

const DROPPED: { prop: string; asked: (value: unknown) => boolean; why: string }[] = [
  {
    prop: "occlusionMode",
    asked: (v) => v === "depthBased" || v === "peopleOnly",
    why: "Browsers give no depth or people mask, so nothing real hides the scene's content.",
  },
  { prop: "depthEnabled", asked: (v) => v === true, why: "Browsers give no depth, so hit tests return no DepthPoint." },
  { prop: "depthCaptureEnabled", asked: (v) => v === true, why: "Browsers give no depth to record." },
  { prop: "depthDebugEnabled", asked: (v) => v === true, why: "Browsers give no depth to show." },
  { prop: "worldMeshEnabled", asked: (v) => v === true, why: "There is no mesh of the room, so physics bodies do not collide with it." },
  { prop: "semanticDebugEnabled", asked: (v) => v === true, why: "The camera image is not segmented." },
  {
    prop: "numberOfTrackedImages",
    asked: (v) => typeof v === "number" && v > 0,
    why: "A live camera finds no images there, and a virtualCamera preview shows every ViroARImageMarker.",
  },
  { prop: "bodyTrackingEnabled", asked: (v) => v === true, why: "Bodies are not tracked, so onBodyTracking is not called." },
  {
    prop: "frontCameraEnabled",
    asked: (v) => v === true,
    why: 'There is no face tracking. For the front camera\'s picture alone, set arOptions={{ facingMode: "user" }}.',
  },
];

/** Warns, once per prop and value, about each feature `props` turns on that the web cannot give. */
export function warnUnsupportedARProps(props: Record<string, unknown>): void {
  for (const { prop, asked, why } of DROPPED) {
    const value = props[prop];
    if (!asked(value)) continue;
    const written = value === true ? prop : typeof value === "string" ? `${prop}="${value}"` : `${prop}={${value}}`;
    warnUnsupported(`ViroARSceneNavigator ${written}`, "the web", why);
  }
}
