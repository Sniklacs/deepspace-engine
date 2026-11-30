// THE ENGINEER'S BUGGY-SEAT LADDER (Part A, owner Nov 9 2026):
// rungs in his order, each standing only at its level; the speed
// rung is exactly ×1.25 at L10 — and aptitude stretches it
// (amendment ~20:49 EST) without ever moving the plain rung.

import { describe, expect, test } from "bun:test";
import {
  ENGINEER_SPEED_MUL,
  awardMechXp,
  createMechSeatLedger,
  drainMechSeatMinutes,
  engineerSeatBends,
  mechLevelOf,
  observeBuggySeatMinutes,
  type MechSkillHolder,
} from "./mech-skills";
import { xpForLevel } from "./leader-xp";
import { createMachinePower, stepMachinePower } from "./vehicle-power";
import {
  BUGGY_TOP_SPEED_MS,
  buggyGunFire,
  buggyTopSpeedMs,
  createBuggy,
  stepBuggyRepairTrickle,
  type GroundFigure,
} from "./ground/vehicles";

const atLevel = (level: number): MechSkillHolder => ({ mechSkills: { eng: { xp: xpForLevel(level) } } });

describe("the rungs stand in the owner's order — and only at their level", () => {
  test("L1: no rung stands; every bend is the plain number", () => {
    const b = engineerSeatBends(atLevel(1), "eng");
    expect(b.rungs).toEqual({ mileage: false, refit: false, gun: false, repair: false, speed: false });
    expect(b.burnFactor).toBe(1);
    expect(b.refitDurationFactor).toBe(1);
    expect(b.dispersionFactor).toBe(1);
    expect(b.repairHullPerMin).toBe(0);
    expect(b.speedMul).toBe(1);
  });

  test("each rung arrives at its level and the later ones stay shut", () => {
    expect(engineerSeatBends(atLevel(2), "eng").rungs).toEqual({ mileage: true, refit: false, gun: false, repair: false, speed: false });
    expect(engineerSeatBends(atLevel(2), "eng").burnFactor).toBeCloseTo(0.85, 10);
    expect(engineerSeatBends(atLevel(4), "eng").refitDurationFactor).toBeCloseTo(0.5, 10);
    expect(engineerSeatBends(atLevel(4), "eng").dispersionFactor).toBe(1);
    expect(engineerSeatBends(atLevel(6), "eng").dispersionFactor).toBeCloseTo(0.7, 10);
    expect(engineerSeatBends(atLevel(8), "eng").repairHullPerMin).toBeCloseTo(0.02, 10);
    expect(engineerSeatBends(atLevel(9), "eng").speedMul).toBe(1); // the prize waits for the top
  });

  test("L10 untalented: speed is EXACTLY ×1.25 — the ruled number, unstretched", () => {
    const b = engineerSeatBends(atLevel(10), "eng");
    expect(b.aptitude).toBe(1);
    expect(b.speedMul).toBe(ENGINEER_SPEED_MUL);
    expect(b.speedMul).toBe(1.25);
  });

  test("L10 talented: aptitude stretches the twenty-five (the amendment)", () => {
    const talented: MechSkillHolder = {
      mechSkills: { eng: { xp: xpForLevel(10) } },
      earnedHeroes: [{ id: "eng", attributes: { power: 0, guard: 0, craft: 6, presence: 0 } }],
      leaders: [{ id: "eng", specialty: "engineer", attributes: { research: 0, economy: 0, combat: 0, engineering: 5 } }],
    };
    const b = engineerSeatBends(talented, "eng");
    // craft 6 + engineering 5 + trade 6 = 17 → talent01 1 → aptitude 1.25.
    expect(b.aptitude).toBe(1.25);
    expect(b.speedMul).toBe(1.25 * 1.25);
    // And his mileage factor deepened below the plain rung too.
    expect(b.burnFactor).toBeLessThan(0.85);
  });

  test("seat time seasons the line: buggySeatMinute pays 2 a minute through the gate's own award", () => {
    const h: MechSkillHolder = {};
    const res = awardMechXp(h, "eng", "buggySeatMinute", 100); // 200 xp
    expect(res.xp).toBe(200);
    expect(mechLevelOf(h, "eng")).toBe(2);
  });
});

describe("the consumers read the bends", () => {
  test("burn: the mileage factor burns 85% of the plain step over the same ground", () => {
    const plain = createMachinePower("draconians");
    const bent = createMachinePower("draconians");
    stepMachinePower(plain, 10_000);
    stepMachinePower(bent, 10_000, { burnFactor: 0.85 });
    const plainBurn = 1 - plain.fuel;
    const bentBurn = 1 - bent.fuel;
    expect(bentBurn).toBeCloseTo(plainBurn * 0.85, 10);
  });

  test("top speed: seatSpeedMul rides buggyTopSpeedMs; absent reads plain", () => {
    const b = createBuggy(0, 0, 0);
    expect(buggyTopSpeedMs(b)).toBe(BUGGY_TOP_SPEED_MS);
    b.seatSpeedMul = 1.25;
    expect(buggyTopSpeedMs(b)).toBeCloseTo(BUGGY_TOP_SPEED_MS * 1.25, 10);
  });

  test("dispersion: at full reach a plain mount lands 70%; the engineer's tighter hands land the roll that missed", () => {
    const fig = (): GroundFigure => ({ id: "t", x: 120, z: 0, hp01: 1 });
    const b1 = createBuggy(0, 0, 0);
    const miss = buggyGunFire(b1, fig(), { roll: 0.8 }); // hit chance 0.70 at 120 m
    expect(miss.fired).toBe(true);
    expect(miss.hit).toBe(false);
    const b2 = createBuggy(0, 0, 0);
    const hit = buggyGunFire(b2, fig(), { roll: 0.75, dispersionFactor: 0.7 }); // 1 − 0.3×0.7 = 0.79
    expect(hit.hit).toBe(true);
    // Point blank lands under any roll; the old no-roll call keeps its deterministic truth.
    const b3 = createBuggy(0, 0, 0);
    expect(buggyGunFire(b3, { id: "t", x: 1, z: 0, hp01: 1 }, { roll: 0.99 }).hit).toBe(true);
    const b4 = createBuggy(0, 0, 0);
    expect(buggyGunFire(b4, fig()).hit).toBe(true);
  });

  test("the trickle mends a ridden hull, never a wreck, and caps at whole", () => {
    const b = createBuggy(0, 0, 0);
    b.hull01 = 0.5;
    expect(stepBuggyRepairTrickle(b, 60, 0.02)).toBeCloseTo(0.02, 10);
    expect(b.hull01).toBeCloseTo(0.52, 10);
    b.hull01 = 0.999;
    stepBuggyRepairTrickle(b, 600, 0.02);
    expect(b.hull01).toBe(1);
    const wreck = createBuggy(0, 0, 0);
    wreck.hull01 = 0;
    wreck.destroyed = true;
    expect(stepBuggyRepairTrickle(wreck, 60, 0.02)).toBe(0);
    expect(wreck.hull01).toBe(0);
  });
});

describe("the seat-minute ledger settles each driven minute once, to its seat", () => {
  test("minutes pay the seat at the crossing; seatless minutes settle silently", () => {
    const ledger = createMechSeatLedger();
    observeBuggySeatMinutes(ledger, "eng", 0.5);
    expect(drainMechSeatMinutes(ledger)).toEqual([]);
    observeBuggySeatMinutes(ledger, "eng", 1.2);
    observeBuggySeatMinutes(ledger, null, 2.5); // a seatless minute crosses — nobody earns it
    observeBuggySeatMinutes(ledger, "eng", 3.1);
    expect(drainMechSeatMinutes(ledger)).toEqual([{ heroId: "eng", minutes: 2 }]);
    expect(drainMechSeatMinutes(ledger)).toEqual([]); // drained is drained
  });
});
