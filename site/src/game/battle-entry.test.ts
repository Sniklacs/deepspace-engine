// battle-entry.test.ts — the battle door: a join request stands until
// the Battles tab consumes THAT request; a stale ack never eats a
// newer request, and clearing leaves no request standing (a later
// plain visit to the tab must not re-enter a battle uninvited).
import { beforeEach, describe, expect, test } from "bun:test";
import {
  battleEntrySnapshot,
  clearBattleEntry,
  requestBattleEntry,
  resetBattleEntry,
} from "./battle-entry";

describe("battle entry requests", () => {
  beforeEach(() => resetBattleEntry());

  test("no request stands at rest", () => {
    expect(battleEntrySnapshot().battleId).toBeNull();
  });

  test("a request stands with its stamp until consumed", () => {
    requestBattleEntry("battle-1");
    const snap = battleEntrySnapshot();
    expect(snap.battleId).toBe("battle-1");
    clearBattleEntry("battle-1", snap.seq);
    expect(battleEntrySnapshot().battleId).toBeNull();
  });

  test("a repeat request for the same battle re-stamps", () => {
    requestBattleEntry("battle-1");
    const first = battleEntrySnapshot().seq;
    requestBattleEntry("battle-1");
    expect(battleEntrySnapshot().seq).toBeGreaterThan(first);
  });

  test("a stale ack cannot eat a newer request", () => {
    requestBattleEntry("battle-1");
    const stale = battleEntrySnapshot().seq;
    requestBattleEntry("battle-2");
    clearBattleEntry("battle-1", stale);
    expect(battleEntrySnapshot().battleId).toBe("battle-2");
  });
});
