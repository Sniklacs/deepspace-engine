// YourCommandsPanel — "YOUR COMMANDS" (owner 2026-11-11, the Dialect
// Law): the recorder/builder for the player's PERSONAL command book.
//
// One shared component, TWO doors (the owner's word): the Formations
// page and the War Room page both mount it. What it does:
//   1. shows the standard command list (the seed/floor — the same
//      STANDARD_COMMANDS the Commands window reads);
//   2. ADD YOUR OWN: pick a real order → big record button → speak →
//      the heard phrase shows back in plain text → Save / Re-say /
//      Cancel. No mic? TYPE the phrase you will say — same store.
//   3. TEST IT: speak (or type) and see what the ear matches — action
//      + addressee — before trusting it with troops.
//   4. your entries, each deletable;
//   5. SQUAD NAMING: name each squad by text AND by voice — the name
//      itself writes the standing SquadBook through the rename door
//      (single truth), and the phrase the recognizer heard you say is
//      enrolled as that squad's spoken alias, so the ear knows the
//      name in YOUR voice ("Dream Squad, return fire").
//
// Mic failures are the battle build's honest lines — no-speech,
// network, no-device each say why (use-voice-mic's MicNote).

import { useEffect, useMemo, useRef, useState } from "react";
import { useLang, useT } from "./i18n/I18n";
import { useVoiceMic, type MicNote } from "./use-voice-mic";
import { battleSfx } from "../game/war/battle-sfx";
import { openWindow } from "../game/windows/window-store";
import { STANDARD_COMMANDS } from "../game/war/standard-commands";
import {
  deleteCommand,
  enrollCommand,
  enrollSquadAlias,
  loadCommandBook,
  matchPersonalCommand,
  parseCommandLine,
  saveCommandBook,
  type CommandBook,
  type PersonalCommand,
  type PersonalOrderKind,
} from "../game/war/command-book";
import {
  sanitizeSquadName,
  squadDisplayName,
  squadIdForVector,
  SQUAD_VECTORS,
  type SquadBook,
} from "../game/war/squads";
import type { ManeuverVector } from "../game/war/war-types";
import type { VoiceSquadRef } from "../game/war/voice-command";
import { loadCommandFloor, loadSharePref, saveSharePref } from "../game/war/command-pool";
import {
  refreshCommandFloor,
  retractCommand,
  shareCommand,
  syncCommandBook,
  unshareEverything,
} from "../game/war/command-pool-client";

type TFn = ReturnType<typeof useT>;

/** The display name of one squad slot in the book (single truth). */
function nameOfSquad(book: SquadBook, vector: ManeuverVector): string {
  const s = book.squads.find((x) => x.vector === vector);
  return s ? squadDisplayName(s) : vector;
}

const ACTION_DEFS: { kind: PersonalOrderKind; key: string; fallback: string }[] = [
  { kind: "move", key: "cmd.act.move", fallback: "Advance (move)" },
  { kind: "fallback", key: "cmd.act.fallback", fallback: "Fall back" },
  { kind: "hold", key: "cmd.act.hold", fallback: "Hold position" },
  { kind: "cover", key: "cmd.act.cover", fallback: "Cover a squad" },
  { kind: "fireFree", key: "cmd.act.fireFree", fallback: "Weapons free" },
  { kind: "returnFire", key: "cmd.act.returnFire", fallback: "Return fire" },
  { kind: "follow", key: "cmd.act.follow", fallback: "Follow the enemy" },
  { kind: "advanceFire", key: "cmd.act.advanceFire", fallback: "Advance and fire" },
  { kind: "charge", key: "cmd.act.charge", fallback: "Charge the line" },
];

/** One short line naming what an enrolled phrase DOES — shared by the
 *  builder's entry list and the Commands window. */
export function personalActionLabel(t: TFn, c: PersonalCommand): string {
  const act = ACTION_DEFS.find((a) => a.kind === c.kind);
  const actLabel = act ? t(act.key, act.fallback) : c.kind;
  const who =
    c.addressee === "all"
      ? t("cmd.who.all", "all squads")
      : c.addressee === "selected"
        ? t("cmd.who.selected", "the selected squad")
        : t("cmd.who.squad", "one squad");
  return `${actLabel} — ${who}`;
}

function micNoteText(t: TFn, note: MicNote): string {
  switch (note) {
    case "unavailable":
      return t("voice.micUnsupported", "This browser has no speech recognition — type the phrase instead; the typed lane always works.");
    case "denied":
      return t("voice.micDenied", "The mic is blocked for this site — allow microphone access in the browser, or type the phrase.");
    case "network":
      return t("voice.micNetwork");
    case "no-speech":
      return t("voice.micNoSpeech");
    case "no-device":
      return t("voice.micNoDevice");
    default:
      return t("voice.micError", "The mic didn't start — the typed lane still works.");
  }
}

type MicMode = "enroll" | "test" | "name";
type Phase = "pick" | "confirm";

export interface YourCommandsPanelProps {
  /** The live squad book — the single truth for squad names. */
  squads: SquadBook;
  /** The rename door (Formations carries it). Absent: names are shown
   *  and spoken aliases still enroll; the name fields say where names
   *  are edited instead of pretending (honest seam). */
  onRenameSquad?: (vector: ManeuverVector, name: string) => void;
  /** Tutorial configuration mode: called once the player has enrolled
   *  at least one command AND passed a Test-it match on it. */
  onConfigured?: () => void;
}

export function YourCommandsPanel({ squads, onRenameSquad, onConfigured }: YourCommandsPanelProps) {
  const t = useT();
  const lang = useLang();
  const [book, setBook] = useState<CommandBook>(() => loadCommandBook());
  const [kind, setKind] = useState<PersonalOrderKind>("charge");
  const [addressee, setAddressee] = useState<PersonalCommand["addressee"]>("all");
  const [dir, setDir] = useState<NonNullable<PersonalCommand["dir"]>>("north");
  const [paces, setPaces] = useState(20);
  const [coverVector, setCoverVector] = useState<ManeuverVector>("MAIN");
  const [phase, setPhase] = useState<Phase>("pick");
  const [heardPhrase, setHeardPhrase] = useState("");
  const [typedPhrase, setTypedPhrase] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [testLine, setTestLine] = useState<string | null>(null);
  const [testedEntryId, setTestedEntryId] = useState<string | null>(null);
  const [nameDrafts, setNameDrafts] = useState<Partial<Record<ManeuverVector, string>>>({});
  const [shareOn, setShareOn] = useState<boolean>(() => loadSharePref());
  const modeRef = useRef<MicMode>("enroll");
  const nameVectorRef = useRef<ManeuverVector>("MAIN");
  const configuredRef = useRef(false);

  const squadRefs: VoiceSquadRef[] = useMemo(
    () => SQUAD_VECTORS.map((v) => ({ id: squadIdForVector(v), name: nameOfSquad(squads, v) })),
    [squads],
  );

  const maybeConfigured = (nextBook: CommandBook, testedId: string | null) => {
    if (configuredRef.current || !onConfigured) return;
    if (nextBook.commands.length >= 1 && testedId) {
      configuredRef.current = true;
      onConfigured();
    }
  };

  const commitBook = (next: CommandBook) => {
    saveCommandBook(next);
    setBook(next);
  };

  // THE SHARED COMMS POOL (owner Nov 12 2026): sharing stands ON by
  // default under the notice below — while ON, the book as it stands
  // syncs to the pool (mount + enroll + switch-on), so the game's ear
  // learns how everybody talks. OFF retracts everything server-side.
  // Also the floor's refresh seat: stale floor, fresh fetch.
  const syncedOnceRef = useRef(false);
  useEffect(() => {
    void refreshCommandFloor();
    if (syncedOnceRef.current) return;
    syncedOnceRef.current = true;
    if (loadSharePref()) syncCommandBook(loadCommandBook());
  }, []);

  const toggleShare = () => {
    const next = !shareOn;
    setShareOn(next);
    saveSharePref(next);
    if (next) {
      syncCommandBook(book);
    } else {
      unshareEverything();
    }
  };

  const runTest = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    // A test is an "about to listen" moment: make sure the shared
    // floor is fresh (TTL-throttled inside; a failed mount fetch
    // retries here instead of stranding the panel floorless).
    void refreshCommandFloor();
    const personal = matchPersonalCommand(book, trimmed);
    const res = parseCommandLine(trimmed, lang, squadRefs, null, book, null, loadCommandFloor());
    if (res.community && res.heard) {
      setTestLine(
        t("cmd.testMatchedCommunity", "Heard you — that's a SHARED phrase: players everywhere taught the ear those words for: {orders}.", {
          orders: [...new Set(res.orders.map((o) => o.kind))].join(", "),
        }),
      );
    } else if (personal && res.heard) {
      setTestedEntryId(personal.id);
      setTestLine(
        t("cmd.testMatchedYours", "Heard you — “{phrase}” is YOUR phrase: {action}.", {
          phrase: personal.phrase,
          action: personalActionLabel(t, personal),
        }),
      );
      maybeConfigured(book, personal.id);
    } else if (res.heard && res.orders.length > 0) {
      const names = [...new Set(res.orders.map((o) => ("squadName" in o ? o.squadName : "")).filter(Boolean))];
      setTestLine(
        t("cmd.testMatchedStandard", "Heard you — that's a standard order: {orders}{who}.", {
          orders: [...new Set(res.orders.map((o) => o.kind))].join(", "),
          who: names.length > 0 ? ` (${names.join(", ")})` : "",
        }),
      );
    } else {
      setTestLine(t("cmd.testNotHeard", "Not heard — no order is in that line. Nothing would move."));
    }
  };

  const mic = useVoiceMic(
    lang,
    (transcript) => {
      const mode = modeRef.current;
      if (mode === "enroll") {
        setHeardPhrase(transcript);
        setPhase("confirm");
        setNote(null);
      } else if (mode === "test") {
        runTest(transcript);
      } else {
        // Squad naming by voice: the heard phrase becomes the name
        // (through the rename door, where the host carries one) AND
        // the spoken alias the ear matches it by.
        const vector = nameVectorRef.current;
        const clean = sanitizeSquadName(transcript);
        if (onRenameSquad && clean) onRenameSquad(vector, clean);
        const r = enrollSquadAlias(book, vector, transcript);
        if (r.ok) {
          commitBook(r.book);
          setNote(t("cmd.nameSaved", "Saved — that squad answers to the name as you say it."));
        } else {
          setNote(r.reason);
        }
      }
    },
    () => battleSfx.blip(),
  );

  const startMic = (mode: MicMode, vector?: ManeuverVector) => {
    modeRef.current = mode;
    if (vector) nameVectorRef.current = vector;
    setNote(null);
    mic.toggle();
  };

  const saveEnrollment = () => {
    const r = enrollCommand(book, {
      phrase: heardPhrase,
      kind,
      addressee,
      ...(kind === "move" ? { dir, paces } : {}),
      ...(kind === "fallback" ? { paces } : {}),
      ...(kind === "cover" ? { coverVector } : {}),
    });
    if (!r.ok) {
      setNote(r.reason);
      return;
    }
    commitBook(r.book);
    if (r.entry) shareCommand(r.entry);
    setPhase("pick");
    setHeardPhrase("");
    setTypedPhrase("");
    setNote(t("cmd.saved", "Saved. Say it in comms and the order is given — your words, your order."));
    maybeConfigured(r.book, testedEntryId);
  };

  const listeningFor = mic.listening ? modeRef.current : null;

  return (
    <div data-testid="your-commands" className="flex flex-col gap-4 text-left">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">{t("cmd.title", "🎙 Your Commands")}</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-white/65">
            {t("cmd.intro", "The game learns YOUR voice. Record the words you would say for an order — your dialect is the key, not an error. Your phrases are heard first; the standard commands are the floor under them.")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openWindow("commands")}
          data-testid="cmd-open-list"
          className="min-h-[44px] shrink-0 rounded-lg border border-cyan-300/40 bg-cyan-300/10 px-3 text-[11px] font-bold text-cyan-100 active:scale-[0.97]"
        >
          {t("cmd.openList", "📜 Commands list")}
        </button>
      </div>

      {/* The shared comms pool — sharing stands ON by default under
          this standing notice (owner Nov 12 2026). The notice is the
          consent surface: plain, visible, and the switch right here. */}
      <div className="rounded-xl border border-cyan-300/25 bg-cyan-300/5 px-3 py-3" data-testid="cmd-pool">
        <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-200/90">
          {t("cmd.pool.title", "🌐 Sharing your commands")}
        </p>
        <p className="mt-1 text-[11px] leading-snug text-white/70" data-testid="cmd-pool-notice">
          {t("cmd.pool.notice", "Sharing is ON. Your enrolled phrases — the words, and the order they stand for — are shared so the game's ear learns how everybody talks. Only words travel; your voice never leaves your phone. Phrases many players share for the same order join the shared list every player hears. Your own words always win on your side. Don't want it? Turn it off right here — everything you shared is withdrawn.")}
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={shareOn}
          onClick={toggleShare}
          data-testid="cmd-pool-switch"
          data-on={shareOn ? "yes" : "no"}
          className={`mt-2 flex min-h-[44px] w-full items-center justify-between rounded-lg border px-3 text-[12px] font-bold active:scale-[0.98] ${shareOn ? "border-cyan-300/60 bg-cyan-300/15 text-cyan-100" : "border-white/20 bg-black/40 text-white/70"}`}
        >
          <span>{shareOn ? t("cmd.pool.switchOn", "Sharing: ON") : t("cmd.pool.switchOff", "Sharing: OFF")}</span>
          <span aria-hidden="true">{shareOn ? "●" : "○"}</span>
        </button>
        <p className="mt-1.5 text-[11px] leading-snug text-white/55" data-testid="cmd-pool-status">
          {shareOn
            ? t("cmd.pool.onLine", "Your commands are helping teach the game's ear.")
            : t("cmd.pool.offLine", "Sharing is off — nothing you enroll is shared, and everything you shared before has been withdrawn.")}
        </p>
      </div>

      {/* The standard floor */}
      <details className="rounded-xl bg-white/5 px-3 py-2">
        <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-white/70">
          {t("cmd.standardTitle", "Standard commands")}
        </summary>
        <ul className="mt-2 flex flex-col gap-1.5">
          {STANDARD_COMMANDS.map((c) => (
            <li key={c.id} className="text-[11px] leading-snug">
              <span className="font-semibold text-white">{t(c.sayKey, c.sayFallback)}</span>{" "}
              <span className="text-white/60">— {t(c.doesKey, c.doesFallback)}</span>
            </li>
          ))}
        </ul>
      </details>

      {/* Add your own */}
      <div className="rounded-xl border border-amber-300/25 bg-amber-300/5 px-3 py-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200/90">
          {t("cmd.addTitle", "Add your own command")}
        </p>
        <p className="mt-1 text-[11px] text-white/60">{t("cmd.addStep1", "1 — Pick the order it stands for:")}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="cmd-action-picker">
          {ACTION_DEFS.map((a) => (
            <button
              key={a.kind}
              type="button"
              onClick={() => setKind(a.kind)}
              aria-pressed={kind === a.kind}
              className={`min-h-[40px] rounded-lg border px-2.5 text-[11px] font-semibold active:scale-[0.97] ${kind === a.kind ? "border-amber-300/70 bg-amber-300/20 text-amber-100" : "border-white/15 bg-black/40 text-white/75"}`}
            >
              {t(a.key, a.fallback)}
            </button>
          ))}
        </div>
        <p className="mt-2.5 text-[11px] text-white/60">{t("cmd.addStep2", "2 — Who hears it:")}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setAddressee("all")} aria-pressed={addressee === "all"} className={`min-h-[40px] rounded-lg border px-2.5 text-[11px] font-semibold active:scale-[0.97] ${addressee === "all" ? "border-amber-300/70 bg-amber-300/20 text-amber-100" : "border-white/15 bg-black/40 text-white/75"}`}>
            {t("cmd.who.all", "All squads")}
          </button>
          <button type="button" onClick={() => setAddressee("selected")} aria-pressed={addressee === "selected"} className={`min-h-[40px] rounded-lg border px-2.5 text-[11px] font-semibold active:scale-[0.97] ${addressee === "selected" ? "border-amber-300/70 bg-amber-300/20 text-amber-100" : "border-white/15 bg-black/40 text-white/75"}`}>
            {t("cmd.who.selectedBtn", "The selected squad")}
          </button>
          {SQUAD_VECTORS.map((v) => (
            <button key={v} type="button" onClick={() => setAddressee(v)} aria-pressed={addressee === v} className={`min-h-[40px] rounded-lg border px-2.5 text-[11px] font-semibold active:scale-[0.97] ${addressee === v ? "border-amber-300/70 bg-amber-300/20 text-amber-100" : "border-white/15 bg-black/40 text-white/75"}`}>
              {nameOfSquad(squads, v)}
            </button>
          ))}
        </div>
        {kind === "move" && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {(["north", "south", "east", "west"] as const).map((d) => (
              <button key={d} type="button" onClick={() => setDir(d)} aria-pressed={dir === d} className={`min-h-[36px] rounded-lg border px-2.5 text-[11px] font-semibold ${dir === d ? "border-amber-300/70 bg-amber-300/20 text-amber-100" : "border-white/15 bg-black/40 text-white/75"}`}>
                {t(`voice.dir${d.charAt(0).toUpperCase()}${d.slice(1)}`, d)}
              </button>
            ))}
            <label className="flex items-center gap-1 text-[11px] text-white/70">
              {t("cmd.paces", "paces")}
              <input type="number" min={1} max={200} value={paces} onChange={(e) => setPaces(Math.max(1, Math.min(200, Number(e.target.value) || 20)))} className="w-16 rounded-md border border-white/20 bg-black/50 px-2 py-1.5 text-white" />
            </label>
          </div>
        )}
        {kind === "fallback" && (
          <label className="mt-2 flex items-center gap-1 text-[11px] text-white/70">
            {t("cmd.paces", "paces")}
            <input type="number" min={1} max={200} value={paces} onChange={(e) => setPaces(Math.max(1, Math.min(200, Number(e.target.value) || 20)))} className="w-16 rounded-md border border-white/20 bg-black/50 px-2 py-1.5 text-white" />
          </label>
        )}
        {kind === "cover" && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-white/60">{t("cmd.coverWho", "Covering:")}</span>
            {SQUAD_VECTORS.filter((v) => v !== addressee).map((v) => (
              <button key={v} type="button" onClick={() => setCoverVector(v)} aria-pressed={coverVector === v} className={`min-h-[36px] rounded-lg border px-2.5 text-[11px] font-semibold ${coverVector === v ? "border-amber-300/70 bg-amber-300/20 text-amber-100" : "border-white/15 bg-black/40 text-white/75"}`}>
                {nameOfSquad(squads, v)}
              </button>
            ))}
          </div>
        )}

        {phase === "pick" ? (
          <>
            <p className="mt-2.5 text-[11px] text-white/60">{t("cmd.addStep3", "3 — Say it in your own words:")}</p>
            <button
              type="button"
              onClick={() => startMic("enroll")}
              data-testid="cmd-record"
              data-listening={listeningFor === "enroll" ? "yes" : "no"}
              className={`mt-1.5 flex min-h-[56px] w-full items-center justify-center rounded-xl border text-sm font-bold active:scale-[0.98] ${listeningFor === "enroll" ? "animate-pulse border-rose-400/80 bg-rose-500/25 text-rose-100" : "border-rose-300/50 bg-rose-400/15 text-rose-100"}`}
            >
              {listeningFor === "enroll" ? t("cmd.listening", "🔴 Listening… tap to stop") : t("cmd.record", "🎙 Record your phrase")}
            </button>
            <div className="mt-2 flex gap-1.5">
              <input
                value={typedPhrase}
                onChange={(e) => setTypedPhrase(e.target.value)}
                placeholder={t("cmd.typePhrase", "No mic? Type the phrase you will say")}
                data-testid="cmd-type-phrase"
                className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/20 bg-black/50 px-2.5 text-[13px] text-white placeholder:text-white/35"
              />
              <button
                type="button"
                disabled={typedPhrase.trim().length === 0}
                onClick={() => { setHeardPhrase(typedPhrase.trim()); setPhase("confirm"); setNote(null); }}
                data-testid="cmd-use-typed"
                className="min-h-[44px] shrink-0 rounded-lg border border-white/25 bg-white/10 px-3 text-[11px] font-bold text-white disabled:opacity-40 active:scale-[0.97]"
              >
                {t("cmd.useTyped", "Use this phrase")}
              </button>
            </div>
          </>
        ) : (
          <div className="mt-2.5 rounded-lg bg-black/50 px-3 py-2.5" data-testid="cmd-confirm">
            <p className="text-[11px] text-white/60">{t("cmd.heardYou", "I heard you say:")}</p>
            <p className="mt-0.5 text-base font-bold text-white" data-testid="cmd-heard-phrase">“{heardPhrase}”</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" onClick={saveEnrollment} data-testid="cmd-save" className="min-h-[44px] rounded-lg border border-emerald-300/60 bg-emerald-400/20 px-4 text-[12px] font-bold text-emerald-100 active:scale-[0.97]">
                {t("cmd.save", "Save it")}
              </button>
              <button type="button" onClick={() => { setPhase("pick"); setHeardPhrase(""); }} className="min-h-[44px] rounded-lg border border-white/25 bg-white/10 px-3 text-[12px] font-semibold text-white active:scale-[0.97]">
                {t("cmd.resay", "Re-say")}
              </button>
              <button type="button" onClick={() => { setPhase("pick"); setHeardPhrase(""); setTypedPhrase(""); }} className="min-h-[44px] rounded-lg border border-white/15 bg-transparent px-3 text-[12px] font-semibold text-white/70 active:scale-[0.97]">
                {t("cmd.cancel", "Cancel")}
              </button>
            </div>
          </div>
        )}
        {mic.note && <p className="mt-2 text-[11px] leading-snug text-rose-200" data-testid="cmd-mic-note">{micNoteText(t, mic.note)}</p>}
        {note && <p className="mt-2 text-[11px] leading-snug text-amber-100" data-testid="cmd-note">{note}</p>}
      </div>

      {/* Test it */}
      <div className="rounded-xl bg-white/5 px-3 py-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">{t("cmd.testTitle", "Test it")}</p>
        <p className="mt-1 text-[11px] text-white/60">{t("cmd.testSub", "Say a phrase — yours or a standard one — and see what the ear matches before you trust it.")}</p>
        <div className="mt-2 flex gap-1.5">
          <button
            type="button"
            onClick={() => startMic("test")}
            data-testid="cmd-test-mic"
            data-listening={listeningFor === "test" ? "yes" : "no"}
            className={`min-h-[44px] shrink-0 rounded-lg border px-3 text-[12px] font-bold active:scale-[0.97] ${listeningFor === "test" ? "animate-pulse border-rose-400/80 bg-rose-500/25 text-rose-100" : "border-cyan-300/40 bg-cyan-300/10 text-cyan-100"}`}
          >
            {listeningFor === "test" ? t("cmd.listening", "🔴 Listening… tap to stop") : t("cmd.testSpeak", "🎙 Speak it")}
          </button>
          <input
            placeholder={t("cmd.testType", "…or type it here")}
            data-testid="cmd-test-type"
            className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/20 bg-black/50 px-2.5 text-[13px] text-white placeholder:text-white/35"
            onKeyDown={(e) => {
              if (e.key === "Enter") runTest((e.target as HTMLInputElement).value);
            }}
          />
          <button
            type="button"
            data-testid="cmd-test-go"
            onClick={(e) => {
              const input = (e.currentTarget.parentElement?.querySelector("input") as HTMLInputElement | null);
              if (input) runTest(input.value);
            }}
            className="min-h-[44px] shrink-0 rounded-lg border border-white/25 bg-white/10 px-3 text-[11px] font-bold text-white active:scale-[0.97]"
          >
            {t("cmd.testGo", "Test")}
          </button>
        </div>
        {testLine && <p className="mt-2 text-[12px] leading-snug text-cyan-100" data-testid="cmd-test-result">{testLine}</p>}
      </div>

      {/* Your entries */}
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">{t("cmd.yoursTitle", "Your commands")}</p>
        {book.commands.length === 0 ? (
          <p className="mt-1.5 text-[11px] text-white/55">{t("cmd.yoursNonePanel", "None yet — record your first phrase above.")}</p>
        ) : (
          <ul className="mt-1.5 flex flex-col gap-1.5" data-testid="cmd-entries">
            {book.commands.map((c) => (
              <li key={c.id} className="flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-white">“{c.phrase}”</p>
                  <p className="text-[11px] text-white/60">{personalActionLabel(t, c)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { retractCommand(c); commitBook(deleteCommand(book, c.id)); }}
                  data-testid="cmd-delete"
                  aria-label={t("cmd.delete", "Delete")}
                  className="min-h-[40px] shrink-0 rounded-lg border border-white/15 bg-black/40 px-2.5 text-[11px] font-semibold text-white/75 active:scale-[0.97]"
                >
                  {t("cmd.delete", "Delete")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Squad naming */}
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">{t("cmd.namesTitle", "Squad names — say them, and the ear knows them")}</p>
        <p className="mt-1 text-[11px] leading-snug text-white/60">
          {t("cmd.namesSub", "Name a squad here and it becomes an address: “Dream Squad, return fire.” Record the name in your voice so the ear matches how YOU say it.")}
        </p>
        <ul className="mt-2 flex flex-col gap-2">
          {SQUAD_VECTORS.map((v) => {
            const current = nameOfSquad(squads, v);
            const alias = book.squadAliases[v];
            return (
              <li key={v} className="rounded-lg bg-white/5 px-2.5 py-2" data-testid={`cmd-name-${v}`}>
                <p className="text-[12px] font-semibold text-white">{current}</p>
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    value={nameDrafts[v] ?? ""}
                    onChange={(e) => setNameDrafts((d) => ({ ...d, [v]: e.target.value }))}
                    placeholder={current}
                    data-testid={`cmd-name-input-${v}`}
                    className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-white/20 bg-black/50 px-2.5 text-[12px] text-white placeholder:text-white/35"
                  />
                  <button
                    type="button"
                    data-testid={`cmd-name-save-${v}`}
                    disabled={!onRenameSquad || (nameDrafts[v] ?? "").trim().length === 0}
                    onClick={() => {
                      const clean = sanitizeSquadName(nameDrafts[v] ?? "");
                      if (onRenameSquad && clean) {
                        onRenameSquad(v, clean);
                        const r = enrollSquadAlias(book, v, clean);
                        if (r.ok) commitBook(r.book);
                        setNameDrafts((d) => ({ ...d, [v]: "" }));
                      }
                    }}
                    className="min-h-[40px] shrink-0 rounded-lg border border-white/25 bg-white/10 px-2.5 text-[11px] font-bold text-white disabled:opacity-40 active:scale-[0.97]"
                  >
                    {t("cmd.nameSave", "Save name")}
                  </button>
                  <button
                    type="button"
                    data-testid={`cmd-name-mic-${v}`}
                    onClick={() => startMic("name", v)}
                    className={`min-h-[40px] shrink-0 rounded-lg border px-2.5 text-[11px] font-bold active:scale-[0.97] ${listeningFor === "name" && nameVectorRef.current === v ? "animate-pulse border-rose-400/80 bg-rose-500/25 text-rose-100" : "border-rose-300/40 bg-rose-400/10 text-rose-100"}`}
                  >
                    🎙 {t("cmd.nameSay", "Say it")}
                  </button>
                </div>
                {alias && (
                  <p className="mt-1 text-[10px] text-amber-200/80">
                    {t("cmd.aliasLine", "The ear knows it as you say it: “{alias}”", { alias })}
                  </p>
                )}
                {!onRenameSquad && (
                  <p className="mt-1 text-[10px] text-white/45">
                    {t("cmd.namesSeam", "Names themselves are edited in Formations — here you enroll how the name sounds in your voice.")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
