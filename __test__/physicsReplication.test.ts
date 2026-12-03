import {
  ViroPhysicsReplicator,
  extrapolatePhysicsSample,
  type ViroPhysicsPose,
} from "../components/AR/ViroPhysicsReplication";
import type { ViroReplicatedEntity } from "../components/AR/ViroReplication";

/** In-memory stand-in for ViroReplicationClient: one room, writes land immediately. */
class FakeRoom {
  entities = new Map<string, ViroReplicatedEntity>();
  listeners = new Set<() => void>();
  writes: { id: string; fields: Record<string, unknown> }[] = [];
  constructor(public localPeerId: string) {}
  get(id: string) {
    return this.entities.get(id);
  }
  set(id: string, fields: Record<string, unknown>) {
    this.writes.push({ id, fields });
    const e = this.entities.get(id) ?? {
      id,
      fields: {},
      version: 0,
      owner: null,
    };
    this.entities.set(id, {
      ...e,
      fields: { ...e.fields, ...fields },
      version: e.version + 1,
    });
    this.listeners.forEach((l) => l());
    return true;
  }
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  setOwner(id: string, owner: string | null) {
    const e = this.entities.get(id) ?? {
      id,
      fields: {},
      version: 0,
      owner: null,
    };
    this.entities.set(id, { ...e, owner });
    this.listeners.forEach((l) => l());
  }
  receive(id: string, fields: Record<string, unknown>) {
    const e = this.entities.get(id) ?? {
      id,
      fields: {},
      version: 0,
      owner: null,
    };
    this.entities.set(id, { ...e, fields: { ...e.fields, ...fields } });
    this.listeners.forEach((l) => l());
  }
}

describe("ViroPhysicsReplicator", () => {
  let now = 0;
  const clock = () => now;
  beforeEach(() => {
    now = 1000;
  });

  it("writes owned bodies by ticks, with velocity from the last sample", async () => {
    const room = new FakeRoom("me");
    room.setOwner("ball", "me");
    let pose: ViroPhysicsPose = { position: [0, 1, 0], rotation: [0, 0, 0] };
    const rep = new ViroPhysicsReplicator(room, { now: clock });
    rep.register("ball", { read: () => pose, apply: jest.fn() });

    await rep.tick();
    now += 100;
    pose = { position: [0, 0.5, 0], rotation: [0, 10, 0] };
    await rep.tick();

    expect(room.writes).toHaveLength(2);
    const second = room.writes[1].fields.physics as any;
    expect(second.tick).toBe(2);
    expect(second.v[1]).toBeCloseTo(-5);
    expect(second.w[1]).toBeCloseTo(100);
  });

  it("does not write a body at rest, but sends one stop sample", async () => {
    const room = new FakeRoom("me");
    room.setOwner("ball", "me");
    let pose: ViroPhysicsPose = { position: [0, 0, 0], rotation: [0, 0, 0] };
    const rep = new ViroPhysicsReplicator(room, { now: clock });
    rep.register("ball", { read: () => pose, apply: jest.fn() });

    await rep.tick();
    now += 100;
    pose = { position: [1, 0, 0], rotation: [0, 0, 0] };
    await rep.tick();
    now += 100;
    await rep.tick(); // came to rest: one zero-velocity sample
    now += 100;
    await rep.tick(); // still at rest: nothing

    expect(room.writes).toHaveLength(3);
    expect((room.writes[2].fields.physics as any).v).toEqual([0, 0, 0]);
  });

  it("places remote bodies from samples and extrapolates between ticks", async () => {
    const room = new FakeRoom("me");
    room.setOwner("ball", "other");
    const apply = jest.fn();
    const rep = new ViroPhysicsReplicator(room, {
      now: clock,
      maxExtrapolationMs: 250,
    });
    rep.register("ball", { read: jest.fn(), apply });
    rep.start();

    room.receive("ball", {
      physics: {
        p: [0, 0, 0],
        r: [0, 0, 0],
        v: [1, 0, 0],
        w: [0, 90, 0],
        tick: 5,
      },
    });
    expect(apply).toHaveBeenLastCalledWith({
      position: [0, 0, 0],
      rotation: [0, 0, 0],
    });

    now += 100;
    await rep.tick();
    const pose = apply.mock.calls[apply.mock.calls.length - 1][0];
    expect(pose.position[0]).toBeCloseTo(0.1);
    expect(pose.rotation[1]).toBeCloseTo(9);

    now += 10000; // stale: carried no further than the cap
    await rep.tick();
    expect(
      apply.mock.calls[apply.mock.calls.length - 1][0].position[0]
    ).toBeCloseTo(0.25);

    // An older tick is a late echo and is ignored.
    room.receive("ball", {
      physics: {
        p: [9, 9, 9],
        r: [0, 0, 0],
        v: [0, 0, 0],
        w: [0, 0, 0],
        tick: 4,
      },
    });
    expect(
      apply.mock.calls[apply.mock.calls.length - 1][0].position[0]
    ).not.toBe(9);
    rep.stop();
  });

  it("hands a body over when its claim changes", async () => {
    const room = new FakeRoom("me");
    room.setOwner("ball", "other");
    const onAuthorityChange = jest.fn();
    const rep = new ViroPhysicsReplicator(room, { now: clock });
    rep.register("ball", {
      read: () => ({ position: [2, 0, 0], rotation: [0, 0, 0] }),
      apply: jest.fn(),
      onAuthorityChange,
    });
    rep.start();
    room.receive("ball", {
      physics: {
        p: [1, 0, 0],
        r: [0, 0, 0],
        v: [0, 0, 0],
        w: [0, 0, 0],
        tick: 7,
      },
    });
    expect(onAuthorityChange).toHaveBeenLastCalledWith(false);

    room.setOwner("ball", "me");
    expect(onAuthorityChange).toHaveBeenLastCalledWith(true);
    await rep.tick();
    // The new owner continues the tick count, so viewers do not drop its samples.
    expect(
      (room.writes[room.writes.length - 1].fields.physics as any).tick
    ).toBe(8);
    rep.stop();
  });

  it("wraps angles when deriving angular velocity", async () => {
    const room = new FakeRoom("me");
    room.setOwner("ball", "me");
    let pose: ViroPhysicsPose = { position: [0, 0, 0], rotation: [0, 359, 0] };
    const rep = new ViroPhysicsReplicator(room, { now: clock });
    rep.register("ball", { read: () => pose, apply: jest.fn() });
    await rep.tick();
    now += 1000;
    pose = { position: [0, 0, 0], rotation: [0, 1, 0] };
    await rep.tick();
    expect((room.writes[1].fields.physics as any).w[1]).toBeCloseTo(2);
  });

  it("extrapolatePhysicsSample never runs backwards", () => {
    const s = {
      p: [0, 0, 0],
      r: [0, 0, 0],
      v: [1, 0, 0],
      w: [0, 0, 0],
      tick: 1,
    } as any;
    expect(extrapolatePhysicsSample(s, -50, 250).position).toEqual([0, 0, 0]);
  });
});
