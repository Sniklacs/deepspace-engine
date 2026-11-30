// BETA UPDATE MAIL — THE SENDING GLUE (Nov 29 2026).
//
// beta-mail.ts is the pure core (parse, render, tokens); this module is
// the server side that touches the store, the environment, and the one
// mail adapter (mailer.ts → Resend). Two sends live here:
//
//   • sendBetaWelcome — one new subscriber gets the welcome letter
//     carrying the backlog digest (beta-mail-content.ts).
//   • sendBetaUpdateToList — one pour's entry goes to every subscriber,
//     one letter per address (each carries its own unsubscribe link;
//     nobody sees another subscriber's address).
//
// THE GATE, same honesty contract as the reset letter: when
// RESEND_API_KEY is not set, nothing is sent and the caller is told
// { configured: false } — a send is NEVER faked. Neither function
// throws; failures come back as counts/reasons.
//
// THE SECRET for unsubscribe tokens is BETA_MAIL_SECRET when set, else
// the Resend key itself (a value only the server holds either way).
// The base URL letters link from is BETA_MAIL_BASE_URL when set, else
// the game's public origin.
//
// SERVER-ONLY: reads the store and the environment. Nothing
// client-side may import it.

import { listBetaSignups } from "./store";
import { mailConfigured, sendEmail, type MailSendResult } from "./mailer";
import {
  GAME_URL,
  renderUpdateEmail,
  renderWelcomeEmail,
  unsubscribeUrl,
  type BetaUpdateEntry,
} from "./beta-mail";
import { BETA_BACKLOG_ENTRIES } from "./beta-mail-content";

/** The update channel's sender — a sending-only address on the game's
 *  own domain (Resend verifies the domain by DNS; no inbox sits behind
 *  it). BETA_MAIL_FROM overrides it wholesale when a deploy sets it. */
export const BETA_MAIL_FROM_DEFAULT = "The Unbound <updates@theunboundgame.com>";

export function betaMailFrom(env: NodeJS.ProcessEnv = process.env): string {
  return env.BETA_MAIL_FROM?.trim() || BETA_MAIL_FROM_DEFAULT;
}

export function betaMailBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  return env.BETA_MAIL_BASE_URL?.trim() || GAME_URL;
}

/** The secret unsubscribe tokens are signed with, or null when no
 *  server-held secret exists (mail unconfigured covers this too). */
export function betaMailSecret(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.BETA_MAIL_SECRET?.trim() || env.RESEND_API_KEY?.trim() || null;
}

export function betaMailConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return mailConfigured(env);
}

/**
 * The welcome letter for one new subscriber. Returns the mail adapter's
 * own result, so "not_configured" stays distinguishable from a refusal.
 */
export async function sendBetaWelcome(input: {
  to: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<MailSendResult> {
  const env = input.env ?? process.env;
  if (!mailConfigured(env)) return { sent: false, reason: "not_configured" };
  const secret = betaMailSecret(env);
  if (!secret) return { sent: false, reason: "not_configured" };
  const unsub = unsubscribeUrl(betaMailBaseUrl(env), input.to, secret);
  const rendered = renderWelcomeEmail(BETA_BACKLOG_ENTRIES, {
    unsubscribeUrl: unsub,
  });
  return sendEmail({
    to: input.to,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    from: betaMailFrom(env),
    headers: { "List-Unsubscribe": `<${unsub}>` },
    env,
    fetchImpl: input.fetchImpl,
  });
}

export interface BetaUpdateSendSummary {
  /** False when no key is configured — nothing was attempted. */
  configured: boolean;
  /** Subscribers on the list when the send ran. */
  recipients: number;
  sent: number;
  failed: number;
}

/**
 * Send one pour's update entry to the whole list. One letter per
 * subscriber, in list order; a refusal for one address never stops the
 * rest. `list` and `sendOne` are test seams; production reads the real
 * store and sends through the real adapter.
 */
export async function sendBetaUpdateToList(input: {
  entry: BetaUpdateEntry;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  list?: () => Promise<{ email: string }[]>;
  sendOne?: (msg: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }) => Promise<MailSendResult>;
}): Promise<BetaUpdateSendSummary> {
  const env = input.env ?? process.env;
  if (!mailConfigured(env)) return { configured: false, recipients: 0, sent: 0, failed: 0 };
  const secret = betaMailSecret(env);
  if (!secret) return { configured: false, recipients: 0, sent: 0, failed: 0 };
  const list = input.list ?? listBetaSignups;
  const subscribers = await list();
  const sendOne =
    input.sendOne ??
    ((msg) =>
      sendEmail({
        ...msg,
        from: betaMailFrom(env),
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrl(betaMailBaseUrl(env), msg.to, secret)}>`,
        },
        env,
        fetchImpl: input.fetchImpl,
      }));
  let sent = 0;
  let failed = 0;
  for (const sub of subscribers) {
    const rendered = renderUpdateEmail(input.entry, {
      unsubscribeUrl: unsubscribeUrl(betaMailBaseUrl(env), sub.email, secret),
    });
    try {
      const res = await sendOne({
        to: sub.email,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
      });
      if (res.sent) sent++;
      else failed++;
    } catch (e) {
      console.error(`[beta-mail] update send to one subscriber failed:`, e);
      failed++;
    }
  }
  return { configured: true, recipients: subscribers.length, sent, failed };
}
