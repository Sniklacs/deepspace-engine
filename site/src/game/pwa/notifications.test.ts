// Tests for game/pwa/notifications.ts — the notification ASK + display
// layer (owner 2026-10-24: "I need notifications permissions — and I
// haven't seen any yet").
//
// NOTE: this repo's bun `Matchers` type stubs only declare a subset of
// matchers — `toContain` and friends are TYPE ERRORS here. These tests
// use only the declared ones (toBe / toEqual / toHaveLength).
//
// Run: bun test src/game/pwa/notifications.test.ts
import { describe, test, expect } from "bun:test";
import {
  NOTIF_ASK_KEY,
  PUSH_OPTOUT_KEY,
  notificationState,
  notifAskResolved,
  pushOptedOut,
  requestNotificationPermission,
  resolveNotifAsk,
  showGameNotification,
  subscribeNotificationState,
  subscribePush,
  syncPushSubscription,
  unsubscribePush,
  type PushApi,
} from "./notifications";

// ---- browser fakes -------------------------------------------------------
// This bun runtime is not a browser: shim the exact seams the module
// reads (window.Notification, localStorage, navigator.serviceWorker),
// in-memory, and reset them per test — no leakage between cases.
const memStore = new Map<string, string>();

class FakeNotification {
  static permission: string = "default";
  static requests = 0;
  static constructed: { title: string }[] = [];
  static async requestPermission(): Promise<string> {
    FakeNotification.requests++;
    FakeNotification.permission = "granted";
    return FakeNotification.permission;
  }
  constructor(title: string) {
    FakeNotification.constructed.push({ title });
  }
}

const shownViaWorker: { title: string }[] = [];
let workerPresent = true;

function installBrowser(permission: string) {
  memStore.clear();
  FakeNotification.permission = permission;
  FakeNotification.requests = 0;
  FakeNotification.constructed = [];
  shownViaWorker.length = 0;
  const g = globalThis as Record<string, unknown>;
  g.localStorage = {
    getItem: (k: string) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k: string, v: string) => {
      memStore.set(k, String(v));
    },
    removeItem: (k: string) => {
      memStore.delete(k);
    },
    clear: () => memStore.clear(),
  };
  g.window = {
    Notification: FakeNotification,
    addEventListener: () => {},
  };
  g.document = { addEventListener: () => {} };
  g.Notification = FakeNotification;
  g.navigator = {
    serviceWorker: {
      getRegistration: async () =>
        workerPresent
          ? {
              showNotification: async (title: string) => {
                shownViaWorker.push({ title });
              },
            }
          : undefined,
    },
  };
}

describe("notificationState — the browser's true answer, read live", () => {
  test("each standing answer passes through", () => {
    installBrowser("granted");
    expect(notificationState()).toBe("granted");
    installBrowser("denied");
    expect(notificationState()).toBe("denied");
    installBrowser("default");
    expect(notificationState()).toBe("default");
  });

  test("no Notification seam at all → unsupported, never a throw", () => {
    const g = globalThis as Record<string, unknown>;
    g.window = { addEventListener: () => {} };
    expect(notificationState()).toBe("unsupported");
  });
});

describe("requestNotificationPermission — the ask, and only from a tap", () => {
  test("the browser's prompt fires once and the new state is the answer", async () => {
    installBrowser("default");
    let announcements = 0;
    const off = subscribeNotificationState(() => announcements++);
    const after = await requestNotificationPermission();
    off();
    expect(FakeNotification.requests).toBe(1);
    expect(after).toBe("granted");
    expect(announcements).toBe(1);
    expect(notificationState()).toBe("granted");
  });

  test("unsupported browsers resolve 'unsupported' without asking", async () => {
    const g = globalThis as Record<string, unknown>;
    g.window = { addEventListener: () => {} };
    expect(await requestNotificationPermission()).toBe("unsupported");
  });
});

describe("the one contextual ask — resolved once, on this device, forever", () => {
  test("unasked permission + no device record → the ask still has its job", () => {
    installBrowser("default");
    expect(notifAskResolved()).toBe(false);
  });

  test("answering it (either way) resolves it and writes the device record", () => {
    installBrowser("default");
    resolveNotifAsk();
    expect(memStore.get(NOTIF_ASK_KEY)).toBe("1");
    expect(notifAskResolved()).toBe(true);
  });

  test("a permission decided anywhere (Settings, the browser) resolves it too", () => {
    installBrowser("granted");
    expect(notifAskResolved()).toBe(true);
    installBrowser("denied");
    expect(notifAskResolved()).toBe(true);
  });
});

describe("showGameNotification — a call-out that only claims what happened", () => {
  test("not granted → nothing shown, honestly false", async () => {
    installBrowser("default");
    expect(await showGameNotification("A team has landed")).toBe(false);
    expect(shownViaWorker).toHaveLength(0);
    expect(FakeNotification.constructed).toHaveLength(0);
  });

  test("granted → shown through the service worker's door (the push door)", async () => {
    installBrowser("granted");
    workerPresent = true;
    expect(await showGameNotification("A team has landed", "Home safe.")).toBe(true);
    expect(shownViaWorker).toEqual([{ title: "A team has landed" }]);
    expect(FakeNotification.constructed).toHaveLength(0);
  });

  test("granted, no worker → the page Notification carries it", async () => {
    installBrowser("granted");
    workerPresent = false;
    expect(await showGameNotification("Research finished")).toBe(true);
    expect(FakeNotification.constructed).toEqual([{ title: "Research finished" }]);
    workerPresent = true;
  });
});

// ---- Web Push subscription (Nov 24 2026) ---------------------------------
// The closed-game door. The browser fakes grow a pushManager; the
// server seam is a fake PushApi that records its calls — the module
// must subscribe ONLY after a grant, bind the browser's own
// subscription JSON to the account, honor the device opt-out in the
// visit sync, and stand down silently where PushManager doesn't exist.

class FakePushSub {
  endpoint = "https://push.example/device-1";
  unsubscribed = false;
  toJSON() {
    return { endpoint: this.endpoint, keys: { p256dh: "pk-1", auth: "ak-1" } };
  }
  async unsubscribe(): Promise<boolean> {
    this.unsubscribed = true;
    return true;
  }
}

let currentSub: FakePushSub | null = null;
let subscribeCalls = 0;
const FAKE_VAPID_PUBLIC =
  "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";

function installPushBrowser(permission: string, withPushManager = true) {
  installBrowser(permission);
  currentSub = null;
  subscribeCalls = 0;
  const g = globalThis as Record<string, unknown>;
  g.navigator = {
    serviceWorker: {
      getRegistration: async () => ({
        showNotification: async () => {},
        ...(withPushManager
          ? {
              pushManager: {
                getSubscription: async () => currentSub,
                subscribe: async () => {
                  subscribeCalls++;
                  currentSub = new FakePushSub();
                  return currentSub;
                },
              },
            }
          : {}),
      }),
    },
  };
}

function fakePushApi(publicKey: string | null = FAKE_VAPID_PUBLIC) {
  const calls: { subscribed: unknown[]; unsubscribed: string[]; configs: number } = {
    subscribed: [],
    unsubscribed: [],
    configs: 0,
  };
  const api: PushApi = {
    getConfig: async () => {
      calls.configs++;
      return { ok: true, publicKey };
    },
    subscribe: async (_token, sub) => {
      calls.subscribed.push(sub);
      return { ok: true };
    },
    unsubscribe: async (_token, endpoint) => {
      calls.unsubscribed.push(endpoint);
      return { ok: true };
    },
  };
  return { api, calls };
}

describe("subscribePush — the door action, only after a grant", () => {
  test("granted → subscribes the browser and binds it to the account", async () => {
    installPushBrowser("granted");
    const { api, calls } = fakePushApi();
    expect(await subscribePush("tok-1", api)).toBe("subscribed");
    expect(subscribeCalls).toBe(1);
    expect(calls.subscribed).toEqual([
      { endpoint: "https://push.example/device-1", keys: { p256dh: "pk-1", auth: "ak-1" } },
    ]);
  });

  test("an existing subscription is re-bound, not re-created", async () => {
    installPushBrowser("granted");
    currentSub = new FakePushSub();
    const { api, calls } = fakePushApi();
    expect(await subscribePush("tok-1", api)).toBe("subscribed");
    expect(subscribeCalls).toBe(0);
    expect(calls.subscribed).toHaveLength(1);
  });

  test("not granted → stands down, no config read, no subscribe", async () => {
    installPushBrowser("default");
    const { api, calls } = fakePushApi();
    expect(await subscribePush("tok-1", api)).toBe("down");
    expect(calls.configs).toBe(0);
    expect(subscribeCalls).toBe(0);
  });

  test("no PushManager (WebView, iOS tab) → unsupported, silently", async () => {
    installPushBrowser("granted", false);
    const { api } = fakePushApi();
    expect(await subscribePush("tok-1", api)).toBe("unsupported");
  });

  test("a world with no keys → down, and the browser is never subscribed", async () => {
    installPushBrowser("granted");
    const { api } = fakePushApi(null);
    expect(await subscribePush("tok-1", api)).toBe("down");
    expect(subscribeCalls).toBe(0);
  });
});

describe("the visit sync + the Settings off switch — off stays off", () => {
  test("opted out → the sync returns 'off' and touches nothing", async () => {
    installPushBrowser("granted");
    memStore.set(PUSH_OPTOUT_KEY, "1");
    const { api, calls } = fakePushApi();
    expect(pushOptedOut()).toBe(true);
    expect(await syncPushSubscription("tok-1", api)).toBe("off");
    expect(calls.configs).toBe(0);
    expect(subscribeCalls).toBe(0);
  });

  test("unsubscribePush sets the opt-out, drops the browser sub, unbinds the server", async () => {
    installPushBrowser("granted");
    currentSub = new FakePushSub();
    const theSub = currentSub;
    const { api, calls } = fakePushApi();
    expect(await unsubscribePush("tok-1", api)).toBe("unsubscribed");
    expect(theSub.unsubscribed).toBe(true);
    expect(calls.unsubscribed).toEqual(["https://push.example/device-1"]);
    expect(pushOptedOut()).toBe(true);
    // And the next visit sync honors the player's word.
    expect(await syncPushSubscription("tok-1", api)).toBe("off");
  });

  test("a door tap turns it back on: subscribePush clears the opt-out", async () => {
    installPushBrowser("granted");
    memStore.set(PUSH_OPTOUT_KEY, "1");
    const { api } = fakePushApi();
    expect(await subscribePush("tok-1", api)).toBe("subscribed");
    expect(pushOptedOut()).toBe(false);
  });
});
