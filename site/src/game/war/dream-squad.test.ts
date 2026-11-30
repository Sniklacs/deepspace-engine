// DREAM SQUAD (owner Oct 22 2026) — the all-or-nothing gate and the
// five bonuses, tested at the pure seams the scene sim composes.
import { describe, expect, test } from "bun:test";
import {
  DREAM_ATTRITION_MUL,
  DREAM_DAMAGE_MUL,
  DREAM_DEFENSE_MUL,
  DREAM_HEALTH_MUL,
  DREAM_SPEED_MUL,
  dreamAttritionAmount,
  dreamDamageMul,
  dreamDefenseDivisor,
  dreamHealthScale,
  dreamLedgerAmount,
  dreamSpeedMul,
  dreamSquadStatus,
  dreamSquadStatusForCounts,
  stampDreamSquads,
} from "./dream-squad";
import { ELITE_RANK } from "./troop-ranks";

const ELITE = { rank: ELITE_RANK };
const ABOVE = { rank: ELITE_RANK + 1 };
const PRIVATE = { rank: 2 };
const RUNT = { rank: 0 };
const UNRANKED = {};

describe("the gate — all-or-nothing (owner: one Cadet/Private/Runt kills it)", () => {
  test("an all-Elite squad is a Dream Squad", () => {
    const s = dreamSquadStatus([ELITE, ELITE, ABOVE, ELITE]);
    expect(s.dream).toBe(true);
    expect(s.belowElite).toBe(0);
    expect(s.total).toBe(4);
  });

  test("swap in ONE Private and every bonus is gone", () => {
    const s = dreamSquadStatus([ELITE, ELITE, PRIVATE, ELITE]);
    expect(s.dream).toBe(false);
    expect(s.belowElite).toBe(1);
  });

  test("a Runt kills it too, and an unranked member counts as the first rung", () => {
    expect(dreamSquadStatus([ELITE, RUNT]).dream).toBe(false);
    expect(dreamSquadStatus([ELITE, UNRANKED]).dream).toBe(false);
    expect(dreamSquadStatus([ELITE, UNRANKED]).belowElite).toBe(1);
  });

  test("an empty squad is not a Dream Squad", () => {
    expect(dreamSquadStatus([]).dream).toBe(false);
  });

  test("counted groups: one below-Elite troop in a big pick kills it", () => {
    const s = dreamSquadStatusForCounts([
      { rank: ELITE_RANK, count: 11 },
      { rank: 2, count: 1 },
    ]);
    expect(s.dream).toBe(false);
    expect(s.total).toBe(12);
    expect(s.belowElite).toBe(1);
    const ok = dreamSquadStatusForCounts([{ rank: ELITE_RANK, count: 12 }]);
    expect(ok.dream).toBe(true);
  });
});

describe("the bonuses — the owner's exact numbers (20/20/20/40/15)", () => {
  test("constants carry his figures", () => {
    expect(DREAM_DAMAGE_MUL).toBe(1.2);
    expect(DREAM_DEFENSE_MUL).toBe(1.2);
    expect(DREAM_HEALTH_MUL).toBe(1.2);
    expect(DREAM_ATTRITION_MUL).toBe(1.4);
    expect(DREAM_SPEED_MUL).toBe(1.15);
  });

  test("unit multipliers read the dream flag only", () => {
    expect(dreamDamageMul({ dream: true })).toBe(1.2);
    expect(dreamDamageMul({})).toBe(1);
    expect(dreamDefenseDivisor({ dream: true })).toBe(1.2);
    expect(dreamHealthScale({ dream: true })).toBe(1.2);
    expect(dreamSpeedMul({ dream: true })).toBe(1.15);
    expect(dreamSpeedMul({ dream: false })).toBe(1);
  });

  test("attrition mapping: dream-sourced ledger amounts accrue ×1.4 in the attrition step", () => {
    // The scene's attrition IS the ledger step (ATTRITION_SCALE in
    // BattleScene's dealDamage). Non-dream: base × scale, untouched.
    expect(dreamAttritionAmount(10, 0.6, false)).toBe(6);
    // Dream: the attrition step itself runs 40% faster.
    expect(dreamAttritionAmount(10, 0.6, true)).toBeCloseTo(10 * 0.6 * 1.4, 10);
  });

  test("full ledger composition: damage ×1.2 THEN attrition ×1.4 — distinct factors", () => {
    expect(dreamLedgerAmount(10, 0.6, false)).toBe(6);
    expect(dreamLedgerAmount(10, 0.6, true)).toBeCloseTo(10 * 1.2 * 0.6 * 1.4, 10);
  });
});

describe("stampDreamSquads — scene construction", () => {
  const unit = (squadId: string, rank?: number): { squadId: string; rank?: number; dream?: boolean } => ({ squadId, rank });

  test("stamps only the all-Elite squad", () => {
    const units = [
      unit("A0", ELITE_RANK), unit("A0", ELITE_RANK),
      unit("A1", ELITE_RANK), unit("A1", 2), // one Private — dead
      unit("D", ELITE_RANK),
    ];
    const qualified = stampDreamSquads(units);
    expect(qualified.sort()).toEqual(["A0", "D"]);
    expect(units[0].dream).toBe(true);
    expect(units[2].dream).toBeUndefined();
  });

  test("unranked squads never stamp", () => {
    const units = [unit("A0"), unit("A0")];
    expect(stampDreamSquads(units)).toEqual([]);
    expect(units[0].dream).toBeUndefined();
  });
});
