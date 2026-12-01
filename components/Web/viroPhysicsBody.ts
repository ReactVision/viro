/**
 * Translating a node's `physicsBody` prop into C API calls.
 *
 * The prop shape is whatever `Studio/domain/physicsConfig.ts` emits, which is
 * also what the native bridges take — that module is platform-agnostic domain
 * code and its rules (collider scale, inferred shapes, the instant velocity)
 * were already fought out against virocore's real behaviour. Nothing here
 * re-decides any of that; it only carries it across.
 */
import {
  ViroPhysicsBodyType,
  ViroPhysicsShapeType,
  VIRO_COMPOUND_CHILD_STRIDE,
  type ViroHandle,
  type ViroPhysicsForce,
  type ViroSceneApi,
} from "@reactvision/viro-web-renderer";
import { warnUnsupported } from "../Utilities/ViroUnsupported";
import { excerpt, warnOnce } from "./viroWarnOnce";
import { trackPhysicsBody, untrackPhysicsBody } from "./viroFallWatch";

export interface ViroPhysicsShapeProp {
  type?: string;
  params?: number[];
  children?: { type?: string; params?: number[]; position?: number[] }[];
}

export interface ViroForceProp {
  value?: number[];
  /** From the body's centre; the centre when absent. */
  position?: number[];
}

export interface ViroPhysicsBodyProp {
  type?: string;
  mass?: number;
  enabled?: boolean;
  shape?: ViroPhysicsShapeProp;
  restitution?: number;
  friction?: number;
  useGravity?: boolean;
  /** Consumed once by the next physics step; see applyPhysicsBody. */
  instantVelocity?: number[];
  /** Reasserted every frame, as native's `velocity`. */
  velocity?: number[];
  /** One force or a list, each applied on every step until it changes. */
  force?: ViroForceProp | ViroForceProp[];
  torque?: number[];
  [key: string]: unknown;
}

function bodyType(type?: string): ViroPhysicsBodyType {
  switch (String(type ?? "").toLowerCase()) {
    case "dynamic": return ViroPhysicsBodyType.Dynamic;
    case "kinematic": return ViroPhysicsBodyType.Kinematic;
    case "static": case "": return ViroPhysicsBodyType.Static;
    default:
      warnOnce(
        `physicsBody type ${String(type)}`,
        `physicsBody type ${excerpt(type)} is not Static, Dynamic or Kinematic; it is treated as Static.`,
      );
      return ViroPhysicsBodyType.Static;
  }
}

const vec3 = (a: number[] | undefined, i: number) => a?.[i] ?? 0;

const AUTO_COMPOUND = 1 as ViroPhysicsShapeType;

/**
 * The shape as the C API takes it: a type and a flat param list.
 *
 * An absent or unrecognised shape resolves to `Infer`, which is the absence of
 * a shape rather than a shape — virocore then fits one to the node's own
 * bounding box and applies its world scale, which is what the editors measure.
 * Substituting a unit box here is what used to give a 0.4 m model a 1 m collider
 * and stand it off the ground.
 */
export function resolveShape(
  shape: ViroPhysicsShapeProp | undefined,
): { type: ViroPhysicsShapeType; params: number[] } {
  const name = (shape?.type ?? "").toLowerCase();

  if (name === "box") {
    return { type: ViroPhysicsShapeType.Box, params: [...(shape?.params ?? [])] };
  }
  if (name === "sphere") {
    return { type: ViroPhysicsShapeType.Sphere, params: [shape?.params?.[0] ?? 0] };
  }
  if (name === "compound") {
    // Flattened at VIRO_COMPOUND_CHILD_STRIDE floats per part. A part's rotation
    // is dropped rather than approximated: virocore carries no slot for it, and
    // placing a rotated part unrotated is at least a shape the author can see,
    // where inventing an encoding would disagree with every other surface.
    const params: number[] = [];
    for (const child of shape?.children ?? []) {
      const isSphere = (child.type ?? "").toLowerCase() === "sphere";
      params.push(
        isSphere ? 1 : 0,
        vec3(child.params, 0),
        isSphere ? 0 : vec3(child.params, 1),
        isSphere ? 0 : vec3(child.params, 2),
        vec3(child.position, 0),
        vec3(child.position, 1),
        vec3(child.position, 2),
      );
    }
    // No parts is virocore's AutoCompound (1, which the renderer's enum lacks):
    // one part per child geometry, as native builds it. Infer is a single box
    // around the node's own geometry, and a 1 m one when it has none.
    if (params.length < VIRO_COMPOUND_CHILD_STRIDE) {
      return { type: AUTO_COMPOUND, params: [] };
    }
    return { type: ViroPhysicsShapeType.Compound, params };
  }

  return { type: ViroPhysicsShapeType.Infer, params: [] };
}

/**
 * Attach (or detach) a node's rigid body.
 *
 * `enabled: false` clears it rather than adding a disabled one: the scene-level
 * switch already decides whether the world simulates, and a body nobody drives
 * is just a collider waiting to surprise someone.
 */
export function applyPhysicsBody(
  scene: ViroSceneApi,
  node: ViroHandle,
  body: ViroPhysicsBodyProp | undefined,
  tag: string,
  // The node's viroTag, for warnings: `tag` is an internal key.
  viroTag?: () => string | undefined,
): void {
  if (!body || body.enabled === false) {
    clearPhysicsBody(scene, node);
    return;
  }

  const shape = resolveShape(body.shape);
  const type = bodyType(body.type);
  scene.setPhysicsBody(node, type, body.mass ?? 0, shape.type, shape.params, tag);
  trackPhysicsBody(scene, node, type, viroTag);
  scene.setPhysicsBodyProperties(
    node,
    body.restitution ?? 0,
    body.friction ?? 0.5,
    body.useGravity !== false,
  );

  // Instant, never constant. A constant velocity is reasserted on the rigid body
  // every frame so gravity never gets a turn and a launched object climbs for
  // ever — which is why the config sends `instantVelocity`.
  if (body.instantVelocity) {
    const v = body.instantVelocity;
    scene.setPhysicsVelocity(node, [vec3(v, 0), vec3(v, 1), vec3(v, 2)], false);
  }
  if (body.velocity) {
    const v = body.velocity;
    scene.setPhysicsVelocity(node, [vec3(v, 0), vec3(v, 1), vec3(v, 2)], true);
  }

  // After setPhysicsBody, which starts a body with no forces.
  if (body.force != null || body.torque != null) {
    const { forces, torque } = physicsForces(body);
    if (typeof scene.setPhysicsForces !== "function" || !scene.setPhysicsForces(node, forces, torque)) {
      warnUnsupported("physicsBody force and torque", "this version of the web renderer");
    }
  }
}

export function clearPhysicsBody(scene: ViroSceneApi, node: ViroHandle): void {
  scene.clearPhysicsBody(node);
  untrackPhysicsBody(scene, node);
}

/** `force` and `torque` as native reads them; a force without a 3-value `value` is left out. */
export function physicsForces(body: ViroPhysicsBodyProp): {
  forces: ViroPhysicsForce[];
  torque: [number, number, number];
} {
  const list = body.force == null ? [] : Array.isArray(body.force) ? body.force : [body.force];
  const forces: ViroPhysicsForce[] = [];
  for (const f of list) {
    if (!f || f.value?.length !== 3) continue;
    const position = f.position?.length === 3 ? f.position : undefined;
    forces.push({
      value: [vec3(f.value, 0), vec3(f.value, 1), vec3(f.value, 2)],
      position: position ? [vec3(position, 0), vec3(position, 1), vec3(position, 2)] : undefined,
    });
  }
  const t = body.torque?.length === 3 ? body.torque : undefined;
  return { forces, torque: t ? [vec3(t, 0), vec3(t, 1), vec3(t, 2)] : [0, 0, 0] };
}

/**
 * Bullet's applyImpulse(impulse, offset) as the two calls the web binding has:
 * the impulse through the centre of mass, plus offset x impulse as a torque
 * impulse. `offset` is from the centre of mass, in world axes.
 */
export function offsetImpulse(
  impulse: [number, number, number],
  offset: [number, number, number],
): { central: [number, number, number]; torque: [number, number, number] } {
  const [ix, iy, iz] = impulse;
  const [ox, oy, oz] = offset;
  return { central: impulse, torque: [oy * iz - oz * iy, oz * ix - ox * iz, ox * iy - oy * ix] };
}
