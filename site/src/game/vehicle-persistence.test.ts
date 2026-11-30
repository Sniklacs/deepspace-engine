// vehicle-persistence.test.ts — the parked-machine record's pins
// (Nov 6 2026): what this build promises, proven at the module seam —
//   · a save → load round-trip preserves the machines: position,
//     heading, the fit they wear (gun / plating / rack, read through
//     the joinery's own spawn composition), the keeper's readiness
//     read, the ship's pilot seat and her hull AS LEFT;
//   · an old save (no vehicleMachines block) loads clean — machines
//     simply have no record, the door park behaves as it always did;
//   · a corrupt block degrades to no record, never a throw;
//   · the mid-flight rule: a ship saved flying/landing restores
//     PARKED; a ship saved down restores down, hull spent;
//   · hull honesty: a reload never heals damage, and plate stripped
//     at the desk caps a restored hull at the new whole.
// The live road (fit in the field → park far → reload → she stands
// there wearing it) is proven by flow-check/vehicle-persistence-drive.mjs.
import { describe, expect, test } from "bun:test";
import {
  applyBuggyFit,
  applyShipFit,
  applyVehicleFit,
  dailyRackReport,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import { buggyBlockedAt, clearBuggySpot, createBuggy, stepBuggy, type BuggyState } from "./ground/vehicles";
import type { GroundBox } from "./ground/ground-model";
import { createShip, shipHullMax, type ShipState } from "./ground/ship-flight";
import {
  applyShipRecord,
  buggyFromRecord,
  emptyVehicleMachines,
  ensureVehicleMachines,
  savedBuggyFor,
  savedShipFor,
  sanitizeVehicleMachines,
  storeVehicleMachines,
  vehicleMachinesOf,
  type VehicleMachinesHolder,
} from "./vehicle-persistence";

const GROUND = "home-ground-1";
const BASE = { atBase: true } as const;

function makeHolder(over: Partial<VehicleFitHolder> = {}): VehicleFitHolder {
  return {
    resources: { hazmat: 4, mechkit: 2, skmech: 1, armorkit: 6, supplies: 500 },
    turretPacks: { packs: { "thunder-turret": 1, trebuchet: 1 }, building: [], fielded: [] },
    leaders: [
      { id: "leader-eng", specialty: "engineer" },
      { id: "leader-tac", specialty: "tactician" },
    ],
    earnedHeroes: [{ id: "hero-1" }, { id: "hero-2" }],
    prologue: { heroes: [{ id: "hero-1" }, { id: "hero-2" }] },
    ...over,
  };
}

/** A colony whose machines are fitted: thunder on the buggy's cage,
 *  tier-2 plate, a loaded rack, the engineer driving (her keeper);
 *  tier-2 hull on the ship and hero-2 in her seat. */
function fittedHolder(): VehicleFitHolder {
  const h = makeHolder();
  const must = (r: { ok: boolean; error?: string }) => { if (!r.ok) throw new Error(r.error ?? "fit refused"); };
  must(applyVehicleFit(h, "buggy", { type: "seat", heroId: "leader-eng" }, BASE));
  must(applyVehicleFit(h, "buggy", { type: "load-rack", item: { type: "pack", id: "thunder-turret" }, qty: 1 }, BASE));
  must(applyVehicleFit(h, "buggy", { type: "load-rack", item: { type: "resource", id: "skmech" }, qty: 1 }, BASE));
  must(applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, BASE));
  must(applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 2 }, BASE));
  must(applyVehicleFit(h, "ship", { type: "seat", heroId: "hero-2" }, BASE));
  must(applyVehicleFit(h, "ship", { type: "fit-plating", tier: 2 }, BASE));
  return h;
}

/** The scene's exact spawn composition (GroundView): restore from
 *  the record, dress from the fit, settle the ship's record last. */
function spawnFrom(holder: VehicleFitHolder & VehicleMachinesHolder, groundId: string): { buggy: BuggyState; ship: ShipState } {
  const bRec = savedBuggyFor(holder.vehicleMachines, groundId);
  const buggy = bRec ? buggyFromRecord(bRec) : createBuggy(6, 6, 0);
  applyBuggyFit(buggy, holder);
  const sRec = savedShipFor(holder.vehicleMachines, groundId);
  const ship = createShip(sRec ? sRec.x : -9, sRec ? sRec.z : 6, sRec ? sRec.heading : 0, sRec?.pilotHeroId ?? "pilot");
  applyShipFit(ship, holder);
  if (sRec) applyShipRecord(ship, sRec);
  return { buggy, ship };
}

describe("the round-trip: park them, save, load — they stand as left", () => {
  test("position, fit, rack, keeper read and pilot seat survive", () => {
    const holder = fittedHolder();
    // The machines as the scene holds them: driven/fitted, then parked.
    const buggy = createBuggy(120.5, -64.25, 1.1);
    applyBuggyFit(buggy, holder);
    const ship = createShip(-40, 88.5, -0.7, "pilot");
    applyShipFit(ship, holder);
    ship.hull01 = 1.4; // she took fire on a fitted tier-2 hull (whole 2.0)
    ship.airMinutes = 3.25;

    const readinessBefore = dailyRackReport(holder);

    // The save: the record the view syncs, through JSON (the save
    // file's own road), into a fresh colony holder.
    const saved = JSON.parse(JSON.stringify(vehicleMachinesOf(buggy, ship, GROUND)));
    const loaded = fittedHolder() as VehicleFitHolder & VehicleMachinesHolder;
    storeVehicleMachines(loaded, saved);

    const after = spawnFrom(loaded, GROUND);
    // Position + heading, exact.
    expect(after.buggy.x).toBe(120.5);
    expect(after.buggy.z).toBe(-64.25);
    expect(after.buggy.heading).toBe(1.1);
    expect(after.ship.x).toBe(-40);
    expect(after.ship.z).toBe(88.5);
    expect(after.ship.heading).toBe(-0.7);
    // The fit they wear: the judge reads, not the paint.
    expect(after.buggy.mountKind).toBe("thunder-turret");
    expect(after.buggy.platingTier).toBe(2);
    expect(after.buggy.carriedKind).toBe("thunder-turret"); // rack head, from the fit
    expect(after.ship.hullTier).toBe(2);
    expect(shipHullMax(after.ship)).toBe(2);
    // The seat: the fit's pilot flies her after the reload.
    expect(after.ship.pilotHeroId).toBe("hero-2");
    // The hull AS LEFT — damage survives the reload, unhealed.
    expect(after.ship.hull01).toBe(1.4);
    expect(after.ship.airMinutes).toBe(3.25);
    expect(after.ship.mode).toBe("parked");
    // The keeper's daily read is the same on both sides of the save.
    expect(dailyRackReport(loaded)).toEqual(readinessBefore);
  });

  test("a different ground never inherits the machines", () => {
    const holder = fittedHolder() as VehicleFitHolder & VehicleMachinesHolder;
    storeVehicleMachines(holder, vehicleMachinesOf(createBuggy(50, 50, 0), createShip(9, 9, 0, "p"), GROUND));
    expect(savedBuggyFor(holder.vehicleMachines, "some-other-ground")).toBeNull();
    expect(savedShipFor(holder.vehicleMachines, "some-other-ground")).toBeNull();
    const { buggy } = spawnFrom(holder, "some-other-ground");
    expect(buggy.x).toBe(6); // the door park fallback the helper composes
  });
});

describe("old saves and corrupt blocks degrade, never fail", () => {
  test("a pre-build save (no block) ensures to an empty record", () => {
    const holder: VehicleMachinesHolder = {};
    const m = ensureVehicleMachines(holder);
    expect(m).toEqual(emptyVehicleMachines());
    expect(savedBuggyFor(holder.vehicleMachines, GROUND)).toBeNull();
    expect(savedShipFor(holder.vehicleMachines, GROUND)).toBeNull();
    // ensure is get-or-create with identity (the fits pattern).
    expect(ensureVehicleMachines(holder)).toBe(m);
  });

  test("corrupt shapes sanitize to no record, without throwing", () => {
    const junk: unknown[] = [
      null, undefined, 42, "machines", [], { buggy: "x", ship: 7 },
      { buggy: { groundId: 42, x: 1, z: 2, heading: 0 } },
      { buggy: { groundId: GROUND, x: Number.NaN, z: 2, heading: 0 } },
      { ship: { groundId: GROUND, x: Infinity, z: 0, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 } },
      { ship: { groundId: "", x: 1, z: 1, heading: 0 } },
    ];
    for (const j of junk) {
      const clean = sanitizeVehicleMachines(j);
      expect(clean.buggy).toBeNull();
      expect(clean.ship).toBeNull();
    }
  });

  test("a half-corrupt block keeps the sound half", () => {
    const clean = sanitizeVehicleMachines({
      buggy: { groundId: GROUND, x: 10, z: -10, heading: 0.5 },
      ship: { groundId: GROUND, x: "east", z: 0 },
    });
    expect(clean.buggy?.x).toBe(10);
    expect(clean.ship).toBeNull();
  });
});

describe("the mid-flight rule and hull honesty", () => {
  test("a ship saved flying or landing restores parked on the ground", () => {
    for (const mode of ["flying", "landing"] as const) {
      const ship = createShip(30, 30, 0.3, "hero-1");
      ship.mode = mode;
      ship.altitudeM = 40;
      const rec = vehicleMachinesOf(null, ship, GROUND);
      expect(rec.ship?.mode).toBe("parked");
      const holder = makeHolder() as VehicleFitHolder & VehicleMachinesHolder;
      storeVehicleMachines(holder, rec);
      const { ship: restored } = spawnFrom(holder, GROUND);
      expect(restored.mode).toBe("parked");
      expect(restored.altitudeM).toBe(0);
      expect(restored.x).toBe(30);
    }
  });

  test("a ship saved down restores down, hull spent", () => {
    const ship = createShip(-12, 44, 2.2, "hero-1");
    ship.mode = "down";
    ship.hull01 = 0;
    const holder = fittedHolder() as VehicleFitHolder & VehicleMachinesHolder;
    storeVehicleMachines(holder, vehicleMachinesOf(null, ship, GROUND));
    const { ship: restored } = spawnFrom(holder, GROUND);
    expect(restored.mode).toBe("down");
    expect(restored.hull01).toBe(0);
  });

  test("plate stripped while away caps the restored hull; plate added never heals", () => {
    // Saved at tier-2 whole (2.0) with hull 1.9; the desk strips her
    // to bare (whole 1.0) before the next entry — she restores at 1.0.
    const stripped = fittedHolder();
    const must = (r: { ok: boolean }) => { if (!r.ok) throw new Error("strip refused"); };
    must(applyVehicleFit(stripped, "ship", { type: "fit-plating", tier: 0 }, BASE));
    const h1 = stripped as VehicleFitHolder & VehicleMachinesHolder;
    storeVehicleMachines(h1, {
      buggy: null,
      ship: { groundId: GROUND, x: 0, z: 0, heading: 0, mode: "parked", hull01: 1.9, pilotHeroId: null, airMinutes: 0 },
    });
    expect(spawnFrom(h1, GROUND).ship.hull01).toBe(1);

    // Saved damaged at 0.8; the desk ADDS plate (whole rises to 2.0)
    // — the reload does not heal her: still 0.8.
    const h2 = fittedHolder() as VehicleFitHolder & VehicleMachinesHolder;
    storeVehicleMachines(h2, {
      buggy: null,
      ship: { groundId: GROUND, x: 0, z: 0, heading: 0, mode: "parked", hull01: 0.8, pilotHeroId: null, airMinutes: 0 },
    });
    expect(spawnFrom(h2, GROUND).ship.hull01).toBe(0.8);
  });

  test("positions WRAP-normalize at the world's scale; headings normalize (open borders, Nov 9 2026; the wrap, Nov 10 2026)", () => {
    // The old bound was the tile + margin (340 m): a far-parked machine
    // teleported home on sanitize. Far is lawful — 2,500 m stands
    // verbatim — and a record past the wrap line now normalizes
    // AROUND the world instead of clamping to a rim: the machine
    // loads on the world's other side, where the wrapped position is.
    const far = sanitizeVehicleMachines({
      buggy: { groundId: GROUND, x: 2500, z: -2500, heading: 0 },
      ship: null,
    });
    expect(far.buggy?.x).toBe(2500);
    expect(far.buggy?.z).toBe(-2500);
    const clean = sanitizeVehicleMachines({
      buggy: { groundId: GROUND, x: 9999999, z: -9999999, heading: 7 * Math.PI },
      ship: null,
    });
    // Wrapped into the world's box (span ≈206 km a side) — never the
    // nonsense value, always a lawful stand inside the one world.
    expect(Math.abs(clean.buggy?.x ?? 0)).toBeLessThan(104000);
    expect(Math.abs(clean.buggy?.z ?? 0)).toBeLessThan(104000);
    expect(clean.buggy?.heading).toBeCloseTo(Math.PI, 6);
  });
});

// THE PIN (found by this build's drive, Nov 6 2026): the door park,
// spawn+(6,6) = (6, 128.6), sits inside the command center's
// collision rect (cx 0, cz 130, hw 8, hd 5 — slide padding 1.19 m).
// Each step's candidate comes from the standing position, so no
// sequence of sub-meter steps escapes: the buggy turned in place
// forever while her speed read full pace. clearBuggySpot is the
// cure the spawn/restore paths apply.
describe("the door-park pin and its cure", () => {
  const commandBox = {
    id: "gq-command", kind: "command", cx: 0, cz: 130, hw: 8, hd: 5,
    height: 4.6, tex: "command",
  } as unknown as GroundBox;
  const boxes = [commandBox];

  test("the old door park is inside the pin rect; a buggy there never translates", () => {
    expect(buggyBlockedAt(6, 128.6, boxes)).toBe(true);
    const b = createBuggy(6, 128.6, Math.PI);
    for (let i = 0; i < 80; i++) stepBuggy(b, { throttle: 1, steer: 0 }, 1 / 20, boxes);
    expect(Math.hypot(b.x - 6, b.z - 128.6)).toBeLessThan(0.01);
    expect(Math.abs(b.speed)).toBeGreaterThan(5); // full pace, standing still — the trap
  });

  test("clearBuggySpot moves a pinned park to drivable ground; clear spots are untouched", () => {
    const cleared = clearBuggySpot(6, 128.6, boxes);
    expect(buggyBlockedAt(cleared.x, cleared.z, boxes)).toBe(false);
    expect(clearBuggySpot(0, 0, boxes)).toEqual({ x: 0, z: 0 });
    const b = createBuggy(cleared.x, cleared.z, Math.PI);
    for (let i = 0; i < 80; i++) stepBuggy(b, { throttle: 1, steer: 0 }, 1 / 20, boxes);
    expect(Math.hypot(b.x - cleared.x, b.z - cleared.z)).toBeGreaterThan(5);
  });
});

describe("the gun feed rides the record (camera build, Nov 9 2026)", () => {
  test("spent feed survives the round trip — a reload never refills her gun", () => {
    const buggy = createBuggy(10, 10, 0);
    buggy.feedSupplies = 37;
    const ship = createShip(20, 20, 0, "p");
    ship.feedSupplies = 0; // she shot herself dry
    const saved = JSON.parse(JSON.stringify(vehicleMachinesOf(buggy, ship, GROUND)));
    expect(saved.buggy.feed).toBe(37);
    expect(saved.ship.feed).toBe(0);
    const back = sanitizeVehicleMachines(saved);
    expect(buggyFromRecord(back.buggy!).feedSupplies).toBe(37);
    const s2 = createShip(0, 0, 0, "p");
    applyShipRecord(s2, back.ship!);
    expect(s2.feedSupplies).toBe(0);
  });

  test("a pre-feed record fields at the factory load; a corrupt feed clamps to the cap", () => {
    const clean = sanitizeVehicleMachines({
      buggy: { groundId: GROUND, x: 1, z: 1, heading: 0 },
      ship: { groundId: GROUND, x: 2, z: 2, heading: 0, feed: 99_999 },
    });
    expect(clean.buggy!.feed).toBe(250); // GUN_FEED_FACTORY
    expect(clean.ship!.feed).toBe(250); // GUN_FEED_CAP
  });
});
