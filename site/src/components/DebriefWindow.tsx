// DebriefWindow — THE DAILY DEBRIEF (owner 2026-10-22).
//
// The Oracle's morning reading is the benchmark that births the day;
// on a player's first arrival in a new day this window rises over the
// scene (Window Law — it floats, the scene never moves for it) with
// the owner's three doors:
//
//   "Get debriefed"                     → the review
//   "Later"                             → the snooze: it returns ONLY
//                                         after 30 minutes of
//                                         inactivity (debrief-store)
//   "No debrief — I'll walk the halls   → dismissed for the day
//    myself"                              (the micromanagers' door)
//
// The review, in order: the Oracle's planetary checkup — closing
// with HER HALL READOUT (owner 2026-10-22: the games, who's ahead
// on the planet, who rose in the night, at headline depth; the war
// itself she only touches, pointing at logistics on comms) — then
// each posted Escort's check-in (what his field did and didn't —
// game/debrief.ts builds it from derivable state only), and the
// logistics desk's front report. Each message carries its CHECK MARK (persisted
// server-side — a checked message stays checked within the day) and,
// for a posted Escort, a RESPOND button: comms opens addressed to
// that hero, his hail answer lands on the channel rail, and the
// typed lane below it carries new orders for the day through the
// same comms router and real doors the battle view uses
// (components/comms-host.ts). The strip is text-first by design:
// VoiceConsole owns the spoken lane in battle; a second speaking
// surface would double-speak over it.
//
// Re-summon doors, stated plainly: the window re-offers itself under
// the Later rule (30 idle minutes), and while today's debrief stands
// incomplete a 📋 chip (bottom-right, ≥44px) summons it by hand.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSheetMobility } from "./use-sheet-mobility";
import type { PanelRect } from "../game/windows/sheet-mobility";
import type { GameState } from "../game/types";
import {
  buildDebriefDigest,
  debriefShouldOffer,
  type DebriefBoard,
  type DebriefLine,
  type DebriefMessage,
} from "../game/debrief";
import { HERO_DEFS, heroText } from "../game/heroes-data";
import { debriefUnlocked, setDebriefStanding, useTutorial } from "../game/tutorial/ui-store";
import { debriefActFn, getContributionFn } from "../game/api";
import {
  DEBRIEF_UI_CONFIG,
  debriefIdleMs,
  debriefIdleThresholdMs,
  noteDebriefActivity,
  startDebriefActivityTracking,
} from "../game/debrief-store";
import { useControlSurfaceActive } from "../game/windows/float-yield";
import {
  closeCommsChannel,
  commsChannelServerSnapshot,
  commsChannelSnapshot,
  commsSecondsLeft,
  openCommsChannel,
  subscribeComms,
} from "../game/comms-store";
import {
  routeCommsLine,
  type CommsCtx,
  type CommsRouteResult,
} from "../game/comms";
import { applyCommsResult, buildCommsHost, buildNetFacts, deskHelm, makeCommsCtx, sendCommsLine } from "./comms-host";
import { buildRoutableBattles } from "../game/war/comms-router";
import { publishRoutableBattles } from "../game/war/comms-router-store";
import { RouterQuestionChips } from "./RouterQuestionChips";
import { TECH_TREE, techText } from "../game/research";
import { sound } from "../game/sound";
import { useLang, useT } from "./i18n/I18n";

type Act = (fn: () => Promise<unknown>, label: string) => void;

interface Props {
  state: GameState;
  token: string;
  onAction: Act;
}

const KIND_ICON: Record<DebriefMessage["speakerKind"], string> = {
  oracle: "🔮",
  hero: "🛡️",
  desk: "🌐",
};

export function DebriefWindow({ state, token, onAction }: Props) {
  // FLOAT YIELD (owner law, Nov 2 2026): the standing door below is a
  // fixed bottom-right pill — on the wide view that corner holds the
  // Forward bases button, so while a control-owning surface is
  // registered the door waits (hidden). The offer itself — the day
  // judge, the 30-idle-minute Later rule — is untouched; only the
  // door's standing place yields. The opened window is a deliberate
  // player-summoned sheet and never yields.
  const surfaceActive = useControlSurfaceActive();
  const t = useT();
  const lang = useLang();
  // THE STORY OWNS THE SCREEN (prologue catch-up, Nov 2 2026): while
  // the door story is presenting from the shell (the prologue film /
  // the Adjutant meet, delivered to a player who never received it),
  // the debrief — judge, standing door, and window alike — stands
  // down: nothing stacks on the prologue. The judge re-runs on every
  // render, so the moment the story ends the debrief resumes exactly
  // by its own rules.
  const { storyOpen, walk } = useTutorial();
  const [phase, setPhase] = useState<"hidden" | "offer" | "review">("hidden");
  // THE OVERLAY QUEUE (store diagnostic, Nov 8 2026): while this
  // window stands it holds the queue's claim in the tutorial store,
  // so no first-visit walkthrough card starts over it (the entry is
  // vetoed, never consumed — the place introduces itself on the next
  // clear entry). Released when the window closes; the unmount
  // cleanup releases it whatever happens. The claim never touches
  // the offer judge's own rules — beginning suppression, the Later
  // clock and the dismissal all read exactly as before.
  useEffect(() => {
    setDebriefStanding(phase !== "hidden");
  }, [phase]);
  useEffect(() => () => setDebriefStanding(false), []);
  const [, setTick] = useState(0);
  const [population, setPopulation] = useState<number | null>(null);
  const [board, setBoard] = useState<DebriefBoard | null>(null);
  const [respondTo, setRespondTo] = useState<DebriefMessage | null>(null);
  const [draft, setDraft] = useState("");
  // MOVABLE + SHRINKABLE (owner 2026-10-24): drag by the header row,
  // park to the header bar with the − button; remembered for the
  // session. A downward fling does what the ✕ does (Later / close).
  const panelRef = useRef<HTMLDivElement | null>(null);
  const mobility = useSheetMobility("debrief-window", {
    grabH: 69,
    onFlingClose: () => {
      if (phase === "review") closeReview();
      else later();
    },
  });
  const getPanelRect = (): PanelRect | null => {
    const r = panelRef.current?.getBoundingClientRect();
    return r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
  };
  const drag = mobility.dragProps(getPanelRect);
  const minimized = mobility.minimized;

  const record = state.debrief;
  const today = state.daily?.dayKey ?? "";
  const dayMatches = !!record && record.dayKey !== "" && record.dayKey === today;

  // THE LOCAL ANSWER LATCH (owner report 2026-11-01: "the debrief
  // doesn't go away even after I close it"). The close doors answer
  // the record through a server round-trip; until the refreshed
  // record lands in props, the offer judge below would read the
  // STALE record — a fresh day, untaken, unsnoozed, undismissed —
  // and re-offer the window on the very next render, so the day's
  // FIRST Later / No-debrief appeared to do nothing at all (later
  // closes worked only because an earlier "take" had already
  // stamped the record). The latch is this component's own memory
  // of the answer it just gave, keyed by the day it was given for;
  // the judge and the standing door read it alongside the record.
  // The server record remains the persistence — the latch only
  // covers the round-trip gap, and a new day key retires it.
  const [localAnswer, setLocalAnswer] = useState<{
    dayKey: string;
    kind: "snoozed" | "dismissed";
  } | null>(null);
  const answeredToday = localAnswer && localAnswer.dayKey === today ? localAnswer.kind : null;
  const effDismissed = !!record?.dismissed || answeredToday === "dismissed";
  const effSnoozed = record?.snoozedAt != null || answeredToday === "snoozed";

  // World population for her checkup — read from the contribution
  // board's own total (the existing client door). Failure just omits
  // the line: the checkup says less, never invents. The same read
  // carries the board itself for her HALL READOUT: who's ahead on
  // the planet, what the lead is built on, which colonies rose in
  // the night — her announcer's lines ride on the rows the board
  // already shows, mapped to the digest's structural shape.
  useEffect(() => {
    let live = true;
    getContributionFn({ data: { token } })
      .then((r) => {
        if (!live || !r) return;
        if (typeof r.total === "number") setPopulation(r.total);
        if (Array.isArray(r.leaders)) {
          setBoard({
            leaders: r.leaders.map((row) => ({
              colonyName: row.colonyName,
              score: row.score,
              expeditions: row.expeditions,
              deeds: row.deeds,
              codices: row.codices,
              techs: row.techs,
              foundedAt: row.foundedAt,
            })),
            me: r.me
              ? { rank: r.me.rank, colonyName: r.me.colonyName, total: r.me.total }
              : null,
          });
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [token, today]);

  const digest = useMemo(
    () => buildDebriefDigest(state, { now: Date.now(), population, board }),
    [state, population, board],
  );
  const checked = record?.checked ?? [];
  const complete = digest.length > 0 && digest.every((m) => checked.includes(m.id));

  // The activity clock + the offer judge. Arrival, ticks and
  // visibility changes re-judge; a hidden window that qualifies
  // rises. Interaction anywhere re-stamps the clock (the store).
  useEffect(() => startDebriefActivityTracking(), []);
  useEffect(() => {
    const judge = () => setTick((n) => n + 1);
    const id = setInterval(judge, DEBRIEF_UI_CONFIG.tickMs);
    document.addEventListener("visibilitychange", judge);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", judge);
    };
  }, []);
  useEffect(() => {
    // THE OVERLAY QUEUE: a standing first-visit card holds the room —
    // the offer waits (it is re-judged on the tick and on every render,
    // so it rises the moment the card clears). Nothing about the offer
    // is consumed by waiting: no take, no snooze, no dismissal.
    if (phase !== "hidden" || !record || storyOpen || walk) return;
    const offer = debriefShouldOffer({
      dayMatches,
      dismissed: effDismissed,
      taken: record.takenAt != null,
      snoozed: effSnoozed,
      complete,
      idleMs: debriefIdleMs(),
      idleThresholdMs: debriefIdleThresholdMs(),
      // THE DOOR (spec D3) + THE BEGINNING RULE (owner, Nov 2 2026): no
      // offer until the door's tutorial is FINISHED — the guided battle
      // act complete. No second-session escape: the debrief stays out of
      // the door journey, the founding and the early flow entirely, and
      // rises the moment the last lesson lands (re-judged every tick).
      doorDone: debriefUnlocked(),
    });
    if (offer) setPhase("offer");
  });

  if (!record || !state.race) return null;

  const act = (action: "take" | "later" | "dismiss" | "check" | "uncheck", messageId?: string) =>
    onAction(
      () => debriefActFn({ data: { token, action, messageId: messageId ?? null } }),
      "success",
    );

  const getDebriefed = () => {
    noteDebriefActivity();
    sound.click();
    act("take");
    setPhase("review");
  };
  const later = () => {
    noteDebriefActivity();
    sound.click();
    act("later");
    setLocalAnswer({ dayKey: today, kind: "snoozed" });
    setRespondTo(null);
    setPhase("hidden");
  };
  const noDebrief = () => {
    noteDebriefActivity();
    sound.click();
    act("dismiss");
    setLocalAnswer({ dayKey: today, kind: "dismissed" });
    setRespondTo(null);
    setPhase("hidden");
  };
  const closeReview = () => {
    // Leaving mid-review is a Later: the remaining messages wait and
    // the window re-offers under the same inactivity rule.
    noteDebriefActivity();
    sound.click();
    act("later");
    setRespondTo(null);
    setPhase("hidden");
  };

  // ---- RESPOND: comms, addressed to the message's Escort ----------
  // The exchange itself is the shared one (components/comms-host.ts) —
  // the same context builder and result applier the battle console and
  // the floating comms window drive; the grammar is never forked.
  const host = buildCommsHost(state, token, onAction);
  // THE ROUTER'S DIRECTORY (owner doctrine, Nov 11–12 2026): squad
  // orders spoken at this strip route across the player's live war
  // battles — questioned back, delivered, or stood for their field.
  const routerBattles = buildRoutableBattles(state);
  publishRoutableBattles(routerBattles);
  const mkCtx = (): CommsCtx => makeCommsCtx(lang, host, deskHelm(state));
  const applyComms = (r: CommsRouteResult): boolean => applyCommsResult(lang, host, r);
  const respond = (m: DebriefMessage) => {
    noteDebriefActivity();
    sound.click();
    setRespondTo(m);
    // The hail, pre-addressed: he answers on the channel rail with
    // his name, his station and his field's standing (the Hail Rule).
    openCommsChannel();
    applyComms(routeCommsLine(m.speakerName, mkCtx()));
  };
  const sendOrder = () => {
    const line = draft.trim();
    if (!line) return;
    setDraft("");
    // The battle router stands behind this strip (owner doctrine,
    // Nov 11–12 2026): a squad order routes across the player's
    // live battles — it is questioned, delivered, stood for its
    // field, or answered plainly. No silent fail-closed.
    sendCommsLine(lang, host, deskHelm(state), line, routerBattles, buildNetFacts(state));
  };

  const lineText = (l: DebriefLine): string => {
    const params: Record<string, string> = { ...(l.params ?? {}) };
    if (params.techId) {
      const tech = TECH_TREE.find((tk) => tk.id === params.techId);
      params.tech = tech ? techText(t, params.techId, "name", tech.name) : params.techId;
      delete params.techId;
    }
    if (params.heroId) {
      const def = HERO_DEFS.find((h) => h.id === params.heroId);
      params.hero = def ? heroText(t, def, "name", def.name) : params.heroId;
      delete params.heroId;
    }
    if (params.lineId) {
      params.line = t(`sanctuary.line.${params.lineId}`);
      delete params.lineId;
    }
    if (params.vehicleId) {
      params.machine = t(`vehicle.${params.vehicleId}`);
      delete params.vehicleId;
    }
    return t(l.key, params);
  };

  const doneCount = digest.filter((m) => checked.includes(m.id)).length;

  // ---- the standing door ------------------------------------------
  if (phase === "hidden") {
    // THE DOOR (spec D3) + THE BEGINNING RULE (owner, Nov 2 2026): the
    // debrief's standing door waits with its offer — a founder still in
    // the beginning has no yesterday to review, and the button itself
    // stays out of the way until the door's tutorial is finished (the
    // guided battle act complete; no second-session escape).
    // THE OVERLAY QUEUE: the standing door yields to a standing
    // first-visit card too (the same yield it already gives a control
    // surface) — one presenter at a time; the door returns untouched
    // when the card clears.
    if (!dayMatches || effDismissed || complete || !debriefUnlocked() || storyOpen || surfaceActive || walk) return null;
    return (
      <button
        type="button"
        data-testid="debrief-door"
        onClick={() => {
          noteDebriefActivity();
          sound.click();
          setPhase(record.takenAt != null ? "review" : "offer");
        }}
        className="fixed bottom-[calc(var(--spacing-nav,64px)+var(--dock-h,0px)+env(safe-area-inset-bottom)+12px)] right-3 z-40 flex min-h-[44px] items-center gap-1.5 rounded-full border border-amber-300/50 bg-amber-950/85 px-4 text-[13px] font-bold text-amber-100 shadow-lg backdrop-blur-md active:scale-[0.97]"
      >
        📋 {t("debrief.door")}
      </button>
    );
  }

  // A standing offer waits out the story too — the window stays
  // closed while the prologue owns the screen, and returns untouched
  // when it ends (the phase is the component's own; nothing is taken,
  // snoozed, or dismissed by the wait).
  if (storyOpen) return null;

  return (
    // THE NAV BAND IS NOT THE WINDOW'S FLOOR (owner 2026-10-24):
    // the scrim ends where the shell's reserved band begins — nav +
    // chat dock + safe area — so the window can never spawn over the
    // bottom nav. The nav stays live under the open window: a tap on
    // a slot switches the surface and the window stands (it never
    // auto-closes; the doors above are still the only way out).
    <div
      data-testid="debrief-window"
      className="fixed inset-x-0 top-0 z-40 flex items-end justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:items-center"
      style={{ bottom: "calc(var(--spacing-nav) + var(--dock-h, 0px) + env(safe-area-inset-bottom))" }}
      role="dialog"
      aria-modal="true"
      aria-label={t("debrief.title")}
    >
      <div
        ref={panelRef}
        data-minimized={minimized || undefined}
        className="w-full max-w-[430px] overflow-y-auto rounded-2xl border border-amber-200/25 bg-[#0d0f16]/95 shadow-2xl"
        style={{
          transform: `translate(${mobility.dx}px, ${mobility.dy}px)`,
          // 88vh of the scene it wants, never more than the stage
          // above the nav band actually holds.
          maxHeight: "min(88vh, 100%)",
        }}
      >
        <div className="flex cursor-grab touch-none items-center justify-between gap-2 border-b border-white/10 px-4 py-3 active:cursor-grabbing" {...drag}>
          <p className="text-[13px] font-bold uppercase tracking-[0.18em] text-amber-200">
            📋 {t("debrief.title")}
          </p>
          <div className="flex flex-none items-center gap-2">
            <button
              type="button"
              data-testid={minimized ? "debrief-restore" : "debrief-minimize"}
              aria-label={minimized ? t("sheet.restore") : t("sheet.minimize")}
              onClick={() => mobility.setMinimized(!minimized)}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/15 text-zinc-300 active:scale-[0.95]"
            >
              {minimized ? "▢" : "−"}
            </button>
            <button
              type="button"
              data-testid="debrief-close"
              aria-label={t("debrief.later")}
              onClick={phase === "review" ? closeReview : later}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/15 text-zinc-300 active:scale-[0.95]"
            >
              ✕
            </button>
          </div>
        </div>

        {!minimized && (
        <>
        {phase === "offer" ? (
          <div className="space-y-3 px-4 py-4">
            <p className="text-[14px] leading-relaxed text-zinc-200">
              {t("debrief.offerBody", { oracle: digest[0]?.speakerName ?? "" })}
            </p>
            <button
              type="button"
              data-testid="debrief-get"
              onClick={getDebriefed}
              className="min-h-[48px] w-full rounded-xl border border-amber-300/60 bg-amber-500/90 px-4 text-[15px] font-bold text-black active:scale-[0.98]"
            >
              {t("debrief.getDebriefed")}
            </button>
            <button
              type="button"
              data-testid="debrief-later"
              onClick={later}
              className="min-h-[48px] w-full rounded-xl border border-white/20 bg-white/5 px-4 text-[14px] font-semibold text-zinc-100 active:scale-[0.98]"
            >
              {t("debrief.later")}
            </button>
            <button
              type="button"
              data-testid="debrief-none"
              onClick={noDebrief}
              className="min-h-[48px] w-full rounded-xl border border-white/10 bg-transparent px-4 text-[13px] font-medium text-zinc-400 active:scale-[0.98]"
            >
              {t("debrief.noDebrief")}
            </button>
          </div>
        ) : (
          <div className="space-y-3 px-4 py-4">
            <p data-testid="debrief-progress" className="text-[12px] font-semibold text-zinc-400">
              {complete
                ? t("debrief.allDone")
                : t("debrief.reviewed", { done: String(doneCount), total: String(digest.length) })}
            </p>
            {digest.map((m) => {
              const isChecked = checked.includes(m.id);
              return (
                <article
                  key={m.id}
                  data-testid={`debrief-msg-${m.id}`}
                  className={`rounded-xl border px-3 py-3 ${
                    isChecked ? "border-emerald-300/25 bg-emerald-950/20" : "border-white/12 bg-white/[0.04]"
                  }`}
                >
                  <header className="mb-1.5 flex items-baseline justify-between gap-2">
                    <p className="text-[13px] font-bold text-zinc-100">
                      {KIND_ICON[m.speakerKind]}{" "}
                      {m.speakerKind === "desk" ? t(m.stationKey ?? "debrief.logi.station") : m.speakerName}
                      {m.field ? (
                        <span className="ml-1.5 text-[11px] font-semibold text-zinc-400">
                          · {t(`escort.field.${m.field}`)}
                        </span>
                      ) : null}
                    </p>
                  </header>
                  <div className="space-y-1">
                    {m.lines.map((l, i) => (
                      <p key={i} className="text-[13px] leading-snug text-zinc-300">
                        {lineText(l)}
                      </p>
                    ))}
                  </div>
                  <footer className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      data-testid={`debrief-check-${m.id}`}
                      aria-pressed={isChecked}
                      onClick={() => {
                        noteDebriefActivity();
                        sound.click();
                        act(isChecked ? "uncheck" : "check", m.id);
                      }}
                      className={`min-h-[44px] flex-1 rounded-lg border px-3 text-[13px] font-bold active:scale-[0.97] ${
                        isChecked
                          ? "border-emerald-300/50 bg-emerald-900/50 text-emerald-100"
                          : "border-white/20 bg-black/40 text-zinc-100"
                      }`}
                    >
                      {isChecked ? t("debrief.checked") : `✓ ${t("debrief.markChecked")}`}
                    </button>
                    {m.field && m.heroId ? (
                      <button
                        type="button"
                        data-testid={`debrief-respond-${m.id}`}
                        onClick={() => respond(m)}
                        className="min-h-[44px] flex-1 rounded-lg border border-sky-300/40 bg-sky-950/60 px-3 text-[13px] font-bold text-sky-100 active:scale-[0.97]"
                      >
                        📻 {t("debrief.respond")}
                      </button>
                    ) : null}
                  </footer>
                  {respondTo?.id === m.id ? (
                    <DebriefCommsStrip
                      heroName={m.speakerName}
                      draft={draft}
                      setDraft={setDraft}
                      onSend={sendOrder}
                      onClose={() => {
                        closeCommsChannel();
                        setRespondTo(null);
                      }}
                    />
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
        </>
        )}
      </div>
    </div>
  );
}

/** The Respond strip: the channel rail + the typed lane, inside the
 *  review. The channel itself is the shared store — its ten-second
 *  ear governs exactly as in the battle view. */
function DebriefCommsStrip({
  heroName,
  draft,
  setDraft,
  onSend,
  onClose,
}: {
  heroName: string;
  draft: string;
  setDraft: (v: string) => void;
  onSend: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const comms = useSyncExternalStore(subscribeComms, commsChannelSnapshot, commsChannelServerSnapshot);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!comms.open) return;
    const id = setInterval(() => setTick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [comms.open]);
  const seconds = commsSecondsLeft(comms);
  return (
    <div data-testid="debrief-comms" className="mt-3 rounded-lg border border-sky-300/25 bg-sky-950/20 px-2.5 py-2">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-sky-200">
          📻 {t("comms.title")} — {heroName}
          {comms.open ? ` · ${seconds}s` : ""}
        </p>
        <button
          type="button"
          data-testid="debrief-comms-close"
          aria-label={t("debrief.later")}
          onClick={onClose}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/15 text-zinc-300 active:scale-[0.95]"
        >
          ✕
        </button>
      </div>
      <p className="mb-1.5 text-[11px] text-zinc-400">{t("debrief.respondHint", { name: heroName })}</p>
      {comms.lines.length > 0 && (
        <div className="mb-1.5 space-y-1" data-testid="debrief-comms-rail">
          {comms.lines.map((l) => (
            <p
              key={l.id}
              data-testid="debrief-comms-line"
              className={`rounded-md border px-2 py-1 text-[12px] font-semibold ${
                l.heard
                  ? "border-sky-300/30 bg-sky-950/40 text-sky-100"
                  : "border-amber-300/40 bg-amber-950/40 text-amber-200"
              }`}
            >
              {l.speaker ? <span className="text-sky-300">{l.speaker}: </span> : null}
              {l.text}
            </p>
          ))}
        </div>
      )}
      {/* A standing router question's tappable answers — its text
          stands on the rail above; answers also land by voice/type
          through the shared fast lane. */}
      <RouterQuestionChips />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
        className="flex items-stretch gap-1.5"
      >
        <input
          data-testid="debrief-comms-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("voice.inputPlaceholder")}
          aria-label={t("comms.title")}
          className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black/50 px-2.5 text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-300/60 focus:outline-none"
        />
        <button
          type="submit"
          data-testid="debrief-comms-send"
          className="min-h-[44px] flex-none rounded-lg border border-cyan-300/40 bg-cyan-950/70 px-3 text-[12px] font-bold text-cyan-100 active:scale-[0.97]"
        >
          {t("voice.send")}
        </button>
      </form>
      {!comms.open && (
        <p className="mt-1.5 text-[11px] text-zinc-500">{t("comms.closed")}</p>
      )}
    </div>
  );
}
