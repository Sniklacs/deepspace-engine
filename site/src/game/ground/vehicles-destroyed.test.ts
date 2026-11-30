import { describe, expect, test } from "bun:test";
import {
  buggyDestroyed,
  buggyGunFire,
  buggyGunTarget,
  buggyHull01,
  buggyTakeHit,
  buggyTargetable,
  createBuggy,
  runOverSweep,
  stepBuggy,
  type GroundFigure,
} from "./vehicles";
import { createShip, shipDestroyed, shipTakeHit } from "./ship-flight";

const fig = (over: Partial<GroundFigure> = {}): GroundFigure => ({
  id: "f1",
  x: 5,
  z: 0,
  hp01: 1,
  ...over,
});

describe("the buggy's destroyed state (the wrecked-machine law)", () => {
  test("hull spends through plating soak; at zero she is destroyed and stops", () => {
    const b = createBuggy(0, 0, 0);
    expect(buggyHull01(b)).toBe(1);
    expect(buggyTakeHit(b, 0.4).destroyed).toBe(false);
    expect(buggyHull01(b)).toBeCloseTo(0.6, 9);
    b.speed = 10;
    expect(buggyTakeHit(b, 2).destroyed).toBe(true);
    expect(buggyDestroyed(b)).toBe(true);
    expect(b.speed).toBe(0);
    // a wreck takes no further verdicts — fire at her is a no-op
    expect(buggyTakeHit(b, 1).destroyed).toBe(false);
    expect(buggyHull01(b)).toBe(0);
  });

  test("plating soaks its fraction of every hit", () => {
    const bare = createBuggy(0, 0, 0);
    const plated = createBuggy(0, 0, 0);
    plated.platingTier = 2; // soak 0.30
    buggyTakeHit(bare, 0.5);
    buggyTakeHit(plated, 0.5);
    expect(buggyHull01(plated)).toBeGreaterThan(buggyHull01(bare));
    expect(buggyHull01(plated)).toBeCloseTo(1 - 0.5 * 0.7, 9);
  });

  test("a wreck does not drive, shoot, target or run over — and is not a target", () => {
    const b = createBuggy(0, 0, 0);
    buggyTakeHit(b, 5);
    expect(buggyTargetable(b)).toBe(false);
    const before = { x: b.x, z: b.z };
    stepBuggy(b, { throttle: 1, steer: 0 }, 1 / 20, []);
    expect({ x: b.x, z: b.z }).toEqual(before);
    expect(buggyGunTarget(b, [fig()])).toBeNull();
    expect(buggyGunFire(b, fig()).fired).toBe(false);
    b.speed = 0; // wrecks carry no pace into the sweep either
    expect(runOverSweep(b, [fig({ x: 0.5 })])).toEqual([]);
  });

  test("a living buggy still drives and fights exactly as before", () => {
    const b = createBuggy(0, 0, 0);
    for (let i = 0; i < 40; i++) stepBuggy(b, { throttle: 1, steer: 0 }, 1 / 20, []);
    expect(Math.hypot(b.x, b.z)).toBeGreaterThan(1); // she moved off the mark
    expect(buggyTargetable(b)).toBe(true);
  });
});

describe("the ship's destroyed state (already standing — now named + pinned)", () => {
  test("hull zero puts her DOWN; the wreck is out of the fight and stays", () => {
    const s = createShip(0, 0, 0, "pilot");
    s.mode = "flying";
    s.altitudeM = 30;
    expect(shipDestroyed(s)).toBe(false);
    const r = shipTakeHit(s, 5);
    expect(r.down).toBe(true);
    expect(shipDestroyed(s)).toBe(true);
    expect(s.mode).toBe("down");
    expect(s.altitudeM).toBe(0);
    // further hits change nothing — a wreck is terrain
    expect(shipTakeHit(s, 5).down).toBe(false);
  });
});
