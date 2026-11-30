// MAIL DELIVERY — the one adapter every outbound email passes through
// (account recovery, Nov 6 2026).
//
// THE SEAM, STATED PLAINLY: this game has no mail account of its own yet.
//   • When RESEND_API_KEY is set in the server environment, mail goes out
//     through the Resend API (https://api.resend.com/emails). The From
//     address is RESET_MAIL_FROM when set, else Resend's onboarding
//     sender (onboarding@resend.dev — works only until a domain is
//     verified in the Resend account, which is the owner's setup step).
//   • When NO key is configured, nothing is sent and the caller is told
//     so — { sent: false, reason: "not_configured" } — so the reset flow
//     can say honestly, in the player's own language, that reset mail is
//     not set up yet instead of pretending a letter is on its way.
//     A send is NEVER faked and a request is NEVER silently dropped:
//     password-reset.ts records the token either way, and the owner
//     recovery path (/owner-recover) covers lockouts until mail lands.
//
// SERVER-ONLY: reads the environment, calls the provider. Nothing
// client-side may import it.

export interface MailSendResult {
  sent: boolean;
  /** Why nothing went out: "not_configured" (no key), "send_failed"
   *  (the provider refused/errored). Absent when sent. */
  reason?: "not_configured" | "send_failed";
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_FROM = "onboarding@resend.dev";

/** The provider endpoint, exported for tests that pin the wire. */
export const MAIL_ENDPOINT = RESEND_ENDPOINT;

/** True when a sender key is configured. The reset flow asks this to
 *  decide which plain truth to show the player. */
export function mailConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!(env.RESEND_API_KEY && env.RESEND_API_KEY.trim());
}

/**
 * Send the password-reset letter. Never throws: every failure comes back
 * as a result so the flow can answer the player honestly. `fetchImpl` is
 * a test seam; production uses the global fetch.
 */
export async function sendPasswordResetEmail(input: {
  to: string;
  link: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<MailSendResult> {
  const env = input.env ?? process.env;
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) return { sent: false, reason: "not_configured" };
  const from = env.RESET_MAIL_FROM?.trim() || DEFAULT_FROM;
  const doFetch = input.fetchImpl ?? fetch;
  try {
    const res = await doFetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: input.to,
        subject: "The Unbound — reset your password",
        text: [
          "You asked to reset the password on your Unbound account.",
          "",
          "Open this link within 1 hour to set a new password:",
          input.link,
          "",
          "If you didn't ask for this, ignore this letter — your password",
          "has not changed, and the link expires on its own.",
        ].join("\n"),
      }),
    });
    if (!res.ok) {
      console.error(`[mailer] Resend refused the reset letter (HTTP ${res.status}).`);
      return { sent: false, reason: "send_failed" };
    }
    return { sent: true };
  } catch (e) {
    console.error("[mailer] reset letter send failed:", e);
    return { sent: false, reason: "send_failed" };
  }
}

/**
 * Send ONE email of any kind through the same Resend door (the beta
 * update mail — beta-mailer.ts — sends through here; added Nov 29 2026
 * when the update channel was built). Same honesty contract as the
 * reset letter: no key → { sent: false, reason: "not_configured" },
 * provider refusal → "send_failed", and it never throws.
 *
 * `from` is the caller's full From value (address or "Name <address>");
 * when omitted, RESET_MAIL_FROM / the onboarding sender apply, exactly
 * as the reset letter. `html` and `headers` ride only when provided, so
 * a text-only send produces the same body shape as always.
 */
export async function sendEmail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  from?: string;
  headers?: Record<string, string>;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<MailSendResult> {
  const env = input.env ?? process.env;
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) return { sent: false, reason: "not_configured" };
  const from = input.from?.trim() || env.RESET_MAIL_FROM?.trim() || DEFAULT_FROM;
  const doFetch = input.fetchImpl ?? fetch;
  const body: Record<string, unknown> = {
    from,
    to: input.to,
    subject: input.subject,
    text: input.text,
  };
  if (input.html) body.html = input.html;
  if (input.headers && Object.keys(input.headers).length > 0) body.headers = input.headers;
  try {
    const res = await doFetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      console.error(`[mailer] Resend refused a letter (HTTP ${res.status}).`);
      return { sent: false, reason: "send_failed" };
    }
    return { sent: true };
  } catch (e) {
    console.error("[mailer] send failed:", e);
    return { sent: false, reason: "send_failed" };
  }
}
