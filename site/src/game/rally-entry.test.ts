// rally-entry.test.ts — the rally-board door: a request stands until
// the Play page takes it; taking clears it; nothing replays.
import { describe, expect, test } from "bun:test";
import { requestRallyBoard, subscribeRallyEntry, takeRallyEntry } from "./rally-entry";

describe("rally entry door", () => {
  test("a request is taken exactly once", () => {
    expect(takeRallyEntry()).toBeNull();
    requestRallyBoard();
    const taken = takeRallyEntry();
    expect(taken).not.toBeNull();
    expect(takeRallyEntry()).toBeNull();
  });

  test("subscribers hear the request; unsubscribing silences them", () => {
    let heard = 0;
    const off = subscribeRallyEntry(() => { heard += 1; });
    requestRallyBoard();
    expect(heard).toBe(1);
    off();
    requestRallyBoard();
    expect(heard).toBe(1);
    takeRallyEntry();
  });
});
