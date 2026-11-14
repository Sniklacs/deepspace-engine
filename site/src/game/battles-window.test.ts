// battles-window.test.ts — the Battles window's derivation is the
// Battles TAB's derivation: same state, same filter, same order, so
// the floating button and the window can never disagree with the list
// the game already stands behind.
import { describe, expect, test } from "bun:test";
import { activeBattles, battleGoing, battlesWindowRows } from "./battles-window";
import type { GameState } from "./types";
import type { Battle } from "./war/war-types";

function battle(partial: Partial<Battle> & { id: string }): Battle {
  return {
    zoneId: "zone-1",
    zoneName: "Ember Ford",
    attacker: { colonyId: "me", colonyName: "Sniklacs' Hell", troops: 120 } as Battle["attacker"],
    defender: { colonyId: "foe", colonyName: "Ash Choir", troops: 80 } as Battle["defender"],
    forcePower: { attacker: 10, defender: 10 },
    durationMs: 600_000,
    startedAt: 1_000_000,
    status: "active",
    result: null,
    casualties: { attacker: 0, defender: 0 },
    windows: [],
    decisions: [],
    aidCalls: [],
    ...partial,
  } as Battle;
}

function state(battles: Battle[]): GameState {
  return { battles } as unknown as GameState;
}

describe("activeBattles — the tab's list rule", () => {
  test("keeps only active battles, oldest first", () => {
    const s = state([
      battle({ id: "newer", startedAt: 2_000_000 }),
      battle({ id: "done", startedAt: 500_000, status: "resolved" }),
      battle({ id: "older", startedAt: 1_000_000 }),
    ]);
    expect(activeBattles(s).map((b) => b.id)).toEqual(["older", "newer"]);
  });

  test("an absent battles field reads as no battles", () => {
    expect(activeBattles({} as unknown as GameState)).toEqual([]);
  });
});

describe("battlesWindowRows — what a row renders", () => {
  test("carries names, zone, troops and the moment's clock", () => {
    const s = state([battle({ id: "b1" })]);
    const rows = battlesWindowRows(s, 1_300_000);
    expect(rows).toHaveLength(1);
    expect(rows[0].zone).toBe("Ember Ford");
    expect(rows[0].attackerName).toBe("Sniklacs' Hell");
    expect(rows[0].defenderName).toBe("Ash Choir");
    expect(rows[0].attackerTroops).toBe(120);
    expect(rows[0].defenderTroops).toBe(80);
    expect(rows[0].elapsedMs).toBe(300_000);
    expect(rows[0].remainingMs).toBe(300_000);
    expect(["stalemate", "pressing", "rout-risk"]).toContain(rows[0].chip);
  });

  test("zone falls back to the zone id when unnamed", () => {
    const s = state([battle({ id: "b1", zoneName: "", zoneId: "rim-7" })]);
    expect(battlesWindowRows(s, 1_000_000)[0].zone).toBe("rim-7");
  });
});

describe("battleGoing — the button's skin predicate", () => {
  test("a live fight makes it go, resolved fights do not", () => {
    expect(battleGoing(state([battle({ id: "b1" })]), false)).toBe(true);
    expect(battleGoing(state([battle({ id: "b1", status: "resolved" })]), false)).toBe(false);
    expect(battleGoing(state([]), false)).toBe(false);
  });

  test("the guided battle standing open makes it go on its own", () => {
    expect(battleGoing(state([]), true)).toBe(true);
  });
});
