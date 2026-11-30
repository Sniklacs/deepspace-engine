// charge.test.ts — CHARGE THE LINE equation proof (owner 2026-10-22).
// The break/hold call is FACTORED, not flipped: charge weight (attack ×
// health × rank) against line weight (defense × health × rank, Wardens
// soaking), with the Luck Factor's ±20% — the grace of the Oracle —
// bending the comparison. These tests pin the owner's shape: heavier /
// fresher / higher-rank breaks a weaker line; a stronger line holds and
// the +50% casualty bonus applies; the Luck Factor can flip a near-even
// fight and cannot flip a lopsided one; fresh Wardens are the charge
// squad the doctrine says they are.
// Run: bun test site/src/game/war/charge.test.ts

import { describe, expect, test } from "bun:test";
import {
  CASUALTY_BONUS_MULT,
  CASUALTY_BONUS_S,
  LUCK_FACTOR,
  casualtyBonusMult,
  chargeWeight,
  combatantOf,
  haloRankFactor,
  lineWeight,
  luckedWeight,
  engagementRangeWorld,
  resolveCharge,
  type ChargeCombatant,
} from "./charge";
import type { SceneUnit } from "./battle-scene-model";

const C = (attack: number, defense: number, hp01 = 1, quality = 1): ChargeCombatant => ({
  attack,
  defense,
  hp01,
  quality,
});
const squad = (n: number, c: ChargeCombatant): ChargeCombatant[] =>
  Array.from({ length: n }, () => ({ ...c }));

function sceneUnit(kind: SceneUnit["kind"], hp01: number, tier: 1 | 2 | 3 | 4 = 2): SceneUnit {
  return {
    id: "u",
    side: "attacker",
    kind,
    tier,
    vector: "MAIN",
    squadId: "A0",
    x: 0.75,
    y: 1,
    tx: 0.75,
    ty: 0.5,
    hp01,
    state: "holding",
    enterAtS: 0,
  };
}

describe("the weights — factored, never flipped", () => {
  test("charge weight = Σ attack × health × quality; line weight = Σ defense × health × quality", () => {
    expect(chargeWeight([C(1.3, 1), C(1.3, 1, 0.5), C(1, 1.3, 1, 2)])).toBeCloseTo(1.3 + 0.65 + 2, 10);
    expect(lineWeight([C(1, 1.6), C(1.3, 1, 0.25)])).toBeCloseTo(1.6 + 0.25, 10);
  });

  test("wounds reduce weight: the same squad at half health weighs half", () => {
    const fresh = squad(6, C(1.3, 1, 1));
    const worn = squad(6, C(1.3, 1, 0.5));
    expect(chargeWeight(worn)).toBeCloseTo(chargeWeight(fresh) / 2, 10);
  });

  test("the ladder step: each Halo is +20% (design/troop-experience.md §2)", () => {
    expect(haloRankFactor(0)).toBe(1);
    expect(haloRankFactor(1)).toBeCloseTo(1.2, 10);
    expect(haloRankFactor(5)).toBeCloseTo(2, 10);
  });

  test("rank factors in on both sides: an elite-quality charge outweighs green troops at equal counts", () => {
    const elites = squad(8, C(1.3, 1, 1, haloRankFactor(2))); // Reaver profile, Elite + 2 Halos
    const green = squad(8, C(1, 1.3, 1, 1)); // Bulwark profile holding the line
    const res = resolveCharge(elites, green, 0.5, 0.5); // neutral luck
    expect(res.breaks).toBe(true);
    expect(res.chargeWeight).toBeGreaterThan(res.lineWeight);
  });
});

describe("break or hold", () => {
  test("a heavier, fresher charge breaks a weaker line at BOTH luck extremes", () => {
    const charge = squad(10, C(1.3, 1)); // 13.0
    const line = squad(5, C(1, 1.3)); // 6.5
    expect(resolveCharge(charge, line, 0, 0.999).breaks).toBe(true); // worst luck vs best luck
    expect(resolveCharge(charge, line, 0.999, 0).breaks).toBe(true);
    expect(resolveCharge(charge, line, 0.5, 0.5).breaks).toBe(true);
  });

  test("a stronger line HOLDS at both luck extremes — and the casualty bonus is the price", () => {
    const charge = squad(5, C(1.3, 1)); // 6.5
    const line = squad(10, C(1, 1.3)); // 13.0
    expect(resolveCharge(charge, line, 0.999, 0).breaks).toBe(false); // best luck can't save it
    expect(resolveCharge(charge, line, 0, 0.999).breaks).toBe(false);
    // The bonus itself: +50% damage taken while the exposure runs.
    expect(CASUALTY_BONUS_MULT).toBe(1.5);
    expect(CASUALTY_BONUS_S).toBeGreaterThan(0);
    const exposed = { casualtyBonusUntilS: 100 };
    expect(casualtyBonusMult(exposed, 50)).toBe(1.5);
    expect(casualtyBonusMult(exposed, 99.9)).toBe(1.5);
    expect(casualtyBonusMult(exposed, 100)).toBe(1); // the window has run out
    expect(casualtyBonusMult({}, 50)).toBe(1); // never exposed
  });

  test("an undefended stretch (no line weight) breaks — there is nothing to hold it", () => {
    expect(resolveCharge(squad(3, C(1, 1)), [], 0, 0.999).breaks).toBe(true);
  });

  test("exactly equal lucked weights HOLD — the line keeps the benefit of the doubt", () => {
    const even = squad(6, C(1, 1));
    expect(resolveCharge(even, squad(6, C(1, 1)), 0.5, 0.5).breaks).toBe(false);
  });
});

describe("THE LUCK FACTOR — the grace of the Oracle (±20%, acknowledged)", () => {
  test("the band is exactly ±20%", () => {
    expect(LUCK_FACTOR).toBe(0.2);
    expect(luckedWeight(100, 0)).toBeCloseTo(80, 10);
    expect(luckedWeight(100, 0.5)).toBeCloseTo(100, 10);
    expect(luckedWeight(100, 0.999999)).toBeCloseTo(120, 3);
    expect(luckedWeight(0, 0.999)).toBe(0); // no weight, no grace — zero stays zero
  });

  test("weights WITHIN the band can flip either way", () => {
    const charge = squad(10, C(1, 1)); // 10
    const line = squad(11, C(1, 1)); // 11 — the line is heavier, but within the band
    expect(resolveCharge(charge, line, 0.999, 0).breaks).toBe(true); // her grace with the charge
    expect(resolveCharge(charge, line, 0, 0.999).breaks).toBe(false); // her grace with the line
  });

  test("weights FAR outside the band cannot flip, however the rolls fall", () => {
    const charge = squad(10, C(1, 1)); // 10 → at most 12
    const line = squad(20, C(1, 1)); // 20 → at least 16
    expect(resolveCharge(charge, line, 0.999, 0).breaks).toBe(false);
    const rout = squad(20, C(1, 1));
    const token = squad(10, C(1, 1));
    expect(resolveCharge(rout, token, 0, 0.999).breaks).toBe(true);
  });
});

describe("the doctrine the equation teaches (owner 2026-10-22)", () => {
  test("a Warden-heavy FRESH squad outperforms a worn one in the same charge", () => {
    const freshWardens = Array.from({ length: 6 }, () => combatantOf(sceneUnit("warden", 1)));
    const wornWardens = Array.from({ length: 6 }, () => combatantOf(sceneUnit("warden", 0.35)));
    expect(chargeWeight(freshWardens)).toBeGreaterThan(chargeWeight(wornWardens) * 2.5);
    // …and against a middling line, fresh breaks where worn is held.
    const line = Array.from({ length: 4 }, () => combatantOf(sceneUnit("bulwark", 0.8)));
    expect(resolveCharge(freshWardens, line, 0.5, 0.5).breaks).toBe(true);
    expect(resolveCharge(wornWardens, line, 0.5, 0.5).breaks).toBe(false);
  });

  test("Wardens count on the line per their soak role: a Warden line outweighs a Reaver line at equal strength", () => {
    const wardenLine = Array.from({ length: 6 }, () => combatantOf(sceneUnit("warden", 1)));
    const reaverLine = Array.from({ length: 6 }, () => combatantOf(sceneUnit("reaver", 1)));
    expect(lineWeight(wardenLine)).toBeGreaterThan(lineWeight(reaverLine));
    // Mirror image on attack: the Reaver charge outweighs the Warden charge.
    expect(chargeWeight(reaverLine)).toBeGreaterThan(chargeWeight(wardenLine));
  });

  test("a fresh squad weighs full; the same squad ground down weighs its wounds", () => {
    const full = Array.from({ length: 8 }, () => combatantOf(sceneUnit("reaver", 1)));
    const ground = Array.from({ length: 8 }, () => combatantOf(sceneUnit("reaver", 0.4)));
    expect(chargeWeight(ground)).toBeCloseTo(chargeWeight(full) * 0.4, 10);
  });
});


// ============================================================================
// engagementRangeWorld — the battle scene reads the SAME Consistent
// Range table (owner 2026-11-02), in world units (100 m per unit).
// ============================================================================
describe("engagementRangeWorld — the scene's read of the one table", () => {
  test("troop kinds convert from TROOP_RANGE_M", () => {
    expect(engagementRangeWorld("longeye")).toBe(10);
    expect(engagementRangeWorld("thunder")).toBe(5);
    expect(engagementRangeWorld("warden")).toBe(2);
    expect(engagementRangeWorld("bulwark")).toBe(1);
    expect(engagementRangeWorld("reaver")).toBe(1);
  });
  test("non-troop bodies keep the close band (dropship / turret)", () => {
    expect(engagementRangeWorld("dropship")).toBe(0.45);
    expect(engagementRangeWorld("turret")).toBe(0.45);
  });
});
