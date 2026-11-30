// VoiceConsole — BATTLE VOICE COMMAND v1 (owner 2026-10-22): the two
// input lanes onto the standing battle orders.
//
//   TYPED lane — a command input; typing the grammar and submitting hands
//   the line to BattleScene, which parses it (voice-command.ts) against the
//   LIVE roster and dispatches through the same order doors the tap layer
//   uses. This lane is the guarantee for every language.
//   MIC lane — push-to-talk (tap to key the mic, tap again / first final
//   transcript ends it; never an always-open mic). Uses the browser's
//   SpeechRecognition in the player's language where it exists; where it
//   doesn't, the button stays, and tapping it explains in one line and
//   points at the typed lane (Button-Is-Always-There).
//
// RECEIPTS: every parsed order — and every "not heard" — shows here as a
// visible line in the player's language (the ui-store voiceReceipts). That
// visible rail is the Click-Law safety of the input side: a misheard order
// can never move troops silently.
//
// COMMS (owner 2026-10-22): the 📻 button raises the comms channel — ten
// seconds from the last exchange, its countdown shown on the button, tap
// again to close at once. Lines typed or spoken while it stands route
// through comms FIRST (game/comms.ts, applied in BattleScene): a hailed
// hero answers on the channel's own rail below, and his answer is SPOKEN
// (voice phase 2) — device TTS until the owner's recorded lines land,
// the text always showing regardless (mute law).
//
// In a PRACTICE battle a one-line teaching hint shows an example command.

import { useState, useSyncExternalStore } from "react";
import {
  subscribeSceneUI,
  sceneUISnapshot,
  sceneUIServerSnapshot,
} from "../../game/war/battle-scene-ui-store";
import { useVoiceMic } from "../use-voice-mic";
import { VoiceCommsSection } from "../windows/VoiceCommsSection";
import { battleSfx } from "../../game/war/battle-sfx";
import { closeCommsChannel, openCommsChannel, pushCommsLine } from "../../game/comms-store";
import { callInFormations, requestFormationCallIn } from "../../game/formation-callin-store";
import { openWindow } from "../../game/windows/window-store";
import { useCommsChannel, useSpokenCommsAnswers } from "../comms-host";
import { RouterQuestionChips } from "../RouterQuestionChips";
import { useLang, useT } from "../i18n/I18n";
import { useTutFocus } from "../../game/tutorial/ui-store";

interface Props {
  /** BattleScene parses + dispatches the line through the order doors. */
  onCommand: (text: string) => void;
  /** Practice battles carry the teaching hint line. */
  practice: boolean;
}

export function VoiceConsole({ onCommand, practice }: Props) {
  const t = useT();
  // The tutorial's pointing hand: the comms lesson rings the type box
  // while its steps are about it (null outside the school).
  const tutFocus = useTutFocus();
  const lang = useLang();
  const ui = useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  const [text, setText] = useState("");
  // PULL UP FORMATIONS (Hans, Nov 24 2026): the field call-in list —
  // fed by play.tsx through the call-in store; a CALL goes back the
  // same door and play.tsx answers on the comms rail with the truth.
  const [formationsOpen, setFormationsOpen] = useState(false);
  const callInList = callInFormations();

  // Push-to-talk: the shared lane (components/use-voice-mic.ts) — the
  // press asks for the mic when the browser hasn't granted it yet, and
  // a denial is explained in one line instead of swallowed.
  const mic = useVoiceMic(
    lang,
    (transcript) => {
      // A spoken line is just a typed line with a different pen.
      onCommand(transcript);
    },
    () => battleSfx.blip(),
  );

  // ---- COMMS (owner 2026-10-22): the channel button, its honest
  // countdown, the channel's own transcript rail, and the spoken lane.
  // The channel state lives in game/comms-store.ts (ten seconds from
  // the last exchange, owner's number); BattleScene routes the lines.
  // The subscription + countdown are the shared hook (comms-host.ts) —
  // the debrief strip and the floating comms window read the channel
  // the same way.
  const { comms, seconds: commsSeconds } = useCommsChannel();

  const toggleComms = () => {
    battleSfx.blip();
    // Tap opens; tap again closes immediately (owner 2026-10-22).
    // Either way the rail says what happened, like the spoken phrases.
    if (comms.open) {
      closeCommsChannel();
      pushCommsLine(null, t("comms.closed"), true);
    } else {
      openCommsChannel();
      pushCommsLine(null, t("comms.opened"), true);
    }
  };

  // Spoken answers (voice phase 2) — the shared hook in comms-host.ts;
  // the floating comms window speaks its answers the same way.
  useSpokenCommsAnswers(lang);

  const submit = () => {
    const line = text.trim();
    if (!line) return;
    battleSfx.blip();
    onCommand(line);
    setText("");
  };

  return (
    <div data-testid="voice-console" className="w-full max-w-[430px]">
      <div className="rounded-xl border border-white/15 bg-black/60 px-2.5 py-2 backdrop-blur-md">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-cyan-200/80">
            🎙 {t("voice.title")}
          </p>
          <button
            type="button"
            onClick={toggleComms}
            data-testid="comms-button"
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
            {comms.open && <span data-testid="comms-countdown">· {commsSeconds}s</span>}
          </button>
          {/* THE COMMANDS LIST (owner 2026-11-11): the same door the
              voice phrase "commands" opens — every command, standard
              and the player's own, readable mid-battle. */}
          <button
            type="button"
            onClick={() => {
              battleSfx.blip();
              openWindow("commands");
            }}
            data-testid="voice-commands-list"
            aria-label={t("cmd.windowTitle", "Commands")}
            className="flex min-h-[44px] flex-none items-center gap-1.5 rounded-lg border border-white/20 bg-black/50 px-3 text-[12px] font-bold text-zinc-200 active:scale-[0.97]"
          >
            📜 {t("cmd.short", "Commands")}
          </button>
          <button
            type="button"
            onClick={() => {
              battleSfx.blip();
              setFormationsOpen((o) => !o);
            }}
            data-testid="callin-open"
            aria-expanded={formationsOpen}
            aria-label="Pull up formations"
            className={`flex min-h-[44px] flex-none items-center gap-1.5 rounded-lg border px-3 text-[12px] font-bold active:scale-[0.97] ${
              formationsOpen ? "border-amber-300/60 bg-amber-950/70 text-amber-100" : "border-white/20 bg-black/50 text-zinc-200"
            }`}
          >
            🛡 Formations
          </button>
        </div>
        {formationsOpen && (
          <div data-testid="callin-list" className="mb-1.5 rounded-lg border border-amber-200/20 bg-black/50 px-2 py-1.5">
            {callInList.length === 0 ? (
              <p className="text-[12px] text-zinc-300">No formations stand in your keeping — build one in the Formation Room and she'll stand here.</p>
            ) : (
              callInList.map((f) => (
                <div key={f.id} className="flex items-center gap-2 border-b border-white/5 py-1.5 last:border-0" data-testid={`callin-row-${f.id}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-amber-100">
                      {f.name}{f.locked ? " 🔒" : ""} <span className="font-normal text-zinc-400">· {f.heroName ? `under ${f.heroName}` : "NO LEADER — she doesn't go out"}</span>
                    </p>
                    <p className="truncate text-[11.5px] text-zinc-400">
                      {f.composition || "nothing aboard"}{f.shortages ? ` · ${f.shortages}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid={`callin-call-${f.id}`}
                    onClick={() => {
                      battleSfx.blip();
                      requestFormationCallIn(f);
                    }}
                    className="min-h-[40px] flex-none rounded-lg border border-amber-300/40 bg-amber-950/70 px-3 text-[12px] font-bold text-amber-100 active:scale-[0.97]"
                  >
                    CALL
                  </button>
                </div>
              ))
            )}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex items-stretch gap-1.5"
        >
          <input
            data-testid="voice-input"
            data-tut-focus={tutFocus === "comms-input" ? "yes" : "no"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("voice.inputPlaceholder")}
            aria-label={t("voice.title")}
            className={`min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black/50 px-2.5 text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-300/60 focus:outline-none ${
              tutFocus === "comms-input"
                ? "animate-pulse border-amber-300/80 shadow-[0_0_12px_rgba(251,191,36,0.45)]"
                : ""
            }`}
          />
          <button
            type="submit"
            data-testid="voice-send"
            className="min-h-[44px] flex-none rounded-lg border border-cyan-300/40 bg-cyan-950/70 px-3 text-[12px] font-bold text-cyan-100 active:scale-[0.97]"
          >
            {t("voice.send")}
          </button>
          <button
            type="button"
            onClick={() => {
              void mic.toggle();
            }}
            data-testid="voice-mic"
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
        {/* A standing router question's tappable answers (owner
            doctrine, Nov 11–12 2026): the question's text stands on
            the comms rail below in the asking unit's voice; its
            chips stand here — one tap answers, the same resolution
            path as speaking or typing the answer. */}
        <RouterQuestionChips />
        {/* VOICE COMMS (wave 2): the room strip where the player
            fights — same store, same switch, same verified-open read
            as the comms window's full section. */}
        <div className="mt-2 overflow-hidden rounded-lg border border-white/10">
          <VoiceCommsSection compact />
        </div>
        {mic.listening && (
          <p className="mt-1.5 text-[11px] font-semibold text-red-300">{t("voice.listening")}</p>
        )}
        {mic.note === "unavailable" && (
          <p className="mt-1.5 text-[11px] text-amber-200">{t("voice.micUnavailable")}</p>
        )}
        {mic.note === "denied" && (
          <p data-testid="voice-mic-denied" className="mt-1.5 text-[11px] text-amber-200">
            {t("voice.micDenied")}
          </p>
        )}
        {mic.note === "error" && (
          <p className="mt-1.5 text-[11px] text-amber-200">{t("voice.micError")}</p>
        )}
        {mic.note === "network" && (
          <p data-testid="voice-mic-network" className="mt-1.5 text-[11px] text-amber-200">
            {t("voice.micNetwork")}
          </p>
        )}
        {mic.note === "no-speech" && (
          <p data-testid="voice-mic-nospeech" className="mt-1.5 text-[11px] text-amber-200">
            {t("voice.micNoSpeech")}
          </p>
        )}
        {mic.note === "no-device" && (
          <p data-testid="voice-mic-nodevice" className="mt-1.5 text-[11px] text-amber-200">
            {t("voice.micNoDevice")}
          </p>
        )}
        {practice && (
          <p data-testid="voice-hint" className="mt-1.5 text-[11px] text-zinc-400">
            {t("voice.hint", { example: t("voice.example") })}
          </p>
        )}
        {comms.lines.length > 0 && (
          <div className="mt-1.5 space-y-1" data-testid="comms-rail">
            {comms.lines.map((l) => (
              <p
                key={l.id}
                data-testid="comms-line"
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
        )}
        {ui.voiceSuggestions.length > 0 && (
          <div className="mt-1.5" data-testid="voice-suggestions">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
              {t("voice.didYouMean")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ui.voiceSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  data-testid="voice-suggestion-chip"
                  onClick={() => {
                    battleSfx.blip();
                    // A chip speaks the canonical line through the same
                    // dispatch — the strict parser judges it like any
                    // typed order, and its receipt lands in the rail.
                    onCommand(s);
                  }}
                  className="min-h-[44px] rounded-lg border border-cyan-300/40 bg-cyan-950/60 px-2.5 text-[12px] font-bold text-cyan-100 active:scale-[0.97]"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {ui.voiceReceipts.length > 0 && (
          <div className="mt-1.5 space-y-1">
            {ui.voiceReceipts.map((r) => (
              <p
                key={r.id}
                data-testid="voice-receipt"
                data-heard={r.heard ? "yes" : "no"}
                className={`rounded-md border px-2 py-1 text-[12px] font-semibold ${
                  r.heard
                    ? "border-emerald-300/30 bg-emerald-950/40 text-emerald-200"
                    : "border-amber-300/40 bg-amber-950/40 text-amber-200"
                }`}
              >
                {r.heard ? "✓ " : "✕ "}
                {r.text}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
