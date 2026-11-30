// TUTORIAL CARD — the lesson on screen, rebuilt under the owner's
// Nov 11 2026 ruling: SHOW, DON'T WALL.
//
// The speech is PAGED. A step's words arrive in short chunks (framework
// cap: 40 words — game/tutorial/framework.ts §3b), ONE chunk on the card
// at a time, advanced by a BIG RED Continue button spanning the card.
// No step can bury the field under a wall of text again: in the battle
// the card is a bottom strip, and there is no internal scroll for
// speech. The step kinds page like this:
//
//   read   — Continue pages; the last chunk's button is the old honest
//            confirm ("Got it"), same path as always.
//   demo   — Continue pages; the last page offers "Show me": Vaskar
//            PERFORMS the action on the field (the guided-battle host
//            runs the performance) and the performance advances the
//            step. Inside the tutorial only, he opens the boxes himself
//            — the Nov 5–6 "highlight only" doctrine stands everywhere
//            else.
//   event  — Continue pages the speech only; the last page is the
//            "Your move" panel, and DOING the thing remains the only
//            way forward (the do-it-to-advance law, untouched).
//   finish — the last chunk's button completes the act.
//
// While a step stands, the card raises the step's FOCUS — the on-field
// target its words are about — so the battle surface pulses the thing
// he is naming (see game/tutorial/ui-store.ts tutFocus).
//
// THE EXIT LAW APPLIES TO TUTORIALS TOO (owner doctrine): the Leave
// control is always here, and leaving the lessons never ejects the
// player from the game (or the battle) they were in. Skipping a lesson
// is likewise one press, forgiven in the record, never faked.
import { useEffect, useState } from "react";
import { useT } from "../i18n/I18n";
import { adjutantPortrait } from "../../game/adjutant";
import { usePlayerAdjutant } from "../usePlayerAdjutant";
import {
  actById,
  currentLesson,
  currentStep,
  lessonPurposeChunks,
  splitSpeech,
  stepSpeechChunks,
  type TutStep,
} from "../../game/tutorial/framework";
import GestureArt, { type GestureMove } from "./GestureArt";
import { useLocalizedActs } from "./useLocalizedActs";
import {
  confirmCurrentStep,
  demoStepKey,
  exitTutorialRun,
  requestDemoPlay,
  setTutFocus,
  skipCurrentLesson,
  useTutorial,
} from "../../game/tutorial/ui-store";
import { setFoldMode } from "../../game/windows/folding-panel-store";

/** THE ADJUTANT'S VOICE (owner, Nov 1 2026): in the battle act the
 *  lessons are spoken by a person — the commander's adjutant, the same
 *  voice as the comms channel. The lesson text is unchanged; the card
 *  simply carries his face and name, the way a spoken line carries a
 *  speaker. Other acts keep the school's anonymous chalk voice. */
function AdjutantSpeaker({ compact = false }: { compact?: boolean }) {
  const adjutant = usePlayerAdjutant();
  const t = useT();
  return (
    <div className="mb-2 flex items-center gap-2.5" data-testid="tutorial-adjutant-speaker">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={adjutantPortrait(adjutant)}
        alt=""
        className={`${compact ? "h-8 w-8" : "h-10 w-10"} rounded-full border border-amber-200/50 object-cover object-top`}
      />
      <div className="leading-tight">
        <p className={`${compact ? "text-[13px]" : "text-sm"} font-bold text-text-1`}>{adjutant.def.name}</p>
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-200/80">
          {t("tut.ui.adjutantGuide", "Adjutant · your guide")}
        </p>
      </div>
    </div>
  );
}

/** THE WINDOW CHROME (Window Law, owner Nov 2 2026 — stranger run #2:
 *  "I can't move him, I can't size them down, I can't minimize them, I
 *  need him to be able to be removed"). The card is a WINDOW now: this
 *  bar is its drag handle (grab it, the card follows your hand and
 *  stays where you drop it), − folds it to its chip, and ✕ puts it
 *  away to the corner chip — the lessons continue underneath either
 *  way, and a new step badges the chip. LEAVING the lessons entirely
 *  stays its own labeled act (the Leave button in the card's row), so
 *  folding him away never silently ends the school. */
function FoldChrome({
  label,
  minLabel,
  closeLabel,
  strip = false,
  skipLabel,
  leaveLabel,
}: {
  label: string;
  minLabel: string;
  closeLabel: string;
  /** Strip mode (the battle surface): the bar also carries the labeled
   *  Skip / Leave exits, so the strip spends no second row on them —
   *  every exit stays one tap from anywhere in the lesson. */
  strip?: boolean;
  skipLabel?: string;
  leaveLabel?: string;
}) {
  const chromeBtn =
    "flex min-h-[36px] min-w-[44px] flex-none items-center justify-center rounded-md border border-white/15 bg-black/40 text-[14px] font-bold text-text-2 transition hover:text-text-1 active:scale-[0.95]";
  const exitBtn =
    "flex min-h-[36px] flex-none items-center justify-center whitespace-nowrap rounded-md px-1.5 text-[11px] font-bold text-text-2 underline decoration-slate-500 underline-offset-2 transition hover:text-text-1";
  return (
    // The grab handle: the drag itself is wired on the dock (the
    // element the position styles land on — see LessonCardDock);
    // grabs that start on this bar bubble up to it.
    <div
      className={`flex touch-none select-none items-center gap-1.5 border-b border-white/10 ${strip ? "mb-1 pb-1" : "mb-2 pb-2"}`}
      style={{ cursor: "grab" }}
      data-testid="tutorial-fold-bar"
    >
      <span aria-hidden="true" className="px-0.5 text-[13px] leading-none tracking-tighter text-text-3">
        ⠿
      </span>
      {strip ? (
        <span className="min-w-0 flex-1" />
      ) : (
        <span className="min-w-0 flex-1 truncate text-[10px] font-bold uppercase tracking-[0.18em] text-text-3">
          {label}
        </span>
      )}
      {strip && skipLabel && leaveLabel ? (
        <>
          <button type="button" data-testid="tutorial-skip-lesson" onClick={skipCurrentLesson} className={exitBtn}>
            {skipLabel}
          </button>
          <button type="button" data-testid="tutorial-leave" onClick={exitTutorialRun} className={exitBtn}>
            {leaveLabel}
          </button>
        </>
      ) : null}
      <button
        type="button"
        data-testid="tutorial-fold-min"
        onClick={() => setFoldMode("lesson", "min")}
        aria-label={minLabel}
        className={chromeBtn}
      >
        −
      </button>
      <button
        type="button"
        data-testid="tutorial-fold-close"
        onClick={() => setFoldMode("lesson", "closed")}
        aria-label={closeLabel}
        className={chromeBtn}
      >
        ✕
      </button>
    </div>
  );
}

/** The rail target a step is about, when the step doesn't name one
 *  itself: a window step is about its window's rail tab. */
function focusForStep(step: TutStep): string | null {
  if (step.focus) return step.focus;
  if (step.done.kind === "event" && step.done.event === "window") {
    if (step.done.orderKind === "battle-squads") return "squads-tab";
    if (step.done.orderKind === "battle-controls") return "controls-tab";
    if (step.done.orderKind === "battle-enemy-forces") return "enemy-tab";
  }
  return null;
}

const BTN =
  "min-h-[44px] rounded-lg border border-line bg-surf-4 px-3 text-xs font-semibold text-text-2 hover:bg-surf-3 hover:text-text-1";
const CONTINUE_BTN =
  "min-h-[56px] w-full rounded-xl bg-red-600 px-4 text-base font-black uppercase tracking-[0.06em] text-white shadow-lg shadow-red-950/50 transition hover:bg-red-500 active:scale-[0.99] disabled:bg-slate-700 disabled:text-slate-300";

export default function TutorialCard() {
  const adjutant = usePlayerAdjutant();
  const t = useT();
  const ui = useTutorial();
  const { run } = ui;
  // The school in the language in force, taught by this planet's
  // adjutant — every content string below renders from this resolution
  // (game/tutorial/localize.ts), never from the English data directly.
  const acts = useLocalizedActs();
  // Chunk paging is the card's own state — reset per step, never part
  // of the framework's run. (Hooks stand above the early returns; the
  // step key is null-safe.)
  const stepKey = run ? `${run.actId}|${run.lesson}|${run.step}|${run.status}` : null;
  // THE PLAYER'S HAND (Nov 19 2026): a mouse-primary device learns the
  // mouse legs — the card picks the step's mouse speech/doLabel and
  // draws the mouse version of its gesture art. Read once at mount:
  // the hand that starts the lesson is the hand being taught.
  const [finePointer] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: fine)").matches,
  );
  const [page, setPage] = useState(0);
  useEffect(() => {
    setPage(0);
  }, [stepKey]);

  const act = run ? actById(acts, run.actId) : null;
  const lesson = run && act ? currentLesson(acts, run) : null;
  const step = run ? currentStep(acts, run) : null;

  // He points at what he names: the step's focus stands while it does.
  const focus = step ? focusForStep(step) : null;
  useEffect(() => {
    setTutFocus(focus);
    return () => setTutFocus(null);
  }, [stepKey, focus]);

  if (!run || !act) return null;
  const tt = (key: string, fallback: string) => t(`tut.${key}`, fallback);
  const chrome = (
    <FoldChrome
      label={tt("ui.lessons", "Lessons")}
      minLabel={tt("ui.foldMin", "Fold the lesson card to a chip")}
      closeLabel={tt("ui.foldClose", "Put the lesson card away (the lessons continue)")}
    />
  );

  if (run.status === "complete") {
    return (
      <section
        data-testid="tutorial-card"
        data-tutorial-act={act.id}
        aria-label={tt("ui.lessons", "Lessons")}
        className="rounded-xl border border-amber-200/40 bg-[#0d1420]/95 p-3.5 shadow-2xl"
      >
        {chrome}
        {act.id === "battle" && <AdjutantSpeaker />}
        <p className="text-[11px] font-bold uppercase tracking-widest text-amber-200/80">
          {act.title}
        </p>
        <p className="mt-1.5 text-sm font-semibold text-text-1">
          {tt("ui.actComplete", "Act complete. The Wall keeps what you learned — it's in Learn whenever you want it again.")}
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            data-testid="tutorial-close"
            onClick={exitTutorialRun}
            className="min-h-[44px] flex-1 rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 text-sm font-bold text-amber-100 hover:bg-amber-400/25"
          >
            {tt("ui.close", "Close")}
          </button>
        </div>
      </section>
    );
  }

  if (!lesson || !step) return null;
  const lessonNo = run.lesson + 1;
  const strip = act.id === "battle" || act.id === "battle-mastery";
  const mainChrome = strip ? (
    <FoldChrome
      strip
      label={tt("ui.lessons", "Lessons")}
      minLabel={tt("ui.foldMin", "Fold the lesson card to a chip")}
      closeLabel={tt("ui.foldClose", "Put the lesson card away (the lessons continue)")}
      skipLabel={tt("ui.skipLesson", "Skip lesson")}
      leaveLabel={tt("ui.leaveLessonsBtn", "Leave lessons")}
    />
  ) : (
    chrome
  );

  // The speech stream: the lesson's PURPOSE pages first on its opening
  // step (chunked like everything else), then the step's own chunks.
  // Event and demo steps carry one more page after the speech — the
  // action page.
  // The lesson and step come from the LOCALIZED acts, so their words
  // are already in the language in force — chunking pages them here,
  // in that language, under the same word cap.
  const stepChunks =
    finePointer && step.bodyMouse ? splitSpeech(step.bodyMouse) : stepSpeechChunks(step);
  const speech: { text: string; purpose: boolean }[] = [
    ...(run.step === 0
      ? lessonPurposeChunks(lesson).map((text) => ({
          text,
          purpose: true,
        }))
      : []),
    ...stepChunks.map((text) => ({
      text,
      purpose: false,
    })),
  ];
  const isActionStep = step.done.kind === "event" || step.done.kind === "demo" || step.done.kind === "configure";
  const totalPages = speech.length + (isActionStep ? 1 : 0);
  const pageIdx = Math.min(page, totalPages - 1);
  const onActionPage = isActionStep && pageIdx === totalPages - 1;
  const onLastSpeechPage = pageIdx === speech.length - 1;
  const demoPlaying = ui.demoRequest?.key === demoStepKey(run);

  const pageForward = () => {
    if (!onLastSpeechPage) setPage(pageIdx + 1);
    else if (step.done.kind === "read" || step.done.kind === "finish") confirmCurrentStep();
    else setPage(pageIdx + 1); // hand over to the action page
  };

  const continueLabel = onLastSpeechPage
    ? step.done.kind === "finish"
      ? tt("ui.finish", "Finish the lessons")
      : step.done.kind === "read"
        ? tt("ui.gotIt", "Got it →")
        : tt("ui.continue", "Continue ›")
    : tt("ui.continue", "Continue ›");

  return (
    <section
      data-testid="tutorial-card"
      data-tutorial-act={act.id}
      data-tutorial-lesson={lesson.id}
      data-tutorial-step={step.id}
      data-page={pageIdx + 1}
      data-pages={totalPages}
      aria-label={tt("ui.lessons", "Lessons")}
      className={`rounded-xl border border-amber-200/40 bg-[#0d1420]/95 shadow-2xl ${strip ? "px-2.5 pb-2 pt-1.5" : "p-3.5"}`}
    >
      {mainChrome}
      {strip && act.id === "battle" ? (
        // THE STRIP'S TITLE ROW: his face, his name, and the lesson on
        // ONE line of height — the strip spends its pixels on the field.
        <div className="flex items-center gap-2" data-testid="tutorial-adjutant-speaker">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={adjutantPortrait(adjutant)}
            alt=""
            className="h-8 w-8 flex-none rounded-full border border-amber-200/50 object-cover object-top"
          />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-bold text-text-1">
              {adjutant.def.name} · {lesson.title}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-200/80">
              {tt("ui.lessonOf", "Lesson")} {lessonNo}/{act.lessons.length}
            </p>
          </div>
        </div>
      ) : (
        <>
          {act.id === "battle" && <AdjutantSpeaker />}
          {!strip && (
            <p className="text-[11px] font-bold uppercase tracking-widest text-amber-200/80">
              {act.title} · {tt("ui.lessonOf", "Lesson")} {lessonNo}/{act.lessons.length}
            </p>
          )}
          <h3 className={`mt-0.5 font-bold text-text-1 ${strip ? "text-sm" : "text-base"}`}>
            {lesson.title}
          </h3>
        </>
      )}

      {!onActionPage ? (
        <p
          key={pageIdx}
          data-testid="tutorial-chunk"
          aria-live="polite"
          className={`text-text-1 ${
            speech[pageIdx]?.purpose ? "italic text-amber-100/75" : ""
          } ${strip ? "mt-1 text-[12.5px] leading-[1.3]" : "mt-1.5 text-sm leading-snug"}`}
        >
          {speech[pageIdx]?.text}
        </p>
      ) : step.done.kind === "event" || step.done.kind === "configure" ? (
        <p
          className={`flex items-center gap-2 rounded-lg border border-amber-300/30 bg-amber-400/10 px-2.5 text-[13px] font-semibold text-amber-100 ${strip ? "mt-1.5 py-1.5" : "mt-2 py-2"}`}
          data-testid="tutorial-your-move"
        >
          <span aria-hidden="true" className="inline-block h-2 w-2 flex-none animate-pulse rounded-full bg-amber-300" />
          <span>
            {tt("ui.yourMove", "Your move:")}{" "}
            {(finePointer && step.doLabelMouse) || step.doLabel || ""}
          </span>
        </p>
      ) : (
        <p
          className={`flex items-center gap-2 rounded-lg border border-sky-300/30 bg-sky-400/10 px-2.5 text-[13px] font-semibold text-sky-100 ${strip ? "mt-1.5 py-1.5" : "mt-2 py-2"}`}
          data-testid="tutorial-watch-first"
        >
          <span aria-hidden="true" className="inline-block h-2 w-2 flex-none animate-pulse rounded-full bg-sky-300" />
          <span>{tt("ui.watchFirst", "Watch first — then it's your turn.")}</span>
        </p>
      )}

      {/* THE TEACHING ART (owner, Nov 19 2026): while a camera step
          stands, its gesture diagram stands with it — animated, on
          every page of the step — drawn for the player's own hand
          (two fingers on touch, a mouse on desktop). The picture
          carries the teaching; the line above only names it. */}
      {step.art && (["tilt", "rotate", "zoom", "move"] as const).includes(step.art as GestureMove) && (
        <div className={`${strip ? "mt-1.5" : "mt-2"} mx-auto w-full max-w-[252px]`}>
          <GestureArt move={step.art as GestureMove} device={finePointer ? "mouse" : "touch"} />
        </div>
      )}

      {/* page progress: dots + the plain count + a way back one chunk */}
      <div className={`${strip ? "mt-1.5" : "mt-2"} flex items-center gap-2`}>
        <div className="flex items-center gap-1" aria-hidden="true">
          {Array.from({ length: totalPages }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full ${i === pageIdx ? "w-4 bg-red-400" : "w-1.5 bg-slate-600"}`}
            />
          ))}
        </div>
        <span className="text-[10px] font-bold text-text-3">
          {pageIdx + 1} {tt("ui.pageOf", "of")} {totalPages}
        </span>
        {pageIdx > 0 && (
          <button
            type="button"
            data-testid="tutorial-back"
            onClick={() => setPage(pageIdx - 1)}
            className="ml-auto min-h-[32px] rounded-lg px-2 text-[11px] font-bold text-text-2 underline decoration-slate-500 underline-offset-2"
          >
            ‹ {tt("ui.back", "Back")}
          </button>
        )}
      </div>

      {/* THE BUTTON — big, red, full width. It pages the speech; on a
          read/finish step's last page it confirms; on a demo step's
          action page it calls the performance. An event step's action
          page has NO button: doing it is the only way on. */}
      {!onActionPage ? (
        <button
          type="button"
          data-testid="tutorial-continue"
          onClick={pageForward}
          className={`${strip ? "mt-1.5" : "mt-2"} ${CONTINUE_BTN}`}
        >
          {continueLabel}
        </button>
      ) : step.done.kind === "demo" ? (
        <button
          type="button"
          data-testid="tutorial-demo-play"
          disabled={demoPlaying}
          onClick={() => requestDemoPlay()}
          className={`${strip ? "mt-1.5" : "mt-2"} ${CONTINUE_BTN}`}
        >
          {demoPlaying ? t("tut.ui.showingYou", "{adjutant} is showing you…", { adjutant: adjutant.def.name }) : tt("ui.showMe", "Show me ▶")}
        </button>
      ) : null}

      {/* THE VOICE GATE NOTE (owner, Nov 11 2026): Skip on the comms
          lesson was just refused — the card says why, plainly, and
          points at the door. Leaving still works, always. */}
      {ui.voiceGateNote && (
        <p
          data-testid="tutorial-voice-gate-note"
          className="mt-2 rounded-lg border border-rose-300/40 bg-rose-400/10 px-2.5 py-2 text-[12px] font-semibold leading-snug text-rose-100"
        >
          {tt("ui.voiceGateNote", "This one can't be skipped past, Commander — the battle waits until your voice is set. Record one command of your own in the panel below and Test it. Leaving the lessons still works, any time.")}
        </p>
      )}

      {/* The labeled exits. On the strip they ride the fold bar (see
          FoldChrome) — no second row; on the shell card they stand in
          their own row, as they always have. Leaving the school is its
          own labeled act — never a side effect of tidying the screen. */}
      {!strip && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" data-testid="tutorial-skip-lesson" onClick={skipCurrentLesson} className={BTN}>
            {tt("ui.skipLesson", "Skip lesson")}
          </button>
          <button type="button" data-testid="tutorial-leave" onClick={exitTutorialRun} className={BTN}>
            {tt("ui.leaveLessonsBtn", "Leave lessons")}
          </button>
        </div>
      )}
    </section>
  );
}
