// beta-signup-memory.test.ts — the device memory's pins (owner
// amendments, Nov 18 2026): the sign-up sticks, and the saved state
// never locks the window. Pure behavior through the storage seam —
// normalization, dedupe, failure-closed reads, and the round-trip.
import { describe, expect, test } from "bun:test";
import {
  BETA_SIGNUP_MEMORY_KEY,
  parseBetaSignupMemory,
  readBetaSignupMemory,
  rememberBetaSignup,
  withBetaSignup,
  type BetaSignupStorage,
} from "./beta-signup-memory";

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: BetaSignupStorage = {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
  return { map, storage };
}

describe("beta signup memory", () => {
  test("an empty device reads as an empty list", () => {
    const { storage } = fakeStorage();
    expect(readBetaSignupMemory(storage)).toEqual([]);
    expect(parseBetaSignupMemory(null)).toEqual([]);
    expect(parseBetaSignupMemory("")).toEqual([]);
  });

  test("malformed payloads read as an empty list, never a throw", () => {
    expect(parseBetaSignupMemory("not json")).toEqual([]);
    expect(parseBetaSignupMemory('{"a":1}')).toEqual([]);
    expect(parseBetaSignupMemory("[1,2,3]")).toEqual([]);
    expect(parseBetaSignupMemory('["  ", 7, null]')).toEqual([]);
  });

  test("stored emails come back normalized and deduped", () => {
    expect(
      parseBetaSignupMemory('["  Foo@Bar.COM ", "foo@bar.com", "a@b.co"]')
    ).toEqual(["foo@bar.com", "a@b.co"]);
  });

  test("withBetaSignup appends once and never duplicates", () => {
    const one = withBetaSignup([], "  Foo@Bar.com ");
    expect(one).toEqual(["foo@bar.com"]);
    expect(withBetaSignup(one, "FOO@bar.com")).toEqual(["foo@bar.com"]);
    expect(withBetaSignup(one, "friend@example.com")).toEqual([
      "foo@bar.com",
      "friend@example.com",
    ]);
    expect(withBetaSignup(one, "   ")).toEqual(["foo@bar.com"]);
  });

  test("the round-trip: two signups on one device, both remembered in order", () => {
    const { map, storage } = fakeStorage();
    expect(rememberBetaSignup("First@Example.com", storage)).toEqual([
      "first@example.com",
    ]);
    expect(rememberBetaSignup("second@example.com", storage)).toEqual([
      "first@example.com",
      "second@example.com",
    ]);
    // A later visit (fresh read from the same storage) sees both.
    expect(readBetaSignupMemory(storage)).toEqual([
      "first@example.com",
      "second@example.com",
    ]);
    expect(map.get(BETA_SIGNUP_MEMORY_KEY)).toBe(
      '["first@example.com","second@example.com"]'
    );
  });

  test("a storage that throws reads empty and never breaks the signup", () => {
    const hostile: BetaSignupStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    expect(readBetaSignupMemory(hostile)).toEqual([]);
    expect(rememberBetaSignup("a@b.co", hostile)).toEqual(["a@b.co"]);
    expect(readBetaSignupMemory(null)).toEqual([]);
  });
});
