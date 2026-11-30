// WEAPONS & ARMOR WAVE — the fitting + judge pins (Nov 22 2026).
// The class gate lands per hull (the scout law is the floor); armor
// kinds fit, ride the live states, and price in the combat doors
// that exist: the machines' points doors and the ground fight's
// turret paths. Standing numbers hold wherever the kind answers
// (plate vs kinetic) or no word is named.

import { describe, expect, test } from "bun:test";
import {
  applyVehicleFit,
  applyBuggyFit,
  applyShipFit,
  fitOf,
  loadRack,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import { createBuggy, buggyTakePointsHit, buggyHullPoints, BUGGY_HP_MAX } from "./ground/vehicles";
import {
  createShip,
  shipTakePointsHit,
  shipHullPoints,
  shipGunProfile,
  SHIP_HP_MAX,
} from "./ground/ship-flight";
import { createFight, flakFire, type FightVehicle } from "./ground/ground-fight";
import type { GroundScene } from "./ground/ground-model";

function makeFitHolder(over: Partial<VehicleFitHolder> = {}): VehicleFitHolder {
  return {
    resources: { hazmat: 4, mechkit: 2, skmech: 1, armorkit: 9, supplies: 500 },
    turretPacks: { packs: { "thunder-turret": 1, "plasma-lance": 1, "rocket-turret": 1, chaingun: 1 }, building: [], fielded: [] },
    leaders: [{ id: "leader-eng", specialty: "engineer" }],
    earnedHeroes: [{ id: "hero-1" }],
    prologue: { heroes: [{ id: "hero-1" }] },
    ...over,
  } as unknown as VehicleFitHolder;
}
const BASE = { atBase: true } as const;
const frigateWorld = { shipyard: { ships: [{ class: "frigate" }] } };
const vanguardWorld = { shipyard: { ships: [{ class: "vanguard" }] } };

describe("the gun-class gate, per hull (spec §1)", () => {
  test("a frigate fits a MEDIUM gun and refuses a HEAVY one, gate line naming the classes", () => {
    const h = makeFitHolder({ worldMap: frigateWorld } as Partial<VehicleFitHolder>);
    loadRack(h, "ship", { type: "pack", id: "rocket-turret" }, 1);
    expect(applyVehicleFit(h, "ship", { type: "fit-gun", kind: "rocket-turret" }, BASE).ok).toBe(true);
    loadRack(h, "ship", { type: "pack", id: "thunder-turret" }, 1);
    const r = applyVehicleFit(h, "ship", { type: "fit-gun", kind: "thunder-turret" }, BASE);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("HEAVY");
    expect(r.error).toContain("LIGHT–MEDIUM");
    // The judge falls the record back too: even a bent record fires
    // only what's lawful for her class.
    fitOf(h, "ship").gunKind = "thunder-turret";
    const s = createShip(0, 0, 0, "hero-1");
    applyShipFit(s, h);
    expect(s.gunKind).toBeNull();
  });

  test("a vanguard fits the HEAVY gun; the scout still refuses MEDIUM", () => {
    const hv = makeFitHolder({ worldMap: vanguardWorld } as Partial<VehicleFitHolder>);
    loadRack(hv, "ship", { type: "pack", id: "thunder-turret" }, 1);
    expect(applyVehicleFit(hv, "ship", { type: "fit-gun", kind: "thunder-turret" }, BASE).ok).toBe(true);
    const hs = makeFitHolder();
    loadRack(hs, "ship", { type: "pack", id: "rocket-turret" }, 1);
    const r = applyVehicleFit(hs, "ship", { type: "fit-gun", kind: "rocket-turret" }, BASE);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("paper bag");
  });
});

describe("armor kinds fit and ride (spec §3)", () => {
  test("ablative tier 2 fits at base: kind + a full 300-point pool ride the record and the live ship", () => {
    const h = makeFitHolder();
    const r = applyVehicleFit(h, "ship", { type: "fit-plating", tier: 2, kind: "ablative" }, BASE);
    expect(r.ok).toBe(true);
    const fit = fitOf(h, "ship");
    expect(fit.platingKind).toBe("ablative");
    expect(fit.armorPoolPts).toBe(300);
    const s = createShip(0, 0, 0, "hero-1");
    applyShipFit(s, h);
    expect(s.platingKind).toBe("ablative");
    expect(s.armorPoolPts).toBe(300);
    // A re-apply with no fit change does NOT refill a spent pool.
    s.armorPoolPts = 40;
    applyShipFit(s, h);
    expect(s.armorPoolPts).toBe(40);
  });

  test("a kind change in the field is refused in plain words; a tier change keeps the kind", () => {
    const h = makeFitHolder();
    expect(applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 1, kind: "reactive" }, BASE).ok).toBe(true);
    const field = applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 1, kind: "ablative" }, { atBase: false });
    expect(field.ok).toBe(false);
    expect(field.error).toContain("yard work");
    const b = createBuggy(0, 0, 0);
    applyBuggyFit(b, h);
    expect(b.platingKind).toBe("reactive");
    expect(b.armorPoolPts).toBe(150);
  });
});

describe("the kind judges — the machines' own doors", () => {
  test("ship: the pool eats beam first; plate under kinetic prices the standing line exactly", () => {
    const s = createShip(0, 0, 0, "hero-1");
    s.mode = "flying"; s.altitudeM = 10;
    s.platingKind = "ablative";
    s.armorPoolPts = 300;
    // A 100-point beam hit: the pool eats it whole, hull untouched.
    shipTakePointsHit(s, 100, "beam");
    expect(s.armorPoolPts).toBe(200);
    expect(shipHullPoints(s)).toBe(SHIP_HP_MAX);
    // A 100-point kinetic hit walks past the pool and prices at the
    // ablative leak (e 0.5 → taken ×1.25).
    shipTakePointsHit(s, 100, "kinetic");
    expect(shipHullPoints(s)).toBe(SHIP_HP_MAX - 125);
    // Plate under kinetic: the standing line, to the point.
    const p = createShip(0, 0, 0, "hero-1");
    p.mode = "flying"; p.altitudeM = 10;
    shipTakePointsHit(p, 100, "kinetic");
    expect(shipHullPoints(p)).toBe(SHIP_HP_MAX - 100);
    // No word named: the standing line too.
    const q = createShip(0, 0, 0, "hero-1");
    q.mode = "flying"; q.altitudeM = 10;
    q.platingKind = "ablative";
    q.armorPoolPts = 300;
    shipTakePointsHit(q, 100);
    expect(shipHullPoints(q)).toBe(SHIP_HP_MAX - 100);
    expect(q.armorPoolPts).toBe(300);
  });

  test("buggy: reactive eats explosive through the pool; ablative leaks kinetic through the soak", () => {
    const b = createBuggy(0, 0, 0);
    b.platingKind = "reactive";
    b.platingTier = 2; // soak 0.30 standing
    b.armorPoolPts = 300;
    buggyTakePointsHit(b, 100, "explosive"); // pool eats it whole
    expect(b.armorPoolPts).toBe(200);
    expect(buggyHullPoints(b)).toBe(BUGGY_HP_MAX);
    const a = createBuggy(0, 0, 0);
    a.platingKind = "ablative";
    a.platingTier = 2; // soak 0.30 × e(kinetic) 0.5 = 0.15 effective
    buggyTakePointsHit(a, 100, "kinetic");
    expect(buggyHullPoints(a)).toBe(BUGGY_HP_MAX - 85);
    const p = createBuggy(0, 0, 0);
    p.platingKind = "plate";
    p.platingTier = 2; // the standing line: 100 × (1 − 0.30) = 70
    buggyTakePointsHit(p, 100, "kinetic");
    expect(buggyHullPoints(p)).toBe(BUGGY_HP_MAX - 70);
  });

  test("the race bend prices in the gun profile: Draconian kinetic ×1.15, beam unbent", () => {
    const s = createShip(0, 0, 0, "hero-1");
    s.gunKind = "chaingun";
    const base = shipGunProfile(s);
    const bent = shipGunProfile(s, "draconians");
    expect(bent.dmg).toBeCloseTo(base.dmg * 1.15);
    expect(bent.intervalS).toBe(base.intervalS);
    s.gunKind = "plasma-lance";
    const beamBase = shipGunProfile(s);
    expect(shipGunProfile(s, "draconians").dmg).toBeCloseTo(beamBase.dmg);
    // Her hull gun is a kinetic gun: it bends too.
    s.gunKind = null;
    const hullBase = shipGunProfile(s);
    expect(shipGunProfile(s, "draconians").dmg).toBeCloseTo(hullBase.dmg * 1.15);
  });
});

describe("the kind judge — the ground fight's turret path (flak, end to end)", () => {
  function sceneOf(): GroundScene {
    return {
      boxes: [],
      spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
      door: { x: 0, z: 125 },
      bunkerCount: 1,
      turretCount: 0,
      rockCount: 0,
      demo: false,
    } as GroundScene;
  }
  function shipAloft(over: Partial<FightVehicle>): FightVehicle {
    return {
      id: "ship", kind: "ship", x: 200, z: 0, vx: 0, vz: 0,
      altitudeM: 100, hullUnits: 5, holder: "mine", seated: false,
      ...over,
    };
  }

  test("reactive's pool eats the flak burst whole; plate pays the leak; the verdict carries the spend", () => {
    const f = createFight(sceneOf(), "kind-flak");
    f.phase = "fighting";
    const reactive = shipAloft({ armorKind: "reactive", armorPoolUnits: 4.5 });
    f.vehicles = [reactive];
    const priced = flakFire(f, { x: 0, z: 0, kind: "flak-turret", holder: "chorus" });
    expect(priced).toBe(0); // the pool ate the burst — no hull price
    expect(reactive.hullUnits).toBe(5);
    expect(reactive.armorPoolUnits).toBeCloseTo(4.25);
    const ev = f.events.find((e) => e.type === "vehicle-hit");
    expect(ev?.poolAbsorbedUnits).toBeCloseTo(0.25);

    const f2 = createFight(sceneOf(), "kind-flak-2");
    f2.phase = "fighting";
    const plate = shipAloft({ armorKind: "plate" });
    f2.vehicles = [plate];
    const priced2 = flakFire(f2, { x: 0, z: 0, kind: "flak-turret", holder: "chorus" });
    // Explosive vs plate: e 0.7 → taken ×1.15 on the 0.25 burst.
    expect(priced2).toBeCloseTo(0.25 * 1.15);
    expect(plate.hullUnits).toBeCloseTo(5 - 0.25 * 1.15);
  });
});
