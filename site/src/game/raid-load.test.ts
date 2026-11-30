// raid-load.test.ts — the raid load doors (owner report Nov 13 2026:
// "I can't load shit… I can't carry chips, I can't carry the supplies…
// I can't even tell if I'm ready to launch").
//
// Pins the engine half of the fix:
//  - one-act ships: assignRaidShips takes the full list per tap, and an
//    EMPTY list is the unassign-all act (it used to fail the whole act);
//  - chipsets ride: load/unload verbs mirror supplies — stock moves
//    out on load, back on unload, and chipsets share the cargo hold
//    arithmetic with supplies (and vice versa);
//  - the launch gate the readiness ledger mirrors (raids.ts
//    raidLaunchBlocker): target → ships → troops, supplies and
//    chipsets never gate.
import { describe, expect, test } from "bun:test";
import {
  advance,
  assignRaidShips,
  createRaid,
  launchRaid,
  loadRaidChipsets,
  loadRaidSupplies,
  loadRaidTroops,
  newGame,
  setRaidTarget,
  unloadRaidChipsets,
} from "./engine";
import { ensureWorldMap, colonyKey } from "./worldmap";
import { raidLaunchBlocker, raidLootCapacity, raidTroopCount } from "./raids";
import { addCohort } from "./war/troops";

const NOW = 1_700_000_000_000;

function testState() {
  const s = newGame("Hans", "draconians", NOW);
  advance(s, NOW);
  const wm = ensureWorldMap(s, NOW);
  addCohort(s.troops!.home.roster, "reaver", 500, NOW);
  s.resources.supplies = 100_000;
  s.resources.gas = 10_000;
  s.resources.chipsets = 25;
  wm.shipyard = { queue: [], ships: [
    { id: "ship-1", class: "scout", raceId: "draconians", name: "Ashen Eye", status: "ready" },
    { id: "ship-2", class: "frigate", raceId: "draconians", name: "Ashen Claw", status: "ready" },
  ], seq: 3 };
  wm.known[colonyKey("nephilim-world", "col-neph-1")] = {
    id: "col-neph-1",
    serverId: "nephilim-world",
    ownerName: "NEPHILIM MALICE",
    race: "nephilim",
    status: "active",
    lastScouted: NOW,
  };
  return s;
}

function formed() {
  const s = testState();
  const c = createRaid(s, NOW);
  if (!c.ok || !c.raidId) throw new Error("party did not form");
  return { s, raidId: c.raidId };
}

describe("one-act ships (assignRaidShips)", () => {
  test("tap on assigns, a later tap with a smaller list unassigns, empty list stands all ships down", () => {
    const { s, raidId } = formed();
    const wm = ensureWorldMap(s, NOW);
    expect(assignRaidShips(s, raidId, ["ship-1"], NOW).ok).toBe(true);
    expect(wm.raids[0].shipIds).toEqual(["ship-1"]);
    expect(assignRaidShips(s, raidId, ["ship-1", "ship-2"], NOW).ok).toBe(true);
    expect(wm.raids[0].shipIds).toEqual(["ship-1", "ship-2"]);
    // Unassign one: the full new list replaces, it does not append.
    expect(assignRaidShips(s, raidId, ["ship-2"], NOW).ok).toBe(true);
    expect(wm.raids[0].shipIds).toEqual(["ship-2"]);
    // Unassign all: an empty list clears (it used to fail the act).
    expect(assignRaidShips(s, raidId, [], NOW).ok).toBe(true);
    expect(wm.raids[0].shipIds).toEqual([]);
    expect(wm.raids[0].shipClasses).toEqual([]);
  });

  test("loads stay with the party when its ships stand down", () => {
    const { s, raidId } = formed();
    const wm = ensureWorldMap(s, NOW);
    assignRaidShips(s, raidId, ["ship-1"], NOW);
    expect(loadRaidTroops(s, raidId, "reaver", 100, NOW).ok).toBe(true);
    expect(assignRaidShips(s, raidId, [], NOW).ok).toBe(true);
    expect(raidTroopCount(wm.raids[0])).toBe(100);
    // The launch gate names the ships — the first missing thing.
    setRaidTarget(s, raidId, colonyKey("nephilim-world", "col-neph-1"), NOW);
    expect(raidLaunchBlocker(wm.raids[0])).toMatch(/ship/i);
    expect(launchRaid(s, raidId, NOW).ok).toBe(false);
  });
});

describe("two operations at once (owner ruling, Nov 13 2026)", () => {
  test("the engine forms and stages a second party while the first stands — no cap", () => {
    const s = testState();
    const wm = ensureWorldMap(s, NOW);
    const a = createRaid(s, NOW);
    const b = createRaid(s, NOW);
    expect(a.ok && b.ok).toBe(true);
    expect(a.raidId).not.toBe(b.raidId);
    const preparing = wm.raids.filter((r) => r.status === "preparing");
    expect(preparing.length).toBe(2);
    // Each party aims independently.
    expect(setRaidTarget(s, a.raidId!, colonyKey("nephilim-world", "col-neph-1"), NOW).ok).toBe(true);
    const raidA = wm.raids.find((r) => r.id === a.raidId)!;
    const raidB = wm.raids.find((r) => r.id === b.raidId)!;
    expect(raidA.targetColonyId).toBe("col-neph-1");
    expect(raidB.targetColonyId ?? "").toBe("");
    // NOTE (named seam, not pinned): the same hull can be assigned to
    // both preparing parties today — raidableShips does not exclude
    // ships promised elsewhere; hull exclusivity is the queued
    // Operations-board build's call.
  });
});

describe("chipsets ride (loadRaidChipsets / unloadRaidChipsets)", () => {
  test("load moves stock out of the colony; unload returns it", () => {
    const { s, raidId } = formed();
    const wm = ensureWorldMap(s, NOW);
    assignRaidShips(s, raidId, ["ship-2"], NOW);
    expect(loadRaidChipsets(s, raidId, 10, NOW).ok).toBe(true);
    expect(wm.raids[0].chipsets).toBe(10);
    expect(s.resources.chipsets).toBe(15);
    expect(unloadRaidChipsets(s, raidId, 4, NOW).ok).toBe(true);
    expect(wm.raids[0].chipsets).toBe(6);
    expect(s.resources.chipsets).toBe(19);
  });

  test("load refuses past the colony's stock and past what's aboard on unload", () => {
    const { s, raidId } = formed();
    assignRaidShips(s, raidId, ["ship-2"], NOW);
    expect(loadRaidChipsets(s, raidId, 26, NOW).ok).toBe(false); // only 25 held
    expect(loadRaidChipsets(s, raidId, 5, NOW).ok).toBe(true);
    expect(unloadRaidChipsets(s, raidId, 6, NOW).ok).toBe(false); // only 5 aboard
  });

  test("chipsets and supplies share one hold: the cargo check counts both", () => {
    const { s, raidId } = formed();
    const wm = ensureWorldMap(s, NOW);
    // One scout: loot capacity 1000, troop capacity 200 — the existing
    // cargo formula counts troop capacity + supplies + chipsets.
    assignRaidShips(s, raidId, ["ship-1"], NOW);
    const cap = raidLootCapacity(wm.raids[0]);
    expect(cap).toBe(1000);
    // 200 (troop cap) + 500 supplies + 25 chipsets = 725 ≤ 1000 ✓
    expect(loadRaidSupplies(s, raidId, 500, NOW).ok).toBe(true);
    expect(loadRaidChipsets(s, raidId, 25, NOW).ok).toBe(true);
    // Hold is now at 725; 276 more supplies would make 1001 > 1000.
    expect(loadRaidSupplies(s, raidId, 276, NOW).ok).toBe(false);
    expect(loadRaidSupplies(s, raidId, 275, NOW).ok).toBe(true);
    // And chipsets are refused by the same shared arithmetic.
    s.resources.chipsets = 40;
    expect(loadRaidChipsets(s, raidId, 1, NOW).ok).toBe(false);
  });

  test("no ships, no cargo: chipset load names the empty hold", () => {
    const { s, raidId } = formed();
    const r = loadRaidChipsets(s, raidId, 1, NOW);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/cargo space/i);
  });

  test("chipsets never gate the launch (the engine's gate is target + ships + troops)", () => {
    const { s, raidId } = formed();
    const wm = ensureWorldMap(s, NOW);
    setRaidTarget(s, raidId, colonyKey("nephilim-world", "col-neph-1"), NOW);
    assignRaidShips(s, raidId, ["ship-1"], NOW);
    loadRaidTroops(s, raidId, "reaver", 100, NOW);
    expect(wm.raids[0].chipsets ?? 0).toBe(0);
    expect(raidLaunchBlocker(wm.raids[0])).toBeNull();
    expect(launchRaid(s, raidId, NOW).ok).toBe(true);
  });
});
