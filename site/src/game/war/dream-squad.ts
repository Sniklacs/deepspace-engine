// DREAM SQUAD (owner Oct 22 2026) — the pinnacle of the specials: a
// squad built ENTIRELY of Elite-status troops (every member Elite or
// above on the XP ladder) becomes a DREAM SQUAD and gains, ON TOP of
// all existing bonuses:
//
//     +20% damage dealt        +20% defense
//     +20% health              +40% attrition rate against the opponent
//     +15% movement speed
//
// THE GATE IS ALL-OR-NOTHING (the owner's words): "If you have any
// Cadet or Private or Runt in that squad it kills the whole bonus" —
// ONE member below Elite and every bonus is dead. No partial credit.
//
// Detection reads the squad's REAL member ranks (the rank axis in
// troop-ranks.ts — server/battle state, never a UI guess). The ladder's
// accrual is not built yet, so today every member resolves to the first
// rung and no live squad qualifies; the machinery is complete and
// activates the day ranks are stamped.
//
// WHERE THE BONUSES LAND (the scene sim's shared stat points, so any
// system reading the same points — e.g. voice charge weights — sees
// the same squad):
//   • damage dealt — BattleScene's dealDamage choke point: every
//     damage event in the scene enters the ledger through it, and the
//     shooter's dream flag scales the amount by DREAM_DAMAGE_MUL.
//   • attrition — the same choke point: ATTRITION_SCALE is the scene's
//     attrition quantity (the ledgered damage-over-time pressure), and
//     dream-sourced amounts accrue DREAM_ATTRITION_MUL on top of it.
//     Attrition is therefore mapped onto the engine's real attrition
//     path, not a parallel number.
//   • defense — dmgTakenMul (the sim's damage-taken multiplier, beside
//     cover and the Chorus hold bonus): a Dream unit's incoming damage
//     is divided by DREAM_DEFENSE_MUL (a ×1.2 defense stat).
//   • health — flushDamage divides applied hull damage by the unit's
//     health scale: a Dream unit's effective pool is DREAM_HEALTH_MUL
//     (hp01 is normalized in the scene, so pool size IS the divisor).
//   • speed — the sim's per-kind movement step, scaled by
//     DREAM_SPEED_MUL.
// The war-layer battle engine's ratified B4 strength formula
// (battle-engine.ts: "INPUTS (the complete list)") is deliberately NOT
// touched — that formula is owner-ratified closed.

import { isEliteRank, rankOf } from "./troop-ranks";

export const DREAM_DAMAGE_MUL = 1.2;
export const DREAM_DEFENSE_MUL = 1.2;
export const DREAM_HEALTH_MUL = 1.2;
export const DREAM_ATTRITION_MUL = 1.4;
export const DREAM_SPEED_MUL = 1.15;

/** Anything carrying a resolved rank (a pick, a placed unit, a scene
 *  unit, a cohort line) can be a Dream Squad member record. */
export interface RankedMember {
  rank?: number;
}

export interface DreamSquadStatus {
  /** True only when the squad has members and EVERY one is Elite+. */
  dream: boolean;
  /** Total members counted. */
  total: number;
  /** Members below Elite — 0 is required; the UI's why-line number. */
  belowElite: number;
  /** Members at Elite or above. */
  eliteOrAbove: number;
}

/**
 * The all-or-nothing gate over a list of single members. Pure.
 * An empty squad is NOT a Dream Squad (no members, no bonus).
 */
export function dreamSquadStatus(members: readonly RankedMember[]): DreamSquadStatus {
  let belowElite = 0;
  let eliteOrAbove = 0;
  for (const m of members) {
    if (isEliteRank(rankOf(m))) eliteOrAbove += 1;
    else belowElite += 1;
  }
  return {
    dream: members.length > 0 && belowElite === 0,
    total: members.length,
    belowElite,
    eliteOrAbove,
  };
}

/**
 * The gate over counted groups (composition picks: N troops at one
 * rank). One below-Elite troop in any group kills the whole bonus —
 * the same all-or-nothing rule, counted honestly.
 */
export function dreamSquadStatusForCounts(
  groups: readonly { rank?: number; count: number }[],
): DreamSquadStatus {
  let belowElite = 0;
  let eliteOrAbove = 0;
  for (const g of groups) {
    const n = Math.max(0, Math.trunc(g.count));
    if (n === 0) continue;
    if (isEliteRank(rankOf(g))) eliteOrAbove += n;
    else belowElite += n;
  }
  const total = belowElite + eliteOrAbove;
  return { dream: total > 0 && belowElite === 0, total, belowElite, eliteOrAbove };
}

/** A unit-shaped flag carrier (scene units carry `dream` once stamped). */
export interface DreamFlagged {
  dream?: boolean;
}

export const isDream = (u: DreamFlagged | null | undefined): boolean => u?.dream === true;

/** Damage a Dream shooter deals — ×1.2; anyone else unchanged. */
export function dreamDamageMul(u: DreamFlagged | null | undefined): number {
  return isDream(u) ? DREAM_DAMAGE_MUL : 1;
}

/** Incoming damage divisor from defense — a Dream unit's ×1.2 defense
 *  stat reads as damage taken ÷ 1.2 (the same shape as tier ratios). */
export function dreamDefenseDivisor(u: DreamFlagged | null | undefined): number {
  return isDream(u) ? DREAM_DEFENSE_MUL : 1;
}

/** Effective health pool scale — Dream units soak ×1.2 in the
 *  normalized-hp scene (applied damage is divided by this). */
export function dreamHealthScale(u: DreamFlagged | null | undefined): number {
  return isDream(u) ? DREAM_HEALTH_MUL : 1;
}

/** Movement step scale — Dream squads move ×1.15. */
export function dreamSpeedMul(u: DreamFlagged | null | undefined): number {
  return isDream(u) ? DREAM_SPEED_MUL : 1;
}

/**
 * The attrition mapping, at the scene's one attrition choke point:
 * dealDamage scales EVERY amount by ATTRITION_SCALE before it enters
 * the damage ledger — that ledgered pressure is the engine's attrition.
 * A Dream shooter's amounts carry a further ×1.4: their attrition
 * accrues 40% faster against the opponent. Pure, so the mapping is
 * testable without the sim.
 */
export function dreamAttritionAmount(baseAmount: number, attritionScale: number, srcDream: boolean): number {
  return baseAmount * attritionScale * (srcDream ? DREAM_ATTRITION_MUL : 1);
}

/** Full ledger amount for one damage event: damage bonus first, then
 *  the attrition step. Pure — BattleScene composes exactly this. */
export function dreamLedgerAmount(baseAmount: number, attritionScale: number, srcDream: boolean): number {
  return dreamAttritionAmount(baseAmount * (srcDream ? DREAM_DAMAGE_MUL : 1), attritionScale, srcDream);
}

/**
 * Stamp `dream` onto every member of each qualifying squad in a built
 * scene. Groups by squadId; a squad qualifies only with ≥1 living-side
 * member record and every member Elite+. Mutates the units in place
 * (scene construction does the same for staging fields). Returns the
 * qualifying squad ids.
 */
export function stampDreamSquads<T extends RankedMember & DreamFlagged & { squadId: string }>(
  units: T[],
): string[] {
  const bySquad = new Map<string, T[]>();
  for (const u of units) {
    const list = bySquad.get(u.squadId) ?? [];
    list.push(u);
    bySquad.set(u.squadId, list);
  }
  const qualified: string[] = [];
  for (const [squadId, members] of bySquad) {
    if (dreamSquadStatus(members).dream) {
      for (const u of members) u.dream = true;
      qualified.push(squadId);
    }
  }
  return qualified;
}
