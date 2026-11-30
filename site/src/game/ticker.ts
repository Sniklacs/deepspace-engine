// ============================================================================
// THE SERVER TICKER — the clock that keeps time for away saves
// (SERVER-TICKER-AUDIT, Nov 24 2026; Hans's strike: "build the pipe
// now, ticker right behind it").
//
// THE PROBLEM IT SOLVES. The game's clock is lazy: engine.advance()
// runs only when a save is touched. A fully-away player's Chorus
// strike files, lands, and settles inside the single catch-up advance
// on return — and checkRaidAlarm refuses a past-due alarm, so NO
// warning can ever reach them (STRIKE-NOTIFICATIONS-AUDIT §6). The
// ticker is the missing heartbeat: a secret-gated route (tick-route.ts)
// any scheduler can call; each call scans the world's saves, screens
// for the rare strike-due ones, and advances ONLY those — full
// advance, through the per-account transaction seam, with the push
// outbox drained on every save it persists (P-T3: for a fully-away
// player the tick is the ONLY persisting handler that runs inside
// the warning window; a tick that persists without draining files
// the warning into a drawer and no phone ever buzzes).
//
// SCOPE (P-T2, the audit's recommendation): STRIKES-ONLY. Everything
// else advance() matures is catch-up-able BY DESIGN — a returning
// player finding research done and expeditions home at the catch-up
// moment is the game's standing behaviour. Only the strike path is
// warning-critical, so only the strike clock moves in real time.
// A full ticker (battles resolving unobserved, sub-colonies starving
// on the clock) is a doctrine change to be ordered as itself.
//
// THE DUE SCREEN IS A PURE READ (audit §1.1). Filing has no timestamp
// — it is a threshold — but Hook A (advanceChorusStrikes) runs BEFORE
// the accrual block and every resolver inside advance(), and pressure
// only ever rises inside a resolver, so the persisted state Hook A
// would read is exactly the state the scan holds. Replicating
// raiseChorusStrike's gates over the stored state therefore predicts
// filing EXACTLY: gates pass → the next advance files; gates fail →
// no advance can file until a resolver first raises pressure, which
// itself only happens inside an advance of that same save. Touchdown
// reads the standing strike's landsAt; settlement reads its resolved
// battle. No speculative advance "to check" ever runs — the scan IS
// the check.
//
// CONCURRENCY (audit §3 — the hazard is the store's, not the tick's
// invention): per-account saves are whole-blob last-write-wins with
// NO version column, and the one lock (transactColony) serializes
// only inside one serverless instance. The tick's guards:
//   (a) SKIP-IF-RECENTLY-TOUCHED — a save whose lastTick is fresher
//       than the guard window is never tick-advanced. An active
//       player's own touches advance them (the open client polls
//       getState on a 15s beat and every poll persists), so a fresh
//       save provably does not need the tick — and skipping it
//       removes nearly all collision surface.
//   (b) Every tick write goes through transactColony (the account
//       lock + outbox commit) — never raw load/save. A contended
//       account defers (AccountBusyError → next tick), never a
//       blind overwrite.
//   (c) THE RESIDUE, NAMED: a player request in flight on ANOTHER
//       instance, on a save stale enough to be tick-eligible, in the
//       same seconds, can still collide — guards (a)+(b) shrink the
//       window, they do not close it. Only a store change closes it
//       (a transactSaves seam with SELECT … FOR UPDATE, or a version
//       column + compare-and-swap — field-logged with the audit,
//       Hans's to order, NOT attempted here). Within one persisted
//       lineage exactly-once is solid: alarmFired, the settled flip,
//       the one-standing-strike rule.
//
// BOUND: at most TICK_MAX_ADVANCES due games advance per invocation
// (default 25, deployment config). A batch that hits the bound
// reports itself incomplete — due-ness is a pure function of
// persisted state, so the next tick re-finds exactly the remainder;
// a mid-batch death is the same shape as a truncated batch and
// self-heals the same way. One scarred save logs and holds; the
// batch continues — one colony's scar never starves the world's
// clock.
//
// DARK WORLDS: the tick is per-world (each deployment ticks only its
// own database). The store's loaders swallow DB errors and return
// empty, so a dark world's scan reads zero accounts — the sweep
// probes the database (the /api/health shape) and reports DARK
// rather than success: an empty scan, a skip, one log line. No retry
// loop, no error storm; when the database returns, the same tick
// resumes with no catch-up debt beyond the due-scan it always runs.
//
// CADENCE lives with the CALLER, never in this module: the audit's
// recommendation is a 5-minute beat (P-T1), held as deployment
// config wherever the scheduler lives. This module keeps no beat.
// ============================================================================

import type { GameState } from "./types";
import { loadAllSaves } from "./store";
import {
  AccountBusyError,
  ColonyNotFoundError,
  transactColony,
  type ColonyStore,
} from "./alliance-transact";
import {
  CHORUS_STRIKE_COOLDOWN_MS,
  CHORUS_STRIKE_MIN_GARRISON_WEIGHT,
  CHORUS_STRIKE_PRESSURE_MIN,
  ensureChorusStrikes,
  strikePressure,
  type ChorusStrike,
} from "./chorus-strike";
import { isCleansed } from "./oracles";
import { rosterForCommit } from "./war/roster-commit";
import { availableWeight } from "./war/troops";
import { battleEndAt } from "./war/battle-engine";
import { drainPendingPushes, type PendingPush } from "./push-outbox";
import { sendDrainedPushes } from "./push-send";

// ---------------------------------------------------------------------------
// Deployment config (env, never code constants — the audit's P-T1
// discipline: Hans tightens the beat or the guard without a build).
// ---------------------------------------------------------------------------

/** Per-invocation bound: at most this many due games advance per tick. */
export const TICK_MAX_ADVANCES_DEFAULT = 25;

/** Skip-if-recently-touched window: one tick interval at the audit's
 *  recommended 5-minute cadence. A save touched inside it is being
 *  advanced by its owner's own traffic and is never the tick's work. */
export const TICK_GUARD_MS_DEFAULT = 5 * 60_000;

/** The tick never waits out the request path's 8s lock: a contended
 *  account defers to the next tick instead of stalling the batch. */
export const TICK_LOCK_TIMEOUT_MS = 1500;

function envPositiveInt(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? Math.trunc(v) : fallback;
}

export function tickMaxAdvances(): number {
  return envPositiveInt("TICK_MAX_ADVANCES", TICK_MAX_ADVANCES_DEFAULT);
}

export function tickGuardMs(): number {
  return envPositiveInt("TICK_GUARD_MS", TICK_GUARD_MS_DEFAULT);
}

// ---------------------------------------------------------------------------
// THE DUE SCREEN — pure reads over a stored state. The scan copy is a
// throwaway parse (the store hands back fresh objects per load); the
// screen never persists anything.
// ---------------------------------------------------------------------------

export type TickDueReason = "filing" | "touchdown" | "settlement";

/** raiseChorusStrike's state-dependent gates, replicated read-only
 *  (audit §1.1). The one gate NOT replicated is chorusGarrison(origin)
 *  returning null — it reads the constant CHORUS_SITES table, not
 *  state, and its pool falls back to the full table, so it cannot
 *  differ between the screen and the advance. The garrison-weight
 *  gate is replicated in its exact conditional shape (inert while
 *  CHORUS_STRIKE_MIN_GARRISON_WEIGHT is 0, live the day Hans sets
 *  a floor — the screen and the trigger can never drift apart). */
export function strikeFilingDue(state: GameState, book: ChorusStrike[], now: number): boolean {
  if (!state.race || !state.gameId) return false;
  if (book.some((s) => s.status !== "settled")) return false; // one stands at a time
  const lastLanded = book.reduce((m, s) => Math.max(m, s.landsAt || 0), 0);
  if (lastLanded > 0 && now - lastLanded < CHORUS_STRIKE_COOLDOWN_MS) return false;
  if (isCleansed(state, now)) return false; // cleansing prevents filing while it stands
  if (strikePressure(state, now).pressure < CHORUS_STRIKE_PRESSURE_MIN) return false;
  if (CHORUS_STRIKE_MIN_GARRISON_WEIGHT > 0) {
    const roster = rosterForCommit(state, { kind: "home" });
    if (!roster || availableWeight(roster) < CHORUS_STRIKE_MIN_GARRISON_WEIGHT) return false;
  }
  return true;
}

/** Why this save's strike clock needs a tick, or [] when it doesn't.
 *  Touchdown mirrors advanceChorusStrikes' landing condition
 *  (inbound + landsAt reached). Settlement mirrors what the advance
 *  itself will do: settleChorusStrike reads a RESOLVED battle, and
 *  advanceBattles — which runs earlier in the same advance — resolves
 *  any battle whose fixed wall-clock end (battleEndAt) has passed.
 *  So the screen's settlement read is: landed + battle resolved, OR
 *  landed + battle active with its end reached (it resolves and
 *  settles inside the one advance the tick is about to run — the
 *  long-away catch-up journey the strike hooks already prove). */
export function strikeDueReasons(state: GameState, now: number): TickDueReason[] {
  const reasons: TickDueReason[] = [];
  const book = ensureChorusStrikes(state);
  for (const strike of book) {
    if (strike.status === "inbound" && now >= strike.landsAt) {
      reasons.push("touchdown");
    } else if (strike.status === "landed" && strike.battleId) {
      const battle = (state.battles ?? []).find((b) => b && b.id === strike.battleId);
      if (
        battle &&
        ((battle.status === "resolved" && battle.result) ||
          (battle.status === "active" && battleEndAt(battle) <= now))
      ) {
        reasons.push("settlement");
      }
    }
  }
  if (strikeFilingDue(state, book, now)) reasons.push("filing");
  return reasons;
}

/** The recently-touched guard's read: lastTick is the engine's own
 *  "last time this state advanced" stamp (types.ts). A skewed save
 *  (lastTick ahead of now) reads as fresh — the clock-skew law's
 *  posture, and the safe direction for a guard. */
export function recentlyTouched(state: GameState, now: number, guardMs: number): boolean {
  const last = typeof state.lastTick === "number" && Number.isFinite(state.lastTick) ? state.lastTick : 0;
  return last > 0 && now - last < guardMs;
}

// ---------------------------------------------------------------------------
// THE SWEEP
// ---------------------------------------------------------------------------

export interface TickSummary {
  /** The database answered and the sweep ran (false only when dark). */
  ok: boolean;
  /** The world's store is dark (scan empty + probe failed): the
   *  sweep skipped, honestly reported — never counted as success. */
  dark: boolean;
  at: number;
  bound: number;
  guardMs: number;
  scannedAccounts: number;
  scannedGames: number;
  /** Games whose strike clock was due AND past the touch guard. */
  due: number;
  advanced: number;
  /** Due games the touch guard held back (their owners are playing). */
  skippedRecentlyTouched: number;
  /** Due games whose account lock was contended — deferred, unharmed. */
  skippedBusy: number;
  /** Due games whose advance threw — logged, held for the next tick. */
  failed: number;
  /** Outbox entries handed to the sender (entries, not deliveries —
   *  the sender's own contract decides what reaches a device). */
  pushesDrained: number;
  /** The bound stopped the batch with due games remaining. */
  incomplete: boolean;
}

export interface TickDeps {
  /** Storage backend — the real store by default, injectable for tests. */
  store?: ColonyStore;
  now?: number;
  bound?: number;
  guardMs?: number;
  lockTimeoutMs?: number;
  /** The sender seam (push-send's sendDrainedPushes by default). */
  sendPushes?: (accountId: string, drained: PendingPush[], now: number) => Promise<void>;
  /** Dark-world probe — the real database probe by default. */
  probeDark?: () => Promise<boolean>;
}

/** Is this world's store dark? Only meaningful when a database is
 *  configured: the fs store's empty scan is an empty world, not an
 *  outage. Mirrors /api/health's own verdict (a bare `select 1`). */
export async function probeStoreDark(): Promise<boolean> {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return false;
  try {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(dbUrl);
    await sql`select 1`;
    return false;
  } catch {
    return true;
  }
}

/**
 * One tick of one world: scan → screen → advance the due, bounded.
 * Never throws for a single save's failure; throws only if the scan
 * itself explodes (the route turns that into a 500, honestly).
 */
export async function runServerTick(deps: TickDeps = {}): Promise<TickSummary> {
  const now = deps.now ?? Date.now();
  const bound = deps.bound ?? tickMaxAdvances();
  const guardMs = deps.guardMs ?? tickGuardMs();
  const sendPushes = deps.sendPushes ?? sendDrainedPushes;
  const store = deps.store;

  const all = store ? await store.loadAllSaves() : await loadAllSaves();

  const summary: TickSummary = {
    ok: true,
    dark: false,
    at: now,
    bound,
    guardMs,
    scannedAccounts: all.length,
    scannedGames: 0,
    due: 0,
    advanced: 0,
    skippedRecentlyTouched: 0,
    skippedBusy: 0,
    failed: 0,
    pushesDrained: 0,
    incomplete: false,
  };

  // DARK WORLD: an empty scan on a database-backed world is either a
  // genuinely empty world (Ashtar stands at zero accounts today) or a
  // dark store whose loaders swallowed the outage. The probe decides;
  // dark degrades to a skip — one line, no retry storm.
  if (all.length === 0) {
    const dark = deps.probeDark ? await deps.probeDark() : await probeStoreDark();
    if (dark) {
      summary.ok = false;
      summary.dark = true;
      console.warn("[tick] world dark — store probe failed on an empty scan; skipping this tick");
      return summary;
    }
  }

  // SCREEN: pure reads over the scan copies. Nothing here persists.
  interface DueGame {
    accountId: string;
    gameId: string;
  }
  const dueGames: DueGame[] = [];
  for (const { accountId, saves } of all) {
    for (const [key, raw] of Object.entries(saves.games)) {
      if (!raw || typeof raw !== "object") continue;
      summary.scannedGames++;
      const state = raw as GameState;
      if (strikeDueReasons(state, now).length === 0) continue;
      if (recentlyTouched(state, now, guardMs)) {
        summary.skippedRecentlyTouched++;
        continue;
      }
      const gameId = typeof state.gameId === "string" && state.gameId ? state.gameId : key;
      if (!gameId) continue;
      dueGames.push({ accountId, gameId });
    }
  }
  summary.due = dueGames.length;

  // ADVANCE: only the due, only through the seam, bounded. Each unit:
  // lock → load → FULL advance (transactColony runs it) → drain the
  // push outbox INSIDE the frame (out before commitOutbox persists —
  // saveActiveState's discipline) → commit → send what was drained.
  for (const item of dueGames) {
    if (summary.advanced >= bound) {
      summary.incomplete = true;
      break;
    }
    let drained: PendingPush[] = [];
    let ownerAccountId = item.accountId;
    try {
      await transactColony(
        item.gameId,
        (st, ctx) => {
          ownerAccountId = ctx.accountId;
          drained = drainPendingPushes(st);
        },
        { store, lockTimeoutMs: deps.lockTimeoutMs ?? TICK_LOCK_TIMEOUT_MS },
      );
    } catch (e) {
      if (e instanceof AccountBusyError) {
        // The owner (or a verb) holds the account on this instance:
        // defer — the next tick re-finds this save by its due-ness.
        summary.skippedBusy++;
        continue;
      }
      if (e instanceof ColonyNotFoundError) {
        summary.failed++;
        console.error(`[tick] colony ${item.gameId} vanished between scan and advance; holding`);
        continue;
      }
      // SETTLE ISOLATION, one level up: one save's scar never
      // starves the world's clock.
      summary.failed++;
      console.error(`[tick] advance failed for colony ${item.gameId}; holding for the next tick:`, (e as Error)?.message || e);
      continue;
    }
    summary.advanced++;
    if (drained.length > 0) {
      // The save has landed (commitOutbox persisted the cleared
      // outbox); only now do the entries go out. The sender never
      // throws, and this call is wrapped besides — a dead push
      // service must never fail a tick.
      try {
        await sendPushes(ownerAccountId, drained, Date.now());
        summary.pushesDrained += drained.length;
      } catch (e) {
        console.error(`[tick] push drain failed for account ${ownerAccountId}:`, (e as Error)?.message || e);
      }
    }
  }

  console.log(
    `[tick] scanned ${summary.scannedGames} games / ${summary.scannedAccounts} accounts · due ${summary.due} · advanced ${summary.advanced}` +
      ` · recent ${summary.skippedRecentlyTouched} · busy ${summary.skippedBusy} · failed ${summary.failed}` +
      ` · pushes ${summary.pushesDrained}${summary.incomplete ? " · INCOMPLETE (bound)" : ""}`,
  );
  return summary;
}
