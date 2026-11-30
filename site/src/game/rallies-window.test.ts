// rallies-window.test.ts — the Rallies window's derivation reads the
// ONE rally store (state.rallies): both rally families, standing
// states only, so the window, the floating door and the ground door
// can never disagree about which rallies stand.
import { describe, expect, test } from "bun:test";
import {
  ralliesWindowRows,
  rallyBeingCalled,
  standingRallies,
  standingRallyCount,
} from "./rallies-window";
import type { GameState } from "./types";
import type { Rally, RallyMusterInfo, RallyPledge } from "./war/rallies";

const NOW = 1_000_000;

function pledge(colonyId: string, troops: number): RallyPledge {
  return {
    id: `p-${colonyId}`,
    colonyId,
    colonyName: `Colony ${colonyId}`,
    troops,
    heroes: [],
    pledgedAt: NOW - 1000,
  };
}

function muster(phase: RallyMusterInfo["phase"], extra: Partial<RallyMusterInfo> = {}): RallyMusterInfo {
  return {
    kind: "standard",
    side: "invader",
    capacity: 5,
    muster: { groundId: "g1", groundLabel: "Home", x: 0, z: 0, label: "Colony Green" },
    targetPoint: { groundId: "g2", groundLabel: "Ford", x: 1, z: 2, label: "Ember Ford" },
    phase,
    runnerHeroId: null,
    runnerHeroName: "Sariel",
    runnerSeat: "barracks",
    ...extra,
  };
}

function rally(partial: Partial<Rally> & { id: string }): Rally {
  return {
    allianceId: "a1",
    allianceName: "The Pact",
    name: `Rally ${partial.id}`,
    target: { kind: "chorus-site", label: "Ash Choir", zoneId: "z1" },
    callerId: "ally",
    callerName: "Ally Prime",
    launchAt: NOW + 300_000,
    state: "open",
    pledges: [pledge("ally", 100)],
    createdAt: NOW - 60_000,
    version: 1,
    ...partial,
  } as Rally;
}

function state(rallies: Rally[], gameId = "me"): GameState {
  const rec: Record<string, Rally> = {};
  for (const r of rallies) rec[r.id] = r;
  return { rallies: rec, gameId } as unknown as GameState;
}

describe("standingRallies — what stands now", () => {
  test("keeps open and launched, drops resolved and cancelled", () => {
    const s = state([
      rally({ id: "open1" }),
      rally({ id: "gone1", state: "resolved" }),
      rally({ id: "gone2", state: "cancelled" }),
      rally({ id: "live1", state: "launched" }),
    ]);
    expect(standingRallies(s).map((r) => r.id).sort()).toEqual(["live1", "open1"]);
    expect(standingRallyCount(s)).toBe(2);
  });

  test("an absent rallies field reads as none standing", () => {
    expect(standingRallies({} as unknown as GameState)).toEqual([]);
    expect(standingRallyCount({} as unknown as GameState)).toBe(0);
  });
});

describe("ralliesWindowRows — what a row renders", () => {
  test("a mustering muster rally reads as BEING CALLED with its clock and seats", () => {
    const s = state([rally({ id: "m1", muster: muster("mustering") })]);
    const [row] = ralliesWindowRows(s, NOW);
    expect(row.kind).toBe("muster");
    expect(row.stateKind).toBe("calling");
    expect(row.msLeft).toBe(300_000);
    expect(row.whereLabel).toBe("Ember Ford");
    expect(row.musterLabel).toBe("Colony Green");
    expect(row.seats).toBe(5);
    expect(row.worldName).toBeNull();
    expect(row.fighting).toBe(false);
  });

  test("a cross-planet muster rally in transit reads as CROSSING to its world", () => {
    const s = state([
      rally({
        id: "m2",
        state: "open",
        muster: muster("transit", {
          touchdownAt: NOW + 90_000,
          crossWorld: { worldId: "grays-world", worldName: "The Gray Enclaves", kind: "blind" },
        }),
      }),
    ]);
    const [row] = ralliesWindowRows(s, NOW);
    expect(row.stateKind).toBe("transit");
    expect(row.msLeft).toBe(90_000);
    expect(row.worldName).toBe("The Gray Enclaves");
  });

  test("a jumped muster rally reads as IN THE FIELD with no clock", () => {
    const s = state([rally({ id: "m3", state: "launched", muster: muster("field") })]);
    const [row] = ralliesWindowRows(s, NOW);
    expect(row.stateKind).toBe("field");
    expect(row.msLeft).toBe(0);
  });

  test("a war rally reads its target label, takes every pledge, and fights once launched", () => {
    const open = ralliesWindowRows(state([rally({ id: "w1" })]), NOW)[0];
    expect(open.kind).toBe("war");
    expect(open.stateKind).toBe("calling");
    expect(open.whereLabel).toBe("Ash Choir");
    expect(open.seats).toBeNull();
    expect(open.musterLabel).toBeNull();
    const live = ralliesWindowRows(state([rally({ id: "w1", state: "launched", battleId: "b1" })]), NOW)[0];
    expect(live.stateKind).toBe("field");
    expect(live.fighting).toBe(true);
  });

  test("joined counts colonies and sums their troop weight; caller and membership read true", () => {
    const s = state([
      rally({
        id: "m1",
        callerId: "me",
        callerName: "Me",
        muster: muster("mustering"),
        pledges: [pledge("me", 120), pledge("ally", 80.9), pledge("third", 50)],
      }),
    ]);
    const [row] = ralliesWindowRows(s, NOW);
    expect(row.mine).toBe(true);
    expect(row.joined).toBe(true);
    expect(row.joinedCount).toBe(3);
    expect(row.joinedTroops).toBe(250);
  });

  test("order: calling by soonest zero, then crossings, then the field", () => {
    const s = state([
      rally({ id: "field1", state: "launched", muster: muster("field"), createdAt: NOW - 5000 }),
      rally({ id: "late", muster: muster("mustering"), launchAt: NOW + 600_000 }),
      rally({ id: "cross", state: "open", muster: muster("transit", { touchdownAt: NOW + 60_000 }) }),
      rally({ id: "soon", muster: muster("mustering"), launchAt: NOW + 60_000 }),
    ]);
    expect(ralliesWindowRows(s, NOW).map((r) => r.id)).toEqual(["soon", "late", "cross", "field1"]);
  });
});

describe("rallyBeingCalled — the door's flash predicate", () => {
  test("flashes while an ally's rally is being called and I stand outside it", () => {
    const s = state([rally({ id: "m1", muster: muster("mustering") })]);
    expect(rallyBeingCalled(s, NOW)).toBe(true);
  });

  test("dark for my own call, and once I have joined", () => {
    const mine = state([rally({ id: "m1", callerId: "me", muster: muster("mustering") })]);
    expect(rallyBeingCalled(mine, NOW)).toBe(false);
    const joined = state([
      rally({ id: "m1", muster: muster("mustering"), pledges: [pledge("ally", 10), pledge("me", 40)] }),
    ]);
    expect(rallyBeingCalled(joined, NOW)).toBe(false);
  });

  test("dark once the calling phase ends (transit / field / over)", () => {
    const cross = state([rally({ id: "m1", state: "open", muster: muster("transit", { touchdownAt: NOW + 1000 }) })]);
    expect(rallyBeingCalled(cross, NOW)).toBe(false);
    const field = state([rally({ id: "m1", state: "launched", muster: muster("field") })]);
    expect(rallyBeingCalled(field, NOW)).toBe(false);
    expect(rallyBeingCalled(state([]), NOW)).toBe(false);
  });
});
