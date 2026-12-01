import { ViroPhysicsBodyType, type ViroHandle, type ViroSceneApi } from "@reactvision/viro-web-renderer";

type Vec3 = [number, number, number];
type Body = { type: ViroPhysicsBodyType; viroTag?: () => string | undefined; spawn: Vec3 | null };
type Watch = {
  bodies: Map<ViroHandle, Body>;
  // Apart from `bodies`: a drag re-applies the body, which must not warn again.
  warned: Set<ViroHandle>;
  timer: ReturnType<typeof setInterval> | null;
};

// Generous, so a body knocked off a table onto a floor never counts as gone.
const BELOW_LOWEST_STATIC = 5;
const WITHOUT_STATIC = -20;
const CHECK_MS = 1000;
const SPAWN_FRAMES = 60;

const watches = new WeakMap<ViroSceneApi, Watch>();

// Zero until the node is first drawn.
function drawnPosition(scene: ViroSceneApi, node: ViroHandle): Vec3 | null {
  const t = scene.getNodeWorldTransform(node);
  if (!t || t.scale.every((c) => c === 0)) return null;
  return t.position;
}

function topOf(scene: ViroSceneApi, node: ViroHandle): number | null {
  const position = drawnPosition(scene, node);
  if (!position) return null;
  const box = typeof scene.getNodeBoundingBox === "function" ? scene.getNodeBoundingBox(node) : null;
  return box && Number.isFinite(box.maxY) ? box.maxY : position[1];
}

// A falling body has dropped about 5 m by the first check, so the spawn is read
// on the first frame the body is drawn.
function sampleSpawn(scene: ViroSceneApi, watch: Watch, node: ViroHandle, body: Body): void {
  let frames = 0;
  const step = () => {
    if (watch.bodies.get(node) !== body) return;
    const at = drawnPosition(scene, node);
    // A node under an anchor (a plane selector's content) reads the origin until the anchor's transform reaches it.
    if (at && at.some((c) => c !== 0)) {
      body.spawn = at;
      return;
    }
    if (++frames < SPAWN_FRAMES && typeof requestAnimationFrame === "function") requestAnimationFrame(step);
    else body.spawn = at;
  };
  step();
}

const fmt = (v: Vec3) => `[${v.map((c) => c.toFixed(2)).join(", ")}]`;

function check(scene: ViroSceneApi, watch: Watch): void {
  let lowestTop = Infinity;
  for (const [node, body] of watch.bodies) {
    if (body.type !== ViroPhysicsBodyType.Static) continue;
    const top = topOf(scene, node);
    if (top !== null && top < lowestTop) lowestTop = top;
  }
  const hasStatic = lowestTop !== Infinity;
  const limit = hasStatic ? lowestTop - BELOW_LOWEST_STATIC : WITHOUT_STATIC;
  for (const [node, body] of watch.bodies) {
    if (body.type !== ViroPhysicsBodyType.Dynamic || watch.warned.has(node)) continue;
    const position = drawnPosition(scene, node);
    if (!position || !(position[1] < limit)) continue;
    watch.warned.add(node);
    const tag = body.viroTag?.();
    console.warn(
      `[Viro web] A Dynamic physicsBody (${tag ? `viroTag "${tag}"` : "no viroTag"}) fell to y=${position[1].toFixed(2)} m, ` +
        (hasStatic
          ? `more than ${BELOW_LOWEST_STATIC} m below the top of the lowest Static body`
          : `with no Static body in the scene to land on`) +
        `, so it has left the scene. It started at ${body.spawn ? fmt(body.spawn) : "an unknown position"}.`,
    );
  }
}

export function trackPhysicsBody(
  scene: ViroSceneApi,
  node: ViroHandle,
  type: ViroPhysicsBodyType,
  viroTag?: () => string | undefined,
): void {
  if (typeof scene.getNodeWorldTransform !== "function") return;
  let watch = watches.get(scene);
  if (!watch) watches.set(scene, (watch = { bodies: new Map(), warned: new Set(), timer: null }));
  const known = watch.bodies.get(node);
  if (known) {
    known.type = type;
    known.viroTag = viroTag;
    return;
  }
  const body: Body = { type, viroTag, spawn: null };
  watch.bodies.set(node, body);
  sampleSpawn(scene, watch, node, body);
  if (!watch.timer) {
    const w = watch;
    w.timer = setInterval(() => check(scene, w), CHECK_MS);
  }
}

export function untrackPhysicsBody(scene: ViroSceneApi, node: ViroHandle): void {
  const watch = watches.get(scene);
  if (!watch) return;
  watch.bodies.delete(node);
  if (watch.bodies.size === 0 && watch.timer) {
    clearInterval(watch.timer);
    watch.timer = null;
  }
}
