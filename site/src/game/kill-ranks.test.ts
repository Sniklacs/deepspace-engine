// kill-ranks.test.ts — KILL RANKS (heroes-design-brief §4.1, RULED owner
// Oct 27 2026; built Nov 3 2026). The pins ARE the four rulings:
//   1. PvP only — Chorus downs pay nothing.
//   2. No cap — stacking is additive all the way (40 ranks = +100%).
//   3. Beachhead only — raids / arena / arranged venues pay nothing.
//   4. Pair-once — a killer–victim pair pays exactly once, ever; a
//      different killer still gets paid on the same victim.
// Plus the soul-growth invariants: ranks + pair records survive a season
// turn untouched and a save round-trip, and the bonus reaches the fight
// through snapshotHero's effective attributes.
import { describe, expect, test } from "bun:test";
import {
  KILL_RANKS_CONFIG,
  effectiveHeroAttributes,
  killRankBonusPct,
  killRankCount,
  killRankMultiplier,
  killRankPairKey,
  killRankPairPaid,
  recordHeroDowned,
  type HeroDownFact,
} from "./kill-ranks";
import { HERO_BY_ID } from "./heroes-data";
import { newHeroUnit, type HeroUnit } from "./hero-xp";
import { buildHeroRoster } from "./heroes-hall";
import { snapshotHero } from "./prologue/act1-battle";
import { heroUnitPower } from "./war/battle-engine";
import { rolloverSeason } from "./seasons";
import { serialize } from "./engine";
import type { GameState } from "./types";

const NOW = Date.UTC(2026, 10, 3, 12, 0, 0); // Tue Nov 3 2026
const KILLER_COLONY = "colony-killer";
const VICTIM_COLONY = "colony-victim";
const THIRD_COLONY = "colony-third";

function hero(id: string): HeroUnit {
  const def = HERO_BY_ID[id];
  if (!def) throw new Error(`no hero def ${id}`);
  return newHeroUnit(def, "hero_first_breach", NOW);
}

function stateWith(heroes: HeroUnit[]): GameState {
  return { earnedHeroes: heroes } as unknown as GameState;
}

function down(over: Partial<HeroDownFact> = {}): HeroDownFact {
  return {
    killerHeroId: "vesper-syllabus",
    victimHeroId: "azazel-3",
    victimColonyId: VICTIM_COLONY,
    victimKind: "player",
    venue: "beachhead",
    ...over,
  };
}

describe("kill ranks — the grant (§4.1)", () => {
  test("a beachhead down of an enemy player hero pays a rank", () => {
    const killer = hero("vesper-syllabus");
    const st = stateWith([killer]);
    const res = recordHeroDowned(st, KILLER_COLONY, down());
    expect(res.granted).toBe(true);
    if (res.granted) {
      expect(res.ranks).toBe(1);
      expect(res.bonusPct).toBe(2.5);
    }
    expect(killRankCount(killer)).toBe(1);
    expect(killer.killRankPairs).toEqual([killRankPairKey(VICTIM_COLONY, "azazel-3")]);
  });

  test("pair-once: the same pair never pays twice, ever", () => {
    const killer = hero("vesper-syllabus");
    const st = stateWith([killer]);
    expect(recordHeroDowned(st, KILLER_COLONY, down()).granted).toBe(true);
    const again = recordHeroDowned(st, KILLER_COLONY, down());
    expect(again.granted).toBe(false);
    expect(killRankCount(killer)).toBe(1);
    expect(killer.killRankPairs).toHaveLength(1);
  });

  test("pair-once is per KILLER: a different killer gets paid on the same victim", () => {
    const killerB = hero("keeper-mend");
    const stB = stateWith([killerB]);
    const res = recordHeroDowned(stB, THIRD_COLONY, down({ killerHeroId: "keeper-mend" }));
    expect(res.granted).toBe(true);
    expect(killRankCount(killerB)).toBe(1);
  });

  test("the same killer is paid again on a NEW victim", () => {
    const killer = hero("vesper-syllabus");
    const st = stateWith([killer]);
    expect(recordHeroDowned(st, KILLER_COLONY, down()).granted).toBe(true);
    const res = recordHeroDowned(st, KILLER_COLONY, down({ victimHeroId: "brother-candle" }));
    expect(res.granted).toBe(true);
    expect(killRankCount(killer)).toBe(2);
    expect(killRankBonusPct(killer)).toBe(5);
  });

  test("PvP only: a Chorus hero-tier down pays nothing", () => {
    const killer = hero("vesper-syllabus");
    const st = stateWith([killer]);
    const res = recordHeroDowned(st, KILLER_COLONY, down({ victimKind: "chorus" }));
    expect(res.granted).toBe(false);
    expect(killRankCount(killer)).toBe(0);
    expect(killer.killRankPairs ?? []).toHaveLength(0);
  });

  test("beachhead only: raids, arena and arranged battles pay nothing", () => {
    for (const venue of ["raid", "arena", "arranged", "other"] as const) {
      const killer = hero("vesper-syllabus");
      const st = stateWith([killer]);
      const res = recordHeroDowned(st, KILLER_COLONY, down({ venue }));
      expect(res.granted).toBe(false);
      expect(killRankCount(killer)).toBe(0);
    }
  });

  test("your own colony's hero can never pay you", () => {
    const killer = hero("vesper-syllabus");
    const st = stateWith([killer]);
    const res = recordHeroDowned(st, KILLER_COLONY, down({ victimColonyId: KILLER_COLONY }));
    expect(res.granted).toBe(false);
    expect(killRankCount(killer)).toBe(0);
  });

  test("a killer with no live roster record cannot be paid", () => {
    const st = stateWith([]);
    const res = recordHeroDowned(st, KILLER_COLONY, down());
    expect(res.granted).toBe(false);
  });
});

describe("kill ranks — the growth (no cap, additive)", () => {
  test("the multiplier stacks additively per rank", () => {
    const h = hero("vesper-syllabus");
    expect(killRankMultiplier(h)).toBe(1);
    h.killRanks = 1;
    expect(killRankMultiplier(h)).toBeCloseTo(1.025, 10);
    h.killRanks = 10;
    expect(killRankMultiplier(h)).toBeCloseTo(1.25, 10);
    expect(killRankBonusPct(h)).toBe(25);
    // §4.1's own far end: forty downs carry +100% — no ceiling anywhere.
    h.killRanks = 40;
    expect(killRankMultiplier(h)).toBeCloseTo(2, 10);
    expect(KILL_RANKS_CONFIG.bonusPerRank).toBe(0.025);
  });

  test("effective attributes scale every axis by the multiplier", () => {
    const h = hero("vesper-syllabus");
    h.attributes = { power: 10, guard: 8, craft: 4, presence: 6 };
    expect(effectiveHeroAttributes(h)).toEqual({ power: 10, guard: 8, craft: 4, presence: 6 });
    h.killRanks = 10;
    expect(effectiveHeroAttributes(h)).toEqual({ power: 12.5, guard: 10, craft: 5, presence: 7.5 });
  });

  test("pair-paid reads the ledger, per victim colony + hero", () => {
    const h = hero("vesper-syllabus");
    expect(killRankPairPaid(h, VICTIM_COLONY, "azazel-3")).toBe(false);
    h.killRankPairs = [killRankPairKey(VICTIM_COLONY, "azazel-3")];
    expect(killRankPairPaid(h, VICTIM_COLONY, "azazel-3")).toBe(true);
    // Same hero NAME under a different commander is a different pair.
    expect(killRankPairPaid(h, THIRD_COLONY, "azazel-3")).toBe(false);
  });
});

describe("kill ranks — soul-growth persistence", () => {
  test("ranks and pair records survive a save round-trip", () => {
    const killer = hero("vesper-syllabus");
    const st = stateWith([killer]);
    recordHeroDowned(st, KILLER_COLONY, down());
    recordHeroDowned(st, KILLER_COLONY, down({ victimHeroId: "brother-candle" }));
    const back = JSON.parse(serialize(st)) as GameState;
    const unit = (back.earnedHeroes ?? [])[0];
    expect(unit && killRankCount(unit)).toBe(2);
    expect(unit && killRankPairPaid(unit, VICTIM_COLONY, "azazel-3")).toBe(true);
    // And the reloaded ledger still refuses the rematch.
    const res = recordHeroDowned(back, KILLER_COLONY, down());
    expect(res.granted).toBe(false);
  });

  test("a season turn never touches ranks or pair records", () => {
    const killer = hero("vesper-syllabus");
    killer.killRanks = 7;
    killer.killRankPairs = [killRankPairKey(VICTIM_COLONY, "azazel-3")];
    const st = { seasonId: "season-1", earnedHeroes: [killer] } as unknown as GameState;
    const res = rolloverSeason(st, "season-2", NOW);
    expect(res).not.toBeNull();
    expect(killRankCount(killer)).toBe(7);
    expect(killer.killRankPairs).toEqual([killRankPairKey(VICTIM_COLONY, "azazel-3")]);
  });

  test("losing the hero's gear (hp01 untouched fields) never reads ranks away", () => {
    // The Fall takes gear, never soul-growth: ranks live beside hp01 and
    // nothing in the wound layer writes them.
    const h = hero("vesper-syllabus");
    h.killRanks = 3;
    h.hp01 = 0;
    expect(killRankCount(h)).toBe(3);
    expect(killRankBonusPct(h)).toBe(7.5);
  });
});

describe("kill ranks — into the fight and onto the sheet", () => {
  test("snapshotHero carries the effective attributes; power grows with ranks", () => {
    const h = hero("vesper-syllabus");
    const base = snapshotHero(h);
    expect(base.attributes).toEqual(h.attributes);
    const basePower = heroUnitPower(base);
    h.killRanks = 10;
    const ranked = snapshotHero(h);
    expect(ranked.attributes.power).toBeCloseTo(h.attributes.power * 1.25, 3);
    expect(ranked.attributes.guard).toBeCloseTo(h.attributes.guard * 1.25, 3);
    expect(heroUnitPower(ranked)).toBeGreaterThan(basePower);
  });

  test("the Hall roster surfaces the count and the %", () => {
    const h = hero("vesper-syllabus");
    h.killRanks = 4;
    const entry = buildHeroRoster([h]).find((e) => e.def.id === "vesper-syllabus");
    expect(entry?.killRanks).toBe(4);
    expect(entry?.killRankBonusPct).toBe(10);
    const fresh = buildHeroRoster([hero("keeper-mend")]).find((e) => e.def.id === "keeper-mend");
    expect(fresh?.killRanks).toBe(0);
    expect(fresh?.killRankBonusPct).toBe(0);
  });
});
