// debrief.ts — THE DAILY DEBRIEF (owner 2026-10-22).
//
// The owner's design, in his words and rulings:
//
//   · "The Oracle — she reads off every morning, and she gives it a
//     planetary kind of like a checkup." Her morning reading is THE
//     BENCHMARK — "that is the day, that is the opening day, that's
//     the new time, the new day is born." So the debrief keys off the
//     GAME'S OWN DAY: the day key every standing system already
//     rolls on — the daily devotion list (daily.ts reconcileDaily)
//     and the season clock (monetization utcDayKey) are the same
//     game day. Since Nov 24 2026 that day turns at the reset hour
//     (10:00 UTC — see monetization's GAME_DAY_RESET_UTC_HOUR), not
//     at UTC midnight: midnight UTC is 19:00 in Atlanta, and the
//     evening's play was landing in "tomorrow". Never a local-midnight
//     guess: the client learns the current day from the shipped
//     `state.daily.dayKey`, and this record rolls inside advance()
//     beside reconcileDaily.
//
//   · "When a player logs in and it's a new day, all comms check
//     in — this is what we call the daily debrief." On first arrival
//     in a new day a WINDOW rises (Window Law: it floats over the
//     scene; Exit Law: it can always be left) with THREE buttons:
//     "Get debriefed" · "Later" · "No debrief, I'll walk the halls
//     myself" (the third is "for the micromanagers... there will be
//     micromanagers for sure").
//
//   · LATER = a snooze with a conscience: "the only time that that
//     debrief is going to pop up again is when you go inactive for
//     30 minutes." The window returns ONLY after 30 minutes of
//     INACTIVITY with the debrief still untaken — active play is
//     never nagged. The inactivity measure lives client-side
//     (game/debrief-store.ts) and is defined there, honestly.
//
//   · NO DEBRIEF = dismissed for that day, outright.
//
//   · GET DEBRIEFED = "a overall check on comms — reset, new
//     orders, quick response." In order: (1) the Oracle's planetary
//     checkup, (2) each POSTED Escort's check-in as its own MESSAGE
//     — "what they did and what they didn't" — each carrying a CHECK
//     MARK to mark it reviewed and a RESPOND button that opens
//     comms addressed to that Escort to set new orders for the day.
//     An UNPOSTED field sends no message: no man, no report, no
//     placeholder. Closing mid-review leaves the rest waiting; the
//     window re-offers under the same Later rule, and a standing
//     door (the debrief chip) summons it by hand.
//
// HONESTY OF THE REPORTS — every line is derived from state the game
// actually keeps, windowed to [day start, now):
//   · Expeditions carry `completedAt` — a return since the boundary
//     is a fact; a team still out is the didn't.
//   · Research and study jobs carry no completion stamp, but their
//     finish is DERIVABLE the same way advance() resolves them:
//     startedAt + durationMs − timeTokenMs. A job whose derived
//     finish falls inside the window finished in the night; a job
//     still running is the didn't.
//   · Battles carry `result.endedAt` — resolved in the window is a
//     fact; still active is the didn't.
//   · Bunker control carries NO timestamps, so the overnight
//     lost/claimed of the logistics report diffs against the
//     BASELINE this record snapshots on the day's first advance,
//     before that advance's own ticks — the front as the day turned.
//     With no baseline yet (the system's first day), the report
//     gives the front's standing and present conversions only, and
//     says the overnight line starts tomorrow. It never invents a
//     delta it did not watch.
//   · The checkup says only what its signals support: world
//     population arrives from the contribution board's own total
//     (an existing client door); without it, that line is absent —
//     the checkup says less, never more.
//   · NOT derivable, and therefore NOT reported: armory builds
//     (a finished build's record is consumed by advance — no
//     trace), muster completions (the Barracks field's business —
//     it plugs in at merge like its comms grammar does).
//
// THE ORACLE'S HALL READOUT (owner 2026-10-22, later the same
// morning): "the Oracle also takes the hall readout — the whole
// readout" — the games included: "she is the one that announces
// where the games are in progress, who's ahead, who's doing what,
// who did major advancements, who did impressive progress the day
// before or overnight." It rides INSIDE her checkup message (it is
// HERS, not a separate Escort's), and it is HEADLINE depth only
// (owner's scope note, same sitting): "she only TOUCHES ON the
// war... if you want details then you ask on comms, the globe, the
// logistics hero." The readout's sources, each stated with its
// window — and where a signal does not exist, the readout says
// less, exactly like the rest of this file:
//   · THE GAMES — the Hall's own founding record (game/
//     competitions.ts: THE BOOK and the PERSONAL LADDER — the very
//     exports the Game Hall renders). The competitions engine
//     cannot run games yet, so both stand EMPTY: no game is in
//     progress, no name leads the standings, and her line is the
//     quiet-Hall line. The assembler reads the same exports, so
//     the day the engine writes its first record, she announces
//     its winner and the ladder's leader with no new wiring.
//   · WHO'S AHEAD ON THE PLANET — the contribution board (the one
//     live reckoning the game keeps: api.ts getContributionFn),
//     passed in through the digest options like the population —
//     the board's own top row names the leader, and the row's
//     composition (deeds / codices / techs / expeditions) says
//     what the lead is built on, in aggregate. The board is a
//     present-tense snapshot: NO yesterday-board is kept anywhere,
//     so she announces standings, never an overnight board delta.
//   · IMPRESSIVE PROGRESS — two real, timestamped records: a
//     colony FOUNDED on this world (the board rows carry
//     `foundedAt`; the board shows only its top rows, so she can
//     only name risings the board itself shows), windowed to the
//     day before and overnight [day start − 24h, now); and the
//     reader's own HERO GRANTS from the append-only deed ledger
//     (heroDeeds, grant entries with `at`), windowed to the
//     debrief's own [day start, now) — a hero earned or vouched in
//     the night is the planet noticing you, announced by her.
//   · NOT sourced, and therefore NOT announced: other colonies'
//     overnight deeds/battles (no cross-colony event record
//     reaches the client — the war ledger is per-colony v1), and
//     season-week progress (no state anywhere ties the calendar
//     day to a season week — the Hall renders its calendar
//     statically, so she names no week).

import type { GameState } from "./types";
import { gameDayStartMs, utcDayKey } from "./monetization";
import { assignedEscortId, escortCandidates, ESCORT_FIELDS, type EscortFieldId } from "./escort";
import { BARRACKS_DREAM_XP, barracksDreamReady, currentTrainXp } from "./war/barracks-hero";
import {
  currentKeeperXp,
  patientsIn,
  sanctuaryCapacity,
  sanctuaryRecord,
  type SanctuaryLineId,
} from "./war/sanctuary";
import { ORACLE_BY_ID, oracleForRace } from "./oracles";
import { PERSONAL_LADDER, THE_BOOK, type GameRecord, type LadderStanding } from "./competitions";
import { HERO_DEFS } from "./heroes-data";
import {
  dailyRackReport,
  keeperAttend,
  keeperFeed,
  keeperFuel,
  RACK_RESOURCE_LABELS,
  type RackReadiness,
} from "./vehicle-loadouts";

export const DEBRIEF_CONFIG = {
  /** Chorus attention at/above which her word is "the shield stays
   *  up" even with no raid inbound. TUNING — the owner's pen. */
  shieldHeat: 50,
  /** Per-battle lines in the helm report before a "+N more" line. */
  maxBattleLines: 3,
  /** Named new-colony risings in her readout before a "+N more"
   *  count line takes over. TUNING — the owner's pen. */
  maxArrivalLines: 2,
  /** Hero grants announced in her readout (a rich night could
   *  grant several; the digest keeps the rest for the Hall). */
  maxHeroGrantLines: 3,
} as const;

// ===========================================================================
// §1 THE RECORD — one per colony, rolled by advance(), actions applied
// server-side (api.ts debriefActFn). Ships whole in publicState (the
// player's own UI truth, like the prologue block): the client renders
// the window from it and check-offs persist across devices.
// ===========================================================================

export interface DebriefBunkerBaseline {
  own: number;
  chorus: number;
  other: number;
  empty: number;
}

export interface DebriefState {
  /** The UTC day key this record belongs to ("" = never rolled). */
  dayKey: string;
  /** "No debrief, I'll walk the halls myself" — gone for the day. */
  dismissed: boolean;
  /** When "Get debriefed" was first pressed today (null = untaken). */
  takenAt: number | null;
  /** When "Later" was last pressed (the snooze stamp). */
  snoozedAt: number | null;
  /** Message ids the commander has checked off today. */
  checked: string[];
  /** The front as the day turned (see the header). */
  baseline: DebriefBunkerBaseline | null;
  /** True only when the baseline was snapshotted by a roll that
   *  REPLACED a real earlier day — i.e. a night was actually watched
   *  pass. The inaugural roll (from dayKey "") has watched nothing:
   *  that day's logistics report gives standing only, no overnight
   *  delta, rather than dressing the system's first morning in a
   *  night it never saw. */
  baselineWatched: boolean;
  /** The Barracks as the day turned (merge reconciliation, Oct 22
   *  2026): who held the post and his locked-in training experience.
   *  The Barracks check-in diffs against it under the same honesty
   *  rule as the bunker baseline — a seasoning delta is claimed only
   *  when a watched night passed AND the same hero held at the roll
   *  and still holds. Null on records written before the field
   *  existed (no delta is claimed for them, ever). */
  barracksBaseline: { holderId: string | null; trainXp: number } | null;
  /** The Sanctuary as the day turned (Sanctuary merge, Oct 22
   *  2026): who kept the house, his locked-in keeper experience,
   *  the house's lifetime healed tally, and its research standing.
   *  The Sanctuary check-in diffs against it under the same honesty
   *  rule — overnight claims only when a watched night passed; the
   *  seasoning delta only when the same keeper held at the roll
   *  and still holds. Null on records written before the field
   *  existed (no delta is claimed for them, ever). */
  sanctuaryBaseline: {
    holderId: string | null;
    keeperXp: number;
    healedTotal: number;
    research: Partial<Record<SanctuaryLineId, number>>;
  } | null;
}

export function freshDebrief(): DebriefState {
  return {
    dayKey: "",
    dismissed: false,
    takenAt: null,
    snoozedAt: null,
    checked: [],
    baseline: null,
    baselineWatched: false,
    barracksBaseline: null,
    sanctuaryBaseline: null,
  };
}

export function ensureDebrief(state: GameState): DebriefState {
  const d = state.debrief as DebriefState | undefined;
  if (!d || typeof d !== "object") {
    state.debrief = freshDebrief();
    return state.debrief;
  }
  if (typeof d.dayKey !== "string") d.dayKey = "";
  if (typeof d.dismissed !== "boolean") d.dismissed = false;
  if (typeof d.takenAt !== "number") d.takenAt = null;
  if (typeof d.snoozedAt !== "number") d.snoozedAt = null;
  if (!Array.isArray(d.checked)) d.checked = [];
  if (d.baseline !== null && typeof d.baseline !== "object") d.baseline = null;
  if (typeof d.baselineWatched !== "boolean") d.baselineWatched = false;
  if (d.barracksBaseline !== null && typeof d.barracksBaseline !== "object") d.barracksBaseline = null;
  if (d.sanctuaryBaseline !== null && typeof d.sanctuaryBaseline !== "object") d.sanctuaryBaseline = null;
  return d;
}

/** Bunker control counts across every beachhead the state carries —
 *  the sector-legibility doctrine (counts by holder) over the whole
 *  front. Pure read; the same classification BeachheadView renders. */
export function countBunkers(state: GameState): DebriefBunkerBaseline {
  const out: DebriefBunkerBaseline = { own: 0, chorus: 0, other: 0, empty: 0 };
  const ownId = state.gameId ?? "";
  for (const bh of state.beachheads ?? []) {
    for (const b of bh.bunkers ?? []) {
      const c = b.controller?.colonyId;
      if (!c) out.empty += 1;
      else if (c === ownId) out.own += 1;
      else if (c === "chorus") out.chorus += 1;
      else out.other += 1;
    }
  }
  return out;
}

/**
 * The day roll — called from advance() beside reconcileDaily
 * (idempotent; acts only when the day key changed). A new day:
 * yesterday's window state resets (dismissal, check-offs, snooze are
 * per-day by the owner's design), and the front's standing is
 * snapshotted as the baseline THIS day's logistics report diffs
 * against: the roll runs at the top of the day's first advance,
 * before that advance's own beachhead ticks, so the diff at the
 * commander's morning arrival is what the night moved.
 */
export function rollDebriefDay(state: GameState, now: number): void {
  const d = ensureDebrief(state);
  if (!state.race) return; // blank/reset colony: quiet state
  const today = utcDayKey(now);
  if (d.dayKey === today) return;
  const watched = d.dayKey !== ""; // a real earlier day is being replaced
  d.dayKey = today;
  d.dismissed = false;
  d.takenAt = null;
  d.snoozedAt = null;
  d.checked = [];
  d.baseline = countBunkers(state);
  d.baselineWatched = watched;
  d.barracksBaseline = {
    holderId: assignedEscortId(state, "barracks"),
    trainXp: currentTrainXp(state),
  };
  d.sanctuaryBaseline = {
    holderId: assignedEscortId(state, "sanctuary"),
    keeperXp: currentKeeperXp(state),
    healedTotal: sanctuaryRecord(state).healedTotal,
    research: { ...sanctuaryRecord(state).research },
  };
  // THE APPOINTED KEEPERS ATTEND (vehicle loadouts, owner Nov 6
  // 2026): the daily roll is the keeper escalation's natural caller —
  // one step per machine per day (ask, ask, then he draws from
  // stocks), paced by this roll alone. Two honesty guards, the same
  // shape as the baselines above: the INAUGURAL roll watched no
  // night pass, so it ticks nothing (the first ask belongs to the
  // first real morning after); and only a machine WITH a keeper
  // appointed can step — keeperAttend's keeperless stage is a proven
  // no-op, so reading the appointment off the raw record (never
  // creating it here) loses nothing and invents nothing.
  if (watched) tickVehicleKeepers(state, now);
}

/** One daily keeper step per crewed machine. The roll's dayKey
 *  guard above is the once-per-day lock: same-day advances return
 *  before this runs, and renders never tick at all. */
function tickVehicleKeepers(state: GameState, now: number): void {
  const fits = state.vehicleFits;
  if (!fits || typeof fits !== "object") return;
  // The keeper's rounds are one visit: the rack (ask/draw), the
  // tanks (keeperFuel, the recovery arc) AND the gun feed
  // (keeperFeed, the camera build) — same cadence, same gates.
  if (fits.buggy?.driverId) { keeperAttend(state, "buggy", now); keeperFuel(state, "buggy", now); keeperFeed(state, "buggy", now); }
  if (fits.ship?.pilotId) { keeperAttend(state, "ship", now); keeperFuel(state, "ship", now); keeperFeed(state, "ship", now); }
}

export type DebriefAction = "take" | "later" | "dismiss" | "check" | "uncheck";

/** The window's buttons, applied server-side. A stale-day action is
 *  refused rather than written into the wrong day (advance() rolls
 *  the record before any handler runs, so a refusal means the
 *  client's day and the server's disagree — the client refreshes). */
export function applyDebriefAction(
  state: GameState,
  action: DebriefAction,
  messageId: string | null,
  now: number,
): { ok: boolean; error?: string } {
  const d = ensureDebrief(state);
  if (d.dayKey !== utcDayKey(now)) {
    return { ok: false, error: "The day has turned. Refresh to see the new day's debrief." };
  }
  switch (action) {
    case "take":
      if (d.takenAt === null) d.takenAt = now;
      d.snoozedAt = null;
      return { ok: true };
    case "later":
      d.snoozedAt = now;
      return { ok: true };
    case "dismiss":
      d.dismissed = true;
      return { ok: true };
    case "check":
    case "uncheck": {
      if (!messageId || !DEBRIEF_MESSAGE_IDS.includes(messageId as DebriefMessageId)) {
        return { ok: false, error: "Unknown debrief message." };
      }
      const has = d.checked.includes(messageId);
      if (action === "check" && !has) d.checked = [...d.checked, messageId];
      if (action === "uncheck" && has) d.checked = d.checked.filter((id) => id !== messageId);
      return { ok: true };
    }
  }
}

// ===========================================================================
// §2 THE DIGEST — the review itself, as structured lines (translation
// keys + params, composed in the player's language at render, exactly
// like comms lines). Built fresh from live state on every render:
// checked ids are stable per day, so a report reviewed in the morning
// stays reviewed even if its lines grow by evening.
// ===========================================================================

export type DebriefMessageId = "oracle" | "helm" | "exploration" | "barracks" | "sanctuary" | "lab" | "beachhead" | "racks" | "logistics";
export const DEBRIEF_MESSAGE_IDS: readonly DebriefMessageId[] = [
  "oracle",
  "helm",
  "exploration",
  "barracks",
  "sanctuary",
  "lab",
  "beachhead",
  "racks",
  "logistics",
];

export interface DebriefLine {
  key: string;
  params?: Record<string, string>;
}

export interface DebriefMessage {
  id: DebriefMessageId;
  /** Who speaks: the world's Oracle, a posted hero, or the desk. */
  speakerKind: "oracle" | "hero" | "desk";
  /** Display name (data, rendered as-is like hero names). */
  speakerName: string;
  /** For a desk message: the i18n key naming THIS desk's station,
   *  when it is not the logistics desk (whose key the window falls
   *  back to). The rack report speaks from the keepers' desk. */
  stationKey?: string;
  /** The field whose Escort speaks (Respond's address), or null:
   *  the Oracle takes no orders here, and Logistics has no post
   *  yet — its message carries no Respond until its Escort exists. */
  field: EscortFieldId | null;
  heroId: string | null;
  lines: DebriefLine[];
}

/** One row of the contribution board, structurally — the digest
 *  never imports the API module (the board is computed server-side
 *  across every colony; the client passes the rows it read through
 *  the existing door, exactly like the population). */
export interface DebriefBoardRow {
  colonyName: string;
  score: number;
  expeditions: number;
  deeds: number;
  codices: number;
  techs: number;
  /** Colony founding timestamp (the board's tiebreak field). */
  foundedAt: number;
}

/** The world's reckoning as the client read it: the top rows, best
 *  first (the board's own order), and the reader's own standing. */
export interface DebriefBoard {
  leaders: DebriefBoardRow[];
  me: { rank: number; colonyName: string; total: number } | null;
}

export interface DebriefDigestOptions {
  now: number;
  /** World population (colonies standing on this world) when the
   *  client could read it from the contribution board; null = the
   *  checkup omits the line rather than inventing a number. */
  population?: number | null;
  /** The contribution board as read through the same door; null /
   *  absent = her readout carries the games lines only — the board
   *  lines are omitted, never invented. */
  board?: DebriefBoard | null;
}

/** The Hall's founding record, injectable so tests can script a
 *  played season — defaults to the very exports the Game Hall
 *  renders (game/competitions.ts). */
export interface HallRecord {
  book: readonly GameRecord[];
  ladder: readonly LadderStanding[];
}

/** Epoch ms of the game day's start, from its key — the reset hour
 *  (monetization's gameDayStartMs), NOT UTC midnight: the debrief's day
 *  is the devotions' day, and its digest windows start when that day
 *  actually turns (Nov 24 2026 fix). */
export function debriefDayStartMs(dayKey: string): number {
  return gameDayStartMs(dayKey);
}

/**
 * THE HALL READOUT — her announcer's pass over the games and the
 * planet's names (owner 2026-10-22; sources and windows are stated
 * in this file's header). Headline depth only: who's ahead, who
 * advanced, what impressed — never play-by-play. Assembled from the
 * Hall's founding record (injectable for tests), the contribution
 * board passed through the digest options, and the deed ledger.
 */
export function hallReadoutLines(
  state: GameState,
  opts: DebriefDigestOptions,
  dayStart: number,
  oracleName: string,
  record: HallRecord = { book: THE_BOOK, ladder: PERSONAL_LADDER },
): DebriefLine[] {
  const lines: DebriefLine[] = [{ key: "debrief.hall.readout", params: { oracle: oracleName } }];

  // THE GAMES — the Hall's own record. The Book's latest entry is
  // the most recent game played; the ladder's first row leads the
  // season. Both empty (today's truth — no engine runs games yet)
  // → the Hall is quiet, in one line, in her register.
  const played = record.book.length > 0;
  const led = record.ladder.length > 0;
  if (played) {
    const latest = record.book[record.book.length - 1];
    lines.push({
      key: "debrief.hall.gameWon",
      params: { winner: latest.winner, game: latest.gameName },
    });
  }
  if (led) {
    lines.push({ key: "debrief.hall.seasonLeader", params: { player: record.ladder[0].player } });
  }
  if (!played && !led) lines.push({ key: "debrief.hall.quiet" });

  // WHO'S AHEAD — the contribution board, present tense (no
  // yesterday-board exists to diff against; the header says so).
  const board = opts.board ?? null;
  if (board && board.leaders.length > 0) {
    const leader = board.leaders[0];
    lines.push({
      key: "debrief.hall.leader",
      params: { name: leader.colonyName, score: String(leader.score) },
    });
    // What the lead is built on — the row's largest composition,
    // in aggregate. All-zero rows say nothing further.
    const parts: Array<[number, string]> = [
      [leader.deeds, "debrief.hall.leadDeeds"],
      [leader.codices, "debrief.hall.leadCodices"],
      [leader.techs, "debrief.hall.leadTechs"],
      [leader.expeditions, "debrief.hall.leadExpeditions"],
    ];
    const [topCount, topKey] = parts.reduce((a, b) => (b[0] > a[0] ? b : a));
    if (topCount > 0) lines.push({ key: topKey, params: { count: String(topCount) } });
    if (board.me && board.me.rank > 1) {
      lines.push({
        key: "debrief.hall.youStand",
        params: { rank: String(board.me.rank), total: String(board.me.total) },
      });
    }
    // NEW COLONIES — risings the board itself shows (its top rows
    // only), founded in the day before or overnight. The reader's
    // own founding is not news to the reader.
    const ownNames = new Set([state.playerName ?? "", board.me?.colonyName ?? ""].filter(Boolean));
    const risen = board.leaders.filter(
      (r) => r.foundedAt >= dayStart - 86_400_000 && r.foundedAt < opts.now && !ownNames.has(r.colonyName),
    );
    for (const r of risen.slice(0, DEBRIEF_CONFIG.maxArrivalLines)) {
      lines.push({ key: "debrief.hall.newColony", params: { name: r.colonyName } });
    }
    if (risen.length > DEBRIEF_CONFIG.maxArrivalLines) {
      lines.push({
        key: "debrief.hall.newColoniesMore",
        params: { count: String(risen.length - DEBRIEF_CONFIG.maxArrivalLines) },
      });
    }
  }

  // IMPRESSIVE PROGRESS, AT HOME — heroes who answered this
  // colony's deeds in the night (the deed ledger's grant entries,
  // the debrief's own window). Only grants that NAME a hero in the
  // roster can be announced; a grant without one stays in the Hall.
  const granted = new Set<string>();
  for (const d of state.heroDeeds ?? []) {
    if (!d.grant || !d.heroId || d.at < dayStart || d.at > opts.now) continue;
    if (!HERO_DEFS.some((h) => h.id === d.heroId)) continue;
    granted.add(d.heroId);
  }
  for (const heroId of [...granted].slice(0, DEBRIEF_CONFIG.maxHeroGrantLines)) {
    lines.push({ key: "debrief.hall.heroEarned", params: { heroId } });
  }
  return lines;
}

function oracleCheckup(state: GameState, opts: DebriefDigestOptions, dayStart: number): DebriefMessage {
  const oracleName = state.race ? (ORACLE_BY_ID[oracleForRace(state.race)]?.name ?? "The Oracle") : "The Oracle";
  const lines: DebriefLine[] = [
    { key: "debrief.oracle.greeting", params: { oracle: oracleName, colony: state.playerName ?? "" } },
  ];
  if (typeof opts.population === "number" && opts.population >= 1) {
    lines.push({ key: "debrief.oracle.population", params: { count: String(opts.population) } });
  }
  const inbound = (state.worldMap?.incomingRaids ?? []).filter((r) => !r.resolved);
  if (inbound.length > 0) {
    lines.push({ key: "debrief.oracle.inbound", params: { count: String(inbound.length) } });
  } else {
    lines.push({ key: "debrief.oracle.noInbound" });
  }
  const heat = Math.max(0, Math.round(state.chorusAttention ?? 0));
  lines.push({
    key: heat >= 66 ? "debrief.oracle.chorusClosing" : heat >= 33 ? "debrief.oracle.chorusRising" : "debrief.oracle.chorusQuiet",
    params: { heat: String(heat) },
  });
  // Her word — the shield verdict, derived from the same two signals
  // (an inbound raid, or the Chorus pressing hard). A derivation,
  // stated as one in the design doc; the threshold is TUNING.
  const shieldUp = inbound.length > 0 || heat >= DEBRIEF_CONFIG.shieldHeat;
  lines.push({ key: shieldUp ? "debrief.oracle.shieldUp" : "debrief.oracle.shieldRest" });
  // The war gets headlines from her, never the detail (owner's
  // scope note): when a raid is actually inbound, she points at
  // the man who holds the details — logistics, on comms.
  if (inbound.length > 0) lines.push({ key: "debrief.oracle.askLogistics" });
  // THE HALL READOUT — hers as well (owner 2026-10-22): the games,
  // who's ahead, who advanced, what impressed.
  lines.push(...hallReadoutLines(state, opts, dayStart, oracleName));
  return { id: "oracle", speakerKind: "oracle", speakerName: oracleName, field: null, heroId: null, lines };
}

function helmReport(state: GameState, dayStart: number, heroId: string, heroName: string): DebriefMessage {
  const lines: DebriefLine[] = [];
  const battles = state.battles ?? [];
  const resolved = battles
    .filter((b) => b.status === "resolved" && (b.result?.endedAt ?? 0) >= dayStart)
    .sort((a, b) => (a.result?.endedAt ?? 0) - (b.result?.endedAt ?? 0));
  for (const b of resolved.slice(0, DEBRIEF_CONFIG.maxBattleLines)) {
    const outcome = b.result?.outcome ?? "standoff";
    lines.push({
      key:
        outcome === "attacker_victory"
          ? "debrief.helm.battleAttacker"
          : outcome === "defender_victory"
            ? "debrief.helm.battleDefender"
            : "debrief.helm.battleStandoff",
      params: { zone: b.zoneName || b.zoneId },
    });
  }
  if (resolved.length > DEBRIEF_CONFIG.maxBattleLines) {
    lines.push({
      key: "debrief.helm.moreBattles",
      params: { count: String(resolved.length - DEBRIEF_CONFIG.maxBattleLines) },
    });
  }
  const active = battles.filter((b) => b.status === "active").length;
  if (active > 0) lines.push({ key: "debrief.helm.stillFighting", params: { count: String(active) } });
  if (lines.length === 0) lines.push({ key: "debrief.helm.quiet" });
  return { id: "helm", speakerKind: "hero", speakerName: heroName, field: "helm", heroId, lines };
}

function explorationReport(state: GameState, dayStart: number, heroId: string, heroName: string): DebriefMessage {
  const lines: DebriefLine[] = [];
  const expeditions = state.expeditions ?? [];
  const home = expeditions.filter(
    (e) => e.status === "complete" && (e.completedAt ?? 0) >= dayStart,
  ).length;
  if (home > 0) lines.push({ key: "debrief.explore.teamsHome", params: { count: String(home) } });
  const studiesDone = (state.studies ?? []).filter(
    (s) => s.status === "complete" && s.startedAt + s.durationMs >= dayStart,
  ).length;
  if (studiesDone > 0) {
    lines.push({ key: "debrief.explore.studyDone", params: { count: String(studiesDone) } });
  }
  const researchDone = (state.researchJobs ?? []).filter(
    (j) => j.status === "complete" && j.startedAt + j.durationMs - (j.timeTokenMs ?? 0) >= dayStart,
  );
  for (const j of researchDone.slice(0, 2)) {
    lines.push({ key: "debrief.explore.researchDone", params: { techId: j.techId } });
  }
  // What it DIDN'T — the work still standing when the day turned.
  const stillOut = expeditions.filter((e) => e.status === "out").length;
  if (stillOut > 0) lines.push({ key: "debrief.explore.teamsOut", params: { count: String(stillOut) } });
  const stillStudying = (state.studies ?? []).filter((s) => s.status === "studying").length;
  if (stillStudying > 0) {
    lines.push({ key: "debrief.explore.stillStudying", params: { count: String(stillStudying) } });
  }
  const stillResearching = (state.researchJobs ?? []).filter((j) => j.status === "researching");
  for (const j of stillResearching.slice(0, 2)) {
    lines.push({ key: "debrief.explore.researching", params: { techId: j.techId } });
  }
  if (lines.length === 0) lines.push({ key: "debrief.explore.quiet" });
  return { id: "exploration", speakerKind: "hero", speakerName: heroName, field: "exploration", heroId, lines };
}

/**
 * The Barracks check-in (merge reconciliation, Oct 22 2026) — what
 * the training arm DID and what it DIDN'T, from real records only:
 * the seasoning delta is the day-roll baseline diff (musters,
 * formations and practice all feed the one locked-in record, and the
 * report says so rather than splitting what the record cannot
 * split); formations made today ARE separable (their records carry
 * createdAt); the muster queue still standing is the didn't. The
 * Dream standing is reported every day — it is the post's headline.
 */
function barracksReport(state: GameState, dayStart: number, heroId: string, heroName: string): DebriefMessage {
  const lines: DebriefLine[] = [];
  const rec = state.debrief as DebriefState | undefined;
  const base = rec?.baselineWatched ? (rec?.barracksBaseline ?? null) : null;
  if (base && base.holderId === heroId) {
    const gained = currentTrainXp(state) - base.trainXp;
    if (gained > 0) lines.push({ key: "debrief.barracks.seasoned", params: { xp: String(gained) } });
  }
  const formations = (state.formations?.formations ?? []).filter((f) => f.createdAt >= dayStart).length;
  if (formations > 0) {
    lines.push({ key: "debrief.barracks.formations", params: { count: String(formations) } });
  }
  const xp = currentTrainXp(state);
  if (barracksDreamReady(state)) {
    lines.push({ key: "debrief.barracks.dreamReady" });
  } else {
    lines.push({
      key: "debrief.barracks.dreamProgress",
      params: {
        xp: String(Math.round(xp)),
        bar: String(BARRACKS_DREAM_XP),
        remaining: String(Math.max(0, BARRACKS_DREAM_XP - Math.round(xp))),
      },
    });
  }
  const queue = state.troops?.home.musterQueue ?? [];
  if (queue.length > 0) {
    lines.push({
      key: "debrief.barracks.stillTraining",
      params: {
        orders: String(queue.length),
        troops: String(queue.reduce((a, o) => a + o.count, 0)),
      },
    });
  }
  return { id: "barracks", speakerKind: "hero", speakerName: heroName, field: "barracks", heroId, lines };
}

/**
 * The Sanctuary check-in (Sanctuary merge, Oct 22 2026) — what the
 * house DID and what stands under its roof, from real records only:
 * the healed-overnight count is the house's own lifetime tally
 * diffed against the day-roll baseline (claimed only when a watched
 * night passed); the keeper's seasoning follows the Barracks
 * honesty rule — only when the same keeper held at the roll and
 * still holds; studies finished are the research standing's rise
 * against the baseline; still-under-the-roof is present tense, like
 * the Barracks' still-training queue.
 */
function sanctuaryReport(state: GameState, heroId: string, heroName: string): DebriefMessage {
  const lines: DebriefLine[] = [];
  const rec = state.debrief as DebriefState | undefined;
  const base = rec?.baselineWatched ? (rec?.sanctuaryBaseline ?? null) : null;
  const house = sanctuaryRecord(state);
  if (base) {
    const healed = house.healedTotal - base.healedTotal;
    if (healed > 0) lines.push({ key: "debrief.sanctuary.healed", params: { count: String(healed) } });
    if (base.holderId === heroId) {
      const gained = currentKeeperXp(state) - base.keeperXp;
      if (gained > 0) lines.push({ key: "debrief.sanctuary.seasoned", params: { xp: String(gained) } });
    }
    for (const lineId of Object.keys(house.research) as SanctuaryLineId[]) {
      const before = base.research[lineId] ?? 0;
      const after = house.research[lineId] ?? 0;
      if (after > before) {
        lines.push({ key: "debrief.sanctuary.studyDone", params: { lineId, level: String(after) } });
      }
    }
  }
  const inside = patientsIn(house);
  if (inside > 0) {
    lines.push({
      key: "debrief.sanctuary.stillHealing",
      params: { count: String(inside), free: String(Math.max(0, sanctuaryCapacity(state) - inside)) },
    });
  }
  if (lines.length === 0) lines.push({ key: "debrief.sanctuary.quiet" });
  return { id: "sanctuary", speakerKind: "hero", speakerName: heroName, field: "sanctuary", heroId, lines };
}

/**
 * The Lab check-in (fifth field, owner Oct 23 2026) — what the house
 * DID and what still stands on its benches, from real records only,
 * in the Exploration report's own honesty pattern: studies and
 * research finished since the day turned are the did; studies and
 * research still running are the didn't. No baseline machinery and
 * no seasoning claim — the post carries no locked-in track of its
 * own until the owner rules one.
 */
function labReport(state: GameState, dayStart: number, heroId: string, heroName: string): DebriefMessage {
  const lines: DebriefLine[] = [];
  const studiesDone = (state.studies ?? []).filter(
    (s) => s.status === "complete" && s.startedAt + s.durationMs >= dayStart,
  ).length;
  if (studiesDone > 0) {
    lines.push({ key: "debrief.lab.studyDone", params: { count: String(studiesDone) } });
  }
  const researchDone = (state.researchJobs ?? []).filter(
    (j) => j.status === "complete" && j.startedAt + j.durationMs - (j.timeTokenMs ?? 0) >= dayStart,
  );
  for (const j of researchDone.slice(0, 2)) {
    lines.push({ key: "debrief.lab.researchDone", params: { techId: j.techId } });
  }
  const stillStudying = (state.studies ?? []).filter((s) => s.status === "studying").length;
  if (stillStudying > 0) {
    lines.push({ key: "debrief.lab.stillStudying", params: { count: String(stillStudying) } });
  }
  const stillResearching = (state.researchJobs ?? []).filter((j) => j.status === "researching");
  for (const j of stillResearching.slice(0, 2)) {
    lines.push({ key: "debrief.lab.researching", params: { techId: j.techId } });
  }
  if (lines.length === 0) lines.push({ key: "debrief.lab.quiet" });
  return { id: "lab", speakerKind: "hero", speakerName: heroName, field: "lab", heroId, lines };
}

/**
 * The Beachhead check-in (sixth field, owner Oct 23 2026) — the
 * commander's morning report from real front state: bunkers taken
 * since the day-roll baseline are the did (claimed only when the
 * baseline was watched, the logistics desk's own honesty rule —
 * countBunkers diffs the same record), the bunkers held and the
 * columns still on the road are the standing. A front with nothing
 * held and nothing marching reads its quiet.
 */
function beachheadReport(state: GameState, heroId: string, heroName: string): DebriefMessage {
  const lines: DebriefLine[] = [];
  const now = countBunkers(state);
  const rec = state.debrief as DebriefState | undefined;
  const base = rec?.baselineWatched ? (rec?.baseline ?? null) : null;
  if (base) {
    const gained = now.own - base.own;
    if (gained > 0) lines.push({ key: "debrief.beachhead.gained", params: { count: String(gained) } });
  }
  if (now.own > 0) {
    lines.push({ key: "debrief.beachhead.held", params: { count: String(now.own) } });
  }
  const ownId = state.gameId ?? "";
  let marching = 0;
  if (ownId !== "") {
    for (const bh of state.beachheads ?? []) {
      for (const c of bh.columns ?? []) {
        if (c.owner?.colonyId === ownId) marching += 1;
      }
    }
  }
  if (marching > 0) {
    lines.push({ key: "debrief.beachhead.marching", params: { count: String(marching) } });
  }
  if (lines.length === 0) lines.push({ key: "debrief.beachhead.quiet" });
  return { id: "beachhead", speakerKind: "hero", speakerName: heroName, field: "beachhead", heroId, lines };
}

// ===========================================================================
// THE RACK REPORT — the Appointed Keepers' ledger (vehicle loadouts,
// owner Nov 6 2026). Rendered from the loadout module's own daily
// read (dailyRackReport) — never recomputed here: the status, the
// NEED / HAVE / SHORT lines and the ask count are the module's
// numbers, spelled out one fact per line. The day's keeper events
// (his asks, his draw) come from the module's own keeperLog,
// windowed to [day start, now) like every other overnight claim in
// this digest.
//
// A machine speaks only when she is IN SERVICE — the player has
// entered her into the loadout system (a keeper seated, a gun
// fitted, plate laid, gear racked, a duty set, a preset saved, or
// the keeper's own paper trail stands). A colony that never touched
// the machines gets no rack section at all — no report, no
// placeholder: the same law as an unposted Escort field.
// ===========================================================================

function machineInService(state: GameState, r: RackReadiness): boolean {
  const fits = state.vehicleFits;
  if (!fits || typeof fits !== "object") return false;
  const fit = fits[r.vehicle];
  if (!fit || typeof fit !== "object") return false;
  return (
    r.keeperId !== null ||
    r.asks > 0 ||
    fit.gunKind !== null ||
    fit.tier > 0 ||
    (Array.isArray(fit.rack) && fit.rack.length > 0) ||
    fit.hazardDuty !== null ||
    (fit.presets != null && typeof fit.presets === "object" && Object.keys(fit.presets).length > 0) ||
    (Array.isArray(fits.keeperLog) && fits.keeperLog.some((e) => e.vehicle === r.vehicle))
  );
}

function racksReport(state: GameState, dayStart: number): DebriefMessage | null {
  // The module's read first: it sanitizes the fit record the
  // in-service test and the keeper's paper trail are read from.
  const report = dailyRackReport(state);
  const fits = state.vehicleFits;
  const lines: DebriefLine[] = [];
  // A keeper's name is data, like a speakerName: the roster the fit
  // window seats from — the hero candidates, then the Leaders.
  const keeperName = (id: string): string => {
    const cand = escortCandidates(state).find((c) => c.id === id);
    if (cand) return cand.name;
    const leader = (state.leaders ?? []).find((l) => l.id === id);
    return leader ? leader.name : id;
  };
  for (const r of report) {
    if (!machineInService(state, r)) continue;
    lines.push({
      key: r.status === "racked" ? "debrief.racks.racked" : "debrief.racks.missing",
      params: { vehicleId: r.vehicle },
    });
    for (const l of r.missing) {
      lines.push({
        key: "debrief.racks.line",
        params: { item: l.label, need: String(l.need), have: String(l.have), short: String(l.short) },
      });
    }
    if (r.keeperId) {
      lines.push({ key: "debrief.racks.keeper", params: { keeper: keeperName(r.keeperId) } });
      if (r.asks > 0) lines.push({ key: "vehicle.keeperAsks", params: { n: String(r.asks) } });
    } else {
      lines.push({ key: "vehicle.keeperNone" });
    }
    const log = Array.isArray(fits?.keeperLog) ? fits.keeperLog : [];
    for (const e of log) {
      if (e.vehicle !== r.vehicle || e.at < dayStart || !e.heroId) continue;
      if (e.stage === "ask") {
        lines.push({
          key: "debrief.racks.asked",
          params: { keeper: keeperName(e.heroId), ask: String(e.askNumber ?? 1) },
        });
      } else if (e.stage === "fuel") {
        const items = (e.items ?? [])
          .map((d) => `${d.qty} × ${d.id === "gas" ? "fuel pack" : d.id === "battery" ? "battery cell" : d.id}`)
          .join(", ");
        if (items) lines.push({ key: "debrief.racks.fueled", params: { keeper: keeperName(e.heroId), items } });
      } else {
        const items = (e.items ?? [])
          .map((d) => `${d.qty} × ${RACK_RESOURCE_LABELS[d.id as keyof typeof RACK_RESOURCE_LABELS] ?? d.id}`)
          .join(", ");
        if (items) lines.push({ key: "debrief.racks.drew", params: { keeper: keeperName(e.heroId), items } });
      }
    }
  }
  if (lines.length === 0) return null;
  return {
    id: "racks",
    speakerKind: "desk",
    speakerName: "",
    stationKey: "debrief.racks.station",
    field: null,
    heroId: null,
    lines,
  };
}

function logisticsReport(state: GameState): DebriefMessage {
  const lines: DebriefLine[] = [];
  const now = countBunkers(state);
  const total = now.own + now.chorus + now.other + now.empty;
  if (total > 0) {
    lines.push({
      key: "debrief.logi.standing",
      params: {
        own: String(now.own),
        chorus: String(now.chorus),
        other: String(now.other),
        empty: String(now.empty),
      },
    });
    // Overnight movement — only against a baseline that watched a
    // real night pass (the header's honesty rule). The baseline is
    // the front as the day began; at the commander's first arrival
    // the diff IS the night. (If he reopens the review later in the
    // day the same diff honestly reads "since the day began".)
    const rec = state.debrief as DebriefState | undefined;
    const base = rec?.baselineWatched ? (rec?.baseline ?? null) : null;
    if (base) {
      const claimed = Math.max(0, now.own - base.own);
      const lost = Math.max(0, base.own - now.own);
      if (claimed > 0) lines.push({ key: "debrief.logi.claimed", params: { count: String(claimed) } });
      if (lost > 0) lines.push({ key: "debrief.logi.lost", params: { count: String(lost) } });
      if (claimed === 0 && lost === 0) lines.push({ key: "debrief.logi.held" });
    }
    // The present fight — conversions are live facts.
    const ownId = state.gameId ?? "";
    let losing = 0;
    let pressing = 0;
    for (const bh of state.beachheads ?? []) {
      for (const b of bh.bunkers ?? []) {
        if (!b.conversion) continue;
        if (b.conversion.by.colonyId === ownId) pressing += 1;
        else if (b.controller?.colonyId === ownId) losing += 1;
      }
    }
    if (losing > 0) lines.push({ key: "debrief.logi.losing", params: { count: String(losing) } });
    if (pressing > 0) lines.push({ key: "debrief.logi.pressing", params: { count: String(pressing) } });
  } else {
    lines.push({ key: "debrief.logi.noFront" });
  }
  return { id: "logistics", speakerKind: "desk", speakerName: "", field: null, heroId: null, lines };
}

/**
 * THE DIGEST — the Oracle's checkup, then each posted Escort's
 * check-in, then the keepers' rack report (only when a machine is
 * in service), then the logistics desk. Unposted fields do not
 * appear.
 */
export function buildDebriefDigest(state: GameState, opts: DebriefDigestOptions): DebriefMessage[] {
  if (!state.race) return [];
  const dayKey = (state.debrief as DebriefState | undefined)?.dayKey || utcDayKey(opts.now);
  const dayStart = debriefDayStartMs(dayKey);
  const out: DebriefMessage[] = [oracleCheckup(state, opts, dayStart)];
  const nameById = new Map(escortCandidates(state).map((c) => [c.id, c.name]));
  for (const field of ESCORT_FIELDS) {
    const heroId = assignedEscortId(state, field);
    if (!heroId) continue; // no man posted — no report, no placeholder
    const heroName = nameById.get(heroId);
    if (!heroName) continue; // the post outlived the hero (fallen)
    out.push(
      field === "helm"
        ? helmReport(state, dayStart, heroId, heroName)
        : field === "barracks"
          ? barracksReport(state, dayStart, heroId, heroName)
          : field === "sanctuary"
            ? sanctuaryReport(state, heroId, heroName)
            : field === "lab"
              ? labReport(state, dayStart, heroId, heroName)
              : field === "beachhead"
                ? beachheadReport(state, heroId, heroName)
                : explorationReport(state, dayStart, heroId, heroName),
    );
  }
  const racks = racksReport(state, dayStart);
  if (racks) out.push(racks);
  out.push(logisticsReport(state));
  return out;
}

// ===========================================================================
// §3 THE OFFER DECISION — pure, so the store and the tests judge the
// same facts. The component feeds it the record, the digest's check
// state, and the client's inactivity measure.
// ===========================================================================

export type DebriefPhase = "hidden" | "offer" | "review";

export interface DebriefOfferInput {
  /** state.daily.dayKey === record dayKey (the server has rolled). */
  dayMatches: boolean;
  dismissed: boolean;
  /** Get debriefed was pressed today (record.takenAt set). */
  taken: boolean;
  /** Later was pressed and not yet answered by a take. */
  snoozed: boolean;
  /** Every message in today's digest is checked off. */
  complete: boolean;
  /** Milliseconds since the client's last meaningful interaction. */
  idleMs: number;
  /** The owner's 30 minutes (debrief-store owns the number). */
  idleThresholdMs: number;
  /** THE DOOR (door spec D3) + THE BEGINNING RULE (owner, Nov 2 2026):
   *  the offer waits until the door's tutorial is FINISHED — the window
   *  passes tutorial ui-store's debriefUnlocked() (guided battle act
   *  complete, no second-session escape). False suppresses the offer for
   *  now — never for the day. */
  doorDone: boolean;
}

/**
 * Should the window stand offered right now? The rules, in order:
 * a wrong day, a dismissal, or a completed review hides it for the
 * day. A fresh day (never taken, never snoozed) offers at once —
 * first arrival. Anything answered (taken then closed mid-review,
 * or snoozed) re-offers ONLY across the inactivity threshold.
 */
export function debriefShouldOffer(i: DebriefOfferInput): boolean {
  if (!i.doorDone) return false;
  if (!i.dayMatches || i.dismissed || i.complete) return false;
  if (!i.taken && !i.snoozed) return true;
  return i.idleMs >= i.idleThresholdMs;
}
