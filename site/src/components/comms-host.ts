// comms-host.ts — the comms host a colony hands its battle views
// (owner 2026-10-22): a fresh snapshot of the colony state comms may
// answer from (rebuilt every render — the parents re-render on every
// act), plus the REAL doors comms executions fire through: the Lab's
// beginResearch, the Cradle's time-token speed-up, the Troops page's
// muster, and (Sanctuary merge, Oct 22 2026) the Sanctuary page's
// admission — exactly as those surfaces' own buttons call them. No
// token or no action door = no host = comms runs on the empty
// snapshot (channel + hails still honest; field orders explain they
// can't start from here).

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { GameState } from "../game/types";
import { admitSanctuaryPatientsFn, applyTimeTokenFn, beginResearchFn, musterTroopsFn } from "../game/api";
import {
  buildCommsSnapshot,
  EMPTY_COMMS_SNAPSHOT,
  routeCommsLine,
  routeCommsOverhear,
  routeCommsUnheard,
  type CommsCtx,
  type CommsHost,
  type CommsRouteResult,
} from "../game/comms";
import {
  closeCommsChannel,
  commsChannelServerSnapshot,
  commsChannelSnapshot,
  commsSecondsLeft,
  openCommsChannel,
  pushCommsLine,
  setCommsPending,
  subscribeComms,
  touchCommsChannel,
} from "../game/comms-store";
import { translate } from "../game/i18n/translate";
import { sound } from "../game/sound";
import type { LiveBattleRef } from "../game/war/comms-router";
import { answerPendingQuestion } from "../game/war/comms-router-store";
import { routeDeskOrderLine } from "./comms-router-host";
import { escortHelmView } from "../game/escort";
import { sceneUISnapshot } from "../game/war/battle-scene-ui-store";
import { isAdjutantId } from "../game/adjutant";
import { savedCrewAssignment } from "../game/crew-seats";
import { ESCORT_FIELDS } from "../game/escort";
import { loadCommandBook } from "../game/war/command-book";
import { referenceRoster } from "../game/war/comms-router";
import {
  routeNetAnswer,
  type NetFacts,
  type NetPending,
} from "../game/war/answering-net";
import { buildSnapVocab, type SnapVocab } from "../game/war/voice-snap";

export type Act = (fn: () => Promise<unknown>, label: string) => void;

export function buildCommsHost(
  state: GameState,
  token: string | undefined,
  onAction: Act | undefined,
): CommsHost | null {
  if (!token || !onAction) return null;
  return {
    snapshot: buildCommsSnapshot(state, { research: true, rush: true, train: true, heal: true }),
    netFacts: buildNetFacts(state),
    doors: {
      beginResearch: (techId, leaderId) =>
        onAction(() => beginResearchFn({ data: { token, techId, leaderId } }), "research"),
      rushResearch: (jobId, sizeId) =>
        onAction(
          () =>
            applyTimeTokenFn({
              data: { token, sizeId, requestId: crypto.randomUUID(), kind: "research", id: jobId },
            }),
          "success",
        ),
      // The Barracks field's train orders fire the muster door — the
      // same server function the Troops page's muster button calls.
      trainTroops: (order) =>
        onAction(
          () => musterTroopsFn({ data: { token, type: order.kind, count: order.count, tier: order.tier } }),
          "success",
        ),
      // The Sanctuary field's admissions fire the Sanctuary page's
      // own admission door — the same server function (Sanctuary
      // merge, Oct 22 2026).
      admitPatients: (order) =>
        onAction(
          () => admitSanctuaryPatientsFn({ data: { token, cohortId: order.cohortId, count: order.count } }),
          "success",
        ),
    },
  };
}

// ===========================================================================
// THE SHARED EXCHANGE — one context builder, one result applier, one
// send path, so the battle console, the debrief strip and the floating
// comms window all drive the SAME engine (game/comms.ts) the SAME way.
// The grammar is never forked: a surface differs only in what stands
// behind an unclaimed line (the battle lane in BattleScene; nothing at
// the desk) and in its helm facts.
// ===========================================================================

/** The router's context for one exchange: the host's fresh snapshot
 *  (or the honest empty one), the channel's standing pending, and the
 *  surface's helm facts. */
export function makeCommsCtx(lang: string, host: CommsHost | null, helm: CommsCtx["helm"]): CommsCtx {
  return {
    lang,
    snap: host?.snapshot ?? EMPTY_COMMS_SNAPSHOT,
    pending: commsChannelSnapshot().pending,
    channelOpen: commsChannelSnapshot().open,
    now: Date.now(),
    helm,
  };
}

/** The helm facts away from a live battle: the battle view's standing
 *  manual flag and the posted helm Escort, read from state. */
export function deskHelm(state: GameState): CommsCtx["helm"] {
  return { manual: sceneUISnapshot().manual, escortName: escortHelmView(state)?.name ?? null };
}

/** Apply one routed result: pending, channel open/close, the spoken
 *  lines onto the channel rail (translated), the REAL doors for any
 *  execution, and the ten-second ear refreshed by a handled exchange.
 *  Returns whether comms handled the line. */
export function applyCommsResult(
  lang: string,
  host: CommsHost | null,
  r: CommsRouteResult,
  onHandled?: () => void,
): boolean {
  if (r.pending !== undefined) setCommsPending(r.pending);
  if (r.channel === "open") openCommsChannel();
  if (r.channel === "close") closeCommsChannel();
  for (const line of r.lines) {
    pushCommsLine(line.speaker, translate(lang, line.key, line.params), line.heard);
  }
  if (r.execute && host) {
    for (const ex of r.execute) {
      if (ex.type === "advance") host.doors.beginResearch?.(ex.techId, ex.leaderId);
      else if (ex.type === "train") host.doors.trainTroops?.(ex);
      else if (ex.type === "admit") host.doors.admitPatients?.(ex);
      else for (const size of ex.sizes) host.doors.rushResearch?.(ex.jobId, size);
    }
  }
  if (r.handled) {
    if (commsChannelSnapshot().open) touchCommsChannel();
    else if (r.channel !== "close") openCommsChannel();
    onHandled?.();
  }
  return r.handled;
}

// ===========================================================================
// THE ANSWERING NET (owner's live reports, Nov 13 2026) — the facts
// every surface builds the same way, the net's standing clarification,
// and the snap vocabulary. The decisions live in game/war/
// answering-net.ts and game/war/voice-snap.ts (pure); this is their
// host seam, shared by the desk chain below, the battle console, and
// the ground radio so no surface forks the net.
// ===========================================================================

/** The answering party's facts from live state: the per-planet
 *  adjutant (net control), who sits at each crew station, and the
 *  squads this surface can hail. `squads` defaults to the reference
 *  roster; a battle hands its live roster. */
export function buildNetFacts(state: GameState, squads?: { name: string }[]): NetFacts {
  const heroes = [...(state.prologue?.heroes ?? []), ...(state.earnedHeroes ?? [])];
  const nameOf = (id: string | null | undefined): string | null =>
    id ? (heroes.find((h) => h.id === id)?.name ?? null) : null;
  const adjUnit = heroes.find((h) => isAdjutantId(h.id)) ?? null;
  const ship = savedCrewAssignment(state, "ship");
  const buggy = savedCrewAssignment(state, "buggy");
  return {
    adjutant: adjUnit ? { id: adjUnit.id, name: adjUnit.name } : null,
    seats: {
      pilot: nameOf(ship.pilot),
      engineer: nameOf(ship.engineer),
      gunner: nameOf(ship.gunner),
      logistics: nameOf(ship.logistics),
      driver: nameOf(buggy.driver),
    },
    squads: squads ?? referenceRoster().map((s) => ({ name: s.name })),
    heroNames: heroes.map((h) => h.name),
  };
}

/** The snap vocabulary from facts a surface already holds (the
 *  battle scene's facts may come from its comms host): his book, his
 *  heroes, the adjutant, the stations, the fields, his squads. */
export function snapVocabFromFacts(facts: NetFacts, lang: string): SnapVocab {
  return buildSnapVocab({
    bookPhrases: loadCommandBook().commands.map((c) => c.phrase),
    heroNames: facts.heroNames,
    adjutantName: facts.adjutant?.name ?? null,
    stationWords: ["pilot", "engineer", "engineering", "gunner", "gunnery", "logistics", "driver"],
    fieldWords: ESCORT_FIELDS.map((f) =>
      translate(lang, `escort.field.${f}`).replace(/^the\s+/i, ""),
    ),
    squadNames: facts.squads.map((s) => s.name),
  });
}

/** The closed vocabulary the command ear snaps against (Job 1B):
 *  his own command book, his hero names, the adjutant's name, the
 *  station words, the escort fields, his squads. */
export function buildSnapVocabFor(state: GameState, lang: string): SnapVocab {
  return snapVocabFromFacts(buildNetFacts(state), lang);
}

/** The net's standing clarification (one at a time, session-scoped,
 *  like the router's question). Hosts thread it through
 *  routeNetAnswer; the value moves only through applyNetResult. */
let netPending: NetPending | null = null;

export function currentNetPending(): NetPending | null {
  return netPending;
}

/** Test seam: clear the net's standing clarification. */
export function resetNetPending(): void {
  netPending = null;
}

/** Run one line through the answering party and land a handled
 *  result on the rail exactly like a comms result (speaker lines,
 *  channel touch, the caller's chirp). Returns whether the net
 *  claimed the line. */
export function applyNetLine(
  lang: string,
  host: CommsHost | null,
  facts: NetFacts,
  text: string,
  onHandled?: () => void,
): boolean {
  const r = routeNetAnswer(text, facts, lang, netPending);
  if (r.netPending !== undefined) netPending = r.netPending;
  if (!r.handled) return false;
  return applyCommsResult(lang, host, r, onHandled);
}

/** The can't-parse rotation cursor (CALL AND VERIFY, owner
 *  2026-10-23): advances on every acknowledgment so the channel
 *  never answers two dead lines with the same words twice in a row. */
let unheardCursor = 0;

/** A full desk exchange: comms claims the line first; unclaimed, the
 *  fields get their overhear chance; still unclaimed, CALL AND
 *  VERIFY's last step answers — a spoken acknowledgment from the
 *  rotating pool (comms.unheard.*), honest that nothing was
 *  understood, instead of the old silent "not heard" mark. No battle
 *  lane stands behind this path — a squad order with no battle to
 *  land on fails closed. Returns whether the line was handled. */
export function sendCommsLine(
  lang: string,
  host: CommsHost | null,
  helm: CommsCtx["helm"],
  text: string,
  routerBattles?: LiveBattleRef[],
  netFacts?: NetFacts,
): boolean {
  // THE ROUTER'S FAST LANE (owner doctrine, Nov 11–12 2026): a
  // standing question's answer outranks every other reading of the
  // line — the unit that asked is waiting on this word, and a bare
  // "yes" meant for it must never be re-read as a field order. A
  // line that does not answer the question falls through untouched
  // (and a "yes" with no question standing is never claimed here).
  if (answerPendingQuestion(text, lang)) return true;
  // THE ANSWERING NET (Nov 13 2026): hails the channel never owned —
  // the adjutant by name, a crew station by position, a squad by
  // name — are answered by their party BEFORE the channel reads the
  // line (the channel would otherwise claim an adjutant hail with
  // the generic "I hold no post"). The caller hands the facts built
  // from live state; without them the net honestly stands down and
  // the standing chain answers as before.
  if (netFacts && applyNetLine(lang, host, netFacts, text)) return true;
  const first = routeCommsLine(text, makeCommsCtx(lang, host, helm));
  if (applyCommsResult(lang, host, first)) return true;
  const second = routeCommsOverhear(text, makeCommsCtx(lang, host, helm));
  if (applyCommsResult(lang, host, second)) return true;
  // THE ROUTER'S ORDER LANE: a squad order the fields could not
  // claim is routed across the player's live battles — questioned
  // back, delivered to its field, stood for it, or answered with
  // the plain "no field" — before it may die as unheard.
  if (routerBattles && routeDeskOrderLine(lang, text, routerBattles)) return true;
  const ack = routeCommsUnheard(makeCommsCtx(lang, host, helm), unheardCursor);
  unheardCursor += 1;
  if (applyCommsResult(lang, host, ack)) return true;
  pushCommsLine(null, translate(lang, "voice.notHeard"), false);
  return false;
}

/** The channel as a hook: the store snapshot plus the honest countdown,
 *  ticking while the ear stands open. */
export function useCommsChannel() {
  const comms = useSyncExternalStore(subscribeComms, commsChannelSnapshot, commsChannelServerSnapshot);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!comms.open) return;
    const id = setInterval(() => setTick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [comms.open]);
  return { comms, seconds: commsSecondsLeft(comms) };
}

/** The spoken form of an answer — RECEIPT LENGTH (owner, Nov 13
 *  2026: "answers stay receipt-length… that length is itself part of
 *  the break"). The TEXT rail always carries the whole answer; the
 *  VOICE carries the receipt: the first sentence, capped — a hail
 *  answer is a callsign and a go-ahead, an order answer is its
 *  receipt line, and a long status read stays readable, not spoken
 *  at length over the net. Pencil cap: 120 chars ≈ 8 s at device
 *  pace is still too long — 90 chars is a receipt. */
export const SPOKEN_RECEIPT_MAX_CHARS = 90;

export function spokenAnswerReceipt(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= SPOKEN_RECEIPT_MAX_CHARS) return flat;
  const firstSentence = flat.split(/(?<=[.!?])\s+/)[0] ?? flat;
  if (firstSentence.length <= SPOKEN_RECEIPT_MAX_CHARS) return firstSentence;
  const cut = firstSentence.slice(0, SPOKEN_RECEIPT_MAX_CHARS);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

/** Is a net answer speaking right now? The mic's listening window
 *  reads this: ANSWER TIME IS NEVER CHARGED (owner, Nov 13 2026) —
 *  his 20 s clock does not run while the net talks. Set by the
 *  spoken-answers hook from the synth's own speaking state. */
let answerSpeaking = false;
export function netAnswerSpeaking(): boolean {
  return answerSpeaking;
}

/** BARGE-IN (owner, Nov 13 2026): the player keys the mic and talks
 *  straight over an answer — his voice cuts the answer off instantly.
 *  The mic hook calls this the moment a transmission starts; the
 *  transmission has priority over the net's playback (the audio
 *  priority law, applied to the answer path). */
export function cancelSpokenAnswers(): void {
  answerSpeaking = false;
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* no synth on this device — nothing was speaking */
  }
}

/** Spoken answers (voice phase 2): until the owner records each hero's
 *  lines (design/voice-casting-sheet.md), an Escort's answer rides
 *  device TTS in the player's language — device-default voice
 *  (TUNING). The TEXT line always shows regardless (mute law: each
 *  channel complete alone), and a muted game never speaks. Shared by
 *  the battle console and the floating comms window.
 *
 *  Nov 13 2026 (the answering net): the spoken form is the RECEIPT
 *  (spokenAnswerReceipt), the speaking state is published so the
 *  mic's window never charges answer time, and keying the mic
 *  cancels speech instantly via cancelSpokenAnswers (barge-in). */
export function useSpokenCommsAnswers(lang: string): void {
  const comms = useSyncExternalStore(subscribeComms, commsChannelSnapshot, commsChannelServerSnapshot);
  const lastSpokenRef = useRef<number | null>(null);
  useEffect(() => {
    const newest = comms.lines[0];
    if (!newest) return;
    if (lastSpokenRef.current === null) {
      lastSpokenRef.current = newest.id;
      return;
    }
    if (newest.id <= lastSpokenRef.current) return;
    lastSpokenRef.current = newest.id;
    if (!newest.heard || !newest.speaker) return;
    if (sound.muted) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(spokenAnswerReceipt(newest.text));
      u.lang = lang;
      u.onstart = () => {
        answerSpeaking = true;
      };
      u.onend = () => {
        answerSpeaking = false;
      };
      u.onerror = () => {
        answerSpeaking = false;
      };
      answerSpeaking = true; // speak() is queued — the clock pauses from the call
      synth.speak(u);
    } catch {
      answerSpeaking = false;
      /* TTS is dressing; the text rail already landed the answer */
    }
  }, [comms.lines, lang]);
}
