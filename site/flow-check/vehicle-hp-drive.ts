// vehicle-hp-drive.ts — the VEHICLE HIT POINTS journey at module
// layer (bun). The owner's evening, walked the way a raid runs it:
//
//   1. a fresh buggy reads 300 — a God's Eye leaves her at 50 and
//      she bugs out (drives off hurt, mends under her engineer);
//   2. the same buggy, caught in the open, takes the Chorus's fire
//      THROUGH THE HULL in a real ground fight — the driver never
//      spends a point while she stands, she wrecks, and he walks
//      away from the wreck on his own two feet;
//   3. the wreck is towed home by the carrier and stands by the
//      door, still a wreck (repair-or-salvage is the named gap);
//   4. the Scout reads 500 — caught low by ground fire she spends
//      her paper hull at the ruled rate (Thunder 100 a hit) and
//      goes down on the fifth;
//   5. at the fitting desk her one gun is the law: a Thunder Turret
//      is refused in plain words, the Chaingun fits.
//
// Run: bun flow-check/vehicle-hp-drive.ts   (exit 1 on any failure)
import {
  BUGGY_HP_MAX,
  buggyDestroyed,
  buggyHullPoints,
  buggyJudgeHullUnits,
  buggySetJudgeHull,
  buggyTakePointsHit,
  createBuggy,
  stepBuggyRepairTrickle,
} from "../src/game/ground/vehicles";
import {
  SHIP_HP_MAX,
  createShip,
  shipHullPoints,
  shipTakePointsHit,
  takeOff,
} from "../src/game/ground/ship-flight";
import { GODS_EYE_DAMAGE, createFight, stepFight, type StepFightOpts } from "../src/game/ground/ground-fight";
import type { GroundScene, Pose } from "../src/game/ground/ground-model";
import { judgeUnitsToPoints } from "../src/game/ground/vehicle-hp";
import { buggyFromRecord, vehicleMachinesOf } from "../src/game/vehicle-persistence";
import {
  callTow,
  carrierLoadBuggy,
  refreshRecovery,
  type RecoveryHolder,
} from "../src/game/recovery";
import { applyVehicleFit, loadRack, type VehicleFitHolder } from "../src/game/vehicle-loadouts";

let legs = 0;
let failed = 0;
function leg(name: string, ok: boolean, detail = "") {
  legs++;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const EYE = judgeUnitsToPoints(GODS_EYE_DAMAGE); // 250
const THUNDER = 100;

// ---- 1. the buggy and the Eye -------------------------------------------------
{
  const b = createBuggy(0, 0, 0);
  leg("a fresh buggy reads 300 hit points", buggyHullPoints(b) === BUGGY_HP_MAX, `${buggyHullPoints(b)}`);
  buggyTakePointsHit(b, EYE);
  leg("a God's Eye direct hit leaves her at 50", buggyHullPoints(b) === 50, `${buggyHullPoints(b)} left`);
  leg("at 50 she is no wreck — she bugs out", !buggyDestroyed(b));
  stepBuggyRepairTrickle(b, 60, 0.1);
  leg("her riding engineer mends her on the road home", buggyHullPoints(b) === 80, `${buggyHullPoints(b)} after a minute`);
}

// ---- 2. through the hull, in a real fight --------------------------------------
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
let wreckRecord: ReturnType<typeof vehicleMachinesOf> | null = null;
{
  const b = createBuggy(HERO.x, HERO.z, 0);
  const f = createFight(SCENE, "veh-hp-drive");
  f.members.forEach((m, i) => {
    m.x = (i - 2) * 3;
    m.z = HERO.z - 20;
  });
  let downSeen = false;
  let manUntouched = true;
  const dt = 1 / 30;
  for (let t = 0; t < 240 && !downSeen; t += dt) {
    const opts: StepFightOpts = { heroVehicleHullUnits: buggyJudgeHullUnits(b) };
    const evs = stepFight(f, dt, HERO, [], undefined, opts);
    for (const ev of evs) {
      if (ev.type === "vehicle-hit") buggySetJudgeHull(b, ev.vehicleHullUnits ?? 0);
      if (ev.type === "vehicle-down") downSeen = true;
    }
    if (!downSeen && f.heroHp01 !== 1) manUntouched = false;
  }
  leg("Chorus fire spends the HULL, never the man, while she stands", manUntouched && downSeen);
  leg("she wrecks under their fire", buggyDestroyed(b) && buggyHullPoints(b) === 0);
  leg("the driver is alive on foot — the fight goes on without her", f.phase === "fighting" && f.heroHp01 > 0.9, `hero at ${Math.round(f.heroHp01 * 100)}%`);
  wreckRecord = vehicleMachinesOf(b, null, "home");
  const restored = buggyFromRecord(wreckRecord.buggy!);
  leg("the save restores the wreck exactly — spent hull, destroyed", buggyDestroyed(restored) && buggyHullPoints(restored) === 0);
}

// ---- 3. the tow -----------------------------------------------------------------
{
  const holder = {
    gameId: "drive",
    playerName: "Drive",
    resources: { supplies: 0 },
    vehicleMachines: {
      buggy: wreckRecord!.buggy,
      ship: { groundId: "home", x: 60, z: 60, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
    },
    recovery: null,
    crates: [],
    log: [],
    homeGround: { id: "home" },
  } as unknown as RecoveryHolder;
  const r = callTow(holder, 1_000_000);
  leg("the tow rolls for the wreck", r.ok === true, r.note ?? r.error ?? "");
  const settled = refreshRecovery(holder, 1_000_000 + 10 * 60_000);
  const home = holder.vehicleMachines?.buggy;
  leg(
    "the wreck comes home on the carrier and stands by the door, still a wreck",
    settled.includes("tow-home") && !!home && home.destroyed === true && (home.hull01 ?? 1) <= 0,
  );
  const load = carrierLoadBuggy(holder, 2_000_000);
  leg("a wreck does NOT drive aboard — the tow is her only road (refused plainly)", load.ok === false, load.error ?? "");
}

// ---- 4. the Scout under ground fire ---------------------------------------------
{
  const s = createShip(0, 0, 0, "hero-1");
  leg("a fresh Scout reads 500 hit points", shipHullPoints(s) === SHIP_HP_MAX, `${shipHullPoints(s)}`);
  takeOff(s);
  s.altitudeM = 30;
  let hits = 0;
  while (s.mode !== "down" && hits < 10) {
    shipTakePointsHit(s, THUNDER);
    hits++;
  }
  leg("Thunder fire spends her at 100 a hit — down on the fifth", hits === 5 && s.mode === "down", `${hits} hits, ${shipHullPoints(s)} left`);
}

// ---- 5. the fitting desk ----------------------------------------------------------
{
  const h = {
    resources: { hazmat: 4, mechkit: 2, skmech: 1, armorkit: 6, supplies: 500 },
    turretPacks: { packs: { "thunder-turret": 1, chaingun: 1 }, building: [], fielded: [] },
    leaders: [{ id: "leader-eng", specialty: "engineer" }],
    earnedHeroes: [{ id: "hero-1" }],
    prologue: { heroes: [{ id: "hero-1" }] },
  } as unknown as VehicleFitHolder;
  loadRack(h, "ship", { type: "pack", id: "thunder-turret" }, 1);
  const heavy = applyVehicleFit(h, "ship", { type: "fit-gun", kind: "thunder-turret" }, { atBase: true });
  leg("a Thunder Turret is refused for the Scout, in plain words", heavy.ok === false && (heavy.error ?? "").includes("paper bag"));
  loadRack(h, "ship", { type: "pack", id: "chaingun" }, 1);
  const chain = applyVehicleFit(h, "ship", { type: "fit-gun", kind: "chaingun" }, { atBase: true });
  leg("the Chaingun — her one gun — fits", chain.ok === true, chain.note ?? chain.error ?? "");
}

console.log(`\n${legs - failed}/${legs} legs pass`);
process.exit(failed > 0 ? 1 : 0);
