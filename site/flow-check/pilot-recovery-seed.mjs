// pilot-recovery-seed — the dead-glass veteran, with ONE change for
// the pilot-recovery proof: his command ship stands at her door park
// with DRY TANKS (fuel 0, battery 0) on a planted vehicleMachines
// record, and the colony stores hold gas + battery so a seat refuel
// can load her. The buggy stands at her own park, tanks full.
// This is Hans's Nov 21 2026 stranded state, planted honestly:
// on foot, beside a ship he cannot fly, stores stocked at home.
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/pilot-recovery-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { ensureStarterScout } = await import(`${SITE}src/game/shipyard.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);
const { HOME_GROUND_ID } = await import(`${SITE}src/game/home-ground.ts`);
const { DOOR_Z } = await import(`${SITE}src/game/ground/ground-model.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";
const uname = "retvet";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Retvet Prime", "draconians", day60);
game.createdAt = day60;
game.lastTick = now;
game.techsResearched = [
  "t1_unlock", "t2_unlock", "t3_unlock", "t4_unlock",
  "scout_probe", "muster_1", "muster_2", "muster_3",
];
game.resources.supplies = 500000;
game.resources.embers = 5000;
game.resources.chipsets = 500;
game.resources.alloys = 1000;
game.resources.gas = 50;
game.resources.battery = 50;
game.resources.mats = { grays: 500, nephilim: 500, draconians: 1000, anunnaki: 500, ashtar: 500, watchers: 500 };
game.codices = 100;
ensureTroops(game, now);
for (const t of ["bulwark", "reaver", "longeye", "thunder", "warden"]) {
  addCohort(game.troops.home.roster, t, 1000, now);
}
game.isTestAccount = true;
game.gameId = uname;

const wm = emptyWorldMap(now);
wm.scoutTechResearched = true;
wm.probes = 5;
game.worldMap = wm;
const granted = ensureStarterScout(game, now);

// THE STRANDED STATE: both machines stand at the door parks (the
// ground view's own no-record parks — buggy spawn + (6, 6), ship
// spawn + (−9, 6), the spawn being the door threshold at DOOR_Z).
// The buggy is whole and full; THE SHIP IS DRY.
//
// PR_SEED=field plants THE DEEP FIELD instead (strand 4): the same
// dry ship ~2,970 m from the Cradle door, the buggy beside her, and
// the pilot's presence stand beside the ship — ground entry resumes
// at his stand (the presence law), so the drive starts stranded on
// foot in the deep field with no desk in reach.
const FIELD = process.env.PR_SEED === "field";
// Park plants stand CLEAR of the command center's rect (x ±9.19,
// z 123.8–136.2): the old door parks (−9/+6 at z+6) sit inside it —
// the ship's clear test de-collides her to −15 anyway, and a buggy
// planted at (6, 131) reads clear to the spawn test yet is hard-
// pinned by the drive judge (proof runs 5–6: 70 s of throttle, zero
// metres; field-logged Nov 21). Plant where the game itself leaves
// them after its own clear tests.
const SHIP_AT = FIELD ? { x: 2100, z: 2225 } : { x: -15, z: DOOR_Z + 6 };
const BUGGY_AT = FIELD ? { x: 2115, z: 2225 } : { x: 12, z: DOOR_Z + 6 };
game.vehicleMachines = {
  buggy: {
    groundId: HOME_GROUND_ID,
    x: BUGGY_AT.x,
    z: BUGGY_AT.z,
    heading: 0,
    hull01: 1,
    destroyed: false,
    power: { fuel: 4, battery: 4, active: "fuel" },
  },
  ship: {
    groundId: HOME_GROUND_ID,
    x: SHIP_AT.x,
    z: SHIP_AT.z,
    heading: 0,
    mode: "parked",
    hull01: 1,
    pilotHeroId: null,
    power: { fuel: 0, battery: 0, active: "fuel" },
  },
};
if (FIELD) {
  game.presence = {
    stand: { groundId: HOME_GROUND_ID, groundLabel: "the deep field", x: SHIP_AT.x + 3, z: SHIP_AT.z + 3, yaw: 0 },
  };
}

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(JSON.stringify({
  ok: true,
  account: uname,
  starterScout: granted ? granted.id : "already-held",
  shipPower: game.vehicleMachines.ship.power,
  stores: { gas: game.resources.gas, battery: game.resources.battery },
  cwd: process.cwd(),
}));
