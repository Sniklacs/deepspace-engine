// RECOVERY — the carrier, the tow, extraction + the spill, the
// snatch, and the keeper's fuel rounds (game/recovery.ts +
// keeperFuel in vehicle-loadouts.ts). Pins the doctrine: the ship
// comes TO him; a wreck is towed home still a wreck; only CARGO
// spills (the Loot Rule); a ground crate is taken only standing
// over it; the keeper loads tanks on the refuel judge's one ledger.
import { describe, expect, test } from "bun:test";
import {
  beginExtraction,
  callCarrier,
  callRefuel,
  callTow,
  carrierLoadBuggy,
  carrierUnloadBuggy,
  ensureRecovery,
  refreshRecovery,
  recoveryStatus,
  snatchGroundCrate,
  spillBuggyCargo,
  CARRIER_MIN_FLIGHT_MS,
  COLONY_TOW_COST_SUPPLIES,
  EXTRACTION_ETA_MS,
  HOME_PARK_SHIP,
  REFUEL_RUN_COST_SUPPLIES,
  type RecoveryHolder,
} from "./recovery";
import { crateOf, ensureCrates, haulCrate, lockCrate, packCrate, crateManifestFor } from "./crates";
import { recordStand } from "./presence";
import { ensureVehicleMachines } from "./vehicle-persistence";
import { fitOf, keeperFeed, keeperFuel, type BuggyFit } from "./vehicle-loadouts";

const T0 = 1_800_000_000_000;

function holder(over: Partial<RecoveryHolder> = {}): RecoveryHolder {
  return {
    gameId: "g-owner",
    playerName: "Cmdr",
    race: "draconians",
    resources: { supplies: 100, gas: 10, battery: 10, hazmat: 0, mechkit: 0, skmech: 0, armorkit: 0 },
    log: [],
    homeGround: { id: "home-1" },
    ...over,
  } as RecoveryHolder;
}

function parkShip(h: RecoveryHolder, x = 400, z = 400, groundId = "field-1", extra: Record<string, unknown> = {}) {
  const m = ensureVehicleMachines(h);
  m.ship = {
    groundId, x, z, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0,
    power: { battery: 2, fuel: 2, active: "fuel" },
    ...extra,
  } as typeof m.ship;
}

function parkBuggy(h: RecoveryHolder, x = 100, z = 100, groundId = "field-1", extra: Record<string, unknown> = {}) {
  const m = ensureVehicleMachines(h);
  m.buggy = {
    groundId, x, z, heading: 0, hull01: 1, destroyed: false,
    power: { battery: 1, fuel: 1, active: "fuel" },
    ...extra,
  } as typeof m.buggy;
}

describe("THE CARRIER — call the ship", () => {
  test("she comes TO the buggy: a timed transit, then the record lands her near it", () => {
    const h = holder();
    parkShip(h, 400, 400);
    parkBuggy(h, 100, 100);
    const res = callCarrier(h, T0);
    expect(res.ok).toBe(true);
    expect((res.etaMs!) >= (CARRIER_MIN_FLIGHT_MS)).toBe(true);
    // Nothing has moved yet — she is in the air.
    expect(ensureVehicleMachines(h).ship!.x).toBe(400);
    refreshRecovery(h, T0 + res.etaMs!);
    const ship = ensureVehicleMachines(h).ship!;
    expect(ship.groundId).toBe("field-1");
    expect((Math.hypot(ship.x - 100, ship.z - 100)) <= (19)).toBe(true);
    expect(ship.mode).toBe("parked");
    expect(recoveryStatus(h, T0 + res.etaMs!).transit).toBeNull();
  });

  test("OPEN BORDERS: she comes to a buggy two sections out — the landing follows the machine, not the tile", () => {
    const h = holder();
    parkShip(h, -3000, -2000);
    parkBuggy(h, 3000, 500);
    const res = callCarrier(h, T0);
    expect(res.ok).toBe(true);
    refreshRecovery(h, T0 + res.etaMs!);
    const ship = ensureVehicleMachines(h).ship!;
    expect(ship.groundId).toBe("field-1");
    // The old tile clamp would have set her down at x = 340, y = 240 —
    // ~2.7 km from the buggy. She lands beside it, 18 m off, anywhere.
    expect((Math.hypot(ship.x - 3000, ship.z - 500)) <= (19)).toBe(true);
    expect(ship.mode).toBe("parked");
  });

  test("refuses plainly: no ship, a down ship, a dry ship, no field stand", () => {
    const h1 = holder();
    expect(((callCarrier(h1, T0)).error ?? "").includes("No command ship stands")).toBe(true);
    const h2 = holder();
    parkShip(h2, 0, 0, "field-1", { mode: "down", hull01: 0 });
    parkBuggy(h2);
    expect(((callCarrier(h2, T0)).error ?? "").includes("down")).toBe(true);
    const h3 = holder();
    parkShip(h3, 0, 0, "field-1", { power: { battery: 0, fuel: 0, active: "fuel" } });
    parkBuggy(h3);
    expect(((callCarrier(h3, T0)).error ?? "").includes("dry")).toBe(true);
    const h4 = holder();
    parkShip(h4, 0, 0);
    expect(((callCarrier(h4, T0)).error ?? "").includes("Call her from the field")).toBe(true);
  });

  test("answers a second call while rolling with the time left, and a call when she stands by", () => {
    const h = holder();
    parkShip(h, 400, 400);
    parkBuggy(h, 100, 100);
    expect(callCarrier(h, T0).ok).toBe(true);
    expect(((callCarrier(h, T0)).error ?? "").includes("already rolling")).toBe(true);
    const h2 = holder();
    parkShip(h2, 112, 100);
    parkBuggy(h2, 100, 100);
    expect(((callCarrier(h2, T0)).error ?? "").includes("already here")).toBe(true);
  });

  test("with no buggy out, she comes to the commander's stand", () => {
    const h = holder();
    parkShip(h, 0, 0, "field-9");
    recordStand(h, { groundId: "field-9", groundLabel: "The Field", x: 50, z: 60, yaw: 0 }, T0);
    const res = callCarrier(h, T0);
    expect(res.ok).toBe(true);
    refreshRecovery(h, T0 + res.etaMs!);
    const ship = ensureVehicleMachines(h).ship!;
    expect((Math.hypot(ship.x - 50, ship.z - 60)) <= (19)).toBe(true);
  });
});

describe("THE TOW — a wreck comes home", () => {
  test("out, winch, home: the buggy rides aboard mid-transit and lands a wreck by the door", () => {
    const h = holder();
    parkShip(h, 400, 400);
    parkBuggy(h, 100, 100, "field-1", { destroyed: true, hull01: 0 });
    recordStand(h, { groundId: "field-1", groundLabel: "The Field", x: 100, z: 100, yaw: 0 }, T0);
    const res = callTow(h, T0);
    expect(res.ok).toBe(true);
    const st = recoveryStatus(h, T0);
    expect(st.transit!.kind).toBe("tow");
    // At the wreck (arriveAt): the buggy record goes aboard.
    refreshRecovery(h, st.transit!.arriveAt);
    expect(ensureVehicleMachines(h).buggy).toBeNull();
    // Home (settleAt): a wreck by the home door, and the driver's stand came home too.
    refreshRecovery(h, st.transit!.settleAt);
    const buggy = ensureVehicleMachines(h).buggy!;
    expect(buggy.groundId).toBe("home-1");
    expect(buggy.destroyed).toBe(true);
    expect(buggy.hull01).toBe(0);
    expect(h.presence!.stand).toBeNull();
    expect(h.resources.supplies).toBe(100); // the tow's pencil price stands at 0
  });

  test("refuses a healthy buggy — a tow is for a wreck", () => {
    const h = holder();
    parkShip(h);
    parkBuggy(h);
    expect(((callTow(h, T0)).error ?? "").includes("isn't a wreck")).toBe(true);
  });
});

describe("LOAD / UNLOAD — the buggy rides the ship", () => {
  test("loads when the ship stands by, travels as the ship's record moves, unloads whole", () => {
    const h = holder();
    parkShip(h, 110, 100);
    parkBuggy(h, 100, 100, "field-1", { hull01: 0.7, power: { battery: 3, fuel: 2, active: "battery" } });
    expect(carrierLoadBuggy(h, T0).ok).toBe(true);
    expect(ensureVehicleMachines(h).buggy).toBeNull();
    expect(recoveryStatus(h, T0).buggyAboardShip).toBe(true);
    // The ship flies (her record moves, as a session's sync would write it).
    ensureVehicleMachines(h).ship = { ...ensureVehicleMachines(h).ship!, groundId: "field-2", x: -50, z: -50 };
    expect(carrierUnloadBuggy(h, T0).ok).toBe(true);
    const buggy = ensureVehicleMachines(h).buggy!;
    expect(buggy.groundId).toBe("field-2");
    expect(buggy.hull01).toBeCloseTo(0.7);
    expect(buggy.power).toEqual({ battery: 3, fuel: 2, active: "battery" });
    expect(buggy.destroyed).toBe(false);
  });

  test("a wreck doesn't drive aboard, and distance refuses with the count", () => {
    const h = holder();
    parkShip(h, 110, 100);
    parkBuggy(h, 100, 100, "field-1", { destroyed: true, hull01: 0 });
    expect(((carrierLoadBuggy(h, T0)).error ?? "").includes("Call the tow")).toBe(true);
    const h2 = holder();
    parkShip(h2, 300, 100);
    parkBuggy(h2, 100, 100);
    expect(((carrierLoadBuggy(h2, T0)).error ?? "").includes("Too far to load")).toBe(true);
    const h3 = holder();
    parkShip(h3, 110, 100, "other-ground");
    parkBuggy(h3, 100, 100);
    expect(((carrierLoadBuggy(h3, T0)).error ?? "").includes("call her to you first")).toBe(true);
  });
});

/** Stand up a fall: his buggy at the fall ground, rack loaded with a
 *  pack, loose goods, and a LOCKED sealed crate; the fit wears a gun
 *  and plating (equipment — must never spill). */
function fallenHolder() {
  const h = holder();
  parkBuggy(h, 100, 100, "field-1");
  parkShip(h, 400, 400, "field-1");
  const fit = fitOf(h, "buggy");
  fit.gunKind = "chaingun";
  fit.tier = 2;
  fit.rack.push({ type: "pack", id: "chaingun", qty: 1 });
  fit.rack.push({ type: "resource", id: "mechkit", qty: 2 });
  const packed = packCrate(h, [{ type: "resource", id: "supplies", qty: 5 }], T0);
  expect(packed.ok).toBe(true);
  expect(lockCrate(h, packed.crate!.id, "4321", T0).ok).toBe(true);
  expect(haulCrate(h, packed.crate!.id, "buggy", T0).ok).toBe(true);
  return { h, sealedId: packed.crate!.id };
}

describe("THE FALL — extraction + the spill", () => {
  test("the rack spills as ground crates; the sealed crate keeps its lock; the fit never spills", () => {
    const { h, sealedId } = fallenHolder();
    const res = beginExtraction(h, { groundId: "field-1", x: 104, z: 98 }, T0);
    expect(res.ok).toBe(true);
    expect(res.etaMs).toBe(EXTRACTION_ETA_MS);
    const rec = ensureRecovery(h);
    expect(rec.extraction!.machineVehicle).toBe("buggy");
    expect(rec.extraction!.spilledCrateIds.length).toBe(2);
    // The rack is empty; the gun and plating stand untouched (LOOT RULE).
    const fit = fitOf(h, "buggy");
    expect(fit.rack.length).toBe(0);
    expect(fit.gunKind).toBe("chaingun");
    expect(fit.tier).toBe(2);
    // The sealed crate lies on the ground, still locked, still blind to a stranger.
    const sealed = crateOf(h, sealedId)!;
    expect(sealed.location).toBe("ground");
    expect(sealed.lock).not.toBeNull();
    expect(sealed.ground!.groundId).toBe("field-1");
    const stranger = holder({ gameId: "g-stranger" });
    stranger.crates = [sealed];
    expect(crateManifestFor(stranger, sealed)).toBeNull();
    // The loose crate carries the pack + the goods, lockless.
    const loose = ensureCrates(h).find((c) => c.id !== sealedId && c.location === "ground")!;
    expect(loose.lock).toBeNull();
    expect(loose.contents).toEqual([
      { type: "pack", id: "chaingun", qty: 1 },
      { type: "resource", id: "mechkit", qty: 2 },
    ]);
    // His stand cleared with the fall.
    expect(h.presence?.stand ?? null).toBeNull();
  });

  test("extraction brings the machine home on settle; a second fall report changes nothing", () => {
    const { h } = fallenHolder();
    beginExtraction(h, { groundId: "field-1", x: 104, z: 98 }, T0);
    const cratesBefore = ensureCrates(h).length;
    const again = beginExtraction(h, { groundId: "field-1", x: 104, z: 98 }, T0 + 1000);
    expect(again.ok).toBe(true);
    expect(ensureCrates(h).length).toBe(cratesBefore);
    refreshRecovery(h, T0 + EXTRACTION_ETA_MS);
    expect(ensureRecovery(h).extraction).toBeNull();
    const buggy = ensureVehicleMachines(h).buggy!;
    expect(buggy.groundId).toBe("home-1");
  });

  test("a fall with no machine near dispatches without a spill", () => {
    const h = holder();
    parkBuggy(h, 100, 100, "other-ground");
    const res = beginExtraction(h, { groundId: "field-1", x: 0, z: 0 }, T0);
    expect(res.ok).toBe(true);
    expect(ensureRecovery(h).extraction!.machineVehicle).toBeNull();
    expect(ensureCrates(h).length).toBe(0);
  });

  test("spillBuggyCargo on an empty rack mints nothing", () => {
    const h = holder();
    expect(spillBuggyCargo(h, { groundId: "field-1", x: 0, z: 0 }, T0)).toEqual([]);
  });
});

describe("THE SNATCH — a ground crate changes hands", () => {
  test("standing over it, a stranger hauls it: custody and the rack move together", () => {
    const { h: owner } = fallenHolder();
    beginExtraction(owner, { groundId: "field-1", x: 104, z: 98 }, T0);
    const loose = ensureCrates(owner).find((c) => c.location === "ground" && !c.lock)!;
    const taker = holder({ gameId: "g-taker", playerName: "Taker" });
    recordStand(taker, { groundId: "field-1", groundLabel: "The Field", x: loose.ground!.x, z: loose.ground!.z, yaw: 0 }, T0);
    const res = snatchGroundCrate(owner, taker, loose.id, { kind: "haul", vehicle: "buggy" }, T0);
    expect(res.ok).toBe(true);
    expect(crateOf(owner, loose.id)).toBeNull();
    const held = crateOf(taker, loose.id)!;
    expect(held.location).toBe("rack-buggy");
    expect(held.ownerId).toBe("g-owner"); // his crate still — the lock law keeps the name
    expect(fitOf(taker, "buggy").rack).toEqual([{ type: "crate", id: loose.id, qty: 1 }]);
    expect((owner.log ?? []).join(" ").includes("taken")).toBe(true);
  });

  test("out of reach refuses — another ground, or too far, or no stand at all", () => {
    const { h: owner } = fallenHolder();
    beginExtraction(owner, { groundId: "field-1", x: 104, z: 98 }, T0);
    const loose = ensureCrates(owner).find((c) => c.location === "ground" && !c.lock)!;
    const far = holder({ gameId: "g-far" });
    recordStand(far, { groundId: "field-1", groundLabel: "The Field", x: loose.ground!.x + 100, z: loose.ground!.z, yaw: 0 }, T0);
    expect(((snatchGroundCrate(owner, far, loose.id, { kind: "open" }, T0)).error ?? "").includes("standing over it")).toBe(true);
    const elsewhere = holder({ gameId: "g-else" });
    recordStand(elsewhere, { groundId: "field-2", groundLabel: "Elsewhere", x: loose.ground!.x, z: loose.ground!.z, yaw: 0 }, T0);
    expect(((snatchGroundCrate(owner, elsewhere, loose.id, { kind: "open" }, T0)).error ?? "").includes("standing over it")).toBe(true);
    const noStand = holder({ gameId: "g-none" });
    expect(((snatchGroundCrate(owner, noStand, loose.id, { kind: "open" }, T0)).error ?? "").includes("standing over it")).toBe(true);
    // Nothing moved on any refusal.
    expect(crateOf(owner, loose.id)).not.toBeNull();
  });

  test("a locked stranger's crate refuses an open and names its doors — custody follows the finder", () => {
    const { h: owner, sealedId } = fallenHolder();
    beginExtraction(owner, { groundId: "field-1", x: 104, z: 98 }, T0);
    const sealed = crateOf(owner, sealedId)!;
    const taker = holder({ gameId: "g-taker" });
    recordStand(taker, { groundId: "field-1", groundLabel: "The Field", x: sealed.ground!.x, z: sealed.ground!.z, yaw: 0 }, T0);
    const res = snatchGroundCrate(owner, taker, sealedId, { kind: "open" }, T0);
    expect(res.ok).toBe(false);
    expect((res.error ?? "").includes("Locked")).toBe(true);
    // The crate now lives in the finder's record, on the ground —
    // his hack/vault doors read it from here (the spy build's shape).
    const held = crateOf(taker, sealedId)!;
    expect(held.location).toBe("ground");
    expect(crateManifestFor(taker, held)).toBeNull();
  });

  test("the owner recovers his own spill through the same door, no stand required", () => {
    const { h: owner } = fallenHolder();
    beginExtraction(owner, { groundId: "field-1", x: 104, z: 98 }, T0);
    const loose = ensureCrates(owner).find((c) => c.location === "ground" && !c.lock)!;
    const res = snatchGroundCrate(owner, owner, loose.id, { kind: "haul", vehicle: "ship" }, T0);
    expect(res.ok).toBe(true);
    expect(crateOf(owner, loose.id)!.location).toBe("rack-ship");
  });
});

describe("KEEPER AUTO-LOAD — the tanks ride his rounds", () => {
  function crewed(): RecoveryHolder {
    const h = holder();
    (h as { leaders?: { id: string }[] }).leaders = [{ id: "hero-1" }];
    return h;
  }

  test("the keeper tops a standing machine's tanks from stores — one ledger, logged as fuel", () => {
    const h = crewed();
    (fitOf(h, "buggy") as BuggyFit).driverId = "hero-1";
    parkBuggy(h, 10, 10, "home-1", { power: { battery: 0, fuel: 1, active: "fuel" } });
    const res = keeperFuel(h, "buggy", T0);
    expect(res.stage).toBe("loaded");
    if (res.stage === "loaded") {
      expect(res.moved).toEqual({ battery: 4, fuel: 3 });
    }
    expect(h.resources.gas).toBe(7);
    expect(h.resources.battery).toBe(6);
    const log = h.vehicleFits!.keeperLog;
    expect(log.length).toBe(1);
    expect(log[0].stage).toBe("fuel");
    // Second round: tanks full, nothing moves, nothing logs.
    expect(keeperFuel(h, "buggy", T0).stage).toBe("full");
    expect(h.vehicleFits!.keeperLog.length).toBe(1);
  });

  test("no keeper, no service; no standing record, nothing to load", () => {
    const h = crewed();
    parkBuggy(h, 10, 10, "home-1", { power: { battery: 0, fuel: 0, active: "fuel" } });
    expect(keeperFuel(h, "buggy", T0).stage).toBe("no-keeper");
    expect(h.resources.gas).toBe(10);
    const h2 = crewed();
    (fitOf(h2, "buggy") as BuggyFit).driverId = "hero-1";
    expect(keeperFuel(h2, "buggy", T0).stage).toBe("no-record");
  });
});

describe("KEEPER FEED — the gun's load rides his rounds (camera build, Nov 9 2026)", () => {
  function crewed(): RecoveryHolder {
    const h = holder();
    (h as { leaders?: { id: string }[] }).leaders = [{ id: "hero-1" }];
    return h;
  }

  test("the keeper tops her feed from the colony stores — debited, capped, logged as feed", () => {
    const h = crewed();
    (fitOf(h, "buggy") as BuggyFit).driverId = "hero-1";
    parkBuggy(h, 10, 10, "home-1", { feed: 200 });
    const res = keeperFeed(h, "buggy", T0);
    expect(res.stage).toBe("loaded");
    if (res.stage === "loaded") expect(res.moved).toBe(50); // to the 250 cap
    expect(h.resources.supplies).toBe(50); // the stores paid (holder fields 100)
    const rec = ensureVehicleMachines(h).buggy!;
    expect(rec.feed).toBe(250);
    const log = h.vehicleFits!.keeperLog;
    expect(log.length).toBe(1);
    expect(log[0].stage).toBe("feed");
    // Second round: full — nothing moves, nothing logs.
    expect(keeperFeed(h, "buggy", T0).stage).toBe("full");
    expect(h.vehicleFits!.keeperLog.length).toBe(1);
  });

  test("empty stores → no-stores, her feed untouched; no keeper → no service", () => {
    const h = crewed();
    (fitOf(h, "buggy") as BuggyFit).driverId = "hero-1";
    h.resources.supplies = 0;
    parkBuggy(h, 10, 10, "home-1", { feed: 10 });
    expect(keeperFeed(h, "buggy", T0).stage).toBe("no-stores");
    expect(ensureVehicleMachines(h).buggy!.feed).toBe(10);
    const h2 = crewed();
    parkBuggy(h2, 10, 10, "home-1", { feed: 10 });
    expect(keeperFeed(h2, "buggy", T0).stage).toBe("no-keeper");
  });

  test("a pre-feed record is already at her factory load — the round is a full", () => {
    const h = crewed();
    (fitOf(h, "buggy") as BuggyFit).driverId = "hero-1";
    parkBuggy(h, 10, 10, "home-1", {}); // no feed block: factory load aboard
    expect(keeperFeed(h, "buggy", T0).stage).toBe("full");
    expect(h.resources.supplies).toBe(100);
  });
});

describe("the record tolerates ruin", () => {
  test("a corrupt recovery block sanitizes to empty, never throws", () => {
    const h = holder({ recovery: { transit: { kind: "nope" }, extraction: 42, buggyAboardShip: "x" } as unknown as RecoveryHolder["recovery"] });
    const rec = ensureRecovery(h);
    expect(rec.transit).toBeNull();
    expect(rec.extraction).toBeNull();
    expect(rec.buggyAboardShip).toBeNull();
    expect(recoveryStatus(h, T0).groundCrates).toBe(0);
  });
});

describe("STRANDED-RECOVERY — the refuel run and the ship's own tow (Nov 22 2026)", () => {
  const DRY = { battery: 0, fuel: 0, active: "fuel" as const };
  const roster = (h: RecoveryHolder, ships: unknown[]) => {
    (h as unknown as { worldMap: unknown }).worldMap = { shipyard: { ships } };
  };
  const SCOUT = { id: "c1", class: "scout", name: "Ashen Eye", status: "ready" };
  const TENDER = { id: "t1", class: "tender", name: "Ashen Tender", status: "ready" };

  test("his own Tender answers the refuel call — stores ride out, her tanks land full, supplies untouched", () => {
    const h = holder();
    parkShip(h, 2100, 2225, "home-1", { power: { ...DRY } });
    roster(h, [SCOUT, TENDER]);
    const r = callRefuel(h, "ship", T0);
    expect(r.ok).toBe(true);
    const st = recoveryStatus(h, T0);
    expect(st.transit?.kind).toBe("refuel");
    expect(st.transit?.answerer).toBe("tender");
    expect(st.transit?.answererName).toBe("Ashen Tender");
    expect(h.resources.gas).toBe(2); // 10 in store − 8 of room, carried out at dispatch
    expect(h.resources.battery).toBe(2);
    expect(h.resources.supplies).toBe(100); // his own logistics flies on the stores, not supplies
    refreshRecovery(h, (st.transit?.settleAt ?? 0) + 1);
    const ship = ensureVehicleMachines(h).ship!;
    expect(ship.power?.fuel).toBe(8);
    expect(ship.power?.battery).toBe(8);
    expect(h.log!.at(0)).toContain("Ashen Tender answers the refuel call");
    expect(h.log!.at(0)).toContain("8 fuel packs and 8 battery cells");
    expect(h.log!.at(0)).toContain("She can fly.");
  });

  test("Hans's shape: the stranded ship IS his only hull, a Tender — the colony's logistics answers with its own stock", () => {
    const h = holder({ resources: { supplies: 500000, gas: 0, battery: 0, hazmat: 0, mechkit: 0, skmech: 0, armorkit: 0 } });
    parkShip(h, 2100, 2225, "home-1", { power: { ...DRY } });
    roster(h, [TENDER]); // she is ships[0] — the standing hull herself, never her own answerer
    const r = callRefuel(h, "ship", T0);
    expect(r.ok).toBe(true);
    const st = recoveryStatus(h, T0);
    expect(st.transit?.answerer).toBe("colony");
    expect(h.resources.supplies).toBe(500000 - REFUEL_RUN_COST_SUPPLIES);
    refreshRecovery(h, (st.transit?.settleAt ?? 0) + 1);
    const ship = ensureVehicleMachines(h).ship!;
    expect(ship.power?.fuel).toBe(8); // the colony carries its own stock — bare stores don't starve the run
    expect(ship.power?.battery).toBe(8);
    expect(h.log!.at(0)).toContain("The colony's logistics answers the refuel call");
  });

  test("stores bare with a ready Tender: the colony's run answers instead of a dead end", () => {
    const h = holder({ resources: { supplies: 100, gas: 0, battery: 0, hazmat: 0, mechkit: 0, skmech: 0, armorkit: 0 } });
    parkShip(h, 2100, 2225, "home-1", { power: { ...DRY } });
    roster(h, [SCOUT, TENDER]);
    const r = callRefuel(h, "ship", T0);
    expect(r.ok).toBe(true);
    expect(recoveryStatus(h, T0).transit?.answerer).toBe("colony");
    expect(h.resources.supplies).toBe(100 - REFUEL_RUN_COST_SUPPLIES);
  });

  test("nobody can pay: the verb stands and speaks the true gate with the price and the fix", () => {
    const h = holder({ resources: { supplies: 10, gas: 0, battery: 0, hazmat: 0, mechkit: 0, skmech: 0, armorkit: 0 } });
    parkShip(h, 2100, 2225, "home-1", { power: { ...DRY } });
    roster(h, [TENDER]);
    const r = callRefuel(h, "ship", T0);
    expect(r.ok).toBe(false);
    expect(r.error).toContain(`${REFUEL_RUN_COST_SUPPLIES} supplies`);
    expect(r.error).toContain("stores hold 10");
    expect(r.error).toContain("Trading Post");
    expect(recoveryStatus(h, T0).transit).toBeNull();
    expect(h.resources.supplies).toBe(10); // a refused call spends nothing
  });

  test("a wreck takes no fuel: the refuel call names the tow", () => {
    const h = holder();
    parkShip(h, 2100, 2225, "home-1", { mode: "down", power: { ...DRY } });
    const r = callRefuel(h, "ship", T0);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("down — a wreck");
    expect(r.error).toContain("call the tow");
  });

  test("full tanks: the call speaks the truth — she can fly", () => {
    const h = holder();
    parkShip(h, 2100, 2225, "home-1", { power: { battery: 8, fuel: 8, active: "fuel" } });
    const r = callRefuel(h, "ship", T0);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("already full");
    expect(r.error).toContain("Take her up");
  });

  test("the buggy's refuel: his command ship flies out, fills her, and sets down beside her", () => {
    const h = holder();
    parkShip(h, -15, 131, "home-1", { power: { battery: 2, fuel: 2, active: "fuel" } });
    parkBuggy(h, 900, 900, "home-1", { power: { battery: 0, fuel: 0, active: "fuel" } });
    roster(h, [SCOUT]);
    const r = callRefuel(h, "buggy", T0);
    expect(r.ok).toBe(true);
    const st = recoveryStatus(h, T0);
    expect(st.transit?.answerer).toBe("own");
    refreshRecovery(h, (st.transit?.settleAt ?? 0) + 1);
    const m = ensureVehicleMachines(h);
    expect(m.buggy!.power?.fuel).toBe(4);
    expect(m.buggy!.power?.battery).toBe(4);
    expect(Math.hypot(m.ship!.x - 900, m.ship!.z - 900)).toBeLessThan(30); // she set down beside the buggy
    expect(h.log!.at(0)).toContain("answers the refuel call");
  });

  test("the ship's tow takes an INTACT dry ship home — 'not a wreck' is never a refusal", () => {
    const h = holder();
    parkShip(h, 2100, 2225, "home-1", { power: { ...DRY } });
    roster(h, [TENDER]);
    const r = callTow(h, T0, "ship");
    expect(r.ok).toBe(true);
    const st = recoveryStatus(h, T0);
    expect(st.transit?.kind).toBe("tow");
    expect(st.transit?.targetVehicle).toBe("ship");
    expect(st.transit?.answerer).toBe("colony");
    expect(h.resources.supplies).toBe(100 - COLONY_TOW_COST_SUPPLIES);
    refreshRecovery(h, st.transit!.arriveAt + 1);
    expect(ensureVehicleMachines(h).ship).toBeNull(); // she rides under tow
    refreshRecovery(h, st.transit!.settleAt + 1);
    const ship = ensureVehicleMachines(h).ship!;
    expect(ship.x).toBe(HOME_PARK_SHIP.x);
    expect(ship.z).toBe(HOME_PARK_SHIP.z);
    expect(ship.mode).toBe("parked"); // intact stays intact
    expect(ship.power?.fuel).toBe(0); // a tow moves her; it does not fuel her
    expect(h.log!.at(0)).toContain("tow is home");
  });

  test("a berthed Tender hauls the ship home free — his logistics does her designed work", () => {
    const h = holder();
    parkShip(h, 2100, 2225, "home-1", { power: { ...DRY } });
    roster(h, [SCOUT, TENDER]);
    const r = callTow(h, T0, "ship");
    expect(r.ok).toBe(true);
    expect(recoveryStatus(h, T0).transit?.answerer).toBe("tender");
    expect(h.resources.supplies).toBe(100);
  });

  test("the tow fetches a DOWN ship home too — she lands still down", () => {
    const h = holder();
    parkShip(h, 2100, 2225, "home-1", { mode: "down", power: { ...DRY } });
    roster(h, [TENDER]);
    const r = callTow(h, T0, "ship");
    expect(r.ok).toBe(true);
    const st = recoveryStatus(h, T0);
    refreshRecovery(h, st.transit!.settleAt + 1);
    const ship = ensureVehicleMachines(h).ship!;
    expect(ship.x).toBe(HOME_PARK_SHIP.x);
    expect(ship.mode).toBe("down");
    expect(h.log!.at(0)).toContain("tow is home");
    expect(h.log!.at(0)).toContain("wreck stands by the door");
  });

  test("a ship that can fly is refused the tow — with the way home named", () => {
    const h = holder();
    parkShip(h, 2100, 2225, "home-1", { power: { battery: 2, fuel: 2, active: "fuel" } });
    const r = callTow(h, T0, "ship");
    expect(r.ok).toBe(false);
    expect(r.error).toContain("She can fly");
    expect(r.error).toContain("call a refuel ship");
  });

  test("the colony's tow gate speaks its price when the stores can't pay", () => {
    const h = holder({ resources: { supplies: 30, gas: 10, battery: 10, hazmat: 0, mechkit: 0, skmech: 0, armorkit: 0 } });
    parkShip(h, 2100, 2225, "home-1", { power: { ...DRY } });
    roster(h, [TENDER]);
    const r = callTow(h, T0, "ship");
    expect(r.ok).toBe(false);
    expect(r.error).toContain(`${COLONY_TOW_COST_SUPPLIES} supplies`);
    expect(r.error).toContain("stores hold 30");
    expect(h.resources.supplies).toBe(30);
  });

  test("the buggy tow: his ship dry in the field, the colony answers — the old circular refusal is gone", () => {
    const h = holder();
    parkShip(h, -15, 131, "home-1", { power: { ...DRY } }); // dry where she stands
    parkBuggy(h, 900, 900, "home-1", { destroyed: true, power: { battery: 0, fuel: 0, active: "fuel" } });
    const r = callTow(h, T0);
    expect(r.ok).toBe(true);
    const st = recoveryStatus(h, T0);
    expect(st.transit?.answerer).toBe("colony");
    expect(h.resources.supplies).toBe(100 - COLONY_TOW_COST_SUPPLIES);
    refreshRecovery(h, st.transit!.settleAt + 1);
    const buggy = ensureVehicleMachines(h).buggy!;
    expect(buggy.groundId).toBe("home-1");
    expect(buggy.destroyed).toBe(true); // home, still a wreck
    expect(h.log!.at(0)).toContain("The colony's tow is home");
  });

  test("the buggy tow's colony gate: short stores speak the price, nothing is spent", () => {
    const h = holder({ resources: { supplies: 5, gas: 10, battery: 10, hazmat: 0, mechkit: 0, skmech: 0, armorkit: 0 } });
    parkShip(h, -15, 131, "home-1", { power: { ...DRY } });
    parkBuggy(h, 900, 900, "home-1", { destroyed: true, power: { battery: 0, fuel: 0, active: "fuel" } });
    const r = callTow(h, T0);
    expect(r.ok).toBe(false);
    expect(r.error).not.toContain("Load her tanks first");
    expect(r.error).toContain(`${COLONY_TOW_COST_SUPPLIES} supplies`);
    expect(h.resources.supplies).toBe(5);
  });

  test("the buggy tow refuses a wreck already home — no double charge", () => {
    const h = holder();
    parkShip(h, -15, 131, "home-1", { power: { ...DRY } }); // dry where she stands
    parkBuggy(h, 900, 900, "home-1", { destroyed: true, power: { battery: 0, fuel: 0, active: "fuel" } });
    const r1 = callTow(h, T0);
    expect(r1.ok).toBe(true); // the colony answers (40 supplies)
    const st = recoveryStatus(h, T0);
    refreshRecovery(h, st.transit!.settleAt + 1);
    const buggy = ensureVehicleMachines(h).buggy!;
    expect(Math.hypot(buggy.x - 0, buggy.z - 125)).toBeLessThan(10); // home by the door
    const before = h.resources.supplies;
    const r2 = callTow(h, T0 + 60_000);
    expect(r2.ok).toBe(false);
    expect(r2.error).toContain("already stands by the door");
    expect(h.resources.supplies).toBe(before); // nothing spent on the refusal
    expect(recoveryStatus(h, T0 + 60_000).transit).toBeNull();
  });

  test("one run at a time: a rolling refuel run refuses a second call in plain words", () => {
    const h = holder();
    parkShip(h, 2100, 2225, "home-1", { power: { ...DRY } });
    roster(h, [TENDER]);
    expect(callRefuel(h, "ship", T0).ok).toBe(true);
    const r2 = callTow(h, T0, "ship");
    expect(r2.ok).toBe(false);
    expect(r2.error).toContain("already rolling");
  });
});
