// ============================================================================
// BELT LEDGER — the world's belt truth, kept (space follow-ons, Nov 9 2026).
//
// Phase 3–4 banked the belt geography, the cutting judge and the Victor
// claim JUDGE (space-belts.ts) — but a claim lived only in a session and
// a rock's wear died with the tab. Claims are WORLD truth: one holder
// per rock, read the same by every player over that world, exactly the
// shape site lives keep (living-sites' WorldSitesFile). This module is
// the belt's own world file: the claims (with the standing garrison a
// won fight leaves on the rock) and the rocks' lives, persisted by
// store.ts (loadWorldBelts / transactWorldBelts — Postgres singleton +
// fs fallback, the world_sites pattern line for line).
//
// THE READS OBEY SATELLITE HONESTY: a claim's holder and date are
// public geography, like the belt itself. A garrison's composition is
// the HOLDER's alone — the client read carries the full garrison only
// for rocks the caller holds; for everyone else it carries holder +
// date, never heads, never types. The fight's defender card is built
// server-side from this file (victor-fight.ts via api.ts) and never
// leaves the server.
// ============================================================================

import { resolveVictorClaim, type RockLife, type VictorClaim } from "./space-belts";
import type { TroopCohort } from "./war/troops";
import type { VisitingShipRead } from "./ship-jump";

/** A Victor rock's standing claim record — the claim judge's verdict
 *  (space-belts' VictorClaim) plus the garrison the winner's landing
 *  party became: the troops who stand on the rock and hold it. */
export interface BeltClaim {
  rockId: string;
  /** The holding colony, or null while unclaimed. */
  holderId: string | null;
  claimedAt: number;
  /** The standing garrison (the holder's own cohorts, tiers and all).
   *  Empty while unclaimed, and empty the moment a claim releases. */
  garrison: TroopCohort[];
}

/** The world's whole belt file — one versioned document per world (a
 *  deployment IS one world, world-config.ts). */
export interface WorldBeltsFile {
  version: 1;
  claims: Record<string, BeltClaim>;
  rockLives: Record<string, RockLife>;
}

export function emptyWorldBelts(): WorldBeltsFile {
  return { version: 1, claims: {}, rockLives: {} };
}

/** A claim record for an untouched rock: unclaimed, nobody standing. */
export function unclaimedClaim(rockId: string): BeltClaim {
  return { rockId, holderId: null, claimedAt: 0, garrison: [] };
}

/** The standing claim on a rock (the unclaimed default when the file
 *  has never heard of it — belts are deterministic geography, so a
 *  missing record IS the unclaimed state, never an error). */
export function claimOf(file: WorldBeltsFile, rockId: string): BeltClaim {
  return file.claims[rockId] ?? unclaimedClaim(rockId);
}

// ---- sanitize (tolerant: anything untrue reads as absent) ---------------------

function saneCount(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function sanitizeCohorts(raw: unknown): TroopCohort[] {
  if (!Array.isArray(raw)) return [];
  const out: TroopCohort[] = [];
  for (const c of raw) {
    if (!c || typeof c !== "object") continue;
    const o = c as Record<string, unknown>;
    const count = saneCount(o.count);
    if (typeof o.type !== "string" || count <= 0) continue;
    const tier = typeof o.tier === "number" && o.tier >= 1 && o.tier <= 4 ? Math.floor(o.tier) : 1;
    out.push({ ...(o as unknown as TroopCohort), count, tier: tier as TroopCohort["tier"] });
  }
  return out;
}

function sanitizeClaim(rockId: string, raw: unknown): BeltClaim {
  if (!raw || typeof raw !== "object") return unclaimedClaim(rockId);
  const o = raw as Record<string, unknown>;
  const holderId = typeof o.holderId === "string" && o.holderId ? o.holderId : null;
  const claimedAt = typeof o.claimedAt === "number" && Number.isFinite(o.claimedAt) ? o.claimedAt : 0;
  // An unclaimed rock stands empty by definition — a holderless record
  // carrying cohorts is corrupt, and the corruption reads as absence.
  const garrison = holderId ? sanitizeCohorts(o.garrison) : [];
  return { rockId, holderId, claimedAt, garrison };
}

export function normalizeWorldBelts(raw: Partial<WorldBeltsFile> | null | undefined): WorldBeltsFile {
  const out = emptyWorldBelts();
  if (raw?.claims && typeof raw.claims === "object") {
    for (const [rockId, c] of Object.entries(raw.claims)) out.claims[rockId] = sanitizeClaim(rockId, c);
  }
  if (raw?.rockLives && typeof raw.rockLives === "object") {
    for (const [rockId, l] of Object.entries(raw.rockLives)) {
      const worked = saneCount((l as RockLife | null)?.workedUnits);
      out.rockLives[rockId] = { workedUnits: worked };
    }
  }
  return out;
}

// ---- the writes -----------------------------------------------------------------

/** Merge a session's worked lives into the world file. MONOTONIC: a
 *  rock's workedUnits only ever rises — two sessions working the same
 *  field can race, but neither can un-work a rock. Returns how many
 *  rocks moved. */
export function mergeRockLives(file: WorldBeltsFile, lives: Record<string, number>): number {
  let moved = 0;
  for (const [rockId, worked] of Object.entries(lives)) {
    const w = saneCount(worked);
    if (w <= 0) continue;
    const cur = file.rockLives[rockId]?.workedUnits ?? 0;
    if (w > cur) {
      file.rockLives[rockId] = { workedUnits: w };
      moved++;
    }
  }
  return moved;
}

/** Apply a judged landing fight to the ledger. The claim itself moves
 *  ONLY through space-belts' resolveVictorClaim (the standing judge —
 *  a won fight, and only a won fight). The garrison becomes the
 *  winner's survivors on a win, the defender's survivors on a loss.
 *  Returns the standing claim after the fight. */
export function applyClaimFight(
  file: WorldBeltsFile,
  rockId: string,
  attackerId: string,
  outcome: { phase: "won" | "fallen"; attackerSurvivors: TroopCohort[]; defenderSurvivors: TroopCohort[] },
  now: number,
): BeltClaim {
  const cur = claimOf(file, rockId);
  const verdict: VictorClaim = resolveVictorClaim(
    { rockId: cur.rockId, holderId: cur.holderId, claimedAt: cur.claimedAt },
    attackerId,
    outcome.phase,
    now,
  );
  const next: BeltClaim =
    outcome.phase === "won"
      ? { ...verdict, garrison: outcome.attackerSurvivors }
      : { rockId, holderId: cur.holderId, claimedAt: cur.claimedAt, garrison: outcome.defenderSurvivors };
  file.claims[rockId] = next;
  return next;
}

/** Release a claim (the holder recalls his garrison): the standing
 *  cohorts come OUT of the ledger (the caller marches them home) and
 *  the rock stands unclaimed — no garrison standing, no hold; mining
 *  rights ride the claim, so they lapse with it. Returns the cohorts
 *  that stood, or null when the caller does not hold the rock. */
export function releaseClaim(file: WorldBeltsFile, rockId: string, holderId: string): TroopCohort[] | null {
  const cur = claimOf(file, rockId);
  if (cur.holderId !== holderId) return null;
  file.claims[rockId] = unclaimedClaim(rockId);
  return cur.garrison;
}

// ---- the read ---------------------------------------------------------------------

/** One claim as a client may read it. The full garrison rides ONLY on
 *  the holder's own read (`yours`); any other reader sees holder +
 *  date and nothing else — presence yes, headcount never. */
export interface BeltClaimRead {
  rockId: string;
  holderId: string | null;
  claimedAt: number;
  yours: boolean;
  garrison?: TroopCohort[];
}

export interface BeltLedgerRead {
  claims: BeltClaimRead[];
  rockLives: Record<string, RockLife>;
  /** The viewer's own hulls standing at this colony after piloted
   *  jumps from his colonies on other worlds (follow-ons F3) —
   *  attached by the read verb, which settles due arrivals first;
   *  the pure ledger read leaves it empty. */
  visiting: VisitingShipRead[];
}

export function beltReadFor(file: WorldBeltsFile, callerColonyId: string): BeltLedgerRead {
  const claims = Object.values(file.claims).map((c) => {
    const yours = c.holderId === callerColonyId;
    const read: BeltClaimRead = { rockId: c.rockId, holderId: c.holderId, claimedAt: c.claimedAt, yours };
    if (yours) read.garrison = c.garrison;
    return read;
  });
  return { claims, rockLives: file.rockLives, visiting: [] };
}
