// THE FIRST-FIGHT LADDER (owner Nov 26 2026) — the First Fight button
// is a ladder: clear the fight and the button offers the SECOND FIGHT,
// then the third, the fourth, on up. This module is the ladder's whole
// server truth: the per-colony record, the judged victory award (hero
// XP + troop XP + codices/warplates), and the RESET — the comeback.
//
// THE LEDGER (the design's spine): everything the ladder pays in XP is
// banked in its OWN ledger beside the real pools — heroLedger per hero,
// cohortLedger per roster cohort. The reset takes 90% of exactly the
// ledger (LADDER_RESET_KEEP = 0.10 — STRUCK, the owner's number) and
// never a point earned anywhere else: deeds, marches, PvP and arena XP
// never enter the ledger, so they are never wagered. Codices and
// warplates are NOT XP and never enter the ledger either — they are
// paid into the colony's real balances and KEPT even on a reset; only
// their lifetime totals ride the record, as information (the Command
// Overview's Ladder stone reads them).
//
// THE JUDGE (no faucet): a victory pays only when (a) the claimed hero
// currently holds a ground-family post — the "ground" appointment, or
// the helm (the home ground's standing default), or the beachhead (that
// ground's own commander) — i.e. exactly a hero a ground could honestly
// stand in; and (b) the claimed level is highestCleared + 1, the one
// fight the ladder is offering. The ladder only points forward; the
// only way back down is the reset, at its struck price. Defeat pays
// nothing — the Fall is its own report.
//
// PAYOUT ORDER (owner, struck): PvP pays troops the most (troop-xp.ts's
// TROOP_XP_PER_BATTLE = 25 a survivor), the Arena the middle (≈13 via
// its drill factor), the ladder the floor — small fragments that grow
// as the climb deepens (pencils below, the owner's pen).

import { HERO_XP_SOURCES, grantHeroXpTo, heroLevel, type HeroUnit } from "../hero-xp";
import { ESCORT_CONFIG, accrueEscortExperience, assignedEscortId, escortHeroUnit } from "../escort";
import { accrueGroundFightXpToRoster, cohortXp, type CohortXpGain } from "../war/troop-xp";
import type { TroopType } from "../war/troops";
import type { GameState } from "../types";

// ============================================================================
// §1 CONFIG — struck constants named; pencils flagged PENCIL.
// ============================================================================

/** STRUCK (owner Nov 26 2026): codices paid for every ladder level won. */
export const LADDER_CODEX_PER_WIN = 1;
/** STRUCK: every 10th level won (10, 20, 30…) pays this many BONUS codices. */
export const LADDER_TENTH_CODEX_BONUS = 10;
/** STRUCK: every 10th level won also pays this many warplates. */
export const LADDER_TENTH_WARPLATE = 10;
/** STRUCK (owner Nov 26 2026, his self-correction — "not half, 90%"):
 *  the share of ladder-banked XP a reset KEEPS. The reset takes the rest. */
export const LADDER_RESET_KEEP = 0.10;

/** PENCIL — hero XP at ladder level 1: the sources table's own price
 *  for a first (hero-xp.ts heroDeedOrFirst = 25). */
export const LADDER_HERO_XP_BASE = HERO_XP_SOURCES.heroDeedOrFirst;
/** PENCIL — hero XP growth per level climbed (+2), and its nominal cap
 *  (grantHeroXpTo's 40/day caps clamp the real grant regardless). */
export const LADDER_HERO_XP_STEP = 2;
export const LADDER_HERO_XP_CAP = 40;
/** PENCIL — troop XP per surviving member per ladder fight: 8 at
 *  level 1 (the floor under PvP 25 / Arena ≈13), +1 per level, capped
 *  at 15. Crosses the arena rate at level 8 — the deep-climb premium,
 *  flagged for the owner's pen (cap 12 instead if the order must hold
 *  at every level). */
export const LADDER_TROOP_XP_BASE = 8;
export const LADDER_TROOP_XP_STEP = 1;
export const LADDER_TROOP_XP_CAP = 15;

/** Hero XP a victory at this ladder level offers (before the caps). */
export function ladderHeroXpForLevel(level: number): number {
  const l = Math.max(1, Math.trunc(level) || 1);
  return Math.min(LADDER_HERO_XP_CAP, LADDER_HERO_XP_BASE + LADDER_HERO_XP_STEP * (l - 1));
}

/** Troop XP per surviving member for a victory at this ladder level. */
export function ladderTroopXpForLevel(level: number): number {
  const l = Math.max(1, Math.trunc(level) || 1);
  return Math.min(LADDER_TROOP_XP_CAP, LADDER_TROOP_XP_BASE + LADDER_TROOP_XP_STEP * (l - 1));
}

/** Codices a victory at this level pays (the win + the tenth bonus). */
export function ladderCodicesForLevel(level: number): number {
  const l = Math.max(1, Math.trunc(level) || 1);
  return LADDER_CODEX_PER_WIN + (l % 10 === 0 ? LADDER_TENTH_CODEX_BONUS : 0);
}

/** Warplates a victory at this level pays (tenth levels only). */
export function ladderWarplatesForLevel(level: number): number {
  const l = Math.max(1, Math.trunc(level) || 1);
  return l % 10 === 0 ? LADDER_TENTH_WARPLATE : 0;
}

/** The ordinal the button speaks for levels 2–10; deeper levels read
 *  as a number (the view's "Fight {n}"). */
const LADDER_ORDINALS: Record<number, string> = {
  2: "Second", 3: "Third", 4: "Fourth", 5: "Fifth",
  6: "Sixth", 7: "Seventh", 8: "Eighth", 9: "Ninth", 10: "Tenth",
};
export function ladderOrdinalWord(level: number): string | null {
  return LADDER_ORDINALS[Math.trunc(level)] ?? null;
}

// ============================================================================
// §2 THE RECORD — per colony, lazily ensured.
// ============================================================================

export interface GroundLadderState {
  /** Highest level cleared. The ladder offers highestCleared + 1. */
  highestCleared: number;
  /** Ladder-banked hero XP, per hero id — the reset's only hero prey. */
  heroLedger: Record<string, number>;
  /** Ladder-banked cohort XP, per cohort id — the reset's only troop prey. */
  cohortLedger: Record<string, number>;
  /** Lifetime codices the ladder has paid this colony (information —
   *  the Ladder stone's line; never spent from, never reset). */
  codicesEarned: number;
  /** Lifetime warplates the ladder has paid (information, same law). */
  warplatesEarned: number;
}

export function ensureGroundLadder(state: GameState): GroundLadderState {
  const raw = state.groundLadder as Partial<GroundLadderState> | undefined;
  if (!raw || typeof raw !== "object") {
    state.groundLadder = {
      highestCleared: 0,
      heroLedger: {},
      cohortLedger: {},
      codicesEarned: 0,
      warplatesEarned: 0,
    };
    return state.groundLadder;
  }
  if (typeof raw.highestCleared !== "number" || !(raw.highestCleared >= 0)) raw.highestCleared = 0;
  raw.highestCleared = Math.trunc(raw.highestCleared);
  if (!raw.heroLedger || typeof raw.heroLedger !== "object") raw.heroLedger = {};
  if (!raw.cohortLedger || typeof raw.cohortLedger !== "object") raw.cohortLedger = {};
  if (typeof raw.codicesEarned !== "number" || !(raw.codicesEarned >= 0)) raw.codicesEarned = 0;
  if (typeof raw.warplatesEarned !== "number" || !(raw.warplatesEarned >= 0)) raw.warplatesEarned = 0;
  return raw as GroundLadderState;
}

/** The level the ladder offers this colony next (1 = the First Fight). */
export function ladderLevelOf(state: GameState): number {
  return ensureGroundLadder(state).highestCleared + 1;
}

/** Ladder-banked XP standing behind one hero (0 = the ladder never paid him). */
export function ladderHeroLedgerXp(state: GameState, heroId: string | null | undefined): number {
  if (!heroId) return 0;
  const v = ensureGroundLadder(state).heroLedger[heroId];
  return typeof v === "number" && v > 0 ? Math.floor(v) : 0;
}

/** Ladder-banked troop XP across every cohort (the reset door's troop line). */
export function ladderTroopLedgerXp(state: GameState): number {
  const book = ensureGroundLadder(state).cohortLedger;
  let total = 0;
  for (const v of Object.values(book)) if (typeof v === "number" && v > 0) total += Math.floor(v);
  return total;
}

// ============================================================================
// §3 THE VICTORY — judged, then paid through the game's own paths.
// ============================================================================

export interface LadderVictoryResult {
  ok: boolean;
  error?: string;
  /** Hero XP actually granted (after grantHeroXpTo's standing caps). */
  heroGranted: number;
  /** Troop XP stamped per surviving member. */
  troopXpEach: number;
  /** Cohorts the troop award stamped (their gains, troop-xp.ts shape). */
  troopGains: CohortXpGain[];
  codices: number;
  warplates: number;
}

const NO_VICTORY: LadderVictoryResult = {
  ok: false, heroGranted: 0, troopXpEach: 0, troopGains: [], codices: 0, warplates: 0,
};

/** The heroes a ground could honestly stand in right now: the ground
 *  appointment, the helm (the home ground's standing default), the
 *  beachhead's commander. A claimed hero outside this set is not the
 *  hero who fought — the award refuses him. */
export function groundHeroPostIds(state: GameState): string[] {
  const out: string[] = [];
  for (const f of ["ground", "helm", "beachhead"] as const) {
    const id = assignedEscortId(state, f);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * Judge and pay one ladder victory. Mutates state on success only.
 * `survivorsByKind` is the ground party's living headcount per troop
 * kind at the victory, as the view witnessed it — clamped hard here
 * (the ground fields two squads of three; two squads of one kind is
 * the honest ceiling, and the roster walk consumes no more than the
 * cohorts actually hold regardless).
 */
export function applyLadderVictory(
  state: GameState,
  heroId: string,
  level: number,
  survivorsByKind: Partial<Record<TroopType, number>>,
  now: number,
): LadderVictoryResult {
  const ladder = ensureGroundLadder(state);
  const lvl = Math.trunc(level);
  if (!Number.isFinite(lvl) || lvl < 1) return { ...NO_VICTORY, error: "That is not a ladder fight." };
  if (lvl !== ladder.highestCleared + 1) {
    return { ...NO_VICTORY, error: "That is not the fight the ladder is offering." };
  }
  if (!groundHeroPostIds(state).includes(heroId)) {
    return { ...NO_VICTORY, error: "That hero holds no ground post — the ladder pays the hero who stood in the fight." };
  }
  const unit = escortHeroUnit(state, heroId);
  if (!unit) return { ...NO_VICTORY, error: "That hero is not among your heroes." };

  // HERO XP — through the one grant door, under its standing caps;
  // what truly lands is what the ledger banks.
  if (!state.heroXpCaps || typeof state.heroXpCaps !== "object") state.heroXpCaps = {};
  const g = grantHeroXpTo(unit, ladderHeroXpForLevel(lvl), now, state.heroXpCaps);
  if (g.granted > 0) {
    ladder.heroLedger[heroId] = (ladder.heroLedger[heroId] ?? 0) + g.granted;
    // Escort seasoning rides hero growth, as deeds feed it (hero-earn).
    accrueEscortExperience(unit, g.granted * ESCORT_CONFIG.xpFromHeroXp, null);
  }

  // TROOP XP — the survivors' kinds, stamped on the roster's cohorts
  // by troop-xp.ts's ground walk; every stamped cohort is ledgered.
  const xpEach = ladderTroopXpForLevel(lvl);
  let troopGains: CohortXpGain[] = [];
  const roster = state.troops?.home?.roster;
  if (roster) {
    const clamped: Partial<Record<TroopType, number>> = {};
    for (const kind of Object.keys(survivorsByKind) as TroopType[]) {
      const n = Math.max(0, Math.min(6, Math.trunc(survivorsByKind[kind] ?? 0) || 0));
      if (n > 0) clamped[kind] = n;
    }
    troopGains = accrueGroundFightXpToRoster(roster, clamped, xpEach);
    for (const gain of troopGains) {
      ladder.cohortLedger[gain.cohortId] = (ladder.cohortLedger[gain.cohortId] ?? 0) + gain.xpEach;
    }
  }

  // CODICES + WARPLATES — the game's own award lines (the deed path's
  // pair: balance + lifetime total), into real balances. NEVER
  // ledgered: a reset cannot take them back.
  const codices = ladderCodicesForLevel(lvl);
  state.codices = (typeof state.codices === "number" ? state.codices : 0) + codices;
  state.totalCodicesEarned = (typeof state.totalCodicesEarned === "number" ? state.totalCodicesEarned : 0) + codices;
  ladder.codicesEarned += codices;
  const warplates = ladderWarplatesForLevel(lvl);
  if (warplates > 0) {
    state.resources.warplate = (typeof state.resources.warplate === "number" ? state.resources.warplate : 0) + warplates;
    ladder.warplatesEarned += warplates;
  }

  ladder.highestCleared = lvl;
  return { ok: true, heroGranted: g.granted, troopXpEach: xpEach, troopGains, codices, warplates };
}

// ============================================================================
// §4 THE RESET — the comeback. Takes 90% of the ladder's own banked XP
// (hero + troops), keeps the rest, returns the ladder to the First
// Fight. Codices and warplates already paid are NOT touched — they
// were never the ladder's to wager.
// ============================================================================

export interface LadderResetResult {
  ok: boolean;
  error?: string;
  /** Per hero: XP the reset took / left standing. */
  heroTakes: { heroId: string; took: number; kept: number }[];
  /** Across all cohorts: XP the reset took / left standing. */
  troopTook: number;
  troopKept: number;
}

/**
 * Recompute a hero's point book after XP leaves his pool: points
 * already SPENT on attributes stay spent (he keeps what he learned in
 * his body); unspent points clamp to the recomputed level's allowance;
 * xpPointsGranted is rewritten to spent + unspent so no level can ever
 * be paid twice (hero-xp.ts's applyHeroLevelUps grants only the
 * difference). The LEVEL itself needs no surgery — every reader
 * derives it from total xp (heroLevel), so it recomputes on its own.
 */
export function recomputeHeroPointsAfterXpLoss(hero: HeroUnit): void {
  const granted = typeof hero.xpPointsGranted === "number" ? hero.xpPointsGranted : 0;
  const unspent = typeof hero.unspentPoints === "number" ? hero.unspentPoints : 0;
  const spent = Math.max(0, granted - unspent);
  const expected = Math.max(0, heroLevel(hero) - 1);
  const keptUnspent = Math.max(0, expected - spent);
  hero.unspentPoints = keptUnspent;
  hero.xpPointsGranted = spent + keptUnspent;
}

/** Judge and fire the ladder reset. Mutates state on success only. */
export function applyLadderReset(state: GameState): LadderResetResult {
  const ladder = ensureGroundLadder(state);
  const heroIds = Object.keys(ladder.heroLedger).filter((id) => (ladder.heroLedger[id] ?? 0) > 0);
  const cohortIds = Object.keys(ladder.cohortLedger).filter((id) => (ladder.cohortLedger[id] ?? 0) > 0);
  if (ladder.highestCleared <= 0 && heroIds.length === 0 && cohortIds.length === 0) {
    return {
      ok: false,
      error: "The ladder stands at its first rung — there is nothing to reset.",
      heroTakes: [], troopTook: 0, troopKept: 0,
    };
  }

  const heroTakes: LadderResetResult["heroTakes"] = [];
  for (const heroId of heroIds) {
    const banked = Math.floor(ladder.heroLedger[heroId] ?? 0);
    const kept = Math.floor(banked * LADDER_RESET_KEEP);
    const took = banked - kept;
    ladder.heroLedger[heroId] = kept;
    const unit = escortHeroUnit(state, heroId);
    if (unit && took > 0) {
      unit.xp = Math.max(0, (typeof unit.xp === "number" ? unit.xp : 0) - took);
      recomputeHeroPointsAfterXpLoss(unit);
    }
    heroTakes.push({ heroId, took, kept });
  }

  let troopTook = 0;
  let troopKept = 0;
  const cohorts = state.troops?.home?.roster?.cohorts ?? [];
  for (const cohortId of cohortIds) {
    const banked = Math.floor(ladder.cohortLedger[cohortId] ?? 0);
    const kept = Math.floor(banked * LADDER_RESET_KEEP);
    const took = banked - kept;
    ladder.cohortLedger[cohortId] = kept;
    troopTook += took;
    troopKept += kept;
    const cohort = cohorts.find((c) => c.id === cohortId);
    if (cohort && took > 0) cohort.xp = Math.max(0, cohortXp(cohort) - took);
  }

  ladder.highestCleared = 0;
  return { ok: true, heroTakes, troopTook, troopKept };
}
