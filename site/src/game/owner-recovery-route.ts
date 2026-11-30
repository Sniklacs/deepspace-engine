// OWNER RECOVERY — the keyed support path for a locked-out account
// (Nov 6 2026).
//
//   POST /owner-recover?key=<OWNER_VIEW_KEY>
//   body: { "account": "<colony name>", "newPassword": "<new password>" }
//
// This exists because the owner's own lockout is what surfaced the whole
// missing flow — and because until reset mail is configured (mailer.ts),
// SOMEONE has to be able to let a locked-out player back in. The owner
// is that someone. The gate is the owner readout's gate, with the same
// discipline:
//
//   • No OWNER_VIEW_KEY configured, no key given, or the wrong key →
//     404 with no body, as if the route were not there (fails closed).
//   • Behind the key: the new password is judged by the Oct 24 policy,
//     every session the account holds is revoked, and any outstanding
//     reset tokens for the account are burned (password-reset.ts
//     ownerResetPassword).
//
// It is not linked from anywhere and never reachable from the player UI
// — transport-layer only, wired like the owner readout in serve.ts,
// vite.config.ts and vercel-entry.ts.
//
// SERVER-ONLY: reaches the store through password-reset.ts.

import { timingSafeEqual } from "node:crypto";
import { ownerResetPassword } from "./password-reset";

/** The one path all three servers answer on. `vite.config.ts` repeats
 *  this literal (the config cannot import this module at load time);
 *  owner-recovery tests pin the copies to each other. */
export const OWNER_RECOVERY_PATH = "/owner-recover";

export interface OwnerRecoveryHttpResult {
  status: number;
  body: Record<string, unknown> | null;
}

function keyMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Handle one recovery request. The gate is checked before the body is
 * even parsed: behind a failed gate the route does not exist.
 */
export async function handleOwnerRecoveryRequest(input: {
  key: string | null;
  rawBody: string;
  /** Test seam; production reads OWNER_VIEW_KEY from the environment. */
  expectedKey?: string;
  /** Test seam; production resets through the real engine. */
  reset?: typeof ownerResetPassword;
}): Promise<OwnerRecoveryHttpResult> {
  const expected = input.expectedKey ?? process.env.OWNER_VIEW_KEY ?? "";
  if (!expected || !input.key || !keyMatches(input.key, expected)) {
    return { status: 404, body: null };
  }
  let parsed: { account?: unknown; newPassword?: unknown };
  try {
    parsed = JSON.parse(input.rawBody) as { account?: unknown; newPassword?: unknown };
  } catch {
    return { status: 400, body: { ok: false, error: "bad_json" } };
  }
  if (typeof parsed.account !== "string" || typeof parsed.newPassword !== "string") {
    return { status: 400, body: { ok: false, error: "bad_request" } };
  }
  const reset = input.reset ?? ownerResetPassword;
  const res = await reset({ account: parsed.account, newPassword: parsed.newPassword });
  if (!res.ok) {
    if (res.error === "no_such_account") {
      return { status: 404, body: { ok: false, error: "no_such_account" } };
    }
    // The only other refusal the engine raises is the password policy,
    // whose message names exactly what is missing.
    return { status: 400, body: { ok: false, error: res.error ?? "reset_refused" } };
  }
  return { status: 200, body: { ok: true, accountId: res.accountId } };
}

/** Response for whichever server called the handler. */
export function ownerRecoveryResponse(result: OwnerRecoveryHttpResult): Response {
  if (result.body === null) {
    return new Response(null, { status: result.status, headers: { "cache-control": "no-store" } });
  }
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
