// STATION APTITUDE — THE APTITUDE LAW (owner, Nov 9 2026): talent is
// a bonus on top of the line's plain percentages, never a penalty.
// These pins hold the law's shape: one read, honest sources, the
// untalented at exactly 1.00.

import { describe, expect, test } from "bun:test";
import {
  APTITUDE_MAX_BONUS,
  aptitudeMul,
  bendFactor,
  bendGain,
  stationAptitude,
  type AptitudeHolder,
} from "./station-aptitude";

/** Gadreel as the colony holds him: power 6, craft 1 (his def's own
 *  base attributes, worn as the live unit record), plus one march
 *  skill at strength 0.15 in HERO_DEFS. */
const holder: AptitudeHolder = {
  earnedHeroes: [
    { id: "gadreel", attributes: { power: 6, guard: 4, craft: 1, presence: 2 } },
    { id: "plainhand", attributes: { power: 0, guard: 0, craft: 0, presence: 0 } },
  ],
  leaders: [
    { id: "senna", specialty: "engineer", attributes: { research: 1, economy: 1, combat: 1, engineering: 5 } },
    { id: "kael", specialty: "tactician", attributes: { research: 1, economy: 1, combat: 4, engineering: 1 } },
  ],
};

describe("stationAptitude — the one read", () => {
  test("an untalented hero reads exactly 1.00 on every station — talent is a bonus, never a penalty", () => {
    for (const station of ["pilot", "engineer", "gunner", "logistics"] as const) {
      const a = stationAptitude(holder, "plainhand", station);
      expect(a.score).toBe(0);
      expect(a.mul).toBe(1);
      expect(a.gifted).toBe(false);
    }
    // A hero the colony does not hold at all: no gift on record, still 1.00.
    expect(aptitudeMul(holder, "nobody", "gunner")).toBe(1);
    expect(aptitudeMul(null, "gadreel", "gunner")).toBe(1);
  });

  test("the gunner reads power + offensive skill: Gadreel out-pays a plain hand at the same level", () => {
    const a = stationAptitude(holder, "gadreel", "gunner");
    // power 6 + march strength 0.15 × 20 = 9 → talent01 0.75.
    expect(a.score).toBe(9);
    expect(a.talent01).toBe(0.75);
    expect(a.mul).toBeCloseTo(1 + APTITUDE_MAX_BONUS * 0.75, 10);
    expect(a.gifted).toBe(true);
    expect(a.sources.length).toBe(2);
  });

  test("the engineer's trade is a gift outright: specialty + engineering study", () => {
    const a = stationAptitude(holder, "senna", "engineer");
    // engineering 5 + specialty 6 = 11 (she holds no hero unit record).
    expect(a.score).toBe(11);
    expect(a.mul).toBeGreaterThan(1.2);
    expect(a.sources).toContain("an engineer's trade");
  });

  test("a tactician's gift lands on the gunner seat, not the engineer's bench", () => {
    const g = stationAptitude(holder, "kael", "gunner");
    const e = stationAptitude(holder, "kael", "engineer");
    expect(g.score).toBe(8); // combat 4 + tactician 4
    expect(e.score).toBe(1); // engineering attribute 1, no trade, no craft on record
    expect(g.mul).toBeGreaterThan(e.mul);
  });

  test("the multiplier caps at 1 + APTITUDE_MAX_BONUS however gifted the hero", () => {
    const rich: AptitudeHolder = {
      earnedHeroes: [{ id: "gadreel", attributes: { power: 40, guard: 0, craft: 0, presence: 0 } }],
      leaders: [{ id: "gadreel", specialty: "tactician", attributes: { research: 0, economy: 0, combat: 40, engineering: 0 } }],
    };
    expect(aptitudeMul(rich, "gadreel", "gunner")).toBe(1 + APTITUDE_MAX_BONUS);
  });
});

describe("the bend helpers — aptitude deepens a benefit, never reverses one", () => {
  test("bendGain deepens the gain over 1.00 and leaves the untalented line untouched", () => {
    expect(bendGain(1.45, 1)).toBe(1.45);
    expect(bendGain(1.45, 1.25)).toBeCloseTo(1 + 0.45 * 1.25, 10);
    expect(bendGain(1.45, 0.5)).toBe(1.45); // a sub-1 aptitude never subtracts
  });

  test("bendFactor deepens the distance below 1 and never crosses 0", () => {
    expect(bendFactor(0.85, 1)).toBe(0.85);
    expect(bendFactor(0.85, 1.25)).toBeCloseTo(1 - 0.15 * 1.25, 10);
    expect(bendFactor(0.5, 1.25)).toBeCloseTo(1 - 0.5 * 1.25, 10);
    expect(bendFactor(0.1, 3)).toBe(0);
  });
});
