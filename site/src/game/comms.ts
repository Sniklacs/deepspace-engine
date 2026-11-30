// comms.ts — COMMS: the assigned heroes ARE the comms (owner 2026-10-22).
//
// The owner designed this live and drilled the exact exchange, confirming
// "Exactly, that's exactly what I want":
//
//   · "Open comms" raises the channel itself. The channel stays OPEN
//     10 SECONDS from the last exchange (COMMS_CONFIG.windowMs — his
//     number, not tuning): hail, answer, follow-up order all fit in
//     one window, and every handled exchange refreshes it, so a
//     conversation in flow is never cut mid-sentence. Tapping the
//     comms button again closes it immediately.
//
//   · THE HAIL RULE: hit comms, say a hero's name — "Gadreel" — and
//     you GET AN ANSWER. The posted Escort of a field answers with his
//     name, his station, and his field's standing. A hero who holds
//     no post still answers and says so. A name that is not on the
//     earned roster is never answered — it fails closed to the battle
//     lane's "not heard", like any other mishearing. No call into the
//     void, and no invented hero either.
//
//   · COMMS = YOU SPEAK TO THE HERO POSTED ON A FIELD. He answers
//     FROM HIS FIELD'S REAL STATE ("Level 3. Do you want to
//     advance?") — the answer plus the field's natural next action as
//     an OFFER. If the spoken thing is not a question or order his
//     field knows, he says so in one line and names what his field
//     CAN do. Never silence, never a bare refusal.
//
//   · THE GO PROTOCOL (owner steer, 2026-10-22): an order is read
//     back — the order, its ledger (hold / cost / remains), and for a
//     rush its tier — and NOTHING executes until the commander's Go
//     word lands inside the window. The Go set is tight and
//     deliberate: "go", "spend it", "spend them" (comms.kw.go, with
//     localized equivalents). An ambiguous affirmative — "yeah",
//     "ok" — does NOT spend: the hero asks for the go word and the
//     readback stands. A readback that never gets its Go before the
//     window closes executes nothing and spends nothing.
//
//   · TIERED RUSHES (owner steer, 2026-10-22): a rush is 25%, 50% or
//     the whole 100% of the time LEFT on the timer. Stated in the
//     order ("50% rush") there is no ask-back — the hero acknowledges
//     ("Acknowledged, 50% rush"), reads the ledger, and waits for Go.
//     Unstated, he asks: "Do you want 25% rush, 50% rush, or the
//     whole 100% rush?" — each tier priced on the ledger. Only the
//     chosen tier executes, on Go, through the real doors.
//
//     THE HONEST MAPPING (the engine's real speed-up pricing): the
//     field's speed-up machinery is TIME TOKENS — held tokens of
//     fixed sizes (the earned 1-minute and 5-minute) spent through
//     applyTimeTokenFn, the same door the Cradle's own speed-up
//     buttons use. A token cuts its own duration, never a percentage,
//     and a timer's total compression is floored at
//     MIN_TIMER_FRACTION of its base (time-tokens.ts). So a tier is
//     PLANNED at this layer: the smallest held tokens that together
//     reach the tier's share of the remaining time, clamped by the
//     floor's headroom — and the readback states the cut the plan
//     ACTUALLY delivers. If held tokens fall short of a tier, the
//     price line says so; if the floor binds the 100% tier, the line
//     says the floor keeps the last stretch. No partial effect is
//     ever faked: what executes is real token spends, one per token,
//     through the real door.
//
//   · CALL AND VERIFY (owner 2026-10-23, christened by him: "we
//     can't just guess — call, verify"): players speak in slang and a
//     dozen ways of saying the same thing, and dictation mangles the
//     rest — so the ear is LOOSE, and where a line cannot be resolved
//     it ASKS BACK instead of dying as silence. A name two heroes
//     answer to asks WHICH one, naming both; the pick completes the
//     hail. A near-miss — a name garbled past the name-completion
//     tolerance, an order word mangled — is read back by the man it
//     most likely meant ("Say again, Commander — I heard …"), and
//     only an affirmation (the broad slang set, comms.kw.affirm)
//     routes it as if the line had resolved. A denial clears it
//     politely; anything else clears it and processes normally. The
//     clarification NEVER executes on the fuzzy match itself: a
//     state-changing order inside a verified line still lands as a
//     Go Protocol readback. And a line nothing can claim gets a
//     SPOKEN acknowledgment from the pool (comms.unheard.*) — honest
//     that nothing was understood, never pretending an order was
//     taken, never the same line twice in a row.
//
//   · FIELD-GENERIC GRAMMAR: a field registers its station, its
//     status lines, and its question/order grammar (COMMS_FIELDS).
//     Three fields are docked: the HELM (status: who holds it;
//     orders: the standing battle voice set, relayed untouched),
//     EXPLORATION (research standing, the advance, the rush), and the
//     BARRACKS (merge reconciliation, Oct 22 2026 — station "the
//     Barracks", the training grammar, a "train" CommsAction priced
//     through the muster's own cost/time math; the owner's drilled
//     "Train 100 units of Reavers" exchange is its first citizen).
//     The Barracks is a field in the ONE assignment system
//     (escort.ts): its holder is the "barracks" assignment, and its
//     orders fire through the same muster door the Troops page uses.
//
// This module is pure: it reads a snapshot, routes a line, and
// returns lines / pendings / executions. Doors (server calls) are
// fired by the component layer from the returned executions, always
// through the field's real API functions.

import type { DomainId, GameState } from "./types";
import { escortCandidates, fieldOfHero, ESCORT_FIELDS, type EscortFieldId } from "./escort";
import { buildingTier } from "./building-tiers";
import { TECH_TREE, getTech, techsByDomain, techText } from "./research";
import { heldTimeTokens, maxTimeTokenCompressionMs } from "./time-tokens";
import { translate } from "./i18n/translate";
import { humanizeKey } from "./i18n/translate";
import type { T, TParams } from "./i18n/types";
import { normalizeVoiceText } from "./war/voice-command";
import {
  BARRACKS_DREAM_XP,
  barracksDreamReady,
  barracksRecord,
  trainXpOf,
} from "./war/barracks-hero";
import { musterCost, musterDurationMs, rosterByType, type TroopType } from "./war/troops";
import {
  currentKeeperXp,
  healCostFor,
  patientsIn,
  sanctuaryCapacity,
  sanctuaryRecord,
} from "./war/sanctuary";
import { cohortWounded } from "./war/wounds";
import { cohortRank } from "./war/troop-xp";

export const COMMS_CONFIG = {
  /** The channel window in ms — OWNER-SET at 10 seconds (2026-10-22),
   *  not tuning. Refreshed by every handled exchange. */
  windowMs: 10_000,
  /** Transcript lines kept in the channel rail. */
  maxLines: 6,
} as const;

/** The rush tiers, as fractions of the timer's remaining time. */
export const COMMS_RUSH_TIERS = [25, 50, 100] as const;
export type CommsRushTier = (typeof COMMS_RUSH_TIERS)[number];

export type TimeTokenSize = "1m" | "5m";

// ===========================================================================
// §1 THE SNAPSHOT — everything a field may answer from, as pure data.
// Display names are NOT baked in (hero and leader names are data; tech
// and domain names are resolved at line-build time in the player's
// language). Door availability rides as flags; the doors themselves
// live in the component layer.
// ===========================================================================

export interface CommsHeroRef {
  id: string;
  name: string;
  /** The field this hero is posted to (escort.ts assignment), or null. */
  field: EscortFieldId | null;
}

export interface CommsDomainState {
  domain: DomainId;
  level: number;
  maxLevel: number;
  /** The next unresearched tree tech in this domain, if any. */
  nextTechId: string | null;
  nextCost: number;
  /** A tree tech of this domain currently in the Lab, if any. */
  busyTechId: string | null;
}

export interface CommsJobState {
  id: string;
  techId: string;
  domain: DomainId;
  startedAt: number;
  durationMs: number;
  /** Milliseconds already compressed off this timer by spent tokens. */
  compressedMs: number;
}

/** The Sanctuary desk's standing, read from real state (Sanctuary
 *  merge, Oct 22 2026): who keeps the house, his locked-in keeper
 *  experience, the ledgered roof, the wounded waiting in the
 *  garrison with the house's price on each cohort, and the study
 *  running under the roof. */
export interface CommsSanctuaryWounded {
  cohortId: string;
  kind: TroopType;
  wounded: number;
  rank: number;
  /** Supplies per troop for one stay at this cohort's rank. */
  perTroop: number;
}

export interface CommsSanctuaryState {
  holder: { id: string; name: string } | null;
  /** The keeper's locked-in experience (0 when the post stands empty). */
  keeperXp: number;
  capacity: number;
  patientsIn: number;
  bedsFree: number;
  /** Supplies an admission would draw on. */
  supplies: number;
  woundedTotal: number;
  wounded: CommsSanctuaryWounded[];
  /** The study running under the roof, if any. */
  study: { lineId: string; toLevel: number } | null;
}

/** The Lab desk's standing, read from real state (owner ruling,
 *  Oct 23 2026 — the Lab takes a keeper as the fifth escort field):
 *  who keeps the house, the house's tier, and the study on the bench.
 *  PRESENCE ONLY: no research-speed or ember bend rides on this post
 *  until the owner rules one — the read carries no invented number. */
export interface CommsLabState {
  holder: { id: string; name: string } | null;
  /** The Lab's building tier (building-tiers.ts) — the house's own
   *  standing, reported as read. */
  tier: number;
  /** The research-tree job on the bench, if any (the same job the
   *  exploration field reports as `activeJob`). */
  activeTechId: string | null;
}

export interface CommsBeachheadState {
  holder: { id: string; name: string } | null;
  /** Bunkers held under this colony's banner, across all fronts
   *  (controller.colonyId === state.gameId — the debrief's own read). */
  held: number;
  /** This colony's columns on the road, across all fronts. */
  columnsMarching: number;
}

/** The Barracks desk's standing, read from real state: who holds the
 *  post, his locked-in seasoning, the garrison standing, the muster
 *  queue, and the supplies a training order would draw on. */
export interface CommsBarracksState {
  holder: { id: string; name: string } | null;
  /** The holder's training experience (0 when the post stands empty). */
  trainXp: number;
  dreamReady: boolean;
  dreamBar: number;
  /** Troops standing in the home roster, by kind. */
  byKind: Record<TroopType, number>;
  standing: number;
  supplies: number;
  /** Muster orders still in the queue, and the troops inside them. */
  queueOrders: number;
  queueTroops: number;
}

export interface CommsSnapshot {
  heroes: CommsHeroRef[];
  codices: number;
  freeLeader: { id: string; name: string } | null;
  domains: CommsDomainState[];
  /** The running RESEARCH-TREE job (the exploration field's rushable
   *  timer). Non-tree jobs (satellite, armory…) are not this field's
   *  comms business in v1 — the sky, by name, cannot be rushed. */
  activeJob: CommsJobState | null;
  expeditionsOut: number;
  tokens: Record<TimeTokenSize, number>;
  canResearch: boolean;
  canRush: boolean;
  /** The Barracks field's standing (null in the empty host). */
  barracks: CommsBarracksState | null;
  canTrain: boolean;
  /** The Sanctuary field's standing (null in the empty host). */
  sanctuary: CommsSanctuaryState | null;
  canHeal: boolean;
  /** The Lab field's standing (null in the empty host). */
  lab: CommsLabState | null;
  /** The Beachhead field's standing (null in the empty host). */
  beachhead: CommsBeachheadState | null;
}

export const COMMS_DOMAINS: readonly DomainId[] = [
  "weaponry",
  "agriculture",
  "economy",
  "industry",
  "logistics",
];

export function buildCommsSnapshot(
  state: GameState,
  doors: { research: boolean; rush: boolean; train?: boolean; heal?: boolean },
): CommsSnapshot {
  const heroes = escortCandidates(state).map((c) => ({
    id: c.id,
    name: c.name,
    field: fieldOfHero(state, c.id),
  }));
  const researching = (state.researchJobs ?? []).filter((j) => j.status === "researching");
  const domains = COMMS_DOMAINS.map((domain) => {
    const techs = techsByDomain(domain);
    const level = techs.filter((tk) => state.techsResearched.includes(tk.id)).length;
    const busy = researching.find((j) => techs.some((tk) => tk.id === j.techId));
    const next = techs.find(
      (tk) => !state.techsResearched.includes(tk.id) && tk.id !== busy?.techId,
    );
    return {
      domain,
      level,
      maxLevel: techs.length,
      nextTechId: next?.id ?? null,
      nextCost: next?.codicesCost ?? 0,
      busyTechId: busy?.techId ?? null,
    };
  });
  const treeJob = researching.find((j) => TECH_TREE.some((tk) => tk.id === j.techId));
  const activeJob: CommsJobState | null = treeJob
    ? {
        id: treeJob.id,
        techId: treeJob.techId,
        domain: getTech(treeJob.techId).domain,
        startedAt: treeJob.startedAt,
        durationMs: treeJob.durationMs,
        compressedMs: treeJob.timeTokenMs ?? 0,
      }
    : null;
  const free = (state.leaders ?? []).find((l) => l.status === "active" && !l.assignment);
  // THE BARRACKS (merge reconciliation, Oct 22 2026): the holder is
  // the escort assignment; the roster and queue are the home colony's
  // real troop state; supplies are what a muster would draw on.
  const holder = heroes.find((h) => h.field === "barracks") ?? null;
  const holderId = holder?.id ?? null;
  // The ONE shared derivation (FORMATION-LOAD FIX, Nov 24 2026): this
  // forked loop trusted each record's kind string verbatim and threw
  // outright on a null cohort entry — a scarred roster crashed the
  // shell's comms build at login.
  const byKind: Record<TroopType, number> = state.troops?.home.roster
    ? rosterByType(state.troops.home.roster)
    : { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
  const queue = state.troops?.home.musterQueue ?? [];
  const barracks: CommsBarracksState = {
    holder: holder ? { id: holder.id, name: holder.name } : null,
    trainXp: trainXpOf(barracksRecord(state), holderId),
    dreamReady: barracksDreamReady(state),
    dreamBar: BARRACKS_DREAM_XP,
    byKind,
    standing: Object.values(byKind).reduce((a, b) => a + b, 0),
    supplies: state.resources?.supplies ?? 0,
    queueOrders: queue.length,
    queueTroops: queue.reduce((a, o) => a + o.count, 0),
  };
  // THE SANCTUARY (Sanctuary merge, Oct 22 2026): the keeper is the
  // "sanctuary" escort assignment; the roof, the patients and the
  // wounded waiting are the house's real state, priced by the house.
  const sanctHolder = heroes.find((h) => h.field === "sanctuary") ?? null;
  const sanctRec = sanctuaryRecord(state);
  const sanctCapacity = sanctuaryCapacity(state);
  const sanctPatients = patientsIn(sanctRec);
  const woundedList: CommsSanctuaryWounded[] = [];
  for (const c of state.troops?.home.roster.cohorts ?? []) {
    if (!c || typeof c !== "object") continue; // scarred entry — no wounded to tend
    const w = cohortWounded(c);
    if (c.count <= 0 || w <= 0) continue;
    const rank = cohortRank(c);
    woundedList.push({
      cohortId: c.id,
      kind: c.type,
      wounded: w,
      rank,
      perTroop: healCostFor(sanctRec, rank),
    });
  }
  const sanctuary: CommsSanctuaryState = {
    holder: sanctHolder ? { id: sanctHolder.id, name: sanctHolder.name } : null,
    keeperXp: currentKeeperXp(state),
    capacity: sanctCapacity,
    patientsIn: sanctPatients,
    bedsFree: Math.max(0, sanctCapacity - sanctPatients),
    supplies: state.resources?.supplies ?? 0,
    woundedTotal: woundedList.reduce((a, w) => a + w.wounded, 0),
    wounded: woundedList,
    study: sanctRec.researchJob
      ? { lineId: sanctRec.researchJob.lineId, toLevel: sanctRec.researchJob.toLevel }
      : null,
  };
  // THE LAB (fifth field, owner Oct 23 2026): the keeper is the "lab"
  // escort assignment; the tier is the house's own ladder; the bench
  // is the same running tree job the exploration desk reports. The
  // post carries presence, not a bend — nothing here invents a rate.
  const labHolder = heroes.find((h) => h.field === "lab") ?? null;
  const lab: CommsLabState = {
    holder: labHolder ? { id: labHolder.id, name: labHolder.name } : null,
    tier: buildingTier(state, "lab"),
    activeTechId: activeJob?.techId ?? null,
  };
  // THE BEACHHEAD (sixth field, owner Oct 23 2026): the commander is
  // the "beachhead" escort assignment; the front's standing is read
  // from real beachhead state — bunkers held under this colony's
  // banner and its columns on the road (mine = colonyId === gameId,
  // the debrief's own read). Presence only, no bend.
  const bhHolder = heroes.find((h) => h.field === "beachhead") ?? null;
  const ownId = state.gameId ?? "";
  let held = 0;
  let columnsMarching = 0;
  for (const bh of state.beachheads ?? []) {
    for (const b of bh.bunkers ?? []) {
      if (b.controller?.colonyId === ownId && ownId !== "") held += 1;
    }
    for (const c of bh.columns ?? []) {
      if (c.owner?.colonyId === ownId && ownId !== "") columnsMarching += 1;
    }
  }
  const beachhead: CommsBeachheadState = {
    holder: bhHolder ? { id: bhHolder.id, name: bhHolder.name } : null,
    held,
    columnsMarching,
  };
  return {
    heroes,
    codices: state.codices ?? 0,
    freeLeader: free ? { id: free.id, name: free.name } : null,
    domains,
    activeJob,
    expeditionsOut: (state.expeditions ?? []).filter((e) => e.status === "out").length,
    tokens: { "1m": heldTimeTokens(state, "1m"), "5m": heldTimeTokens(state, "5m") },
    canResearch: doors.research,
    canRush: doors.rush,
    barracks,
    canTrain: doors.train === true,
    sanctuary,
    canHeal: doors.heal === true,
    lab,
    beachhead,
  };
}

/** The empty host (a battle with no colony wired — e.g. the guided
 *  tutorial): the channel still opens, hails fail closed, and no field
 *  claims a question it cannot answer from real state. */
export const EMPTY_COMMS_SNAPSHOT: CommsSnapshot = {
  heroes: [],
  codices: 0,
  freeLeader: null,
  domains: [],
  activeJob: null,
  expeditionsOut: 0,
  tokens: { "1m": 0, "5m": 0 },
  canResearch: false,
  canRush: false,
  barracks: null,
  canTrain: false,
  sanctuary: null,
  canHeal: false,
  lab: null,
  beachhead: null,
};

// ===========================================================================
// §2 LINES, ACTIONS, PENDINGS — what the router hands back.
// ===========================================================================

/** One line for the channel rail: a translation key + params, who
 *  speaks it (null = the channel itself), and whether it was HEARD
 *  (an Escort's answer — spoken by TTS) vs a fail-closed mark. */
export interface CommsLine {
  speaker: string | null;
  key: string;
  params?: Record<string, string>;
  heard: boolean;
}

/** A priced action a readback can carry. Executed ONLY on the Go word. */
export type CommsAction =
  | { type: "advance"; field: string; domain: DomainId; techId: string }
  | {
      type: "rush";
      field: string;
      jobId: string;
      techId: string;
      tier: CommsRushTier;
      sizes: TimeTokenSize[];
    }
  | { type: "train"; field: string; kind: TroopType; count: number; tier: number }
  | { type: "admit"; field: string; count: number };

/** What the channel is waiting on, if anything. Written by the router,
 *  held by the channel store, killed by the window closing. */
export type CommsPending =
  /** An offered next action — an affirmative states the order, which
   *  is then read back under the Go Protocol. */
  | { kind: "offer"; field: string; action: CommsAction }
  /** A rush asked its tier and is waiting to hear one. */
  | { kind: "tierPick"; field: string; jobId: string }
  /** Priced, read back, waiting for the Go word. */
  | { kind: "readback"; field: string; action: CommsAction }
  /** CALL AND VERIFY (owner 2026-10-23): a name two heroes answer to
   *  was hailed and the channel asked WHICH one. The next line either
   *  picks one (a distinguishing word of theirs completes the hail,
   *  with `rest` riding as the hail's remainder) or is other business
   *  entirely — the question is dropped, never sticky past one turn. */
  | { kind: "clarifyPick"; candidateIds: string[]; rest: string[] }
  /** CALL AND VERIFY: a near-miss was heard as `replay` (the corrected
   *  line) and the guessed hero/keeper asked "have I got that
   *  right?". An affirmation routes the replay as if the original
   *  line had resolved; a denial clears it politely; anything else
   *  clears it and processes normally. NOTHING in the replay has run
   *  yet — a state-changing order inside it still lands as a readback
   *  under the Go Protocol, never as an execution. */
  | { kind: "clarifyConfirm"; replay: string; speaker: string | null };

/** An execution for the component layer to fire through the real door. */
export type CommsExecution =
  | { type: "advance"; techId: string; leaderId: string }
  | { type: "rush"; jobId: string; sizes: TimeTokenSize[] }
  | { type: "train"; kind: TroopType; count: number; tier: number }
  | { type: "admit"; cohortId: string; count: number };

/** The real doors a host wires for comms executions — the field's own
 *  API functions, nothing parallel (the Lab's beginResearch door; the
 *  Cradle's time-token speed-up door, one call per token; the muster
 *  door the Troops page's own button calls). */
export interface CommsDoors {
  beginResearch?: (techId: string, leaderId: string) => void;
  rushResearch?: (jobId: string, sizeId: TimeTokenSize) => void;
  trainTroops?: (order: { kind: TroopType; count: number; tier: number }) => void;
  admitPatients?: (order: { cohortId: string; count: number }) => void;
}

/** What a battle host hands the scene: a fresh snapshot of the colony
 *  (rebuilt on every render from live state) plus its doors. */
export interface CommsHost {
  snapshot: CommsSnapshot;
  doors: CommsDoors;
}

export interface CommsRouteResult {
  handled: boolean;
  /** When unhandled, the text the battle lane should parse instead
   *  (a helm-addressed line relays its remainder). Absent = the raw
   *  line itself. */
  passthroughText?: string;
  lines: CommsLine[];
  channel?: "open" | "close";
  /** undefined = leave the pending as it stands; null = clear it. */
  pending?: CommsPending | null;
  execute?: CommsExecution[];
}

const UNHANDLED: CommsRouteResult = { handled: false, lines: [] };

export interface CommsCtx {
  lang: string;
  snap: CommsSnapshot;
  pending: CommsPending | null;
  channelOpen: boolean;
  now: number;
  /** Battle-local facts for the helm field's answers. */
  helm: { manual: boolean; escortName: string | null };
}

// ===========================================================================
// §3 GRAMMAR — keyword lists ride the catalogues (comms.kw.*), exactly
// like the battle grammar, so every shipped language hails in its own
// words. Matching reuses the battle parser's normalization.
// ===========================================================================

function tokensOf(normalized: string): string[] {
  return normalized.length === 0 ? [] : normalized.split(" ");
}

function phraseList(lang: string, key: string): string[][] {
  const raw = translate(lang, key);
  if (!raw || raw === key) return [];
  return raw
    .split("|")
    .map((p) => tokensOf(normalizeVoiceText(p)))
    .filter((t) => t.length > 0);
}

function containsPhrase(tokens: string[], phrases: string[][]): boolean {
  for (const phrase of phrases) {
    if (phrase.length === 0 || phrase.length > tokens.length) continue;
    for (let i = 0; i + phrase.length <= tokens.length; i++) {
      let ok = true;
      for (let k = 0; k < phrase.length; k++) {
        if (tokens[i + k] !== phrase[k]) {
          ok = false;
          break;
        }
      }
      if (ok) return true;
    }
  }
  return false;
}

/** Whole-line match against a phrase list (the Go set is judged this
 *  way — tight means tight: "go" spends, "go on then" does not). */
function wholeLineIs(tokens: string[], phrases: string[][]): boolean {
  return phrases.some(
    (p) => p.length === tokens.length && p.every((w, i) => w === tokens[i]),
  );
}

function startsWithPhrase(tokens: string[], phrases: string[][]): number {
  let best = 0;
  for (const p of phrases) {
    if (p.length <= tokens.length && p.every((w, i) => w === tokens[i])) {
      best = Math.max(best, p.length);
    }
  }
  return best;
}

function endsWithPhrase(tokens: string[], phrases: string[][]): number {
  let best = 0;
  for (const p of phrases) {
    if (
      p.length <= tokens.length &&
      p.every((w, i) => w === tokens[tokens.length - p.length + i])
    ) {
      best = Math.max(best, p.length);
    }
  }
  return best;
}

interface CommsGrammar {
  open: string[][];
  close: string[][];
  go: string[][];
  yes: string[][];
  no: string[][];
  hailPrefix: string[][];
  hailTail: string[][];
  status: string[][];
  level: string[][];
  researchWord: string[][];
  advanceOrder: string[][];
  teamsOut: string[][];
  rush: string[][];
  tiers: Record<CommsRushTier, string[][]>;
  helmWho: string[][];
  domains: Partial<Record<DomainId, string[][]>>;
  /** The Barracks field's training grammar (merge reconciliation). */
  train: string[][];
  kinds: Record<TroopType, string[][]>;
  /** The Sanctuary field's admission grammar (Sanctuary merge). */
  heal: string[][];
  /** The Beachhead field's front grammar (sixth field, owner
   *  Oct 23 2026). */
  beachhead: string[][];
  /** Field-name hails (owner Oct 23 2026): each chair also answers
   *  to its own name and its place-words — "lab", "the globe",
   *  "comms to exploration", "who's on the helm". */
  fields: Partial<Record<EscortFieldId, string[][]>>;
  toComms: string[][];
  commsTo: string[][];
  whosOn: string[][];
  /** CALL AND VERIFY's judgement sets (owner 2026-10-23): the BROAD
   *  slang affirmations that confirm a read-back hearing ("yep",
   *  "uh huh", "aye", "affirmative" — deliberately wider than the
   *  Go Protocol's tight yes, because confirming a hearing spends
   *  nothing by itself) and the denials that clear one politely. */
  affirm: string[][];
  deny: string[][];
}

const TROOP_KINDS: readonly TroopType[] = ["bulwark", "reaver", "longeye", "thunder", "warden"];

function loadGrammar(lang: string): CommsGrammar {
  const domains: Partial<Record<DomainId, string[][]>> = {};
  for (const d of COMMS_DOMAINS) domains[d] = phraseList(lang, `comms.kw.domain.${d}`);
  const kinds = {} as Record<TroopType, string[][]>;
  for (const k of TROOP_KINDS) kinds[k] = phraseList(lang, `comms.kw.kind.${k}`);
  return {
    open: phraseList(lang, "comms.kw.open"),
    close: phraseList(lang, "comms.kw.close"),
    go: phraseList(lang, "comms.kw.go"),
    yes: phraseList(lang, "comms.kw.yes"),
    no: phraseList(lang, "comms.kw.no"),
    hailPrefix: phraseList(lang, "comms.kw.hailPrefix"),
    hailTail: phraseList(lang, "comms.kw.hailTail"),
    status: phraseList(lang, "comms.kw.status"),
    level: phraseList(lang, "comms.kw.level"),
    researchWord: phraseList(lang, "comms.kw.researchWord"),
    advanceOrder: phraseList(lang, "comms.kw.advanceOrder"),
    teamsOut: phraseList(lang, "comms.kw.teamsOut"),
    rush: phraseList(lang, "comms.kw.rush"),
    tiers: {
      25: phraseList(lang, "comms.kw.tier25"),
      50: phraseList(lang, "comms.kw.tier50"),
      100: phraseList(lang, "comms.kw.tier100"),
    },
    helmWho: phraseList(lang, "comms.kw.helmWho"),
    domains,
    train: phraseList(lang, "comms.kw.train"),
    kinds,
    heal: phraseList(lang, "comms.kw.heal"),
    beachhead: phraseList(lang, "comms.kw.beachhead"),
    fields: Object.fromEntries(
      ESCORT_FIELDS.map((f) => [f, phraseList(lang, `comms.kw.field.${f}`)]),
    ) as Partial<Record<EscortFieldId, string[][]>>,
    toComms: phraseList(lang, "comms.kw.toComms"),
    commsTo: phraseList(lang, "comms.kw.commsTo"),
    whosOn: phraseList(lang, "comms.kw.whosOn"),
    affirm: phraseList(lang, "comms.kw.affirm"),
    deny: phraseList(lang, "comms.kw.deny"),
  };
}

// ===========================================================================
// §4 NAMES — heroes answer to their name: the whole name, its first
// word, or any distinctive piece of it. Stopwords and bare digits
// never name anyone; a piece two heroes share names neither (the
// helm-handover doctrine: ambiguity fails closed).
// ===========================================================================

const NAME_STOPWORDS = new Set(["the", "of", "and", "el", "la", "de", "der", "die"]);

export function heroAliases(name: string): string[][] {
  const toks = tokensOf(normalizeVoiceText(name));
  const out: string[][] = [];
  const seen = new Set<string>();
  const add = (piece: string[]) => {
    if (piece.length === 0) return;
    const key = piece.join(" ");
    if (seen.has(key)) return;
    seen.add(key);
    out.push(piece);
  };
  add(toks);
  for (let len = toks.length - 1; len >= 1; len--) {
    for (let s = 0; s + len <= toks.length; s++) {
      const piece = toks.slice(s, s + len);
      if (len === 1) {
        if (/^\d+$/.test(piece[0])) continue;
        if (NAME_STOPWORDS.has(piece[0])) continue;
      }
      add(piece);
    }
  }
  return out;
}

/** Resolve a name span at the START of the tokens: the longest alias
 *  that matches exactly one roster hero. */
function heroAtStart(
  tokens: string[],
  heroes: CommsHeroRef[],
): { hero: CommsHeroRef; span: number } | { ambiguous: true } | null {
  let best: { hero: CommsHeroRef; span: number } | null = null;
  let ambiguous = false;
  for (const hero of heroes) {
    for (const alias of heroAliases(hero.name)) {
      if (alias.length > tokens.length) continue;
      if (!alias.every((w, i) => w === tokens[i])) continue;
      if (!best || alias.length > best.span) {
        best = { hero, span: alias.length };
        ambiguous = false;
      } else if (alias.length === best.span && hero.id !== best.hero.id) {
        ambiguous = true;
      }
    }
  }
  if (!best) return null;
  if (ambiguous) return { ambiguous: true };
  return best;
}

/** CALL AND VERIFY — the ambiguity heroAtStart fails closed on,
 *  named: the longest span at the start of the tokens that TWO OR
 *  MORE roster heroes tie on (in roster order), or null. Mirrors
 *  heroAtStart's judgement exactly — a longer unique match outranks
 *  the tie, so this only fires where heroAtStart says "ambiguous". */
function heroAmbiguityAtStart(
  tokens: string[],
  heroes: CommsHeroRef[],
): { span: number; candidates: CommsHeroRef[] } | null {
  let bestSpan = 0;
  let tied: CommsHeroRef[] = [];
  for (const hero of heroes) {
    for (const alias of heroAliases(hero.name)) {
      if (alias.length > tokens.length) continue;
      if (!alias.every((w, i) => w === tokens[i])) continue;
      if (alias.length > bestSpan) {
        bestSpan = alias.length;
        tied = [hero];
      } else if (alias.length === bestSpan && !tied.includes(hero)) {
        tied.push(hero);
      }
    }
  }
  if (bestSpan === 0 || tied.length < 2) return null;
  return { span: bestSpan, candidates: tied };
}

/** Resolve the tokens as NOTHING BUT a hail: optional filler, a hero
 *  name, optional tail filler ("Gadreel", "hey Gadreel", "Gadreel,
 *  respond"). Returns the hero, or null when the line is more than a
 *  hail (or names nobody on the roster). */
function hailTarget(
  tokens: string[],
  grammar: CommsGrammar,
  heroes: CommsHeroRef[],
): CommsHeroRef | null {
  let toks = tokens;
  const pre = startsWithPhrase(toks, grammar.hailPrefix);
  if (pre > 0) toks = toks.slice(pre);
  const tail = endsWithPhrase(toks, grammar.hailTail);
  if (tail > 0) toks = toks.slice(0, toks.length - tail);
  if (toks.length === 0) return null;
  const res = heroAtStart(toks, heroes);
  if (!res || "ambiguous" in res) return null;
  return res.span === toks.length ? res.hero : null;
}

/** Bounded Levenshtein for short name words. */
function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  let prev: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[n];
}

/** A dictation near-form of a name word: the same word with its tail
 *  clipped ("lecture" for "lecturer") or one letter astray. Tight by
 *  design — short words never fuzz, and the clip is at most two
 *  letters — so an order word that merely resembles a name word
 *  ("mending" for "Mend") never passes. */
function nearForm(a: string, b: string): boolean {
  if (a === b) return true;
  const short = a.length <= b.length ? a : b;
  const long = a.length <= b.length ? b : a;
  if (short.length >= 4 && long.length - short.length <= 2 && long.startsWith(short)) return true;
  if (short.length >= 5 && editDistance(a, b) <= 1) return true;
  return false;
}

/** Is the remainder after a matched name span nothing but the hero's
 *  own name, finished crooked? The matched alias sits somewhere in
 *  the full name; the words after it in the name are its tail. When
 *  every remaining token is a near-form of the tail word at its
 *  place, the commander was still saying the name — the line is a
 *  hail, not an order. Judged ONLY for the hero the exact match
 *  already resolved, so ambiguity still fails closed toward the man. */
function isNameCompletion(
  rest: string[],
  toks: string[],
  span: number,
  heroName: string,
): boolean {
  if (rest.length === 0) return false;
  const nameToks = tokensOf(normalizeVoiceText(heroName));
  for (const alias of heroAliases(heroName)) {
    if (alias.length !== span) continue;
    if (!alias.every((w, i) => w === toks[i])) continue;
    for (let s = 0; s + alias.length <= nameToks.length; s++) {
      let placed = true;
      for (let i = 0; i < alias.length; i++) {
        if (nameToks[s + i] !== alias[i]) {
          placed = false;
          break;
        }
      }
      if (!placed) continue;
      const tail = nameToks.slice(s + alias.length);
      if (rest.length > tail.length) continue;
      if (rest.every((w, i) => nearForm(w, tail[i]))) return true;
    }
  }
  return false;
}

/** CALL AND VERIFY — a word said crooked, judged LOOSER than
 *  isNameCompletion's tolerance (the near-miss net exists for what
 *  that tolerance lets fall): a clipped tail of up to three letters,
 *  one letter astray at four letters or more, two astray on a long
 *  word. Short words never fuzz — too many honest words live a letter
 *  apart. Used ONLY to build candidate corrections that are then
 *  PROVEN by routing; a fuzzy resemblance alone resolves nothing. */
function fuzzyWord(a: string, b: string): boolean {
  if (a === b) return false;
  const short = a.length <= b.length ? a : b;
  const long = a.length <= b.length ? b : a;
  if (short.length < 4) return false;
  if (long.length - short.length <= 3 && long.startsWith(short)) return true;
  const d = editDistance(a, b);
  if (d <= 1) return true;
  if (short.length >= 7 && d <= 2) return true;
  return false;
}

/** The correction vocabulary: every word the grammar knows (all
 *  phrase lists, one level of records deep — tiers, domains, kinds,
 *  fields) plus every roster hero's name words, in the player's
 *  language. A word the commander said that IS in this set was said
 *  right and is never a correction candidate. */
function grammarVocab(grammar: CommsGrammar, heroes: CommsHeroRef[]): Set<string> {
  const out = new Set<string>();
  const eat = (v: unknown): void => {
    if (!Array.isArray(v)) return;
    for (const item of v) {
      if (typeof item === "string") out.add(item);
      else eat(item);
    }
  };
  for (const v of Object.values(grammar)) {
    if (Array.isArray(v)) eat(v);
    else if (v && typeof v === "object") for (const inner of Object.values(v)) eat(inner);
  }
  for (const hero of heroes) {
    for (const w of tokensOf(normalizeVoiceText(hero.name))) out.add(w);
  }
  return out;
}

/** Every distinct line one fuzzyWord-correction away from `tokens`:
 *  each position whose word is NOT known-good vocabulary, swapped
 *  for each vocabulary word it nearly is. The candidates are
 *  hypotheses — the router proves or discards them. */
function correctionsOf(tokens: string[], vocab: Set<string>): string[][] {
  const out = new Map<string, string[]>();
  for (let i = 0; i < tokens.length; i++) {
    if (vocab.has(tokens[i])) continue;
    for (const w of vocab) {
      if (!fuzzyWord(tokens[i], w)) continue;
      const c = [...tokens];
      c[i] = w;
      out.set(c.join(" "), c);
    }
  }
  return [...out.values()];
}

// ===========================================================================
// §5 DISPLAY HELPERS — names and ledgers composed in the player's
// language at line-build time.
// ===========================================================================

function asT(lang: string): T {
  return ((key: string, a?: unknown, b?: unknown) => {
    if (typeof a === "string") {
      const v = translate(lang, key, b as TParams | undefined);
      return v === humanizeKey(key) ? a : v;
    }
    return translate(lang, key, a as TParams | undefined);
  }) as T;
}

function techName(lang: string, techId: string): string {
  const tech = TECH_TREE.find((tk) => tk.id === techId);
  if (!tech) return techId;
  return techText(asT(lang), techId, "name", tech.name);
}

function domainName(lang: string, domain: DomainId): string {
  return translate(lang, `domain.${domain}.name`);
}

function stationName(lang: string, field: string): string {
  return translate(lang, `escort.field.${field}`);
}

function minutes(lang: string, ms: number): string {
  const n = Math.max(1, Math.round(ms / 60_000));
  return translate(lang, "comms.minutes", { n: String(n) });
}

/** "2 × 1-minute + 1 × 5-minute" / "no time tokens" — the ledger's
 *  token description, used for prices, holdings and remains alike. */
function tokensDesc(lang: string, counts: Record<TimeTokenSize, number>): string {
  const parts: string[] = [];
  if (counts["1m"] > 0) parts.push(translate(lang, "comms.token1m", { n: String(counts["1m"]) }));
  if (counts["5m"] > 0) parts.push(translate(lang, "comms.token5m", { n: String(counts["5m"]) }));
  return parts.length > 0 ? parts.join(" + ") : translate(lang, "comms.tokenNone");
}

function countsAfter(
  held: Record<TimeTokenSize, number>,
  sizes: TimeTokenSize[],
): Record<TimeTokenSize, number> {
  const out = { ...held };
  for (const s of sizes) out[s] = Math.max(0, out[s] - 1);
  return out;
}

// ===========================================================================
// §6 THE RUSH PLANNER — a tier, priced through the field's real
// speed-up pricing (held time tokens + the timer floor). Pure: given
// the snapshot and a tier, the exact tokens a rush would spend and the
// cut they would actually deliver.
// ===========================================================================

export interface RushPlan {
  tier: CommsRushTier;
  jobId: string;
  techId: string;
  /** The tokens the rush spends, smallest first. */
  sizes: TimeTokenSize[];
  /** The cut those tokens deliver (clamped by the floor's headroom). */
  cutMs: number;
  /** The tier's full ask: tier% of the remaining time. */
  targetMs: number;
  remainingMs: number;
  /** Held tokens could not reach the tier's full share. */
  short: boolean;
  /** The timer floor, not the tokens, is what caps this plan. */
  floorBound: boolean;
}

export type RushBlock = "nojob" | "finished" | "notokens" | "floor" | "door";

export function jobRemainingMs(job: CommsJobState, now: number): number {
  return job.startedAt + job.durationMs - job.compressedMs - now;
}

export function planRushTier(
  snap: CommsSnapshot,
  tier: CommsRushTier,
  now: number,
): RushPlan | { blocked: RushBlock } {
  const job = snap.activeJob;
  if (!job) return { blocked: "nojob" };
  if (!snap.canRush) return { blocked: "door" };
  const remaining = jobRemainingMs(job, now);
  if (!(remaining > 0)) return { blocked: "finished" };
  const heldMs = snap.tokens["1m"] * 60_000 + snap.tokens["5m"] * 300_000;
  if (heldMs <= 0) return { blocked: "notokens" };
  const headroom = Math.max(0, maxTimeTokenCompressionMs(job.durationMs) - job.compressedMs);
  if (headroom <= 0) return { blocked: "floor" };
  const target = Math.floor((tier / 100) * remaining);
  const want = Math.min(target, headroom);
  // Greedy, smallest first: a bigger token spent on a small cut wastes
  // the overhang (the engine consumes the whole token regardless).
  const sizes: TimeTokenSize[] = [];
  const pool: Record<TimeTokenSize, number> = { ...snap.tokens };
  let acc = 0;
  while (acc < want) {
    const size: TimeTokenSize | null =
      pool["1m"] > 0 ? "1m" : pool["5m"] > 0 ? "5m" : null;
    if (!size) break;
    pool[size] -= 1;
    sizes.push(size);
    acc += size === "1m" ? 60_000 : 300_000;
  }
  const cut = Math.min(acc, want);
  return {
    tier,
    jobId: job.id,
    techId: job.techId,
    sizes,
    cutMs: cut,
    targetMs: target,
    remainingMs: remaining,
    short: cut < target && headroom >= target,
    floorBound: headroom < target,
  };
}

/** The ask-back's price fragment for one tier — what that tier would
 *  actually cost and deliver, from the same planner. */
function tierPriceFragment(ctx: CommsCtx, tier: CommsRushTier): string {
  const plan = planRushTier(ctx.snap, tier, ctx.now);
  if ("blocked" in plan) return translate(ctx.lang, "comms.tierUnpriced", { tier: String(tier) });
  const base = translate(ctx.lang, plan.short ? "comms.tierPriceShort" : "comms.tierPrice", {
    tier: String(tier),
    tokens: tokensDesc(ctx.lang, countsOf(plan.sizes)),
    cut: minutes(ctx.lang, plan.cutMs),
  });
  return plan.floorBound ? `${base} ${translate(ctx.lang, "comms.tierFloorNote")}` : base;
}

function countsOf(sizes: TimeTokenSize[]): Record<TimeTokenSize, number> {
  const out: Record<TimeTokenSize, number> = { "1m": 0, "5m": 0 };
  for (const s of sizes) out[s] += 1;
  return out;
}

function tierOf(tokens: string[], grammar: CommsGrammar): CommsRushTier | null {
  for (const tier of COMMS_RUSH_TIERS) {
    if (containsPhrase(tokens, grammar.tiers[tier])) return tier;
  }
  return null;
}

// ===========================================================================
// §7 THE ADVANCE — the exploration field's natural next action, planned
// against real state: the domain's next tech, its Codices cost, the
// free Leader who would oversee it. Blockers are named, never hidden.
// ===========================================================================

export type AdvanceBlock = "done" | "busy" | "cost" | "leader" | "door";

export interface AdvancePlan {
  domain: DomainId;
  techId: string;
  cost: number;
  hold: number;
  remains: number;
  leaderId: string;
  leaderName: string;
}

export function planAdvance(
  snap: CommsSnapshot,
  domain: DomainId,
): AdvancePlan | { blocked: AdvanceBlock; techId?: string } {
  const d = snap.domains.find((x) => x.domain === domain);
  if (!d || d.level >= d.maxLevel || !d.nextTechId) return { blocked: "done" };
  if (d.busyTechId) return { blocked: "busy", techId: d.busyTechId };
  if (!snap.canResearch) return { blocked: "door", techId: d.nextTechId };
  if (snap.codices < d.nextCost) return { blocked: "cost", techId: d.nextTechId };
  if (!snap.freeLeader) return { blocked: "leader", techId: d.nextTechId };
  return {
    domain,
    techId: d.nextTechId,
    cost: d.nextCost,
    hold: snap.codices,
    remains: snap.codices - d.nextCost,
    leaderId: snap.freeLeader.id,
    leaderName: snap.freeLeader.name,
  };
}

function advanceBlockLine(ctx: CommsCtx, speaker: string, domain: DomainId, plan: { blocked: AdvanceBlock; techId?: string }): CommsLine {
  const dName = domainName(ctx.lang, domain);
  switch (plan.blocked) {
    case "done":
      return { speaker, key: "comms.domainDone", heard: true, params: { domain: dName, max: String(ctx.snap.domains.find((x) => x.domain === domain)?.maxLevel ?? 4) } };
    case "busy":
      return { speaker, key: "comms.blockBusy", heard: true, params: { tech: techName(ctx.lang, plan.techId!) } };
    case "cost": {
      const d = ctx.snap.domains.find((x) => x.domain === domain)!;
      return { speaker, key: "comms.blockCost", heard: true, params: { domain: dName, tech: techName(ctx.lang, plan.techId!), cost: String(d.nextCost), hold: String(ctx.snap.codices) } };
    }
    case "leader":
      return { speaker, key: "comms.blockLeader", heard: true, params: { domain: dName, tech: techName(ctx.lang, plan.techId!) } };
    case "door":
      return { speaker, key: "comms.blockDoor", heard: true };
  }
}

// ===========================================================================
// §8 FIELDS — the registry. Each field: its station, its status lines,
// the grammar it hears addressed to its Escort, and what it can
// overhear unaddressed. THE BARRACKS FIELD PLUGS IN HERE AT MERGE
// (see the header): one more entry, its own hear/overhear.
// ===========================================================================

interface FieldResult {
  lines: CommsLine[];
  pending?: CommsPending | null;
}

export interface CommsFieldDef {
  id: string;
  /** Status lines spoken by this field's Escort on a hail. */
  statusLines(ctx: CommsCtx, speaker: string): CommsLine[];
  /** A line addressed to this field's Escort (tokens after the name).
   *  Null = not this field's business (the router answers the
   *  fallback, or relays to the battle lane for the helm). */
  hear(tokens: string[], ctx: CommsCtx, speaker: string): FieldResult | null;
  /** An unaddressed line this field can answer (second chance, after
   *  the battle lane failed it). The speaker is resolved inside: the
   *  posted Escort, or the channel itself naming the empty post. */
  overhear(tokens: string[], ctx: CommsCtx): FieldResult | null;
}

// ---- the helm field -------------------------------------------------------

function helmStatusLine(ctx: CommsCtx, speaker: string | null): CommsLine {
  if (ctx.helm.manual) return { speaker, key: "comms.helmYou", heard: true };
  if (ctx.helm.escortName) {
    return { speaker, key: "comms.helmEscort", heard: true, params: { name: ctx.helm.escortName } };
  }
  return { speaker, key: "comms.helmPlan", heard: true };
}

const helmField: CommsFieldDef = {
  id: "helm",
  statusLines: (ctx, speaker) => [helmStatusLine(ctx, speaker)],
  hear: (tokens, ctx, speaker) => {
    const g = loadGrammar(ctx.lang);
    if (containsPhrase(tokens, g.helmWho)) {
      return { lines: [helmStatusLine(ctx, speaker)] };
    }
    return null; // the router relays the remainder to the battle lane
  },
  overhear: (tokens, ctx) => {
    const g = loadGrammar(ctx.lang);
    if (!containsPhrase(tokens, g.helmWho)) return null;
    const escort = ctx.snap.heroes.find((h) => h.field === "helm");
    return { lines: [helmStatusLine(ctx, escort?.name ?? null)] };
  },
};

// ---- the exploration field ------------------------------------------------

function explorationStatusLines(ctx: CommsCtx, speaker: string): CommsLine[] {
  const lines: CommsLine[] = [];
  const job = ctx.snap.activeJob;
  if (job) {
    lines.push({ speaker, key: "comms.exploreResearching", heard: true, params: { tech: techName(ctx.lang, job.techId) } });
  } else {
    lines.push({ speaker, key: "comms.exploreNoResearch", heard: true });
  }
  if (ctx.snap.expeditionsOut > 0) {
    lines.push({ speaker, key: "comms.exploreTeamsOut", heard: true, params: { count: String(ctx.snap.expeditionsOut) } });
  } else {
    lines.push({ speaker, key: "comms.exploreNoTeams", heard: true });
  }
  return lines;
}

function domainOfLine(tokens: string[], grammar: CommsGrammar): DomainId | null {
  for (const d of COMMS_DOMAINS) {
    const phrases = grammar.domains[d];
    if (phrases && containsPhrase(tokens, phrases)) return d;
  }
  return null;
}

/** The rush flow, shared by addressed and overheard rush verbs:
 *  tier stated → readback; unstated → the priced ask-back; blocked →
 *  the honest reason. Every path ends in lines + a pending (or none). */
function rushFlow(ctx: CommsCtx, speaker: string, tokens: string[], grammar: CommsGrammar): FieldResult {
  const job = ctx.snap.activeJob;
  if (!job) {
    return {
      lines: [
        ctx.snap.expeditionsOut > 0
          ? { speaker, key: "comms.rushExpedition", heard: true }
          : { speaker, key: "comms.rushNothing", heard: true },
      ],
    };
  }
  const tier = tierOf(tokens, grammar);
  if (tier === null) {
    const prices = COMMS_RUSH_TIERS.map((t) => tierPriceFragment(ctx, t)).join(" · ");
    return {
      lines: [
        {
          speaker,
          key: "comms.askTier",
          heard: true,
          params: { tech: techName(ctx.lang, job.techId), prices },
        },
      ],
      pending: { kind: "tierPick", field: "exploration", jobId: job.id },
    };
  }
  return rushReadback(ctx, speaker, tier);
}

/** The priced readback for a chosen tier — or the honest blocker. */
function rushReadback(ctx: CommsCtx, speaker: string, tier: CommsRushTier): FieldResult {
  const plan = planRushTier(ctx.snap, tier, ctx.now);
  if ("blocked" in plan) {
    const key =
      plan.blocked === "notokens"
        ? "comms.rushNoTokens"
        : plan.blocked === "floor"
          ? "comms.rushFloor"
          : plan.blocked === "finished"
            ? "comms.rushFinished"
            : plan.blocked === "door"
              ? "comms.blockDoor"
              : "comms.rushNothing";
    const params =
      plan.blocked === "finished" && ctx.snap.activeJob
        ? { tech: techName(ctx.lang, ctx.snap.activeJob.techId) }
        : undefined;
    return { lines: [{ speaker, key, heard: true, params }] };
  }
  const left = countsAfter(ctx.snap.tokens, plan.sizes);
  return {
    lines: [
      {
        speaker,
        key: "comms.readbackRush",
        heard: true,
        params: {
          tier: String(plan.tier),
          tech: techName(ctx.lang, plan.techId),
          tokens: tokensDesc(ctx.lang, countsOf(plan.sizes)),
          cut: minutes(ctx.lang, plan.cutMs),
          remaining: minutes(ctx.lang, plan.remainingMs),
          held: tokensDesc(ctx.lang, ctx.snap.tokens),
          left: tokensDesc(ctx.lang, left),
        },
      },
    ],
    pending: {
      kind: "readback",
      field: "exploration",
      action: { type: "rush", field: "exploration", jobId: plan.jobId, techId: plan.techId, tier: plan.tier, sizes: plan.sizes },
    },
  };
}

/** The advance readback for a domain — or the honest blocker. */
function advanceReadback(ctx: CommsCtx, speaker: string, domain: DomainId): FieldResult {
  const plan = planAdvance(ctx.snap, domain);
  if ("blocked" in plan) return { lines: [advanceBlockLine(ctx, speaker, domain, plan)] };
  return {
    lines: [
      {
        speaker,
        key: "comms.readbackAdvance",
        heard: true,
        params: {
          domain: domainName(ctx.lang, domain),
          tech: techName(ctx.lang, plan.techId),
          cost: String(plan.cost),
          hold: String(plan.hold),
          remains: String(plan.remains),
          leader: plan.leaderName,
        },
      },
    ],
    pending: {
      kind: "readback",
      field: "exploration",
      action: { type: "advance", field: "exploration", domain, techId: plan.techId },
    },
  };
}

const explorationField: CommsFieldDef = {
  id: "exploration",
  statusLines: (ctx, speaker) => explorationStatusLines(ctx, speaker),
  hear: (tokens, ctx, speaker) => {
    const g = loadGrammar(ctx.lang);
    const domain = domainOfLine(tokens, g);
    // The rush is checked first: "rush the weapons research" is a rush
    // ON the research, not a question about it.
    if (containsPhrase(tokens, g.rush)) return rushFlow(ctx, speaker, tokens, g);
    if (containsPhrase(tokens, g.advanceOrder)) {
      // The worked example's default: an unqualified advance means the
      // weapons line — the commander's standing first question.
      return advanceReadback(ctx, speaker, domain ?? "weaponry");
    }
    if (containsPhrase(tokens, g.level) || (domain !== null && containsPhrase(tokens, g.researchWord))) {
      const d = domain ?? "weaponry";
      const ds = ctx.snap.domains.find((x) => x.domain === d);
      if (!ds) return null;
      const lines: CommsLine[] = [
        ds.busyTechId
          ? { speaker, key: "comms.levelBusy", heard: true, params: { domain: domainName(ctx.lang, d), level: String(ds.level), max: String(ds.maxLevel), tech: techName(ctx.lang, ds.busyTechId) } }
          : { speaker, key: "comms.levelLine", heard: true, params: { domain: domainName(ctx.lang, d), level: String(ds.level), max: String(ds.maxLevel) } },
      ];
      // The offer rides the answer (the drill: "Level 3. Do you want
      // to advance?") — with its ledger, and its blocker when blocked.
      const plan = planAdvance(ctx.snap, d);
      if ("blocked" in plan) {
        if (plan.blocked !== "busy") lines.push(advanceBlockLine(ctx, speaker, d, plan));
      } else {
        lines.push({
          speaker,
          key: "comms.offerAdvance",
          heard: true,
          params: {
            domain: domainName(ctx.lang, d),
            tech: techName(ctx.lang, plan.techId),
            cost: String(plan.cost),
            hold: String(plan.hold),
            remains: String(plan.remains),
          },
        });
        return {
          lines,
          pending: { kind: "offer", field: "exploration", action: { type: "advance", field: "exploration", domain: d, techId: plan.techId } },
        };
      }
      return { lines };
    }
    if (containsPhrase(tokens, g.teamsOut)) {
      return {
        lines: [
          ctx.snap.expeditionsOut > 0
            ? { speaker, key: "comms.exploreTeamsOut", heard: true, params: { count: String(ctx.snap.expeditionsOut) } }
            : { speaker, key: "comms.exploreNoTeams", heard: true },
        ],
      };
    }
    if (containsPhrase(tokens, g.status)) return { lines: explorationStatusLines(ctx, speaker) };
    return null;
  },
  overhear: (tokens, ctx) => {
    const g = loadGrammar(ctx.lang);
    const domain = domainOfLine(tokens, g);
    const isRush = containsPhrase(tokens, g.rush);
    const isAdvance =
      containsPhrase(tokens, g.advanceOrder) &&
      (domain !== null || containsPhrase(tokens, g.researchWord));
    const isLevel =
      containsPhrase(tokens, g.level) &&
      (domain !== null || containsPhrase(tokens, g.researchWord));
    const isTeams = containsPhrase(tokens, g.teamsOut);
    if (!isRush && !isAdvance && !isLevel && !isTeams) return null;
    const escort = ctx.snap.heroes.find((h) => h.field === "exploration");
    if (!escort) {
      // Nobody answers for this field — and the channel still answers:
      // the empty post is named, with the way forward.
      return {
        lines: [
          {
            speaker: null,
            key: "comms.fieldNoPost",
            heard: true,
            params: { field: stationName(ctx.lang, "exploration") },
          },
        ],
      };
    }
    return explorationField.hear(tokens, ctx, escort.name);
  },
};

// ===========================================================================
// §8b THE BARRACKS FIELD (merge reconciliation, Oct 22 2026) — the
// military training arm answers for itself: who holds the post and
// how seasoned he is, the garrison standing, the muster queue — and
// the TRAINING ORDER, priced through the muster's own cost/time math
// and read back under the Ledger Rule before the Go word spends a
// single supply. Execution fires the same muster door the Troops
// page's button calls; nothing here invents a second muster.
// ===========================================================================

export interface TrainPlan {
  kind: TroopType;
  count: number;
  tier: number;
  cost: number;
  hold: number;
  remains: number;
  durationMs: number;
}

export type TrainBlock = "door" | "afford" | "count";

export function planCommsTrain(
  snap: CommsSnapshot,
  kind: TroopType,
  count: number,
  tier: number,
): TrainPlan | { blocked: TrainBlock } {
  if (!snap.canTrain || !snap.barracks) return { blocked: "door" };
  if (!Number.isFinite(count) || count < 1 || count > 2000) return { blocked: "count" };
  const t = tier >= 1 && tier <= 4 ? Math.trunc(tier) : 1;
  const cost = musterCost(kind, count, t as 1 | 2 | 3 | 4);
  const hold = snap.barracks.supplies;
  if (cost > hold) return { blocked: "afford" };
  return {
    kind,
    count,
    tier: t,
    cost,
    hold,
    remains: hold - cost,
    durationMs: musterDurationMs(count, t as 1 | 2 | 3 | 4),
  };
}

function kindName(lang: string, kind: TroopType): string {
  return translate(lang, `comms.kind.${kind}`);
}

function trainOrderName(lang: string, kind: TroopType, count: number, tier: number): string {
  const base = translate(lang, "comms.trainOrder", {
    count: String(count),
    kind: kindName(lang, kind),
  });
  return tier > 1 ? `${base} · ${translate(lang, "comms.trainTier", { tier: String(tier) })}` : base;
}

function barracksStatusLines(ctx: CommsCtx, speaker: string): CommsLine[] {
  const b = ctx.snap.barracks;
  if (!b) return [{ speaker, key: "comms.barracksVacant", heard: true }];
  const lines: CommsLine[] = [];
  if (b.holder) {
    lines.push(
      b.dreamReady
        ? {
            speaker,
            key: "comms.barracksDreamReady",
            heard: true,
            params: { name: b.holder.name, xp: String(Math.round(b.trainXp)) },
          }
        : {
            speaker,
            key: "comms.barracksHolder",
            heard: true,
            params: {
              name: b.holder.name,
              xp: String(Math.round(b.trainXp)),
              bar: String(b.dreamBar),
            },
          },
    );
  } else {
    lines.push({ speaker, key: "comms.barracksVacant", heard: true });
  }
  lines.push(
    b.standing > 0
      ? { speaker, key: "comms.barracksStanding", heard: true, params: { n: String(b.standing) } }
      : { speaker, key: "comms.barracksEmpty", heard: true },
  );
  if (b.queueOrders > 0) {
    lines.push({
      speaker,
      key: "comms.barracksQueue",
      heard: true,
      params: { orders: String(b.queueOrders), troops: String(b.queueTroops) },
    });
  }
  return lines;
}

function trainBlockLine(ctx: CommsCtx, speaker: string, plan: { blocked: TrainBlock }, kind: TroopType, count: number, tier: number): CommsLine {
  if (plan.blocked === "afford" && ctx.snap.barracks) {
    const t = tier >= 1 && tier <= 4 ? Math.trunc(tier) : 1;
    return {
      speaker,
      key: "comms.trainCantAfford",
      heard: true,
      params: {
        order: trainOrderName(ctx.lang, kind, count, tier),
        cost: String(musterCost(kind, count, t as 1 | 2 | 3 | 4)),
        hold: String(ctx.snap.barracks.supplies),
      },
    };
  }
  if (plan.blocked === "count") return { speaker, key: "comms.trainBadCount", heard: true };
  return { speaker, key: "comms.blockDoor", heard: true };
}

/** The ordered kind named in the line, if any (first kind keyword hit). */
function kindOfLine(tokens: string[], g: CommsGrammar): TroopType | null {
  for (const kind of TROOP_KINDS) {
    if (containsPhrase(tokens, g.kinds[kind])) return kind;
  }
  return null;
}

function firstCount(tokens: string[]): number | null {
  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) {
      const n = Number.parseInt(tok, 10);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

/** "tier 2" anywhere in the line; absent or junk → tier 1. */
function tierOfLine(tokens: string[]): number {
  for (let i = 0; i + 1 < tokens.length; i++) {
    if ((tokens[i] === "tier" || tokens[i] === "t") && /^\d+$/.test(tokens[i + 1])) {
      const n = Number.parseInt(tokens[i + 1], 10);
      if (n >= 1 && n <= 4) return n;
    }
  }
  return 1;
}

const barracksField: CommsFieldDef = {
  id: "barracks",
  statusLines: (ctx, speaker) => barracksStatusLines(ctx, speaker),
  hear: (tokens, ctx, speaker) => {
    const g = loadGrammar(ctx.lang);
    if (containsPhrase(tokens, g.train)) {
      const kind = kindOfLine(tokens, g);
      if (!kind) return { lines: [{ speaker, key: "comms.trainNoKind", heard: true }] };
      const count = firstCount(tokens);
      if (count === null) {
        return {
          lines: [
            {
              speaker,
              key: "comms.trainAskCount",
              heard: true,
              params: { kind: kindName(ctx.lang, kind) },
            },
          ],
        };
      }
      const tier = tierOfLine(tokens);
      const plan = planCommsTrain(ctx.snap, kind, count, tier);
      if ("blocked" in plan) return { lines: [trainBlockLine(ctx, speaker, plan, kind, count, tier)] };
      return {
        lines: [
          {
            speaker,
            key: "comms.readbackTrain",
            heard: true,
            params: {
              order: trainOrderName(ctx.lang, plan.kind, plan.count, plan.tier),
              cost: String(plan.cost),
              hold: String(plan.hold),
              remains: String(plan.remains),
              time: minutes(ctx.lang, plan.durationMs),
            },
          },
        ],
        pending: {
          kind: "readback",
          field: "barracks",
          action: { type: "train", field: "barracks", kind: plan.kind, count: plan.count, tier: plan.tier },
        },
      };
    }
    if (containsPhrase(tokens, g.status)) return { lines: barracksStatusLines(ctx, speaker) };
    return null;
  },
  overhear: (tokens, ctx) => {
    const g = loadGrammar(ctx.lang);
    const isTrain = containsPhrase(tokens, g.train) && kindOfLine(tokens, g) !== null;
    const isStatus = containsPhrase(tokens, g.status);
    if (!isTrain && !isStatus) return null;
    const escort = ctx.snap.heroes.find((h) => h.field === "barracks");
    if (!escort) {
      return {
        lines: [
          {
            speaker: null,
            key: "comms.fieldNoPost",
            heard: true,
            params: { field: stationName(ctx.lang, "barracks") },
          },
        ],
      };
    }
    return barracksField.hear(tokens, ctx, escort.name);
  },
};

// ===========================================================================
// §8c THE SANCTUARY FIELD (Sanctuary merge, Oct 22 2026) — the game's
// hospital answers for itself: who keeps the house and how seasoned
// he is, the ledgered roof, the wounded waiting in the garrison —
// and the ADMISSION ORDER: wounded under the roof, priced by the
// house's own per-rank supplies, read back under the Ledger Rule
// before the Go word spends a single supply. Execution fires the
// same admission door the Sanctuary page's button calls, one call
// per cohort the plan takes from.
// ===========================================================================

export interface AdmitPlan {
  /** Wounded the order will actually take in (beds clamp the ask). */
  count: number;
  /** The per-cohort takes, in roster order. */
  takes: { cohortId: string; count: number }[];
  cost: number;
  hold: number;
  remains: number;
}

export type AdmitBlock = "door" | "none" | "full" | "afford" | "count";

/** Price an admission against the snapshot: `count` wounded (null =
 *  everyone waiting), taken in roster order, never past the beds
 *  standing free. The price is the house's own — per-cohort, at the
 *  rank each cohort carries. */
export function planCommsAdmit(
  snap: CommsSnapshot,
  count: number | null,
): AdmitPlan | { blocked: AdmitBlock } {
  if (!snap.canHeal || !snap.sanctuary) return { blocked: "door" };
  const s = snap.sanctuary;
  if (count !== null && (!Number.isFinite(count) || count < 1 || count > 100_000)) {
    return { blocked: "count" };
  }
  if (s.woundedTotal <= 0) return { blocked: "none" };
  if (s.bedsFree <= 0) return { blocked: "full" };
  let want = Math.min(count ?? s.woundedTotal, s.woundedTotal, s.bedsFree);
  const takes: { cohortId: string; count: number }[] = [];
  let cost = 0;
  for (const w of s.wounded) {
    if (want <= 0) break;
    const take = Math.min(want, w.wounded);
    takes.push({ cohortId: w.cohortId, count: take });
    cost += take * w.perTroop;
    want -= take;
  }
  const admitted = takes.reduce((a, t) => a + t.count, 0);
  if (cost > s.supplies) return { blocked: "afford" };
  return { count: admitted, takes, cost, hold: s.supplies, remains: s.supplies - cost };
}

function sanctuaryStatusLines(ctx: CommsCtx, speaker: string): CommsLine[] {
  const s = ctx.snap.sanctuary;
  if (!s) return [{ speaker, key: "comms.sanctuaryVacant", heard: true }];
  const lines: CommsLine[] = [];
  if (s.holder) {
    lines.push({
      speaker,
      key: "comms.sanctuaryHolder",
      heard: true,
      params: { name: s.holder.name, xp: String(Math.round(s.keeperXp)) },
    });
  } else {
    lines.push({ speaker, key: "comms.sanctuaryVacant", heard: true });
  }
  lines.push(
    s.patientsIn > 0
      ? {
          speaker,
          key: "comms.sanctuaryWard",
          heard: true,
          params: { inside: String(s.patientsIn), cap: String(s.capacity), free: String(s.bedsFree) },
        }
      : { speaker, key: "comms.sanctuaryWardEmpty", heard: true, params: { cap: String(s.capacity) } },
  );
  if (s.woundedTotal > 0) {
    lines.push({
      speaker,
      key: "comms.sanctuaryWoundedWaiting",
      heard: true,
      params: { n: String(s.woundedTotal) },
    });
  }
  if (s.study) {
    lines.push({
      speaker,
      key: "comms.sanctuaryStudying",
      heard: true,
      params: { line: translate(ctx.lang, `sanctuary.line.${s.study.lineId}`), level: String(s.study.toLevel) },
    });
  }
  return lines;
}

function admitOrderName(lang: string, count: number): string {
  return translate(lang, "comms.admitOrder", { count: String(count) });
}

function admitBlockLine(ctx: CommsCtx, speaker: string, plan: { blocked: AdmitBlock }, count: number | null): CommsLine {
  switch (plan.blocked) {
    case "none":
      return { speaker, key: "comms.sanctuaryNoWounded", heard: true };
    case "full":
      return {
        speaker,
        key: "comms.sanctuaryFull",
        heard: true,
        params: { cap: String(ctx.snap.sanctuary?.capacity ?? 0) },
      };
    case "afford": {
      // Re-price the honest want so the line names its real cost.
      const s = ctx.snap.sanctuary;
      const want = Math.min(count ?? s?.woundedTotal ?? 0, s?.bedsFree ?? 0);
      let cost = 0;
      let left = want;
      for (const w of s?.wounded ?? []) {
        if (left <= 0) break;
        const take = Math.min(left, w.wounded);
        cost += take * w.perTroop;
        left -= take;
      }
      return {
        speaker,
        key: "comms.admitCantAfford",
        heard: true,
        params: {
          order: admitOrderName(ctx.lang, want),
          cost: String(cost),
          hold: String(s?.supplies ?? 0),
        },
      };
    }
    case "count":
      return { speaker, key: "comms.admitBadCount", heard: true };
    default:
      return { speaker, key: "comms.blockDoor", heard: true };
  }
}

const sanctuaryField: CommsFieldDef = {
  id: "sanctuary",
  statusLines: (ctx, speaker) => sanctuaryStatusLines(ctx, speaker),
  hear: (tokens, ctx, speaker) => {
    const g = loadGrammar(ctx.lang);
    if (containsPhrase(tokens, g.heal)) {
      const count = firstCount(tokens);
      const plan = planCommsAdmit(ctx.snap, count);
      if ("blocked" in plan) return { lines: [admitBlockLine(ctx, speaker, plan, count)] };
      return {
        lines: [
          {
            speaker,
            key: "comms.readbackAdmit",
            heard: true,
            params: {
              order: admitOrderName(ctx.lang, plan.count),
              cost: String(plan.cost),
              hold: String(plan.hold),
              remains: String(plan.remains),
            },
          },
        ],
        pending: {
          kind: "readback",
          field: "sanctuary",
          action: { type: "admit", field: "sanctuary", count: plan.count },
        },
      };
    }
    if (containsPhrase(tokens, g.status)) return { lines: sanctuaryStatusLines(ctx, speaker) };
    return null;
  },
  overhear: (tokens, ctx) => {
    const g = loadGrammar(ctx.lang);
    const isHeal = containsPhrase(tokens, g.heal);
    const isStatus = containsPhrase(tokens, g.status);
    if (!isHeal && !isStatus) return null;
    const escort = ctx.snap.heroes.find((h) => h.field === "sanctuary");
    if (!escort) {
      return {
        lines: [
          {
            speaker: null,
            key: "comms.fieldNoPost",
            heard: true,
            params: { field: stationName(ctx.lang, "sanctuary") },
          },
        ],
      };
    }
    return sanctuaryField.hear(tokens, ctx, escort.name);
  },
};

// ===========================================================================
// §8c THE LAB FIELD (owner ruling, Oct 23 2026 — "Heroes should have
// a lab appointment"): the research house takes a keeper like every
// other house. The keeper answers for the house's standing — its
// tier, and the study on the bench — in the same voice as the other
// fields. ORDERS do not move here: the advance and the rush stay the
// Exploration desk's grammar; the Lab keeper reports the work, he
// does not take the order. And no rate rides the post: presence,
// comms and debrief parity only, until the owner rules a bend.
// ===========================================================================

function labStatusLines(ctx: CommsCtx, speaker: string): CommsLine[] {
  const s = ctx.snap.lab;
  if (!s) return [{ speaker, key: "comms.labVacant", heard: true }];
  const lines: CommsLine[] = [];
  if (s.holder) {
    lines.push({
      speaker,
      key: "comms.labHolder",
      heard: true,
      params: { name: s.holder.name },
    });
  } else {
    lines.push({ speaker, key: "comms.labVacant", heard: true });
  }
  lines.push({
    speaker,
    key: "comms.labTier",
    heard: true,
    params: { tier: String(s.tier) },
  });
  lines.push(
    s.activeTechId
      ? {
          speaker,
          key: "comms.labResearching",
          heard: true,
          params: { tech: techName(ctx.lang, s.activeTechId) },
        }
      : { speaker, key: "comms.labQuiet", heard: true },
  );
  return lines;
}

const labField: CommsFieldDef = {
  id: "lab",
  statusLines: (ctx, speaker) => labStatusLines(ctx, speaker),
  hear: (tokens, ctx, speaker) => {
    const g = loadGrammar(ctx.lang);
    if (containsPhrase(tokens, g.status) || containsPhrase(tokens, g.researchWord)) {
      return { lines: labStatusLines(ctx, speaker) };
    }
    return null;
  },
  overhear: (tokens, ctx) => {
    const g = loadGrammar(ctx.lang);
    const isLab = containsPhrase(tokens, g.researchWord);
    const isStatus = containsPhrase(tokens, g.status);
    if (!isLab && !isStatus) return null;
    const escort = ctx.snap.heroes.find((h) => h.field === "lab");
    if (!escort) {
      // The empty post is named only for the house's own questions —
      // a bare "status" belongs to whichever keeper stands posted.
      if (!isLab) return null;
      return {
        lines: [
          {
            speaker: null,
            key: "comms.fieldNoPost",
            heard: true,
            params: { field: stationName(ctx.lang, "lab") },
          },
        ],
      };
    }
    return labField.hear(tokens, ctx, escort.name);
  },
};

// ===========================================================================
// §8d THE BEACHHEAD FIELD (owner ruling, Oct 23 2026 — "make it
// happen, make it so"): the landing takes a commander like the houses
// take keepers. He answers for the front's standing — the bunkers
// held under the banner and the columns on the road — read from real
// beachhead state. ORDERS do not move here either: assaults and
// reliefs stay the Beachhead stage's own hands; the commander
// reports the front, he does not take the order. No bend rides the
// post — presence, comms and debrief parity only, until the owner
// rules one.
// ===========================================================================

function beachheadStatusLines(ctx: CommsCtx, speaker: string): CommsLine[] {
  const s = ctx.snap.beachhead;
  if (!s) return [{ speaker, key: "comms.beachheadVacant", heard: true }];
  const lines: CommsLine[] = [];
  if (s.holder) {
    lines.push({
      speaker,
      key: "comms.beachheadHolder",
      heard: true,
      params: { name: s.holder.name },
    });
  } else {
    lines.push({ speaker, key: "comms.beachheadVacant", heard: true });
  }
  lines.push(
    s.held > 0
      ? {
          speaker,
          key: "comms.beachheadHeld",
          heard: true,
          params: { count: String(s.held) },
        }
      : { speaker, key: "comms.beachheadNone", heard: true },
  );
  if (s.columnsMarching > 0) {
    lines.push({
      speaker,
      key: "comms.beachheadMarching",
      heard: true,
      params: { count: String(s.columnsMarching) },
    });
  }
  return lines;
}

const beachheadField: CommsFieldDef = {
  id: "beachhead",
  statusLines: (ctx, speaker) => beachheadStatusLines(ctx, speaker),
  hear: (tokens, ctx, speaker) => {
    const g = loadGrammar(ctx.lang);
    if (containsPhrase(tokens, g.status) || containsPhrase(tokens, g.beachhead)) {
      return { lines: beachheadStatusLines(ctx, speaker) };
    }
    return null;
  },
  overhear: (tokens, ctx) => {
    const g = loadGrammar(ctx.lang);
    const isFront = containsPhrase(tokens, g.beachhead);
    const isStatus = containsPhrase(tokens, g.status);
    if (!isFront && !isStatus) return null;
    const escort = ctx.snap.heroes.find((h) => h.field === "beachhead");
    if (!escort) {
      // The empty post is named only for the front's own questions —
      // a bare "status" belongs to whichever keeper stands posted.
      if (!isFront) return null;
      return {
        lines: [
          {
            speaker: null,
            key: "comms.fieldNoPost",
            heard: true,
            params: { field: stationName(ctx.lang, "beachhead") },
          },
        ],
      };
    }
    return beachheadField.hear(tokens, ctx, escort.name);
  },
};

/** THE FIELD REGISTRY — helm, exploration, the Barracks, the
 *  Sanctuary, the Lab, and (since the owner's second Oct 23 2026
 *  ruling) the Beachhead: every field in the one assignment system
 *  answers here. */
export const COMMS_FIELDS: readonly CommsFieldDef[] = [helmField, explorationField, barracksField, sanctuaryField, labField, beachheadField];

function fieldDef(id: string): CommsFieldDef | null {
  return COMMS_FIELDS.find((f) => f.id === id) ?? null;
}

// ===========================================================================
// §9 EXECUTING A READBACK ON THE GO WORD — re-planned against the
// CURRENT snapshot (the board may have moved since the readback): the
// done line is composed from what will actually happen, and a board
// that no longer supports the action gets the honest blocker instead
// of a silent no-op.
// ===========================================================================

function executeReadback(
  ctx: CommsCtx,
  action: CommsAction,
): { lines: CommsLine[]; execute?: CommsExecution[] } {
  const speaker =
    ctx.snap.heroes.find((h) => h.field === action.field)?.name ?? "";
  if (action.type === "advance") {
    const plan = planAdvance(ctx.snap, action.domain);
    if ("blocked" in plan) return { lines: [advanceBlockLine(ctx, speaker, action.domain, plan)] };
    return {
      lines: [
        {
          speaker,
          key: "comms.advanceDone",
          heard: true,
          params: {
            tech: techName(ctx.lang, plan.techId),
            cost: String(plan.cost),
            hold: String(plan.hold),
            remains: String(plan.remains),
            leader: plan.leaderName,
          },
        },
      ],
      execute: [{ type: "advance", techId: plan.techId, leaderId: plan.leaderId }],
    };
  }
  if (action.type === "train") {
    // Re-price the SAME order against the live board: supplies may
    // have moved since the readback, and the muster door is re-checked
    // rather than trusted.
    const plan = planCommsTrain(ctx.snap, action.kind, action.count, action.tier);
    if ("blocked" in plan) {
      return { lines: [trainBlockLine(ctx, speaker, plan, action.kind, action.count, action.tier)] };
    }
    return {
      lines: [
        {
          speaker,
          key: "comms.trainDone",
          heard: true,
          params: {
            order: trainOrderName(ctx.lang, plan.kind, plan.count, plan.tier),
            cost: String(plan.cost),
            remains: String(plan.remains),
            time: minutes(ctx.lang, plan.durationMs),
          },
        },
      ],
      execute: [{ type: "train", kind: plan.kind, count: plan.count, tier: plan.tier }],
    };
  }
  // Admit (Sanctuary merge): re-plan the SAME count against the
  // live ward + roster, then fire one execution per cohort taken.
  if (action.type === "admit") {
    const plan = planCommsAdmit(ctx.snap, action.count);
    if ("blocked" in plan) return { lines: [admitBlockLine(ctx, speaker, plan, action.count)] };
    return {
      lines: [
        {
          speaker,
          key: "comms.admitDone",
          heard: true,
          params: {
            count: String(plan.count),
            cost: String(plan.cost),
            hold: String(plan.hold),
            remains: String(plan.remains),
          },
        },
      ],
      execute: plan.takes.map((t) => ({ type: "admit" as const, cohortId: t.cohortId, count: t.count })),
    };
  }
  // Rush: re-plan the SAME tier against the live timer + holdings.
  const job = ctx.snap.activeJob;
  if (!job || job.id !== action.jobId) {
    return {
      lines: [
        {
          speaker,
          key: "comms.rushFinished",
          heard: true,
          params: { tech: techName(ctx.lang, action.techId) },
        },
      ],
    };
  }
  const plan = planRushTier(ctx.snap, action.tier, ctx.now);
  if ("blocked" in plan) {
    const key =
      plan.blocked === "notokens"
        ? "comms.rushNoTokens"
        : plan.blocked === "floor"
          ? "comms.rushFloor"
          : plan.blocked === "door"
            ? "comms.blockDoor"
            : "comms.rushNothing";
    return { lines: [{ speaker, key, heard: true }] };
  }
  const left = countsAfter(ctx.snap.tokens, plan.sizes);
  return {
    lines: [
      {
        speaker,
        key: "comms.rushDone",
        heard: true,
        params: {
          tech: techName(ctx.lang, plan.techId),
          tokens: tokensDesc(ctx.lang, countsOf(plan.sizes)),
          left: tokensDesc(ctx.lang, left),
          cut: minutes(ctx.lang, plan.cutMs),
        },
      },
    ],
    execute: [{ type: "rush", jobId: plan.jobId, sizes: plan.sizes }],
  };
}

// ===========================================================================
// §10 THE ROUTER. Order of judgement (see the header for the laws):
//   1. the channel's own phrases — "open comms" / "close comms"
//   2. a standing pending, judged against THIS line (Go / no / tier /
//      an affirmative / anything else, which lapses it)
//   3. a hail — a name, and nothing but a name
//   4. an addressed line — a name, then the field's business
//   5. unhandled — the battle lane parses it (or fails it closed)
// ===========================================================================

export function routeCommsLine(rawText: string, ctx: CommsCtx): CommsRouteResult {
  return routeCommsLineInner(rawText, ctx, true);
}

/** The router proper. `allowClarify` gates the CALL AND VERIFY
 *  steps: the near-miss trial routes candidate corrections through
 *  here with clarification OFF, so a guess is only offered when the
 *  corrected line resolves outright — never an ask about an ask.
 *  Verified replays route with clarification ON, like any fresh
 *  line. */
function routeCommsLineInner(
  rawText: string,
  ctx: CommsCtx,
  allowClarify: boolean,
): CommsRouteResult {
  const grammar = loadGrammar(ctx.lang);
  const tokens = tokensOf(normalizeVoiceText(rawText));
  if (tokens.length === 0) return UNHANDLED;

  // 1 · the channel's own phrases. "Close comms" also kills any
  // standing readback — the window closing spends nothing, by law.
  if (containsPhrase(tokens, grammar.close)) {
    return {
      handled: true,
      channel: "close",
      pending: null,
      lines: [{ speaker: null, key: "comms.closed", heard: true }],
    };
  }
  if (containsPhrase(tokens, grammar.open)) {
    return {
      handled: true,
      channel: "open",
      lines: [{ speaker: null, key: "comms.opened", heard: true }],
    };
  }

  // 2 · a standing pending judges this line first — but only inside
  // the window. A pending found with the channel closed is a corpse:
  // cleared, and the line routes fresh.
  const pending = ctx.channelOpen ? ctx.pending : null;
  if (ctx.pending && !ctx.channelOpen) {
    const fresh = routeCommsLineInner(rawText, { ...ctx, pending: null }, allowClarify);
    return { ...fresh, pending: fresh.pending !== undefined ? fresh.pending : null };
  }
  if (pending) {
    const judged = judgePending(tokens, grammar, ctx, pending);
    if (judged) return judged;
    // The line lapsed the pending and routes fresh (judged = null).
    const fresh = routeCommsLineInner(rawText, { ...ctx, pending: null }, allowClarify);
    return { ...fresh, pending: fresh.pending !== undefined ? fresh.pending : null };
  }

  // 3 · a hail — say a name, get an answer.
  const hailed = hailTarget(tokens, grammar, ctx.snap.heroes);
  if (hailed) return hailAnswer(ctx, hailed);

  // 4 · an addressed line.
  const addressed = addressedLine(tokens, grammar, ctx, allowClarify);
  if (addressed) return addressed;

  // 4½ · CALL AND VERIFY — a name two heroes answer to asks WHICH
  // one (owner 2026-10-23). Yesterday this died as silence under the
  // ambiguity doctrine; the doctrine now asks instead of guessing.
  if (allowClarify) {
    const amb = ambiguousHailLine(tokens, grammar, ctx);
    if (amb) return amb;
  }

  // 5 · a field hail — the chair answers to its own name (owner,
  // Oct 23 2026). Runs only after every hero path: heroes are named
  // first in the grammar, and a name always outranks a place.
  const fieldHail = fieldHailLine(tokens, grammar, ctx, allowClarify);
  if (fieldHail) return fieldHail;

  // 5½ · CALL AND VERIFY — the near-miss net (owner 2026-10-23): a
  // line nothing claimed may be ONE crooked word away from a clean
  // resolution — a name garbled past forgiveness, an order word
  // mangled. The router tries every single-word correction against
  // the grammar's own vocabulary; if EXACTLY ONE corrected line
  // resolves outright, the man it meant asks back with what he
  // heard. Two different hearings guess nothing.
  if (allowClarify) {
    const miss = nearMissLine(tokens, grammar, ctx);
    if (miss) return miss;
  }

  return UNHANDLED;
}

/** The near-miss trial: route every single-word correction of the
 *  line (clarification OFF — the corrected line must resolve
 *  outright), the fields' overhear included, and offer the guess
 *  only when the hearing is unique. */
function nearMissLine(
  tokens: string[],
  grammar: CommsGrammar,
  ctx: CommsCtx,
): CommsRouteResult | null {
  if (tokens.length === 0 || tokens.length > 12) return null;
  const vocab = grammarVocab(grammar, ctx.snap.heroes);
  let hit: { corrected: string[]; result: CommsRouteResult } | null = null;
  for (const corrected of correctionsOf(tokens, vocab)) {
    const text = corrected.join(" ");
    let r = routeCommsLineInner(text, { ...ctx, pending: null }, false);
    if (!r.handled) {
      const oh = routeCommsOverhear(text, ctx);
      if (oh.handled) r = oh;
    }
    if (!r.handled) continue;
    if (hit && hit.corrected.join(" ") !== text) return null; // two hearings — guess nothing
    hit = { corrected, result: r };
  }
  if (!hit) return null;
  const speaker = hit.result.lines.find((l) => l.speaker)?.speaker ?? null;
  return clarifyConfirmResult(speaker, hit.corrected);
}

/** The CALL AND VERIFY ask-back: the guessed man states what he
 *  heard and stands a clarifyConfirm pending. The corrected line
 *  has NOT run — it runs, if at all, on the commander's word. */
function clarifyConfirmResult(speaker: string | null, corrected: string[]): CommsRouteResult {
  return {
    handled: true,
    lines: [
      {
        speaker,
        key: "comms.clarify.ask",
        heard: true,
        params: { heard: corrected.join(" ") },
      },
    ],
    pending: { kind: "clarifyConfirm", replay: corrected.join(" "), speaker },
  };
}

/** CALL AND VERIFY — the ambiguous hail. A word at the head of the
 *  line that two earned heroes both answer to ("Syllabus" — the
 *  Chained one AND Vesper) no longer fails closed into silence: the
 *  channel asks which one, naming both, and stands a clarifyPick
 *  pending. The hail's remainder (past the shared word, minus any
 *  hail tail) rides in the pending so a pick completes the WHOLE
 *  hail — "syllabus, status" picked to Vesper is Vesper's status. */
function ambiguousHailLine(
  tokens: string[],
  grammar: CommsGrammar,
  ctx: CommsCtx,
): CommsRouteResult | null {
  let toks = tokens;
  const pre = startsWithPhrase(toks, grammar.hailPrefix);
  if (pre > 0) toks = toks.slice(pre);
  const ct = startsWithPhrase(toks, grammar.commsTo);
  if (ct > 0) toks = toks.slice(ct);
  const amb = heroAmbiguityAtStart(toks, ctx.snap.heroes);
  if (!amb) return null;
  let rest = toks.slice(amb.span);
  const tail = endsWithPhrase(rest, grammar.hailTail);
  if (tail > 0) rest = rest.slice(0, rest.length - tail);
  const said = toks.slice(0, amb.span).join(" ");
  const word = said.charAt(0).toUpperCase() + said.slice(1);
  const [a, b] = amb.candidates;
  return {
    handled: true,
    lines: [
      {
        speaker: null,
        key: "comms.clarify.which",
        heard: true,
        params: { word, a: a.name, b: b.name },
      },
    ],
    pending: {
      kind: "clarifyPick",
      candidateIds: amb.candidates.map((c) => c.id),
      rest,
    },
  };
}

/** Judge a line against a standing pending. Returns null when the
 *  line is unrelated business — the pending lapses and the line
 *  routes fresh (the readback's price never silently follows the
 *  commander into a different conversation). */
/** CALL AND VERIFY — judge a line against the standing which-one
 *  question. A pick is a DISTINGUISHING word of exactly one
 *  candidate, anywhere in the line ("the chained one", "vesper") —
 *  the shared word itself ("syllabus" again) picks nobody, and a
 *  line naming two of them picks neither. A pick replays the hail
 *  under the chosen hero's full name, remainder and all, so he
 *  answers exactly as if hailed directly. Anything else returns
 *  null: the question lapses and the line routes fresh. */
function judgeClarifyPick(
  tokens: string[],
  ctx: CommsCtx,
  pending: Extract<CommsPending, { kind: "clarifyPick" }>,
): CommsRouteResult | null {
  const candidates = pending.candidateIds
    .map((id) => ctx.snap.heroes.find((h) => h.id === id))
    .filter((h): h is CommsHeroRef => !!h);
  const aliasKeys = candidates.map(
    (c) => new Set(heroAliases(c.name).map((a) => a.join(" "))),
  );
  let picked: CommsHeroRef | null = null;
  for (let i = 0; i < candidates.length; i++) {
    const distinguishing = heroAliases(candidates[i].name).filter(
      (a) => !aliasKeys.some((keys, j) => j !== i && keys.has(a.join(" "))),
    );
    if (containsPhrase(tokens, distinguishing)) {
      if (picked) return null; // the line names two of them — no pick
      picked = candidates[i];
    }
  }
  if (!picked) return null;
  const replay = [...tokensOf(normalizeVoiceText(picked.name)), ...pending.rest];
  const r = routeCommsLineInner(replay.join(" "), { ...ctx, pending: null }, true);
  if (!r.handled) return null;
  return { ...r, pending: r.pending !== undefined ? r.pending : null };
}

/** CALL AND VERIFY — judge a line against the standing "have I got
 *  that right?". An affirmation (the BROAD slang set, or a Go word —
 *  confirming a hearing spends nothing by itself) routes the stored
 *  corrected line exactly as if the original had resolved: a
 *  read-only answer completes on the spot; a state-changing order
 *  inside it lands as its Go Protocol readback, which still waits
 *  for its own Go — the clarification feeds the confirm flow, never
 *  around it. If the moment has passed and the replay no longer
 *  resolves, the hero says so honestly instead of pretending. A
 *  denial clears it politely. Anything else returns null: the guess
 *  lapses and the line processes normally. */
function judgeClarifyConfirm(
  tokens: string[],
  grammar: CommsGrammar,
  ctx: CommsCtx,
  pending: Extract<CommsPending, { kind: "clarifyConfirm" }>,
): CommsRouteResult | null {
  if (wholeLineIs(tokens, grammar.affirm) || wholeLineIs(tokens, grammar.go)) {
    const r = routeCommsLineInner(pending.replay, { ...ctx, pending: null }, true);
    if (r.handled) {
      return { ...r, pending: r.pending !== undefined ? r.pending : null };
    }
    return {
      handled: true,
      pending: null,
      lines: [{ speaker: pending.speaker, key: "comms.clarify.lost", heard: true }],
    };
  }
  if (wholeLineIs(tokens, grammar.deny) || wholeLineIs(tokens, grammar.no)) {
    return {
      handled: true,
      pending: null,
      lines: [{ speaker: pending.speaker, key: "comms.clarify.denied", heard: true }],
    };
  }
  return null;
}

function judgePending(
  tokens: string[],
  grammar: CommsGrammar,
  ctx: CommsCtx,
  pending: CommsPending,
): CommsRouteResult | null {
  // CALL AND VERIFY pendings carry no field — they judge first, in
  // their own shapes.
  if (pending.kind === "clarifyPick") return judgeClarifyPick(tokens, ctx, pending);
  if (pending.kind === "clarifyConfirm") {
    return judgeClarifyConfirm(tokens, grammar, ctx, pending);
  }
  const speaker =
    ctx.snap.heroes.find((h) => h.field === pending.field)?.name ?? null;

  if (pending.kind === "readback") {
    if (wholeLineIs(tokens, grammar.go)) {
      const out = executeReadback(ctx, pending.action);
      return { handled: true, lines: out.lines, execute: out.execute, pending: null };
    }
    if (wholeLineIs(tokens, grammar.no)) {
      return {
        handled: true,
        pending: null,
        lines: [{ speaker, key: "comms.declined", heard: true }],
      };
    }
    if (wholeLineIs(tokens, grammar.yes)) {
      // An ambiguous affirmative does NOT spend (steer: the Go set is
      // tight). The readback STANDS — the hero asks for the go word.
      return {
        handled: true,
        lines: [{ speaker, key: "comms.needGo", heard: true }],
      };
    }
    return null;
  }

  if (pending.kind === "tierPick") {
    const tier = tierOf(tokens, grammar);
    if (tier !== null) {
      const rb = rushReadback(ctx, speaker ?? "", tier);
      // A priced readback replaces the question; a blocker ENDS it.
      return { handled: true, lines: rb.lines, pending: rb.pending !== undefined ? rb.pending : null };
    }
    if (wholeLineIs(tokens, grammar.no)) {
      return {
        handled: true,
        pending: null,
        lines: [{ speaker, key: "comms.declined", heard: true }],
      };
    }
    if (wholeLineIs(tokens, grammar.go) || wholeLineIs(tokens, grammar.yes)) {
      // A go with no tier named spends nothing — ask for the tier.
      return {
        handled: true,
        lines: [{ speaker, key: "comms.pickTier", heard: true }],
      };
    }
    return null;
  }

  // pending.kind === "offer": an affirmative STATES the order — which
  // is then read back under the Go Protocol like any other order.
  if (wholeLineIs(tokens, grammar.yes) || wholeLineIs(tokens, grammar.go)) {
    if (pending.action.type === "advance") {
      const rb = advanceReadback(ctx, speaker ?? "", pending.action.domain);
      return { handled: true, lines: rb.lines, pending: rb.pending !== undefined ? rb.pending : null };
    }
    return null;
  }
  if (wholeLineIs(tokens, grammar.no)) {
    return {
      handled: true,
      pending: null,
      lines: [{ speaker, key: "comms.declined", heard: true }],
    };
  }
  return null;
}

function hailAnswer(ctx: CommsCtx, hero: CommsHeroRef): CommsRouteResult {
  if (!hero.field) {
    return {
      handled: true,
      lines: [{ speaker: hero.name, key: "comms.hailNoPost", heard: true, params: { name: hero.name } }],
    };
  }
  const def = fieldDef(hero.field);
  const lines: CommsLine[] = [
    {
      speaker: hero.name,
      key: "comms.hailPosted",
      heard: true,
      params: { name: hero.name, station: stationName(ctx.lang, hero.field) },
    },
  ];
  if (def) lines.push(...def.statusLines(ctx, hero.name));
  return { handled: true, lines };
}

/** CALL AND VERIFY at the field's own desk: the name (or chair)
 *  resolved clean but the field could not parse the remainder — one
 *  mangled action word is the usual stone ("advanse" for "advance").
 *  Try every single-word correction of the remainder against the
 *  grammar's vocabulary; if EXACTLY ONE corrected remainder is
 *  business the field actually hears, return it (the caller asks
 *  before anything runs). Two hearings guess nothing. */
function hearCorrection(
  def: CommsFieldDef,
  rest: string[],
  ctx: CommsCtx,
  speaker: string,
  vocab: Set<string>,
): string[] | null {
  let found: string[] | null = null;
  for (const c of correctionsOf(rest, vocab)) {
    if (!def.hear(c, ctx, speaker)) continue;
    if (found && found.join(" ") !== c.join(" ")) return null;
    found = c;
  }
  return found;
}

function addressedLine(
  tokens: string[],
  grammar: CommsGrammar,
  ctx: CommsCtx,
  allowClarify: boolean,
): CommsRouteResult | null {
  let toks = tokens;
  const pre = startsWithPhrase(toks, grammar.hailPrefix);
  if (pre > 0) toks = toks.slice(pre);
  const res = heroAtStart(toks, ctx.snap.heroes);
  if (!res || "ambiguous" in res) return null;
  const hero = res.hero;
  const rest = toks.slice(res.span);
  if (rest.length === 0) return hailAnswer(ctx, hero);
  // THE NAME, FINISHED CROOKED (owner, Oct 23 2026 — his own "last
  // lecture" died as a field fallback on his device): when the
  // remainder is only the hero's name said approximately — dictation
  // clips a tail, "lecture" for "lecturer" — the line is a hail and
  // the hero answers it himself. A hail that starts with his name
  // gets HIS answer; the ear forgives the name.
  if (isNameCompletion(rest, toks, res.span, hero.name)) return hailAnswer(ctx, hero);
  if (!hero.field) {
    return {
      handled: true,
      lines: [
        { speaker: hero.name, key: "comms.unpostedErrand", heard: true, params: { name: hero.name } },
      ],
    };
  }
  const def = fieldDef(hero.field);
  if (!def) return null;
  const out = def.hear(rest, ctx, hero.name);
  if (out) return { handled: true, lines: out.lines, pending: out.pending };
  // CALL AND VERIFY: his name was clean, his field heard nothing —
  // before the fallback, one crooked word gets its ask-back. The
  // helm is exempt: its remainder belongs to the battle lane.
  if (allowClarify && def.id !== "helm") {
    const fixed = hearCorrection(
      def,
      rest,
      ctx,
      hero.name,
      grammarVocab(grammar, ctx.snap.heroes),
    );
    if (fixed) {
      const corrected = [...tokens.slice(0, tokens.length - rest.length), ...fixed];
      return clarifyConfirmResult(hero.name, corrected);
    }
  }
  if (def.id === "helm") {
    // The helm Escort relays squad orders: the remainder goes to the
    // battle lane untouched by comms.
    return { handled: false, lines: [], passthroughText: rest.join(" ") };
  }
  // The fallback law: not his field's work — he says so, in one line,
  // and names what his field CAN do.
  return {
    handled: true,
    lines: [
      {
        speaker: hero.name,
        key: "comms.fieldFallback",
        heard: true,
        params: { field: stationName(ctx.lang, hero.field) },
      },
    ],
  };
}

/** Resolve a field phrase at the START of the tokens: the longest
 *  field-name/place phrase matching exactly one field. A phrase two
 *  fields share names neither (ambiguity fails closed). */
function fieldAtStart(
  tokens: string[],
  grammar: CommsGrammar,
): { field: EscortFieldId; span: number } | null {
  let best: { field: EscortFieldId; span: number } | null = null;
  let ambiguous = false;
  for (const field of ESCORT_FIELDS) {
    for (const phrase of grammar.fields[field] ?? []) {
      if (phrase.length > tokens.length) continue;
      if (!phrase.every((w, i) => w === tokens[i])) continue;
      if (!best || phrase.length > best.span) {
        best = { field, span: phrase.length };
        ambiguous = false;
      } else if (phrase.length === best.span && field !== best.field) {
        ambiguous = true;
      }
    }
  }
  if (!best || ambiguous) return null;
  return best;
}

/** FIELD-NAME HAILS (owner, Oct 23 2026 — "what if I just said Lab
 *  to comms?"): a commander who cannot remember the man can still
 *  call the chair. Shapes: the bare field word or its place-word
 *  ("lab", "globe", "the bench"); the framing he said he will
 *  actually use ("exploration to comms", "comms to lab"); a field
 *  word followed by a report/order remainder ("lab status") — the
 *  keeper answers exactly as if hailed by name, the remainder
 *  routing through his field's own grammar; and the who's-on
 *  question ("who's on the helm", "who holds exploration"), which
 *  is answered with the keeper's name and post state. A VACANT
 *  chair answers honestly in the established vacant voice — never
 *  silence: somebody always jumps. */
function fieldHailLine(
  tokens: string[],
  grammar: CommsGrammar,
  ctx: CommsCtx,
  allowClarify: boolean,
): CommsRouteResult | null {
  let toks = tokens;
  const pre = startsWithPhrase(toks, grammar.hailPrefix);
  if (pre > 0) toks = toks.slice(pre);
  let question = false;
  const who = startsWithPhrase(toks, grammar.whosOn);
  if (who > 0) {
    question = true;
    toks = toks.slice(who);
  }
  const ct = startsWithPhrase(toks, grammar.commsTo);
  if (ct > 0) toks = toks.slice(ct);
  const m = fieldAtStart(toks, grammar);
  if (!m) return null;
  let rest = toks.slice(m.span);
  const tc = endsWithPhrase(rest, grammar.toComms);
  if (tc > 0 && tc === rest.length) rest = [];
  const keeper = ctx.snap.heroes.find((h) => h.field === m.field) ?? null;
  if (!keeper) {
    return {
      handled: true,
      lines: [
        {
          speaker: null,
          key: "comms.fieldNoPost",
          heard: true,
          params: { field: stationName(ctx.lang, m.field) },
        },
      ],
    };
  }
  if (question || rest.length === 0) return hailAnswer(ctx, keeper);
  const def = fieldDef(m.field);
  if (!def) return hailAnswer(ctx, keeper);
  const out = def.hear(rest, ctx, keeper.name);
  if (out) return { handled: true, lines: out.lines, pending: out.pending };
  // CALL AND VERIFY: the chair was named clean, the business was
  // not — one crooked word gets its ask-back from the keeper before
  // the fallback, exactly as at a hero's own desk.
  if (allowClarify && def.id !== "helm") {
    const fixed = hearCorrection(
      def,
      rest,
      ctx,
      keeper.name,
      grammarVocab(grammar, ctx.snap.heroes),
    );
    if (fixed) {
      const corrected = [...tokens.slice(0, tokens.length - rest.length), ...fixed];
      return clarifyConfirmResult(keeper.name, corrected);
    }
  }
  return {
    handled: true,
    lines: [
      {
        speaker: keeper.name,
        key: "comms.fieldFallback",
        heard: true,
        params: { field: stationName(ctx.lang, m.field) },
      },
    ],
  };
}

/** SECOND CHANCE — the battle lane failed this line; before it dies
 *  as "not heard", the fields listen for their own questions. Only
 *  runs inside an open exchange (the caller opens the channel when a
 *  field answers). */
export function routeCommsOverhear(rawText: string, ctx: CommsCtx): CommsRouteResult {
  const tokens = tokensOf(normalizeVoiceText(rawText));
  if (tokens.length === 0) return UNHANDLED;
  for (const def of COMMS_FIELDS) {
    const out = def.overhear(tokens, ctx);
    if (out) return { handled: true, lines: out.lines, pending: out.pending };
  }
  return UNHANDLED;
}

// ===========================================================================
// §11 CALL AND VERIFY — THE CAN'T-PARSE ACKNOWLEDGMENT (owner
// 2026-10-23: "speak up, speak clearly, I can't hear your rocks
// shaking in your head, that kind of shit"). A line nothing could
// claim — no hail, no field, no guess worth asking about — used to
// die as a silent "not heard" mark. Now the channel ANSWERS: a
// spoken line from a rotating pool, honest that nothing was
// understood and no order was taken, in the voice of the helm
// Escort when one is posted, else the first posted keeper in
// registry order, else the channel itself. The hosts advance the
// variant on every use, so consecutive acknowledgments never repeat
// the same line twice in a row.
// ===========================================================================

export const COMMS_UNHEARD_KEYS: readonly string[] = [
  "comms.unheard.1",
  "comms.unheard.2",
  "comms.unheard.3",
  "comms.unheard.4",
  "comms.unheard.5",
];

/** The acknowledgment for a line nothing claimed. `variant` is the
 *  host's rotation cursor — consecutive variants always land on
 *  different pool lines, wrap included. */
export function routeCommsUnheard(ctx: CommsCtx, variant: number): CommsRouteResult {
  const n = COMMS_UNHEARD_KEYS.length;
  const key = COMMS_UNHEARD_KEYS[((variant % n) + n) % n];
  let speaker: string | null = null;
  for (const f of ESCORT_FIELDS) {
    const holder = ctx.snap.heroes.find((h) => h.field === f);
    if (holder) {
      speaker = holder.name; // first posted keeper — the helm heads the registry
      break;
    }
  }
  return { handled: true, lines: [{ speaker, key, heard: true }] };
}
