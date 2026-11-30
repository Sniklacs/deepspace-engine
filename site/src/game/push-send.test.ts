// PUSH SEND — the sender's discipline legs.
//
// Proven here at the transport seam (deliverToSubscriptions takes
// its send/prune as dependencies): a 410 GONE prunes the stored row
// (the REAL store accessor is the prune), a transient failure prunes
// nothing, and NO failure of any kind escapes as a throw — a failed
// push must never fail the advance. The flush legs pin the drain
// contract: the outbox empties, a past-due warning is a dead letter,
// and with no keys or no subscriptions the whole thing stands down
// silently.
//
// The store legs run on the filesystem fallback backend (no
// DATABASE_URL in the test env), like the other store suites.
//
// Run: bun test src/game/push-send.test.ts
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  deliverToSubscriptions,
  flushPendingPushes,
  sendPushToAccount,
  warningExpired,
} from "./push-send";
import { queuePush, type PendingPush } from "./push-outbox";
import {
  listPushSubscriptions,
  removePushSubscription,
  savePushSubscription,
  type PushSubscriptionRecord,
} from "./store";
import type { GameState } from "./types";

const T0 = 1_800_000_000_000;
const ACCT = "push-send-test-acct";

function sub(endpoint: string): PushSubscriptionRecord {
  return {
    endpoint,
    accountId: ACCT,
    p256dh: "p256dh-key",
    auth: "auth-secret",
    createdAt: T0,
    lastSeenAt: T0,
  };
}

const PAYLOAD = {
  kind: "strike-warning" as const,
  tag: "strike-warning:r1",
  title: "The Chorus",
  body: "Inbound to Kestrel Rim — lands in ~29 min.",
  url: "/play",
};

describe("deliverToSubscriptions — prune the dead, carry past the rest", () => {
  test("a 410 GONE prunes the stored row; a healthy endpoint is sent and kept", async () => {
    await savePushSubscription(ACCT, { endpoint: "https://push.example/dead", p256dh: "k1", auth: "a1" }, T0);
    await savePushSubscription(ACCT, { endpoint: "https://push.example/live", p256dh: "k2", auth: "a2" }, T0);
    const subs = await listPushSubscriptions(ACCT);
    expect(subs).toHaveLength(2);

    const sentTo: string[] = [];
    const res = await deliverToSubscriptions(subs, PAYLOAD, 600, {
      send: async (s) => {
        sentTo.push(s.endpoint);
        if (s.endpoint.includes("dead")) {
          const e = new Error("gone") as Error & { statusCode?: number };
          e.statusCode = 410;
          throw e;
        }
      },
      prune: (endpoint) => removePushSubscription(endpoint),
    });
    expect(res.sent).toBe(1);
    expect(res.pruned).toBe(1);
    expect(res.failed).toBe(0);
    expect(sentTo).toHaveLength(2);
    const after = await listPushSubscriptions(ACCT);
    expect(after).toHaveLength(1);
    expect(after[0].endpoint).toBe("https://push.example/live");
    await removePushSubscription("https://push.example/live");
  });

  test("a 404 prunes too; a 500 prunes nothing and is counted, never thrown", async () => {
    const subs = [sub("https://push.example/gone404"), sub("https://push.example/flaky")];
    const pruned: string[] = [];
    const res = await deliverToSubscriptions(subs, PAYLOAD, 600, {
      send: async (s) => {
        const e = new Error("boom") as Error & { statusCode?: number };
        e.statusCode = s.endpoint.includes("gone404") ? 404 : 500;
        throw e;
      },
      prune: async (endpoint) => {
        pruned.push(endpoint);
      },
    });
    expect(res.sent).toBe(0);
    expect(res.pruned).toBe(1);
    expect(res.failed).toBe(1);
    expect(pruned).toEqual(["https://push.example/gone404"]);
  });

  test("a sender that throws without a status is a failure, not an exception", async () => {
    const res = await deliverToSubscriptions([sub("https://push.example/x")], PAYLOAD, 600, {
      send: async () => {
        throw new Error("socket exploded");
      },
      prune: async () => {},
    });
    expect(res.failed).toBe(1);
    expect(res.sent).toBe(0);
  });
});

describe("warningExpired — a past-due warning is a dead letter", () => {
  const warn: PendingPush = {
    kind: "strike-warning",
    tag: "strike-warning:r1",
    title: "t",
    body: "b",
    url: "/play",
    landsAt: T0 + 30 * 60_000,
    queuedAt: T0,
  };
  test("before touchdown it lives; at touchdown it is dead", () => {
    expect(warningExpired(warn, T0 + 29 * 60_000)).toBe(false);
    expect(warningExpired(warn, T0 + 30 * 60_000)).toBe(true);
    expect(warningExpired(warn, T0 + 90 * 60_000)).toBe(true);
  });
  test("a settlement never expires", () => {
    const settled: PendingPush = { ...warn, kind: "strike-settled", tag: "strike-settled:s1" };
    expect(warningExpired(settled, T0 + 90 * 60_000)).toBe(false);
  });
  test("a landing never expires either — it reports a fact that happened", () => {
    const landed: PendingPush = {
      kind: "strike-landed",
      tag: "strike-landed-s1",
      title: "t",
      body: "b",
      url: "/play",
      queuedAt: T0,
    };
    expect(warningExpired(landed, T0 + 90 * 60_000)).toBe(false);
    expect(warningExpired(landed, T0 + 365 * 24 * 60 * 60_000)).toBe(false);
  });
});

describe("the flush — drains, stands down honestly, never throws", () => {
  const savedEnv: Record<string, string | undefined> = {};
  beforeEach(() => {
    for (const k of ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
  });
  afterEach(() => {
    for (const k of ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  test("no keys on the world: the outbox drains, nothing sends, nothing throws", async () => {
    const s = {} as GameState;
    queuePush(s, {
      kind: "strike-settled",
      tag: "strike-settled:s1",
      title: "The defense held",
      body: "b",
      url: "/play",
      queuedAt: T0,
    });
    const drained = await flushPendingPushes(ACCT, s, T0);
    expect(drained).toHaveLength(1);
    expect(s.pendingPushes).toEqual([]);
  });

  test("sendPushToAccount with a broken endpoint resolves — the advance is untouched", async () => {
    // A real (throwaway) keypair so the sender truly runs; the
    // endpoint refuses connections, so every send fails — and the
    // call must still resolve, because the caller's advance may
    // never be failed by a buzz.
    const { generateVAPIDKeys } = await import("web-push");
    const keys = generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY = keys.publicKey;
    process.env.VAPID_PRIVATE_KEY = keys.privateKey;
    await savePushSubscription(
      ACCT,
      { endpoint: "https://localhost:9/push/dead", p256dh: "k", auth: "a" },
      T0,
    );
    let threw = false;
    try {
      await sendPushToAccount(
        ACCT,
        {
          kind: "strike-settled",
          tag: "strike-settled:s9",
          title: "The defense held",
          body: "b",
          url: "/play",
          queuedAt: T0,
        },
        T0,
      );
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
    await removePushSubscription("https://localhost:9/push/dead");
  });
});
