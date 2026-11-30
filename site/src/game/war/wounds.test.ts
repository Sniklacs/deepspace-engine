// wounds.test.ts — THE WOUNDED (owner Oct 22 2026, the Samitra
// Sanctuary packet): after a resolved battle, a share of a cohort's
// SURVIVORS come home wounded. These tests pin the derivation against
// the real billing (troops.ts resolveBattleCasualties /
// applyCommittedCasualties): the wounded are survivors, never extra
// losses; the counts the billing leaves are the counts the wounded
// live inside; and the entry-health plumbing (rankPoolFor/drawRanked
// + deploy picks) is what the Aegis derivation reads.
import { describe, expect, test } from "bun:test";
import {
  addCohort,
  applyCasualties,
  applyCommittedCasualties,
  emptyRoster,
  resolveBattleCasualties,
  rosterCount,
  supplyWeight,
  type TroopRoster,
} from "./troops";
import {
  WOUNDED_ENTRY_HEALTH01,
  applyWoundsPlan,
  cohortWounded,
  planWoundsForRoster,
  rosterWounded,
} from "./wounds";
import { drawRanked, rankPoolFor } from "./troop-xp";
import { buildPlayerScene } from "./deploy-loadout";
import { emptySquadBook, setSquadPicksInBook } from "./squads";
import { buildSquadBookScene } from "./deploy-loadout";

/** A roster of `n` reavers (weight 1 each) in one cohort, fully committed. */
function reaverRoster(n: number, wounded = 0): TroopRoster {
  const r = emptyRoster();
  addCohort(r, "reaver", n, 1000, 0, 1, 0, wounded);
  r.committedWeight = n * supplyWeight("reaver");
  return r;
}

describe("the wounded derivation", () => {
  test("a half-lost battle wounds half the whole survivors — and the billing is untouched", () => {
    const r = reaverRoster(20);
    const plan = planWoundsForRoster(r, 20, 0.5);
    const losses = resolveBattleCasualties(r, 20, 0.5);
    applyWoundsPlan(r, plan);
    // The billing killed exactly what it always killed.
    expect(losses.reaver).toBe(10);
    expect(rosterCount(r)).toBe(10);
    // Of the 10 who lived, half come home wounded.
    expect(rosterWounded(r)).toBe(5);
    expect(r.cohorts[0].count).toBe(10);
    expect(cohortWounded(r.cohorts[0])).toBe(5);
  });

  test("a bloodless battle wounds nobody", () => {
    const r = reaverRoster(20);
    const plan = planWoundsForRoster(r, 20, 0);
    expect(plan).toEqual([]);
    resolveBattleCasualties(r, 20, 0);
    applyWoundsPlan(r, plan);
    expect(rosterWounded(r)).toBe(0);
    expect(rosterCount(r)).toBe(20);
  });

  test("a total loss leaves no wounded — the dead are not marked", () => {
    const r = reaverRoster(10);
    const plan = planWoundsForRoster(r, 10, 1);
    resolveBattleCasualties(r, 10, 1);
    applyWoundsPlan(r, plan);
    expect(rosterCount(r)).toBe(0);
    expect(rosterWounded(r)).toBe(0);
  });

  test("the wounded never outnumber the living, across fractions", () => {
    for (const f of [0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
      const r = reaverRoster(30, 6);
      const plan = planWoundsForRoster(r, 30, f);
      resolveBattleCasualties(r, 30, f);
      applyWoundsPlan(r, plan);
      for (const c of r.cohorts) expect(cohortWounded(c) <= c.count).toBe(true);
    }
  });

  test("already-wounded die in proportion and stay wounded if they live", () => {
    // 20 reavers, 4 already wounded; half the force dies.
    const r = reaverRoster(20, 4);
    const plan = planWoundsForRoster(r, 20, 0.5);
    resolveBattleCasualties(r, 20, 0.5);
    applyWoundsPlan(r, plan);
    // Deaths: 10. Wounded deaths: 4 × 10/20 = 2. Whole survivors:
    // 10 − (4 − 2) = 8 → newly wounded round(8 × 0.5) = 4.
    // Final: 4 − 2 + 4 = 6 wounded of 10 living.
    expect(rosterCount(r)).toBe(10);
    expect(rosterWounded(r)).toBe(6);
  });

  test("only the committed span fights — an uncommitted cohort is untouched", () => {
    const r = emptyRoster();
    addCohort(r, "reaver", 10, 1000); // oldest — inside the span
    addCohort(r, "reaver", 10, 2000); // newest — outside the span
    r.committedWeight = 10; // only the first cohort's weight committed
    const plan = planWoundsForRoster(r, 10, 0.5);
    const losses = resolveBattleCasualties(r, 10, 0.5);
    applyWoundsPlan(r, plan);
    expect(losses.reaver).toBe(5);
    expect(rosterCount(r)).toBe(15);
    // The billing kills newest-first (5 from the new cohort); the span
    // walk fought the old cohort: its 10 fought, 0 of them died under
    // the survivor attribution (deaths capped by fought per cohort),
    // so round(10 × 0.5) = 5 of its survivors are wounded.
    const old = r.cohorts.find((c) => c.musteredAt === 1000)!;
    const fresh = r.cohorts.find((c) => c.musteredAt === 2000)!;
    expect(old.count).toBe(10);
    expect(cohortWounded(old)).toBe(5);
    expect(fresh.count).toBe(5);
    expect(cohortWounded(fresh)).toBe(0);
  });

  test("the foreign-billing shape (explicit kill weight) wounds its survivors too", () => {
    const r = reaverRoster(20);
    // alliances.ts: basis 20, dead 10 weight billed by applyCommittedCasualties.
    const plan = planWoundsForRoster(r, 20, 10 / 20, { weightToKill: 10 });
    const res = applyCommittedCasualties(r, 10);
    applyWoundsPlan(r, plan);
    expect(res.weightKilled).toBe(10);
    expect(rosterCount(r)).toBe(10);
    expect(rosterWounded(r)).toBe(5);
  });

  test("desertion keeps the invariant (troops.ts removal scaling)", () => {
    const r = reaverRoster(10, 8);
    // applyCasualties routes through removeTroopsNewestFirst.
    applyCasualties(r, 0.5);
    expect(rosterCount(r)).toBe(5);
    for (const c of r.cohorts) expect(cohortWounded(c) <= c.count).toBe(true);
    expect(rosterWounded(r)).toBe(4); // 8 wounded, half the cohort gone → half the wounded gone
  });
});

describe("entry health — what the Aegis derivation reads", () => {
  test("drawRanked splits whole and wounded, whole first", () => {
    const r = reaverRoster(10, 3);
    const pool = rankPoolFor(r);
    const drawn = drawRanked(pool, "reaver", 1, 8);
    // 7 whole members exist; an 8-man draw takes all 7 whole + 1 wounded.
    expect(drawn).toEqual([
      { type: "reaver", tier: 1, rank: 0, count: 7, entryHp01: 1 },
      { type: "reaver", tier: 1, rank: 0, count: 1, entryHp01: WOUNDED_ENTRY_HEALTH01 },
    ]);
    const rest = drawRanked(pool, "reaver", 1, 10);
    expect(rest).toEqual([{ type: "reaver", tier: 1, rank: 0, count: 2, entryHp01: WOUNDED_ENTRY_HEALTH01 }]);
  });

  test("a small draw leaves every wounded man home", () => {
    const r = reaverRoster(10, 3);
    const drawn = drawRanked(rankPoolFor(r), "reaver", 1, 5);
    expect(drawn).toEqual([{ type: "reaver", tier: 1, rank: 0, count: 5, entryHp01: 1 }]);
  });

  test("doctrine picks stage wounded units at half health (buildPlayerScene)", () => {
    const scene = buildPlayerScene([{ type: "reaver", tier: 1, count: 4, wounded: 2 }], { seed: 7, attackerName: "Test", nowMs: 1 });
    const mine = scene.units.filter((u) => u.side === "attacker");
    expect(mine.length).toBe(4);
    expect(mine.filter((u) => u.hp01 === WOUNDED_ENTRY_HEALTH01).length).toBe(2);
    expect(mine.filter((u) => u.hp01 === 1).length).toBe(2);
  });

  test("the squad-book scene carries cohort wounded onto the field", () => {
    const r = reaverRoster(6, 2);
    const edited = setSquadPicksInBook(emptySquadBook(), "MAIN", [{ type: "reaver", tier: 1, count: 6 }], r);
    if (!edited.ok) throw new Error(edited.error);
    const scene = buildSquadBookScene(edited.book, r, { seed: 7, attackerName: "Test", nowMs: 1 });
    const mine = scene.units.filter((u) => u.side === "attacker");
    expect(mine.length).toBe(6);
    expect(mine.filter((u) => u.hp01 === WOUNDED_ENTRY_HEALTH01).length).toBe(2);
    expect(mine.filter((u) => u.hp01 === 1).length).toBe(4);
  });

  test("WOUNDED_ENTRY_HEALTH01 is the Aegis example's half", () => {
    expect(WOUNDED_ENTRY_HEALTH01).toBe(0.5);
  });
});
