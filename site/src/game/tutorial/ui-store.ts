// TUTORIAL UI STORE — the live run, React side. Follows the game's
// window-store / scene-ui-store pattern: a plain subscribe/getSnapshot
// module, no provider. The pure machine lives in framework.ts; this store
// only holds the current run + progress, folds bus events into the machine,
// and persists progress as lessons complete (so done lessons never re-nag,
// even across sessions).
import { useSyncExternalStore } from "react";
import {
  actById,
  applyTutEvent,
  completeConfigureStep,
  completeDemoStep,
  confirmTutStep,
  currentLesson,
  currentStep,
  isActComplete,
  learnCoachMark,
  loadProgress,
  markPlaceWalked,
  markVoiceConfigured as markVoiceConfiguredPure,
  newRun,
  recordLesson,
  resumeLessonIndex,
  saveProgress,
  skipTutLesson,
  subscribeTutEvents,
  voiceGateBlocksSkip,
  voiceGateResumePoint,
  VOICE_GATE_ACT_ID,
  type CoachMarkId,
  type DemoAction,
  type TutProgress,
  type TutRun,
} from "./framework";
import { TUT_ACTS } from "./acts";
import {
  placeById,
  shouldStartWalkthrough,
  walkCardCount,
} from "./walkthroughs";
import { deviceSnapshot } from "../i18n/device";
import { debriefAbsenceMsAtBoot } from "../debrief-store";

export { TUTORIAL_STORAGE_KEY } from "./framework";

/** An in-flight first-visit walkthrough (walkthroughs.ts): the place, the
 *  card showing, and whether the player asked for it (a Learn replay) or
 *  the place introduced itself. */
export interface WalkState {
  placeId: string;
  card: number;
  replay: boolean;
}

export interface TutorialUIState {
  progress: TutProgress;
  /** the active run, if a lesson card should be on screen */
  run: TutRun | null;
  /** the guided-battle scene is mounted (it outlives its lessons: when the
   *  act completes or is left, the scene stays as free-play practice) */
  battleOpen: boolean;
  /** A demonstration the player asked to see (tutorial-rebuild, Nov 11
   *  2026): the card's "Show me" raised this; the guided-battle host
   *  performs it and calls finishDemoPerformance. Keyed by the step it
   *  belongs to, so a performance can never land on the wrong step. */
  demoRequest: { key: string; action: DemoAction } | null;
  /** The on-field target the current lesson step is ABOUT (a rail tab,
   *  the comms input): the card raises it while the step stands, the
   *  battle surface pulses that target — he points at what he names. */
  tutFocus: string | null;
  /** THE VOICE GATE (owner, Nov 11 2026): raised when the player tries
   *  to SKIP the comms lesson with his voice unconfigured — the one
   *  skip in the school that does not forgive. The card shows the
   *  plain reason while it stands; configuring the voice clears it. */
  voiceGateNote: boolean;
  /** the lesson card is visible (the player can leave the lessons without
   *  leaving a battle they started) */
  cardOpen: boolean;
  /** THE LEARN DOOR (owner, Oct 17 2026): the school's front door is open —
   *  the Learn home as a shell-level overlay, one tap from every surface. */
  learnOpen: boolean;
  /** the act the Learn home should bring into view (a walkthrough's
   *  "Full lessons" deep link); cleared when the overlay closes. */
  learnFocusAct: string | null;
  /** the first-visit walkthrough on screen, if any — one at a time, ever */
  walk: WalkState | null;
  /** THE STORY OWNS THE SCREEN (prologue catch-up, Nov 2 2026): true
   *  while the shell's story presenter (TutorialHost) has the door story
   *  up — the prologue film or the Adjutant meet, delivered to a signed-in
   *  player who never received it on the door. The Daily Debrief's offer
   *  and the first-visit walkthroughs read this and stand down: nothing
   *  stacks on the prologue, and the beginning stays clear of the debrief
   *  exactly as its own law demands. */
  storyOpen: boolean;
  /** THE PROLOGUE, ON REQUEST (owner's ruling, Nov 6 2026): "I don't
   *  wanna see it once and then never seen again. I wanna hard button."
   *  True while a player-asked replay of the door film stands — raised
   *  by the replay doors (the Settings sheet, the Cradle menu) through
   *  requestPrologueReplay(), lowered by the film's own end or Skip.
   *  The shell's presenter (TutorialHost) renders the film for it and
   *  nothing else changes: no run, no phase, no founding — the player
   *  lands back on the surface he stood on. */
  prologueReplayOpen: boolean;
  /** THE SETTINGS BEAT (owner, Nov 8 2026): "make sure that people
   *  know what the settings area is — that they know that they can go
   *  and change things." True while the once-per-player card that
   *  names Settings stands on the Cradle. Raised only by
   *  TutorialHost's gate (first clear Cradle stand past the door's
   *  beginning, the Cradle's own walkthrough already walked), lowered
   *  by either of its exits — both of which record it seen, so it can
   *  never nag twice. */
  settingsBeatOpen: boolean;
  /** THE OVERLAY QUEUE (store diagnostic, Nov 8 2026): true while the
   *  Daily Debrief's window STANDS (offer or review). The Debrief and
   *  the first-visit walkthroughs used to each stand down only for the
   *  prologue, never for each other — so the day the debrief unlocked,
   *  its window and a room's First Visit card could stand two-deep,
   *  the card (z-120) painting over the window's scrim (z-40) and over
   *  the room's own primary action. This store is the ONE arbitration
   *  point both presenters check in with: the walkthrough gate folds
   *  this flag into its `blocked` veto (a vetoed first visit is NOT
   *  consumed — the place introduces itself on the next clear entry),
   *  and DebriefWindow reads `walk` from this same store and holds its
   *  offer (and its standing door) while a card stands. One stands at
   *  a time; the other waits and presents after the first clears.
   *  The prologue's veto (storyOpen) is untouched and still absolute. */
  debriefStanding: boolean;
}

let state: TutorialUIState = {
  progress: loadProgress(),
  run: null,
  battleOpen: false,
  demoRequest: null,
  tutFocus: null,
  voiceGateNote: false,
  cardOpen: false,
  learnOpen: false,
  learnFocusAct: null,
  walk: null,
  storyOpen: false,
  prologueReplayOpen: false,
  settingsBeatOpen: false,
  debriefStanding: false,
};
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken subscriber must not break the school */
    }
  }
}

function set(patch: Partial<TutorialUIState>): void {
  state = { ...state, ...patch };
  emit();
}

export function subscribeTutorial(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function tutorialSnapshot(): TutorialUIState {
  return state;
}

export function useTutorial(): TutorialUIState {
  return useSyncExternalStore(subscribeTutorial, tutorialSnapshot, tutorialSnapshot);
}

/** Fold a run transition into progress: every lesson the run has passed is
 *  recorded (done or skipped — the record is the same: never teach twice
 *  unless the player asks via Learn). */
function settleRun(run: TutRun | null, progress: TutProgress): TutProgress {
  if (!run) return progress;
  const act = actById(TUT_ACTS, run.actId);
  if (!act) return progress;
  let next = progress;
  const passed = run.status === "complete" ? act.lessons.length : run.lesson;
  for (let i = 0; i < passed; i++) {
    next = recordLesson(next, act.id, act.lessons[i].id, act);
  }
  return next;
}

function withRun(run: TutRun | null): void {
  const progress = settleRun(run, state.progress);
  if (progress !== state.progress) saveProgress(progress);
  set({ run, progress, cardOpen: run ? state.cardOpen : false, voiceGateNote: false });
}

/** Start (or resume) an act. Completed lessons are skipped automatically;
 *  a fully completed act replays from the top when the player asks. */
export function startTutorialAct(actId: string): void {
  const act = actById(TUT_ACTS, actId);
  if (!act) return;
  // A walkthrough card and a lesson card share the same corner of the
  // screen: starting a lesson settles the walk (recorded as walked — the
  // player chose the deeper school, the intro must not re-fire after).
  const progress = settleWalk();
  const resume = resumeLessonIndex(progress, act);
  // THE VOICE GATE, for a returning player (owner, Nov 11 2026): his
  // comms lesson stands recorded from before the gate existed, his
  // voice is still unconfigured, and lessons remain after it — the
  // run resumes AT the gate's configure step, not past it. Once his
  // voice stands, this never fires again.
  const gatePoint =
    actId === VOICE_GATE_ACT_ID && !progress.voiceConfigured && resume > 0 && resume < act.lessons.length
      ? voiceGateResumePoint(act)
      : null;
  const commsRecorded = gatePoint
    ? (progress.acts[actId]?.lessons ?? []).some(
        (id) => act.lessons.findIndex((l) => l.id === id) === gatePoint.lesson,
      )
    : false;
  const run =
    gatePoint && commsRecorded
      ? newRun(actId, gatePoint.lesson, gatePoint.step)
      : newRun(actId, resume >= act.lessons.length ? 0 : resume);
  set({
    progress,
    walk: null,
    // Starting a lesson dismisses the school menu (owner report, Oct 19
    // 2026: the Start buttons "don't work" — the run began, but the Learn
    // sheet stayed up and its backdrop trapped every tap, so the do-steps
    // could never be performed where they live). The card floats over the
    // game; the player must be standing IN the game to do them.
    learnOpen: false,
    learnFocusAct: null,
    run,
    cardOpen: true,
    // Both battle acts live on the guided training scene (Act One and the
    // Arena Mastery act) — the scene mounts for either, and if it is
    // already up (mastery straight after Act One) the same battle simply
    // continues under the new lessons.
    battleOpen: actId === "battle" || actId === "battle-mastery" ? true : state.battleOpen,
  });
}

/** Leave the lessons (the card closes). A battle scene, if open, stays as
 *  free play — leaving the teacher never ejects the player from the game. */
export function exitTutorialRun(): void {
  withRun(null);
  set({ cardOpen: false, demoRequest: null, tutFocus: null });
}

/** The guided-battle scene itself closed (its own ✕ / back): the run ends
 *  with it, progress already earned kept. */
export function closeGuidedBattle(): void {
  withRun(null);
  set({ cardOpen: false, battleOpen: false, demoRequest: null, tutFocus: null });
}

export function confirmCurrentStep(): void {
  if (!state.run) return;
  withRun(confirmTutStep(state.run, TUT_ACTS));
}

export function skipCurrentLesson(): void {
  if (!state.run) return;
  // THE VOICE GATE (owner, Nov 11 2026): Skip on the comms lesson does
  // NOT bypass the voice configuration — the one unforgiven skip in
  // the school, on the owner's direct order. The run stays; the card
  // says why, plainly. Leaving the lessons entirely still works.
  if (voiceGateBlocksSkip(state.progress, TUT_ACTS, state.run)) {
    set({ voiceGateNote: true });
    return;
  }
  // A performance in flight belongs to the lesson being skipped — it
  // must not land its completion on whatever lesson comes next.
  if (state.demoRequest) set({ demoRequest: null });
  withRun(skipTutLesson(state.run, TUT_ACTS));
}

/** The configuration panel reports the voice stands: record it, clear
 *  the gate note, and — if the run stands on the configure step —
 *  advance it. Called by the guided-battle host (and any future host
 *  of the panel inside the school). */
export function markVoiceConfigured(): void {
  const progress = markVoiceConfiguredPure(state.progress);
  if (progress !== state.progress) saveProgress(progress);
  set({ progress, voiceGateNote: false });
  if (state.run && state.run.status === "active") {
    const step = currentStep(TUT_ACTS, state.run);
    if (step?.done.kind === "configure") {
      withRun(completeConfigureStep(state.run, TUT_ACTS));
    }
  }
}

// ============================================================================
// DEMONSTRATIONS (tutorial-rebuild, owner Nov 11 2026): the card asks,
// the guided-battle host performs, the performance's end advances the
// step. The request is keyed to the step so stale performances — the
// player skipped, left, or the scene unmounted mid-show — can never
// advance a step they didn't belong to.
// ============================================================================

/** The identity a demo performance binds to: act|lesson|step. */
export function demoStepKey(run: TutRun): string {
  return `${run.actId}|${run.lesson}|${run.step}`;
}

/** The card's "Show me": raise the performance request for the current
 *  demo step. A no-op on any other step kind. */
export function requestDemoPlay(): void {
  const run = state.run;
  if (!run || run.status !== "active") return;
  const step = currentStep(TUT_ACTS, run);
  if (!step || step.done.kind !== "demo") return;
  const key = demoStepKey(run);
  if (state.demoRequest?.key === key) return;
  set({ demoRequest: { key, action: step.done.demo } });
}

/** The host performed (or honestly degraded): advance the demo step —
 *  but only if the run still stands on the very step that asked. */
export function finishDemoPerformance(key: string): void {
  const run = state.run;
  if (state.demoRequest?.key === key) set({ demoRequest: null });
  if (!run || demoStepKey(run) !== key) return;
  withRun(completeDemoStep(run, TUT_ACTS));
}

/** The host unmounted or the performance was abandoned: drop the
 *  request without advancing (the step stands; Show me offers again). */
export function cancelDemoPerformance(key: string): void {
  if (state.demoRequest?.key === key) set({ demoRequest: null });
}

/** The card names what the current step is about; surfaces pulse it. */
export function setTutFocus(focus: string | null): void {
  if (state.tutFocus === focus) return;
  set({ tutFocus: focus });
}

export function useTutFocus(): string | null {
  return useSyncExternalStore(
    subscribeTutorial,
    () => state.tutFocus,
    () => null,
  );
}

export function dismissTutorialOffer(): void {
  const progress = { ...state.progress, offerDismissed: true };
  saveProgress(progress);
  set({ progress });
}

/** Coach marks: learned by using the real control, or by dismissing the
 *  hint. Silent and global — learned once, on any window, forever. */
export function noteCoachUse(id: CoachMarkId): void {
  const progress = learnCoachMark(state.progress, id);
  if (progress === state.progress) return;
  saveProgress(progress);
  set({ progress });
}

// ============================================================================
// THE LEARN DOOR + FIRST-VISIT WALKTHROUGHS (owner, Oct 17 2026).
// The door is shell-level state so every surface — ribbon, full-screen
// scenes, the War Room tab — opens the SAME Learn home overlay. The
// walkthrough machine is deliberately small: a place, a card index, and
// three ways out (finish, exit, full-lessons), every one of which records
// the place as walked — done is done and skipped is seen; neither nags.
// ============================================================================

/** Open the Learn home overlay (optionally deep-linked to one act). If a
 *  walkthrough card is up, the door supersedes it — settled as walked,
 *  same as starting a lesson: the player chose the school, no re-nag. */
export function openLearn(actId?: string): void {
  const progress = settleWalk();
  set({ progress, walk: null, learnOpen: true, learnFocusAct: actId ?? null });
}

export function closeLearn(): void {
  set({ learnOpen: false, learnFocusAct: null });
}

function gateCtx(blocked: boolean) {
  return {
    runActive: !!state.run && state.run.status === "active",
    battleOpen: state.battleOpen,
    walkOpen: !!state.walk,
    learnOpen: state.learnOpen,
    // The Settings beat owns the school's corner while it stands: a
    // first-visit walkthrough waits for it (unconsumed, as with every
    // veto) rather than stacking onto the same anchor.
    // THE OVERLAY QUEUE (see the state's debriefStanding note): while
    // the Daily Debrief's window stands, no first-visit card starts —
    // the entry is vetoed, not consumed, and the place introduces
    // itself on the next clear entry after the window clears.
    blocked: blocked || state.settingsBeatOpen || state.debriefStanding,
  };
}

/** THE OVERLAY QUEUE — the Debrief's check-in (store diagnostic,
 *  Nov 8 2026). DebriefWindow raises this while its window stands
 *  (offer or review) and lowers it when the window closes or the
 *  component unmounts. The judge's own suppression logic is NOT here
 *  and is not touched by the queue: this flag only arbitrates BETWEEN
 *  presenters, it never decides whether the debrief is owed. */
export function setDebriefStanding(standing: boolean): void {
  if (state.debriefStanding === standing) return;
  set({ debriefStanding: standing });
}

/**
 * A place was entered. Introduce it — first visit only, and only into
 * clear air (the gate in walkthroughs.ts). `blocked` is the caller's
 * veto: a live battle window is up, the prologue's height owns the
 * screen, or a modal the school must not stack over is showing. A blocked
 * first visit is NOT consumed: the place introduces itself on the next
 * clear entry instead.
 */
export function enterPlace(placeId: string, opts?: { blocked?: boolean }): void {
  if (!shouldStartWalkthrough(state.progress, placeId, gateCtx(!!opts?.blocked))) return;
  set({ walk: { placeId, card: 0, replay: false } });
}

/** The Learn home's "Walk me through again": replay a place's sequence on
 *  demand. Still gated on clear air — a replay never piles onto a lesson.
 *  The one air it does NOT need is the Learn overlay itself: this is only
 *  ever invoked FROM that overlay, so counting it as a blocker made every
 *  replay button dead by construction (owner report, Oct 19 2026). The
 *  set() below closes the overlay in the same breath. */
export function replayWalkthrough(placeId: string): void {
  const ctx = { ...gateCtx(false), learnOpen: false };
  if (!shouldStartWalkthrough(state.progress, placeId, ctx, { replay: true })) return;
  set({ learnOpen: false, learnFocusAct: null, walk: { placeId, card: 0, replay: true } });
}

function settleWalk(): TutProgress {
  if (!state.walk) return state.progress;
  const progress = markPlaceWalked(state.progress, state.walk.placeId);
  if (progress !== state.progress) saveProgress(progress);
  return progress;
}

/** Next card; stepping past the last card finishes the walk. */
export function walkNext(): void {
  const walk = state.walk;
  if (!walk) return;
  const place = placeById(walk.placeId);
  if (!place) {
    set({ walk: null });
    return;
  }
  if (walk.card + 1 >= walkCardCount(place)) {
    set({ progress: settleWalk(), walk: null });
    return;
  }
  set({ walk: { ...walk, card: walk.card + 1 } });
}

/** Back one card (never before the purpose card). */
export function walkBack(): void {
  if (!state.walk) return;
  set({ walk: { ...state.walk, card: Math.max(0, state.walk.card - 1) } });
}

/** The ✕ — leaving is always one tap, and leaving counts as seen: the
 *  place will not introduce itself again unasked (Exit Law + no-nag). */
export function walkExit(): void {
  if (!state.walk) return;
  set({ progress: settleWalk(), walk: null });
}

/** The last card's "Full lessons": record the walk, close the card, and
 *  open the Learn home deep-linked to this place's act (or the home
 *  itself, for a place the school has no act for yet). */
export function walkFullLessons(): void {
  const walk = state.walk;
  if (!walk) return;
  const place = placeById(walk.placeId);
  const progress = settleWalk();
  set({ progress, walk: null, learnOpen: true, learnFocusAct: place?.actId ?? null });
}

// The bus: observed actions fold into the active run. Subscribed once, at
// module load; with no run active every event is a no-op by construction.
subscribeTutEvents((ev) => {
  if (!state.run || state.run.status !== "active") return;
  const next = applyTutEvent(state.run, TUT_ACTS, ev);
  if (next !== state.run) withRun(next);
});

/** Test/debug surface: is the named act fully complete on this device? */
export function tutorialActComplete(actId: string): boolean {
  const act = actById(TUT_ACTS, actId);
  return act ? isActComplete(state.progress, act) : false;
}

// ============================================================================
// THE DOOR (door spec D3, Nov 1 2026): the two first-entry walls — the Daily
// Debrief's offer and the Cradle's first-visit walkthrough — wait until the
// guided battle is behind the player. A fresh founder meets the fight
// first; the walls fire exactly as before once the battle act is complete,
// and a founder who never fights still meets them from their SECOND
// session on. "Second session" is measured in page loads after the first
// one that asked: the first load to consult this helper writes the marker
// and stays suppressed for its whole lifetime; every later load reads the
// marker and lets the walls fire. Storage failure fails OPEN (walls as
// today) — suppression is a courtesy, never a gate.
// ============================================================================

const DOOR_FIRST_LOAD_KEY = "unbound-door-first-load";
/** This page load's latched answer to "was the marker already there?" */
let doorLoadSettled: boolean | null = null;

export function doorDone(): boolean {
  const act = actById(TUT_ACTS, "battle");
  if (act && isActComplete(state.progress, act)) return true;
  if (doorLoadSettled === null) {
    let seen = true;
    try {
      seen = window.localStorage.getItem(DOOR_FIRST_LOAD_KEY) != null;
      if (!seen) window.localStorage.setItem(DOOR_FIRST_LOAD_KEY, "1");
    } catch {
      seen = true;
    }
    doorLoadSettled = seen;
  }
  return doorLoadSettled;
}

/**
 * THE DEBRIEF STAYS OUT OF THE BEGINNING (owner ruling, Nov 2 2026):
 * "make sure that debriefing button and all that shit is out of the way —
 * we shouldn't be worried about that right now; this is still getting
 * through the very beginning." The Daily Debrief — its standing door and
 * its auto-offer alike — unlocks only when the door's tutorial is
 * FINISHED: the guided battle act complete, all eight lessons behind the
 * player. Unlike doorDone() there is NO second-session escape here: a
 * founder who bailed the battle mid-lessons meets the debrief only once
 * the lessons are done. The debrief system itself is untouched — for an
 * established player (act complete) this reads true and every debrief
 * rule behaves exactly as before.
 */
export function debriefUnlocked(): boolean {
  return tutorialActComplete("battle");
}

// ============================================================================
// THE PROLOGUE ON THE DOOR (owner directive, Nov 1 2026): the story order
// is battle first, then — when the player EXITS the battle — the prologue
// plays, and only then the account. The prologue is a once-per-player
// story beat: its seen flag persists in this same localStorage family
// (beside the tutorial progress it follows), so it survives sessions and
// is never re-served — not by staying in the battle, not by re-entering
// it, not by a reload mid-prologue. DoorBattle marks it seen the moment
// the prologue STARTS: a player who bails out of the story is never
// thrown back into it, exactly like a bailed battle (the door stash).
// Storage failure fails CLOSED to "seen" — a five-minute film must never
// become a recurring trap on a device that cannot remember it was shown.
// ============================================================================

const DOOR_PROLOGUE_KEY = "unbound-door-prologue-seen";

/** Has the door prologue already played (or been offered) on this device? */
export function doorPrologueSeen(): boolean {
  try {
    return window.localStorage.getItem(DOOR_PROLOGUE_KEY) != null;
  } catch {
    return true;
  }
}

export function markDoorPrologueSeen(): void {
  try {
    window.localStorage.setItem(DOOR_PROLOGUE_KEY, "1");
  } catch {
    /* ignore — the session's phase flow still shows it only once */
  }
}

// ============================================================================
// THE PROLOGUE PACKAGE (owner's ruling, Nov 6 2026): the film is the
// player's to keep, not a once-only showing. Two doors ride on the
// record above:
//   · AUTO-PLAY, TOGGLED — a Settings switch on the device record
//     (game/i18n/device's prologueAutoplay, default ON = the shipped
//     door). It governs ONLY the automatic servings: the door's own
//     first beat (DoorBattle) and the shell's catch-up seams
//     (TutorialHost). OFF: the door opens straight through for
//     everyone, and the film is never auto-served — but it is NOT
//     marked seen, so switching back ON serves an unserved player
//     exactly as before.
//   · REPLAY, ON REQUEST — a hard button (Settings; the Cradle menu)
//     that plays the film on demand, whatever the seen flag says and
//     whatever the toggle says. Asking marks the film seen at the
//     START — the door's own doctrine (a served story is recorded
//     when it begins) — which also makes every auto seam stand down,
//     so a replay can never be followed by an ambush second serving.
// ============================================================================

/** Does this device let the prologue auto-play at the door? (The
 *  Settings toggle; default ON. The replay doors never consult it.) */
export function doorPrologueAutoplay(): boolean {
  return deviceSnapshot().prologueAutoplay;
}

/** THE auto-play predicate — the one question both presenters ask:
 *  does the device's toggle allow an automatic serving? (Owner's
 *  ruling, Nov 8 2026 — below: the lifetime seen record NO LONGER
 *  gates this. It is still written at every serving, and other
 *  readers may use it, but no auto-play seam reads it as a gate.) */
export function prologueShouldAutoplay(): boolean {
  return doorPrologueAutoplay();
}

// ============================================================================
// EVERY LOGIN (owner's ruling, Nov 8 2026): "I don't want to prolong
// it — if I wanna skip the prologue, I'll skip it myself. I want to
// see the prologue every time I log in."
//
// The film auto-serves ONCE PER LOGIN — at the shell's session start
// for signed-in players (every account, seen or not) and on the
// signed-out door exactly as before. The lifetime seen flag above
// stopped established players from EVER being served in the shell:
// Hans, whose narration the film carries, had never once seen it come
// in at the beginning. The once-only discipline survives one level
// down, scoped to the login session instead of the device's lifetime:
// a session marker (sessionStorage — it dies with the tab — plus a
// memory fallback for devices that refuse it) records that THIS
// login has had its serving. play.tsx's localLogout — the one choke
// point every sign-out path funnels through — clears it, so signing
// out and back in is a new login and serves again; a bare reload is
// NOT a new login and does not re-serve. The meet keeps its own
// once-per-device rule (adjutantMet) untouched: only the FILM
// repeats. The standing Skip is untouched: visible from the first
// second, the whole play — skipping is the player's own tap, every
// time, exactly as he ruled.
//
// THE ABSENCE AMENDMENT (Nov 8 2026, later — the replication's
// conviction): the marker above trusts sessionStorage as the session
// boundary, but on a phone the webview keeps sessionStorage alive
// across the app closes a player counts as leaving — Hans was in and
// out of TEST all evening on one unbroken browser session, so his
// fresh open was silently "already served" and the film never came.
// A fresh app open IS the login in the player's accounting, so the
// marker now EXPIRES on absence: if the player had been gone at least
// PROLOGUE_SERVE_ABSENCE_MS when this page loaded (the debrief
// clock's boot read — debriefAbsenceMsAtBoot), a marker inherited
// from before the absence is cleared before the shell asks, and the
// return is served like the login it is. Every standing rule is
// preserved: the judgement is frozen at page load, so a bare reload
// moments later still holds the marker; a serving that happened in
// THIS page load (the door's, on the road in) is never expired under
// the shell; the sign-out reset and the Settings toggle are
// untouched.
// ============================================================================

const PROLOGUE_SESSION_KEY = "unbound-prologue-served-session";
let prologueSessionServedMem = false;

/** THE ABSENCE WINDOW (owner's pencil, Nov 8 2026): how long a player
 *  must have been gone before a return counts as a new login and the
 *  session marker expires. Retune here — one line. */
export const PROLOGUE_SERVE_ABSENCE_MS = 30 * 60_000;

/** The pure question, pinned at the boundary by tests: has an absence
 *  of this length run long enough to expire the marker? */
export function prologueServeAbsenceExpired(absenceMs: number): boolean {
  return absenceMs >= PROLOGUE_SERVE_ABSENCE_MS;
}

/** A serving began in THIS page load (the door marks on the road in,
 *  the shell marks at its own serve). The absence judgement never
 *  expires such a marker — it belongs to the login in progress, not
 *  to the one before the absence. */
let prologueServedThisPageLoad = false;
/** The absence judgement runs once per page load (the boot absence is
 *  frozen, so re-judging could only repeat the answer). A sign-out
 *  resets it with the rest of the login state. */
let prologueAbsenceJudged = false;

/** THE ABSENCE AMENDMENT, applied lazily at the first serve question
 *  of the page load: an inherited marker older than the absence
 *  window is cleared, so the return is owed its serving. */
function expirePrologueServeMarkerIfAbsent(): void {
  if (prologueAbsenceJudged) return;
  prologueAbsenceJudged = true;
  if (prologueServedThisPageLoad) return;
  if (!prologueServeAbsenceExpired(debriefAbsenceMsAtBoot())) return;
  prologueSessionServedMem = false;
  try {
    window.sessionStorage.removeItem(PROLOGUE_SESSION_KEY);
  } catch {
    /* nothing to clear where nothing could be stored */
  }
}

/** Has THIS login session already had its automatic serving? */
export function prologueServedThisSession(): boolean {
  expirePrologueServeMarkerIfAbsent();
  if (prologueSessionServedMem) return true;
  try {
    return window.sessionStorage.getItem(PROLOGUE_SESSION_KEY) != null;
  } catch {
    return false;
  }
}

/** Record this login's serving — called the moment a serving starts,
 *  by the door and by the shell alike, so the two can never double up
 *  inside one session (a new player's door serving covers his first
 *  shell session too). */
export function markPrologueServedThisSession(): void {
  prologueSessionServedMem = true;
  prologueServedThisPageLoad = true;
  try {
    window.sessionStorage.setItem(PROLOGUE_SESSION_KEY, "1");
  } catch {
    /* the memory fallback above still holds this page's session */
  }
}

/** A sign-out ends the login: the next sign-in is a new login and is
 *  owed its serving. Called from play.tsx's localLogout only. */
export function resetPrologueSessionServe(): void {
  prologueSessionServedMem = false;
  prologueServedThisPageLoad = false;
  prologueAbsenceJudged = false;
  try {
    window.sessionStorage.removeItem(PROLOGUE_SESSION_KEY);
  } catch {
    /* nothing to clear where nothing could be stored */
  }
}

/** THE login-serve question the shell asks at its first clear moment:
 *  the toggle allows it AND this login has not been served yet. The
 *  seen record is not consulted — that is the Nov 8 ruling. */
export function prologueLoginServeDue(): boolean {
  return prologueShouldAutoplay() && !prologueServedThisSession();
}

/** A replay door was tapped: stand the film up. Marks the story seen
 *  at the start (see the header above) and raises the replay flag the
 *  shell's presenter renders from. Nothing else in the store moves. */
export function requestPrologueReplay(): void {
  markDoorPrologueSeen();
  if (!state.prologueReplayOpen) set({ prologueReplayOpen: true });
}

/** The replayed film ended or was skipped: lower the flag. The
 *  player is back where he stood — no other state is touched. */
export function closePrologueReplay(): void {
  if (state.prologueReplayOpen) set({ prologueReplayOpen: false });
}

// ============================================================================
// THE SETTINGS BEAT (owner, Nov 8 2026): "make sure that people know
// what the settings area is. I mean, that they know that they can go
// and change things — that's very important."
//
// Total Customization is a pillar of this game — the dials (HUD
// scale, text size, window look, sensitivity, sound) ARE the feature
// for a player whose hands don't fit the defaults — and until now
// nothing ever told a new player the area existed. So exactly once,
// on his first clear stand on the Cradle past the door's beginning,
// a small card names Settings and what lives there, with a button
// that takes him there. The record lives in this same localStorage
// family, beside the door prologue's: shown once, never again —
// either exit (Open Settings, or the dismiss) records it, exactly
// like a walkthrough's. Storage failure fails CLOSED to "seen" — a
// teaching card must never become a recurring nag on a device that
// cannot remember it was shown.
// ============================================================================

const SETTINGS_BEAT_KEY = "unbound-settings-beat-seen";

/** Has the Settings beat already been served on this device? */
export function settingsBeatSeen(): boolean {
  try {
    return window.localStorage.getItem(SETTINGS_BEAT_KEY) != null;
  } catch {
    return true;
  }
}

export function markSettingsBeatSeen(): void {
  try {
    window.localStorage.setItem(SETTINGS_BEAT_KEY, "1");
  } catch {
    /* ignore — the session's gate still serves it only once */
  }
}

/** The gate (TutorialHost) raises the card. The record is NOT written
 *  here: the card stands until the player answers it, and only an
 *  answer settles it — a card covered mid-stand by a battle or a
 *  ground is hidden by the presenter's render gate, never consumed. */
export function openSettingsBeat(): void {
  if (!state.settingsBeatOpen) set({ settingsBeatOpen: true });
}

/** Either of the card's exits: record it seen (done is done, and
 *  dismissed is seen — neither nags) and lower the card. The "Open
 *  Settings" exit additionally asks the settings door's host to open
 *  the sheet — that call is the card's own (game/settings-door). */
export function settleSettingsBeat(): void {
  markSettingsBeatSeen();
  if (state.settingsBeatOpen) set({ settingsBeatOpen: false });
}

// ============================================================================
// POINT, DON'T OPEN (owner ruling 2026-11-05): the battle's squads window
// is never opened FOR the player anymore — its side-rail tab carries a
// highlight until the player has opened the window once himself on this
// device. After that the tab goes quiet: he knows where the door lives.
// Storage failure fails CLOSED to "introduced" — a highlight must never
// become a permanent nag on a device that cannot remember it was used.
// ============================================================================

const SQUADS_WINDOW_KEY = "unbound-squads-window-seen";

/** Has the player ever opened the battle squads window himself? */
export function squadsWindowIntroduced(): boolean {
  try {
    return window.localStorage.getItem(SQUADS_WINDOW_KEY) != null;
  } catch {
    return true;
  }
}

export function markSquadsWindowIntroduced(): void {
  try {
    window.localStorage.setItem(SQUADS_WINDOW_KEY, "1");
  } catch {
    /* ignore — the highlight simply returns next battle */
  }
}

// ============================================================================
// THE MISSED SEQUENCE (owner's grade, Nov 2 2026): the prologue's ONLY
// trigger lived in DoorBattle, which routes/play.tsx mounts exclusively
// in the signed-out branch — so a signed-in player could never receive
// it: DoorBattle unmounts at sign-in, DoorPrologue has no other renderer,
// and the door itself refuses to re-arm for a device whose battle act is
// complete. An established player exiting a battle in the shell — the
// path a real player actually takes — had no code path to the story at
// all. The shell's presenter (TutorialHost) delivered the sequence ONCE
// to a player it was still owed to (the catch-up this section used to
// define: doorDone && never served). The Nov 8 2026 ruling above
// supersedes the once-only catch-up: the shell now serves at EVERY
// login's first clear moment (prologueLoginServeDue), so the catch-up
// question is retired — a player past the door is not owed once, he is
// served every time he signs in, like everyone else.
// ============================================================================

/** The story presenter (TutorialHost) raises this while the prologue or
 *  the meet owns the screen, and lowers it when the story ends. The
 *  Debrief's judge/door and the shell's walkthrough vetoes read it. */
export function setStoryOpen(open: boolean): void {
  if (state.storyOpen === open) return;
  set({ storyOpen: open });
}

/** The current lesson's id, for hosts that narrate progress. */
export function currentLessonId(): string | null {
  return state.run ? currentLesson(TUT_ACTS, state.run)?.id ?? null : null;
}
