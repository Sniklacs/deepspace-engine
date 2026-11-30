// THE INTRO'S SESSION MEMORY — pins (owner order, Nov 22 2026).
// The landing opening serves at most once per session; the memory is
// sessionStorage, and storage trouble must never gate the door.
import { describe, test, expect, beforeEach } from "bun:test";
import { introServedThisSession, markIntroServed } from "./intro-served";

const sessionStore = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  sessionStorage: {
    getItem: (k: string) => sessionStore.get(k) ?? null,
    setItem: (k: string, v: string) => void sessionStore.set(k, v),
    removeItem: (k: string) => void sessionStore.delete(k),
  },
};

beforeEach(() => {
  sessionStore.clear();
});

describe("intro-served", () => {
  test("a fresh session has not been served", () => {
    expect(introServedThisSession()).toBe(false);
  });

  test("marking the serve is remembered for the rest of the session", () => {
    markIntroServed();
    expect(introServedThisSession()).toBe(true);
    // Idempotent: a second mount marking again changes nothing.
    markIntroServed();
    expect(introServedThisSession()).toBe(true);
  });

  test("only the exact mark counts — other values do not read as served", () => {
    sessionStore.set("unbound-intro-served", "yes");
    expect(introServedThisSession()).toBe(false);
  });

  test("storage that throws never gates: reads say unserved, marks do not throw", () => {
    const w = (globalThis as { window: { sessionStorage: unknown } }).window;
    const original = w.sessionStorage;
    w.sessionStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {},
    };
    try {
      expect(introServedThisSession()).toBe(false);
      expect(() => markIntroServed()).not.toThrow();
    } finally {
      w.sessionStorage = original;
    }
  });
});
