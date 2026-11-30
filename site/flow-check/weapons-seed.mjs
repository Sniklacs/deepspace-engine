// weapons-seed — a veteran for the WEAPONS & ARMOR wave-2 proof
// (Nov 22 2026): a DRACONIAN commander whose command ship is a
// FRIGATE (the class-gate leg: MEDIUM fits, HEAVY refuses), standing
// fueled at her door park. Her rack already carries the packs the
// drive fits (chaingun / rocket-turret / thunder-turret — the rack
// load itself is standing kit, proven by earlier crews), and her
// stores hold armor kits for the tier work. Her race is the bend
// leg: Draconian kinetic ×1.15 must read on the fitted chaingun's
// card (0.045 → 0.052).
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/weapons-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { ensureStarterScout } = await import(`${SITE}src/game/shipyard.ts`);
const { shipName } = await import(`${SITE}src/game/worldmap.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);
const { HOME_GROUND_ID } = await import(`${SITE}src/game/home-ground.ts`);
const { DOOR_Z } = await import(`${SITE}src/game/ground/ground-model.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";
const uname = "weapvet";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Weapvet Prime", "draconians", day60);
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
game.resources.armorkit = 20;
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
ensureStarterScout(game, now);
// THE FRIGATE: hull #1 in the yard book wears the frigate class
// (the seed states it plainly, the ships crew's pattern).
const ship0 = game.worldMap.shipyard.ships[0];
if (ship0) {
  ship0.class = "frigate";
  ship0.name = shipName("draconians", "frigate");
  ship0.raceId = "draconians";
  ship0.status = "ready";
}

// THE PACKS: inventory holds them; the ship's rack carries one of
// each gun the drive fits (mountBacked reads rack + inventory).
game.turretPacks = {
  packs: { chaingun: 2, "rocket-turret": 1, "plasma-lance": 1, "thunder-turret": 1 },
  building: [],
  fielded: [],
};
game.vehicleFits = game.vehicleFits ?? {};
game.vehicleFits.ship = {
  ...(game.vehicleFits.ship ?? {}),
  rack: [
    { type: "pack", id: "chaingun", qty: 1 },
    { type: "pack", id: "rocket-turret", qty: 1 },
    { type: "pack", id: "thunder-turret", qty: 1 },
  ],
};

const SHIP_AT = { x: -15, z: DOOR_Z + 6 };
const BUGGY_AT = { x: 12, z: DOOR_Z + 6 };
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
    power: { fuel: 4, battery: 4, active: "fuel" },
  },
};

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });

console.log(JSON.stringify({
  ok: true,
  account: uname,
  race: "draconians",
  commandShip: ship0 ? `${ship0.name} (${ship0.class})` : null,
  shipAt: SHIP_AT,
}));
