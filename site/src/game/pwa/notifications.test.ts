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
  notificationState,
  notifAskResolved,
  requestNotificationPermission,
  resolveNotifAsk,
  showGameNotification,
  subscribeNotificationState,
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
