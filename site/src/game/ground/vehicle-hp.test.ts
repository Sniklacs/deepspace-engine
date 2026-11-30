// vehicle-hp.test.ts — the owner's ruled numbers, pinned as math
// (Nov 12 2026): BUGGY = 300 hit points, SCOUT = 500, priced on the
// war ledger (God's Eye 250 · Thunder 100 · Trebuchet 75 · Thresher
// 15/rocket). The doors, the ground exchange's hull shield, the
// save's round trip, the tow's cargo, and the Scout's one gun.
import { describe, expect, test } from "bun:test";
import {
  BUGGY_HP_MAX,
  buggyDestroyed,
  buggyHullPoints,
  buggyJudgeHullUnits,
  buggySetJudgeHull,
  buggyTakeJudgeHit,
  buggyTakePointsHit,
  createBuggy,
  stepBuggyRepairTrickle,
} from "./vehicles";
import {
  SHIP_HP_MAX,
  createShip,
  shipDestroyed,
  shipHullMaxPoints,
  shipHullPoints,
  shipJudgeHullUnits,
  shipSetJudgeHull,
  shipTakeJudgeHit,
  shipTakePointsHit,
  takeOff,
} from "./ship-flight";
import { GODS_EYE_DAMAGE, createFight, stepFight, type FightState, type StepFightOpts } from "./ground-fight";
import type { GroundBox, GroundScene, Pose } from "./ground-model";
import { THRESHER_DAMAGE_PER_ROCKET, THUNDER_TURRET_SHELL_DAMAGE, TREBUCHET_SHELL_DAMAGE } from "../war/beachheads";
import { judgeUnitsToPoints, pointsToJudgeUnits } from "./vehicle-hp";
import {
  applyShipRecord,
  buggyFromRecord,
  sanitizeVehicleMachines,
  vehicleMachinesOf,
} from "../vehicle-persistence";
import { carrierLoadBuggy, carrierUnloadBuggy, type RecoveryHolder } from "../recovery";
import {
  applyShipFit,
  applyVehicleFit,
  fitOf,
  loadRack,
  type VehicleFitHolder,
} from "../vehicle-loadouts";

// The ledger's designated damages, in the owner's points.
const EYE = judgeUnitsToPoints(GODS_EYE_DAMAGE); // 250
const THUNDER = judgeUnitsToPoints(THUNDER_TURRET_SHELL_DAMAGE); // 100
const TREBUCHET = judgeUnitsToPoints(TREBUCHET_SHELL_DAMAGE); // 75
const ROCKET = judgeUnitsToPoints(THRESHER_DAMAGE_PER_ROCKET); // 15

describe("the ledger scale", () => {
  test("one judge unit is 100 points, both directions", () => {
    expect(EYE).toBe(250);
    expect(THUNDER).toBe(100);
    expect(TREBUCHET).toBe(75);
    expect(ROCKET).toBe(15);
    expect(pointsToJudgeUnits(250)).toBe(GODS_EYE_DAMAGE);
  });
});

describe("the buggy — 300 hit points (owner's number)", () => {
  test("a God's Eye direct hit leaves her at 50 — alive, able to bug out", () => {
    const b = createBuggy(0, 0, 0);
    expect(buggyHullPoints(b)).toBe(BUGGY_HP_MAX);
    const r = buggyTakePointsHit(b, EYE);
    expect(r.destroyed).toBe(false);
    expect(buggyHullPoints(b)).toBe(50);
    expect(buggyDestroyed(b)).toBe(false);
    expect(b.speed).toBe(0); // parked anyway — the point is she CAN drive off
  });

  test("she dies on the 4th Trebuchet hit", () => {
    const b = createBuggy(0, 0, 0);
    for (let i = 0; i < 3; i++) expect(buggyTakePointsHit(b, TREBUCHET).destroyed).toBe(false);
    expect(buggyHullPoints(b)).toBe(75);
    expect(buggyTakePointsHit(b, TREBUCHET).destroyed).toBe(true);
    expect(buggyHullPoints(b)).toBe(0);
    expect(buggyDestroyed(b)).toBe(true);
  });

  test("she dies on the 3rd Thunder hit", () => {
    const b = createBuggy(0, 0, 0);
    expect(buggyTakePointsHit(b, THUNDER).destroyed).toBe(false);
    expect(buggyTakePointsHit(b, THUNDER).destroyed).toBe(false);
    expect(buggyHullPoints(b)).toBe(100);
    expect(buggyTakePointsHit(b, THUNDER).destroyed).toBe(true);
  });

  test("a Thresher salvo's rockets price at 15 apiece — 20 rockets wreck her", () => {
    const b = createBuggy(0, 0, 0);
    for (let i = 0; i < 19; i++) buggyTakePointsHit(b, ROCKET);
    expect(buggyHullPoints(b)).toBe(15);
    expect(buggyTakePointsHit(b, ROCKET).destroyed).toBe(true);
  });

  test("the judge's own units walk the same door (a Thunder shell is 1.00)", () => {
    const b = createBuggy(0, 0, 0);
    buggyTakeJudgeHit(b, GODS_EYE_DAMAGE);
    expect(buggyHullPoints(b)).toBe(50);
    buggyTakeJudgeHit(b, THUNDER_TURRET_SHELL_DAMAGE);
    expect(buggyHullPoints(b)).toBe(0); // 50 - 100: the shell overkills
    expect(buggyDestroyed(b)).toBe(true);
  });

  test("a wreck takes no more fire — no re-kill, and the engineer's trickle never mends her", () => {
    const b = createBuggy(0, 0, 0);
    buggyTakePointsHit(b, EYE);
    buggyTakePointsHit(b, EYE);
    expect(buggyDestroyed(b)).toBe(true);
    expect(buggyTakePointsHit(b, THUNDER)).toEqual({ destroyed: false });
    expect(buggyHullPoints(b)).toBe(0);
    expect(stepBuggyRepairTrickle(b, 600, 0.5)).toBe(0);
    expect(buggyHullPoints(b)).toBe(0);
  });

  test("a HURT buggy still mends under a riding engineer (the standing repair path)", () => {
    const b = createBuggy(0, 0, 0);
    buggyTakePointsHit(b, THUNDER); // 200 left
    const restored = stepBuggyRepairTrickle(b, 60, 0.1); // 0.1 of the hull per minute
    expect(restored).toBeGreaterThan(0);
    expect(buggyHullPoints(b)).toBe(230);
  });

  test("the verdict door: judge units in, wreck at zero, driver-side state stamped", () => {
    const b = createBuggy(0, 0, 0);
    b.speed = 5;
    expect(buggyJudgeHullUnits(b)).toBeCloseTo(3, 6);
    expect(buggySetJudgeHull(b, 1.5)).toEqual({ destroyed: false });
    expect(buggyHullPoints(b)).toBe(150);
    expect(buggySetJudgeHull(b, 0)).toEqual({ destroyed: true });
    expect(b.speed).toBe(0);
    expect(buggyDestroyed(b)).toBe(true);
  });
});

describe("the Scout — 500 hit points (owner's number)", () => {
  function flyingScout() {
    const s = createShip(0, 0, 0, "hero-1");
    takeOff(s);
    s.altitudeM = 30; // inside the ground-fight ceiling, as the standing tests fly her
    return s;
  }

  test("two God's Eye hits put her down; one leaves 250", () => {
    const s = flyingScout();
    expect(shipHullPoints(s)).toBe(SHIP_HP_MAX);
    expect(shipTakePointsHit(s, EYE).down).toBe(false);
    expect(shipHullPoints(s)).toBe(250);
    expect(shipTakePointsHit(s, EYE).down).toBe(true);
    expect(s.mode).toBe("down");
    expect(shipHullPoints(s)).toBe(0);
    expect(shipDestroyed(s)).toBe(true);
  });

  test("five Thunder hits put her down", () => {
    const s = flyingScout();
    for (let i = 0; i < 4; i++) expect(shipTakePointsHit(s, THUNDER).down).toBe(false);
    expect(shipHullPoints(s)).toBe(100);
    expect(shipTakePointsHit(s, THUNDER).down).toBe(true);
  });

  test("the judge's units walk the same door (the Eye is 2.50)", () => {
    const s = flyingScout();
    shipTakeJudgeHit(s, GODS_EYE_DAMAGE);
    expect(shipHullPoints(s)).toBe(250);
    expect(shipJudgeHullUnits(s)).toBeCloseTo(2.5, 6);
  });

  test("a PARKED ship is outside the ground-fire gate — the door refuses, nothing debits", () => {
    const s = createShip(0, 0, 0, "hero-1"); // parked, on the ground
    expect(shipTakePointsHit(s, EYE)).toEqual({ down: false });
    expect(shipHullPoints(s)).toBe(SHIP_HP_MAX);
  });

  test("the verdict door: at zero she is DOWN, altitude and pace spent", () => {
    const s = flyingScout();
    s.speed = 20;
    expect(shipSetJudgeHull(s, 2.5)).toEqual({ down: false });
    expect(shipHullPoints(s)).toBe(250);
    expect(shipSetJudgeHull(s, 0)).toEqual({ down: true });
    expect(s.mode).toBe("down");
    expect(s.altitudeM).toBe(0);
    expect(s.speed).toBe(0);
  });
});

// ---- the ground exchange: the hull stands between the Chorus and the man ----

const SCENE: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};
const HERO: Pose = { x: 0, z: 40, yaw: Math.PI, pitch: 0 };
const NO_BOXES: GroundBox[] = [];

function parkInRange(f: FightState) {
  f.members.forEach((m, i) => {
    m.x = (i - 2) * 3;
    m.z = HERO.z - 20;
  });
}

describe("the exchange — a seated hero's hull takes the fire", () => {
  test("while the hull stands the man is untouched; the wreck comes first, then the man bleeds", () => {
    const f = createFight(SCENE, "veh-hp-fight");
    parkInRange(f);
    let pool: number | null = 3.0; // a whole buggy, in judge units
    let downSeen = false;
    let heroAtDown = -1;
    const dt = 1 / 30;
    // Drive the fight, threading the pool through the verdicts the
    // way the view does — until the hull is gone.
    for (let t = 0; t < 240 && !downSeen; t += dt) {
      const opts: StepFightOpts = { heroVehicleHullUnits: pool };
      const evs = stepFight(f, dt, HERO, NO_BOXES, undefined, opts);
      for (const ev of evs) {
        if (ev.type === "vehicle-hit") {
          expect(ev.dmg).toBeGreaterThan(0);
          pool = ev.vehicleHullUnits ?? 0;
          expect(pool).toBeLessThan(3.0);
        }
        if (ev.type === "vehicle-down") {
          downSeen = true;
          heroAtDown = f.heroHp01;
        }
      }
      if (!downSeen) {
        // The pool still stands at step's end, so no tick emptied it:
        // the man has not spent a point.
        expect(f.heroHp01).toBe(1);
      }
    }
    expect(downSeen).toBe(true);
    // The killing tick may spill its overflow (the Aegis shape) — one
    // tick's capped worth at most (squadTickCap(1) = 0.05 pre-scale).
    expect(heroAtDown).toBeGreaterThan(0.94);
    expect(f.phase).toBe("fighting"); // the DRIVER did not die with his machine
    // On foot now: the same fire reaches the man.
    let bled = false;
    for (let t = 0; t < 120 && !bled; t += dt) {
      stepFight(f, dt, HERO, NO_BOXES);
      if (f.heroHp01 < heroAtDown) bled = true;
    }
    expect(bled).toBe(true);
  });

  test("on foot (no pool stamped) the same fire prices the man from the first tick", () => {
    const f = createFight(SCENE, "veh-hp-fight-foot");
    parkInRange(f);
    const dt = 1 / 30;
    let hit = false;
    for (let t = 0; t < 30 && !hit; t += dt) {
      const evs = stepFight(f, dt, HERO, NO_BOXES);
      if (evs.some((e) => e.type === "hero-hit")) hit = true;
      if (evs.some((e) => e.type === "vehicle-hit" || e.type === "vehicle-down")) {
        throw new Error("no vehicle was stamped — no vehicle event may fire");
      }
    }
    expect(hit).toBe(true);
    expect(f.heroHp01).toBeLessThan(1);
  });
});

// ---- the save: damage is never healed by a reload ----------------------------

describe("persistence — the hull rides the record in points", () => {
  test("a buggy saved at 50 points restores at 50 points", () => {
    const b = createBuggy(0, 0, 0);
    buggyTakePointsHit(b, EYE); // 50 left
    const rec = vehicleMachinesOf(b, null, "home");
    expect(rec.buggy).not.toBeNull();
    const restored = buggyFromRecord(rec.buggy!);
    expect(buggyHullPoints(restored)).toBe(50);
    expect(buggyDestroyed(restored)).toBe(false);
  });

  test("a wrecked buggy restores as a wreck, hull spent", () => {
    const b = createBuggy(0, 0, 0);
    buggyTakePointsHit(b, EYE);
    buggyTakePointsHit(b, EYE);
    const rec = vehicleMachinesOf(b, null, "home");
    const restored = buggyFromRecord(rec.buggy!);
    expect(buggyHullPoints(restored)).toBe(0);
    expect(buggyDestroyed(restored)).toBe(true);
  });

  test("a ship record at half hull restores at 250 points; a down record restores down", () => {
    const clean = sanitizeVehicleMachines({
      buggy: null,
      ship: { groundId: "home", x: 0, z: 0, heading: 0, mode: "parked", hull01: 0.5, pilotHeroId: null, airMinutes: 0 },
    });
    const s = createShip(0, 0, 0, "hero-1");
    applyShipRecord(s, clean.ship!);
    expect(shipHullPoints(s)).toBe(250);
    const down = sanitizeVehicleMachines({
      buggy: null,
      ship: { groundId: "home", x: 0, z: 0, heading: 0, mode: "down", hull01: 0.9, pilotHeroId: null, airMinutes: 0 },
    });
    const s2 = createShip(0, 0, 0, "hero-1");
    applyShipRecord(s2, down.ship!);
    expect(s2.mode).toBe("down");
    expect(shipHullPoints(s2)).toBe(0);
    expect(shipDestroyed(s2)).toBe(true);
  });

  test("a damaged buggy rides the carrier aboard and unloads with her damage on", () => {
    const holder: RecoveryHolder = {
      resources: { supplies: 0 },
      vehicleMachines: {
        buggy: { groundId: "home", x: 0, z: 0, heading: 0, hull01: 100 / 300, destroyed: false },
        ship: { groundId: "home", x: 10, z: 0, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
      },
      recovery: null,
      crates: [],
      log: [],
    } as unknown as RecoveryHolder;
    expect(carrierLoadBuggy(holder).ok).toBe(true);
    expect(carrierUnloadBuggy(holder).ok).toBe(true);
    const back = holder.vehicleMachines?.buggy;
    expect(back).not.toBeNull();
    expect(Math.round((back!.hull01 ?? 0) * BUGGY_HP_MAX)).toBe(100);
  });
});

// ---- the Scout's one gun -------------------------------------------------------

function makeFitHolder(over: Partial<VehicleFitHolder> = {}): VehicleFitHolder {
  return {
    resources: { hazmat: 4, mechkit: 2, skmech: 1, armorkit: 6, supplies: 500 },
    turretPacks: { packs: { "thunder-turret": 1, "plasma-lance": 1, trebuchet: 1, chaingun: 1 }, building: [], fielded: [] },
    leaders: [{ id: "leader-eng", specialty: "engineer" }],
    earnedHeroes: [{ id: "hero-1" }],
    prologue: { heroes: [{ id: "hero-1" }] },
    ...over,
  } as unknown as VehicleFitHolder;
}
const BASE = { atBase: true } as const;

describe("the Scout's one gun — chaingun class only", () => {
  test("a heavy kind is refused at the fitting door, in plain words", () => {
    const h = makeFitHolder();
    loadRack(h, "ship", { type: "pack", id: "thunder-turret" }, 1);
    const r = applyVehicleFit(h, "ship", { type: "fit-gun", kind: "thunder-turret" }, BASE);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("paper bag");
    expect(fitOf(h, "ship").gunKind).toBeNull();
  });

  test("the chaingun fits, and the judge reads it", () => {
    const h = makeFitHolder();
    loadRack(h, "ship", { type: "pack", id: "chaingun" }, 1);
    expect(applyVehicleFit(h, "ship", { type: "fit-gun", kind: "chaingun" }, BASE).ok).toBe(true);
    const s = createShip(0, 0, 0, "hero-1");
    applyShipFit(s, h);
    expect(s.gunKind).toBe("chaingun");
  });

  test("her own hull gun always stands (fitting nothing keeps it)", () => {
    const h = makeFitHolder();
    const s = createShip(0, 0, 0, "hero-1");
    applyShipFit(s, h);
    expect(s.gunKind).toBeNull(); // the integral hull gun
  });

  test("a legacy record naming a heavy kind falls back to the hull gun in the judge", () => {
    const h = makeFitHolder();
    loadRack(h, "ship", { type: "pack", id: "trebuchet" }, 1);
    fitOf(h, "ship").gunKind = "trebuchet"; // a pre-law record, written directly
    const s = createShip(0, 0, 0, "hero-1");
    applyShipFit(s, h);
    expect(s.gunKind).toBeNull();
    expect(fitOf(h, "ship").gunKind).toBe("trebuchet"); // the RECORD keeps its words; the judge fires what's lawful
  });

  test("the buggy's mount is untouched by the Scout's law", () => {
    const h = makeFitHolder();
    loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1);
    expect(applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, BASE).ok).toBe(true);
  });

  test("fitted hull tiers read in points: tier 2 makes her whole 1,000", () => {
    const h = makeFitHolder();
    expect(applyVehicleFit(h, "ship", { type: "fit-plating", tier: 2 }, BASE).ok).toBe(true);
    const s = createShip(0, 0, 0, "hero-1");
    applyShipFit(s, h);
    expect(shipHullMaxPoints(s)).toBe(1000);
    expect(shipHullPoints(s)).toBe(1000); // fitted at rest, undamaged: topped to the new whole
  });
});
