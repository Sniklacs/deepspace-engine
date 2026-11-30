// Tests for the POV door's signal + session (game/pov-request.ts) —
// Hans, Nov 30 2026: POV reachable anytime, in any place, from a
// floating button; the exit returns the player to exactly where he
// stood (the Wire). The store owns only the signal and the session;
// these tests pin their contracts: the entry is consumed once by
// its nonce, the origin note is single-use and nonce-bound, the
// session's exit is asked once, and a remount can never reset a
// live session.
// Run: bun test site/src/game/pov-request.test.ts
import { describe, expect, test } from "bun:test";
import {
  consumePovEntry,
  endPovSession,
  notePovOrigin,
  povEntrySnapshot,
  povOriginFor,
  povSessionSnapshot,
  povStandSnapshot,
  requestPovEntry,
  requestPovExit,
  resetPovDoor,
  setPovStandUp,
  startPovSession,
  subscribePovEntries,
  subscribePovSession,
} from "./pov-request";

describe("pov entry signal", () => {
  test("an entry names its ground and carries a fresh nonce each raise", () => {
    resetPovDoor();
    requestPovEntry("bh-home");
    const a = povEntrySnapshot();
    expect(a?.groundId).toBe("bh-home");
    requestPovEntry("bh-home");
    const b = povEntrySnapshot();
    expect(b?.groundId).toBe("bh-home");
    expect(b!.nonce).toBeGreaterThan(a!.nonce);
  });

  test("consumption is nonce-bound: a spent entry never replays", () => {
    resetPovDoor();
    requestPovEntry("bh-home");
    const { nonce } = povEntrySnapshot()!;
    consumePovEntry(nonce + 99); // a stranger's nonce spends nothing
    expect(povEntrySnapshot()?.nonce).toBe(nonce);
    consumePovEntry(nonce);
    expect(povEntrySnapshot()).toBeNull();
    consumePovEntry(nonce); // already spent — stays spent
    expect(povEntrySnapshot()).toBeNull();
  });

  test("subscribers hear raises and spends", () => {
    resetPovDoor();
    let heard = 0;
    const off = subscribePovEntries(() => { heard += 1; });
    requestPovEntry("bh-home");
    consumePovEntry(povEntrySnapshot()!.nonce);
    expect(heard).toBe(2);
    off();
    requestPovEntry("bh-home");
    expect(heard).toBe(2);
  });
});

describe("pov origin note", () => {
  test("the note answers only for its own nonce", () => {
    resetPovDoor();
    requestPovEntry("bh-home");
    const { nonce } = povEntrySnapshot()!;
    notePovOrigin(nonce, "world");
    expect(povOriginFor(nonce)).toBe("world");
    expect(povOriginFor(nonce + 1)).toBeNull();
  });

  test("starting the session spends the note", () => {
    resetPovDoor();
    requestPovEntry("bh-home");
    const { nonce } = povEntrySnapshot()!;
    notePovOrigin(nonce, "battles");
    startPovSession("bh-home", nonce, povOriginFor(nonce));
    expect(povOriginFor(nonce)).toBeNull();
    endPovSession();
  });
});

describe("pov session (the Wire)", () => {
  test("a session carries the ground, the origin, and an unasked exit", () => {
    resetPovDoor();
    startPovSession("bh-home", 7, "world");
    expect(povSessionSnapshot()).toEqual({
      groundId: "bh-home",
      originTab: "world",
      nonce: 7,
      exitNonce: 0,
    });
    endPovSession();
    expect(povSessionSnapshot()).toBeNull();
  });

  test("an in-place session carries a null origin (the ground itself)", () => {
    resetPovDoor();
    startPovSession("bh-home", 3, null);
    expect(povSessionSnapshot()?.originTab).toBeNull();
    endPovSession();
  });

  test("starting the same entry twice never resets a live session", () => {
    resetPovDoor();
    startPovSession("bh-home", 5, "world");
    requestPovExit();
    startPovSession("bh-home", 5, "world"); // a remount's replay
    expect(povSessionSnapshot()?.exitNonce).toBe(5); // the asked exit survives
    endPovSession();
  });

  test("the exit is asked exactly once and subscribers hear it", () => {
    resetPovDoor();
    let heard = 0;
    const off = subscribePovSession(() => { heard += 1; });
    startPovSession("bh-home", 9, "colony");
    requestPovExit();
    const after = povSessionSnapshot();
    requestPovExit(); // already asked — no second word
    expect(povSessionSnapshot()).toEqual(after);
    expect(after?.exitNonce).toBe(9);
    endPovSession();
    expect(heard).toBe(3); // start, exit, end
    off();
  });

  test("asking an exit with no session standing is a no-op", () => {
    resetPovDoor();
    requestPovExit();
    expect(povSessionSnapshot()).toBeNull();
  });
});

describe("pov stand flag", () => {
  test("the standing-stand flag flips only on change", () => {
    resetPovDoor();
    expect(povStandSnapshot()).toBe(false);
    setPovStandUp(true);
    expect(povStandSnapshot()).toBe(true);
    setPovStandUp(true);
    expect(povStandSnapshot()).toBe(true);
    setPovStandUp(false);
    expect(povStandSnapshot()).toBe(false);
  });
});
