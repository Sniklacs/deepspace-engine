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
  callTow,
  carrierLoadBuggy,
  carrierUnloadBuggy,
  ensureRecovery,
  refreshRecovery,
  recoveryStatus,
  snatchGroundCrate,
  spillBuggyCargo,
  CARRIER_MIN_FLIGHT_MS,
  EXTRACTION_ETA_MS,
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
