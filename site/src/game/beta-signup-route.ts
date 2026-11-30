// THE BETA SIGNUP ROUTE'S SERVER SIDE — validate, dedupe, store.
//
// Early Access (owner 2026-10-25): the landing page's beta panel POSTs an
// email here; the list is how the team knows who to let in when the gates
// open. Nothing about any account is read or written (a visitor is not a
// player yet).
//
// THE WELCOME LETTER (Nov 29 2026): a first signup also receives the
// welcome email carrying the backlog digest (beta-mailer.ts) — when,
// and only when, a sender key is configured. Unconfigured, this route
// behaves exactly as the capture-only original: store, answer, no mail.
// A welcome that fails never changes the answer: the signup is real the
// moment it is stored, and mail trouble is logged, never surfaced as a
// signup failure.
//
// WHO CALLS IT. `serve.ts` (the production server), the Vite dev-server
// middleware in `vite.config.ts`, and `vercel-entry.ts` — all three hosts
// answer on the same path constant, wired the same way as the Xsolla
// webhook, because TanStack Start route files render HTML for the app
// shell; this route must answer with status codes instead.
//
// STATUS CODES:
//   200 { ok: true }               — the email is on the list.
//   200 { ok: true, already: true }— it was already on the list. The same
//                                    success on purpose: a repeat signup
//                                    is never an error to the player.
//   400 { ok: false, error }       — bad_json / invalid_email: the panel
//                                    shows the check-your-email line.
//   500 { ok: false, error: "store_failure" } — we could not persist it;
//                                    the panel says try again. A signup we
//                                    failed to store is never faked as
//                                    success.
//
// SERVER-ONLY: this module imports the store. Nothing client-side may
// import it.

import { addBetaSignup } from "./store";
import { mailConfigured } from "./mailer";
import { sendBetaWelcome } from "./beta-mailer";
import { PORTAL_ORIGIN } from "./site-origin";

/** The one path all three servers answer on. `vite.config.ts` repeats this
 *  literal (the config cannot import this module at load time);
 *  beta-signup.test.ts pins the copies to each other so they cannot drift. */
export const BETA_SIGNUP_PATH = "/api/beta-signup";

export interface BetaSignupHttpResult {
  status: number;
  body: Record<string, unknown> | null;
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMAIL_MAX_LENGTH = 254;

/** Trim + lowercase, then the shape check. Returns null for anything that
 *  is not a plausible email address (the panel's own check mirrors this;
 *  the server's word is final). */
export function normalizeBetaEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 3 || email.length > EMAIL_MAX_LENGTH) return null;
  if (!EMAIL_SHAPE.test(email)) return null;
  return email;
}

/**
 * The production welcome: gated on the mail adapter's configuration, so
 * an unconfigured deploy sends nothing and the signup flow is untouched.
 * Never throws — sendBetaWelcome already reports instead of throwing,
 * and the belt-and-braces catch lives in the handler.
 */
async function defaultSendBetaWelcome(email: string): Promise<void> {
  if (!mailConfigured()) return;
  const res = await sendBetaWelcome({ to: email });
  if (!res.sent) {
    console.error(`[beta-signup] welcome letter not sent (${res.reason ?? "unknown"}).`);
  }
}

/**
 * Handle one signup. Never throws: an unexpected store failure becomes a
 * 500 (the panel offers a retry), never a 200 the list cannot back up.
 */
export async function handleBetaSignupRequest(input: {
  rawBody: string;
  now?: number;
  /** Test seam; production passes nothing and the real store is used. */
  add?: (email: string, createdAt: number) => Promise<{ added: boolean }>;
  /** Test seam; production passes nothing and the gated welcome is used. */
  sendWelcome?: (email: string) => Promise<void>;
}): Promise<BetaSignupHttpResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawBody);
  } catch {
    return { status: 400, body: { ok: false, error: "bad_json" } };
  }
  const email = normalizeBetaEmail((parsed as { email?: unknown } | null)?.email);
  if (!email) {
    return { status: 400, body: { ok: false, error: "invalid_email" } };
  }
  const add = input.add ?? addBetaSignup;
  try {
    const { added } = await add(email, input.now ?? Date.now());
    if (!added) {
      return { status: 200, body: { ok: true, already: true } };
    }
    // First time on the list: the welcome letter rides along. Its
    // failure is logged and swallowed — the signup already succeeded.
    const welcome = input.sendWelcome ?? defaultSendBetaWelcome;
    try {
      await welcome(email);
    } catch (err) {
      console.error(`[beta-signup] welcome letter failed: ${(err as Error)?.message ?? err}`);
    }
    return { status: 200, body: { ok: true } };
  } catch (err) {
    console.error(`[beta-signup] store failure: ${(err as Error)?.message ?? err}`);
    return { status: 500, body: { ok: false, error: "store_failure" } };
  }
}

/* ------------------------------------------------------------------ */
/* Cross-origin door for the PORTAL HUB (Nov 12 2026 rebuild)           */
/*                                                                      */
/* The hub owns no database: its signup form posts cross-origin to      */
/* PRODUCTION's endpoint (see game/beta-signup-target.ts). A JSON POST  */
/* from another origin triggers a CORS preflight, so the endpoint must  */
/* answer OPTIONS and stamp the response — for the PORTAL ORIGIN ONLY.  */
/* The allowlist is a single named origin, never "*": any other site    */
/* asking gets no headers and the browser blocks it, exactly as today.  */
/* ------------------------------------------------------------------ */

/** The only cross-origin caller ever allowed to post a beta signup. */
export const BETA_SIGNUP_ALLOWED_ORIGINS: readonly string[] = [PORTAL_ORIGIN];

/**
 * CORS headers for one request Origin — the full preflight+response set
 * when the origin is allowlisted, an empty record for anything else
 * (including same-origin requests, which send no Origin or their own).
 * Pure; every host (vercel-entry, serve.ts, the vite dev middleware)
 * stamps exactly these.
 */
export function betaSignupCorsHeaders(origin: string | null | undefined): Record<string, string> {
  if (!origin || !BETA_SIGNUP_ALLOWED_ORIGINS.includes(origin)) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}

/** Response for whichever server called the handler. */
export function betaSignupResponse(result: BetaSignupHttpResult): Response {
  if (result.body === null) {
    return new Response(null, { status: result.status, headers: { "cache-control": "no-store" } });
  }
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
