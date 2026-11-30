// SIX-SERVER STANDING — the cross-world read (design/unbound-ascension.md §2)
// Built Nov 9 2026. §2 (B2, OWNER-LOCKED 2026-09-30) demands worthy
// standing on each of the six race servers. What was missing was never
// the standard — it was the READ: a colony's favor ledger lives in its
// own world's save, and no world could see another's book. This module
// is that read, built on the raid wire's exact posture:
//
//   · Transport: POST /api/oracle-standing { secret, accountId } → the
//     world answers about ITSELF, from its own store, with the standing
//     of the ONE account asked for (vercel-entry.ts holds the door;
//     raid-delivery.ts holds the fetch). Same shared secret, same
//     fail-closed answers (503 unconfigured / 403 mismatch / 400 bad
//     payload) as /api/ship-jump and /api/world-census.
//   · The envelope is STANDING AND NOTHING ELSE: per-Oracle met / favor
//     / level, the title's state, the contribution score. A strict key
//     whitelist — an envelope carrying anything else (stores, troops,
//     positions, favor math) is refused whole, the census dirt rule
//     applied to a new payload: a dirty answer is no answer.
//   · The read NEVER writes the asking world's favor. Standing abroad
//     is display and record on the asking side; trust is earned on the
//     soil where it is spent (the Dent Principle is the anti-boost).
//     The Ascension gate is NOT fed by this read — unanimity of max
//     trust stays the locked gate (B1), judged on the home ledger.
//
// IDENTITY: the accountId is the cross-world key, the same one the
// ship-jump berth law matches on (raid-inbox's fileShipJump: the named
// colony must belong to the pilot's own account). A world that holds
// no active colony for the account answers no_colony_here — honestly,
// never with an invented empty book.

import type { GameState, RaceId } from "./types";
import type { AccountSaves } from "./store";
import { ORACLE_IDS, contributionScore, oracleLevel, type OracleId, type OraclesState } from "./oracles";
import { ascensionStatus } from "./oracle-ascension";
import { WORLD_CONFIG_PUBLIC } from "./world-config";

export const ORACLE_STANDING_WIRE_VERSION = 1;

/** One Oracle's standing, at envelope grade: met, favor, level. */
export interface OracleStandingEnvelopeRow {
  oracleId: OracleId;
  met: boolean;
  favor: number;
  level: number;
}

/** A world's answer about one account's Oracle standing on THAT world. */
export interface OracleStandingEnvelope {
  v: 1;
  accountId: string;
  colonyName: string;
  /** The world answering (its own worldId) — never the asker's claim. */
  worldId: string;
  race: RaceId | null;
  asOf: number;
  rows: OracleStandingEnvelopeRow[];
  /** The title's state on that world. */
  elevated: boolean;
  fallen: boolean;
  /** The Dent ledger's weight (contributionScore) — objective, §10. */
  contribution: number;
}

type WithOracles = GameState & { oracles?: OraclesState };

/** Build the envelope from a colony's own (already advanced) record. */
export function buildOracleStandingEnvelope(state: GameState, accountId: string, now: number): OracleStandingEnvelope {
  const block = (state as WithOracles).oracles;
  const rows: OracleStandingEnvelopeRow[] = ORACLE_IDS.map((id) => {
    const fav = block?.oracles?.[id];
    const favor = fav ? Math.max(0, Math.floor(fav.favor)) : 0;
    return { oracleId: id, met: fav?.met === true, favor, level: oracleLevel(favor) };
  });
  const gate = ascensionStatus(state);
  return {
    v: 1,
    accountId,
    colonyName: typeof state.playerName === "string" ? state.playerName : "",
    worldId: WORLD_CONFIG_PUBLIC.worldId,
    race: (state.race as RaceId | null) ?? null,
    asOf: now,
    rows,
    elevated: gate.elevated,
    fallen: !!gate.fallen,
    contribution: Math.floor(contributionScore(state)),
  };
}

/**
 * The receiver's answer: the account's ACTIVE colony on this world,
 * or null when the account holds none here (the wire answers
 * no_colony_here). The state is read as the game itself reads it —
 * the caller advances it first (api.loadActiveState discipline).
 */
export function oracleStandingAnswerFor(
  saves: AccountSaves | null,
  accountId: string,
  now: number,
): OracleStandingEnvelope | null {
  if (!saves || !saves.activeGameId) return null;
  const state = saves.games[saves.activeGameId];
  if (!state) return null;
  return buildOracleStandingEnvelope(state, accountId, now);
}

// ---------------------------------------------------------------------------
// The cleanliness rule — an envelope is standing and NOTHING else.
// ---------------------------------------------------------------------------

const ENVELOPE_KEYS = ["v", "accountId", "colonyName", "worldId", "race", "asOf", "rows", "elevated", "fallen", "contribution"];
const ROW_KEYS = ["oracleId", "met", "favor", "level"];

function hasOnlyKeys(obj: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(obj).every((k) => keys.includes(k));
}

/**
 * Sanitize an untrusted wire answer. Strict shape, strict whitelist,
 * numbers clamped to the sane band, unknown Oracle ids refused, the
 * answering world pinned by the caller (expectedWorldId — an answer
 * claiming to be from somewhere else is no answer). Returns null on
 * anything malformed or dirty — fail closed, like the census.
 */
export function sanitizeOracleStanding(raw: unknown, expectedWorldId: string): OracleStandingEnvelope | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  if (!hasOnlyKeys(e, ENVELOPE_KEYS)) return null;
  if (e.v !== ORACLE_STANDING_WIRE_VERSION) return null;
  if (typeof e.accountId !== "string" || e.accountId.length === 0 || e.accountId.length > 128) return null;
  if (typeof e.colonyName !== "string" || e.colonyName.length > 128) return null;
  if (e.worldId !== expectedWorldId) return null;
  if (e.race !== null && typeof e.race !== "string") return null;
  if (typeof e.asOf !== "number" || !Number.isFinite(e.asOf)) return null;
  if (typeof e.elevated !== "boolean" || typeof e.fallen !== "boolean") return null;
  if (typeof e.contribution !== "number" || !Number.isFinite(e.contribution)) return null;
  if (!Array.isArray(e.rows) || e.rows.length === 0 || e.rows.length > ORACLE_IDS.length) return null;
  const rows: OracleStandingEnvelopeRow[] = [];
  const seen = new Set<string>();
  for (const r of e.rows) {
    if (!r || typeof r !== "object") return null;
    const row = r as Record<string, unknown>;
    if (!hasOnlyKeys(row, ROW_KEYS)) return null;
    if (typeof row.oracleId !== "string" || !(ORACLE_IDS as string[]).includes(row.oracleId)) return null;
    if (seen.has(row.oracleId)) return null;
    seen.add(row.oracleId);
    if (typeof row.met !== "boolean") return null;
    if (typeof row.favor !== "number" || !Number.isFinite(row.favor)) return null;
    if (typeof row.level !== "number" || !Number.isFinite(row.level)) return null;
    rows.push({
      oracleId: row.oracleId as OracleId,
      met: row.met,
      favor: Math.max(0, Math.min(100000, Math.floor(row.favor))),
      level: Math.max(0, Math.min(5, Math.floor(row.level))),
    });
  }
  return {
    v: 1,
    accountId: e.accountId,
    colonyName: e.colonyName,
    worldId: e.worldId,
    race: (e.race as RaceId | null) ?? null,
    asOf: e.asOf,
    rows,
    elevated: e.elevated,
    fallen: e.fallen,
    contribution: Math.max(0, Math.min(1000000000, Math.floor(e.contribution))),
  };
}
