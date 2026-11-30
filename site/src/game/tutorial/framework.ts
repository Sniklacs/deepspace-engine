// TUTORIAL FRAMEWORK — the reusable lesson engine for the whole game
// (owner ruling, Oct 14 2026: "we're going to have to have a tutorial — the
// only reason I know what's going on is because I'm building it"; expanded
// the same night: "a tutorial about everything — the whole fucking game";
// standard: "If it can't be explained, people aren't going to play it").
//
// PURPOSE BEFORE MECHANICS is the house rule baked into the data shape:
// every act and every lesson carries a `purpose` — what this IS and what it
// is FOR, in plain words — and the card renders the purpose ahead of the
// taps. A lesson that cannot state its purpose does not belong in the data;
// the build report flags those as design questions instead of papering over
// them with flavor.
//
// SHAPE OF THE MACHINE
//   · Acts contain lessons; lessons contain steps.
//   · A step completes one of three ways:
//       "event"  — the player actually DID the thing (the game observed it
//                  on the tutorial bus — do-it-to-advance, never a timer);
//       "read"   — a pure concept: the player presses "Got it";
//       "finish" — the act's closing step: pressing it completes the act.
//   · Lessons complete in order; acts complete when their last lesson does.
//   · SKIP IS ALWAYS AVAILABLE (the Exit Law applies to tutorials too):
//     skip a lesson, or leave the whole run — progress already earned is
//     kept, and nothing re-nags: completed lessons never reopen.
//   · Progress persists in one localStorage blob (pure codecs below).
//
// THE BUS: surfaces that can observe a real player action call
// `noteTutEvent(...)` (a tab opened, an order judged, a colony founded).
// The framework never reaches into a surface; it only listens. Events that
// don't match the current step are ignored — doing things "early" is never
// punished, the lesson simply waits for its own moment.
//
// This module is pure (no React, no DOM reads) apart from the bus's listener
// set and the guarded localStorage helpers at the bottom, which follow the
// same try/catch pattern as the rest of the game's small stores.

// ============================================================================
// §1 CONTENT TYPES
// ============================================================================

/** A real, observed player action. `name` is the coarse verb ("order",
 *  "tab", "cover", ...); the optional fields narrow it for a step's match. */
export interface TutEvent {
  name: string;
  /** for order events: the OrderKind the judge logged (move/hotdrop/...). */
  orderKind?: string;
  /** for order/selection events: the squad's maneuver vector. */
  vector?: string;
  /** for focus events: the focused unit is the enemy leader/hero. */
  leader?: boolean;
  /** for order events: the order's logged destination label (e.g.
   *  "CHARGE THE LINE") — lets a step wait for ONE specific order
   *  among all orders of its kind (the comms lesson's spoken charge,
   *  Nov 19 2026: a hold and a charge both log kind "order"). */
  dest?: string;
}

/** A demonstration the instructor performs (owner ruling, Nov 11 2026:
 *  inside the tutorial Vaskar SHOWS first — he opens the box, clicks the
 *  thing, moves the squad — and only then does the player do it). The
 *  performance itself lives in the guided-battle host (training scene
 *  only); the framework only names which demonstration a step carries. */
export type DemoAction =
  | "squads-window"
  | "move"
  | "enemy-forces"
  | "controls"
  | "comms"
  /** Vaskar opens the Commands window — the full list — before the
   *  player configures his own voice (the Dialect Law gate, Nov 11
   *  2026). */
  | "commands-config"
  /** The tutor USES comms first (owner, Nov 19 2026): the adjutant
   *  speaks a real order over the radio, a squad answers in its own
   *  voice and moves — the player watches the whole circuit once
   *  before the lesson asks him to speak. */
  | "comms-order";

export type StepDone =
  | {
      kind: "event";
      event: string;
      orderKind?: string;
      vector?: string | readonly string[];
      /** for focus events: must the focused unit be the enemy leader —
       *  the mastery act's trap-proof step requires leader: false. */
      leader?: boolean;
      /** for order events: only this logged destination satisfies the
       *  step (see TutEvent.dest). */
      dest?: string;
    }
  | { kind: "read" }
  | { kind: "finish" }
  /** Vaskar performs the action while the step's chunks play; when the
   *  performance ends the host calls completeDemoStep — the paired
   *  event step that follows is where the PLAYER does it. A demo step
   *  refuses the confirm button like an event step does. */
  | { kind: "demo"; demo: DemoAction }
  /** THE VOICE GATE (owner, Nov 11 2026): the step stands until the
   *  player has CONFIGURED his own voice — enrolled at least one
   *  personal command and passed its Test-it match (progress carries
   *  voiceConfigured). The host calls completeConfigureStep when the
   *  configuration panel reports it done. No button, no event, and —
   *  this one time, on the owner's direct order — no skip can pass
   *  it; leaving the lessons entirely still works (the Exit Law). */
  | { kind: "configure" };

export interface TutStep {
  id: string;
  /** The chalk line — short, warm, plain. Purpose rides on the lesson.
   *  Kept whole as the canonical speech (search, tests, i18n fallback);
   *  the card never renders it raw — it renders speechChunks() below. */
  body: string;
  /** The speech pre-split at AUTHORING time into paged chunks (owner,
   *  Nov 11 2026: no walls — one idea per chunk, SPEECH_CHUNK_MAX_WORDS
   *  hard cap). Battle + mastery acts carry these; acts without them
   *  are split at render time by splitSpeech with the same cap, so no
   *  act can wall-text again. */
  chunks?: readonly string[];
  /** The on-field thing this step is ABOUT (a rail tab, the comms
   *  input, the field). While any chunk of the step stands, the card
   *  raises this as the tutorial focus and the battle surface pulses
   *  that target — he points at what he's naming. */
  focus?: string;
  /** For event steps: the "your move" instruction ("Tap your MAIN squad,
   *  then tap the ground ahead of it"). */
  doLabel?: string;
  /** THE TEACHING ART (owner, Nov 19 2026 — Explain With Art applied
   *  to the camera lesson): the name of the animated gesture diagram
   *  the card shows while this step stands ("tilt" | "rotate" |
   *  "zoom" | "move" — components/tutorial/GestureArt.tsx). The
   *  picture carries the teaching; the speech only names the move.
   *  The card draws the touch or mouse version by the player's
   *  primary pointer. */
  art?: string;
  /** Device variants (Nov 19 2026): on a mouse-primary device the
   *  card speaks THESE instead — the same step teaching the mouse
   *  legs (wheel zoom, right-drag tilt/swing). Absent = the step
   *  reads the same on every device. */
  bodyMouse?: string;
  doLabelMouse?: string;
  done: StepDone;
}

export interface TutLesson {
  id: string;
  title: string;
  /** PURPOSE BEFORE MECHANICS: what this is and what it's for. */
  purpose: string;
  steps: readonly TutStep[];
}

/** How honestly guided an act is in this build — reported, never hidden:
 *    "full"     — every mechanic step waits for the real action;
 *    "guided"   — the act's spine is action-gated; concept steps are reads;
 *    "scripted" — the lessons are complete and runnable, but most steps are
 *                 reads because the surface exposes no observation seam yet. */
export type ActLevel = "full" | "guided" | "scripted";

export interface TutAct {
  id: string;
  title: string;
  /** PURPOSE BEFORE MECHANICS, for the whole act. */
  purpose: string;
  level: ActLevel;
  lessons: readonly TutLesson[];
}

// ============================================================================
// §2 THE BUS — surfaces report real actions; the machine only listens.
// ============================================================================

type TutListener = (ev: TutEvent) => void;
const listeners = new Set<TutListener>();

/** Report one real player action. Safe to call from anywhere, any time —
 *  with no run active it is a no-op. */
export function noteTutEvent(ev: TutEvent): void {
  for (const fn of [...listeners]) {
    try {
      fn(ev);
    } catch {
      /* a listener must never break the surface that reported the action */
    }
  }
}

export function subscribeTutEvents(fn: TutListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// ============================================================================
// §3 THE RUN STATE MACHINE — pure folds over the act data.
// ============================================================================

export interface TutRun {
  actId: string;
  /** index into the act's lessons */
  lesson: number;
  /** index into the current lesson's steps */
  step: number;
  status: "active" | "complete";
}

export function newRun(actId: string, resumeAtLesson = 0, resumeAtStep = 0): TutRun {
  return { actId, lesson: Math.max(0, resumeAtLesson), step: Math.max(0, resumeAtStep), status: "active" };
}

export function actById(acts: readonly TutAct[], id: string): TutAct | undefined {
  return acts.find((a) => a.id === id);
}

export function currentLesson(acts: readonly TutAct[], run: TutRun): TutLesson | null {
  const act = actById(acts, run.actId);
  return act?.lessons[run.lesson] ?? null;
}

export function currentStep(acts: readonly TutAct[], run: TutRun): TutStep | null {
  return currentLesson(acts, run)?.steps[run.step] ?? null;
}

/** Does this observed event satisfy this step's completion spec? */
export function stepMatchesEvent(step: TutStep, ev: TutEvent): boolean {
  const d = step.done;
  if (d.kind !== "event" || d.event !== ev.name) return false;
  if (d.orderKind !== undefined && d.orderKind !== ev.orderKind) return false;
  if (d.leader !== undefined && d.leader !== ev.leader) return false;
  if (d.dest !== undefined && d.dest !== ev.dest) return false;
  if (d.vector !== undefined) {
    const wanted = Array.isArray(d.vector) ? d.vector : [d.vector as string];
    if (!ev.vector || !wanted.includes(ev.vector)) return false;
  }
  return true;
}

function advance(run: TutRun, acts: readonly TutAct[]): TutRun {
  const act = actById(acts, run.actId);
  if (!act) return { ...run, status: "complete" };
  const lesson = act.lessons[run.lesson];
  if (!lesson) return { ...run, status: "complete" };
  if (run.step + 1 < lesson.steps.length) return { ...run, step: run.step + 1 };
  if (run.lesson + 1 < act.lessons.length) return { ...run, lesson: run.lesson + 1, step: 0 };
  return { ...run, status: "complete" };
}

/** Fold one observed event into the run. Non-matching events change
 *  nothing — the machine is patient by design. */
export function applyTutEvent(run: TutRun, acts: readonly TutAct[], ev: TutEvent): TutRun {
  if (run.status !== "active") return run;
  const step = currentStep(acts, run);
  if (!step || !stepMatchesEvent(step, ev)) return run;
  return advance(run, acts);
}

/** The player pressed the card's button on a read/finish step. Event steps
 *  refuse the button — doing is the only way through those. Demo steps
 *  refuse it too: a demonstration ends when the performance ends, via
 *  completeDemoStep, never by a button press skipping the show. */
export function confirmTutStep(run: TutRun, acts: readonly TutAct[]): TutRun {
  if (run.status !== "active") return run;
  const step = currentStep(acts, run);
  if (!step) return run;
  if (step.done.kind === "finish") return { ...run, status: "complete" };
  if (step.done.kind === "read") return advance(run, acts);
  return run;
}

/** The demonstration finished: fold it into the run like a read. Called
 *  ONLY by the guided-battle host's demo runner when the performance
 *  has actually played (or honestly degraded to highlight-only). */
export function completeDemoStep(run: TutRun, acts: readonly TutAct[]): TutRun {
  if (run.status !== "active") return run;
  const step = currentStep(acts, run);
  if (!step || step.done.kind !== "demo") return run;
  return advance(run, acts);
}

/** The voice configuration stands: fold it into the run like a read.
 *  Called ONLY by the guided-battle host when the configuration panel
 *  reports an enrollment + a passing Test-it match. */
export function completeConfigureStep(run: TutRun, acts: readonly TutAct[]): TutRun {
  if (run.status !== "active") return run;
  const step = currentStep(acts, run);
  if (!step || step.done.kind !== "configure") return run;
  return advance(run, acts);
}

// ============================================================================
// §3c THE VOICE GATE (owner, Nov 11 2026 — the Dialect Law's teeth):
// in Act One, the player may not advance PAST the comms lesson until
// his voice is configured — the game has started learning him. The
// gate is structural (the comms lesson's own configure step cannot
// complete without it) plus this skip guard: Skip on the comms lesson
// does NOT bypass it — the owner's order outranks the usual
// skip-forgiveness here, and only here. Leaving the lessons entirely
// still works, always (the Exit Law).
// ============================================================================

export const VOICE_GATE_ACT_ID = "battle";
export const VOICE_GATE_LESSON_ID = "comms";

/** True when a skip of the run's current lesson would jump the gate. */
export function voiceGateBlocksSkip(progress: TutProgress, acts: readonly TutAct[], run: TutRun): boolean {
  if (progress.voiceConfigured) return false;
  if (run.actId !== VOICE_GATE_ACT_ID) return false;
  const lesson = currentLesson(acts, run);
  return lesson?.id === VOICE_GATE_LESSON_ID;
}

/** Where the gate parks a returning player whose comms lesson was
 *  recorded before the gate existed: the comms lesson's configure
 *  step. Null when the act carries no configure step. */
export function voiceGateResumePoint(act: TutAct): { lesson: number; step: number } | null {
  const li = act.lessons.findIndex((l) => l.id === VOICE_GATE_LESSON_ID);
  if (li < 0) return null;
  const si = act.lessons[li].steps.findIndex((s) => s.done.kind === "configure");
  if (si < 0) return null;
  return { lesson: li, step: si };
}

// ============================================================================
// §3b SPEECH CHUNKS — the box fix (owner ruling, Nov 11 2026): "I don't
// want his whole box covering the screen. If he has a lot to say, break
// it up with a big red continue button… so that you can see the fucking
// screen." A step's speech is paged ONE IDEA PER CHUNK under a hard word
// cap; the card shows a single chunk at a time and the field stays
// visible. Battle + mastery steps carry authored chunks; every other
// act is split here, at render time, by the same rule — sentence by
// sentence, long sentences broken at their clause marks — so the cap
// holds for every act in the school, pinned by tests.
// ============================================================================

/** The hard cap: no rendered speech chunk, in ANY act, exceeds this. */
export const SPEECH_CHUNK_MAX_WORDS = 40;

export function speechWordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Split one sentence into ≤cap pieces at clause marks (commas,
 *  semicolons, em dashes); a clause still over the cap splits at the
 *  cap itself. Only used when a single sentence alone breaks the cap. */
function splitLongSentence(sentence: string, cap: number): string[] {
  if (speechWordCount(sentence) <= cap) return [sentence];
  const clauses = sentence
    .split(/(?<=[,;:])\s+|(?<=—)\s+/)
    .map((c) => c.trim())
    .filter(Boolean);
  const pieces: string[] = [];
  let cur = "";
  const pushWords = (text: string) => {
    const words = text.split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += cap) {
      pieces.push(words.slice(i, i + cap).join(" "));
    }
  };
  for (const clause of clauses) {
    const joined = cur ? `${cur} ${clause}` : clause;
    if (speechWordCount(joined) <= cap) {
      cur = joined;
    } else {
      if (cur) pieces.push(cur);
      cur = "";
      if (speechWordCount(clause) <= cap) cur = clause;
      else pushWords(clause);
    }
  }
  if (cur) pieces.push(cur);
  return pieces;
}

/** Split a speech into paged chunks: sentences in order, greedily
 *  packed under the cap, one idea per chunk. Deterministic and pure —
 *  the same text always pages the same way, in tests and on glass. */
export function splitSpeech(text: string, cap: number = SPEECH_CHUNK_MAX_WORDS): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = (clean.match(/[^.!?]+[.!?]+["'”’)]?|[^.!?]+$/g) ?? [clean])
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  const flush = () => {
    if (cur) chunks.push(cur);
    cur = "";
  };
  for (const sentence of sentences) {
    for (const piece of splitLongSentence(sentence, cap)) {
      if (!cur) {
        cur = piece;
      } else if (speechWordCount(`${cur} ${piece}`) <= cap) {
        cur = `${cur} ${piece}`;
      } else {
        flush();
        cur = piece;
      }
    }
  }
  flush();
  return chunks;
}

/** The chunks a step renders: its authored chunks when it carries
 *  them, else the auto-split of its body. Every chunk ≤ the cap. */
export function stepSpeechChunks(step: TutStep): string[] {
  if (step.chunks && step.chunks.length > 0) return [...step.chunks];
  return splitSpeech(step.body);
}

/** The lesson's purpose, paged by the same rule — a purpose is speech
 *  too, and it never gets to wall the card either. */
export function lessonPurposeChunks(lesson: TutLesson): string[] {
  return splitSpeech(lesson.purpose);
}

/** Skip the current lesson (its remaining steps are forgiven, not faked:
 *  the progress record marks the lesson skipped, never done-by-doing). */
export function skipTutLesson(run: TutRun, acts: readonly TutAct[]): TutRun {
  if (run.status !== "active") return run;
  const act = actById(acts, run.actId);
  if (!act) return { ...run, status: "complete" };
  if (run.lesson + 1 < act.lessons.length) return { ...run, lesson: run.lesson + 1, step: 0 };
  return { ...run, status: "complete" };
}

// ============================================================================
// §4 PROGRESS + PERSISTENCE — what a player has finished, kept across
// sessions. Done steps never re-nag: a completed act stays completed, a
// completed lesson is skipped when its act is replayed.
// ============================================================================

export interface TutActProgress {
  status: "done" | "skipped";
  /** lesson ids completed (by finishing their steps or by skipping). */
  lessons: string[];
}

export interface TutProgress {
  v: 1;
  acts: Record<string, TutActProgress>;
  /** THE VOICE GATE (owner, Nov 11 2026): the player has configured
   *  his own voice — enrolled ≥1 personal command and passed its
   *  Test-it match. Until this stands, Act One does not advance past
   *  the comms lesson and cannot complete. */
  voiceConfigured?: boolean;
  /** the first-battle offer banner was dismissed — don't re-nag. */
  offerDismissed: boolean;
  /** window coach marks already learned — per control, never shown twice. */
  coach: string[];
  /** first-visit place walkthroughs already walked or skipped (walkthroughs.ts)
   *  — a place introduces itself ONCE, then never again unless the player
   *  asks for the replay from the Learn home. */
  places: string[];
}

export function freshProgress(): TutProgress {
  return { v: 1, acts: {}, offerDismissed: false, voiceConfigured: false, coach: [], places: [] };
}

/** Record the voice configuration (pure — the ui-store persists it). */
export function markVoiceConfigured(progress: TutProgress): TutProgress {
  if (progress.voiceConfigured) return progress;
  return { ...progress, voiceConfigured: true };
}

export function encodeProgress(p: TutProgress): string {
  return JSON.stringify(p);
}

export function decodeProgress(raw: string | null | undefined): TutProgress {
  if (!raw) return freshProgress();
  try {
    const parsed = JSON.parse(raw) as Partial<TutProgress>;
    if (!parsed || typeof parsed !== "object" || !parsed.acts || typeof parsed.acts !== "object") {
      return freshProgress();
    }
    const acts: Record<string, TutActProgress> = {};
    for (const [id, rec] of Object.entries(parsed.acts)) {
      const r = rec as Partial<TutActProgress>;
      if (r && (r.status === "done" || r.status === "skipped")) {
        acts[id] = { status: r.status, lessons: Array.isArray(r.lessons) ? r.lessons.filter((x) => typeof x === "string") : [] };
      }
    }
    return {
      v: 1,
      acts,
      voiceConfigured: parsed.voiceConfigured === true,
      offerDismissed: parsed.offerDismissed === true,
      coach: Array.isArray(parsed.coach) ? parsed.coach.filter((x) => typeof x === "string") : [],
      places: Array.isArray(parsed.places) ? parsed.places.filter((x) => typeof x === "string") : [],
    };
  } catch {
    return freshProgress();
  }
}

/** The lesson a run should resume at: the first one not already completed. */
export function resumeLessonIndex(progress: TutProgress, act: TutAct): number {
  const done = new Set(progress.acts[act.id]?.lessons ?? []);
  const i = act.lessons.findIndex((l) => !done.has(l.id));
  return i === -1 ? act.lessons.length : i;
}

export function isActComplete(progress: TutProgress, act: TutAct): boolean {
  const done = new Set(progress.acts[act.id]?.lessons ?? []);
  return act.lessons.every((l) => done.has(l.id));
}

/** Record a finished lesson (done by doing, or skipped) into progress. */
export function recordLesson(progress: TutProgress, actId: string, lessonId: string, act: TutAct): TutProgress {
  const prev = progress.acts[actId] ?? { status: "skipped" as const, lessons: [] };
  const lessons = prev.lessons.includes(lessonId) ? prev.lessons : [...prev.lessons, lessonId];
  const complete = act.lessons.every((l) => lessons.includes(l.id));
  return {
    ...progress,
    acts: { ...progress.acts, [actId]: { status: complete ? "done" : prev.status, lessons } },
  };
}

/** The next act worth offering: the first incomplete one in table order. */
export function recommendedAct(progress: TutProgress, acts: readonly TutAct[]): TutAct | null {
  return acts.find((a) => !isActComplete(progress, a)) ?? null;
}

// ============================================================================
// §5 WINDOW COACH MARKS — discoverability by touch (owner, Oct 14 2026):
// "even down to the windows that drag up and down, resize and opacity… when
// somebody opens a window, we need something showing an arrow: drag here, or
// resize here, or opacity — change colors — customize your windows."
// The first time a player opens any floating window, one anchored hint at a
// time points at the REAL control. A mark is learned by using the control
// or by dismissing the hint (≥44px), is persisted per control, and never
// shows twice. The marks teach the chrome in the moment, not in a manual.
// ============================================================================

export type CoachMarkId = "drag" | "resize" | "opacity" | "appearance";

/** The order the marks introduce themselves — one at a time, in the order a
 *  player's hands meet the chrome: move it, size it, fade it, make it yours. */
export const COACH_MARK_ORDER: readonly CoachMarkId[] = ["drag", "resize", "opacity", "appearance"];

export const COACH_MARKS: Record<CoachMarkId, { title: string; body: string }> = {
  drag: {
    title: "↔ Drag here",
    body: "Grab the title bar and put this window where you want it. Double-tap the bar to snap it home.",
  },
  resize: {
    title: "⤢ Resize here",
    body: "Pull the corner grip to make the window bigger or smaller. Double-tap it to reset the size. It remembers.",
  },
  opacity: {
    title: "◐ See-through",
    body: "The ◐ button fades THIS window — park it over the fight and watch the war through it.",
  },
  appearance: {
    title: "🎨 Make it yours",
    body: "These windows are YOURS. Tint every window's colors in Settings → Window Look — arrange them, size them, fade them, make them yours.",
  },
};

/** The next mark this player should meet (null = the chrome is learned). */
export function nextCoachMark(progress: TutProgress): CoachMarkId | null {
  return COACH_MARK_ORDER.find((id) => !progress.coach.includes(id)) ?? null;
}

/** Record a mark as learned (by doing or by dismissing). Pure. */
export function learnCoachMark(progress: TutProgress, id: CoachMarkId): TutProgress {
  if (progress.coach.includes(id)) return progress;
  return { ...progress, coach: [...progress.coach, id] };
}

// ============================================================================
// §6 PLACE WALKTHROUGHS — first-visit introductions (owner, Oct 17 2026):
// "every time they enter a spot, walk them through with pop-up windows they
// click on and then it goes to the next one — a navigation thing so they can
// understand what everything is there for." The content lives in
// walkthroughs.ts; the RECORD of which places have introduced themselves
// lives here, in the same progress blob as everything else the school
// remembers: walked once (finished OR skipped — the player said no, and no
// means no), never fired again, replayable only by asking in Learn.
// ============================================================================

/** Has this place already introduced itself to this player? */
export function placeWalked(progress: TutProgress, placeId: string): boolean {
  return progress.places.includes(placeId);
}

/** Record a place as walked (finished or skipped — both are "seen"). Pure,
 *  idempotent: the same object back when the place was already recorded. */
export function markPlaceWalked(progress: TutProgress, placeId: string): TutProgress {
  if (progress.places.includes(placeId)) return progress;
  return { ...progress, places: [...progress.places, placeId] };
}

// ---- storage (guarded, same pattern as the game's other small stores) ----

export const TUTORIAL_STORAGE_KEY = "unbound-tutorial-progress";

export function loadProgress(): TutProgress {
  try {
    return decodeProgress(window.localStorage.getItem(TUTORIAL_STORAGE_KEY));
  } catch {
    return freshProgress();
  }
}

export function saveProgress(p: TutProgress): void {
  try {
    window.localStorage.setItem(TUTORIAL_STORAGE_KEY, encodeProgress(p));
  } catch {
    /* storage is a courtesy, never a gate */
  }
}
