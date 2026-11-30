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

import {
  beltsOfWorld,
  resolveVictorClaim,
  rockRemaining,
  type RockLife,
  type RockYieldKind,
  type VictorClaim,
} from "./space-belts";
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

/** A planted extractor on a Victor claim (wave 3 — the long door of
 *  the gather chain): the holder plants an extractor pack on a rock
 *  he holds; the machine draws the rock's own yield into its hopper
 *  on the lazy tick; he flies back and collects. The draw is real
 *  rock life — the hopper's units come OUT of the rock (rockLives),
 *  so an extractor and a cutter drink from the same field. */
export interface VictorExtractor {
  id: string;
  rockId: string;
  ownerId: string;
  plantedAt: number;
  /** Rock units drawn, sitting in the hopper awaiting collection. */
  hopperUnits: number;
  lastSettleAt: number;
}

/** The claim extractor's pace (PENCILS — Hans's strike): a heavy
 *  fixed plant, serviced by the garrison — no battery/wear verbs in
 *  this wave (the site machines keep theirs; named seam). */
export const VICTOR_EXTRACTOR_PULL_PER_HOUR = 25;
export const VICTOR_EXTRACTOR_HOPPER_UNITS = 600;
export const VICTOR_EXTRACTORS_PER_ROCK = 3;

/** The world's whole belt file — one versioned document per world (a
 *  deployment IS one world, world-config.ts). */
export interface WorldBeltsFile {
  version: 1;
  claims: Record<string, BeltClaim>;
  rockLives: Record<string, RockLife>;
  /** Planted claim extractors, by rock id (wave 3). Absent on files
   *  written before the line existed — normalize backfills it. */
  extractors: Record<string, VictorExtractor[]>;
}

export function emptyWorldBelts(): WorldBeltsFile {
  return { version: 1, claims: {}, rockLives: {}, extractors: {} };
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

function sanitizeExtractor(rockId: string, raw: unknown): VictorExtractor | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id) return null;
  if (typeof o.ownerId !== "string" || !o.ownerId) return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
  return {
    id: o.id,
    rockId,
    ownerId: o.ownerId,
    plantedAt: num(o.plantedAt),
    hopperUnits: num(o.hopperUnits),
    lastSettleAt: num(o.lastSettleAt),
  };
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
  if (raw?.extractors && typeof raw.extractors === "object") {
    for (const [rockId, list] of Object.entries(raw.extractors)) {
      if (!Array.isArray(list)) continue;
      const sane = list
        .map((e) => sanitizeExtractor(rockId, e))
        .filter((e): e is VictorExtractor => e !== null);
      if (sane.length > 0) out.extractors[rockId] = sane;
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

// ---- claim extractors (wave 3 — plant, draw, collect) ---------------------------

function rockOf(worldId: string, rockId: string) {
  for (const belt of beltsOfWorld(worldId)) {
    const rock = belt.rocks.find((r) => r.id === rockId);
    if (rock) return rock;
  }
  return null;
}

/** SETTLE the claim extractors: every planted machine draws its
 *  hours' worth from its rock's life into its hopper (lazy, the
 *  site pattern — settled when a door touches the file). The draw
 *  is capped by the hopper's room and the rock's remaining yield;
 *  the settle stamp always advances, so a full hopper or a spent
 *  rock accrues no debt. Returns the units drawn across the file. */
export function settleVictorExtractors(file: WorldBeltsFile, worldId: string, now: number): number {
  let drawn = 0;
  for (const [rockId, list] of Object.entries(file.extractors ?? {})) {
    const rock = rockOf(worldId, rockId);
    for (const ex of list) {
      const hours = Math.max(0, (now - ex.lastSettleAt) / 3600_000);
      ex.lastSettleAt = now;
      if (!rock || hours <= 0) continue;
      const room = Math.max(0, VICTOR_EXTRACTOR_HOPPER_UNITS - ex.hopperUnits);
      if (room <= 0) continue;
      const life = (file.rockLives[rockId] ??= { workedUnits: 0 });
      const left = rockRemaining(rock, life);
      if (left <= 0) continue;
      const draw = Math.min(VICTOR_EXTRACTOR_PULL_PER_HOUR * hours, room, left);
      if (draw > 0) {
        ex.hopperUnits += draw;
        life.workedUnits += draw;
        drawn += draw;
      }
    }
  }
  return drawn;
}

export interface VictorExtractorResult {
  ok: boolean;
  error?: string;
  extractor?: VictorExtractor;
  /** Collect/uproot yield: whole units of the rock's kind. */
  units?: number;
  kind?: RockYieldKind;
}

let victorExtractorSeq = 0;

/** PLANT an extractor on a Victor rock. Gates: the rock is a Victor,
 *  the caller HOLDS its claim (mining rights ride the claim), and
 *  the rock is under its machine cap. The caller spends the pack —
 *  this verb only plants the record. Settles first. */
export function plantVictorExtractor(
  file: WorldBeltsFile,
  worldId: string,
  rockId: string,
  ownerId: string,
  now: number,
): VictorExtractorResult {
  settleVictorExtractors(file, worldId, now);
  const rock = rockOf(worldId, rockId);
  if (!rock || rock.kind !== "victor") return { ok: false, error: "No Victor rock by that name stands in these belts." };
  if (claimOf(file, rockId).holderId !== ownerId) {
    return { ok: false, error: "This rock is not yours — its extractors are its holder's to plant. Win the landing fight to take it." };
  }
  const list = (file.extractors[rockId] ??= []);
  if (list.length >= VICTOR_EXTRACTORS_PER_ROCK) {
    return { ok: false, error: `This rock already carries ${VICTOR_EXTRACTORS_PER_ROCK} extractors — her cap. Uproot one to plant another.` };
  }
  victorExtractorSeq += 1;
  const extractor: VictorExtractor = {
    id: `vx-${rockId}-${now.toString(36)}-${victorExtractorSeq.toString(36)}`,
    rockId,
    ownerId,
    plantedAt: now,
    hopperUnits: 0,
    lastSettleAt: now,
  };
  list.push(extractor);
  return { ok: true, extractor };
}

function findExtractor(
  file: WorldBeltsFile,
  extractorId: string,
): { rockId: string; list: VictorExtractor[]; extractor: VictorExtractor } | null {
  for (const [rockId, list] of Object.entries(file.extractors ?? {})) {
    const extractor = list.find((e) => e.id === extractorId);
    if (extractor) return { rockId, list, extractor };
  }
  return null;
}

/** COLLECT a hopper: the whole units ride home (the caller credits
 *  the colony's stores in the rock's kind); the fraction stays in
 *  the hopper. Only the owner collects his own machine. */
export function collectVictorExtractor(
  file: WorldBeltsFile,
  worldId: string,
  extractorId: string,
  ownerId: string,
  now: number,
): VictorExtractorResult {
  settleVictorExtractors(file, worldId, now);
  const found = findExtractor(file, extractorId);
  if (!found) return { ok: false, error: "That extractor no longer stands." };
  if (found.extractor.ownerId !== ownerId) return { ok: false, error: "That extractor is not yours to collect." };
  const rock = rockOf(worldId, found.rockId);
  const units = Math.floor(found.extractor.hopperUnits);
  if (units < 1) return { ok: false, error: "Her hopper holds less than a unit — let her draw a while longer." };
  found.extractor.hopperUnits -= units;
  return { ok: true, extractor: found.extractor, units, kind: rock?.yieldKind ?? "embers" };
}

/** UPROOT an extractor: the machine comes up (the caller returns
 *  its pack to inventory) and whatever whole units stood in her
 *  hopper ride home with it. Only the owner uproots his own. */
export function uprootVictorExtractor(
  file: WorldBeltsFile,
  worldId: string,
  extractorId: string,
  ownerId: string,
  now: number,
): VictorExtractorResult {
  settleVictorExtractors(file, worldId, now);
  const found = findExtractor(file, extractorId);
  if (!found) return { ok: false, error: "That extractor no longer stands." };
  if (found.extractor.ownerId !== ownerId) return { ok: false, error: "That extractor is not yours to uproot." };
  const rock = rockOf(worldId, found.rockId);
  const units = Math.floor(found.extractor.hopperUnits);
  found.list.splice(found.list.indexOf(found.extractor), 1);
  if (found.list.length === 0) delete file.extractors[found.rockId];
  return { ok: true, extractor: found.extractor, units, kind: rock?.yieldKind ?? "embers" };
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
  /** The caller's OWN claim extractors (wave 3) — full records,
   *  hopper and all. Another colony's machines are never read here:
   *  the claim is public geography; the plant on it is the holder's
   *  own business (the garrison's honesty rule, same shape). The
   *  read verb settles the file before this read runs. */
  extractors: VictorExtractor[];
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
  const extractors: VictorExtractor[] = [];
  for (const list of Object.values(file.extractors ?? {})) {
    for (const ex of list) {
      if (ex.ownerId === callerColonyId) extractors.push({ ...ex });
    }
  }
  return { claims, rockLives: file.rockLives, extractors, visiting: [] };
}
