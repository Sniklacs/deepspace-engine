// turret-vs-vehicle-drive.ts — TURRETS vs VEHICLES at module layer
// (bun): the owner's evening (Nov 12 2026) walked the way the game
// runs it — real machines (createBuggy / createShip), the fight's
// vehicle entities stamped from them the way GroundView stamps
// them, verdicts applied back through the vehicle-HP doors.
//
//   A. THE RACE: a buggy rolls from 1,100 m into a siege battery —
//      rolling, she walks out of the lob's blast (the ladder);
//      stopped to trade fire, the Trebuchet prices her — until she
//      crosses inside 800 m and the great gun goes blind (the dead
//      zone), the backup Thunder prices her until she crosses 400,
//      and the Chaingun finishes the hull point-blank. She wrecks;
//      the driver never spends a point.
//   B. SUPPRESSION: the ground's own chaingun, on its auto clock,
//      picks the enemy buggy standing closer than the troops —
//      and prices it, through the same doors.
//   C. THE SKY: an enemy flak battery works a Scout ALOFT on the
//      ruled 3 s clock — 25 a burst, no weaving out of the cloud —
//      and she goes down on the 20th burst, pilot alive.
//   D. THE PARKED SHIP: a God's Eye on a parked command ship
//      prices her hull where she sits; the second strike downs
//      her — and no hero anywhere bleeds for a machine's verdict.
//
// Run: bun flow-check/turret-vs-vehicle-drive.ts  (exit 1 on failure)
import type { Beachhead, Bunker } from "../src/game/war/beachheads";
import {
  createFight,
  godsEyeStrike,
  turretShoot,
  type FightState,
  type FightVehicle,
} from "../src/game/ground/ground-fight";
import type { GroundBox, GroundScene } from "../src/game/ground/ground-model";
import {
  buggyDestroyed,
  buggyHullPoints,
  buggyJudgeHullUnits,
  buggySetJudgeHull,
  createBuggy,
  type BuggyState,
} from "../src/game/ground/vehicles";
import {
  createShip,
  shipDestroyed,
  shipHullPoints,
  shipInGroundFight,
  shipJudgeHullUnits,
  shipSetJudgeHull,
  type ShipState,
} from "../src/game/ground/ship-flight";
import { forwardVec } from "../src/game/ground/ground-model";
import {
  createTurretAutoState,
  drainTurretAutoEvents,
  stepTurretAuto,
  type TurretAutoEvent,
} from "../src/game/ground/ground-turret-auto";
import type { FightTurretSupply } from "../src/game/ground/ground-fight";

let legs = 0;
let failed = 0;
function leg(name: string, ok: boolean, detail = "") {
  legs++;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const SCENE: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};
function quietFight(seed: string, vehicles: FightVehicle[]): FightState {
  const f = createFight(SCENE, seed, 0, [], vehicles);
  for (const m of f.members) {
    m.x = 4000;
    m.z = 4000;
  }
  return f;
}
/** The view's stamp: a fight entity read fresh from a real buggy. */
function buggyEntity(b: BuggyState, holder: FightVehicle["holder"], seated = false): FightVehicle {
  const fwd = forwardVec(b.heading);
  return {
    id: "buggy", kind: "buggy", x: b.x, z: b.z,
    vx: fwd.x * b.speed, vz: fwd.z * b.speed,
    hullUnits: buggyJudgeHullUnits(b), holder, seated,
  };
}
function shipEntity(s: ShipState, holder: FightVehicle["holder"], seated = false): FightVehicle {
  const fwd = forwardVec(s.heading);
  return {
    id: "ship", kind: "ship", x: s.x, z: s.z,
    vx: fwd.x * s.speed, vz: fwd.z * s.speed,
    altitudeM: s.altitudeM,
    hullUnits: shipJudgeHullUnits(s), holder, seated,
  };
}
/** Apply a fight's pending vehicle verdicts to the real machines
 *  (the view's drain, at module layer) and clear them. */
function applyVerdicts(f: FightState, buggy?: BuggyState, ship?: ShipState) {
  for (const ev of f.events) {
    if (ev.type !== "vehicle-hit" && ev.type !== "vehicle-down") continue;
    if (ev.vehicleId === "buggy" && buggy) buggySetJudgeHull(buggy, ev.vehicleHullUnits ?? 0);
    if (ev.vehicleId === "ship" && ship) shipSetJudgeHull(ship, ev.vehicleHullUnits ?? 0);
  }
  f.events.length = 0;
}

// ---- A. THE RACE ---------------------------------------------------------------
{
  const buggy = createBuggy(1100, 0, -Math.PI / 2); // facing -x, toward the guns
  buggy.speed = 16;
  const ent = buggyEntity(buggy, "mine", true);
  const f = quietFight("drive-race", [ent]);
  const treb = { x: 0, z: 0, kind: "trebuchet" as const };
  const thunder = { x: 0, z: 0, kind: "thunder-turret" as const };
  const chain = { x: 0, z: 0, kind: "chaingun" as const };
  const restamp = () => Object.assign(ent, buggyEntity(buggy, "mine", true));

  buggy.x = 900; // rolling at full pace: the lob's long flight leaves her 160 m past the aim
  restamp();
  const walkedOut = turretShoot(f, treb, null, buggy.x, 0, []);
  leg("A0 rolling at 16 m/s, she walks out of the Trebuchet's blast entirely", walkedOut === 0 && buggyHullPoints(buggy) === 300);

  buggy.speed = 0; // she stops to trade fire — and standing, she is priced
  restamp();
  turretShoot(f, treb, null, buggy.x, 0, []);
  applyVerdicts(f, buggy);
  leg("A1 stopped at 900 m, the Trebuchet prices her 75", buggyHullPoints(buggy) === 225, `hull ${buggyHullPoints(buggy)}`);

  buggy.x = 810;
  restamp();
  turretShoot(f, treb, null, buggy.x, 0, []);
  applyVerdicts(f, buggy);
  leg("A2 at 810 m a second shell lands", buggyHullPoints(buggy) === 150, `hull ${buggyHullPoints(buggy)}`);

  buggy.speed = 16;
  buggy.x = 790; // across the line — inside the 800 m dead zone
  restamp();
  const refused = turretShoot(f, treb, null, buggy.x, 0, []);
  leg("A3 at 790 m the Trebuchet cannot fire at her at all", refused === 0 && buggyHullPoints(buggy) === 150);

  buggy.speed = 0; // she stops to shoot back — the backup gun prices her standing
  buggy.x = 600;
  restamp();
  turretShoot(f, thunder, null, buggy.x, 0, []);
  applyVerdicts(f, buggy);
  leg("A4 the backup Thunder still bears at 600 m — 100 more", buggyHullPoints(buggy) === 50, `hull ${buggyHullPoints(buggy)}`);

  buggy.x = 390; // inside the Thunder's 400 too
  restamp();
  const blind = turretShoot(f, thunder, null, buggy.x, 0, []);
  leg("A5 at 390 m the Thunder is blind as well", blind === 0 && buggyHullPoints(buggy) === 50);

  const dealt = turretShoot(f, chain, null, buggy.x, buggy.z, [], ent);
  applyVerdicts(f, buggy);
  leg("A6 the Chaingun, flat-trajectory, prices her point-blank", dealt > 0 && buggyHullPoints(buggy) === 2, `hull ${buggyHullPoints(buggy)}`);
  turretShoot(f, chain, null, buggy.x, buggy.z, [], ent);
  applyVerdicts(f, buggy);
  leg("A7 she wrecks under the Chaingun — and the driver never spent a point",
    buggyDestroyed(buggy) && f.heroHp01 === 1, `destroyed ${buggyDestroyed(buggy)}, hero ${f.heroHp01}`);
}

// ---- B. SUPPRESSION — the auto guns pick the machine --------------------------------
{
  const ME = "me-colony";
  const ctrl = (colonyId: string) => ({ colonyId, colonyName: colonyId, worldId: "w" });
  const bunker = (id: string, colonyId: string, depot: number): Bunker =>
    ({ id, sectorId: "sec", x: 0.5, y: 0.5, depth: "front", size: "bastion", controller: ctrl(colonyId), emplaced: [], depot }) as unknown as Bunker;
  const box: GroundBox = {
    id: "gt-bk-1-0", kind: "turret", cx: 0, cz: 0, hw: 0.85, hd: 0.85, height: 2, tex: 0,
    bunkerId: "bk-1", kitKind: "chaingun",
  };
  const scene: GroundScene = { ...SCENE, boxes: [box], demo: false };
  const bh = {
    id: "bh-drive", name: "Drive", worldId: "w", sectors: [], columns: [], columnSeq: 0,
    createdAt: 0, lastAdvanceAt: 0, bunkers: [bunker("bk-1", ME, 500)],
  } as unknown as Beachhead;
  const enemyBuggy = createBuggy(60, 0, Math.PI / 2);
  const ent = buggyEntity(enemyBuggy, "enemy");
  const supply = new Map<string, FightTurretSupply>();
  const auto = createTurretAutoState(scene, bh, ME, supply);
  const f = createFight(scene, "drive-supp", 0, [], [ent]);
  f.members.forEach((m, i) => {
    if (i === 0) { m.x = 120; m.z = 0; } else { m.x = 4000; m.z = 4000; }
  });
  let firstFired: Extract<TurretAutoEvent, { type: "fired" }> | undefined;
  for (let i = 0; i < 40 && !firstFired; i++) {
    f.t += 0.05;
    stepTurretAuto(auto, supply, f, scene.boxes);
    firstFired = drainTurretAutoEvents(auto).find(
      (e): e is Extract<TurretAutoEvent, { type: "fired" }> => e.type === "fired",
    );
  }
  leg("B1 the battery's first auto shot resolves on the closer machine, not the troops",
    firstFired?.vehicleId === "buggy" && firstFired?.memberId === null,
    `vehicleId ${firstFired?.vehicleId}`);
  applyVerdicts(f, enemyBuggy);
  leg("B2 the enemy buggy's real hull took the chaingun's price", buggyHullPoints(enemyBuggy) === 300 - 48, `hull ${buggyHullPoints(enemyBuggy)}`);
  leg("B3 the troop behind her was never priced", f.members[0].hp01 === 1);
}

// ---- C. THE SKY — flak works a Scout aloft ------------------------------------------
{
  const ctrl = (colonyId: string) => ({ colonyId, colonyName: colonyId, worldId: "w" });
  const bunker = (id: string, colonyId: string, depot: number): Bunker =>
    ({ id, sectorId: "sec", x: 0.5, y: 0.5, depth: "front", size: "bastion", controller: ctrl(colonyId), emplaced: [], depot }) as unknown as Bunker;
  const box: GroundBox = {
    id: "gt-bk-chorus-7", kind: "turret", cx: 0, cz: 0, hw: 0.85, hd: 0.85, height: 2, tex: 0,
    bunkerId: "bk-chorus", kitKind: "flak-turret",
  };
  const scene: GroundScene = { ...SCENE, boxes: [box], demo: false, bunkerCount: 1, turretCount: 1 };
  const bh = {
    id: "bh-drive-flak", name: "DriveFlak", worldId: "w", sectors: [], columns: [], columnSeq: 0,
    createdAt: 0, lastAdvanceAt: 0, bunkers: [bunker("bk-chorus", "chorus", 500)],
  } as unknown as Beachhead;
  const scout = createShip(300, 40, 0, "pilot-1");
  scout.mode = "flying";
  scout.altitudeM = 40; // under the ground fight's ceiling — in flak's sky
  scout.speed = 25; // weaving the whole way down: it will not matter
  leg("C0 the Scout stands in the ground fight's sky", shipInGroundFight(scout) && shipHullPoints(scout) === 500);
  const ent = shipEntity(scout, "mine", true);
  const supply = new Map<string, FightTurretSupply>();
  const auto = createTurretAutoState(scene, bh, "me-colony", supply);
  const f = createFight(scene, "drive-flak", 0, [], [ent]);
  for (const m of f.members) { m.x = 4000; m.z = 4000; }
  let bursts = 0;
  let firstBurstAt = -1;
  for (let i = 0; i < Math.ceil(90 / 0.05) && !shipDestroyed(scout); i++) {
    f.t += 0.05;
    Object.assign(ent, shipEntity(scout, "mine", true)); // the view's stamp
    stepTurretAuto(auto, supply, f, scene.boxes);
    const fired = drainTurretAutoEvents(auto).filter(
      (e): e is Extract<TurretAutoEvent, { type: "fired" }> => e.type === "fired" && e.kind === "flak-turret",
    );
    if (fired.length && firstBurstAt < 0) firstBurstAt = f.t;
    bursts += fired.length;
    applyVerdicts(f, undefined, scout);
  }
  leg("C1 the first burst lands inside the first 3 s cycle", firstBurstAt > 0 && firstBurstAt <= 3.05, `at ${firstBurstAt.toFixed(2)}s`);
  leg("C2 she goes down on the 20th burst — weaving bought her nothing", bursts === 20 && shipDestroyed(scout), `${bursts} bursts`);
  leg("C3 the pilot is alive: no machine verdict ever priced the man", f.heroHp01 === 1);
  leg("C4 the wreck is a wreck in the ship's own book", scout.mode === "down" && shipHullPoints(scout) === 0);
}

// ---- D. THE PARKED SHIP under the Eye --------------------------------------------------
{
  const ship = createShip(1000, 0, 0, "pilot-1");
  ship.mode = "parked";
  const ent = shipEntity(ship, "mine");
  const f = quietFight("drive-parked", [ent]);
  godsEyeStrike(f, 1000, 0);
  applyVerdicts(f, undefined, ship);
  leg("D1 a God's Eye at her center leaves the parked ship 250 of 500", shipHullPoints(ship) === 250, `hull ${shipHullPoints(ship)}`);
  Object.assign(ent, shipEntity(ship, "mine"));
  godsEyeStrike(f, 1000, 0);
  applyVerdicts(f, undefined, ship);
  leg("D2 the second strike downs her where she sits — hero untouched",
    shipDestroyed(ship) && ship.mode === "down" && f.heroHp01 === 1);
}

console.log(`\n${legs - failed}/${legs} legs pass`);
process.exit(failed ? 1 : 0);
