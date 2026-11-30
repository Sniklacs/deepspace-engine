// help-guide-store.ts — THE HELM OFFICER'S SESSION STORE (owner,
// Nov 22 2026).
//
// The help guide's client-side state: a direction in flight, the
// arrival (ring + the one-time offer), a show-through in progress,
// and the per-destination refusal record. SESSION-scoped by design
// (a pencil, Hans's strike): a refusal silences re-offers for the
// session; the standing button is always there to ask again, which
// is the player's tap — never his pop-up.
//
// THE FADE (Hans, Nov 22 ~11:43): his help fades per destination as
// the player demonstrates doing the thing unaided — by the hand →
// alongside → on your own. A destination proven solo (the evidence
// readers live in officer-director.ts: provenDestinations over the
// colony's real state, plus the completion-report seam) is recorded
// here as soloDone, and the arrival offer never stands for it
// again. He still DIRECTS when asked, and a show-through asked for
// from the help window still runs — the fade retires only his
// offer to teach, never his willingness.
//
// Navigation itself is performed by play.tsx (it owns the tab state
// and the doors): components call requestHelpGo / requestHelpBack,
// play subscribes and performs, then calls arriveHelp once the
// destination stands. The Origin is recorded by play's switchTab, so
// the back door returns the player to exactly where they asked from.

import { useSyncExternalStore } from "react";

export interface HelpGuideUiState {
  /** Destination just arrived at — the ring stands on its anchor. */
  arrivalDestId: string | null;
  /** The one-time offer card is standing ("show you how?"), and the
   *  destination it asks about (kept apart from the arrival so the
   *  ring can retire on its timer while the question stands). */
  offerOpen: boolean;
  offerDestId: string | null;
  /** Show-through in progress: destination + step index. */
  walkDestId: string | null;
  walkStep: number;
  /** Destinations whose offer was refused (or whose walk finished):
   *  never re-offered unprompted this session. */
  refused: Record<string, true>;
  /** Destinations the player has proven solo (the fade): the offer
   *  to show them how never stands again. Directing is untouched. */
  soloDone: Record<string, true>;
  /** Director suggestion key the player waved off; he waits until
   *  the suggestion itself changes (a new key) or the state does. */
  suggestionWavedKey: string | null;
  /** A "show me" asked from the help window: the walk starts when
   *  the arrival lands (arriveHelp consumes this). */
  pendingWalkDestId: string | null;
}

const INITIAL: HelpGuideUiState = {
  arrivalDestId: null,
  offerOpen: false,
  offerDestId: null,
  walkDestId: null,
  walkStep: 0,
  refused: {},
  soloDone: {},
  suggestionWavedKey: null,
  pendingWalkDestId: null,
};

let state: HelpGuideUiState = INITIAL;
const listeners = new Set<() => void>();

function emit(next: HelpGuideUiState): void {
  state = next;
  for (const fn of [...listeners]) fn();
}

export function getHelpGuideState(): HelpGuideUiState {
  return state;
}

export function useHelpGuideState(): HelpGuideUiState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => state,
    () => state,
  );
}

/** Test seam: reset the session store. */
export function resetHelpGuideStore(): void {
  state = INITIAL;
}

// ---- the navigation bus (play.tsx performs) ----

type HelpGoListener = (destId: string) => void;
const goListeners = new Set<HelpGoListener>();
let backListener: (() => void) | null = null;

/** Ask play to direct the player to a destination. */
export function requestHelpGo(destId: string): void {
  for (const fn of [...goListeners]) fn(destId);
}

/** Ask play to take the player back (the Origin door). */
export function requestHelpBack(): void {
  backListener?.();
}

export function subscribeHelpGo(fn: HelpGoListener): () => void {
  goListeners.add(fn);
  return () => {
    goListeners.delete(fn);
  };
}

export function subscribeHelpBack(fn: () => void): () => void {
  backListener = fn;
  return () => {
    if (backListener === fn) backListener = null;
  };
}

// ---- the course bus (play.tsx performs via officerCourseFn) ----

type HelpCourseListener = (op: "set" | "drop" | "clear", techId?: string) => void;
let courseListener: HelpCourseListener | null = null;

/** Ask play to lay in / drop / clear the officer's course. */
export function requestOfficerCourse(op: "set" | "drop" | "clear", techId?: string): void {
  courseListener?.(op, techId);
}

export function subscribeHelpCourse(fn: HelpCourseListener): () => void {
  courseListener = fn;
  return () => {
    if (courseListener === fn) courseListener = null;
  };
}

// ---- arrival / offer / walk ----

/** play calls this once the destination stands: ring its anchor and
 *  ask ONCE — unless this destination's offer was already refused
 *  or walked this session, or the player has proven the place solo
 *  (the fade) (then: ring only, no card). */
export function arriveHelp(destId: string): void {
  const refused = !!state.refused[destId];
  const proven = !!state.soloDone[destId];
  const walk = state.pendingWalkDestId === destId;
  emit({
    ...state,
    arrivalDestId: destId,
    offerOpen: !refused && !proven && !walk,
    offerDestId: !refused && !proven && !walk ? destId : null,
    walkDestId: walk ? destId : null,
    walkStep: 0,
    pendingWalkDestId: null,
  });
}

/** THE FADE lands: the player did this destination's work unaided.
 *  Recorded — the offer to show them how never stands for it again
 *  (a standing offer for the place retires on the spot). Directing
 *  and asked-for walks are untouched. Idempotent. */
export function markHelpSoloDone(destId: string): void {
  if (state.soloDone[destId]) return;
  emit({
    ...state,
    soloDone: { ...state.soloDone, [destId]: true },
    offerOpen: state.offerDestId === destId ? false : state.offerOpen,
    offerDestId: state.offerDestId === destId ? null : state.offerDestId,
  });
}

/** Queue a show-through to start on arrival (the help window's
 *  "show me" door: direct first, then the walk stands). */
export function queueHelpWalk(destId: string): void {
  emit({ ...state, pendingWalkDestId: destId });
}

/** The ring's time is up (the host times it): clear the ring only —
 *  the offer question stands until it is answered or the player
 *  navigates away (play retires it on a manual tab switch). */
export function clearHelpArrival(): void {
  if (state.arrivalDestId === null) return;
  emit({ ...state, arrivalDestId: null });
}

/** Retire a standing offer without recording an answer (the player
 *  walked away under their own power). A later fresh arrival may
 *  ask again — once, as always. */
export function retireHelpOffer(): void {
  if (!state.offerOpen) return;
  emit({ ...state, offerOpen: false, offerDestId: null });
}

/** YES on the offer: run the show-through from step 0. */
export function acceptHelpOffer(): void {
  const destId = state.offerDestId ?? state.arrivalDestId;
  if (!destId) return;
  emit({ ...state, offerOpen: false, offerDestId: null, walkDestId: destId, walkStep: 0 });
}

/** NO on the offer: he steps back. Recorded — never re-offered
 *  unprompted this session, on this destination. */
export function refuseHelpOffer(): void {
  const destId = state.offerDestId ?? state.arrivalDestId;
  if (!destId) {
    emit({ ...state, offerOpen: false, offerDestId: null });
    return;
  }
  emit({
    ...state,
    offerOpen: false,
    offerDestId: null,
    arrivalDestId: null,
    refused: { ...state.refused, [destId]: true },
  });
}

/** Start a show-through directly (from the help window's "show me"
 *  door on a destination row — the player's ask, not an arrival). */
export function startHelpWalk(destId: string): void {
  emit({ ...state, walkDestId: destId, walkStep: 0, offerOpen: false, offerDestId: null });
}

export function helpWalkNext(total: number): void {
  if (!state.walkDestId) return;
  if (state.walkStep + 1 >= total) {
    endHelpWalk();
    return;
  }
  emit({ ...state, walkStep: state.walkStep + 1 });
}

export function helpWalkBack(): void {
  if (!state.walkDestId) return;
  emit({ ...state, walkStep: Math.max(0, state.walkStep - 1) });
}

/** Exit the show-through — always works (Exit Law). Finishing or
 *  leaving marks the destination served: no re-offer this session. */
export function endHelpWalk(): void {
  const destId = state.walkDestId;
  if (!destId) return;
  emit({
    ...state,
    walkDestId: null,
    walkStep: 0,
    arrivalDestId: null,
    refused: { ...state.refused, [destId]: true },
  });
}

/** Wave off the director's standing suggestion: he waits. A new
 *  suggestion (a new key) may stand; this one does not repeat. */
export function waveHelpSuggestion(key: string): void {
  emit({ ...state, suggestionWavedKey: key });
}
