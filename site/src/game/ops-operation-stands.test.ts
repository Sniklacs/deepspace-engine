// ops-operation-stands.test.ts — the unified operation stands'
// CROSSING payloads (nav-chain audit, Nov 30 2026): a crossing stand
// must carry the transit line's route whole — the crossing's kind
// and, for a solo flight, its destination world — because the
// Operations room's edge doors key on them (raid → GO TO THE PARTY,
// solo → DESTINATION SHEET, rally → TO THE MUSTER). Before the fix
// the stands carried only raidId and the room rendered no crossing
// door at all: the Board's CrossingStack doors died in the reshape
// and the edge stands stood inert.
import { describe, expect, test } from "bun:test";
import { operationStands } from "./ops-operation-stands";
import type { GameState } from "./types";

const NOW = 10_000_000;

function st(partial: Record<string, unknown>): GameState {
  return {
    gameId: "me",
    expeditions: [],
    battles: [],
    chorusStrikes: [],
    researchJobs: [],
    worldMap: { raids: [], incomingRaids: [] },
    ...partial,
  } as unknown as GameState;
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

describe("crossing stands carry the transit line's route", () => {
  test("a raid in transit stands at the edge with its party-door payload", () => {
    const stands = operationStands(
      st({ worldMap: { raids: [raid({})], incomingRaids: [] } }),
      NOW,
    );
    const c = stands.find((s) => s.kind === "crossing");
    expect(c).toBeDefined();
    expect(c!.atEdge).toBe(true);
    expect(c!.raidId).toBe("raid-3");
    expect(c!.crossingKind).toBe("raid-out");
  });

  test("a solo flight stands with its destination-sheet payload", () => {
    const stands = operationStands(
      st({
        soloFlight: {
          kind: "out",
          fromWorldId: "draconians-world",
          fromWorldName: "The Ashen Wastes",
          toWorldId: "grays-world",
          toWorldName: "The Gray Enclaves",
          fromStand: { groundId: "home", groundLabel: "Home", x: 0, z: 0, yaw: 0 },
          departsAt: NOW - 30_000,
          arrivesAt: NOW + 90_000,
        },
      }),
      NOW,
    );
    const c = stands.find((s) => s.kind === "crossing");
    expect(c).toBeDefined();
    expect(c!.crossingKind).toBe("solo");
    expect(c!.toWorldId).toBe("grays-world");
    expect(c!.raidId).toBeUndefined();
  });
});
