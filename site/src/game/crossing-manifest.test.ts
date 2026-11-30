// CROSSING MANIFEST — pins for the what's-aboard read (owner-live,
// Nov 14 2026: "What the hell am I taking?"). The manifest reads the
// SAME state each crossing flies on: the solo kernel carries a man
// and his machines (no troops, no cargo, no charge — said plainly),
// a raid's record is its own manifest, a rally's muster is its.
import { describe, expect, test as it } from "bun:test";
import { blankColony } from "./engine";
import { ensureWorldMap } from "./worldmap";
import { crossingsOf, type CrossingRead } from "./crossings";
import { crossingManifest } from "./crossing-manifest";
import { ensurePersonalShipyard, ensureStarterScout } from "./shipyard";
import { ensureVehicleFits } from "./vehicle-loadouts";
import { RAID_JUMP_FUEL_PER_SHIP, RAID_JUMP_SUPPLIES_PER_SHIP, type RaidParty } from "./raids";
import { WORLD_CONFIG } from "./world-config";
import { planetDefById } from "./system-view";
import type { GameState } from "./types";
import type { Rally } from "./war/rallies";

const T0 = 1_700_000_000_000;
const FOREIGN = "grays-world";
const FOREIGN_NAME = planetDefById(FOREIGN, WORLD_CONFIG.worldId)!.name;

function base(): GameState {
  const st = blankColony(T0);
  st.gameId = "me-colony";
  st.playerName = "Test Colony";
  st.race = "watchers";
  ensureWorldMap(st, T0);
  return st;
}

function raid(partial: Partial<RaidParty>): RaidParty {
  return {
    id: "raid-1",
    leaderId: "me",
    leaderName: "Test Colony",
    inviteCode: "ABC123",
    memberIds: ["me"],
    memberNames: ["Test Colony"],
    shipIds: [],
    shipClasses: [],
    troops: {},
    supplies: 0,
    targetServerId: FOREIGN,
    targetColonyId: "c-9",
    targetOwnerName: "Malice",
    status: "preparing",
    ...partial,
  } as RaidParty;
}

function theCrossing(st: GameState, kind: CrossingRead["kind"]): CrossingRead {
  const out = crossingsOf(st, T0 + 30_000).filter((c) => c.kind === kind);
  expect(out).toHaveLength(1);
  return out[0];
}

describe("crossing manifest — solo", () => {
  it("says the kernel's truth plainly: the named command ship, no troops, no cargo, no charge", () => {
    const st = base();
    const scout = ensureStarterScout(st, T0);
    expect(scout).not.toBeNull();
    st.soloFlight = {
      kind: "out",
      fromWorldId: WORLD_CONFIG.worldId,
      fromWorldName: WORLD_CONFIG.worldName,
      toWorldId: FOREIGN,
      toWorldName: FOREIGN_NAME,
      fromStand: { groundId: "bh-home", groundLabel: "Test Colony", x: 0, z: 0, yaw: 0 },
      departsAt: T0,
      arrivesAt: T0 + 120_000,
    };
    st.vehicleMachines = {
      ship: { groundId: "bh-home", x: 5, z: 5, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
      buggy: { groundId: "bh-home", x: 1, z: 1, heading: 0 },
    };
    const fits = ensureVehicleFits(st);
    fits.ship.rack = [{ type: "pack", id: "thresher", qty: 2 }];

    const facts = crossingManifest(st, theCrossing(st, "solo"))!;
    expect(facts.ship?.name).toBe(scout!.name);
    expect(facts.ship?.classId).toBe("scout");
    expect(facts.noTroops).toBe(true);
    expect(facts.troops).toEqual([]);
    expect(facts.noCargo).toBe(true);
    expect(facts.buggyCrosses).toBe(true);
    expect(facts.rack).toEqual([{ id: "thresher", qty: 2 }]);
    expect(facts.charge).toEqual({ kind: "none" });
  });

  it("a buggy parked on another ground does NOT cross, and a wreck does not fly", () => {
    const st = base();
    st.soloFlight = {
      kind: "out",
      fromWorldId: WORLD_CONFIG.worldId,
      fromWorldName: WORLD_CONFIG.worldName,
      toWorldId: FOREIGN,
      toWorldName: FOREIGN_NAME,
      fromStand: { groundId: "bh-home", groundLabel: "Test Colony", x: 0, z: 0, yaw: 0 },
      departsAt: T0,
      arrivesAt: T0 + 120_000,
    };
    st.vehicleMachines = {
      ship: { groundId: "bh-home", x: 5, z: 5, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
      buggy: { groundId: "elsewhere", x: 1, z: 1, heading: 0 },
    };
    expect(crossingManifest(st, theCrossing(st, "solo"))!.buggyCrosses).toBe(false);
    st.vehicleMachines.buggy = { groundId: "bh-home", x: 1, z: 1, heading: 0, destroyed: true };
    expect(crossingManifest(st, theCrossing(st, "solo"))!.buggyCrosses).toBe(false);
  });

  it("a buggy LOADED ABOARD rides in the manifest — no standing record needed", () => {
    const st = base();
    st.soloFlight = {
      kind: "home",
      fromWorldId: FOREIGN,
      fromWorldName: FOREIGN_NAME,
      toWorldId: WORLD_CONFIG.worldId,
      toWorldName: WORLD_CONFIG.worldName,
      fromStand: { groundId: "xw:grays-world", groundLabel: "Arrival", x: 0, z: 0, yaw: 0 },
      departsAt: T0,
      arrivesAt: T0 + 120_000,
    };
    // The manual load's own shape: the standing record is null and the
    // recovery book carries the aboard snapshot (hull 0.7, say).
    st.vehicleMachines = {
      ship: { groundId: "xw:grays-world", x: 5, z: 5, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
      buggy: null,
    };
    (st as { recovery?: unknown }).recovery = {
      towJobs: [],
      carrier: { targetColonyId: null, requestedAt: 0, arrivesAt: 0 },
      buggyAboardShip: { hull01: 0.7, power: { battery: 1, fuel: 1, active: "fuel" } },
    };
    const facts = crossingManifest(st, theCrossing(st, "solo"))!;
    expect(facts.buggyAboard).toBe(true);
    expect(facts.buggyCrosses).toBe(false);
  });

  it("no aboard snapshot reads buggyAboard false — an absent recovery book degrades, never throws", () => {
    const st = base();
    st.soloFlight = {
      kind: "out",
      fromWorldId: WORLD_CONFIG.worldId,
      fromWorldName: WORLD_CONFIG.worldName,
      toWorldId: FOREIGN,
      toWorldName: FOREIGN_NAME,
      fromStand: { groundId: "bh-home", groundLabel: "Test Colony", x: 0, z: 0, yaw: 0 },
      departsAt: T0,
      arrivesAt: T0 + 120_000,
    };
    st.vehicleMachines = {
      ship: { groundId: "bh-home", x: 5, z: 5, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
      buggy: { groundId: "bh-home", x: 1, z: 1, heading: 0 },
    };
    const facts = crossingManifest(st, theCrossing(st, "solo"))!;
    expect(facts.buggyAboard).toBe(false);
    expect(facts.buggyCrosses).toBe(true);
  });
});

describe("crossing manifest — raid", () => {
  it("reads the raid record itself: ships named, troops summed by type, hold, jump charge", () => {
    const st = base();
    ensurePersonalShipyard(st.worldMap!).ships = [
      { id: "s1", class: "scout", name: "Ashen Eye" },
      { id: "s2", class: "herald", name: "Second Wind" },
    ] as never;
    st.worldMap!.raids = [
      raid({
        status: "in_transit",
        departedAt: T0,
        landsAt: T0 + 300_000,
        shipIds: ["s1", "s2"],
        shipClasses: ["scout", "herald"],
        troops: { me: { longeye: 10, bulwark: 5 }, ally: { longeye: 2 } },
        supplies: 300,
        chipsets: 2,
      }),
    ];
    const facts = crossingManifest(st, theCrossing(st, "raid-out"))!;
    expect(facts.ship).toEqual({ name: "Ashen Eye", classId: "scout" });
    expect(facts.shipCount).toBe(2);
    expect(facts.troops).toEqual([
      { name: "longeye", count: 12, byType: true },
      { name: "bulwark", count: 5, byType: true },
    ]);
    expect(facts.noTroops).toBe(false);
    expect(facts.supplies).toBe(300);
    expect(facts.chipsets).toBe(2);
    expect(facts.noCargo).toBe(false);
    expect(facts.charge).toEqual({
      kind: "raid",
      fuel: 2 * RAID_JUMP_FUEL_PER_SHIP,
      supplies: 2 * RAID_JUMP_SUPPLIES_PER_SHIP,
    });
  });

  it("a gone record reads as no manifest, never a throw", () => {
    const st = base();
    st.worldMap!.raids = [
      raid({ status: "in_transit", departedAt: T0, landsAt: T0 + 300_000, shipIds: ["s1"] }),
    ];
    const c = theCrossing(st, "raid-out");
    st.worldMap!.raids = [];
    expect(crossingManifest(st, c)).toBeNull();
  });
});

describe("crossing manifest — rally", () => {
  it("the muster is the manifest: pledges by colony, his ship, his buggy at the muster ground", () => {
    const st = base();
    ensureStarterScout(st, T0);
    st.vehicleMachines = {
      ship: { groundId: "bh-home", x: 5, z: 5, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
      buggy: { groundId: "bh-home", x: 1, z: 1, heading: 0 },
    };
    const rally = {
      id: "mine",
      callerId: st.gameId,
      name: "Rally mine",
      state: "open",
      pledges: [
        { id: "p1", colonyId: st.gameId, colonyName: "Test Colony", troops: 40, heroes: [], pledgedAt: T0 },
        { id: "p2", colonyId: "ally-1", colonyName: "Ally Hold", troops: 25, heroes: [], pledgedAt: T0 },
      ],
      muster: {
        phase: "transit",
        touchdownAt: T0 + 120_000,
        crossWorld: { worldId: FOREIGN, worldName: FOREIGN_NAME, kind: "blind" },
      },
    } as unknown as Rally;
    st.rallies = { mine: rally };
    const facts = crossingManifest(st, theCrossing(st, "rally"))!;
    expect(facts.troops).toEqual([
      { name: "Test Colony", count: 40, byType: false },
      { name: "Ally Hold", count: 25, byType: false },
    ]);
    expect(facts.noCargo).toBe(true);
    expect(facts.buggyCrosses).toBe(true);
    expect(facts.charge).toEqual({ kind: "none" });
    expect(facts.ship?.classId).toBe("scout");
  });
});
