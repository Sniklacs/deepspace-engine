// CommsWindowBody — COMMS as a floating window (owner 2026-10-23:
// "make it a floating button just like the world" — the 📻 FAB in the
// AppShell raises this window on every main play surface, so an Escort
// can be hailed from anywhere, not only inside a battle or at the
// morning debrief).
//
// The window is a HOST, not a new comms: the field rail reads the same
// comms snapshot the battle view answers from, and every line — typed
// or spoken — runs the shared exchange in components/comms-host.ts
// (routeCommsLine / routeCommsOverhear over game/comms.ts, through the
// same real doors: the Lab, the Cradle's tokens, the Troops muster,
// the Sanctuary's admission). The channel itself is the shared store —
// the ten-second ear, its countdown, and this transcript rail are the
// channel the battle console and the debrief strip also show. A field
// with no Escort posted reads vacant here and answers honestly there;
// nothing is faked.

import { useState } from "react";
import type { GameState } from "../../game/types";
import { ESCORT_FIELDS } from "../../game/escort";
import { EMPTY_COMMS_SNAPSHOT } from "../../game/comms";
import { closeCommsChannel, openCommsChannel, pushCommsLine } from "../../game/comms-store";
import { useVoiceMic } from "../use-voice-mic";
import { VoiceCommsSection } from "./VoiceCommsSection";
import { sound } from "../../game/sound";
import { useLang, useT } from "../i18n/I18n";
import { useKeyboardClamp } from "./ChatWindowBody";
import {
  buildCommsHost,
  buildNetFacts,
  buildSnapVocabFor,
  deskHelm,
  sendCommsLine,
  useCommsChannel,
  useSpokenCommsAnswers,
  type Act,
} from "../comms-host";
import { buildRoutableBattles } from "../../game/war/comms-router";
import { snapTranscript } from "../../game/war/voice-snap";
import { publishRoutableBattles } from "../../game/war/comms-router-store";
import { RouterQuestionChips } from "../RouterQuestionChips";

export function CommsWindowBody({
  state,
  token,
  onAction,
}: {
  state: GameState;
  token?: string;
  onAction?: Act;
}) {
  const t = useT();
  const lang = useLang();
  // Rebuilt every render — the parent re-renders on every act, so the
  // snapshot and doors are always fresh (the comms-host discipline).
  const host = buildCommsHost(state, token, onAction);
  const { comms, seconds } = useCommsChannel();
  useSpokenCommsAnswers(lang);
  // The typed lane stays visible over the on-screen keyboard (the
  // window's CSS rides --chat-vk, the same var chat's clamp feeds).
  useKeyboardClamp(true);
  const [draft, setDraft] = useState("");

  const snap = host?.snapshot ?? EMPTY_COMMS_SNAPSHOT;

  // THE ROUTER'S DIRECTORY (owner doctrine, Nov 11–12 2026): the
  // player's live war battles, published for every surface's
  // resolutions and parsed against at this desk — squad orders given
  // here route across his battles (questioned, delivered, or stood
  // for their field), never fail-closed into silence.
  const routerBattles = buildRoutableBattles(state);
  publishRoutableBattles(routerBattles);

  const send = (raw: string) => {
    const line = raw.trim();
    if (!line) return;
    sendCommsLine(lang, host, deskHelm(state), line, routerBattles, buildNetFacts(state));
  };

  // Push-to-talk: the shared lane (components/use-voice-mic.ts) — the
  // press asks for the mic when the browser hasn't granted it yet, and
  // a denial is explained in one line instead of swallowed.
  const mic = useVoiceMic(
    lang,
    (transcript) => {
      // A spoken line is just a typed line with a different pen.
      send(transcript);
    },
    () => sound.click(),
    {
      // CLOSED-VOCABULARY SNAPPING (Nov 13 2026): the spoken line is
      // scored against the closed world before the desk chain judges
      // it; the echo on the rail shows raw → snapped.
      onHeard: (transcript, alternatives) => {
        const snapped = snapTranscript(
          [transcript, ...alternatives],
          buildSnapVocabFor(state, lang),
        );
        if (snapped.text !== snapped.raw) {
          pushCommsLine(
            null,
            t("voice.heardSnap", { raw: snapped.raw, snapped: snapped.text }),
            true,
          );
        }
        send(snapped.text);
      },
    },
  );

  const submit = () => {
    sound.click();
    send(draft);
    setDraft("");
  };

  // The channel toggle, same as the battle console's 📻: tap opens,
  // tap again closes at once, and the rail says what happened.
  const toggleChannel = () => {
    sound.click();
    if (comms.open) {
      closeCommsChannel();
      pushCommsLine(null, t("comms.closed"), true);
    } else {
      openCommsChannel();
      pushCommsLine(null, t("comms.opened"), true);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="comms-window">
      {/* VOICE COMMS (wave 2): the open voice channel of the player's
          formed group — room, roster, verified-open reads, the switch. */}
      <VoiceCommsSection />
      {/* the field rail — the six posts and who holds them */}
      <div className="flex-none border-b border-white/10 px-3 py-2">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-sky-200/80">
          {t("comms.postsLabel")}
        </p>
        <div className="space-y-1">
          {ESCORT_FIELDS.map((f) => {
            const hero = snap.heroes.find((h) => h.field === f);
            return (
              <div
                key={f}
                data-testid={`comms-window-field-${f}`}
                data-posted={hero ? "yes" : "no"}
                className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-black/30 px-2 py-1"
              >
                <span className="text-[12px] font-semibold text-zinc-300">{t(`escort.field.${f}`)}</span>
                {hero ? (
                  <span className="text-[12px] font-bold text-sky-100" data-testid={`comms-window-holder-${f}`}>
                    {hero.name}
                  </span>
                ) : (
                  <span className="text-[12px] text-zinc-500">{t("comms.postVacant")}</span>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11px] text-zinc-400">{t("comms.windowHint")}</p>
      </div>

      {/* the channel head — the ear, its countdown, its toggle */}
      <div className="flex flex-none items-center justify-between gap-2 px-3 pt-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-cyan-200/80">
          📻 {t("comms.title")}
          {comms.open ? ` · ${seconds}s` : ""}
        </p>
        <button
          type="button"
          onClick={toggleChannel}
          data-testid="comms-window-toggle"
          data-open={comms.open ? "yes" : "no"}
          aria-pressed={comms.open}
          aria-label={t("comms.title")}
          className={`flex min-h-[44px] flex-none items-center gap-1.5 rounded-lg border px-3 text-[12px] font-bold active:scale-[0.97] ${
            comms.open
              ? "animate-pulse border-sky-300/60 bg-sky-950/70 text-sky-100"
              : "border-white/20 bg-black/50 text-zinc-200"
          }`}
        >
          📻 {t("comms.title")}
          {comms.open && <span data-testid="comms-window-countdown">· {seconds}s</span>}
        </button>
      </div>

      {/* the transcript rail — the channel's own lines, newest first */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {comms.lines.length > 0 ? (
          <div className="space-y-1" data-testid="comms-window-rail">
            {comms.lines.map((l) => (
              <p
                key={l.id}
                data-testid="comms-window-line"
                data-speaker={l.speaker ?? ""}
                data-heard={l.heard ? "yes" : "no"}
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
        ) : (
          <p className="text-[12px] text-zinc-500">{t("comms.closed")}</p>
        )}
        {mic.listening && (
          <p className="mt-1.5 text-[11px] font-semibold text-red-300">{t("voice.listening")}</p>
        )}
        {/* A standing router question's tappable answers — the
            question's text stands on the rail above; its chips
            stand here, never covered, never stacked. */}
        <RouterQuestionChips />
        {mic.note === "unavailable" && (
          <p className="mt-1.5 text-[11px] text-amber-200">{t("voice.micUnavailable")}</p>
        )}
        {mic.note === "denied" && (
          <p data-testid="comms-window-mic-denied" className="mt-1.5 text-[11px] text-amber-200">
            {t("voice.micDenied")}
          </p>
        )}
        {mic.note === "error" && (
          <p className="mt-1.5 text-[11px] text-amber-200">{t("voice.micError")}</p>
        )}
        {mic.note === "network" && (
          <p data-testid="comms-window-mic-network" className="mt-1.5 text-[11px] text-amber-200">
            {t("voice.micNetwork")}
          </p>
        )}
        {mic.note === "no-speech" && (
          <p data-testid="comms-window-mic-nospeech" className="mt-1.5 text-[11px] text-amber-200">
            {t("voice.micNoSpeech")}
          </p>
        )}
        {mic.note === "no-device" && (
          <p data-testid="comms-window-mic-nodevice" className="mt-1.5 text-[11px] text-amber-200">
            {t("voice.micNoDevice")}
          </p>
        )}
        {mic.note === "window-done" && (
          <p data-testid="comms-window-mic-windowdone" className="mt-1.5 text-[11px] text-amber-200">
            {t("voice.micWindowDone")}
          </p>
        )}
        {/* WHICH NET IS WHICH (Nov 13 2026): this window carries two
            mics — the room mic at the top and this command mic. The
            command ear names itself in plain words. */}
        <p className="mt-1.5 text-[11px] text-cyan-100/70">{t("voice.signCommandEar")}</p>
      </div>

      {/* the typed lane + push-to-talk */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-none items-stretch gap-1.5 border-t border-white/10 px-3 py-2"
      >
        <input
          data-testid="comms-window-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("voice.inputPlaceholder")}
          aria-label={t("comms.title")}
          className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black/50 px-2.5 text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-300/60 focus:outline-none"
        />
        <button
          type="submit"
          data-testid="comms-window-send"
          className="min-h-[44px] flex-none rounded-lg border border-cyan-300/40 bg-cyan-950/70 px-3 text-[12px] font-bold text-cyan-100 active:scale-[0.97]"
        >
          {t("voice.send")}
        </button>
        <button
          type="button"
          onClick={() => {
            void mic.toggle();
          }}
          data-testid="comms-window-mic"
          aria-label={t("voice.micLabel")}
          aria-pressed={mic.listening}
          className={`flex min-h-[44px] min-w-[44px] flex-none items-center justify-center rounded-lg border text-[15px] active:scale-[0.97] ${
            mic.listening
              ? "animate-pulse border-red-400/70 bg-red-950/70 text-red-200"
              : "border-white/20 bg-black/50 text-zinc-200"
          }`}
        >
          🎙
        </button>
      </form>
    </div>
  );
}
