// battles-window.test.ts — the Battles window's derivation is the
// Battles TAB's derivation: same state, same filter, same order, so
// the floating button and the window can never disagree with the list
// the game already stands behind.
import { describe, expect, test } from "bun:test";
import { activeBattles, battleGoing, battlesWindowRows, operationRows } from "./battles-window";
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

describe("operationRows — the Battles window IS the operations list (owner 2026-11-13 23:38)", () => {
  const NOW = 10_000_000;
  function opState(partial: Record<string, unknown>): GameState {
    return partial as unknown as GameState;
  }
  function raid(partial: Record<string, unknown>): Record<string, unknown> {
    return {
      id: "raid-3",
      leaderId: "me",
      leaderName: "Me",
      inviteCode: "ABC123",
      memberIds: ["me"],
      memberNames: ["Me"],
      shipIds: ["s1"],
      shipClasses: ["scout"],
      troops: {},
      supplies: 0,
      targetServerId: "watchers-beta",
      targetColonyId: "col-ath-1",
      targetOwnerName: "Athyrio",
      status: "in_transit",
      departedAt: NOW - 60_000,
      landsAt: NOW + 240_000,
      seq: 3,
      ...partial,
    };
  }

  test("a raid in transit lists as an operation: target world named, countdown live", () => {
    const s = opState({ worldMap: { raids: [raid({})] } });
    const rows = operationRows(s, NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("raid");
    expect(rows[0].phase).toBe("transit");
    expect(rows[0].raidId).toBe("raid-3");
    expect(rows[0].targetWorldName).toBe("The Shattered Academies");
    expect(rows[0].targetLabel).toBe("Athyrio");
    expect(rows[0].msLeft).toBe(240_000);
  });

  test("a touched-down raid lists as a FIGHT row, ahead of transits", () => {
    const s = opState({
      worldMap: {
        raids: [
          raid({}),
          raid({ id: "raid-4", status: "deploying", departedAt: NOW - 300_000, landsAt: NOW - 1_000 }),
        ],
      },
    });
    const rows = operationRows(s, NOW);
    expect(rows.map((r) => r.phase)).toEqual(["fight", "transit"]);
    expect(rows[0].raidId).toBe("raid-4");
    expect(rows[0].targetWorldName).toBe("The Shattered Academies");
  });

  test("a tactical raid is a fight row too; preparing/returning/done raids are not operations", () => {
    const s = opState({
      worldMap: {
        raids: [
          raid({ id: "r-tac", status: "tactical" }),
          raid({ id: "r-prep", status: "preparing" }),
          raid({ id: "r-back", status: "returning", returnedAt: NOW + 120_000 }),
          raid({ id: "r-done", status: "done" }),
        ],
      },
    });
    const rows = operationRows(s, NOW);
    expect(rows.map((r) => r.raidId)).toEqual(["r-tac"]);
    expect(rows[0].phase).toBe("fight");
  });

  test("a rally in transit lists with its world named and its leg read", () => {
    const s = opState({
      gameId: "me",
      rallies: {
        "rally-1": {
          id: "rally-1",
          callerId: "me",
          name: "Dawn Muster",
          pledges: [],
          muster: {
            phase: "transit",
            touchdownAt: NOW + 30_000,
            crossWorld: { worldId: "grays-world", worldName: "The Gray Enclaves" },
          },
        },
      },
    });
    const rows = operationRows(s, NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("rally");
    expect(rows[0].phase).toBe("transit");
    expect(rows[0].targetWorldName).toBe("The Gray Enclaves");
    expect(rows[0].msLeft).toBe(30_000);
    expect(rows[0].leg).toBe("in");
  });

  test("no operations standing reads as an empty list (absent fields tolerated)", () => {
    expect(operationRows(opState({}), NOW)).toEqual([]);
    expect(operationRows(opState({ worldMap: { raids: [] }, rallies: {} }), NOW)).toEqual([]);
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
