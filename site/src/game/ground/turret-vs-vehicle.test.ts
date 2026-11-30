// turret-vs-vehicle.test.ts — TURRETS SHOOT VEHICLES (owner,
// Nov 12 2026: "when are turrets gonna shoot vehicles?"). The pins
// for the night's three rulings in the live ground judge:
//
//   · VEHICLES STAND IN THE FIGHT: turret fire — direct shots,
//     siege splash, the Thresher salvo, the God's Eye — prices a
//     machine's HULL through the vehicle-HP build's one scale
//     (points = judge units x 100; buggy 300, Scout 500). A wreck
//     stands; the driver is never priced by a machine verdict.
//   · TARGETING LAW: "turrets target the closest thing to them" —
//     one judgement across troops, vehicles and turrets, with the
//     stance gates inherited whole (aligned = hard refusal).
//   · THE DEAD ZONE: a lobbed gun cannot hit what stands in close
//     under it (Trebuchet 800 / Thunder 400 / Thresher 150; the
//     flat guns have none), against EVERY target class.
//   · FLAK: anti-air only — 25 a burst, one burst per 3 s, no
//     ladder relief (the proximity cloud), the 150 m dead band,
//     the zenith cone; a ship on the ground is ground war.
import { describe, expect, test } from "bun:test";
import type { Beachhead, Bunker } from "../war/beachheads";
import { TURRET_MIN_RANGE_M, turretMinRangeM } from "../war/beachheads";
import { turretFeedPerShot } from "../supply-runs";
import {
  FLAK_BURST_DAMAGE,
  FLAK_CYCLE_S,
  createFight,
  flakFire,
  flakTargetFor,
  godsEyeStrike,
  pickTurretTarget,
  stepFight,
  turretShoot,
  type FightState,
  type FightTurret,
  type FightVehicle,
} from "./ground-fight";
import type { GroundBox, GroundScene } from "./ground-model";
import {
  createTurretAutoState,
  drainTurretAutoEvents,
  stepTurretAuto,
  type TurretAutoEvent,
  type TurretAutoState,
} from "./ground-turret-auto";
import type { FightTurretSupply } from "./ground-fight";
import { judgeUnitsToPoints } from "./vehicle-hp";

const SCENE: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};

const buggyAt = (x: number, z: number, over: Partial<FightVehicle> = {}): FightVehicle => ({
  id: "buggy", kind: "buggy", x, z, vx: 0, vz: 0, hullUnits: 3.0, holder: "enemy", ...over,
});
const shipAt = (x: number, z: number, over: Partial<FightVehicle> = {}): FightVehicle => ({
  id: "ship", kind: "ship", x, z, vx: 0, vz: 0, hullUnits: 5.0, holder: "mine", ...over,
});

/** A fight whose members stand far from every blast in these pins. */
function fightWith(vehicles: FightVehicle[], seed = "veh-fire", turrets: FightTurret[] = []): FightState {
  const f = createFight(SCENE, seed, 0, turrets, vehicles);
  for (const m of f.members) {
    m.x = 4000;
    m.z = 4000;
  }
  return f;
}

const vehEvents = (f: FightState, type: "vehicle-hit" | "vehicle-down") =>
  f.events.filter((e) => e.type === type);

describe("the ruled math — turret fire prices hulls on the one scale", () => {
  test("a Trebuchet prices a buggy 75 a hit and wrecks her on the 4th — the driver walks away", () => {
    const buggy = buggyAt(1000, 0);
    const f = fightWith([buggy]);
    const gun = { x: 0, z: 0, kind: "trebuchet" as const };
    const hulls: number[] = [];
    for (let i = 0; i < 4; i++) {
      turretShoot(f, gun, null, 1000, 0, []);
      hulls.push(buggy.hullUnits);
    }
    expect(hulls).toEqual([2.25, 1.5, 0.75, 0]);
    expect(hulls.map(judgeUnitsToPoints)).toEqual([225, 150, 75, 0]); // 300 - 75 a hit
    const hits = vehEvents(f, "vehicle-hit");
    expect(hits.length).toBe(4);
    expect(hits.map((e) => e.vehicleHullUnits)).toEqual([2.25, 1.5, 0.75, 0]);
    expect(hits.every((e) => e.vehicleId === "buggy")).toBe(true);
    expect(vehEvents(f, "vehicle-down").length).toBe(1); // exactly one wreck verdict
    expect(f.heroHp01).toBe(1); // the man is never priced by a machine verdict
    // A wreck is terrain: a fifth shell prices nothing, says nothing.
    const before = f.events.length;
    expect(turretShoot(f, gun, null, 1000, 0, [])).toBe(0);
    expect(f.events.length).toBe(before);
  });

  test("a Thunder prices a buggy 100 a hit — three hits to the wreck", () => {
    const buggy = buggyAt(1000, 0);
    const f = fightWith([buggy]);
    const gun = { x: 0, z: 0, kind: "thunder-turret" as const };
    turretShoot(f, gun, null, 1000, 0, []);
    turretShoot(f, gun, null, 1000, 0, []);
    expect(judgeUnitsToPoints(buggy.hullUnits)).toBe(100);
    turretShoot(f, gun, null, 1000, 0, []);
    expect(buggy.hullUnits).toBe(0);
    expect(vehEvents(f, "vehicle-down").length).toBe(1);
  });

  test("the Thresher salvo prices 15 a rocket — 60 on the hull, one verdict", () => {
    const buggy = buggyAt(500, 0);
    const f = fightWith([buggy]);
    const dealt = turretShoot(f, { x: 0, z: 0, kind: "rocket-turret" }, null, 500, 0, []);
    expect(dealt).toBeCloseTo(0.6, 10);
    expect(judgeUnitsToPoints(buggy.hullUnits)).toBe(240);
    const hits = vehEvents(f, "vehicle-hit");
    expect(hits.length).toBe(1); // the salvo is ONE strike on the entity
    expect(hits[0].dmg).toBeCloseTo(0.6, 10);
  });

  test("the God's Eye prices the hull on the standing falloff — dead center leaves a buggy 50", () => {
    const center = buggyAt(0, 0);
    const ring = buggyAt(20, 0); // 20 m out: stretched 10 m on the falloff -> 0.5
    const clear = buggyAt(100, 0); // outside the 40 m ring entirely
    const f = fightWith([center, ring, clear]);
    godsEyeStrike(f, 0, 0);
    expect(judgeUnitsToPoints(center.hullUnits)).toBe(50); // 300 - 250
    expect(ring.hullUnits).toBeCloseTo(3.0 - 2.5 * 0.5, 10);
    expect(clear.hullUnits).toBe(3.0);
    expect(f.heroHp01).toBe(1);
  });

  test("a direct Plasma Lance prices the machine at the gun's full per-power read", () => {
    const buggy = buggyAt(100, 0);
    const f = fightWith([buggy]);
    const dealt = turretShoot(f, { x: 0, z: 0, kind: "plasma-lance" }, null, 100, 0, [], buggy);
    expect(dealt).toBeCloseTo(9 * 0.08, 10); // power 9 x the per-power pencil — no prey factor on a machine
    expect(buggy.hullUnits).toBeCloseTo(3.0 - 0.72, 10);
  });

  test("shells don't discriminate: the hero's OWN machine in a designated blast is priced too", () => {
    const own = buggyAt(1000, 0, { holder: "mine" });
    const f = fightWith([own]);
    turretShoot(f, { x: 0, z: 0, kind: "trebuchet" }, null, 1000, 0, []);
    expect(own.hullUnits).toBe(2.25);
  });

  test("verdicts carry the fire's source — the hit-direction seam's data", () => {
    const buggy = buggyAt(1000, 0);
    const f = fightWith([buggy]);
    turretShoot(f, { x: 0, z: 0, kind: "thunder-turret" }, null, 1000, 0, []);
    const hit = vehEvents(f, "vehicle-hit")[0];
    expect(hit.sx).toBe(0);
    expect(hit.sz).toBe(0); // the firing gun's muzzle
    const f2 = fightWith([buggyAt(30, 40)]);
    godsEyeStrike(f2, 30, 40);
    const eyeHit = vehEvents(f2, "vehicle-hit")[0];
    expect(eyeHit.sx).toBe(30);
    expect(eyeHit.sz).toBe(40); // the strike's own center
  });
});

describe("THE DEAD ZONE — a lobbed gun cannot hit what stands in close under it", () => {
  test("the owner's numbers, struck as named constants; the flat guns carry none", () => {
    expect(TURRET_MIN_RANGE_M).toEqual({
      trebuchet: 800,
      "thunder-turret": 400,
      "rocket-turret": 150,
    });
    // By trajectory family: every other kind in the roster reads 0 —
    // the direct guns fly flat (point-blank fine), the field and
    // service pieces fire no shot to gate.
    for (const k of ["chaingun", "plasma-lance", "flak-turret", "longeye-post", "emp-turret", "graviton-turret", "aegis-interceptor", "supply-turret", "targeting-array", "radar-tower"] as const) {
      expect(turretMinRangeM(k)).toBe(0);
    }
  });

  test("a buggy at 500 m takes no Trebuchet fire but the Thunder's full attention", () => {
    const buggy = buggyAt(500, 0);
    const f = fightWith([buggy]);
    expect(turretShoot(f, { x: 0, z: 0, kind: "trebuchet" }, null, 500, 0, [])).toBe(0);
    expect(buggy.hullUnits).toBe(3.0);
    expect(f.events.length).toBe(0); // the gun never fired — no verdict of any kind
    expect(turretShoot(f, { x: 0, z: 0, kind: "thunder-turret" }, null, 500, 0, [])).toBeCloseTo(1.0, 10);
    expect(buggy.hullUnits).toBe(2.0);
  });

  test("at 300 m the Thunder is blind to it too — the Chaingun and the Thresher still bear", () => {
    const buggy = buggyAt(300, 0);
    const f = fightWith([buggy]);
    expect(turretShoot(f, { x: 0, z: 0, kind: "thunder-turret" }, null, 300, 0, [])).toBe(0);
    expect(turretShoot(f, { x: 0, z: 0, kind: "trebuchet" }, null, 300, 0, [])).toBe(0);
    expect(buggy.hullUnits).toBe(3.0);
    // The Thresher bears at 300 (its band starts at 150)...
    expect(turretShoot(f, { x: 0, z: 0, kind: "rocket-turret" }, null, 300, 0, [])).toBeCloseTo(0.6, 10);
    // ...and the Chaingun, flat-trajectory, prices it point-blank or at reach alike.
    const dealt = turretShoot(f, { x: 0, z: 0, kind: "chaingun" }, null, 300, 0, [], buggy);
    expect(dealt).toBeCloseTo(6 * 0.08, 10);
  });

  test("the race leg: a buggy crossing 1,000 m to 700 m leaves the Trebuchet's world; its backup still bears", () => {
    const buggy = buggyAt(1000, 0);
    const f = fightWith([buggy]);
    const treb = { x: 0, z: 0, kind: "trebuchet" as const };
    const thunder = { x: 0, z: 0, kind: "thunder-turret" as const };
    turretShoot(f, treb, null, buggy.x, buggy.z, []);
    expect(buggy.hullUnits).toBe(2.25); // at 1,000 m the lob lands
    buggy.x = 700; // she rolls in under the arc
    buggy.vx = -16;
    expect(turretShoot(f, treb, null, buggy.x, buggy.z, [])).toBe(0);
    expect(buggy.hullUnits).toBe(2.25); // the Trebuchet's world no longer contains her
    buggy.vx = 0; // she stops under the arc — and the backup gun prices her standing
    expect(turretShoot(f, thunder, null, buggy.x, buggy.z, [])).toBeCloseTo(1.0, 10);
    expect(buggy.hullUnits).toBe(1.25); // ...but the backup gun was never blind
  });

  test("the zone binds every class: a troop inside it is not fired on; a building frame inside it takes no hit", () => {
    const f = fightWith([]);
    const m = f.members[0];
    m.x = 500;
    m.z = 0;
    expect(turretShoot(f, { x: 0, z: 0, kind: "trebuchet" }, m, m.x, m.z, [])).toBe(0);
    expect(m.hp01).toBe(1);
    const frame: FightTurret = { id: "gp-pt-chaingun-1", kind: "chaingun", x: 60, z: 0, hp01: 1, building: true, buildHits: 0 };
    const f2 = fightWith([], "veh-fire", [frame]);
    expect(turretShoot(f2, { x: 0, z: 0, kind: "thunder-turret" }, null, 60, 0, [])).toBe(0);
    expect(frame.buildHits).toBe(0); // 60 m is inside the Thunder's 400 — the shell never leaves
    expect(frame.hp01).toBe(1);
  });
});

describe("TARGETING — the closest-thing judgement", () => {
  const chaingun = { x: 0, z: 0, kind: "chaingun" as const };

  test("no class priority: the nearer of a machine and a man is the pick, either way round", () => {
    const f = fightWith([buggyAt(60, 0)]);
    const m = f.members[0];
    m.x = 120;
    m.z = 0;
    expect(pickTurretTarget(f, chaingun, [])?.type).toBe("vehicle");
    const f2 = fightWith([buggyAt(120, 0)]);
    const m2 = f2.members[0];
    m2.x = 60;
    m2.z = 0;
    expect(pickTurretTarget(f2, chaingun, [])?.type).toBe("member");
  });

  test("SUPPRESSION: the closer buggy draws the cycle off the building frame behind it", () => {
    const frame: FightTurret = {
      id: "gp-pt-thunder-9", kind: "thunder-turret", x: 560, z: 0, hp01: 1, building: true, buildHits: 0, holder: "enemy",
    };
    const buggy = buggyAt(500, 0); // 60 m in front of the frame, both outside the Thunder's dead zone
    const f = fightWith([buggy], "veh-fire", [frame]);
    const gun = { x: 0, z: 0, kind: "thunder-turret" as const };
    const pick = pickTurretTarget(f, gun, [], { includeTurrets: true });
    expect(pick?.type).toBe("vehicle"); // the machine, not the frame — closest is closest
    turretShoot(f, gun, null, pick!.x, pick!.z, []);
    expect(buggy.hullUnits).toBe(2.0); // the buggy ate the cycle
    expect(frame.buildHits).toBe(0); // the frame's build clock ran untouched
    expect(frame.hp01).toBe(1);
    // The control: with no machine in front of it, the building
    // frame IS the lawful pick (the raid law — it can be junked
    // where it stands).
    const f2 = fightWith([], "veh-fire", [{ ...frame }]);
    expect(pickTurretTarget(f2, gun, [], { includeTurrets: true })?.type).toBe("turret");
  });

  test("the stance gates: aligned, neutral and own machines are never picked — even standing closest", () => {
    for (const holder of ["aligned", "other", "mine", "none"] as const) {
      const f = fightWith([buggyAt(50, 0, { holder })]);
      expect(pickTurretTarget(f, chaingun, [])).toBeNull();
    }
    // An aligned machine at 50 m does not shield the lawful target behind it.
    const f = fightWith([buggyAt(50, 0, { holder: "aligned" })]);
    const m = f.members[0];
    m.x = 300;
    m.z = 0;
    expect(pickTurretTarget(f, chaingun, [])?.type).toBe("member");
    // A wreck is never re-picked.
    const f2 = fightWith([buggyAt(50, 0, { hullUnits: 0 })]);
    const m2 = f2.members[0];
    m2.x = 300;
    m2.z = 0;
    expect(pickTurretTarget(f2, chaingun, [])?.type).toBe("member");
  });

  test("an aloft ship is no ground target — the sky is flak's war", () => {
    const f = fightWith([shipAt(60, 0, { holder: "enemy", altitudeM: 120 })]);
    expect(pickTurretTarget(f, chaingun, [])).toBeNull();
    expect(pickTurretTarget(f, chaingun, [], { includeTurrets: true })).toBeNull();
  });

  test("a gun inside its dead zone reads past the close body to the far one", () => {
    const f = fightWith([buggyAt(500, 0)]); // inside a Trebuchet's 800
    const m = f.members[0];
    m.x = 900; // outside it
    m.z = 0;
    const pick = pickTurretTarget(f, { x: 0, z: 0, kind: "trebuchet" }, []);
    expect(pick?.type).toBe("member");
    expect(pick?.dist).toBe(900);
  });
});

describe("THE LADDER vs MOVERS — the raid kit's one ladder, priced on machines", () => {
  test("a rolling buggy walks out of a Thunder's blast; a Thresher salvo seeks most of the walk back", () => {
    // Standing control first: both price full at the center.
    const still = buggyAt(600, 0);
    const fStill = fightWith([still]);
    turretShoot(fStill, { x: 0, z: 0, kind: "thunder-turret" }, null, 600, 0, []);
    expect(still.hullUnits).toBe(2.0);
    // Rolling at 16 m/s: the ballistic shell's flight (600/90 s)
    // leaves her 107 m past the aim — outside the 20 m blast.
    const rolling = buggyAt(600, 0, { vx: 16 });
    const fRoll = fightWith([rolling]);
    expect(turretShoot(fRoll, { x: 0, z: 0, kind: "thunder-turret" }, null, 600, 0, [])).toBe(0);
    expect(rolling.hullUnits).toBe(3.0);
    // The seeker leaves only 8% of the walk uncorrected: 4.8 m of
    // drift, priced on the falloff's 0.72 ring.
    const rolling2 = buggyAt(600, 0, { vx: 16 });
    const fSeek = fightWith([rolling2]);
    const dealt = turretShoot(fSeek, { x: 0, z: 0, kind: "rocket-turret" }, null, 600, 0, []);
    expect(dealt).toBeCloseTo(0.6 * 0.72, 5);
    expect(rolling2.hullUnits).toBeCloseTo(3.0 - 0.432, 5);
  });

  test("direct fire rolls the ladder too: a Plasma keeps its price on a roller far better than a Chaingun", () => {
    const countHits = (kind: "plasma-lance" | "chaingun"): number => {
      const buggy = buggyAt(120, 0, { vx: 16 });
      const f = fightWith([buggy], "veh-ladder");
      let hits = 0;
      for (let i = 0; i < 60; i++) {
        buggy.hullUnits = 3.0; // a fresh hull for every shot — the count is the ladder's, not the wreck's
        if (turretShoot(f, { x: 0, z: 0, kind }, null, 120, 0, [], buggy) > 0) hits++;
      }
      return hits;
    };
    const plasma = countHits("plasma-lance"); // fast round: factor ~0.79 at this range and pace
    const chain = countHits("chaingun"); // ballistic slugs: factor at the 0.25 floor
    expect(plasma).toBeGreaterThan(30);
    expect(chain).toBeLessThan(45);
    expect(plasma).toBeGreaterThan(chain + 15); // the ordering is the law: fast beats ballistic, plainly
  });
});

describe("ONE HULL — the exchange and the shells spend the same pool", () => {
  test("a seated buggy's exchange verdict writes into the entity; a shell after it prices what is left", () => {
    const buggy = buggyAt(500, 0, { holder: "mine", seated: true });
    const f = fightWith([buggy], "veh-pool");
    const m = f.members[0];
    m.x = 510; // a rifle in range of the seated hero
    m.z = 0;
    // Step at the frame grain, threading the pool through the
    // verdicts exactly as the view threads it through the machine:
    // each step's stamp is the hull the last verdict left.
    let pool = 3.0;
    let hit: ReturnType<typeof vehEvents>[number] | undefined;
    for (let t = 0; t < 3 && !hit; t += 1 / 30) {
      const evs = stepFight(f, 1 / 30, { x: 500, z: 0, yaw: 0, pitch: 0 }, [], undefined, {
        heroVehicleHullUnits: pool,
      });
      for (const ev of evs) {
        if (ev.type === "vehicle-hit") {
          hit = ev;
          pool = ev.vehicleHullUnits ?? 0;
        }
      }
    }
    expect(hit).toBeDefined();
    expect(hit!.vehicleId).toBe("buggy"); // the entity's own verdict, named
    expect(buggy.hullUnits).toBe(hit!.vehicleHullUnits); // the write-back agrees — one hull
    expect(f.heroHp01).toBe(1); // the hull held the volley; the man is untouched
    const afterExchange = buggy.hullUnits;
    turretShoot(f, { x: -400, z: 0, kind: "trebuchet" }, null, 500, 0, []);
    expect(buggy.hullUnits).toBeCloseTo(afterExchange - 0.75, 10); // priced from what was LEFT, not reset
  });
});

// ---- FLAK — the anti-air law ------------------------------------------------

const ME = "me-colony";
const ctrl = (colonyId: string) => ({ colonyId, colonyName: colonyId, worldId: "w" });
function flakBunker(id: string, colonyId: string | null, depot: number): Bunker {
  return {
    id, sectorId: "sec", x: 0.5, y: 0.5, depth: "front", size: "bastion",
    controller: colonyId ? ctrl(colonyId) : null, emplaced: [], depot,
  } as unknown as Bunker;
}
function flakScene(): { scene: GroundScene; bh: Beachhead } {
  const box: GroundBox = {
    id: "gt-bk-chorus-7", kind: "turret", cx: 0, cz: 0, hw: 0.85, hd: 0.85,
    height: 2, tex: 0, bunkerId: "bk-chorus", kitKind: "flak-turret",
  };
  const scene: GroundScene = {
    boxes: [box],
    spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
    door: { x: 0, z: 125 },
    bunkerCount: 1, turretCount: 1, rockCount: 0, demo: false,
  };
  const bh = {
    id: "bh-flak", name: "Flak", worldId: "w", sectors: [], columns: [], columnSeq: 0,
    createdAt: 0, lastAdvanceAt: 0, bunkers: [flakBunker("bk-chorus", "chorus", 500)],
  } as unknown as Beachhead;
  return { scene, bh };
}
function flakRig(vehicles: FightVehicle[]) {
  const { scene, bh } = flakScene();
  const supply = new Map<string, FightTurretSupply>();
  const auto = createTurretAutoState(scene, bh, ME, supply);
  const fight = createFight(scene, "flak-test", 0, [], vehicles);
  return { auto, supply, fight, scene };
}
function runAuto(r: { auto: TurretAutoState; supply: Map<string, FightTurretSupply>; fight: FightState; scene: GroundScene }, seconds: number): TurretAutoEvent[] {
  const out: TurretAutoEvent[] = [];
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) {
    r.fight.t += 0.05;
    stepTurretAuto(r.auto, r.supply, r.fight, r.scene.boxes);
    out.push(...drainTurretAutoEvents(r.auto));
  }
  return out;
}
const flakFired = (evs: TurretAutoEvent[]) =>
  evs.filter((e): e is Extract<TurretAutoEvent, { type: "fired" }> => e.type === "fired" && e.kind === "flak-turret");

describe("FLAK — anti-air only (owner, Nov 12 2026)", () => {
  test("the burst is 25 points through the one scale; the Scout dies on the 20th, the pilot alive", () => {
    expect(judgeUnitsToPoints(FLAK_BURST_DAMAGE)).toBe(25);
    const ship = shipAt(300, 40, { altitudeM: 80 });
    const f = fightWith([ship]);
    const gun = { x: 0, z: 0, kind: "flak-turret" as const, holder: "chorus" as const };
    for (let i = 0; i < 19; i++) expect(flakFire(f, gun)).toBeCloseTo(0.25, 10);
    expect(judgeUnitsToPoints(ship.hullUnits)).toBe(25); // one burst of life left
    expect(flakFire(f, gun)).toBeCloseTo(0.25, 10);
    expect(ship.hullUnits).toBe(0);
    expect(vehEvents(f, "vehicle-down").length).toBe(1);
    expect(vehEvents(f, "vehicle-down")[0].vehicleId).toBe("ship");
    expect(f.heroHp01).toBe(1); // THE PILOT IS ALIVE — a hull verdict is never a man's death
    expect(flakFire(f, gun)).toBe(0); // a wreck in the sky is not re-engaged
  });

  test("the sky pass flies the bursts on the ruled 3 s clock and stops at the wreck", () => {
    const ship = shipAt(300, 40, { altitudeM: 80 });
    const r = flakRig([ship]);
    expect(r.auto.flak.length).toBe(1);
    expect(r.auto.flak[0].holder).toBe("chorus");
    const evs = runAuto(r, 75); // 20 bursts at ~3 s — the kill lands inside the window
    const bursts = flakFired(evs);
    expect(bursts.length).toBe(20);
    expect(bursts.every((b) => Math.abs(b.dmg - 0.25) < 1e-9)).toBe(true);
    expect(ship.hullUnits).toBe(0);
    // The clock: first burst inside the first cycle; gaps ride the
    // jittered 3 s (0.92–1.08), never a shared volley.
    const times: number[] = [];
    // (re-derive burst times from a second identical run — the
    // streams are deterministic, and the count above already
    // proved the kill; here the CADENCE is the pin.)
    const r2 = flakRig([shipAt(300, 40, { altitudeM: 80 })]);
    let t = 0;
    for (let i = 0; i < Math.ceil(12 / 0.05); i++) {
      r2.fight.t += 0.05;
      t = r2.fight.t;
      stepTurretAuto(r2.auto, r2.supply, r2.fight, r2.scene.boxes);
      if (flakFired(drainTurretAutoEvents(r2.auto)).length > 0) times.push(t);
    }
    expect(times.length).toBeGreaterThan(2); // >= 3 bursts in the window (declared matchers only)
    expect(times[0]).toBeLessThan(FLAK_CYCLE_S + 0.1); // first burst inside the first cycle + a step grain
    for (let i = 1; i < times.length; i++) {
      const gap = times[i] - times[i - 1];
      expect(gap).toBeGreaterThan(FLAK_CYCLE_S * 0.9 - 0.05);
      expect(gap).toBeLessThan(FLAK_CYCLE_S * 1.1 + 0.05);
    }
    // The depot paid the flak's feed for exactly the bursts fired.
    const ledger = r.supply.get("bk-chorus")!.ledger;
    expect(ledger.frontStockpile).toBe(500 - turretFeedPerShot("flak-turret") * 20);
  });

  test("flak NEVER fires at a ground target — a long window over men, machines and a parked ship", () => {
    const groundBuggy = buggyAt(200, 0); // an enemy machine, on the ground
    const parkedShip = shipAt(-200, 0); // ON the ground: altitude 0
    const r = flakRig([groundBuggy, parkedShip]);
    const m = r.fight.members[0];
    m.x = 150;
    m.z = 0;
    const evs = runAuto(r, 120);
    expect(flakFired(evs).length).toBe(0);
    expect(evs.filter((e) => e.type === "silent").length).toBe(0); // it never even reached for a shot
    expect(groundBuggy.hullUnits).toBe(3.0);
    expect(parkedShip.hullUnits).toBe(5.0);
    expect(m.hp01).toBe(1);
    // The judge agrees at every door: no target, no price, no pick.
    expect(flakTargetFor(r.fight, { x: 0, z: 0, holder: "chorus" })).toBeNull();
    expect(turretShoot(r.fight, { x: 0, z: 0, kind: "flak-turret" }, m, m.x, m.z, r.scene.boxes)).toBe(0);
    expect(m.hp01).toBe(1);
    expect(pickTurretTarget(r.fight, { x: 0, z: 0, kind: "flak-turret" }, r.scene.boxes)).toBeNull();
  });

  test("the dead band: inside 150 m slant the burst never arms; outside it, the sky is priced", () => {
    const near = shipAt(80, 0, { altitudeM: 60 }); // slant 100 — inside the band
    const f = fightWith([near]);
    const gun = { x: 0, z: 0, kind: "flak-turret" as const, holder: "chorus" as const };
    expect(flakTargetFor(f, gun)).toBeNull();
    expect(flakFire(f, gun)).toBe(0);
    expect(near.hullUnits).toBe(5.0);
    const far = shipAt(160, 0, { altitudeM: 120 }); // slant 200 — lawful sky
    const f2 = fightWith([far]);
    expect(flakFire(f2, gun)).toBeCloseTo(0.25, 10);
  });

  test("the zenith cone: directly overhead the mount cannot follow; off the cone it bears", () => {
    const overhead = shipAt(10, 0, { altitudeM: 200 }); // 2.9 deg off vertical — inside the 20 deg cone (PENCIL width)
    const f = fightWith([overhead]);
    const gun = { x: 0, z: 0, kind: "flak-turret" as const, holder: "chorus" as const };
    expect(flakTargetFor(f, gun)).toBeNull();
    expect(flakFire(f, gun)).toBe(0);
    const offCone = shipAt(100, 0, { altitudeM: 200 }); // 26.6 deg off vertical — trackable
    const f2 = fightWith([offCone]);
    expect(flakFire(f2, gun)).toBeCloseTo(0.25, 10);
  });

  test("weaving changes nothing vs flak — while the ladder plainly saves the same hull from a Thunder", () => {
    const gun = { x: 0, z: 0, kind: "flak-turret" as const, holder: "chorus" as const };
    const still = shipAt(300, 40, { altitudeM: 80 });
    const weaving = shipAt(300, 40, { altitudeM: 80, vx: 30, vz: -12 });
    expect(flakFire(fightWith([still]), gun)).toBeCloseTo(0.25, 10);
    expect(flakFire(fightWith([weaving]), gun)).toBeCloseTo(0.25, 10); // the cloud does not miss
    // The same hull ON THE GROUND (her takeoff roll) under a Thunder:
    // standing, she eats the designated 100; rolling at 16 m/s she
    // walks out of the blast entirely — the ladder's relief, real
    // against a ballistic shell, absent against the cloud.
    const parked = shipAt(600, 0, { altitudeM: 0 });
    turretShoot(fightWith([parked]), { x: 0, z: 0, kind: "thunder-turret" }, null, 600, 0, []);
    expect(parked.hullUnits).toBe(4.0);
    const rolling = shipAt(600, 0, { altitudeM: 0, vx: 16 });
    expect(turretShoot(fightWith([rolling]), { x: 0, z: 0, kind: "thunder-turret" }, null, 600, 0, [])).toBe(0);
    expect(rolling.hullUnits).toBe(5.0);
  });

  test("the pact holds in the sky too: an aligned ship is never engaged, nor one's own", () => {
    const gun = { x: 0, z: 0, kind: "flak-turret" as const, holder: "chorus" as const };
    const aligned = shipAt(300, 40, { altitudeM: 80, holder: "aligned" });
    expect(flakFire(fightWith([aligned]), gun)).toBe(0);
    const ownShip = shipAt(300, 40, { altitudeM: 80, holder: "enemy" }); // same side as the gun
    expect(flakFire(fightWith([ownShip]), gun)).toBe(0);
    const neutral = shipAt(300, 40, { altitudeM: 80, holder: "other" });
    expect(flakFire(fightWith([neutral]), gun)).toBe(0);
  });
});
