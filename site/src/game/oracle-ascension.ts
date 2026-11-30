// THE ASCENSION GATE — Unbound Ascension ("The Becoming")
// (design/unbound-ascension.md, owner locks 2026-09-30; the elevation
// layer above design/oracles-purity-layer.md and game/oracles.ts).
//
// WHAT THE BOOK LOCKS, AND WHAT THIS MODULE BUILDS:
//   · §1 / B1 (OWNER-LOCKED): the gate is UNANIMOUS trust — all six
//     race-Oracles at MAX trust. No five-of-six, no averaging, no buying
//     the last one. Trust is the favor ledger oracles.ts owns (the
//     revelation track is a parallel meter that never feeds it — F5);
//     MAX trust reads as the ladder's top: level 5, Transcendent.
//     ⚠ OWNER'S PEN: "max" is read here as the top of the favor ladder
//     (150 favor). The Dawn MEETING track in oracles.ts opens earlier,
//     at six Trusted (level 3) — meeting her is not ascending. If the
//     owner rules the gate at Trusted instead, ASCENSION_MAX_LEVEL is
//     the one constant that changes.
//   · §4 THE ELEVATION — when the sixth trust maxes and the candidate
//     steps forward: the six speak in unison (their riddles, woven into
//     one proclamation), the deed enters the Dent ledger as a memorial
//     (the permanent record this build has — the Chronicle/history layer
//     of §10 is a named dependency that does not exist yet), the word
//     goes out by mail, and the seventh Oracle CLAIMS the ascended —
//     Dawn does not gate (§4.3 / B9): she is met here if the hidden
//     track had not already opened her door, and either way the claim
//     is recorded as hers.
//   · §5 WHAT ASCENSION GRANTS — the Unbound identity (the elevated
//     record itself; the radiant rendering rides it), FREE PASSAGE
//     (movement free; war actions still charged — B7), ORACLE-MAX
//     ATTRIBUTES (all six Oracles' maximum devotion perks held at once
//     — ascensionBonuses), and CAPTAINCY (the Mentor Seat's prerequisite
//     is met — the mentorship system itself is its own build).
//   · §6 THE TITLE IS PERMANENT — the elevated record has no reset
//     path: no season roll, no ensure, nothing in this module un-elevates.
//
// THE PROPOSED PIECES (Nov 9 2026 — built at the book's ◆ defaults in
// game/oracle-fall.ts, game/oracle-relinquish.ts, and
// game/oracle-standing-wire.ts; every magnitude a named pencil for the
// owner's confirm): §6 attribute rekindling, §7 artifact relinquishment
// (a standing verb — it does NOT gate the Elevation; B6 is the owner's
// call), §8 the Fall. §2's six-server standing is READ across the worlds
// on the raid wire's posture but is likewise NOT gated here: the trust
// unanimity that the book locks (B1) is the gate this module enforces,
// and the standing read is display, never a second gate.
//
// EARN-ONLY (§9): every counter is server-side; no purchase touches any
// of it. This module writes NO favor — oracles.ts stays the only favor
// writer. Elevation reads the ledger; it never mints trust.

import type { GameState } from "./types";
import {
  ORACLES,
  ORACLE_BY_ID,
  ORACLE_LEVELS,
  canMeetUnboundOracle,
  meetUnboundOracle,
  noteDent,
  oracleLevel,
  type OracleId,
  type OracleWeighting,
} from "./oracles";

/** The six who gate (§1) — Dawn never gates. */
export const ASCENSION_GATE_ORACLES: OracleId[] = ORACLES.filter((o) => o.race !== "unbound").map((o) => o.id);

/** Max trust = the top of the favor ladder (level 5, Transcendent).
 *  OWNER'S PEN — see the header: the one constant that moves if the
 *  owner rules the gate at a lower rung. */
export const ASCENSION_MAX_LEVEL = 5;

/** Favor at max trust (the ladder's top threshold). */
export const ASCENSION_MAX_FAVOR = ORACLE_LEVELS[ASCENSION_MAX_LEVEL].favor;

/** §8 (B8 ◆): season turns that must pass over a Fallen name before
 *  the gate can be sought again — "the Oracles forgive slowly."
 *  PENCIL: the book's own number, kept here because the gate reads it. */
export const FALL_REASCENSION_BAR_SEASONS = 3;

// ---------------------------------------------------------------------------
// State — the elevated record. Permanent by construction (§6).
// ---------------------------------------------------------------------------

/** The Fall's record (§8) — the dark entry beside the bright one. */
export interface FallenRecord {
  at: number;
  /** The season the Fall landed in. */
  seasonId: string;
  /** The provable cause: recorded betrayals per gate Oracle at the
   *  moment of judgment — every one at or past the Fall's bar. */
  betrayals: Partial<Record<OracleId, number>>;
  /** Season turns observed over this record since it landed (the bar). */
  seasonsSince: number;
}

/** The rekindling record (§6) — the ember and its deed count. */
export interface RekindleRecord {
  /** The season this record last reconciled against. */
  seasonId: string;
  /** True while the Oracle-max attributes stand faded to an ember. */
  ember: boolean;
  /** The six's summed lifetimeFavor when the ember lit — the deed
   *  count for rekindling is measured from here. */
  lifetimeFavorAtEmber: number;
  rekindledAt?: number;
}

export interface AscensionState {
  /** The title: once true, always true. No code path clears it. */
  elevated: boolean;
  elevatedAt?: number;
  /** Dawn's claim (§4.3): the seventh Oracle's patronage, recorded at
   *  the Elevation whether she was met there or on the hidden track. */
  claimedByDawn: boolean;
  claimedAt?: number;
  /** The unison proclamation spoken at the Elevation — the six riddles
   *  woven as one. Kept on the record; the Hall reads it back. */
  proclamation?: string;
  /** §8 — present while the colony stands Fallen. Cleared only by a
   *  re-Elevation after the bar; the count of falls is kept in `falls`. */
  fallen?: FallenRecord;
  /** How many times this colony has been cast down (kept forever). */
  falls?: number;
  /** §6 — the rekindling record (present once a season turn is seen). */
  rekindle?: RekindleRecord;
  /** The last season id the season reconcile observed (any colony). */
  seasonSeen?: string;
}

type WithAscension = GameState & { ascension?: AscensionState };

export function freshAscension(): AscensionState {
  return { elevated: false, claimedByDawn: false };
}

/** Additive backfill — old saves gain the gate record, lose nothing. */
export function ensureAscension(state: GameState): void {
  const s = state as WithAscension;
  if (!s.ascension) {
    s.ascension = freshAscension();
    return;
  }
  if (typeof s.ascension.elevated !== "boolean") s.ascension.elevated = false;
  if (typeof s.ascension.claimedByDawn !== "boolean") s.ascension.claimedByDawn = false;
  if (typeof s.ascension.falls !== "number") s.ascension.falls = 0;
}

function ascensionOf(state: GameState): AscensionState {
  ensureAscension(state);
  return (state as WithAscension).ascension!;
}

/** The title, read-only: is this colony Unbound? A Fallen colony holds
 *  the memory of the title, not its powers (§8) — every grant below
 *  reads through this, so the Fall is one check, not seven. */
export function isAscended(state: GameState): boolean {
  const asc = (state as WithAscension).ascension;
  return asc?.elevated === true && !asc.fallen;
}

/** Has this colony ever been Elevated (fallen or standing)? Read-only. */
export function wasEverAscended(state: GameState): boolean {
  return (state as WithAscension).ascension?.elevated === true;
}

/** Is the colony's Oracle-max power faded to an ember (§6)? Read-only. */
export function ascensionEmberLit(state: GameState): boolean {
  return (state as WithAscension).ascension?.rekindle?.ember === true;
}

// ---------------------------------------------------------------------------
// The gate — per-Oracle trust, unanimity, eligibility (§1).
// ---------------------------------------------------------------------------

export interface OracleTrustRow {
  id: OracleId;
  name: string;
  met: boolean;
  favor: number;
  level: number;
  levelTitle: string;
  /** Favor still owed to max trust (0 when the seal is whole). */
  favorToMax: number;
  atMax: boolean;
}

export interface AscensionStatus {
  rows: OracleTrustRow[];
  /** Seals whole, of six. */
  sealedCount: number;
  /** All six at max — the locked gate condition (B1). */
  unanimous: boolean;
  elevated: boolean;
  elevatedAt?: number;
  claimedByDawn: boolean;
  /** Unanimous and not yet elevated — the Elevation may be performed. */
  canElevate: boolean;
  proclamation?: string;
  /** §8 — the Fallen record, when the colony stands cast down. */
  fallen?: FallenRecord;
  /** Season turns still owed on the Fall's bar (0 once served). */
  barSeasonsLeft: number;
  /** §6 — the Oracle-max attributes currently stand as an ember. */
  ember: boolean;
}

export function ascensionStatus(state: GameState): AscensionStatus {
  const asc = ascensionOf(state);
  const block = (state as GameState & { oracles?: { oracles: Record<OracleId, { met: boolean; favor: number }> } }).oracles;
  const rows: OracleTrustRow[] = ASCENSION_GATE_ORACLES.map((id) => {
    const fav = block?.oracles?.[id];
    const favor = Math.max(0, Math.floor(fav?.favor ?? 0));
    const level = oracleLevel(favor);
    return {
      id,
      name: ORACLE_BY_ID[id].name,
      met: fav?.met === true,
      favor,
      level,
      levelTitle: ORACLE_LEVELS[level].title,
      favorToMax: Math.max(0, ASCENSION_MAX_FAVOR - favor),
      atMax: fav?.met === true && level >= ASCENSION_MAX_LEVEL,
    };
  });
  const sealedCount = rows.filter((r) => r.atMax).length;
  const unanimous = sealedCount === ASCENSION_GATE_ORACLES.length;
  const barSeasonsLeft = asc.fallen
    ? Math.max(0, FALL_REASCENSION_BAR_SEASONS - (asc.fallen.seasonsSince ?? 0))
    : 0;
  return {
    rows,
    sealedCount,
    unanimous,
    // A Fallen colony's title stands in memory, not in power (§8):
    // the status reads "not elevated" while the record stands, and
    // the Elevation door stays shut until the bar is served AND the
    // six are re-won — performElevation enforces the same reading.
    elevated: asc.elevated && !asc.fallen,
    elevatedAt: asc.elevatedAt,
    claimedByDawn: asc.claimedByDawn,
    canElevate: unanimous && !(asc.elevated && !asc.fallen) && barSeasonsLeft === 0,
    proclamation: asc.proclamation,
    fallen: asc.fallen,
    barSeasonsLeft,
    ember: asc.rekindle?.ember === true && asc.elevated && !asc.fallen,
  };
}

// ---------------------------------------------------------------------------
// §5.3 — Oracle-max attributes: all six at their maximum, held at once.
// ---------------------------------------------------------------------------

/** The ascended's devotion attributes: every race Oracle's weighting at
 *  the ladder's top level, simultaneously (§5.3). Zero before Elevation —
 *  the unascended read their own standing through oracles.ts as always. */
export function ascensionBonuses(state: GameState): OracleWeighting {
  const total: OracleWeighting = { economy: 0, weaponry: 0, soul: 0 };
  if (!isAscended(state)) return total;
  // §6: at the season turn the power fades to an ember — the bonuses
  // read zero until devotion play rekindles them (oracle-fall.ts).
  // The title and free passage do NOT fade; only the attributes do.
  if (ascensionEmberLit(state)) return total;
  for (const def of ORACLES) {
    if (def.race === "unbound") continue;
    total.economy += def.weighting.economy * ASCENSION_MAX_LEVEL;
    total.weaponry += def.weighting.weaponry * ASCENSION_MAX_LEVEL;
    total.soul += def.weighting.soul * ASCENSION_MAX_LEVEL;
  }
  return total;
}

/** §5.2 / B7 — free passage: the Unbound travel server to server without
 *  jump charges or cooldowns. Movement only — war actions still pay. */
export function hasFreePassage(state: GameState): boolean {
  return isAscended(state);
}

/** §5.4 — captaincy: ascension is the Mentor Seat's prerequisite. */
export function meetsCaptaincyPrerequisite(state: GameState): boolean {
  return isAscended(state);
}

// ---------------------------------------------------------------------------
// §4 — The Elevation itself.
// ---------------------------------------------------------------------------

export interface ElevationResult {
  ok: boolean;
  /** The unison proclamation (present on success). */
  proclamation?: string;
  /** Dawn's greeting when the Elevation is also her first meeting. */
  dawnGreeting?: string;
  error?: string;
}

/** The six speak in unison, in riddles (§4.1): one riddle from each of
 *  the six, woven into a single proclamation that names the worthy. */
export function elevationProclamation(state: GameState): string {
  const colony = (state as GameState & { playerName?: string }).playerName;
  const name = typeof colony === "string" && colony.length > 0 ? colony : "The worthy";
  const lines = ASCENSION_GATE_ORACLES.map((id) => {
    const def = ORACLE_BY_ID[id];
    return `${def.name} ${def.epithet}: “${def.riddles[0]}”`;
  });
  return [`The six speak as one, and the worlds hear it: ${name} is worthy.`, ...lines, "So the Unbound are named."].join("\n");
}

/**
 * Perform the Elevation. Server-enforced: unanimity is re-read from the
 * favor ledger at the moment of the rite — there is no client path
 * around the gate (§9). On success: the title is recorded permanently,
 * Dawn claims the ascended, the deed enters the Dent ledger as a
 * memorial (magnitude 5 — a world-first class dent), and the
 * proclamation is kept on the record for the Hall to read back.
 */
export function performElevation(state: GameState, now: number): ElevationResult {
  const status = ascensionStatus(state);
  if (status.elevated) return { ok: false, error: "The Elevation is already yours. The title does not fade." };
  // §8 — the Fall's bar: a Fallen name cannot be re-raised until the
  // seasons have passed over it, however bright the trust reads.
  if (status.fallen && status.barSeasonsLeft > 0) {
    return {
      ok: false,
      error: `The six cast you down, and they forgive slowly. ${status.barSeasonsLeft} season${status.barSeasonsLeft === 1 ? "" : "s"} must still pass over a Fallen name before the gate can be sought again.`,
    };
  }
  if (!status.unanimous) {
    const open = status.rows.filter((r) => !r.atMax).map((r) => r.name).join(", ");
    return { ok: false, error: `The six do not yet agree. Still short of max trust: ${open}.` };
  }
  const asc = ascensionOf(state);
  const proclamation = elevationProclamation(state);
  const wasFallen = !!asc.fallen;
  asc.elevated = true;
  asc.elevatedAt = now;
  asc.proclamation = proclamation;
  // A re-Elevation after the bar: the fallen record is cleared into
  // the kept count — forgiven, never forgotten (§8). The new season's
  // power stands whole: no ember over a fresh Elevation.
  if (wasFallen) {
    asc.fallen = undefined;
    if (asc.rekindle) asc.rekindle.ember = false;
  }

  // §4.3 — the seventh seat CLAIMS (never gates). If the hidden track
  // had not already opened her door, it opens now — at max trust the
  // meeting condition (six Trusted) is long since met.
  let dawnGreeting: string | undefined;
  const dawnMet = (state as GameState & { oracles?: { oracles: Record<OracleId, { met: boolean }> } }).oracles?.oracles?.unbound?.met === true;
  if (!dawnMet && canMeetUnboundOracle(state)) {
    const met = meetUnboundOracle(state, now);
    if (met.ok) dawnGreeting = met.greeting;
  }
  asc.claimedByDawn = true;
  asc.claimedAt = now;

  // The permanent record this build keeps: a memorial dent (§4.2's
  // Chronicle entry rides the Dent ledger until the history layer lands).
  noteDent(state, "memorial_raised", "The Elevation — an Unbound is named", 5, now);
  return { ok: true, proclamation, dawnGreeting };
}
