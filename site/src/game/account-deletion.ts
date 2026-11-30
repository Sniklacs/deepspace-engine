// ACCOUNT DELETION SAFEGUARDS (owner ruling, Oct 24 2026) — the pure logic
// the api layer composes:
//
//   (a) CONFIRM: deleting an account is never a one-tap destruction — the
//       endpoint demands the username AND the account's real password,
//       server-verified (that verification lives in api.ts trashAccountFn).
//   (b) COOLDOWN: a confirmed request does not delete. It stamps the
//       account pending-deletion with an execute time 24 HOURS out; the
//       player can CANCEL any time inside the window and return to normal,
//       and only a lapsed window executes (the sweep in api.ts runs it on
//       the account's next touch — getState / login / the deletion doors).
//   (c) THE WATCH: deletion requests are counted per UTC day; a day whose
//       count EXCEEDS 10 raises a persistent review flag ("it's got to be
//       flagged and watched — could be something nefarious"). The flag
//       lives in the deletion watch record (store.ts loadDeletionWatch —
//       Postgres table `account_ops`, fallback file data/account-ops.json)
//       and is also written to the server log when it first trips. There
//       is no admin panel in the game today; the watch record is the
//       inspectable surface.
//
// Everything here is pure over plain records so the rules are unit-tested
// without a server (account-deletion.test.ts).

import type { AccountRecord, DeletionWatchFile } from "./store";

/** How long between a confirmed deletion request and its execution. */
export const DELETION_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** A day's deletion-request count flags for review once it EXCEEDS this. */
export const DELETION_FLAG_THRESHOLD = 10;

export interface PendingDeletion {
  requestedAt: number;
  executeAt: number;
}

/** The account's pending deletion, if one stands. */
export function pendingDeletion(rec: AccountRecord | undefined | null): PendingDeletion | null {
  if (!rec?.deletionExecuteAt) return null;
  return { requestedAt: rec.deletionRequestedAt ?? rec.deletionExecuteAt - DELETION_COOLDOWN_MS, executeAt: rec.deletionExecuteAt };
}

/** The record fields a confirmed request sets. Pure: returns the stamp. */
export function scheduleDeletion(now: number): PendingDeletion {
  return { requestedAt: now, executeAt: now + DELETION_COOLDOWN_MS };
}

/** True when a pending deletion's window has lapsed and it must execute. */
export function deletionDue(rec: AccountRecord | undefined | null, now: number): boolean {
  const p = pendingDeletion(rec);
  return p !== null && now >= p.executeAt;
}

/** UTC day key (YYYY-MM-DD) the watch counts under. */
export function deletionDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export interface DeletionRequestOutcome {
  day: string;
  /** the day's request count AFTER this one */
  count: number;
  /** the day stands flagged for review */
  flagged: boolean;
  /** this request is the one that first tripped the flag */
  newlyFlagged: boolean;
}

/**
 * Record one confirmed deletion request in the watch (mutates `watch`).
 * The flag trips on the request that takes the day PAST the threshold —
 * the 11th request of a day — and stays tripped.
 */
export function recordDeletionRequest(
  watch: DeletionWatchFile,
  accountId: string,
  now: number,
): DeletionRequestOutcome {
  const day = deletionDayKey(now);
  const entry = (watch.days[day] ??= { count: 0, flagged: false, accounts: [] });
  entry.count += 1;
  if (!entry.accounts.includes(accountId)) entry.accounts.push(accountId);
  let newlyFlagged = false;
  if (entry.count > DELETION_FLAG_THRESHOLD && !entry.flagged) {
    entry.flagged = true;
    entry.flaggedAt = now;
    newlyFlagged = true;
  }
  return { day, count: entry.count, flagged: entry.flagged, newlyFlagged };
}
