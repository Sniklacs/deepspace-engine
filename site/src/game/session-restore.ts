// session-restore.ts — the boot restore's verdict machine (load-stability
// fix, Nov 22 2026).
//
// THE DEFECT THIS REPLACES: the /play boot restore read a persisted token,
// then ran `meFn(...).catch(() => null)` and treated `null` — which is
// what a TRANSPORT failure collapses to — as a sign-out verdict. One
// timeout, one tunnel hiccup, one cold-function abort at the wrong
// moment and the restore deleted the stored token and dumped the player
// at the auth surface, permanently: the next launch had nothing to
// restore. On a weak phone that is "kicked out the first ~10 times
// before it stabilizes" — it stabilizes on the first launch where every
// call happens to land.
//
// THE RULE: silence is not a verdict. The server answers a token it does
// not know with a well-formed `{ signedOut: true }` (see meFn / getState
// in game/api.ts) — that, and only that, may end a session on the
// device. A rejected promise means the question never arrived; the
// honest answers to it are RETRY, and then — if the world stays
// unreachable — a standing "can't reach" surface with the token KEPT,
// the same doctrine src/routes/the-fall.tsx already speaks ("The signal
// did not carry. Try again in a moment.").
//
// This module is the pure machine: it takes the two calls as thunks so a
// test can script rejections and verdicts without a network, and it
// reports which of the three endings happened. The component owns the
// side effects (applying state, localLogout, the unreachable flag).

/** The two server answers the restore consults. */
export interface RestoreMe {
  signedOut?: boolean;
}

/** Waits between attempts, ms. Attempts = delays + 1 (6 tries over ~42 s
 *  of wall clock on the default ladder — a bad minute at launch, not a
 *  lost session). */
export const RESTORE_DELAYS_MS: readonly number[] = [1500, 3000, 6000, 12000, 20000];

export type RestoreOutcome<S> =
  | { kind: "signed-in"; state: S; attempts: number }
  | { kind: "signed-out"; attempts: number }
  | { kind: "unreachable"; attempts: number }
  | { kind: "stopped"; attempts: number };

export interface SessionRestoreDeps<S> {
  /** Resolves with the server's session answer; REJECTS on transport failure. */
  me: () => Promise<RestoreMe | null | undefined>;
  /** Resolves with the state answer; REJECTS on transport failure. */
  state: () => Promise<S>;
  /** The state answer's own sign-out verdict (a resolved truth, not silence). */
  stateSignedOut: (s: S) => boolean;
  delaysMs?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
  /** Cancellation (unmount / token changed): stop between and during attempts. */
  shouldStop?: () => boolean;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Run the restore: me, then state, retrying the pair while the failures
 * are transport-shaped. A resolved signedOut from either call is the
 * only road to "signed-out". Exhausting the ladder with nothing but
 * silence is "unreachable" — the caller keeps the token and offers a
 * retry door; it never logs the player out on silence.
 */
export async function restoreSession<S>(deps: SessionRestoreDeps<S>): Promise<RestoreOutcome<S>> {
  const delays = deps.delaysMs ?? RESTORE_DELAYS_MS;
  const sleep = deps.sleep ?? realSleep;
  const stop = deps.shouldStop ?? (() => false);
  let attempts = 0;
  for (let i = 0; ; i++) {
    if (stop()) return { kind: "stopped", attempts };
    attempts++;
    try {
      const me = await deps.me();
      if (me && me.signedOut) return { kind: "signed-out", attempts };
      // A nullish RESOLUTION is not a verdict either — the server always
      // answers an object; treat an empty one as a broken answer and let
      // the retry ladder judge it, never the logout.
      if (!me) throw new Error("session restore: empty me answer");
      const s = await deps.state();
      if (deps.stateSignedOut(s)) return { kind: "signed-out", attempts };
      return { kind: "signed-in", state: s, attempts };
    } catch {
      if (stop()) return { kind: "stopped", attempts };
      if (i >= delays.length) return { kind: "unreachable", attempts };
      await sleep(delays[i]);
    }
  }
}
