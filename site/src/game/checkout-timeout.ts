// checkout-timeout.ts — THE BUY PATH'S BOUNDED WAIT (Nov 9 2026).
//
// The convicted defect (store diagnostic, Nov 8 2026): NO timeout existed
// anywhere on the buy path. If the checkout call stalled — a hung server
// function, a hung upstream mint — the player's Buy button sat on
// "Opening checkout…" FOREVER: no error, no way out, the press gate held
// for the rest of the session. A stall must become an honest, timed
// answer instead: the wait ends, the sheet says what happened in plain
// words, and the button is live again.
//
// This module is the client half: a race between the work and one named
// bound. It does NOT abort the underlying request (the server-function
// transport takes no signal); it stops WAITING on it. A late answer is
// ignored by the race — for the Xsolla checkout that is safe by
// construction (a minted token is not a charge; money moves only at Pay
// Station, which never opened), and for the Votives rail the overlay's
// timeout copy tells the player to check their wallet before retrying,
// because a late-landing spend is possible there.
//
// The server half lives in payments/xsolla-provider.ts
// (XSOLLA_TOKEN_REQUEST_TIMEOUT_MS): the outbound mint fetch is aborted
// at its own, shorter bound, so the server answers before this client
// bound is ever reached in the common stall.

/** The one bound on every client-side buy wait: 20 seconds. Long enough
 *  for a slow mint on a bad connection; short enough that a stall reads
 *  as an answer, not a freeze. */
export const CHECKOUT_OPEN_TIMEOUT_MS = 20_000;

/** The rejection a bounded wait produces when the bound runs out. A
 *  distinct class (not a message match) so callers can tell "no answer
 *  in time" apart from "the answer was a refusal" and word it honestly. */
export class CheckoutTimeoutError extends Error {
  readonly code = "checkout-timeout" as const;
  constructor(ms: number = CHECKOUT_OPEN_TIMEOUT_MS) {
    super(`No answer within ${Math.round(ms / 1000)}s.`);
    this.name = "CheckoutTimeoutError";
  }
}

export function isCheckoutTimeout(err: unknown): err is CheckoutTimeoutError {
  return err instanceof CheckoutTimeoutError;
}

/**
 * Await `work`, but no longer than `ms`. Resolves/rejects exactly as
 * `work` does when it settles in time; rejects with CheckoutTimeoutError
 * when the bound runs out first. The underlying promise keeps its race
 * handlers after the bound, so a late rejection is never unhandled.
 */
export async function withCheckoutTimeout<T>(
  work: Promise<T>,
  ms: number = CHECKOUT_OPEN_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new CheckoutTimeoutError(ms)), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
