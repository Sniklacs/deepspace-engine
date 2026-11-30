// ORACLE STANDING — the Hall's view of the favor engine (owner 2026-10-22,
// design/oracle-standing.md).
//
// The Hall DISPLAYS what oracles.ts owns; it invents no figure of its own.
// Standing is the existing record — favor, level, the deeds counted on the
// Oracle record (Codices carried, cleansings, betrayals), her blessing
// weights at your level, and the audience book (petitions, the ding record).
// The improvement path is derived from the same live record: every step
// names a real action the game already honors (touch her soil, carry
// Codices, seek cleansing, earn her vouch, feed Devotion), with the real
// numbers (thresholds, your held Codices) filled in — never filler text.
//
// Read-only: this module never writes state. Favor changes flow only
// through oracles.ts (earn-only, forever).

import type { GameState, RaceId } from "./types";
import {
  ORACLES,
  ORACLE_LEVELS,
  AUDIENCE_FREE_ASKS,
  FAVOR_PER_CODEX,
  TRICKLE_CAP,
  audienceStatus,
  contributionScore,
  oracleBonuses,
  oracleForRace,
  oracleLevel,
  type AudienceStatus,
  type OracleDef,
  type OracleFavor,
  type OracleId,
  type OracleWeighting,
  type OraclesState,
  type StandingDing,
} from "./oracles";
import { FAVOR_THRESHOLDS } from "./daily";
import { getRace } from "./races";

/** Read the Oracles block without mutating (the server ensures it before
 *  the state ships; a missing block reads as a fresh, unmet record). */
export function oraclesView(state: GameState): OraclesState | null {
  const o = (state as GameState & { oracles?: OraclesState }).oracles;
  return o && o.oracles ? o : null;
}

function blankFavor(): OracleFavor {
  return {
    met: false,
    favor: 0,
    lifetimeFavor: 0,
    codicesDonated: 0,
    cleansings: 0,
    betrayals: 0,
    riddlesAsked: 0,
    audienceAsks: [],
    audiencesHeld: 0,
    audienceDings: 0,
  };
}

/** One improvement step on an Oracle's card. `key` is the catalogue key;
 *  `titleLevel` names the standing level whose translated title the
 *  component substitutes into the {title} param. */
export interface StandingStep {
  key: string;
  params?: Record<string, string | number>;
  titleLevel?: number;
  done?: boolean;
  /** The door this step walks through, when one exists in the game. */
  action?: "donate" | "cleanse" | "heroes" | "world";
}

export interface OracleStandingRow {
  def: OracleDef;
  id: OracleId;
  met: boolean;
  /** Favor, floored for display exactly as the engine's gates read it. */
  favor: number;
  level: number;
  /** Next level's gate, or null at the cap. */
  nextLevel: { level: number; favorNeeded: number } | null;
  /** Her blessing at your standing (% per axis). */
  bonuses: OracleWeighting;
  codicesDonated: number;
  cleansings: number;
  betrayals: number;
  /** Cleansing holds until this time (ms), when set and in the future. */
  cleansedUntil: number | null;
  audiencesHeld: number;
  audienceDings: number;
  audience: AudienceStatus;
  /** She is the Oracle of the player's own race (the Devotion soil). */
  isOwn: boolean;
  steps: StandingStep[];
}

export interface OracleStandingView {
  rows: OracleStandingRow[];
  /** The ding record, newest first (as the Hall reads it). */
  dings: StandingDing[];
  /** Server Contribution score — the Dent ledger's weight. */
  contribution: number;
  /** Codices in the player's own stock right now. */
  codicesHeld: number;
  /** How many of the six race Oracles have been met. */
  metCount: number;
}

function stepsFor(
  def: OracleDef,
  fav: OracleFavor,
  nextLevel: { level: number; favorNeeded: number } | null,
  isOwn: boolean,
  codicesHeld: number,
  now: number,
): StandingStep[] {
  if (!fav.met) {
    const raceName = def.race !== "unbound" ? getRace(def.race as RaceId)?.name ?? def.race : def.race;
    return [{ key: "oracle.step.meet", params: { race: raceName }, action: "world" }];
  }
  const steps: StandingStep[] = [];
  if (nextLevel) {
    steps.push({
      key: "oracle.step.nextLevel",
      params: { n: nextLevel.favorNeeded },
      titleLevel: nextLevel.level,
    });
  } else {
    steps.push({ key: "oracle.step.maxLevel", done: true });
  }
  steps.push({
    key: "oracle.step.codices",
    params: { per: FAVOR_PER_CODEX, n: codicesHeld },
    action: "donate",
  });
  // Cleansing — the real engine action, gated at the real threshold.
  if (fav.favor >= FAVOR_THRESHOLDS.cleanseEligible) {
    if (fav.cleansedUntil && fav.cleansedUntil > now) {
      steps.push({ key: "oracle.step.cleanseActive", params: { when: fav.cleansedUntil }, done: true });
    } else {
      steps.push({ key: "oracle.step.cleanse", action: "cleanse" });
    }
  } else {
    steps.push({ key: "oracle.step.cleanseGate", params: { n: FAVOR_THRESHOLDS.cleanseEligible } });
  }
  // Her vouch — the hero door, at the real threshold.
  if (fav.favor >= FAVOR_THRESHOLDS.vouchEligible) {
    steps.push({ key: "oracle.step.vouchReady", action: "heroes", done: true });
  } else {
    steps.push({ key: "oracle.step.vouch", params: { n: FAVOR_THRESHOLDS.vouchEligible }, action: "heroes" });
  }
  if (isOwn) {
    steps.push({ key: "oracle.step.devotion", params: { cap: TRICKLE_CAP } });
  }
  return steps;
}

export function buildOracleStanding(state: GameState, now: number): OracleStandingView {
  const view = oraclesView(state);
  const race = state.race as RaceId | null;
  const ownId = race ? oracleForRace(race) : null;
  const codicesHeld = Math.max(0, Math.floor(state.codices ?? 0));
  const rows: OracleStandingRow[] = [];
  let metCount = 0;
  for (const def of ORACLES) {
    const fav = view?.oracles[def.id] ?? blankFavor();
    // Dawn's card exists only once she is met — the seventh track stays
    // hidden exactly as oracles.ts rules it.
    if (def.id === "unbound" && !fav.met) continue;
    if (fav.met) metCount += 1;
    const level = oracleLevel(fav.favor);
    const next = ORACLE_LEVELS.find((t) => t.level === level + 1);
    const nextLevel = next ? { level: next.level, favorNeeded: Math.max(1, Math.ceil(next.favor - fav.favor)) } : null;
    const isOwn = ownId === def.id;
    rows.push({
      def,
      id: def.id,
      met: fav.met,
      favor: Math.floor(fav.favor),
      level,
      nextLevel,
      // With no Oracles block shipped, every figure is the unmet zero —
      // computed here, never by letting the engine's ensure mutate the
      // client's snapshot.
      bonuses: view ? oracleBonuses(state, def.id) : { economy: 0, weaponry: 0, soul: 0 },
      codicesDonated: fav.codicesDonated,
      cleansings: fav.cleansings,
      betrayals: fav.betrayals,
      cleansedUntil: fav.cleansedUntil && fav.cleansedUntil > now ? fav.cleansedUntil : null,
      audiencesHeld: fav.audiencesHeld ?? 0,
      audienceDings: fav.audienceDings ?? 0,
      audience: view
        ? audienceStatus(state, def.id, now)
        : { asksInWindow: 0, freeAsksLeft: AUDIENCE_FREE_ASKS, nextAskAt: null, wouldAccept: false },
      isOwn,
      steps: stepsFor(def, fav, nextLevel, isOwn, codicesHeld, now),
    });
  }
  return {
    rows,
    dings: [...(view?.dings ?? [])].reverse(),
    contribution: view ? contributionScore(state) : 0,
    codicesHeld,
    metCount,
  };
}
