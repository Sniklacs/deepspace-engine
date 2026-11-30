// gleaning-party.test.ts — GLEANING on the raid machinery (owner
// Nov 13 2026: "build gleaning for real"). Pins the engine half:
//
//  - forming is judged on INTEL (fog law): a husk whose last look
//    promises loot fields a party even when its truth is already
//    gone — that gap is the staleness race, and it must be REAL;
//  - the take is judged at work completion against the husk's
//    CURRENT truth, in ledger order, capped by the hold's free room
//    (the load verbs' cargo arithmetic); the husk is decremented,
//    its observed book refreshed, and it flips to husk when emptied;
//  - the receipt speaks honestly: shortfall when someone worked the
//    husk first, picked-clean when nothing came home, left-behind
//    when the hold was too small;
//  - the raid rules stand untouched beside it: a raid party still
//    cannot target a husk ("glean it instead"), and no defender
//    warning is ever filed for a glean touchdown.
import { describe, expect, test } from "bun:test";
import {
  advance,
  assignRaidShips,
  createGleanParty,
  createRaid,
  launchRaid,
  loadRaidTroops,
  newGame,
  setRaidTarget,
} from "./engine";
import { colonyKey, ensureWorldMap, gleanTakeFor, EMPTY_LOOT, type ColonyLoot } from "./worldmap";
import { GLEAN_WORK_MS } from "./worldmap";
import { operationRows } from "./battles-window";
import { crossingsOf } from "./crossings";
import { addCohort } from "./war/troops";
import type { GameState } from "./types";

const NOW = 1_700_000_000_000;
const OUT = 300_000; // RAID_TRAVEL_OUT_MS
const BACK = 300_000; // RAID_TRAVEL_BACK_MS

/** Supplies purse vs a lockstep control, ±3: while 10 reavers ride
 *  with the party, the home roster's upkeep rounds a unit or two
 *  differently. The salvage itself is pinned exactly (lootTaken,
 *  receipt, embers); this only judges the purse's direction + size. */
function expectPurseClose(actual: number, expected: number) {
  expect(Math.abs(Math.floor(actual) - Math.floor(expected)) <= 3).toBe(true);
}

const loot = (p: Partial<ColonyLoot>): ColonyLoot => ({ ...EMPTY_LOOT, ...p });

function testState() {
  const s = newGame("Hans", "draconians", NOW);
  advance(s, NOW);
  const wm = ensureWorldMap(s, NOW);
  addCohort(s.troops!.home.roster, "reaver", 500, NOW);
  s.resources.supplies = 100_000;
  s.resources.gas = 10_000;
  wm.shipyard = {
    queue: [],
    ships: [{ id: "ship-1", class: "scout", raceId: "draconians", name: "Ashen Eye", status: "ready" }],
    seq: 3,
  };
  // Husk A — the staleness race: intel promises 5,200; truth holds 450.
  wm.known[colonyKey("watchers-beta", "col-husk-1")] = {
    id: "col-husk-1", serverId: "watchers-beta", ownerName: "DEAD HAND", race: "watchers",
    status: "abandoned", lastScouted: NOW,
    lootObserved: loot({ supplies: 5000, embers: 200 }),
    loot: loot({ supplies: 400, embers: 50 }),
    mercenaries: null,
  };
  // Husk B — intel promises 800; truth is already gone (picked clean).
  wm.known[colonyKey("watchers-beta", "col-husk-2")] = {
    id: "col-husk-2", serverId: "watchers-beta", ownerName: "GONE BEFORE", race: "watchers",
    status: "abandoned", lastScouted: NOW,
    lootObserved: loot({ supplies: 800 }),
    loot: loot({}),
    mercenaries: null,
  };
  // Husk C — rich and real: 5,000 supplies, more than a Scout's room.
  wm.known[colonyKey("watchers-beta", "col-husk-3")] = {
    id: "col-husk-3", serverId: "watchers-beta", ownerName: "FULL STORE", race: "watchers",
    status: "abandoned", lastScouted: NOW,
    lootObserved: loot({ supplies: 5000 }),
    loot: loot({ supplies: 5000 }),
    mercenaries: null,
  };
  // A living colony — never gleanable.
  wm.known[colonyKey("watchers-beta", "col-live-1")] = {
    id: "col-live-1", serverId: "watchers-beta", ownerName: "STILL BREATHING", race: "watchers",
    status: "active", lastScouted: NOW,
  };
  return s;
}

function fieldGlean(s: GameState, key: string, now = NOW) {
  const res = createGleanParty(s, key, now);
  if (!res.ok || !res.raidId) throw new Error(`glean party did not form: ${res.error}`);
  return res.raidId;
}

/** Load the party up and launch it. Returns the launch time. */
function launchGlean(s: GameState, raidId: string, now = NOW) {
  expect(assignRaidShips(s, raidId, ["ship-1"], now).ok).toBe(true);
  expect(loadRaidTroops(s, raidId, "reaver", 10, now).ok).toBe(true);
  const res = launchRaid(s, raidId, now);
  if (!res.ok) throw new Error(`glean launch failed: ${res.error}`);
  return now;
}

describe("forming — judged on intel (fog law)", () => {
  test("a glean party is born targeted, with the intel snapshot it sails on", () => {
    const s = testState();
    const raidId = fieldGlean(s, colonyKey("watchers-beta", "col-husk-1"));
    const raid = ensureWorldMap(s, NOW).raids.find((r) => r.id === raidId)!;
    expect(raid.purpose).toBe("glean");
    expect(raid.status).toBe("preparing");
    expect(raid.targetColonyId).toBe("col-husk-1");
    expect(raid.observedLoot?.supplies).toBe(5000);
    expect(raid.observedLoot?.embers).toBe(200);
  });

  test("a husk whose TRUTH is already gone still fields — the race is real", () => {
    const s = testState();
    // Husk B: lootObserved 800, loot 0. Forming must NOT consult truth.
    expect(() => fieldGlean(s, colonyKey("watchers-beta", "col-husk-2"))).not.toThrow();
  });

  test("refusals are honest: unknown, active, and empty-on-the-last-look", () => {
    const s = testState();
    const wm = ensureWorldMap(s, NOW);
    expect(createGleanParty(s, "watchers-beta:col-nope", NOW).error).toContain("isn't on your map");
    expect(createGleanParty(s, colonyKey("watchers-beta", "col-live-1"), NOW).error).toContain("still active");
    wm.known[colonyKey("watchers-beta", "col-husk-2")].lootObserved = loot({});
    expect(createGleanParty(s, colonyKey("watchers-beta", "col-husk-2"), NOW).error).toContain("nothing's left");
    wm.known[colonyKey("watchers-beta", "col-husk-2")].status = "husk";
    wm.known[colonyKey("watchers-beta", "col-husk-2")].lootObserved = loot({ supplies: 10 });
    expect(createGleanParty(s, colonyKey("watchers-beta", "col-husk-2"), NOW).error).toContain("already fully gleaned");
  });

  test("the raid rule stands beside it: a raid party still cannot target a husk", () => {
    const s = testState();
    const c = createRaid(s, NOW);
    if (!c.ok || !c.raidId) throw new Error("raid party did not form");
    const res = setRaidTarget(s, c.raidId, colonyKey("watchers-beta", "col-husk-1"), NOW);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("glean it instead");
  });

  test("a glean party retargets to another husk and re-snapshots its intel", () => {
    const s = testState();
    const raidId = fieldGlean(s, colonyKey("watchers-beta", "col-husk-1"));
    const res = setRaidTarget(s, raidId, colonyKey("watchers-beta", "col-husk-3"), NOW);
    expect(res.ok).toBe(true);
    const raid = ensureWorldMap(s, NOW).raids.find((r) => r.id === raidId)!;
    expect(raid.targetColonyId).toBe("col-husk-3");
    expect(raid.observedLoot?.supplies).toBe(5000);
    // …and cannot be pointed at a living colony.
    expect(setRaidTarget(s, raidId, colonyKey("watchers-beta", "col-live-1"), NOW).ok).toBe(false);
  });
});

describe("the full ride — husk A (the staleness race)", () => {
  test("fly → work → take judged on truth → haul home → purse and book agree", () => {
    const s = testState();
    // A control state advanced in lockstep: the colony's own
    // production ticks supplies over time, so the purse is judged
    // against the control, not a frozen figure.
    const ctrl = testState();
    const wm = ensureWorldMap(s, NOW);
    const raidId = fieldGlean(s, colonyKey("watchers-beta", "col-husk-1"));
    launchGlean(s, raidId, NOW);
    const raid = () => wm.raids.find((r) => r.id === raidId)!;
    expect(raid().status).toBe("in_transit");

    // The transit line names it a gleaning run, and the operations
    // list carries it as one.
    const cross = crossingsOf(s, NOW + 1_000).find((c) => c.raidId === raidId);
    expect(cross?.kind).toBe("raid-out");
    expect(cross?.purpose).toBe("glean");
    const transitRow = operationRows(s, NOW + 1_000).find((r) => r.raidId === raidId);
    expect(transitRow?.kind).toBe("glean");
    expect(transitRow?.phase).toBe("transit");

    // Touchdown: working, never warned, never a battle.
    advance(s, NOW + OUT);
    advance(ctrl, NOW + OUT);
    expect(raid().status).toBe("working");
    expect(raid().workEndsAt).toBe(NOW + OUT + GLEAN_WORK_MS);
    expect(wm.raidWarnings.length).toBe(0);
    const workRow = operationRows(s, NOW + OUT + 1_000).find((r) => r.raidId === raidId);
    expect(workRow?.kind).toBe("glean");
    expect(workRow?.phase).toBe("work");

    // Work completes: the take is the TRUTH (450), not the promise (5,200).
    advance(s, NOW + OUT + GLEAN_WORK_MS);
    advance(ctrl, NOW + OUT + GLEAN_WORK_MS);
    expect(raid().status).toBe("returning");
    expect(raid().lootTaken?.supplies).toBe(400);
    expect(raid().lootTaken?.embers).toBe(50);
    expect(raid().gleanReceipt).toEqual({
      takenTotal: 450,
      observedTotal: 5200,
      leftBehind: 0,
      pickedClean: false,
      shortfall: true,
    });
    // The husk is decremented, its book refreshed, and it flips.
    const husk = wm.known[colonyKey("watchers-beta", "col-husk-1")];
    expect(husk.loot?.supplies).toBe(0);
    expect(husk.lootObserved?.supplies).toBe(0);
    expect(husk.status).toBe("husk");
    expect(s.log.some((l) => l.includes("someone worked this husk before you"))).toBe(true);

    // Homecoming: the salvage lands in the purse; the crew comes home.
    advance(s, NOW + OUT + GLEAN_WORK_MS + BACK);
    advance(ctrl, NOW + OUT + GLEAN_WORK_MS + BACK);
    expect(raid().status).toBe("done");
    expect(s.resources.embers).toBe(ctrl.resources.embers + 50);
    // Supplies vs control: 400 salvaged − 200 jump charge (1 ship),
    // no tithe (no alliance).
    expectPurseClose(s.resources.supplies, ctrl.resources.supplies + 400 - 200);
    const roster = s.troops!.home.roster.cohorts
      .filter((c) => c.type === "reaver")
      .reduce((a, c) => a + c.count, 0);
    expect(roster).toBe(500);
  });
});

describe("husk B — the picked-clean arrival", () => {
  test("the party flies, works, and comes home empty — said plainly", () => {
    const s = testState();
    const ctrl = testState();
    const wm = ensureWorldMap(s, NOW);
    const raidId = fieldGlean(s, colonyKey("watchers-beta", "col-husk-2"));
    launchGlean(s, raidId, NOW);
    const raid = () => wm.raids.find((r) => r.id === raidId)!;
    advance(s, NOW + OUT);
    advance(ctrl, NOW + OUT);
    expect(raid().status).toBe("working");
    advance(s, NOW + OUT + GLEAN_WORK_MS);
    advance(ctrl, NOW + OUT + GLEAN_WORK_MS);
    expect(raid().status).toBe("returning");
    expect(raid().gleanReceipt?.pickedClean).toBe(true);
    expect(raid().gleanReceipt?.takenTotal).toBe(0);
    expect(raid().won).toBe(false);
    expect(s.log.some((l) => l.includes("already picked clean"))).toBe(true);
    advance(s, NOW + OUT + GLEAN_WORK_MS + BACK);
    advance(ctrl, NOW + OUT + GLEAN_WORK_MS + BACK);
    expect(raid().status).toBe("done");
    // Nothing landed: against the control, the only supplies spent
    // were the jump charge.
    expectPurseClose(s.resources.supplies, ctrl.resources.supplies - 200);
    expect(s.resources.embers).toBe(ctrl.resources.embers);
  });
});

describe("husk C — the hold is the limit", () => {
  test("a Scout's free room caps the take; the rest stays in the husk", () => {
    const s = testState();
    const wm = ensureWorldMap(s, NOW);
    const raidId = fieldGlean(s, colonyKey("watchers-beta", "col-husk-3"));
    launchGlean(s, raidId, NOW);
    const raid = () => wm.raids.find((r) => r.id === raidId)!;
    advance(s, NOW + OUT);
    expect(raid().status).toBe("working");
    advance(s, NOW + OUT + GLEAN_WORK_MS);
    // Scout: loot cap 1,000 − troop capacity 200 = 800 free.
    expect(raid().lootTaken?.supplies).toBe(800);
    expect(raid().gleanReceipt?.leftBehind).toBe(4200);
    const husk = wm.known[colonyKey("watchers-beta", "col-husk-3")];
    expect(husk.loot?.supplies).toBe(4200);
    expect(husk.lootObserved?.supplies).toBe(4200);
    expect(husk.status).toBe("abandoned"); // not emptied — no flip
    expect(s.log.some((l) => l.includes("wouldn't fit in the hold"))).toBe(true);
  });
});

describe("gleanTakeFor — the take itself", () => {
  test("ledger order, capped by room, never negative", () => {
    const truth = loot({ supplies: 100, embers: 50, fuel: 25 });
    expect(gleanTakeFor(truth, 120)).toEqual(loot({ supplies: 100, embers: 20 }));
    expect(gleanTakeFor(truth, 10_000)).toEqual(truth);
    expect(gleanTakeFor(truth, 0)).toEqual(loot({}));
  });
});
