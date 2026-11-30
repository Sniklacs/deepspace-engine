// SW PUSH HANDLERS — the service worker's two new listeners, driven
// with synthetic events against the REAL public/sw.js source.
//
// The rig level of proof for the worker itself: a push event must
// render exactly the payload the server composed (the worker invents
// no words — a malformed payload falls back to the game's name and
// silence), and a click must land the player on the carried surface,
// focusing the open game before opening a second window. Real
// delivery to a real phone is beyond any rig — see the checkpoint.
//
// Run: bun test src/game/pwa/sw-push.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SW_SOURCE = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf-8");

interface ShownNotification {
  title: string;
  options: { body?: string; tag?: string; data?: { url?: string; kind?: string } };
}

function loadWorker(existingClients: unknown[] = []) {
  const listeners = new Map<string, ((e: unknown) => void)[]>();
  const shown: ShownNotification[] = [];
  const opened: string[] = [];
  const selfObj: Record<string, unknown> = {
    addEventListener: (type: string, fn: (e: unknown) => void) => {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    skipWaiting: () => {},
    location: { origin: "https://game.example" },
    registration: {
      showNotification: async (title: string, options: ShownNotification["options"]) => {
        shown.push({ title, options });
      },
    },
    clients: {
      matchAll: async () => existingClients,
      openWindow: async (url: string) => {
        opened.push(url);
        return null;
      },
      claim: async () => {},
    },
  };
  const sandbox: Record<string, unknown> = {
    self: selfObj,
    console,
    URL, // a real worker global Bun's bare vm context lacks
    caches: { open: async () => ({ match: async () => undefined, put: async () => {}, addAll: async () => {} }), keys: async () => [], delete: async () => true, match: async () => undefined },
    fetch: async () => {
      throw new Error("offline in the rig");
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(SW_SOURCE, sandbox);

  async function fire(type: string, event: Record<string, unknown>): Promise<void> {
    const waits: Promise<unknown>[] = [];
    event.waitUntil = (p: Promise<unknown>) => waits.push(Promise.resolve(p));
    for (const fn of listeners.get(type) ?? []) fn(event);
    await Promise.all(waits);
  }
  return { fire, shown, opened, hasListener: (t: string) => (listeners.get(t) ?? []).length > 0 };
}

const WARNING = {
  kind: "strike-warning",
  tag: "strike-warning:r1",
  title: "The Chorus",
  body: "Inbound to Kestrel Rim — lands in ~29 min, with ~100 troops.",
  url: "/play",
};

describe("the push listener — renders the server's words, invents none", () => {
  test("a strike payload shows verbatim, tagged, carrying its door", async () => {
    const w = loadWorker();
    expect(w.hasListener("push")).toBe(true);
    await w.fire("push", { data: { json: () => WARNING, text: () => JSON.stringify(WARNING) } });
    expect(w.shown).toHaveLength(1);
    expect(w.shown[0].title).toBe("The Chorus");
    expect(w.shown[0].options.body).toBe(WARNING.body);
    expect(w.shown[0].options.tag).toBe("strike-warning:r1");
    expect(w.shown[0].options.data?.url).toBe("/play");
    expect(w.shown[0].options.data?.kind).toBe("strike-warning");
  });

  test("a malformed payload still renders — name only, no invented body", async () => {
    const w = loadWorker();
    await w.fire("push", {
      data: {
        json: () => {
          throw new Error("not json");
        },
        text: () => "garbage",
      },
    });
    expect(w.shown).toHaveLength(1);
    expect(w.shown[0].title).toBe("The Unbound");
    expect(w.shown[0].options.body).toBe("");
  });

  test("no data at all renders the same honest minimum", async () => {
    const w = loadWorker();
    await w.fire("push", { data: null });
    expect(w.shown).toHaveLength(1);
    expect(w.shown[0].title).toBe("The Unbound");
  });
});

describe("the notificationclick listener — one door, the open game first", () => {
  test("an open game window is focused and navigated, never duplicated", async () => {
    const calls: string[] = [];
    const client = {
      url: "https://game.example/play",
      focus: async () => {
        calls.push("focus");
      },
      navigate: async (url: string) => {
        calls.push(`navigate:${url}`);
      },
    };
    const w = loadWorker([client]);
    expect(w.hasListener("notificationclick")).toBe(true);
    let closed = false;
    await w.fire("notificationclick", {
      action: "",
      notification: {
        data: { url: "/play", kind: "strike-settled" },
        close: () => {
          closed = true;
        },
      },
    });
    expect(closed).toBe(true);
    expect(calls).toEqual(["navigate:/play", "focus"]);
    expect(w.opened).toHaveLength(0);
  });

  test("no open window → openWindow at the carried surface", async () => {
    const w = loadWorker([]);
    await w.fire("notificationclick", {
      action: "",
      notification: { data: { url: "/play", kind: "strike-warning" }, close: () => {} },
    });
    expect(w.opened).toEqual(["/play"]);
  });
});
