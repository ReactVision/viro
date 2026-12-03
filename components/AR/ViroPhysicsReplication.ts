/**
 * Copyright © 2026 ReactVision
 *
 * Physics bodies shared through ViroReplication, by ticks.
 *
 * Each body is simulated on one device only: whoever holds its claim. That
 * device samples the body a fixed number of times a second and writes the
 * sample into the entity; every other device stops simulating it and places
 * it from the samples, extrapolating along the last velocity so motion stays
 * smooth between ticks. Taking over a body (to throw it, say) is a `claim`, so
 * two people grabbing the same object resolve the way any replicated entity
 * does.
 *
 * Only the `physics` field of an entity is written here; any other fields an
 * app keeps on the same entity are left alone.
 *
 * On devices that do not own a body, give it a Kinematic physics body (or none)
 * so the local simulation does not fight the replicated pose.
 *
 * @providesModule ViroPhysicsReplication
 */

"use strict";

import type {
  ViroReplicatedEntity,
  ViroReplicationClient,
} from "./ViroReplication";

export type ViroVec3 = [number, number, number];

/** One tick of a body, as it travels in the entity's `physics` field. */
export type ViroPhysicsSample = {
  /** Position in metres. */
  p: ViroVec3;
  /** Rotation, Euler degrees as ViroNode takes them. */
  r: ViroVec3;
  /** Linear velocity, m/s. */
  v: ViroVec3;
  /** Angular velocity, degrees/s per axis. */
  w: ViroVec3;
  /** The owner's tick counter; samples older than the last one applied are ignored. */
  tick: number;
};

/** The pose a device should show for a body. */
export type ViroPhysicsPose = { position: ViroVec3; rotation: ViroVec3 };

export type ViroPhysicsBodyBinding = {
  /** Reads the body's current pose on the owning device (e.g. ViroNode.getTransformAsync). */
  read: () => ViroPhysicsPose | Promise<ViroPhysicsPose>;
  /** Shows a replicated pose on the other devices (e.g. setNativeProps on the node). */
  apply: (pose: ViroPhysicsPose) => void;
  /** Called when this device gains or loses the body, to switch its body type. */
  onAuthorityChange?: (owned: boolean) => void;
};

export type ViroPhysicsReplicationOptions = {
  /** Samples a second written for each owned body. Default 15. */
  tickHz?: number;
  /** Longest a remote body is carried along its velocity past its last sample, in ms. Default 250. */
  maxExtrapolationMs?: number;
  /** Changes smaller than this (metres, degrees) are not written. Default 0.001. */
  epsilon?: number;
  /** Clock, for tests. */
  now?: () => number;
};

type ReplicationLike = Pick<
  ViroReplicationClient,
  "localPeerId" | "get" | "set" | "subscribe"
>;

type BodyState = {
  binding: ViroPhysicsBodyBinding;
  owned: boolean | undefined;
  /** Owner side: the last sample written, and when it was read. */
  lastSent?: ViroPhysicsSample;
  lastSentAt?: number;
  tick: number;
  /** Viewer side: the last sample received, and when it arrived. */
  received?: ViroPhysicsSample;
  receivedAt?: number;
  reading: boolean;
};

const ZERO: ViroVec3 = [0, 0, 0];

function sub(a: ViroVec3, b: ViroVec3): ViroVec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function addScaled(a: ViroVec3, d: ViroVec3, s: number): ViroVec3 {
  return [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
}

function maxAbs(a: ViroVec3): number {
  return Math.max(Math.abs(a[0]), Math.abs(a[1]), Math.abs(a[2]));
}

/** Angle differences wrapped into (-180, 180], so 359° → 1° is +2°, not -358°. */
function angleDelta(a: ViroVec3, b: ViroVec3): ViroVec3 {
  const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
  return [wrap(a[0] - b[0]), wrap(a[1] - b[1]), wrap(a[2] - b[2])];
}

function isSample(value: unknown): value is ViroPhysicsSample {
  const s = value as ViroPhysicsSample | null;
  const vec = (x: unknown) =>
    Array.isArray(x) && x.length === 3 && x.every((n) => typeof n === "number");
  return (
    !!s &&
    vec(s.p) &&
    vec(s.r) &&
    vec(s.v) &&
    vec(s.w) &&
    typeof s.tick === "number"
  );
}

/** Where a body should be `elapsedMs` after `sample`, carried along its velocity. */
export function extrapolatePhysicsSample(
  sample: ViroPhysicsSample,
  elapsedMs: number,
  maxExtrapolationMs: number
): ViroPhysicsPose {
  const dt = Math.max(0, Math.min(elapsedMs, maxExtrapolationMs)) / 1000;
  return {
    position: addScaled(sample.p, sample.v, dt),
    rotation: addScaled(sample.r, sample.w, dt),
  };
}

export class ViroPhysicsReplicator {
  private bodies = new Map<string, BodyState>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private unsubscribe: (() => void) | undefined;
  private readonly tickMs: number;
  private readonly maxExtrapolationMs: number;
  private readonly epsilon: number;
  private readonly now: () => number;

  constructor(
    private readonly client: ReplicationLike,
    options: ViroPhysicsReplicationOptions = {}
  ) {
    this.tickMs = 1000 / Math.max(1, options.tickHz ?? 15);
    this.maxExtrapolationMs = options.maxExtrapolationMs ?? 250;
    this.epsilon = options.epsilon ?? 0.001;
    this.now = options.now ?? (() => Date.now());
  }

  /** Share a body under entity `id`. Replaces an earlier binding for the same id. */
  register(id: string, binding: ViroPhysicsBodyBinding): void {
    this.bodies.set(id, { binding, owned: undefined, tick: 0, reading: false });
    this.onRemoteChange();
  }

  unregister(id: string): void {
    this.bodies.delete(id);
  }

  /** Starts ticking and listening. Idempotent. */
  start(): void {
    if (!this.unsubscribe) {
      this.unsubscribe = this.client.subscribe(() => this.onRemoteChange());
    }
    if (!this.timer) {
      this.timer = setInterval(() => {
        void this.tick();
      }, this.tickMs);
    }
    this.onRemoteChange();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  /** Whether this device simulates the body: it holds the entity's claim. */
  isOwner(id: string): boolean {
    const peer = this.client.localPeerId;
    return !!peer && this.client.get(id)?.owner === peer;
  }

  /**
   * One tick: sample every owned body and write the ones that moved, then
   * carry every remote body along its last velocity. Called by the timer;
   * exposed for tests and for apps that drive their own loop.
   */
  async tick(): Promise<void> {
    const now = this.now();
    const writes: Promise<void>[] = [];
    for (const [id, body] of this.bodies) {
      this.updateAuthority(id, body);
      if (body.owned) {
        writes.push(this.sample(id, body, now));
      } else if (body.received && body.receivedAt !== undefined) {
        body.binding.apply(
          extrapolatePhysicsSample(
            body.received,
            now - body.receivedAt,
            this.maxExtrapolationMs
          )
        );
      }
    }
    await Promise.all(writes);
  }

  private async sample(id: string, body: BodyState, now: number) {
    if (body.reading) return; // the last read has not come back yet
    body.reading = true;
    let pose: ViroPhysicsPose;
    try {
      pose = await body.binding.read();
    } catch {
      return;
    } finally {
      body.reading = false;
    }
    if (!this.bodies.has(id) || !body.owned) return;

    const last = body.lastSent;
    let v: ViroVec3 = ZERO;
    let w: ViroVec3 = ZERO;
    if (last && body.lastSentAt !== undefined && now > body.lastSentAt) {
      const dt = (now - body.lastSentAt) / 1000;
      v = addScaled(ZERO, sub(pose.position, last.p), 1 / dt);
      w = addScaled(ZERO, angleDelta(pose.rotation, last.r), 1 / dt);
    }

    const moved =
      !last ||
      maxAbs(sub(pose.position, last.p)) > this.epsilon ||
      maxAbs(angleDelta(pose.rotation, last.r)) > this.epsilon;
    // A body that came to rest still sends one sample with zero velocity, so
    // the viewers stop extrapolating it.
    const stopped =
      !!last && !moved && (maxAbs(last.v) > 0 || maxAbs(last.w) > 0);
    if (!moved && !stopped) return;

    const sample: ViroPhysicsSample = {
      p: pose.position,
      r: pose.rotation,
      v: moved ? v : ZERO,
      w: moved ? w : ZERO,
      tick: ++body.tick,
    };
    if (this.client.set(id, { physics: sample }, { optimistic: true })) {
      body.lastSent = sample;
      body.lastSentAt = now;
    }
  }

  private updateAuthority(id: string, body: BodyState) {
    const owned = this.isOwner(id);
    if (owned === body.owned) return;
    body.owned = owned;
    if (owned) {
      // Continue the tick count from what the viewers have seen, so they do
      // not drop the new owner's first samples as stale.
      body.tick = Math.max(body.tick, body.received?.tick ?? 0);
      body.lastSent = undefined;
      body.lastSentAt = undefined;
    } else {
      body.received = undefined;
      body.receivedAt = undefined;
    }
    body.binding.onAuthorityChange?.(owned);
  }

  private onRemoteChange() {
    const now = this.now();
    for (const [id, body] of this.bodies) {
      this.updateAuthority(id, body);
      if (body.owned) continue;
      const entity: ViroReplicatedEntity | undefined = this.client.get(id);
      const sample = entity?.fields.physics;
      if (!isSample(sample)) continue;
      // A new owner restarts nothing: ticks only grow, so an older one is a late echo.
      if (body.received && sample.tick <= body.received.tick) continue;
      body.received = sample;
      body.receivedAt = now;
      body.binding.apply({ position: sample.p, rotation: sample.r });
    }
  }
}
