// ops-board.test.ts — the War Room OPERATIONS board's derivation
// (owner 2026-11-13 22:31 + 22:41): YOU first, every live thing a
// row, a count that never caps. The board composes the SAME reads
// the Battles window and the transit line stand behind — these
// tests pin the composition (what stands, in which section, and
// what the count counts), never a second judgement.
import { describe, expect, test } from "bun:test";
import { opsBoard } from "./ops-board";
import { WORLD_CONFIG } from "./world-config";
import type { GameState } from "./types";
import type { Battle } from "./war/war-types";

const NOW = 10_000_000;

function st(partial: Record<string, unknown>): GameState {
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

function soloFlight(partial: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "out",
    fromWorldId: "draconians-world",
    fromWorldName: "The Ashen Wastes",
    toWorldId: "grays-world",
    toWorldName: "The Gray Enclaves",
    fromStand: { groundId: "home", groundLabel: "Home", x: 0, z: 0, yaw: 0 },
    departsAt: NOW - 30_000,
    arrivesAt: NOW + 90_000,
    ...partial,
  };
}

function battle(partial: Partial<Battle> & { id: string }): Battle {
  return {
    zoneId: "zone-1",
    zoneName: "Ember Ford",
    attacker: { colonyId: "me", colonyName: "Sniklacs' Hell", troops: 120 } as Battle["attacker"],
    defender: { colonyId: "foe", colonyName: "Ash Choir", troops: 80 } as Battle["defender"],
    forcePower: { attacker: 10, defender: 10 },
    durationMs: 600_000,
    startedAt: NOW - 300_000,
    status: "active",
    result: null,
    casualties: { attacker: 0, defender: 0 },
    windows: [],
    decisions: [],
    aidCalls: [],
    ...partial,
  } as Battle;
}

describe("opsBoard — YOU first", () => {
  test("no stand, no crossing: YOU are home, named by colony and world", () => {
    const b = opsBoard(st({ playerName: "Me" }), NOW);
    expect(b.you.kind).toBe("home");
    if (b.you.kind === "home") {
      expect(b.you.worldName).toBe(WORLD_CONFIG.worldName);
      expect(typeof b.you.colonyName).toBe("string");
    }
    expect(b.count).toBe(0);
    expect(b.crossings).toEqual([]);
    expect(b.fights).toEqual([]);
    expect(b.battles).toEqual([]);
  });

  test("a standing avatar: YOU reads the stand, ground named", () => {
    const b = opsBoard(
      st({
        presence: {
          stand: { groundId: "site:zone-9", groundLabel: "Cinder Farms", x: 1, z: 2, yaw: 0 },
          standAt: NOW,
          lastSeenAt: NOW,
          leftAt: null,
          fellAt: null,
          pokes: [],
          pokeSentAt: {},
        },
      }),
      NOW,
    );
    expect(b.you.kind).toBe("stand");
    if (b.you.kind === "stand") expect(b.you.view.stand?.groundLabel).toBe("Cinder Farms");
  });

  test("mid-crossing outranks the stand he left: YOU is the crossing", () => {
    const b = opsBoard(
      st({
        soloFlight: soloFlight(),
        presence: {
          stand: { groundId: "home", groundLabel: "Home", x: 0, z: 0, yaw: 0 },
          standAt: NOW - 40_000,
          lastSeenAt: NOW - 40_000,
          leftAt: null,
          fellAt: null,
          pokes: [],
          pokeSentAt: {},
        },
      }),
      NOW,
    );
    expect(b.you.kind).toBe("crossing");
    if (b.you.kind === "crossing") expect(b.you.toWorldName).toBe("The Gray Enclaves");
  });
});

describe("opsBoard — the rows and the count", () => {
  test("a solo crossing + a raid in transit: two crossings, count 2 (the owner's proof shape)", () => {
    const b = opsBoard(st({ soloFlight: soloFlight(), worldMap: { raids: [raid({})] } }), NOW);
    expect(b.crossings.map((c) => c.kind)).toEqual(["solo", "raid-out"]);
    expect(b.crossings[0].msLeft).toBe(90_000);
    expect(b.crossings[1].msLeft).toBe(240_000);
    expect(b.fights).toEqual([]);
    expect(b.battles).toEqual([]);
    expect(b.count).toBe(2);
  });

  test("a touched-down raid stands as boots abroad; a preparing party is not yet an operation", () => {
    const b = opsBoard(
      st({
        worldMap: {
          raids: [
            raid({ id: "raid-down", status: "deploying", departedAt: NOW - 300_000, landsAt: NOW - 1_000 }),
            raid({ id: "raid-prep", status: "preparing" }),
          ],
        },
      }),
      NOW,
    );
    expect(b.fights.map((f) => f.raidId)).toEqual(["raid-down"]);
    expect(b.crossings).toEqual([]);
    expect(b.count).toBe(1);
  });

  test("a returning raid still stands on the board — it is a crossing in flight", () => {
    const b = opsBoard(
      st({ worldMap: { raids: [raid({ id: "raid-back", status: "returning", returnedAt: NOW + 120_000 })] } }),
      NOW,
    );
    expect(b.crossings.map((c) => c.kind)).toEqual(["raid-back"]);
    expect(b.count).toBe(1);
  });

  test("battles running stand as rows and count; resolved battles do not", () => {
    const b = opsBoard(
      st({ battles: [battle({ id: "b1" }), battle({ id: "b2", status: "resolved" })] }),
      NOW,
    );
    expect(b.battles.map((r) => r.id)).toEqual(["b1"]);
    expect(b.count).toBe(1);
  });

  test("everything at once: the count is every row — counted, never capped", () => {
    const b = opsBoard(
      st({
        soloFlight: soloFlight(),
        worldMap: {
          raids: [
            raid({}),
            raid({ id: "raid-down", status: "tactical", departedAt: NOW - 300_000, landsAt: NOW - 1_000 }),
          ],
        },
        battles: [battle({ id: "b1" }), battle({ id: "b2", startedAt: NOW - 100_000 })],
      }),
      NOW,
    );
    expect(b.crossings).toHaveLength(2);
    expect(b.fights).toHaveLength(1);
    expect(b.battles).toHaveLength(2);
    expect(b.count).toBe(5);
  });
});
