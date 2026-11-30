// pilot-skills.test.ts — the pilot clause's scaffold pins: the line
// rides the Leader spine's curve, an unflown hero is a baseline pilot
// (never locked out of his own ship), the multipliers are monotone
// and measurable, and XP comes only from the named flight deeds.
import { describe, expect, test } from "bun:test";
import {
  PILOT_GUNNERY_PER_LEVEL,
  PILOT_HANDLING_PER_LEVEL,
  PILOT_MAX_LEVEL,
  PILOT_SPEED_PER_LEVEL,
  PILOT_XP_SOURCES,
  awardPilotXp,
  pilotGunneryMul,
  pilotHandlingMul,
  pilotLevelOf,
  pilotMultipliersOf,
  pilotRecordOf,
  pilotSpeedMul,
  type PilotSkillHolder,
} from "./pilot-skills";
import { levelFromXp } from "./leader-xp";

describe("the record", () => {
  test("an unflown hero has no record and stands at baseline L1", () => {
    const holder: PilotSkillHolder = {};
    expect(pilotRecordOf(holder, "hero-1")).toBeNull();
    expect(pilotLevelOf(holder, "hero-1")).toBe(1);
    expect(pilotMultipliersOf(holder, "hero-1")).toEqual({ level: 1, handling: 1, gunnery: 1, speed: 1 });
    // Reading never mints state.
    expect(holder.pilotSkills).toBeUndefined();
  });

  test("XP awards land on the Leader spine's curve, hero by hero", () => {
    const holder: PilotSkillHolder = {};
    const r = awardPilotXp(holder, "hero-1", "shipKill", 10);
    expect(r.xp).toBe(PILOT_XP_SOURCES.shipKill * 10);
    expect(r.level).toBe(levelFromXp(r.xp));
    expect(pilotLevelOf(holder, "hero-2")).toBe(1); // another hero untouched
  });

  test("enough deeds climb to the cap and no further", () => {
    const holder: PilotSkillHolder = {};
    awardPilotXp(holder, "hero-1", "flightMinute", 100_000);
    expect(pilotLevelOf(holder, "hero-1")).toBe(PILOT_MAX_LEVEL);
  });
});

describe("the multipliers", () => {
  test("monotone in level, baseline at L1, named gains at the cap", () => {
    for (const mul of [pilotHandlingMul, pilotGunneryMul, pilotSpeedMul]) {
      expect(mul(1)).toBe(1);
      for (let l = 2; l <= PILOT_MAX_LEVEL; l++) expect(mul(l)).toBeGreaterThan(mul(l - 1));
    }
    expect(pilotHandlingMul(PILOT_MAX_LEVEL)).toBeCloseTo(1 + PILOT_HANDLING_PER_LEVEL * 9, 9);
    expect(pilotGunneryMul(PILOT_MAX_LEVEL)).toBeCloseTo(1 + PILOT_GUNNERY_PER_LEVEL * 9, 9);
    expect(pilotSpeedMul(PILOT_MAX_LEVEL)).toBeCloseTo(1 + PILOT_SPEED_PER_LEVEL * 9, 9);
  });

  test("out-of-range levels clamp to the line", () => {
    expect(pilotGunneryMul(0)).toBe(1);
    expect(pilotGunneryMul(99)).toBe(pilotGunneryMul(PILOT_MAX_LEVEL));
  });
});
