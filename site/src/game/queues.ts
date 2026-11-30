// queues.ts — THE PLAYER'S QUEUES (Hans, Nov 26 2026).
//
// "Is there anything wrong with us putting in a build queue? I want a
// research queue... set up a bunch of research all in one shot — this
// will help optimize and feed where people don't have to be so damn
// manual. And exploration queues."
//
// Three waiting lines on the colony record (state.queues), worked by
// the engine's advance loop (the drivers live in engine.ts beside the
// officer-course driver, because the begin/launch verbs are the
// engine's own truth):
//
//   TROOPS      — muster orders lined up behind the Barracks' running
//                 lines; an item starts (and is charged) when its
//                 type's line frees, in per-type order.
//   RESEARCH    — a stack of tech ids worked in order through
//                 beginResearch: the player lays the whole path in
//                 one shot and the bench walks it.
//   EXPLORATION — expeditions lined up; the head launches when a
//                 field slot frees, through launchExpedition.
//
// THE QUEUE CLOCK (Hans, Nov 26 2026): each queue holds at most a
// ROLLING 24 HOURS of work, measured from when the player starts the
// queue — never cut at the daily reset. The reckoning: the waiting
// items' durations plus the remaining time of the queue-started item
// currently running. As work burns off, room frees to top up.
//
// THE HOLD LAW: an item that can't run when its turn comes HOLDS and
// says why — the refusal of the game's own verb, verbatim, on the
// queue's waiting line (NEED / HAVE / SHORT in the verb's own words).
// Nothing is silently skipped and nothing is silently dropped. (An
// already-satisfied research step prunes as DONE — derived truth,
// the officer-course ledger's rule, not a drop.)
//
// FREEDOM LAW: the queues are conveniences, never fences. Every hand
// verb (muster, begin research, launch) works exactly as before and
// never consults this file; a hand-started job simply occupies the
// bench/line/field while the queue waits its turn.

import {
  ARMORY_TREE,
  BUNKER_TREE,
  DEFENSE_SYSTEMS_TREE,
  EXTRACTION_TREE,
  GRAVIMETRIC_TREE,
  MUSTER_TIER_TREE,
  ORBITAL_TREE,
  REVELATION_TREE,
  SPACE_TRAINING_TREE,
  SPY_TREE,
  TECH_TREE,
} from "./research";
import { isSatelliteTech, parseSatelliteTech, satelliteTechFor } from "./satellites";
import { SCOUT_TECH_DURATION_MS, SCOUT_TECH_ID } from "./worldmap";
import { ZONES, runTimerMs, runTimerMsForRange } from "./zones";
import {
  isTroopTier,
  isTroopType,
  label,
  musterDurationMs,
  tierUnlocked,
  type TroopTier,
  type TroopType,
} from "./war/troops";
import type { GameState } from "./types";

/** The queue clock: no queue holds more than 24 hours of work. */
export const QUEUE_WINDOW_MS = 24 * 3_600_000;

// ---------------------------------------------------------------------------
// The record
// ---------------------------------------------------------------------------

export interface TroopQueueItem {
  id: string;
  type: TroopType;
  tier: TroopTier;
  count: number;
  queuedAt: number;
}

export interface ResearchQueueRecord {
  /** Tech ids in working order. Researched ids prune as DONE. */
  items: string[];
  /** The driver's last word on why the head is not running (the
   *  begin verb's refusal, verbatim). Absent while the head runs or
   *  the stack is empty. */
  waitingReason?: string;
  /** The tech the driver last started from this stack — its remaining
   *  time counts against the queue clock until it lands. */
  activeTechId?: string;
}

export interface ExplorationQueueItem {
  id: string;
  zoneId: string;
  scientists: number;
  queuedAt: number;
}

export interface ExplorationQueueRecord {
  items: ExplorationQueueItem[];
  /** The launch verb's refusal, verbatim, while the head holds. */
  waitingReason?: string;
  /** The expedition the driver last launched from this queue — its
   *  remaining time counts against the queue clock until it lands. */
  activeExpeditionId?: string;
}

export interface ColonyQueues {
  troops: TroopQueueItem[];
  /** Why the troop line is holding (the first held item's reason, in
   *  NEED / HAVE / SHORT words). Absent while everything startable
   *  has started. */
  troopsWaitingReason?: string;
  research: ResearchQueueRecord;
  exploration: ExplorationQueueRecord;
}

export function emptyQueues(): ColonyQueues {
  return { troops: [], research: { items: [] }, exploration: { items: [] } };
}

// ---------------------------------------------------------------------------
// Sanitizer — scar discipline (Nov 23 2026): a drifted record never
// throws; unparseable entries drop, the rest reads clean.
// ---------------------------------------------------------------------------

function cleanWaiting(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 && v.length <= 400 ? v : undefined;
}

export function sanitizeQueues(raw: unknown): ColonyQueues {
  const out = emptyQueues();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.troops)) {
    for (const e of r.troops) {
      if (!e || typeof e !== "object") continue;
      const it = e as Record<string, unknown>;
      if (typeof it.id !== "string" || !it.id) continue;
      if (typeof it.type !== "string" || !isTroopType(it.type)) continue;
      if (!isTroopTier(it.tier as number)) continue;
      const count = Math.trunc(Number(it.count));
      if (!(count > 0) || count > 2000) continue;
      out.troops.push({
        id: it.id.slice(0, 64),
        type: it.type,
        tier: it.tier as TroopTier,
        count,
        queuedAt: typeof it.queuedAt === "number" && Number.isFinite(it.queuedAt) ? it.queuedAt : 0,
      });
    }
  }
  out.troopsWaitingReason = cleanWaiting(r.troopsWaitingReason);
  const rs = r.research as Record<string, unknown> | undefined;
  if (rs && typeof rs === "object") {
    if (Array.isArray(rs.items)) {
      out.research.items = rs.items
        .filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 80)
        .slice(0, 200);
    }
    out.research.waitingReason = cleanWaiting(rs.waitingReason);
    if (typeof rs.activeTechId === "string" && rs.activeTechId) out.research.activeTechId = rs.activeTechId.slice(0, 80);
  }
  const ex = r.exploration as Record<string, unknown> | undefined;
  if (ex && typeof ex === "object") {
    if (Array.isArray(ex.items)) {
      for (const e of ex.items) {
        if (!e || typeof e !== "object") continue;
        const it = e as Record<string, unknown>;
        if (typeof it.id !== "string" || !it.id) continue;
        if (typeof it.zoneId !== "string" || !it.zoneId) continue;
        const sci = Math.trunc(Number(it.scientists));
        out.exploration.items.push({
          id: it.id.slice(0, 64),
          zoneId: it.zoneId.slice(0, 80),
          scientists: sci > 0 ? Math.min(sci, 99) : 1,
          queuedAt: typeof it.queuedAt === "number" && Number.isFinite(it.queuedAt) ? it.queuedAt : 0,
        });
      }
    }
    out.exploration.waitingReason = cleanWaiting(ex.waitingReason);
    if (typeof ex.activeExpeditionId === "string" && ex.activeExpeditionId) {
      out.exploration.activeExpeditionId = ex.activeExpeditionId.slice(0, 64);
    }
  }
  return out;
}

/** Records already through the sanitizer — ensure is identity-stable
 *  for them, so a verb can hold the record across a work reckoning
 *  without its pushes landing on an orphaned copy. */
const cleanRecords = new WeakSet<object>();

/** Read (and if needed, repair) the colony's queue record in place. */
export function ensureQueues(state: GameState): ColonyQueues {
  const current = state.queues as ColonyQueues | null | undefined;
  if (current && typeof current === "object" && cleanRecords.has(current)) return current;
  const clean = sanitizeQueues(current);
  cleanRecords.add(clean);
  state.queues = clean;
  return clean;
}

// ---------------------------------------------------------------------------
// Durations — the queue clock's unit of account.
// ---------------------------------------------------------------------------

/** One troop item's work, at the muster's base pace. (Barracks pace
 *  gifts — tier timeMult, the Swift Muster rite — only shorten the
 *  real run; the clock is charged at base, the player's planning
 *  number. Pencil flagged in QUEUES-CHECKPOINT.) */
export function troopQueueItemMs(item: Pick<TroopQueueItem, "count" | "tier">): number {
  return musterDurationMs(item.count, item.tier);
}

const RESEARCH_TREES: ReadonlyArray<ReadonlyArray<{ id: string; durationMs: number }>> = [
  TECH_TREE,
  REVELATION_TREE,
  ARMORY_TREE,
  MUSTER_TIER_TREE,
  DEFENSE_SYSTEMS_TREE,
  BUNKER_TREE,
  EXTRACTION_TREE,
  SPY_TREE,
  SPACE_TRAINING_TREE,
  ORBITAL_TREE,
  GRAVIMETRIC_TREE,
];

/** The catalog base duration of any researchable id, or null when no
 *  catalog knows it. Leader pace shortens the real run; the queue
 *  clock reckons at base, like the Lab's own card. */
export function researchBaseDurationMs(techId: string): number | null {
  for (const tree of RESEARCH_TREES) {
    const hit = tree.find((t) => t.id === techId);
    if (hit) return hit.durationMs;
  }
  if (isSatelliteTech(techId)) {
    const p = parseSatelliteTech(techId)!;
    return satelliteTechFor(p.nodeId, p.stage).durationMs;
  }
  if (techId === SCOUT_TECH_ID) return SCOUT_TECH_DURATION_MS;
  return null;
}

/** True when any research catalog knows the id (queueable at all). */
export function isQueueableResearch(techId: string): boolean {
  return researchBaseDurationMs(techId) !== null;
}

/** One exploration item's work: the zone's distance band. An unknown
 *  (risen living-site) zone reckons at the ceiling band — the honest
 *  worst case; the launch itself will speak for the site. */
export function explorationQueueItemMs(item: Pick<ExplorationQueueItem, "zoneId">): number {
  const zone = ZONES.find((z) => z.id === item.zoneId);
  return zone ? runTimerMs(zone) : runTimerMsForRange(Number.POSITIVE_INFINITY);
}

// ---------------------------------------------------------------------------
// The clock: work held, room left.
// ---------------------------------------------------------------------------

/** Work the troop queue holds: waiting items at base pace + the
 *  remaining time on the Barracks' running muster orders (whoever
 *  started them — the line is occupied either way). */
export function troopQueueWorkMs(state: GameState, now: number): number {
  const q = ensureQueues(state);
  let ms = 0;
  for (const item of q.troops) ms += troopQueueItemMs(item);
  const orders = state.troops?.home?.musterQueue ?? [];
  for (const o of orders) {
    if (!o || typeof o !== "object") continue;
    ms += Math.max(0, (o.completesAt ?? 0) - now);
  }
  return ms;
}

/** Work the research queue holds: waiting stack at catalog base + the
 *  remaining time of the queue-started job still on the bench. */
export function researchQueueWorkMs(state: GameState, now: number): number {
  const q = ensureQueues(state);
  let ms = 0;
  for (const id of q.research.items) ms += researchBaseDurationMs(id) ?? 0;
  if (q.research.activeTechId) {
    const job = (state.researchJobs ?? []).find(
      (j) => !!j && typeof j === "object" && j.techId === q.research.activeTechId && j.status === "researching",
    );
    if (job) ms += Math.max(0, job.startedAt + job.durationMs - now);
  }
  return ms;
}

/** Work the exploration queue holds: waiting runs at their bands +
 *  the remaining time of the queue-launched run still out. */
export function explorationQueueWorkMs(state: GameState, now: number): number {
  const q = ensureQueues(state);
  let ms = 0;
  for (const item of q.exploration.items) ms += explorationQueueItemMs(item);
  if (q.exploration.activeExpeditionId) {
    const run = (state.expeditions ?? []).find(
      (e) => !!e && typeof e === "object" && e.id === q.exploration.activeExpeditionId && e.status === "out",
    );
    if (run) ms += Math.max(0, run.startedAt + run.durationMs - now);
  }
  return ms;
}

/** Room left on a queue's 24-hour clock. */
export function queueRoomMs(workMs: number): number {
  return Math.max(0, QUEUE_WINDOW_MS - workMs);
}

/** A clock span in the player's words, for queue ledgers and refusals. */
export function fmtQueueSpan(ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h <= 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function clockRefusal(what: string, itemMs: number, workMs: number): string {
  return (
    `The ${what} queue's 24-hour clock is full. NEED ${fmtQueueSpan(itemMs)} for this — ` +
    `HAVE ${fmtQueueSpan(queueRoomMs(workMs))} of room (${fmtQueueSpan(workMs)} already lined up). ` +
    `Let some work burn off, or drop something from the line.`
  );
}

// ---------------------------------------------------------------------------
// Verbs — enqueue / drop / clear. Each returns the house result shape;
// the API door routes them, the drivers in engine.ts work them.
// ---------------------------------------------------------------------------

export type QueueVerbResult = { ok: boolean; error?: string };

let queueSeq = 0;
function queueItemId(prefix: string, now: number): string {
  queueSeq += 1;
  return `${prefix}-${now.toString(36)}-${queueSeq}-${Math.floor(Math.random() * 1000)}`;
}

/** Line up a troop muster behind the Barracks' running orders. The
 *  supplies are charged when the order STARTS (the driver's word),
 *  never at queue time — a line you can't yet afford still stands. */
export function queueTroops(
  state: GameState,
  args: { type: string; count: number; tier?: number },
  now: number,
): QueueVerbResult & { item?: TroopQueueItem } {
  const q = ensureQueues(state);
  if (!isTroopType(args.type)) return { ok: false, error: "Unknown troop type." };
  const tier = args.tier === undefined ? 1 : args.tier;
  if (!isTroopTier(tier)) return { ok: false, error: "Unknown troop tier." };
  if (!tierUnlocked(state.techsResearched ?? [], tier)) {
    return { ok: false, error: `Tier ${tier} troops need muster research first — open the Lab.` };
  }
  const count = Math.trunc(args.count);
  if (!(count > 0)) return { ok: false, error: "Muster at least one troop." };
  if (count > 2000) return { ok: false, error: "One line holds at most 2,000 troops." };
  const item: TroopQueueItem = { id: queueItemId("tq", now), type: args.type, tier, count, queuedAt: now };
  const work = troopQueueWorkMs(state, now);
  if (troopQueueItemMs(item) > queueRoomMs(work)) {
    return { ok: false, error: clockRefusal("build", troopQueueItemMs(item), work) };
  }
  q.troops.push(item);
  return { ok: true, item };
}

export function dropTroopQueueItem(state: GameState, itemId: string): QueueVerbResult {
  const q = ensureQueues(state);
  const before = q.troops.length;
  q.troops = q.troops.filter((i) => i.id !== itemId);
  return q.troops.length < before ? { ok: true } : { ok: false, error: "That line isn't in the queue." };
}

export function clearTroopQueue(state: GameState): QueueVerbResult {
  const q = ensureQueues(state);
  q.troops = [];
  q.troopsWaitingReason = undefined;
  return { ok: true };
}

/** Stack a research project on the player's own path. Duplicates of a
 *  running/held step are refused; an already-researched step is
 *  refused in plain words (the stack is a plan, not a history). */
export function queueResearch(state: GameState, techId: string, now: number): QueueVerbResult {
  const q = ensureQueues(state);
  const base = researchBaseDurationMs(techId);
  if (base === null) return { ok: false, error: "Unknown research project." };
  if ((state.techsResearched ?? []).includes(techId)) {
    return { ok: false, error: "Already researched — the stack holds only work still to do." };
  }
  if (q.research.items.includes(techId)) {
    return { ok: false, error: "Already on your research stack." };
  }
  if ((state.researchJobs ?? []).some((j) => !!j && typeof j === "object" && j.techId === techId && j.status === "researching")) {
    return { ok: false, error: "Already being researched." };
  }
  const work = researchQueueWorkMs(state, now);
  if (base > queueRoomMs(work)) return { ok: false, error: clockRefusal("research", base, work) };
  q.research.items.push(techId);
  return { ok: true };
}

export function dropResearchQueueItem(state: GameState, techId: string): QueueVerbResult {
  const q = ensureQueues(state);
  const before = q.research.items.length;
  q.research.items = q.research.items.filter((id) => id !== techId);
  if (q.research.items.length === before) return { ok: false, error: "That project isn't on your stack." };
  if (q.research.items.length === 0) q.research.waitingReason = undefined;
  return { ok: true };
}

export function clearResearchQueue(state: GameState): QueueVerbResult {
  const q = ensureQueues(state);
  q.research.items = [];
  q.research.waitingReason = undefined;
  return { ok: true };
}

/** Line up an expedition behind the teams in the field. Costs are
 *  charged by launchExpedition when the run actually leaves. */
export function queueExploration(
  state: GameState,
  args: { zoneId: string; scientists?: number },
  now: number,
): QueueVerbResult & { item?: ExplorationQueueItem } {
  const q = ensureQueues(state);
  if (typeof args.zoneId !== "string" || !args.zoneId) return { ok: false, error: "Name the destination first." };
  const scientists = Math.max(1, Math.min(99, Math.trunc(args.scientists ?? 1) || 1));
  const item: ExplorationQueueItem = { id: queueItemId("eq", now), zoneId: args.zoneId, scientists, queuedAt: now };
  const work = explorationQueueWorkMs(state, now);
  if (explorationQueueItemMs(item) > queueRoomMs(work)) {
    return { ok: false, error: clockRefusal("exploration", explorationQueueItemMs(item), work) };
  }
  q.exploration.items.push(item);
  return { ok: true, item };
}

export function dropExplorationQueueItem(state: GameState, itemId: string): QueueVerbResult {
  const q = ensureQueues(state);
  const before = q.exploration.items.length;
  q.exploration.items = q.exploration.items.filter((i) => i.id !== itemId);
  if (q.exploration.items.length === before) return { ok: false, error: "That run isn't in the queue." };
  if (q.exploration.items.length === 0) q.exploration.waitingReason = undefined;
  return { ok: true };
}

export function clearExplorationQueue(state: GameState): QueueVerbResult {
  const q = ensureQueues(state);
  q.exploration.items = [];
  q.exploration.waitingReason = undefined;
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Ledgers — what the panels render. Derived from the record + the
// colony's live truth, so a ledger can never drift from the game.
// ---------------------------------------------------------------------------

export interface TroopQueueLedger {
  items: Array<{ id: string; label: string; count: number; tier: number; span: string }>;
  waitingReason?: string;
  workSpan: string;
  roomSpan: string;
}

export function troopQueueLedger(state: GameState, now: number): TroopQueueLedger {
  const q = ensureQueues(state);
  const work = troopQueueWorkMs(state, now);
  return {
    items: q.troops.map((i) => ({
      id: i.id,
      label: label(i.type),
      count: i.count,
      tier: i.tier,
      span: fmtQueueSpan(troopQueueItemMs(i)),
    })),
    waitingReason: q.troopsWaitingReason,
    workSpan: fmtQueueSpan(work),
    roomSpan: fmtQueueSpan(queueRoomMs(work)),
  };
}

export interface ResearchQueueLedger {
  items: Array<{ techId: string; span: string; done: boolean; running: boolean }>;
  waitingReason?: string;
  workSpan: string;
  roomSpan: string;
}

export function researchQueueLedger(state: GameState, now: number): ResearchQueueLedger {
  const q = ensureQueues(state);
  const work = researchQueueWorkMs(state, now);
  return {
    items: q.research.items.map((techId) => ({
      techId,
      span: fmtQueueSpan(researchBaseDurationMs(techId) ?? 0),
      done: (state.techsResearched ?? []).includes(techId),
      running: (state.researchJobs ?? []).some(
        (j) => !!j && typeof j === "object" && j.techId === techId && j.status === "researching",
      ),
    })),
    waitingReason: q.research.waitingReason,
    workSpan: fmtQueueSpan(work),
    roomSpan: fmtQueueSpan(queueRoomMs(work)),
  };
}

export interface ExplorationQueueLedger {
  items: Array<{ id: string; zoneId: string; zoneName: string; scientists: number; span: string }>;
  waitingReason?: string;
  workSpan: string;
  roomSpan: string;
}

export function explorationQueueLedger(state: GameState, now: number): ExplorationQueueLedger {
  const q = ensureQueues(state);
  const work = explorationQueueWorkMs(state, now);
  return {
    items: q.exploration.items.map((i) => ({
      id: i.id,
      zoneId: i.zoneId,
      zoneName: ZONES.find((z) => z.id === i.zoneId)?.name ?? i.zoneId,
      scientists: i.scientists,
      span: fmtQueueSpan(explorationQueueItemMs(i)),
    })),
    waitingReason: q.exploration.waitingReason,
    workSpan: fmtQueueSpan(work),
    roomSpan: fmtQueueSpan(queueRoomMs(work)),
  };
}
