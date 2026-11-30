// target-lock.test.ts — TARGET LOCK (owner, Nov 12 2026): the
// driven seats' guns (command ship + buggy) track a designated body
// while it stands in range and line of sight; fire stays manual
// (this module never fires anything — it holds and prices); the
// lock strains against crossing targets and BREAKS on cover, range
// exit, or the target going down.
import { describe, expect, test } from "bun:test";
import {
  acquireLock,
  crossingSpeedMps,
  lockHitFactor,
  stepVehicleLock,
  unlockedMountHitFactor,
} from "./target-lock";

const STILL = { id: "m1", x: 100, z: 0, vx: 0, vz: 0, dead: false };
const BASE = { vehX: 0, vehZ: 0, rangeM: 120, losClear: true, dtS: 0.25 };

describe("acquire / hold", () => {
  test("a lock on a standing, sighted, in-range body holds and ages", () => {
    let lock = acquireLock("m1");
    for (let i = 0; i < 4; i++) {
      const r = stepVehicleLock(lock, { ...BASE, target: STILL });
      expect(r.broke).toBeUndefined();
      lock = r.lock!;
    }
    expect(lock.targetId).toBe("m1");
    expect(lock.strain01).toBe(0);
    expect(lock.heldS).toBeCloseTo(1.0, 5);
  });

  test("a lock prices a still target at factor 1 — tracking never beats certainty", () => {
    const lock = acquireLock("m1");
    expect(lockHitFactor(lock, 100, 0)).toBe(1);
    expect(unlockedMountHitFactor(100, 0)).toBe(1);
  });
});

describe("the breaks — cover, range, down, lost", () => {
  test("cover breaks it", () => {
    const r = stepVehicleLock(acquireLock("m1"), { ...BASE, target: STILL, losClear: false });
    expect(r.lock).toBeNull();
    expect(r.broke).toBe("cover");
  });
  test("range exit breaks it", () => {
    const r = stepVehicleLock(acquireLock("m1"), { ...BASE, target: { ...STILL, x: 121 } });
    expect(r.lock).toBeNull();
    expect(r.broke).toBe("range");
  });
  test("the target going down breaks it", () => {
    const r = stepVehicleLock(acquireLock("m1"), { ...BASE, target: { ...STILL, dead: true } });
    expect(r.lock).toBeNull();
    expect(r.broke).toBe("down");
  });
  test("the target vanishing breaks it as lost", () => {
    const r = stepVehicleLock(acquireLock("m1"), { ...BASE, target: null });
    expect(r.lock).toBeNull();
    expect(r.broke).toBe("lost");
  });
});

describe("strain — the lock slips against crossing targets", () => {
  test("crossing speed is the lateral component only — charging the gun strains nothing", () => {
    // Target at (100, 0) from a vehicle at the origin: +x is radial.
    expect(crossingSpeedMps(0, 0, { x: 100, z: 0, vx: 4, vz: 0 })).toBeCloseTo(0, 5);
    expect(crossingSpeedMps(0, 0, { x: 100, z: 0, vx: 0, vz: 4 })).toBeCloseTo(4, 5);
    expect(crossingSpeedMps(0, 0, { x: 100, z: 0, vx: 3, vz: 3 })).toBeCloseTo(3, 5);
  });

  test("a crossing target builds strain; a radial mover builds none", () => {
    let lock = acquireLock("m1");
    const crossing = { ...STILL, vz: 5 };
    for (let i = 0; i < 4; i++) lock = stepVehicleLock(lock, { ...BASE, target: crossing }).lock!;
    expect(lock.strain01).toBeGreaterThan(0.5);

    let lock2 = acquireLock("m1");
    const radial = { ...STILL, vx: 5 };
    for (let i = 0; i < 4; i++) lock2 = stepVehicleLock(lock2, { ...BASE, target: radial }).lock!;
    expect(lock2.strain01).toBe(0);
  });

  test("the tracked shot beats the hand-swung shot — until strain gives it back", () => {
    // A mover at mount range: the plain ladder price.
    const plain = unlockedMountHitFactor(120, 3.5);
    expect(plain).toBeLessThan(1);
    // Locked and fresh: tracking recovers part of the ladder's loss.
    const fresh = lockHitFactor(acquireLock("m1"), 120, 3.5);
    expect(fresh).toBeGreaterThan(plain);
    // Locked and fully strained: the slip is real — worse than a
    // fresh swing at the same mover.
    const strained = lockHitFactor({ targetId: "m1", strain01: 1, heldS: 3 }, 120, 3.5);
    expect(strained).toBeLessThan(plain);
  });
});
