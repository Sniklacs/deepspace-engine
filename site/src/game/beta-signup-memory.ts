/**
 * beta-signup-memory.ts — the device's own record of its beta signups
 * (owner amendments, Nov 18 2026).
 *
 * THE SIGN-UP STICKS: once a visitor signs up, the landing window
 * remembers it on THIS device — on any later visit, on any landing
 * scene, the window opens on the "You're on the list" state with the
 * email(s) showing, never a blank form as if nothing happened. The
 * server already holds the signup (POST /api/beta-signup); this is
 * only the visitor's own proof on their own screen.
 *
 * NEVER A LOCK: the remembered list never blocks a new signup — the
 * panel's done state carries a "sign up another email" door, and each
 * new success simply joins the list kept here.
 *
 * Storage is one localStorage key holding a JSON array of normalized
 * emails. Every read is failure-closed: a missing key, malformed JSON,
 * a non-array, or a storage that throws (private mode, quota) all read
 * as an empty list — the window degrades to the plain form, never to
 * an error.
 */

export const BETA_SIGNUP_MEMORY_KEY = "dse.beta-signups.v1";

/** The smallest storage shape this module needs (localStorage fits). */
export interface BetaSignupStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Trim + lowercase — the same normalization the server applies. */
export function normalizeRememberedEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Parse a stored payload into the email list. Anything that is not a
 *  JSON array of email-shaped strings reads as an empty list. */
export function parseBetaSignupMemory(raw: string | null): string[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: string[] = [];
  for (const item of parsed) {
    if (typeof item !== "string") continue;
    const email = normalizeRememberedEmail(item);
    if (email && !out.includes(email)) out.push(email);
  }
  return out;
}

/** The list with `email` on it — appended once, never duplicated. */
export function withBetaSignup(list: string[], email: string): string[] {
  const normalized = normalizeRememberedEmail(email);
  if (!normalized || list.includes(normalized)) return list;
  return [...list, normalized];
}

function defaultStorage(): BetaSignupStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The emails this device has signed up, in signup order. */
export function readBetaSignupMemory(
  storage: BetaSignupStorage | null = defaultStorage()
): string[] {
  if (!storage) return [];
  try {
    return parseBetaSignupMemory(storage.getItem(BETA_SIGNUP_MEMORY_KEY));
  } catch {
    return [];
  }
}

/** Record a successful signup on this device; returns the new list.
 *  A storage that refuses the write leaves the returned list correct
 *  for this session — the signup itself already landed server-side. */
export function rememberBetaSignup(
  email: string,
  storage: BetaSignupStorage | null = defaultStorage()
): string[] {
  const next = withBetaSignup(readBetaSignupMemory(storage), email);
  if (storage) {
    try {
      storage.setItem(BETA_SIGNUP_MEMORY_KEY, JSON.stringify(next));
    } catch {
      /* the list lives for this session; the server has the signup */
    }
  }
  return next;
}
