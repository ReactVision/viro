/**
 * Web dragging (rays from the published camera view) and the collision router
 * that gives each body its own collisions by viroTag.
 */
import type { ViroCollision, ViroSceneApi } from "@reactvision/viro-web-renderer";
import { addCollisionListener, registerCollisionBody } from "../components/Web/viroCollisions";
import {
  cameraView,
  defaultCameraView,
  dragFollower,
  activateSceneCamera,
  parentSpace,
  authoredParentSpace,
  rayAt,
  releaseVelocity,
  screenPointOf,
  sessionCameraView,
  setCameraView,
  type CameraView,
  type Vec3,
} from "../components/Web/viroDrag";
import { quatFromEulerDegrees, rotateByQuaternion } from "../components/Web/viroMath";
import { dragSurfaceFromAnchor } from "../components/Studio/domain/dragConfiguration";

const element = { getBoundingClientRect: () => ({ left: 10, top: 20 }) } as unknown as HTMLElement;
const view: CameraView = { position: [0, 0, 0], orientation: [0, 0, 0, 1], fx: 100, fy: 100, cx: 50, cy: 50, element };
const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 5));

describe("web dragging", () => {
  it("casts the centre pixel down -Z and a pixel above it upward", () => {
    close(rayAt(view, 60, 70).dir, [0, 0, -1]);
    expect(rayAt(view, 60, 20).dir[1]).toBeGreaterThan(0);
  });

  it("keeps the grabbed point at its distance for FixedDistance, carrying the node with it", () => {
    const follow = dragFollower("FixedDistance", undefined, {
      ray: { origin: [0, 0, 0], dir: [0, 0, -1] },
      hit: [0, 0, -2],
      node: [0, -0.1, -2],
    })!;
    close(follow({ origin: [0, 0, 0], dir: [1, 0, 0] })!, [2, -0.1, 0]);
  });

  it("slides along dragPlane, clamped to the circle its maxDistance cuts in the plane", () => {
    const follow = dragFollower(
      "FixedToPlane",
      { planePoint: [0, -1, 0], planeNormal: [0, 1, 0], maxDistance: 3 },
      { ray: { origin: [0, 0, 0], dir: [0, -Math.SQRT1_2, -Math.SQRT1_2] }, hit: [0, -1, -1], node: [0, -1, -1] },
    )!;
    close(follow({ origin: [0, 0, 0], dir: [Math.SQRT1_2, -Math.SQRT1_2, 0] })!, [1, -1, 0]);
    close(follow({ origin: [0, 0, 0], dir: [0, -0.1, -1] })!, [0, -1, -Math.sqrt(8)]);
  });

  it("puts a node off the plane onto it, and leaves one with no planeNormal where it is", () => {
    const start = { ray: { origin: [0, 0, 0] as Vec3, dir: [0, 0, -1] as Vec3 }, hit: [0, 0, -1] as Vec3, node: [0, 0.5, -1] as Vec3 };
    const onto = dragFollower("FixedToPlane", { planePoint: [0, -1, 0], planeNormal: [0, 1, 0] }, start)!;
    close(onto({ origin: [0, 0, 0], dir: [0, -Math.SQRT1_2, -Math.SQRT1_2] })!, [0, -1, -1]);
    const still = dragFollower("FixedToPlane", { planePoint: [0, -1, 0] }, start)!;
    close(still({ origin: [0, 0, 0], dir: [1, 0, 0] })!, [0, 0.5, -1]);
  });

  it("puts a dragged point in a turned and scaled parent's own space", () => {
    // A parent at [1, 0, 0], turned 90 degrees about Y and scaled 2: its x axis points along world -Z.
    const toLocal = parentSpace([1, 0, 0], [1, 0, -2], [1, 2, 0], [3, 0, 0])!;
    close(toLocal([1, 0, -2]), [1, 0, 0]);
    close(toLocal([3, 2, 0]), [0, 1, 1]);
    expect(parentSpace([0, 0, 0], [0, 0, 0], [0, 1, 0], [0, 0, 1])).toBeNull();
  });

  it("has no follower for an unknown dragType", () => {
    expect(dragFollower("Sideways", undefined, { ray: { origin: [0, 0, 0], dir: [0, 0, -1] }, hit: [0, 0, -1], node: [0, 0, -1] })).toBeNull();
  });

  it("throws with the velocity of the last 80 ms, capped", () => {
    const frames = (n: number, ms: number, step: number) => Array.from({ length: n }, (_, i) => ({ t: i * ms, p: [i * step, 0, 0] as Vec3 }));
    close(releaseVelocity(frames(10, 16, 0.016)), [1, 0, 0]);
    // A frame every 117 ms, released 19 ms after the last: no sample but the release lies inside the window.
    const slow = frames(5, 117, 0.1);
    close(releaseVelocity([...slow, { t: 4 * 117 + 19, p: [0.4, 0, 0] }]), [(0.1 * 61) / 117 / 0.08, 0, 0]);
    // Held still for longer than the window before letting go.
    expect(releaseVelocity([...slow, { t: 4 * 117 + 117, p: [0.4, 0, 0] }, { t: 4 * 117 + 200, p: [0.4, 0, 0] }])).toEqual([0, 0, 0]);
    expect(Math.hypot(...releaseVelocity([{ t: 0, p: [0, 0, 0] }, { t: 10, p: [5, 0, 0] }]))).toBeCloseTo(10);
  });
});

describe("web drag camera views", () => {
  const sized = (w: number, h: number) =>
    ({ clientWidth: w, clientHeight: h, getBoundingClientRect: () => ({ left: 0, top: 0 }) }) as unknown as HTMLElement;

  it("finds a world point where its ray was cast", () => {
    const tilted: CameraView = { ...view, position: [1, 2, 3], orientation: [0.1, 0.3, 0, Math.sqrt(0.9)] };
    const { origin, dir } = rayAt(tilted, 37, 81);
    const at = screenPointOf(tilted, [origin[0] + dir[0] * 4, origin[1] + dir[1] * 4, origin[2] + dir[2] * 4])!;
    expect(at.x).toBeCloseTo(37, 5);
    expect(at.y).toBeCloseTo(81, 5);
    expect(screenPointOf(view, [0, 0, 1])).toBeNull();
  });

  it("gives the 3D default camera 90 degrees across the longer axis", () => {
    const wide = defaultCameraView(sized(800, 400));
    const edge = rayAt(wide, 800, 200).dir;
    expect(Math.atan2(edge[0], -edge[2])).toBeCloseTo(Math.PI / 4, 5);
  });

  it("casts the AR session's rays through the frustum its hit test uses", () => {
    const f = { l: 0.4, r: 0.6, t: 0.5, b: 0.3 };
    const quaternion: [number, number, number, number] = [0, Math.sin(0.3), 0, Math.cos(0.3)];
    const session = { frustumAt: () => f, cameraPose: { position: [0, 1, 0], quaternion } };
    const live = sessionCameraView(session as any, sized(300, 600));
    // ViroArSession.hitTest's direction at (u, v) = (0.2, 0.9).
    const expected = rotateByQuaternion(quaternion, [-f.l + 0.2 * (f.l + f.r), f.t - 0.9 * (f.t + f.b), -1]);
    const n = Math.hypot(...expected);
    close(rayAt(live, 60, 540).dir, expected.map((c) => c / n));
    close(rayAt(live, 60, 540).origin, [0, 1, 0]);
  });

  it("publishes a camera component's pose while it is the point of view", () => {
    const scene = {
      setActiveCameraNode: () => {},
      getNodeWorldTransform: () => ({ position: [1, 2, 3], rotation: [0, 90, 0], scale: [1, 1, 1] }),
    } as unknown as ViroSceneApi;
    setCameraView(scene, view);
    const release = activateSceneCamera(scene, 5);
    close(cameraView(scene)!.position, [1, 2, 3]);
    close(cameraView(scene)!.orientation, quatFromEulerDegrees([0, 90, 0]));
    release();
    release();
    expect(cameraView(scene)).toBe(view);
  });

  it("puts a drag into a wall anchor's local space", () => {
    // A wall facing +X, as the session reports it (+Y turned onto the normal), with a child scaled 2.
    const toLocal = parentSpace([2, 0, -1], [2, -2, -1], [4, 0, -1], [2, 0, 1])!;
    close(toLocal([2, 0, -1]), [0, 0, 0]);
    close(toLocal([4, 0, -1]), [0, 1, 0]);
    close(toLocal([2, 2, -1]), [-1, 0, 0]);
  });

  it("reads plane rotations the way virocore applies them", () => {
    for (const e of [[0, 0, -90], [12, -30, 47], [-80, 5, 160]]) {
      const surface = dragSurfaceFromAnchor([0, 0, 0], e as Vec3);
      close(rotateByQuaternion(quatFromEulerDegrees(e), [0, 1, 0]), surface.normal);
    }
    close(dragSurfaceFromAnchor([0, 0, 0], [0, 0, -90]).normal, [1, 0, 0]);
  });
});

describe("collision router", () => {
  function fakeScene() {
    let handler: ((c: ViroCollision) => void) | null = null;
    const scene = { setCollisionHandler: (h: typeof handler) => ((handler = h), true) } as unknown as ViroSceneApi;
    return { scene, fire: (c: ViroCollision) => handler?.(c) };
  }

  it("tells only the body that collided, naming the other by its viroTag", () => {
    const { scene, fire } = fakeScene();
    const ball = jest.fn();
    const pin = jest.fn();
    const a = registerCollisionBody(scene, () => "same", () => ball);
    const b = registerCollisionBody(scene, () => "same", () => pin);
    expect(a.key).not.toBe(b.key);
    fire({ tag: a.key, otherTag: b.key, point: [1, 2, 3], normal: [0, 1, 0] });
    expect(ball).toHaveBeenCalledWith("same", [1, 2, 3], [0, 1, 0]);
    expect(pin).not.toHaveBeenCalled();
  });

  it("gives scene listeners viroTags, and stops after unregister and unsubscribe", () => {
    const { scene, fire } = fakeScene();
    const seen: ViroCollision[] = [];
    const stop = addCollisionListener(scene, (c) => seen.push(c));
    const onHit = jest.fn();
    const a = registerCollisionBody(scene, () => "asset-a", () => onHit);
    const b = registerCollisionBody(scene, () => "asset-b", () => undefined);
    fire({ tag: a.key, otherTag: b.key, point: [0, 0, 0], normal: [0, 1, 0] });
    expect(seen[0]).toMatchObject({ tag: "asset-a", otherTag: "asset-b" });
    a.unregister();
    stop();
    fire({ tag: a.key, otherTag: b.key, point: [0, 0, 0], normal: [0, 1, 0] });
    expect(onHit).toHaveBeenCalledTimes(1);
    expect(seen).toHaveLength(1);
  });
});

describe("authoredParentSpace", () => {
  it("undoes a turned, scaled parent from its authored props", () => {
    // Parent at (1, 0, 0), turned +90 degrees about Y and scaled 2.
    const toLocal = authoredParentSpace([1, 0, 0], [{ rotation: [0, 90, 0], scale: [2, 2, 2] }]);
    // Its local +X points to world -Z, two metres per unit.
    const local = toLocal([1, 0, -2]);
    expect(local[0]).toBeCloseTo(1);
    expect(local[1]).toBeCloseTo(0);
    expect(local[2]).toBeCloseTo(0);
  });
});
