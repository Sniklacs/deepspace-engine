// THE FALL + SEASONAL REKINDLING (design/unbound-ascension.md §8 + §6)
// — the two PROPOSED (◆) pieces that govern the ascended record. Built
// Nov 9 2026 at the book's proposed defaults; every magnitude below is
// a NAMED PENCIL for the owner's confirm (his word changes a constant,
// not the shape).
//
// §8 THE FALL — "The Oracles watch the ascended hardest of all."
// Revocation requires unanimity, the mirror of the gate: as all six
// agreed to elevate, all six must agree to cast down. The cause must
// be one the record can prove, so the judge reads the ONE corruption
// ledger the game already keeps — OracleFavor.betrayals, written by
// oracles.noteBetrayal (§4: court corruption, feed their knowledge to
// AI power — each betrayal already craters favor and counts up). The
// Fall fires only when EVERY gate Oracle carries at least
// FALL_BETRAYALS_EACH recorded betrayals. One Oracle's grudge cannot
// fell anyone; five cannot. Below that bar, betrayal is just the
// favor crater it has always been — and the Fall judges only the
// ascended: there is no title to revoke from anyone else.
//
// The Fall is a SWEEP, not a verb — judgment is not applied for. The
// engine advance runs it beside the Devotion trickle; when it fires,
// favor with all seven is withdrawn to zero through
// oracles.withdrawAllOracles (oracles.ts stays the only favor writer),
// the dark entry goes on the Dent ledger, and the engine mails the
// word. Re-ascension waits out FALL_REASCENSION_BAR_SEASONS (in
// oracle-ascension.ts, where the gate reads it) and then faces the
// same gate, from zero trust.
//
// §6 REKINDLING — "the power rekindles." The title is permanent and
// free passage never fades; the Oracle-max ATTRIBUTES fade to an
// ember at each season turn and are rekindled through devotion play.
// The season turn is reconciled here, keyed off the colony's own
// state.seasonId (the season system in design/seasons.md is forward
// design — nothing advances seasons yet; when it lands, this
// reconcile lights the ember itself, and until then it is armed and
// pinned by test). Rekindling is measured in lifetimeFavor — the
// monotonic deed ledger — earned across the six since the ember lit:
// REKINDLE_FAVOR_DEEDS of real play, never a purchase (§9).

import type { GameState } from "./types";
import {
  ORACLE_BY_ID,
  ensureOracles,
  noteDent,
  withdrawAllOracles,
  type OracleId,
  type OraclesState,
} from "./oracles";
import {
  ASCENSION_GATE_ORACLES,
  ensureAscension,
  type AscensionState,
  type FallenRecord,
} from "./oracle-ascension";

/** §8 PENCIL: recorded betrayals required against EACH of the six
 *  gate Oracles before the six agree to cast an Unbound down. */
export const FALL_BETRAYALS_EACH = 3;

/** §6 PENCIL: lifetime favor that must be earned in deed, summed
 *  across the six gate Oracles, after the ember lights, before the
 *  power rekindles. "Fast for the proven" — the proven earn favor
 *  quickly; the number is Hans's to tune. */
export const REKINDLE_FAVOR_DEEDS = 30;

type WithAscension = GameState & { ascension?: AscensionState };
type WithOracles = GameState & { oracles?: OraclesState };

function ascensionOf(state: GameState): AscensionState {
  ensureAscension(state);
  return (state as WithAscension).ascension!;
}

function oraclesOf(state: GameState): OraclesState {
  ensureOracles(state);
  return (state as WithOracles).oracles!;
}

/** Summed lifetime favor across the six gate Oracles (Dawn never gates). */
export function lifetimeFavorOfTheSix(state: GameState): number {
  const o = oraclesOf(state);
  let sum = 0;
  for (const id of ASCENSION_GATE_ORACLES) sum += Math.max(0, o.oracles[id]?.lifetimeFavor ?? 0);
  return sum;
}

// ---------------------------------------------------------------------------
// §8 — the Fall's judge (read-only) and sweep (the judgment itself).
// ---------------------------------------------------------------------------

export interface FallVerdictRow {
  id: OracleId;
  name: string;
  betrayals: number;
  bar: number;
  /** This Oracle's count stands at or past the bar. */
  agrees: boolean;
}

export interface FallVerdict {
  /** The colony currently stands ascended (elevated, not fallen). */
  ascended: boolean;
  rows: FallVerdictRow[];
  /** Every one of the six agrees — the Fall's unanimity. */
  unanimous: boolean;
  /** The sweep would fire: ascended AND unanimous. */
  falls: boolean;
}

/** Read the Fall's book without writing anything: who has been
 *  betrayed, how often, and whether the six agree to cast down. */
export function oracleFallVerdict(state: GameState): FallVerdict {
  const asc = ascensionOf(state);
  const o = oraclesOf(state);
  const rows: FallVerdictRow[] = ASCENSION_GATE_ORACLES.map((id) => {
    const betrayals = Math.max(0, Math.floor(o.oracles[id]?.betrayals ?? 0));
    return {
      id,
      name: ORACLE_BY_ID[id].name,
      betrayals,
      bar: FALL_BETRAYALS_EACH,
      agrees: betrayals >= FALL_BETRAYALS_EACH,
    };
  });
  const ascended = asc.elevated && !asc.fallen;
  const unanimous = rows.every((r) => r.agrees);
  return { ascended, rows, unanimous, falls: ascended && unanimous };
}

/**
 * Judge the ascended. When the verdict falls, it falls whole: the
 * fallen record is written with its provable cause (the per-Oracle
 * betrayal counts), every Oracle withdraws (favor zeroed by
 * oracles.ts's own writer; history — lifetime favor, the betrayal
 * counts themselves — is NOT erased), and the dark entry enters the
 * Dent ledger beside the Elevation's bright one. Returns the record
 * when the Fall lands, null when it does not. Idempotent: a colony
 * already fallen is not judged twice.
 */
export function sweepOracleFall(state: GameState, now: number): FallenRecord | null {
  const verdict = oracleFallVerdict(state);
  if (!verdict.falls) return null;
  const asc = ascensionOf(state);
  const betrayals: Partial<Record<OracleId, number>> = {};
  for (const r of verdict.rows) betrayals[r.id] = r.betrayals;
  const record: FallenRecord = {
    at: now,
    seasonId: (state as GameState & { seasonId?: string }).seasonId ?? "",
    betrayals,
    seasonsSince: 0,
  };
  asc.fallen = record;
  asc.falls = (asc.falls ?? 0) + 1;
  // An ember over a Fallen name is meaningless — the power is gone,
  // not faded. The rekindle record keeps its season for reconcile.
  if (asc.rekindle) asc.rekindle.ember = false;
  withdrawAllOracles(state);
  noteDent(state, "memorial_raised", "The Fall — an Unbound is cast down", 5, now);
  return record;
}

// ---------------------------------------------------------------------------
// §6 + §8 — the season reconcile: one observed turn, two consequences.
// ---------------------------------------------------------------------------

export interface SeasonReconcileResult {
  /** A season turn was observed on this call. */
  turned: boolean;
  /** The turn lit the ascended's ember. */
  emberLit: boolean;
  /** The turn counted a season over a Fallen record. */
  barCounted: boolean;
}

/**
 * Observe the colony's season. Keyed off state.seasonId: the first
 * sighting arms the record (no turn — nothing "turned" yet); a changed
 * id is a turn. On a turn: a Fallen record ages one season toward its
 * bar, and a standing ascended's attributes fade to an ember (the
 * deed snapshot is taken from the lifetime ledger at that moment).
 * Called from the engine advance beside the other reconciles;
 * idempotent within a season.
 */
export function reconcileOracleSeason(state: GameState): SeasonReconcileResult {
  const asc = ascensionOf(state);
  const seasonId = (state as GameState & { seasonId?: string }).seasonId;
  if (typeof seasonId !== "string" || seasonId.length === 0) {
    return { turned: false, emberLit: false, barCounted: false };
  }
  if (asc.seasonSeen === undefined) {
    asc.seasonSeen = seasonId;
    if (asc.elevated && !asc.fallen && !asc.rekindle) {
      asc.rekindle = { seasonId, ember: false, lifetimeFavorAtEmber: lifetimeFavorOfTheSix(state) };
    }
    return { turned: false, emberLit: false, barCounted: false };
  }
  if (asc.seasonSeen === seasonId) return { turned: false, emberLit: false, barCounted: false };
  asc.seasonSeen = seasonId;
  let barCounted = false;
  if (asc.fallen) {
    asc.fallen.seasonsSince = (asc.fallen.seasonsSince ?? 0) + 1;
    barCounted = true;
  }
  let emberLit = false;
  if (asc.elevated && !asc.fallen) {
    asc.rekindle = { seasonId, ember: true, lifetimeFavorAtEmber: lifetimeFavorOfTheSix(state) };
    emberLit = true;
  } else if (asc.rekindle) {
    asc.rekindle.seasonId = seasonId;
  }
  return { turned: true, emberLit, barCounted };
}

// ---------------------------------------------------------------------------
// §6 — rekindling: the status read and the act.
// ---------------------------------------------------------------------------

export interface RekindleStatus {
  /** The colony stands ascended (the ember is the ascended's burden). */
  ascended: boolean;
  ember: boolean;
  /** Favor earned in deed across the six since the ember lit. */
  deedsEarned: number;
  deedsNeeded: number;
  deedsShort: number;
  canRekindle: boolean;
}

export function rekindleStatus(state: GameState): RekindleStatus {
  const asc = ascensionOf(state);
  const ascended = asc.elevated && !asc.fallen;
  const ember = ascended && asc.rekindle?.ember === true;
  const deedsEarned = ember
    ? Math.max(0, lifetimeFavorOfTheSix(state) - (asc.rekindle?.lifetimeFavorAtEmber ?? 0))
    : 0;
  return {
    ascended,
    ember,
    deedsEarned,
    deedsNeeded: REKINDLE_FAVOR_DEEDS,
    deedsShort: ember ? Math.max(0, REKINDLE_FAVOR_DEEDS - deedsEarned) : 0,
    canRekindle: ember && deedsEarned >= REKINDLE_FAVOR_DEEDS,
  };
}

export interface RekindleResult {
  ok: boolean;
  deedsEarned?: number;
  error?: string;
}

/**
 * Rekindle the ascended's Oracle-max power. Server-judged: the ember
 * must stand lit and the deed count — read off the same lifetimeFavor
 * ledger the Oracles themselves keep — must be whole. Nothing here
 * grants favor; the deeds were earned at the favor writers, as always.
 */
export function performRekindling(state: GameState, now: number): RekindleResult {
  const asc = ascensionOf(state);
  if (asc.fallen) {
    return { ok: false, error: "The Fallen have no ember to rekindle. Win the six again — the gate comes first." };
  }
  if (!asc.elevated) {
    return { ok: false, error: "There is nothing to rekindle. The ember is the ascended's burden, and you are not ascended." };
  }
  const status = rekindleStatus(state);
  if (!status.ember) {
    return { ok: false, error: "Your power stands whole. No ember waits on you this season." };
  }
  if (!status.canRekindle) {
    return {
      ok: false,
      error:
        `The ember is still cold. The six remember deeds, not wishes — earn ${status.deedsShort} more favor in deed ` +
        `since the season turned (you have earned ${status.deedsEarned} of ${status.deedsNeeded}). ` +
        `Carry Codices. Seek cleansings. Then return.`,
    };
  }
  asc.rekindle!.ember = false;
  asc.rekindle!.rekindledAt = now;
  noteDent(state, "earned_unlock", "The power rekindles", 2, now);
  return { ok: true, deedsEarned: status.deedsEarned };
}
