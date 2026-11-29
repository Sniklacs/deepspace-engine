// THE SAMITRA SANCTUARY (owner Oct 22 2026) — the game's hospital,
// its own module with its own door, its own hero, and its own
// research tree. The owner's ruling, in his shape:
//
//   • CAPACITY: the Sanctuary holds only so many wounded at once.
//     The count is ledgered (patients in / capacity) and nobody is
//     admitted past the roof — the gate says why in one line and
//     points at the way forward (the Button/Go laws).
//   • ITS OWN RESEARCH TREE — four honest lines, researched under
//     this roof with real timers and Codices costs, like the game's
//     other research: the Keeper's Craft (hero advancement), Swift
//     Hands (healing speed), Lean Stores (healing cost — healing is
//     priced in SUPPLIES and the research brings the price down),
//     and More Beds (capacity — the roof itself is research).
//   • ITS OWN HERO: the Sanctuary is a FIELD with a posted hero —
//     the keeper — built in the Barracks hero slot's shape (one
//     sticky slot, per-hero locked-in experience). As the keeper
//     advances, his experience BENDS the house numbers: healing
//     times shorten and capacity grows. The bend seams are named
//     (bendLevel, below); the rates are provisional tuning.
//   • THE WOUNDED (war/wounds.ts) are its patients: admission moves
//     wounded men out of their cohort under this roof; when the stay
//     completes they return WHOLE. Heal time scales by rank — Runts
//     mend fast, Warmongers stay longest. Unadmitted wounded stay
//     wounded and may fight hurt — the commander's choice.
//
// MERGE FOLD-IN (done at the Sanctuary merge, 2026-10-22): the keeper
// post lives in the ONE assignment system (game/escort.ts) as this
// registry's "sanctuary" field — exactly the fold the Barracks made.
// The record below keeps only the field's own ledger (keeper
// experience per hero, the house's research, its patients, and a
// lifetime healed count): THE HOLDER IS NOT HERE ANYMORE. Pre-merge
// records carried `heroId` in this record; sanitize drops it and
// legacySanctuaryKeeper reads it once for the engine's migration.
// Comms (game/comms.ts) and the Daily Debrief (game/debrief.ts) read
// the house through this module's state-shaped helpers.
import type { GameState } from "../types";
import { assignedEscortId } from "../escort";
import { sanctuaryTierBedsBase, sanctuaryTierHealMult } from "../building-tiers";
import {
  addCohort,
  type TroopRoster,
  type TroopTier,
  type TroopType,
} from "./troops";
import { cohortRank, levelOf } from "./troop-xp";
import { cohortWounded } from "./wounds";

/** PROVISIONAL TUNING — the Sanctuary's one block, for the owner's pen. */
export const SANCTUARY_CONFIG = {
  /** Beds before any research or keeper bends. */
  baseCapacity: 20,
  /** More Beds research: beds per level. */
  capacityPerResearchLevel: 10,
  /** Keeper bend: beds per bend level. */
  capacityPerBend: 2,
  /** A Runt's stay (rank 0): 10 minutes under the roof. */
  baseHealMs: 10 * 60_000,
  /** Each ladder rung adds this to the stay — a Warmonger (rung 11)
   *  stays 65 minutes before bends: the longest stay in the house. */
  healMsPerRank: 5 * 60_000,
  /** Swift Hands research: heal time × this, per level (compounding). */
  speedFactorPerLevel: 0.9,
  /** Keeper bend: heal time × this, per bend level (compounding). */
  keeperBendTimeMult: 0.95,
  /** Healing's price in SUPPLIES per troop, at rank 0. */
  baseCostPerTroop: 10,
  /** Plus this per ladder rung — a Warmonger's care costs 54 at base. */
  costPerRank: 4,
  /** Lean Stores research: cost × this, per level (compounding). */
  costFactorPerLevel: 0.9,
  /** Keeper experience per troop healed under his roof. */
  keeperXpPerHealed: 1,
  /** A bend level per this much keeper experience (plus the Keeper's
   *  Craft research level, which adds bends directly). */
  keeperXpPerBend: 100,
  /** Research costs per level (Codices), mirroring the Lab's curve. */
  researchCodices: [4, 8, 15, 25, 40],
  /** Research durations per level (ms), mirroring the Lab's curve. */
  researchDurationMs: [40_000, 70_000, 120_000, 180_000, 300_000],
} as const;

/** Every research line runs level 0 → this, one job at a time. */
export const SANCTUARY_MAX_LEVEL = 5;

export type SanctuaryLineId = "keeper" | "speed" | "cost" | "capacity";

export interface SanctuaryLine {
  id: SanctuaryLineId;
  icon: string;
  name: string;
  /** What the line does, in plain words (the UI carries the copy). */
  effect: string;
}

/** The four lines of the Sanctuary's own tree, in the owner's order:
 *  hero advancement, healing speed, healing cost, capacity. */
export const SANCTUARY_LINES: readonly SanctuaryLine[] = [
  { id: "keeper", icon: "🩺", name: "The Keeper's Craft", effect: "Advances the Sanctuary's hero — each level bends the Hall further (faster healing, more beds)." },
  { id: "speed", icon: "⏱️", name: "Swift Hands", effect: "Healing time −10% per level. Stays under the roof shorten." },
  { id: "cost", icon: "🧺", name: "Lean Stores", effect: "Healing cost −10% per level. Care is priced in supplies; this brings the price down." },
  { id: "capacity", icon: "🛏️", name: "More Beds", effect: "+10 capacity per level. The roof grows." },
] as const;

export function sanctuaryLine(id: string): SanctuaryLine | null {
  return SANCTUARY_LINES.find((l) => l.id === id) ?? null;
}

export interface SanctuaryHealJob {
  id: string;
  /** The cohort the patients came from (they return there if it lives). */
  cohortId: string;
  type: TroopType;
  tier: TroopTier;
  count: number;
  /** Ladder level of the patients — the stay was priced/timed on it. */
  rank: number;
  /** The cohort's identity, restored if the cohort must be re-formed
   *  on completion (it was filtered out at count 0 while they healed). */
  xp: number;
  musteredAt: number;
  startedAt: number;
  completesAt: number;
  /** Supplies charged at admission — the Ledger line the player saw. */
  costSupplies: number;
}

export interface SanctuaryResearchJob {
  lineId: SanctuaryLineId;
  /** The level this job completes INTO. */
  toLevel: number;
  startedAt: number;
  durationMs: number;
}

export interface SanctuaryState {
  /** Keeper experience per hero id — locked in, the hero's own; only
   *  accrues to the hero holding the post when patients complete.
   *  THE HOLDER IS NOT HERE: he is the escort assignment for
   *  "sanctuary" (game/escort.ts) — sanctuaryKeeperId reads him. */
  keeperXp: Record<string, number>;
  /** Research level per line (0..SANCTUARY_MAX_LEVEL). */
  research: Record<SanctuaryLineId, number>;
  /** The one research job running under this roof, if any. */
  researchJob: SanctuaryResearchJob | null;
  /** Patients under the roof. */
  jobs: SanctuaryHealJob[];
  /** Lifetime count of troops who walked out whole — the house's
   *  own tally, the Daily Debrief's healed-overnight diff reads it. */
  healedTotal: number;
  seq: number;
}

export function emptySanctuary(): SanctuaryState {
  return {
    keeperXp: {},
    research: { keeper: 0, speed: 0, cost: 0, capacity: 0 },
    researchJob: null,
    jobs: [],
    healedTotal: 0,
    seq: 0,
  };
}

const LINE_IDS: readonly string[] = SANCTUARY_LINES.map((l) => l.id);

/** Normalize any stored value (migration-safe). Pure. */
export function sanitizeSanctuary(raw: unknown): SanctuaryState {
  const out = emptySanctuary();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<SanctuaryState> & Record<string, unknown>;
  if (r.keeperXp && typeof r.keeperXp === "object") {
    for (const [id, xp] of Object.entries(r.keeperXp as Record<string, unknown>)) {
      if (typeof xp === "number" && isFinite(xp) && xp > 0) out.keeperXp[id] = Math.floor(xp);
    }
  }
  if (r.research && typeof r.research === "object") {
    for (const id of LINE_IDS) {
      const v = (r.research as Record<string, unknown>)[id];
      if (typeof v === "number" && isFinite(v)) {
        out.research[id as SanctuaryLineId] = Math.max(0, Math.min(SANCTUARY_MAX_LEVEL, Math.floor(v)));
      }
    }
  }
  if (r.researchJob && typeof r.researchJob === "object") {
    const j = r.researchJob as Partial<SanctuaryResearchJob>;
    if (typeof j.lineId === "string" && LINE_IDS.includes(j.lineId) && typeof j.startedAt === "number") {
      out.researchJob = {
        lineId: j.lineId as SanctuaryLineId,
        toLevel: Math.max(1, Math.min(SANCTUARY_MAX_LEVEL, Math.floor(j.toLevel ?? 1))),
        startedAt: j.startedAt,
        durationMs: Math.max(1, Math.floor(j.durationMs ?? 1)),
      };
    }
  }
  if (Array.isArray(r.jobs)) {
    for (const rawJob of r.jobs) {
      if (!rawJob || typeof rawJob !== "object") continue;
      const j = rawJob as Partial<SanctuaryHealJob>;
      if (typeof j.id !== "string" || typeof j.cohortId !== "string") continue;
      if (typeof j.count !== "number" || j.count <= 0) continue;
      if (typeof j.completesAt !== "number") continue;
      out.jobs.push({
        id: j.id,
        cohortId: j.cohortId,
        type: (typeof j.type === "string" ? j.type : "reaver") as TroopType,
        tier: (typeof j.tier === "number" ? j.tier : 1) as TroopTier,
        count: Math.floor(j.count),
        rank: Math.max(0, Math.min(11, Math.floor(j.rank ?? 0))),
        xp: Math.max(0, Math.floor(j.xp ?? 0)),
        musteredAt: typeof j.musteredAt === "number" ? j.musteredAt : 0,
        startedAt: typeof j.startedAt === "number" ? j.startedAt : 0,
        completesAt: j.completesAt,
        costSupplies: Math.max(0, Math.floor(j.costSupplies ?? 0)),
      });
    }
  }
  if (typeof r.healedTotal === "number" && isFinite(r.healedTotal) && r.healedTotal > 0) {
    out.healedTotal = Math.floor(r.healedTotal);
  }
  if (typeof r.seq === "number" && isFinite(r.seq) && r.seq >= 0) out.seq = Math.floor(r.seq);
  if (out.seq < out.jobs.length) out.seq = out.jobs.length;
  return out;
}

/** The keeper a PRE-MERGE record carried in its own slot, if any —
 *  read once by the migration (engine.ensureSanctuary) and then never
 *  again: the escort assignment is the only holder now. */
export function legacySanctuaryKeeper(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const h = (raw as { heroId?: unknown }).heroId;
  return typeof h === "string" && h.length > 0 ? h : null;
}

/** The state's Sanctuary record, sanitized for reading (no write). */
export function sanctuaryRecord(state: GameState): SanctuaryState {
  return sanitizeSanctuary((state as { sanctuary?: unknown }).sanctuary);
}

/** The state's Sanctuary record, sanitized and written back — the
 *  mutable copy the house's own verbs work on (the Barracks accrual's
 *  discipline). */
export function mutableSanctuary(state: GameState): SanctuaryState {
  const s = sanctuaryRecord(state);
  (state as { sanctuary?: SanctuaryState }).sanctuary = s;
  return s;
}

/** The hero keeping the Sanctuary — the escort assignment, the one
 *  system's answer (null = the post stands empty). */
export function sanctuaryKeeperId(state: GameState): string | null {
  return assignedEscortId(state, "sanctuary");
}

/** A hero's locked-in keeper experience (the record's own ledger —
 *  posting itself lives in the ONE assignment system now). */
export function keeperXpOf(s: SanctuaryState, heroId: string | null | undefined): number {
  if (!heroId) return 0;
  const xp = s.keeperXp[heroId];
  return typeof xp === "number" && xp > 0 ? Math.floor(xp) : 0;
}

/** The current keeper's experience (0 with the post empty). */
export function currentKeeperXp(state: GameState): number {
  return keeperXpOf(sanctuaryRecord(state), sanctuaryKeeperId(state));
}

/**
 * THE BEND SEAM: how far the keeper bends the house. Bend level =
 * the Keeper's Craft research level (the hero-advancement line)
 * + one per keeperXpPerBend of the CURRENT keeper's locked-in
 * experience. An empty post bends nothing beyond the research.
 */
export function bendLevelFor(s: SanctuaryState, holderId: string | null): number {
  return s.research.keeper + Math.floor(keeperXpOf(s, holderId) / SANCTUARY_CONFIG.keeperXpPerBend);
}

export function bendLevel(state: GameState): number {
  return bendLevelFor(sanctuaryRecord(state), sanctuaryKeeperId(state));
}

/** Beds under the roof for a record + holder: tier base + capacity
 *  research + bends (design/building-tiers.md §11 — the tier is the
 *  floor the lines compose on; at T1 the base is today's 20). */
export function capacityFor(
  s: SanctuaryState,
  holderId: string | null,
  bedsBase: number = SANCTUARY_CONFIG.baseCapacity,
): number {
  return (
    bedsBase +
    SANCTUARY_CONFIG.capacityPerResearchLevel * s.research.capacity +
    SANCTUARY_CONFIG.capacityPerBend * bendLevelFor(s, holderId)
  );
}

/** Beds under the roof right now. */
export function sanctuaryCapacity(state: GameState): number {
  return capacityFor(sanctuaryRecord(state), sanctuaryKeeperId(state), sanctuaryTierBedsBase(state));
}

/** Patients currently under the roof (the Ledger's "in" number). */
export function patientsIn(s: SanctuaryState): number {
  return s.jobs.reduce((n, j) => n + j.count, 0);
}

/** Heal time for one stay at a ladder rank, with this house's current
 *  research and keeper bends. Beds are parallel: the stay is priced
 *  per admission, not per head — capacity is the batch constraint.
 *  BUILDING TIERS (§11): the tier multiplier composes beside Swift
 *  Hands and the bend (×1.00 at T1 — today's stays, unchanged). */
export function healTimeFor(
  s: SanctuaryState,
  holderId: string | null,
  rank: number,
  tierMult: number = 1,
): number {
  const level = levelOf(rank);
  const base = SANCTUARY_CONFIG.baseHealMs + SANCTUARY_CONFIG.healMsPerRank * level;
  const speed = Math.pow(SANCTUARY_CONFIG.speedFactorPerLevel, s.research.speed);
  const bend = Math.pow(SANCTUARY_CONFIG.keeperBendTimeMult, bendLevelFor(s, holderId));
  return Math.max(1, Math.round(base * speed * bend * tierMult));
}

export function healTimeMs(state: GameState, rank: number): number {
  return healTimeFor(sanctuaryRecord(state), sanctuaryKeeperId(state), rank, sanctuaryTierHealMult(state));
}

/** Supplies per troop for one stay at a ladder rank, with this
 *  house's current research (the keeper's bends shorten time and
 *  grow the roof; the price bends with Lean Stores research). */
export function healCostFor(s: SanctuaryState, rank: number): number {
  const level = levelOf(rank);
  const base = SANCTUARY_CONFIG.baseCostPerTroop + SANCTUARY_CONFIG.costPerRank * level;
  return Math.max(1, Math.ceil(base * Math.pow(SANCTUARY_CONFIG.costFactorPerLevel, s.research.cost)));
}

export function healCostPerTroop(state: GameState, rank: number): number {
  return healCostFor(sanctuaryRecord(state), rank);
}

/** The next research step on a line: its Codices cost and duration,
 *  or null at the line's top (or for an unknown line). */
export function nextResearchStep(
  s: SanctuaryState,
  lineId: string,
): { toLevel: number; codicesCost: number; durationMs: number } | null {
  const line = sanctuaryLine(lineId);
  if (!line) return null;
  const cur = s.research[line.id];
  if (cur >= SANCTUARY_MAX_LEVEL) return null;
  return {
    toLevel: cur + 1,
    codicesCost: SANCTUARY_CONFIG.researchCodices[cur],
    durationMs: SANCTUARY_CONFIG.researchDurationMs[cur],
  };
}

export interface AdmitResult {
  ok: boolean;
  error?: string;
  job?: SanctuaryHealJob;
  /** Total supplies charged (per-troop cost × count). */
  costSupplies?: number;
}

/**
 * Admit `count` wounded from one cohort under the roof. The men move
 * OUT of the cohort (they are not deployable while they heal) and the
 * supplies are charged at admission — the Ledger price is the price
 * quoted at this house's current research. Pure except for the
 * stockpile object it deducts through (advanceTroopHome's pattern).
 * Refusals change nothing and spend nothing.
 */
export function admitPatients(
  state: GameState,
  roster: TroopRoster,
  stock: { supplies: number },
  cohortId: string,
  count: number,
  now: number,
): AdmitResult {
  const s = mutableSanctuary(state);
  const holderId = sanctuaryKeeperId(state);
  const n = Math.max(0, Math.trunc(count));
  if (n <= 0) return { ok: false, error: "Choose how many wounded to admit." };
  const cohort = roster.cohorts.find((c) => c.id === cohortId);
  if (!cohort) return { ok: false, error: "That cohort isn't in the garrison." };
  const wounded = cohortWounded(cohort);
  if (wounded <= 0) return { ok: false, error: "Nobody in that cohort is wounded." };
  if (n > wounded) return { ok: false, error: `Only ${wounded} of them are wounded.` };
  const cap = capacityFor(s, holderId, sanctuaryTierBedsBase(state));
  const inside = patientsIn(s);
  if (inside + n > cap) {
    return {
      ok: false,
      error: `The Sanctuary is full — ${inside} of ${cap} beds taken. Heal who is here, or grow the roof (More Beds research).`,
    };
  }
  const rank = cohortRank(cohort);
  const per = healCostFor(s, rank);
  const cost = per * n;
  if (stock.supplies < cost) {
    return {
      ok: false,
      error: `Healing ${n} costs ${cost} supplies — you hold ${Math.floor(stock.supplies)}.`,
    };
  }
  stock.supplies -= cost;
  cohort.count -= n;
  cohort.wounded = Math.max(0, wounded - n);
  if (cohort.wounded <= 0) delete cohort.wounded;
  const job: SanctuaryHealJob = {
    id: `sj-${++s.seq}`,
    cohortId: cohort.id,
    type: cohort.type,
    tier: cohort.tier,
    count: n,
    rank,
    xp: cohort.xp ?? 0,
    musteredAt: cohort.musteredAt,
    startedAt: now,
    completesAt: now + healTimeFor(s, holderId, rank, sanctuaryTierHealMult(state)),
    costSupplies: cost,
  };
  s.jobs.push(job);
  return { ok: true, job, costSupplies: cost };
}

/** Start the next research step on a line. The engine checks and
 *  deducts the Codices (nextResearchStep) before calling. */
export function startSanctuaryResearch(
  s: SanctuaryState,
  lineId: string,
  now: number,
): { ok: boolean; error?: string; job?: SanctuaryResearchJob } {
  const line = sanctuaryLine(lineId);
  if (!line) return { ok: false, error: "That isn't a line of this Hall's research." };
  if (s.researchJob) {
    return { ok: false, error: `The Hall is already studying ${sanctuaryLine(s.researchJob.lineId)?.name ?? "a line"} — one study at a time under this roof.` };
  }
  const step = nextResearchStep(s, lineId);
  if (!step) return { ok: false, error: `${line.name} is fully learned — the line stands at its top.` };
  const job: SanctuaryResearchJob = {
    lineId: line.id,
    toLevel: step.toLevel,
    startedAt: now,
    durationMs: step.durationMs,
  };
  s.researchJob = job;
  return { ok: true, job };
}

export interface SanctuaryResolution {
  /** Stays completed this pass: the men returned, per job. */
  healed: { job: SanctuaryHealJob }[];
  /** The research line that completed this pass, if any. */
  researchDone: SanctuaryLineId | null;
  /** Keeper experience gained by the current keeper this pass. */
  keeperGained: number;
}

/**
 * Resolve everything due under the roof at `now` (advance()'s lazy,
 * idempotent discipline): research completes into its level; heal
 * jobs complete and their men return WHOLE to their cohort — or the
 * cohort is re-formed from the job's stored identity when the
 * original was filtered out at count 0 while they healed. The men
 * who return are NOT wounded (that is the point of the house). The
 * keeper holding the post at completion gains experience per healed
 * troop — healing is his work, and it is only his while he stands here.
 */
export function resolveSanctuary(state: GameState, roster: TroopRoster, now: number): SanctuaryResolution {
  const s = mutableSanctuary(state);
  const holderId = sanctuaryKeeperId(state);
  const out: SanctuaryResolution = { healed: [], researchDone: null, keeperGained: 0 };
  if (s.researchJob && now - s.researchJob.startedAt >= s.researchJob.durationMs) {
    s.research[s.researchJob.lineId] = Math.max(s.research[s.researchJob.lineId], s.researchJob.toLevel);
    out.researchDone = s.researchJob.lineId;
    s.researchJob = null;
  }
  const done = s.jobs.filter((j) => now >= j.completesAt);
  if (done.length === 0) return out;
  s.jobs = s.jobs.filter((j) => now < j.completesAt);
  for (const job of done) {
    const cohort = roster.cohorts.find((c) => c.id === job.cohortId);
    if (cohort) {
      cohort.count += job.count;
    } else {
      const reborn = addCohort(roster, job.type, job.count, job.musteredAt, 0, job.tier, job.xp);
      reborn.id = job.cohortId;
      // Keep the roster's sequence ahead of any re-formed id.
      const seqNum = parseInt(job.cohortId.split("-").pop() ?? "0", 10);
      if (Number.isFinite(seqNum) && roster.seq <= seqNum) roster.seq = seqNum + 1;
    }
    out.healed.push({ job });
    s.healedTotal += job.count;
    if (holderId) {
      const gained = job.count * SANCTUARY_CONFIG.keeperXpPerHealed;
      s.keeperXp[holderId] = keeperXpOf(s, holderId) + gained;
      out.keeperGained += gained;
    }
  }
  return out;
}
