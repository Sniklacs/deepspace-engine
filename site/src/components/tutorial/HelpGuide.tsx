// HelpGuide.tsx — THE HELM OFFICER, STANDING (owner, Nov 22 2026).
//
// The tutorial dude rebuilt to Hans's ruling: he STANDS in every
// room — a small tappable figure with his face — and he does NOT
// pop up or speak unprompted. Tapping him opens the help window:
// a search field over the destination index (game/help-guide.ts);
// picking a destination DIRECTS the player to the spot (the ring
// stands on it on arrival), and on arrival he asks ONCE if they
// want to be shown how to use it. Yes → a short show-through of
// the surface's real verbs. No → he steps back and never nags.
//
// His other two jobs ride the same figure, under the same law:
//  - REPORTS: completions are SPOKEN in the generic officer voice
//    (game/voice-chat/officer.ts) — never pop-up cards.
//  - DIRECTION: one standing suggestion line at a time, grounded
//    in the colony's real state (game/officer-director.ts), with
//    a GO door to the current step. He never interrupts a fight
//    and never covers a door: the strip stands down in ground
//    mode, and the battle scene covers the shell outright.
//
// The Settings toggle `adjutantPopups` is HIM, whole: OFF renders
// nothing anywhere — no figure, no strip, no voice.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { adjutantPortrait } from "../../game/adjutant";
import { usePlayerAdjutant } from "../usePlayerAdjutant";
import { deviceServerSnapshot, deviceSnapshot, subscribeDevice } from "../../game/i18n/device";
import { translate } from "../../game/i18n/translate";
import { helpDestination, searchHelpDestinations } from "../../game/help-guide";
import {
  acceptHelpOffer,
  clearHelpArrival,
  endHelpWalk,
  helpWalkBack,
  helpWalkNext,
  queueHelpWalk,
  refuseHelpOffer,
  requestHelpBack,
  requestHelpGo,
  getHelpGuideState,
  markHelpSoloDone,
  requestOfficerCourse,
  useHelpGuideState,
  waveHelpSuggestion,
} from "../../game/help-guide-store";
import { closeWindow, openWindow } from "../../game/windows/window-store";
import type { WindowCtx } from "../windows/WindowHost";
import { completionReports, officerSuggestion, provenDestinations, reportDestination } from "../../game/officer-director";
import { courseLedger, techDisplayName } from "../../game/officer-course";
import { officerLastSpoken, speakOfficerText } from "../../game/voice-chat/officer";
import { sound } from "../../game/sound";
import type { GameState } from "../../game/types";

function useOfficerSettings(): { on: boolean; lang: string } {
  const device = useSyncExternalStore(subscribeDevice, deviceSnapshot, deviceServerSnapshot);
  return { on: device.adjutantPopups !== false, lang: device.lang ?? "en" };
}

function tt(lang: string, key: string, fallback: string, params?: Parameters<typeof translate>[3]): string {
  return translate(lang, key, fallback, params);
}

// ------------------------------------------------------------------
// The standing figure. Small, out of the way, his face. Renders
// NOTHING when the toggle is off — gone, not muted.
// ------------------------------------------------------------------
export function HelpGuideButton({
  testid,
  style,
  size = 44,
  hudChrome = false,
}: {
  testid: string;
  style?: React.CSSProperties;
  size?: number;
  /** Ground HUD law: ride the hot switch with the other doors. */
  hudChrome?: boolean;
}) {
  const { on, lang } = useOfficerSettings();
  const adjutant = usePlayerAdjutant();
  if (!on) return null;
  return (
    <button
      type="button"
      data-testid={testid}
      {...(hudChrome ? { "data-hud-chrome": "" } : {})}
      aria-label={tt(lang, "help.openLabel", "Helm officer — help")}
      onClick={() => {
        sound.click();
        openWindow("help-guide");
      }}
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        padding: 0,
        overflow: "hidden",
        border: "2px solid rgba(251,191,36,0.85)",
        background: "rgba(12,14,22,0.88)",
        boxShadow: "0 4px 14px rgba(0,0,0,0.45)",
        cursor: "pointer",
        flex: "0 0 auto",
        ...style,
      }}
    >
      <img
        src={adjutantPortrait(adjutant)}
        alt=""
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        draggable={false}
      />
    </button>
  );
}

// ------------------------------------------------------------------
// The help window body: search + the destination index + the
// standing course line. Player-opened only (Window Law).
// ------------------------------------------------------------------
export function HelpGuideBody({ windowId, ctx }: { windowId: string; ctx: WindowCtx | null }) {
  const { lang } = useOfficerSettings();
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchHelpDestinations(query), [query]);
  const course = ctx?.state.officerCourse ?? null;

  const go = (destId: string, showMe: boolean) => {
    if (showMe) queueHelpWalk(destId);
    closeWindow(windowId);
    requestHelpGo(destId);
  };

  return (
    <div data-testid="help-guide-body" style={{ display: "flex", flexDirection: "column", gap: 8, padding: 10, minWidth: 260 }}>
      <input
        data-testid="help-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={tt(lang, "help.searchPlaceholder", "What are you looking for?")}
        aria-label={tt(lang, "help.searchPlaceholder", "What are you looking for?")}
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: "8px 10px",
          borderRadius: 8,
          border: "1px solid rgba(148,163,184,0.4)",
          background: "rgba(2,6,16,0.6)",
          color: "#e2e8f0",
          fontSize: 14,
        }}
      />
      {course && (
        <button
          type="button"
          data-testid="help-course-line"
          onClick={() => openWindow("officer-course")}
          style={{
            textAlign: "left",
            padding: "7px 9px",
            borderRadius: 8,
            border: "1px solid rgba(251,191,36,0.5)",
            background: "rgba(251,191,36,0.08)",
            color: "#fde68a",
            fontSize: 12.5,
            cursor: "pointer",
          }}
        >
          {tt(lang, "help.courseLine", `Course standing: {goal} — {n} steps. Tap to read it.`, {
            goal: techDisplayName(course.goalTechId),
            n: course.steps.length,
          })}
        </button>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 4, overflowY: "auto", maxHeight: 380 }}>
        {results.map((d) => (
          <div
            key={d.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "7px 9px",
              borderRadius: 8,
              border: "1px solid rgba(148,163,184,0.22)",
              background: "rgba(15,23,42,0.55)",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#f1f5f9", fontSize: 13.5, fontWeight: 600 }}>
                {tt(lang, `help.dest.${d.id}.name`, d.name)}
              </div>
              <div style={{ color: "#94a3b8", fontSize: 12 }}>{tt(lang, `help.dest.${d.id}.blurb`, d.blurb)}</div>
            </div>
            <button
              type="button"
              data-testid={`help-show-${d.id}`}
              onClick={() => go(d.id, true)}
              style={{
                padding: "6px 8px",
                borderRadius: 7,
                border: "1px solid rgba(148,163,184,0.45)",
                background: "transparent",
                color: "#cbd5e1",
                fontSize: 12,
                cursor: "pointer",
                flex: "0 0 auto",
              }}
            >
              {tt(lang, "help.showMe", "Show me")}
            </button>
            <button
              type="button"
              data-testid={`help-go-${d.id}`}
              onClick={() => go(d.id, false)}
              style={{
                padding: "6px 10px",
                borderRadius: 7,
                border: "1px solid rgba(251,191,36,0.7)",
                background: "rgba(251,191,36,0.16)",
                color: "#fde68a",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                flex: "0 0 auto",
              }}
            >
              {tt(lang, "help.go", "GO")}
            </button>
          </div>
        ))}
        {results.length === 0 && (
          <div style={{ color: "#94a3b8", fontSize: 12.5, padding: "6px 2px" }}>
            {tt(lang, "help.noMatch", "Nothing by that name. Try a plainer word — a place, a thing, a job.")}
          </div>
        )}
      </div>
      <div style={{ color: "#64748b", fontSize: 11.5 }}>
        {tt(lang, "help.standingLine", "I stand in every room. Tap my face any time — I will take you to the spot.")}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// The course window body: the ledger he keeps. DONE / RUNNING /
// NEXT / WAITING, one fact per line, the goal at the top.
// ------------------------------------------------------------------
export function OfficerCourseBody({ ctx }: { ctx: WindowCtx }) {
  const { lang } = useOfficerSettings();
  const state = ctx.state;
  const course = state.officerCourse ?? null;
  const suggestion = useMemo(() => officerSuggestion(state), [state]);

  if (!course) {
    return (
      <div data-testid="officer-course-body" style={{ padding: 12, minWidth: 260, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ color: "#e2e8f0", fontSize: 13.5 }}>
          {tt(lang, "help.courseEmpty", "No course laid in. Pick a goal and I will chart the road — research first, in order — and work it without your bookkeeping.")}
        </div>
        {suggestion?.courseGoalTechId && (
          <button
            type="button"
            data-testid="officer-course-lay-in"
            onClick={() => requestOfficerCourse("set", suggestion.courseGoalTechId)}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid rgba(251,191,36,0.7)",
              background: "rgba(251,191,36,0.14)",
              color: "#fde68a",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            {tt(lang, "help.courseLayIn", `Lay in the course to {goal}`, { goal: techDisplayName(suggestion.courseGoalTechId) })}
            {suggestion.why ? <div style={{ color: "#fcd34d", fontSize: 12, fontWeight: 400, marginTop: 3 }}>{suggestion.why}</div> : null}
          </button>
        )}
      </div>
    );
  }

  const ledger = courseLedger(state);
  const statusWord = (s: string) =>
    s === "done"
      ? tt(lang, "help.courseDone", "DONE")
      : s === "running"
        ? tt(lang, "help.courseRunning", "RUNNING")
        : s === "next"
          ? tt(lang, "help.courseNext", "NEXT")
          : tt(lang, "help.courseWaiting", "WAITING");
  return (
    <div data-testid="officer-course-body" style={{ padding: 12, minWidth: 260, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ color: "#f1f5f9", fontSize: 14, fontWeight: 700 }}>
        {tt(lang, "help.courseGoal", `Course: {goal}`, { goal: techDisplayName(course.goalTechId) })}
      </div>
      {ledger.map((row) => (
        <div
          key={row.techId}
          data-testid={`officer-course-step-${row.techId}`}
          style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#e2e8f0" }}
        >
          <span
            style={{
              flex: "0 0 74px",
              fontSize: 11,
              fontWeight: 700,
              color: row.status === "done" ? "#4ade80" : row.status === "running" ? "#fbbf24" : "#94a3b8",
            }}
          >
            {statusWord(row.status)}
          </span>
          <span style={{ flex: 1 }}>{techDisplayName(row.techId)}</span>
          {row.status !== "done" && row.status !== "running" && (
            <button
              type="button"
              data-testid={`officer-course-drop-${row.techId}`}
              onClick={() => requestOfficerCourse("drop", row.techId)}
              style={{
                padding: "3px 8px",
                borderRadius: 6,
                border: "1px solid rgba(148,163,184,0.4)",
                background: "transparent",
                color: "#cbd5e1",
                fontSize: 11.5,
                cursor: "pointer",
              }}
            >
              {tt(lang, "help.courseDrop", "Drop")}
            </button>
          )}
        </div>
      ))}
      {course.waitingReason && (
        <div style={{ color: "#fca5a5", fontSize: 12.5 }}>
          {tt(lang, "help.courseWaitingReason", `Waiting — {reason}`, { reason: course.waitingReason })}
        </div>
      )}
      <button
        type="button"
        data-testid="officer-course-clear"
        onClick={() => requestOfficerCourse("clear")}
        style={{
          marginTop: 4,
          padding: "7px 10px",
          borderRadius: 8,
          border: "1px solid rgba(248,113,113,0.55)",
          background: "transparent",
          color: "#fca5a5",
          fontSize: 12.5,
          cursor: "pointer",
          alignSelf: "flex-start",
        }}
      >
        {tt(lang, "help.courseClear", "Clear the course")}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------
// The host: arrival ring + the one-time offer + the show-through
// card + the director's standing line + the spoken reports.
// Mounted by AppShell (shell surfaces). Ground/battle surfaces get
// the standing figure only — reports and suggestions wait for the
// shell, so he never interrupts a fight.
// ------------------------------------------------------------------
export function HelpGuideHost({ state, groundMode, doorStands }: { state: GameState | null; groundMode: boolean; doorStands?: boolean }) {
  const { on, lang } = useOfficerSettings();
  const ui = useHelpGuideState();
  const adjutant = usePlayerAdjutant();
  const [whyOpen, setWhyOpen] = useState(false);

  // -- the arrival ring (and each walk step's ring) --
  const ringSelector = useMemo(() => {
    if (ui.walkDestId) {
      const dest = helpDestination(ui.walkDestId);
      return dest?.showThrough[ui.walkStep]?.point ?? dest?.anchor ?? null;
    }
    if (ui.arrivalDestId) return helpDestination(ui.arrivalDestId)?.anchor ?? null;
    return null;
  }, [ui.walkDestId, ui.walkStep, ui.arrivalDestId]);

  useEffect(() => {
    if (!ringSelector) return;
    let el: Element | null = null;
    let cancelled = false;
    const t0 = window.setTimeout(() => {
      if (cancelled) return;
      el = document.querySelector(ringSelector);
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        el.classList.add("adjutant-point");
      }
    }, 380);
    const t1 = window.setTimeout(() => {
      el?.classList.remove("adjutant-point");
      if (!ui.walkDestId) clearHelpArrival();
    }, 4600);
    return () => {
      cancelled = true;
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      el?.classList.remove("adjutant-point");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ringSelector]);

  // -- the director: one suggestion, spoken once per key --
  const suggestion = useMemo(
    () => (on && state && !groundMode ? officerSuggestion(state) : null),
    [on, state, groundMode],
  );
  const spokenKeys = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!suggestion) return;
    if (ui.suggestionWavedKey === suggestion.key) return;
    if (spokenKeys.current.has(suggestion.key)) return;
    spokenKeys.current.add(suggestion.key);
    speakOfficerText(lang, tt(lang, suggestion.lineKey, suggestion.line, suggestion.params));
    mirrorSpeechForRig();
  }, [suggestion, ui.suggestionWavedKey, lang]);

  // -- the fade: state evidence of work done unaided retires his
  //    offer to teach that place (Hans, Nov 22 ~11:43). Runs whether
  //    or not he stands — the record is the session's, not the
  //    figure's — and is idempotent on every read.
  useEffect(() => {
    if (!state) return;
    for (const destId of provenDestinations(state)) markHelpSoloDone(destId);
  }, [state]);

  // -- the reports: what finished since the last read, spoken --
  const prevState = useRef<GameState | null>(null);
  const pendingReports = useRef<string[]>([]);
  useEffect(() => {
    if (!state) return;
    const prev = prevState.current;
    prevState.current = state;
    if (!on) return;
    if (prev && prev !== state) {
      for (const r of completionReports(prev, state)) {
        pendingReports.current.push(tt(lang, r.lineKey, r.line, r.params));
        // A completion that lands with no show-through running for
        // its place was done solo — the fade records it too (a pack
        // build landing is the proof state alone cannot keep).
        const dest = reportDestination(r.lineKey);
        if (dest && getHelpGuideState().walkDestId !== dest) markHelpSoloDone(dest);
      }
    }
    if (!groundMode && pendingReports.current.length > 0) {
      const lines = pendingReports.current.splice(0, pendingReports.current.length);
      // One line per completion, in order; the seam's cancel-replace
      // keeps only the freshest audible if they land together — the
      // text record (officerLastSpoken + the colony log) keeps each.
      for (const line of lines) speakOfficerText(lang, line);
      mirrorSpeechForRig();
    }
  }, [state, on, groundMode, lang]);

  if (!on) return null;

  const offerDest = ui.offerDestId ? helpDestination(ui.offerDestId) : null;
  // THE DOOR VETO (Nov 29 2026, Hans's live report): the suggestion
  // and offer cards stand fixed at bottom-left — the exact corner
  // where the Cradle scene docks its "Step onto the home ground"
  // door. On every fresh colony load the standing suggestion (the
  // "Armory needs 6 codices" card) sat OVER that door and ate its
  // mouse clicks; the door read as dead until the card was waved
  // off. While the colony tab stands (doorStands), both cards WAIT
  // — hidden, not dismissed, their standing state untouched, the
  // FirstRunNudge story-veto discipline — and stand again the
  // moment the player leaves the colony tab. The officer's figure
  // and button are untouched; only the cards yield the door.
  const showSuggestion =
    !doorStands && !groundMode && suggestion && ui.suggestionWavedKey !== suggestion.key && !ui.offerOpen && !ui.walkDestId;

  return (
    <>
      {/* the standing suggestion — one line, a GO door, a wave-off */}
      {showSuggestion && (
        <div
          data-testid="officer-suggestion"
          data-suggestion-key={suggestion.key}
          style={{
            position: "fixed",
            left: 10,
            bottom: 76,
            zIndex: 45,
            display: "flex",
            alignItems: "center",
            gap: 8,
            maxWidth: "min(520px, calc(100vw - 90px))",
            padding: "7px 9px",
            borderRadius: 10,
            border: "1px solid rgba(251,191,36,0.45)",
            background: "rgba(10,12,20,0.92)",
            boxShadow: "0 6px 18px rgba(0,0,0,0.5)",
          }}
        >
          <img src={adjutantPortrait(adjutant)} alt="" style={{ width: 26, height: 26, borderRadius: "50%", objectFit: "cover", flex: "0 0 auto" }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ color: "#e2e8f0", fontSize: 12.5, lineHeight: 1.35 }}>
              {tt(lang, suggestion.lineKey, suggestion.line, suggestion.params)}
            </div>
            {whyOpen && suggestion.why && (
              <div style={{ color: "#fcd34d", fontSize: 12, marginTop: 2 }}>{suggestion.why}</div>
            )}
          </div>
          {suggestion.why && (
            <button
              type="button"
              data-testid="officer-suggestion-why"
              onClick={() => setWhyOpen((v) => !v)}
              style={{ flex: "0 0 auto", padding: "5px 7px", borderRadius: 7, border: "1px solid rgba(148,163,184,0.4)", background: "transparent", color: "#cbd5e1", fontSize: 11.5, cursor: "pointer" }}
            >
              {tt(lang, "help.why", "Why")}
            </button>
          )}
          {suggestion.courseGoalTechId && (
            <button
              type="button"
              data-testid="officer-suggestion-course"
              onClick={() => requestOfficerCourse("set", suggestion.courseGoalTechId)}
              style={{ flex: "0 0 auto", padding: "6px 8px", borderRadius: 7, border: "1px solid rgba(148,163,184,0.5)", background: "transparent", color: "#e2e8f0", fontSize: 11.5, cursor: "pointer" }}
            >
              {tt(lang, "help.layCourse", "Lay in course")}
            </button>
          )}
          <button
            type="button"
            data-testid="officer-suggestion-go"
            onClick={() => requestHelpGo(suggestion.goDest)}
            style={{ flex: "0 0 auto", padding: "6px 10px", borderRadius: 7, border: "1px solid rgba(251,191,36,0.75)", background: "rgba(251,191,36,0.16)", color: "#fde68a", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            {tt(lang, "help.go", "GO")}
          </button>
          <button
            type="button"
            data-testid="officer-suggestion-wave"
            aria-label={tt(lang, "help.waveOff", "Not now")}
            onClick={() => waveHelpSuggestion(suggestion.key)}
            style={{ flex: "0 0 auto", padding: "5px 7px", borderRadius: 7, border: "none", background: "transparent", color: "#94a3b8", fontSize: 13, cursor: "pointer" }}
          >
            ✕
          </button>
        </div>
      )}

      {/* the one-time offer, on arrival */}
      {!doorStands && ui.offerOpen && offerDest && (
        <div
          data-testid="help-offer"
          style={{
            position: "fixed",
            left: 10,
            bottom: 76,
            zIndex: 46,
            display: "flex",
            alignItems: "center",
            gap: 9,
            maxWidth: "min(480px, calc(100vw - 90px))",
            padding: "9px 11px",
            borderRadius: 12,
            border: "1px solid rgba(251,191,36,0.6)",
            background: "rgba(10,12,20,0.95)",
            boxShadow: "0 8px 22px rgba(0,0,0,0.55)",
          }}
        >
          <img src={adjutantPortrait(adjutant)} alt="" style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", flex: "0 0 auto" }} />
          <div style={{ color: "#e2e8f0", fontSize: 13 }}>
            {tt(lang, "help.offerAsk", `You're at {place}. Want me to show you how to use it?`, {
              place: tt(lang, `help.dest.${offerDest.id}.name`, offerDest.name),
            })}
          </div>
          <button
            type="button"
            data-testid="help-offer-yes"
            onClick={acceptHelpOffer}
            style={{ flex: "0 0 auto", padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(251,191,36,0.8)", background: "rgba(251,191,36,0.18)", color: "#fde68a", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}
          >
            {tt(lang, "help.offerYes", "Show me")}
          </button>
          <button
            type="button"
            data-testid="help-offer-no"
            onClick={refuseHelpOffer}
            style={{ flex: "0 0 auto", padding: "7px 10px", borderRadius: 8, border: "1px solid rgba(148,163,184,0.45)", background: "transparent", color: "#cbd5e1", fontSize: 12.5, cursor: "pointer" }}
          >
            {tt(lang, "help.offerNo", "No")}
          </button>
        </div>
      )}

      {/* the show-through card */}
      {ui.walkDestId && (
        <WalkCard lang={lang} destId={ui.walkDestId} step={ui.walkStep} portrait={adjutantPortrait(adjutant)} />
      )}
    </>
  );
}

function WalkCard({ lang, destId, step, portrait }: { lang: string; destId: string; step: number; portrait: string }) {
  const dest = helpDestination(destId);
  if (!dest) return null;
  const total = dest.showThrough.length;
  const current = dest.showThrough[Math.min(step, total - 1)];
  return (
    <div
      data-testid="help-walk"
      style={{
        position: "fixed",
        left: 10,
        bottom: 76,
        zIndex: 46,
        display: "flex",
        flexDirection: "column",
        gap: 7,
        width: "min(460px, calc(100vw - 90px))",
        padding: "10px 12px",
        borderRadius: 12,
        border: "1px solid rgba(251,191,36,0.6)",
        background: "rgba(10,12,20,0.95)",
        boxShadow: "0 8px 22px rgba(0,0,0,0.55)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <img src={portrait} alt="" style={{ width: 30, height: 30, borderRadius: "50%", objectFit: "cover", flex: "0 0 auto" }} />
        <div style={{ color: "#f1f5f9", fontSize: 13.5, fontWeight: 600 }}>
          {tt(lang, `help.dest.${destId}.name`, dest.name)}
          <span style={{ color: "#94a3b8", fontWeight: 400, fontSize: 12 }}>
            {"  "}· {step + 1} / {total}
          </span>
        </div>
        <button
          type="button"
          data-testid="help-walk-exit"
          onClick={endHelpWalk}
          aria-label={tt(lang, "help.walkExit", "Stop the tour")}
          style={{ marginLeft: "auto", flex: "0 0 auto", padding: "4px 8px", borderRadius: 7, border: "1px solid rgba(148,163,184,0.4)", background: "transparent", color: "#cbd5e1", fontSize: 12, cursor: "pointer" }}
        >
          ✕ {tt(lang, "help.walkExitShort", "Exit")}
        </button>
      </div>
      <div data-testid="help-walk-line" style={{ color: "#e2e8f0", fontSize: 13.5, lineHeight: 1.45 }}>
        {tt(lang, `help.step.${destId}.${step}`, current.line)}
      </div>
      {current.gate && (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ color: "#fca5a5", fontSize: 12.5, flex: 1 }}>{tt(lang, `help.gate.${destId}.${step}`, current.gate.line)}</div>
          <button
            type="button"
            data-testid="help-walk-gate-go"
            onClick={() => {
              endHelpWalk();
              requestHelpGo(current.gate!.goDest);
            }}
            style={{ flex: "0 0 auto", padding: "6px 10px", borderRadius: 7, border: "1px solid rgba(251,191,36,0.75)", background: "rgba(251,191,36,0.16)", color: "#fde68a", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            {tt(lang, "help.go", "GO")}
          </button>
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          data-testid="help-walk-back-step"
          onClick={helpWalkBack}
          disabled={step === 0}
          style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid rgba(148,163,184,0.4)", background: "transparent", color: step === 0 ? "#475569" : "#cbd5e1", fontSize: 12.5, cursor: "pointer" }}
        >
          {tt(lang, "help.walkBack", "Back")}
        </button>
        <button
          type="button"
          data-testid="help-walk-back-origin"
          onClick={() => {
            endHelpWalk();
            requestHelpBack();
          }}
          style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid rgba(148,163,184,0.4)", background: "transparent", color: "#cbd5e1", fontSize: 12.5, cursor: "pointer" }}
        >
          {tt(lang, "help.walkBackOrigin", "Back to where I was")}
        </button>
        <button
          type="button"
          data-testid="help-walk-next"
          onClick={() => helpWalkNext(total)}
          style={{
            marginLeft: "auto",
            padding: "9px 16px",
            borderRadius: 9,
            border: "1px solid rgba(248,113,113,0.9)",
            background: "#b91c1c",
            color: "#fff",
            fontSize: 13.5,
            fontWeight: 800,
            letterSpacing: 0.4,
            cursor: "pointer",
          }}
        >
          {step + 1 >= total ? tt(lang, "help.walkDone", "DONE") : tt(lang, "help.walkNext", "CONTINUE")}
        </button>
      </div>
    </div>
  );
}

/** Mirror the officer's last spoken line onto a window hook so the
 *  glass rig can prove a report fired with the right words (audio
 *  content is judged by the trigger + line text in the rig). */
function mirrorSpeechForRig(): void {
  try {
    const last = officerLastSpoken();
    if (last) (window as unknown as { __officerSpeech?: unknown }).__officerSpeech = last;
  } catch {
    /* rig mirror only */
  }
}
