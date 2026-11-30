// raid-kit-drive.ts — the RAID KIT journey at module layer (bun).
//
// The five laws (owner, Nov 12 2026) walked end-to-end against the
// real modules, the way a raid's first minutes run them:
//   1. a pack deploys → builds in 30 s flat → two hits while
//      building junk it → the wreck stands and never completes;
//   2. a designation seeds the vehicle lock → it holds in range +
//      sight → cover breaks it (fire is never pulled here — the
//      module holds and prices only);
//   3. the ladder prices a crossing man per round class;
//   4. the planted Longeye (live after its own 30 s build) extends
//      presence radar → wrecked, the coverage is gone;
//   5. the crosshair's rangefinder words + terrain strike.
//
// Run: bun flow-check/raid-kit-drive.ts   (exit 1 on any failure)
import {
  deployPack,
  emptyTurretPackState,
  fieldedWrecked,
  resolveFieldedTurrets,
  resolvePackBuilds,
  startPackBuild,
  turretBuildProgress,
  turretCanFire,
  turretPackSpec,
  wreckFieldedTurret,
  FIELD_TURRET_BUILD_MS,
} from "../src/game/turret-packs";
import { createFight, turretShoot } from "../src/game/ground/ground-fight";
import type { GroundScene } from "../src/game/ground/ground-model";
import {
  longeyePresenceContacts,
  type LongeyeTowerStand,
} from "../src/game/ground/longeye-radar";
import {
  acquireLock,
  stepVehicleLock,
} from "../src/game/ground/target-lock";
import { trackingHitFactor } from "../src/game/war/tracking";
import { rangefinderText, terrainRangeM } from "../src/game/rangefinder";

let failures = 0;
function leg(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

const T0 = 1_700_000_000_000;
const rich = { supplies: 100_000, warplate: 100_000, plasma: 100_000 };

// ---- LAW 1: the 30-second build, the two-hit junk -------------------
const st = emptyTurretPackState();
startPackBuild(st, rich, 10, "chaingun", T0);
resolvePackBuilds(st, T0 + turretPackSpec("chaingun")!.buildMs); // fabrication: 2 min
const dep = deployPack(st, 10, { kind: "chaingun", spotId: "b1", held: true, chair: "ground", groundPos: { x: 60, z: 0 } }, T0);
leg("L1 deploy consumes the pack and starts building", dep.ok && dep.turret!.status === "building");
leg("L1 field build is 30 s flat (not the 2-minute fabrication clock)",
  dep.turret!.readyAt - T0 === FIELD_TURRET_BUILD_MS && FIELD_TURRET_BUILD_MS === 30_000,
  `readyAt-now = ${dep.turret!.readyAt - T0} ms`);
leg("L1 progress reads the field clock (half at 15 s)",
  Math.abs(turretBuildProgress(dep.turret!, T0 + 15_000) - 0.5) < 1e-9);
leg("L1 silent while building", turretCanFire(dep.turret!, T0 + 29_999) === false);
resolveFieldedTurrets(st, T0 + 30_000);
leg("L1 stands live at 30 s", dep.turret!.status === "live" && turretCanFire(dep.turret!, T0 + 30_000));

// A second pack, junked mid-build in a real fight.
const st2 = emptyTurretPackState();
startPackBuild(st2, rich, 10, "chaingun", T0);
resolvePackBuilds(st2, T0 + turretPackSpec("chaingun")!.buildMs);
const dep2 = deployPack(st2, 10, { kind: "chaingun", spotId: "b1", held: true, chair: "ground", groundPos: { x: 60, z: 0 } }, T0);
const SCENE: GroundScene = {
  boxes: [], spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 }, door: { x: 0, z: 125 },
  bunkerCount: 0, turretCount: 0, rockCount: 0, demo: true,
};
const fight = createFight(SCENE, "raid-kit-drive", 0, [
  { id: `gp-${dep2.turret!.id}`, kind: "chaingun", x: 60, z: 0, hp01: 1, building: true, buildHits: 0 },
]);
const thunder = () => turretShoot(fight, { x: 0, z: 0, kind: "thunder-turret" }, null, 60, 0, []);
thunder();
leg("L1 one hit while building: frame stands, no wreck", fight.turrets[0].hp01 === 1 && fight.turrets[0].buildHits === 1);
thunder();
leg("L1 two hits while building: JUNKED", fight.turrets[0].hp01 === 0 &&
  fight.events.some((e) => e.type === "turret-down" && e.turretId === `gp-${dep2.turret!.id}`));
// The view reports the kill home; the record wrecks and never completes.
wreckFieldedTurret(st2, dep2.turret!.id);
resolveFieldedTurrets(st2, T0 + 3_600_000);
leg("L1 the wreck stands and never completes, an hour on",
  fieldedWrecked(dep2.turret!) && dep2.turret!.status === "building");

// ---- LAW 2: the lock holds, strains, breaks --------------------------
let lock = acquireLock("m1");
const target = { id: "m1", x: 80, z: 0, vx: 0, vz: 0, dead: false };
let held = stepVehicleLock(lock, { vehX: 0, vehZ: 0, rangeM: 120, target, losClear: true, dtS: 0.5 });
leg("L2 lock holds on a sighted in-range body", held.lock !== null && held.broke === undefined);
lock = held.lock!;
const covered = stepVehicleLock(lock, { vehX: 0, vehZ: 0, rangeM: 120, target, losClear: false, dtS: 0.1 });
leg("L2 cover breaks the lock", covered.lock === null && covered.broke === "cover");
const ranged = stepVehicleLock(acquireLock("m1"), { vehX: 0, vehZ: 0, rangeM: 120, target: { ...target, x: 200 }, losClear: true, dtS: 0.1 });
leg("L2 range exit breaks the lock", ranged.lock === null && ranged.broke === "range");

// ---- LAW 3: the ladder ------------------------------------------------
const fSeeker = trackingHitFactor("seeker", 150, 3.5);
const fFast = trackingHitFactor("fast", 150, 3.5);
const fBall = trackingHitFactor("ballistic", 150, 3.5, true);
leg("L3 ladder orders seeker > fast > ballistic against a mover",
  fSeeker > fFast && fFast > fBall, `seeker ${fSeeker.toFixed(2)} · fast ${fFast.toFixed(2)} · ballistic ${fBall.toFixed(2)}`);
leg("L3 a still target is untaxed at every rung",
  trackingHitFactor("ballistic", 150, 0) === 1 && trackingHitFactor("seeker", 150, 0) === 1);

// ---- LAW 4: the Longeye watch -----------------------------------------
const leState = emptyTurretPackState();
startPackBuild(leState, rich, 10, "longeye-post", T0);
resolvePackBuilds(leState, T0 + turretPackSpec("longeye-post")!.buildMs);
const leDep = deployPack(leState, 10, { kind: "longeye-post", spotId: "b1", held: true, chair: "ground", groundPos: { x: 0, z: 0 } }, T0);
resolveFieldedTurrets(leState, T0 + FIELD_TURRET_BUILD_MS); // its own 30 s build
const towerStand: LongeyeTowerStand = { id: `gp-${leDep.turret!.id}`, x: 0, z: 0 };
const raid = createFight(SCENE, "raid-kit-drive", 1);
const lead = raid.members[0];
for (const o of raid.members) if (o !== lead) { o.state = "dead"; o.hp01 = 0; }
lead.x = 1500; lead.z = 0; lead.state = "hold"; lead.hp01 = 1; // 1.5 km out — far past any HUD reach
const viewer = { x: 40, z: 0, yaw: 0 };
const seen = longeyePresenceContacts(leDep.turret!.status === "live" ? [towerStand] : [], viewer, raid.members);
leg("L4 the standing Longeye shows the far approach as presence", seen.length === 1 && seen[0].id === lead.id,
  seen.length ? `contact at ${Math.round(seen[0].distM)} m` : "no contact");
wreckFieldedTurret(leState, leDep.turret!.id);
const gone = longeyePresenceContacts(fieldedWrecked(leDep.turret!) ? [] : [towerStand], viewer, raid.members);
leg("L4 wrecked → coverage gone", gone.length === 0);

// ---- LAW 5: the rangefinder -------------------------------------------
leg("L5 the words are plain meters", rangefinderText(1234.6) === "1235 m");
const strike = terrainRangeM(() => 0, 0, 0, 12, 1, 0, -0.06, 600);
leg("L5 the terrain strike reads the point under the crosshair", strike !== null && Math.abs(strike - 200) < 1,
  strike !== null ? `strike at ${strike.toFixed(1)} m` : "no strike");

console.log(failures === 0 ? "\nRAID KIT DRIVE: all legs pass" : `\nRAID KIT DRIVE: ${failures} leg(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
