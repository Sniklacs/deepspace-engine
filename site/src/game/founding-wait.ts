// founding-wait.ts — THE FOUNDING WAIT (Nov 22 2026).
//
// The convicted defect (flow rig, Nov 21 + Nov 22): founding a colony could
// hang FOREVER. The chain — RaceSelect's "Found The Cradle" → doFound →
// doCreate → createGameFn — awaited the server function with no bound
// anywhere: the transport takes no abort signal, and a `.catch` only fires
// on rejection, never on a promise that never settles. While it hung, the
// screen's only button sat disabled under the standing words "Founding a
// Colony", and RaceSelect rendered no exit at all — a wait with no state
// and no door, which a player reads as a freeze (Exit Law / Click Law).
//
// This module is the pure core of the fix: the wait as a state machine.
// Hans's approved shape: any founding wait past the threshold becomes a
// truthful standing state — "Taking a while — tap to check again" — where
// the check is a READ (it can find a colony the server already founded;
// it can never found a second one), the exit stands the whole time, and a
// retry is only ever offered once a check has PROVEN no colony stands and
// the first try is known never to have arrived — and even then it carries
// the same founding key, so the server answers with the one colony the
// key already made (see the foundingKey half of createGameFn in api.ts).
//
// No timers, no fetch, no React — the component owns the clock and the
// wire; everything here is testable in isolation (the portal-health.ts
// pattern).

/** A founding wait longer than this stands as "Taking a while". A healthy
 *  founding is a save write + ecology attach — well under 2 s even cold;
 *  a cold serverless start on a bad connection can honestly take ~5 s
 *  (the health pings bound at 5 s; the buy path's heavier mint bounds at
 *  20 s). 10 s is ~2× the healthy worst case: a healthy chain never shows
 *  the slow state, and a dead one answers in 10 s instead of forever. */
export const FOUNDING_SLOW_MS = 10_000;

/** A check-again read longer than this reports "still can't reach the
 *  server" and returns the player to the slow state — the read is the
 *  same weight class as the founding call, so it carries the same bound. */
export const FOUNDING_RECHECK_MS = 10_000;

export type FoundingWaitPhase = "idle" | "waiting" | "slow" | "checking";

export interface FoundingWaitState {
  phase: FoundingWaitPhase;
  /** ms epoch the current founding attempt (or retry) began. */
  since: number;
  /** ms epoch the slow state began (null until it does). */
  slowSince: number | null;
  /** ms epoch the current check-again read began (null unless checking). */
  checkSince: number | null;
  /** What the founding call itself has done: still in flight, or known
   *  to have failed at the wire. (An ok/refused answer CLOSES the arc —
   *  it is never stored here.) */
  createSettled: "pending" | "unreachable";
  /** What the latest check-again read found. */
  checkSettled: "none" | "empty" | "failed";
}

export const FOUNDING_WAIT_IDLE: FoundingWaitState = {
  phase: "idle",
  since: 0,
  slowSince: null,
  checkSince: null,
  createSettled: "pending",
  checkSettled: "none",
};

export type FoundingWaitEvent =
  | { type: "start"; now: number }
  | { type: "tick"; now: number }
  | { type: "create-unreachable"; now: number }
  | { type: "check-start"; now: number }
  | { type: "check-empty" }
  | { type: "check-failed" }
  | { type: "retry-start"; now: number }
  | { type: "close" };

export function foundingWaitReducer(state: FoundingWaitState, event: FoundingWaitEvent): FoundingWaitState {
  switch (event.type) {
    case "start":
      return {
        phase: "waiting",
        since: event.now,
        slowSince: null,
        checkSince: null,
        createSettled: "pending",
        checkSettled: "none",
      };
    case "tick": {
      if (state.phase === "waiting" && event.now - state.since >= FOUNDING_SLOW_MS) {
        return { ...state, phase: "slow", slowSince: event.now };
      }
      if (state.phase === "checking" && state.checkSince !== null && event.now - state.checkSince >= FOUNDING_RECHECK_MS) {
        // The read itself stalled past its bound: that IS a failed check.
        return { ...state, phase: "slow", checkSince: null, checkSettled: "failed" };
      }
      return state;
    }
    case "create-unreachable": {
      // The founding call failed at the wire. The server may still have
      // settled it (the answer died, not the work) — so this never ends
      // the arc; it moves the wait to the slow state, where the re-check
      // read delivers the verdict.
      if (state.phase === "idle") return state;
      if (state.phase === "waiting") {
        return { ...state, phase: "slow", slowSince: event.now, createSettled: "unreachable" };
      }
      return { ...state, createSettled: "unreachable" };
    }
    case "check-start":
      if (state.phase !== "slow") return state;
      return { ...state, phase: "checking", checkSince: event.now };
    case "check-empty":
      if (state.phase !== "checking") return state;
      return { ...state, phase: "slow", checkSince: null, checkSettled: "empty" };
    case "check-failed":
      if (state.phase !== "checking") return state;
      return { ...state, phase: "slow", checkSince: null, checkSettled: "failed" };
    case "retry-start":
      if (!foundingWaitCanRetry(state)) return state;
      return {
        phase: "waiting",
        since: event.now,
        slowSince: null,
        checkSince: null,
        createSettled: "pending",
        checkSettled: "none",
      };
    case "close":
      return FOUNDING_WAIT_IDLE;
  }
}

/** The one truthful line the wait panel stands under its heading.
 *  While a check read is in flight the previous line stays (the panel
 *  must not flicker mid-read); the button carries the checking state. */
export type FoundingWaitLine = "waiting" | "slow" | "unreachable" | "still-pending" | "check-failed";

export function foundingWaitLine(state: FoundingWaitState): FoundingWaitLine | null {
  if (state.phase === "idle") return null;
  if (state.phase === "waiting") return "waiting";
  if (state.checkSettled === "failed") return "check-failed";
  if (state.checkSettled === "empty") return "still-pending";
  if (state.createSettled === "unreachable") return "unreachable";
  return "slow";
}

/** A fresh founding attempt may only be offered when it is PROVEN safe:
 *  the wait stands slow, the first try is known to have failed at the
 *  wire, AND a check read has proven no colony stands. The retry carries
 *  the same founding key, so even a first try that secretly landed is
 *  answered by the server with that same colony — never a second one. */
export function foundingWaitCanRetry(state: FoundingWaitState): boolean {
  return state.phase === "slow" && state.createSettled === "unreachable" && state.checkSettled === "empty";
}

export function foundingWaitIsOpen(state: FoundingWaitState): boolean {
  return state.phase !== "idle";
}

/** A fresh founding key for one founding arc. Every create call of the
 *  arc (the first try and any proven-safe retry) carries the same key. */
export function newFoundingKey(): string {
  return "fk" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* ------------------------------------------------------------------ */
/* The server's founding-key book (api.ts createGameFn rides these)     */
/* ------------------------------------------------------------------ */

/** The most founding keys an account's book keeps. An arc uses one key;
 *  twenty covers a long life of foundings while the book stays tiny.
 *  Oldest keys fall off first — a replay that old is a new founding in
 *  every way that matters. */
export const FOUNDING_KEY_BOOK_MAX = 20;

/** The structural shape of the saves book the key helpers read/write —
 *  AccountSaves satisfies it; tests can build it bare. */
export interface FoundingKeyBook {
  games: Record<string, { race?: unknown } | undefined>;
  foundingKeys?: Record<string, string>;
}

/** If this founding key already founded a colony that still stands,
 *  return its gameId — the caller answers with THAT colony instead of
 *  founding a second one. A key whose colony was since deleted (or was
 *  never recorded) resolves to null: the founding proceeds. */
export function foundingReplayGameId(book: FoundingKeyBook, key: string | undefined): string | null {
  if (!key) return null;
  const gameId = book.foundingKeys?.[key];
  if (!gameId) return null;
  const game = book.games[gameId];
  if (!game || !game.race) return null;
  return gameId;
}

/** Record that `key` founded `gameId`, trimming the book to its cap. */
export function recordFoundingKey(book: { foundingKeys?: Record<string, string> }, key: string | undefined, gameId: string): void {
  if (!key) return;
  const keys = { ...(book.foundingKeys ?? {}), [key]: gameId };
  const ids = Object.keys(keys);
  while (ids.length > FOUNDING_KEY_BOOK_MAX) {
    const oldest = ids.shift()!;
    delete keys[oldest];
  }
  book.foundingKeys = keys;
}
