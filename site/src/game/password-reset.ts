// PASSWORD RESET — the recovery door the game never had (Nov 6 2026).
//
// THE FLOW
//   1. A locked-out player asks from the login screen, by colony name OR
//      by the email on the account.
//   2. If — and only if — the account exists and is under the rate
//      limit, a one-hour, single-use token is minted. Only its SHA-256
//      hash is stored (store.ts password-resets ledger); the raw token
//      exists solely inside the mailed link.
//   3. The link opens /reset-password (reset-route.ts); setting the new
//      password there enforces the Oct 24 policy, consumes the token,
//      and revokes EVERY session the account holds — a reset signs the
//      account out everywhere, including whoever might have taken it.
//
// PRIVACY LAW: the request's outward answer NEVER reveals whether the
// account or the email exists — known and unknown identifiers receive
// the identical response. The only variation the player can see is
// whether this server has reset mail configured at all (mailer.ts),
// which is a fact about the server, not about any account.
//
// OWNER RECOVERY: ownerResetPassword below is the support path behind
// /owner-recover (OWNER_VIEW_KEY-gated, owner-recovery-route.ts) — for
// the owner's own lockout and for players until mail lands.
//
// SERVER-ONLY: imports the store and the mailer. Nothing client-side
// may import it.

import crypto from "node:crypto";
import { loadAccounts, loadPasswordResets, savePasswordResets } from "./store";
import type { PasswordResetsFile } from "./store";
import {
  normalizeUsername,
  normalizeAccountEmail,
  setAccountPassword,
  revokeAllSessions,
} from "./auth";
import { passwordPolicyError } from "./password-policy";
import { mailConfigured, sendPasswordResetEmail } from "./mailer";

/** A reset link lives one hour. */
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
/** Rate limit: at most this many reset requests per account per window. */
export const RESET_MAX_REQUESTS_PER_WINDOW = 3;
export const RESET_REQUEST_WINDOW_MS = 60 * 60 * 1000;

/** The path the mailed link points at (reset-route.ts owns the page;
 *  its test pins the two copies to each other). */
export const RESET_PASSWORD_PATH = "/reset-password";

/** The only stored form of a reset token. */
export function hashResetToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/** Resolve a login-screen identifier to an account id: a colony name
 *  (case-insensitive) or the email on an account. Null when nothing
 *  answers to it — a fact this module never reports outward. */
export async function findAccountForReset(identifier: string): Promise<string | null> {
  const accounts = await loadAccounts();
  const byName = normalizeUsername(identifier);
  if (accounts[byName]) return byName;
  const byEmail = normalizeAccountEmail(identifier);
  if (byEmail) {
    for (const [accountId, rec] of Object.entries(accounts)) {
      if (rec.email && rec.email === byEmail) return accountId;
    }
  }
  return null;
}

export interface ResetRequestResult {
  ok: true;
  /** Whether this server can send reset mail at all (mailer seam). */
  mailConfigured: boolean;
  /** Server-side truth for logs/tests — the UI never branches on it:
   *  true only when a letter actually went out. */
  delivered: boolean;
}

/**
 * Ask for a reset link. ALWAYS answers { ok: true, ... } in the same
 * shape whether or not the identifier resolves — see the privacy law
 * above. Side effects happen only for a real, under-limit account with
 * an email on file: token recorded (hashed), letter attempted.
 * `now` and `sendMail` are test seams.
 */
export async function requestPasswordReset(input: {
  identifier: string;
  /** Absolute origin the link is built on (e.g. https://world.example).
   *  Empty → a path-only link (dev); the report names APP_BASE_URL as
   *  part of the owner's mail setup. */
  baseUrl: string;
  now?: number;
  sendMail?: typeof sendPasswordResetEmail;
}): Promise<ResetRequestResult> {
  const now = input.now ?? Date.now();
  const configured = mailConfigured();
  const accountId = await findAccountForReset(input.identifier);
  if (!accountId) return { ok: true, mailConfigured: configured, delivered: false };

  const accounts = await loadAccounts();
  const email = accounts[accountId]?.email;
  const file = await loadPasswordResets();
  // Prune: dead tokens and out-of-window request stamps never linger.
  pruneResets(file, now);
  const stamps = (file.requests[accountId] ?? []).filter(
    (t) => now - t < RESET_REQUEST_WINDOW_MS
  );
  file.requests[accountId] = stamps;
  if (stamps.length >= RESET_MAX_REQUESTS_PER_WINDOW) {
    await savePasswordResets(file);
    return { ok: true, mailConfigured: configured, delivered: false };
  }
  stamps.push(now);
  const token = crypto.randomBytes(32).toString("hex");
  file.tokens[hashResetToken(token)] = {
    accountId,
    createdAt: now,
    expiresAt: now + RESET_TOKEN_TTL_MS,
  };
  await savePasswordResets(file);

  // The token is RECORDED whether or not mail can carry it — with no
  // address on file there is simply nowhere to send, and with no sender
  // key the mailer says so; either way the owner-recovery path remains.
  if (!email) return { ok: true, mailConfigured: configured, delivered: false };
  const send = input.sendMail ?? sendPasswordResetEmail;
  const link = `${input.baseUrl}${RESET_PASSWORD_PATH}?token=${token}`;
  const res = await send({ to: email, link });
  return { ok: true, mailConfigured: configured, delivered: res.sent };
}

export interface ResetConfirmResult {
  ok: boolean;
  error?: string;
  accountId?: string;
}

/**
 * Spend a reset token on a new password. The token dies on success
 * (single-use); a policy rejection leaves it alive so the player can
 * try a stronger password inside the same hour. On success every
 * session the account holds is revoked.
 */
export async function confirmPasswordReset(input: {
  token: string;
  newPassword: string;
  now?: number;
}): Promise<ResetConfirmResult> {
  const now = input.now ?? Date.now();
  const token = (input.token ?? "").trim();
  if (!token) return { ok: false, error: "That reset link isn't valid — request a fresh one from the login screen." };
  const file = await loadPasswordResets();
  const hash = hashResetToken(token);
  const rec = file.tokens[hash];
  if (!rec) return { ok: false, error: "That reset link isn't valid — request a fresh one from the login screen." };
  if (now > rec.expiresAt) {
    delete file.tokens[hash];
    await savePasswordResets(file);
    return { ok: false, error: "That reset link has expired — request a fresh one from the login screen." };
  }
  const policyError = passwordPolicyError(input.newPassword);
  if (policyError) return { ok: false, error: policyError };
  delete file.tokens[hash];
  await savePasswordResets(file);
  const set = await setAccountPassword(rec.accountId, input.newPassword);
  if (!set) return { ok: false, error: "That account no longer exists." };
  await revokeAllSessions(rec.accountId);
  return { ok: true, accountId: rec.accountId };
}

/**
 * The owner's direct reset (behind /owner-recover's key gate): set a
 * new password on a named account, policy-checked, sessions revoked,
 * and any outstanding reset tokens for the account burned — after an
 * owner reset, no mailed link still floating around may spend itself.
 */
export async function ownerResetPassword(input: {
  account: string;
  newPassword: string;
  now?: number;
}): Promise<ResetConfirmResult> {
  const accountId = normalizeUsername(input.account);
  const accounts = await loadAccounts();
  if (!accounts[accountId]) return { ok: false, error: "no_such_account" };
  const policyError = passwordPolicyError(input.newPassword);
  if (policyError) return { ok: false, error: policyError };
  await setAccountPassword(accountId, input.newPassword);
  await revokeAllSessions(accountId);
  const file = await loadPasswordResets();
  let changed = false;
  for (const [hash, rec] of Object.entries(file.tokens)) {
    if (rec.accountId === accountId) {
      delete file.tokens[hash];
      changed = true;
    }
  }
  if (changed) await savePasswordResets(file);
  return { ok: true, accountId };
}

function pruneResets(file: PasswordResetsFile, now: number): void {
  for (const [hash, rec] of Object.entries(file.tokens)) {
    if (now > rec.expiresAt) delete file.tokens[hash];
  }
  for (const [accountId, stamps] of Object.entries(file.requests)) {
    const live = stamps.filter((t) => now - t < RESET_REQUEST_WINDOW_MS);
    if (live.length) file.requests[accountId] = live;
    else delete file.requests[accountId];
  }
}
