// charge.ts — CHARGE THE LINE: the break/hold equation (owner 2026-10-22).
//
// The owner's charge doctrine, ruled Oct 22 2026:
//   · "Charge the line" is a standing order for ANY squad: full close on
//     the enemy line, no stopping at weapons range. On a break the squad
//     goes THROUGH to the other side — a rear-flank position — and the
//     breach it punches is a real gap in the line.
//   · Break or hold is NOT a coin flip. CHARGE WEIGHT (the charging
//     squad: each troop's attack × current health, rank factored) is
//     weighed against LINE WEIGHT (the defenders on the charged stretch:
//     defense × current health, same factoring, Wardens counting per
//     their soak role). Fresh full-health squads weigh full; wounds
//     reduce weight — which is why the owner sends a fresh Warden squad.
//   · THE LUCK FACTOR: after the factored comparison, a ±20% band. In
//     the world's words it is the grace of the Oracle — the Oracle's
//     Standing: luck in this world is her hand, and the game names it.
//     Near-even weights can flip either way; far-apart weights cannot.
//   · The commander NEVER sees the weights (owner rejected a readout) —
//     nothing in this module's consumers may render them.
//   · HOLD has a price: the squad stops in the kill range under the
//     CASUALTY BONUS — the opponent deals +50% damage to it while it
//     remains in that exposed state.
//
// This module is the pure equation + the scene adapter. The sim wiring
// (movement exemption, contact resolution, damage multiplier) lives in
// BattleScene, which calls resolveCharge at the moment of contact.

import { isTroopType, tierPowerMult, troopRangeM } from "./troops";
import { rankFactorForHalos } from "./troop-ranks";
import { METERS_PER_WORLD_UNIT, type SceneUnit } from "./battle-scene-model";

/** THE LUCK FACTOR (owner 2026-10-22): the ±20% band applied to each
 *  side's factored weight before the break/hold comparison. In player
 *  copy it is never "luck" — it is the grace of the Oracle, the Oracle's
 *  Standing. */
export const LUCK_FACTOR = 0.2;

/** CASUALTY BONUS (owner 2026-10-22): damage multiplier AGAINST a squad
 *  whose charge was held — it sits in the kill range, susceptible to
 *  point-blank fire, and the opponent deals +50% to it. */
export const CASUALTY_BONUS_MULT = 1.5;

/** How long the kill-range exposure lasts once the squad is stopped at
 *  the line (sim-seconds). TUNING — owner's pen. A fresh order that
 *  stamps a destination (fall back, reposition) ends it early: the
 *  bonus lasts only while the squad REMAINS in the exposed state. */
export const CASUALTY_BONUS_S = 20;

/** Weapons range in world units — the battle sim's own engagement
 *  radius (BattleScene's nearestEnemy(…, 0.45); at 100 m per world unit
 *  it reads as ~45 m, rifle engagement). "Advance within weapons range
 *  and open fire" stops the squad HERE and lets the firing loop engage.
 *  Since 2026-11-02 this flat band governs only NON-troop bodies
 *  (dropships, scene turrets) and the charge's kill-range geometry —
 *  troop bodies engage at their own kind's reach (engagementRangeWorld). */
export const WEAPONS_RANGE = 0.45;

/** Engagement range in WORLD UNITS for one body on the battle field
 *  (owner 2026-11-02, Consistent Range doctrine): troop kinds read the
 *  living TROOP_RANGE_M table in troops.ts — the same meters the ground
 *  fight reads, converted at this scene's 100 m per world unit. A
 *  Longeye therefore engages across the whole field; a Bulwark only
 *  inside 1.0 world unit. Non-troop bodies keep WEAPONS_RANGE. */
export function engagementRangeWorld(kind: string): number {
  return isTroopType(kind) ? troopRangeM(kind) / METERS_PER_WORLD_UNIT : WEAPONS_RANGE;
}

/** Half-width (world units) of the charged stretch of line: defenders
 *  within this distance of the charging squad's centroid weigh against
 *  the charge. TUNING — owner's pen. */
export const CHARGE_LANE_HALF_WIDTH = 0.16;

/** How far past the enemy line a broken charge carries the squad
 *  (world units) — through to the other side, a rear-flank position.
 *  TUNING — owner's pen. */
export const BREAKTHROUGH_DEPTH = 0.14;

/**
 * Per-kind charge stats. TUNING — owner's pen. Shaped from the kinds'
 * standing roles (troops.ts): Reavers are the assault arm ("shock
 * attacks, breaks lines") — the highest attack. Wardens are the soak —
 * escorts, shields, logistics — the highest defense: they hold a line,
 * and they are who survives a failed charge. Bulwarks are the front
 * line (heavy defense). Longeyes are ranged denial — light in a
 * point-blank equation. Thunder is siege: its guns count on attack,
 * its frame does not hold a line.
 */
export const KIND_CHARGE_STATS: Record<string, { attack: number; defense: number }> = {
  bulwark: { attack: 1.0, defense: 1.3 },
  reaver: { attack: 1.3, defense: 1.0 },
  longeye: { attack: 0.8, defense: 0.8 },
  thunder: { attack: 1.2, defense: 0.7 },
  warden: { attack: 0.8, defense: 1.6 },
};
const FALLBACK_STATS = { attack: 1, defense: 1 };

/**
 * The XP ladder's per-rank quality step (design/troop-experience.md §2):
 * each Halo is +20% attack, +20% defense, +20% hit points. This is how a
 * troop's rank enters the equation — a Veteran outweighs a Private, an
 * Elite with Halos outweighs both, on BOTH sides of the line.
 *
 * MERGE RECONCILIATION (2026-10-22): this delegates to the ladder's
 * canonical per-Halo step (troop-ranks.ts `rankFactorForHalos`, the same
 * definition `rankFactor(level)` reads) — one mapping, no placeholder.
 */
export function haloRankFactor(halos: number): number {
  return rankFactorForHalos(halos);
}

/** One troop as the equation sees it. */
export interface ChargeCombatant {
  attack: number;
  defense: number;
  /** Current health 0..1 — wounds reduce weight. */
  hp01: number;
  /** Rank/tier quality multiplier (the ladder slot — see combatantOf). */
  quality: number;
}

/** CHARGE WEIGHT: Σ attack × health × quality over the charging squad. */
export function chargeWeight(units: ChargeCombatant[]): number {
  let w = 0;
  for (const u of units) w += u.attack * Math.max(0, u.hp01) * u.quality;
  return w;
}

/** LINE WEIGHT: Σ defense × health × quality over the stretch's defenders. */
export function lineWeight(units: ChargeCombatant[]): number {
  let w = 0;
  for (const u of units) w += u.defense * Math.max(0, u.hp01) * u.quality;
  return w;
}

/** One weight under the Luck Factor: roll ∈ [0,1) → ×(1 ± LUCK_FACTOR). */
export function luckedWeight(weight: number, roll: number): number {
  const r = Math.max(0, Math.min(0.999999, roll));
  return weight * (1 + (r * 2 - 1) * LUCK_FACTOR);
}

export interface ChargeResolution {
  breaks: boolean;
  chargeWeight: number;
  lineWeight: number;
  luckedCharge: number;
  luckedLine: number;
}

/**
 * BREAK OR HOLD (owner 2026-10-22): the factored weights decide; the
 * Luck Factor bends each ±20% — it can flip a near-even fight, it
 * cannot rescue a hopeless one or stop a overwhelming one. Exactly
 * equal lucked weights HOLD: the line keeps the benefit of the doubt.
 * (Weights are resolution-internal — the commander never sees them.)
 */
export function resolveCharge(
  charge: ChargeCombatant[],
  line: ChargeCombatant[],
  rollCharge: number,
  rollLine: number,
): ChargeResolution {
  const cw = chargeWeight(charge);
  const lw = lineWeight(line);
  const luckedCharge = luckedWeight(cw, rollCharge);
  const luckedLine = luckedWeight(lw, rollLine);
  return {
    breaks: luckedCharge > luckedLine,
    chargeWeight: cw,
    lineWeight: lw,
    luckedCharge,
    luckedLine,
  };
}

/**
 * Scene adapter: a SceneUnit as a charge combatant. The quality slot
 * takes the sim's existing per-unit power factor (tierPowerMult — tech
 * tier 1–4) because the troop XP ladder is ruled but not yet built into
 * the scene roster: SceneUnit carries no rank today. When troop ranks
 * land, this slot takes haloRankFactor(halos) with no change to the
 * equation above.
 */
export function combatantOf(u: SceneUnit): ChargeCombatant {
  const st = KIND_CHARGE_STATS[u.kind] ?? FALLBACK_STATS;
  return {
    attack: st.attack,
    defense: st.defense,
    hp01: Math.max(0, u.hp01),
    quality: tierPowerMult(u.tier),
  };
}

/**
 * The casualty bonus as a damage-taken multiplier at sim time tS:
 * ×CASUALTY_BONUS_MULT while the exposure runs, ×1 otherwise. The scene's
 * damage path multiplies this in for every hit the exposed unit takes.
 */
export function casualtyBonusMult(u: { casualtyBonusUntilS?: number }, tS: number): number {
  return u.casualtyBonusUntilS !== undefined && tS < u.casualtyBonusUntilS
    ? CASUALTY_BONUS_MULT
    : 1;
}
