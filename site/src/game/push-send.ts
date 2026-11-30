// push-send.ts — THE SENDER: drained outbox entries → Web Push →
// the player's devices (STRIKE-NOTIFICATIONS-AUDIT §5 step 5).
//
// Server-only. The api.ts handlers call flushPendingPushes after
// advance; everything here is best-effort BY CONTRACT:
//   • no VAPID keys in the deployment env → the feature stands down
//     silently (the outbox still drains; nothing pretends to buzz);
//   • no subscriptions for the account → nothing to do;
//   • a dead endpoint (404/410 from the push service) → its row is
//     pruned, the record heals on this touch;
//   • any other failure → logged, swallowed. A FAILED PUSH MUST
//     NEVER FAIL THE ADVANCE — every entry point here catches its
//     own errors, and the callers wrap the call besides.
//
// VAPID: one keypair per world deployment. The PUBLIC key reaches
// the client through getPushConfigFn (api.ts) so the browser can
// subscribe; the PRIVATE key lives ONLY in the deployment's
// environment variables (VAPID_PRIVATE_KEY) — never in the repo,
// never logged, never in a payload.
import { sendNotification, setVapidDetails } from "web-push";
import {
  listPushSubscriptions,
  removePushSubscription,
  type PushSubscriptionRecord,
} from "./store";
import { drainPendingPushes, type PendingPush } from "./push-outbox";
import type { GameState } from "./types";
import { SITE_ORIGIN } from "./site-origin";

/** The wire payload the service worker renders (public/sw.js). The
 *  worker invents no words: title/body arrive composed, from the
 *  gated fields, via the outbox. */
export interface PushWirePayload {
  kind: PendingPush["kind"];
  tag: string;
  title: string;
  body: string;
  url: string;
}

export function vapidPublicKey(): string | null {
  const k = process.env.VAPID_PUBLIC_KEY;
  return typeof k === "string" && k.length > 0 ? k : null;
}

function vapidPrivateKey(): string | null {
  const k = process.env.VAPID_PRIVATE_KEY;
  return typeof k === "string" && k.length > 0 ? k : null;
}

/** The VAPID subject: who the push service may contact about this
 *  sender. The world's own public origin (an https subject is a
 *  valid VAPID claim); a deployment may override via env. */
function vapidSubject(): string {
  const s = process.env.VAPID_SUBJECT;
  return typeof s === "string" && s.length > 0 ? s : SITE_ORIGIN;
}

type SendFn = (
  sub: PushSubscriptionRecord,
  payload: string,
  ttlSeconds: number,
) => Promise<void>;
type PruneFn = (endpoint: string) => Promise<void>;

/** Deliver one payload to every subscription in the list. Exported
 *  in this shape so the proof can drive it with a fake transport:
 *  404/410 prunes, anything else is counted and carried past. NEVER
 *  throws. */
export async function deliverToSubscriptions(
  subs: PushSubscriptionRecord[],
  payload: PushWirePayload,
  ttlSeconds: number,
  deps: { send: SendFn; prune: PruneFn },
): Promise<{ sent: number; pruned: number; failed: number }> {
  const wire = JSON.stringify(payload);
  let sent = 0;
  let pruned = 0;
  let failed = 0;
  for (const sub of subs) {
    try {
      await deps.send(sub, wire, ttlSeconds);
      sent++;
    } catch (err) {
      const status = (err as { statusCode?: number } | null)?.statusCode;
      if (status === 404 || status === 410) {
        // The device is gone (uninstalled, permission revoked at the
        // source, subscription rotated away): prune the row.
        try {
          await deps.prune(sub.endpoint);
        } catch {
          /* a failed prune retries on the next dead send */
        }
        pruned++;
      } else {
        failed++;
        console.warn(
          `[push] send failed (status ${status ?? "?"}) for an endpoint of account ${sub.accountId}:`,
          (err as Error)?.message || err,
        );
      }
    }
  }
  return { sent, pruned, failed };
}

function ttlFor(push: PendingPush, now: number): number {
  if (push.kind === "strike-warning" && typeof push.landsAt === "number") {
    // Hold the warning only until touchdown — past that it is a lie
    // about a moment that already happened. Floor of 60s so a buzz
    // queued seconds before the bell still gets its chance.
    return Math.max(60, Math.round((push.landsAt - now) / 1000));
  }
  return 4 * 3600; // settlement: the reckoning can wait a few hours for the phone to wake
}

/** Send ONE outbox entry to every device the account holds. Never
 *  throws; stands down honestly when the deployment carries no keys. */
export async function sendPushToAccount(
  accountId: string,
  push: PendingPush,
  now: number,
): Promise<void> {
  try {
    const publicKey = vapidPublicKey();
    const privateKey = vapidPrivateKey();
    if (!publicKey || !privateKey) return; // no keys on this world: no buzz, no lie
    const subs = await listPushSubscriptions(accountId);
    if (subs.length === 0) return;
    setVapidDetails(vapidSubject(), publicKey, privateKey);
    await deliverToSubscriptions(
      subs,
      { kind: push.kind, tag: push.tag, title: push.title, body: push.body, url: push.url },
      ttlFor(push, now),
      {
        send: async (sub, wire, ttlSeconds) => {
          await sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            wire,
            { TTL: ttlSeconds, urgency: "high" },
          );
        },
        prune: (endpoint) => removePushSubscription(endpoint),
      },
    );
  } catch (err) {
    console.warn(`[push] flush for account ${accountId} failed:`, (err as Error)?.message || err);
  }
}

/** A warning whose touchdown has passed is a dead letter: the
 *  moment it existed to warn about is gone (audit §6). Settlements
 *  never expire — the reckoning is owed whenever the phone wakes. */
export function warningExpired(push: PendingPush, now: number): boolean {
  return push.kind === "strike-warning" && typeof push.landsAt === "number" && push.landsAt <= now;
}

/** Send already-drained entries. Split from the drain itself for
 *  saveActiveState, which must take the entries OUT of the state
 *  before it persists and only send once the save has landed. */
export async function sendDrainedPushes(
  accountId: string,
  drained: PendingPush[],
  now: number,
): Promise<void> {
  for (const push of drained) {
    if (warningExpired(push, now)) continue;
    await sendPushToAccount(accountId, push, now);
  }
}

/** Drain a state's push outbox and send what is still true. Returns
 *  the drained entries (the caller persists the cleared state when
 *  the list is non-empty). A WARNING whose touchdown has already
 *  passed is dropped unsent — the lazy clock can drain late (§6),
 *  and a past-due warning is no warning. Settlements always send:
 *  the reckoning is owed whenever the phone wakes. Never throws. */
export async function flushPendingPushes(
  accountId: string,
  state: GameState,
  now: number,
): Promise<PendingPush[]> {
  const drained = drainPendingPushes(state);
  await sendDrainedPushes(accountId, drained, now);
  return drained;
}
