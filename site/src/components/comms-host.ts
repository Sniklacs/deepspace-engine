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

export type Act = (fn: () => Promise<unknown>, label: string) => void;

export function buildCommsHost(
  state: GameState,
  token: string | undefined,
  onAction: Act | undefined,
): CommsHost | null {
  if (!token || !onAction) return null;
  return {
    snapshot: buildCommsSnapshot(state, { research: true, rush: true, train: true, heal: true }),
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
): boolean {
  // THE ROUTER'S FAST LANE (owner doctrine, Nov 11–12 2026): a
  // standing question's answer outranks every other reading of the
  // line — the unit that asked is waiting on this word, and a bare
  // "yes" meant for it must never be re-read as a field order. A
  // line that does not answer the question falls through untouched
  // (and a "yes" with no question standing is never claimed here).
  if (answerPendingQuestion(text, lang)) return true;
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

/** Spoken answers (voice phase 2): until the owner records each hero's
 *  lines (design/voice-casting-sheet.md), an Escort's answer rides
 *  device TTS in the player's language — device-default voice
 *  (TUNING). The TEXT line always shows regardless (mute law: each
 *  channel complete alone), and a muted game never speaks. Shared by
 *  the battle console and the floating comms window. */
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
      const u = new SpeechSynthesisUtterance(newest.text);
      u.lang = lang;
      synth.speak(u);
    } catch {
      /* TTS is dressing; the text rail already landed the answer */
    }
  }, [comms.lines, lang]);
}
