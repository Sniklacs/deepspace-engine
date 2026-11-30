// ships-seed — a veteran for the SHIPS PROGRAM wave-1 proof
// (Nov 22 2026): an ANNUNAKI commander whose command ship is a
// TENDER — the Golden Mercy — standing fueled at her door park.
// Gravimetric Training I–III researched and a level-3 engineer
// seated (the wormhole drive's module-layer pattern), so the
// pocket road stands open; the world's wormhole cycle is planted
// through the store's own fs file (Heavy, capacity 800, mouth in
// belt 0 at (120, 0), inside mouth at (150, 0)) exactly as the
// wormhole crew seeded theirs.
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/ships-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";
import { writeFileSync } from "node:fs";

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
const uname = "shipvet";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Shipvet Prime", "anunnaki", day60);
game.createdAt = day60;
game.lastTick = now;
game.techsResearched = [
  "t1_unlock", "t2_unlock", "t3_unlock", "t4_unlock",
  "scout_probe", "muster_1", "muster_2", "muster_3",
  "gravimetric_1", "gravimetric_2", "gravimetric_3",
];
game.resources.supplies = 500000;
game.resources.embers = 5000;
game.resources.chipsets = 500;
game.resources.alloys = 1000;
game.resources.gas = 50;
game.resources.battery = 50;
game.resources.armorkit = 20;
game.resources.mats = { grays: 500, nephilim: 500, draconians: 500, anunnaki: 1000, ashtar: 500, watchers: 500 };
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
// THE TENDER: the command hull is hull #1 in the yard book — the
// starter scout's record becomes a Tender under her Annunaki name
// (the seed states it plainly: no build queue is faked; the yard
// record is the game's own shape, class swapped the way a
// completed build would land it).
const ship0 = game.worldMap.shipyard.ships[0];
if (ship0) {
  ship0.class = "tender";
  ship0.name = shipName("anunnaki", "tender");
  ship0.raceId = "anunnaki";
  ship0.status = "ready";
}

// THE ENGINEER (wormhole drive's pattern): the first leader rides
// as the ship's engineer at mech level 3 (XP 450 = LEVEL_XP[3]).
const heroId = game.leaders?.[0]?.id ?? game.earnedHeroes?.[0]?.id ?? null;
if (heroId) {
  game.vehicleFits = game.vehicleFits ?? {};
  game.vehicleFits.ship = { ...(game.vehicleFits.ship ?? {}), engineerId: heroId };
  game.mechSkills = { ...(game.mechSkills ?? {}), [heroId]: { xp: 450 } };
}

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

// THE WORMHOLE CYCLE (the wormhole crew's seedCycle shape, Heavy
// so the Tender's 150 mass passes with room both ways).
writeFileSync(`${SITE}data/world-wormhole.json`, JSON.stringify({
  version: 1,
  cycle: {
    cycleIndex: 0, phase: "open", cls: "Heavy",
    capacityTotal: 800, capacityLeft: 800,
    spawnedAt: now, closesAt: now + 48 * 3600_000, darkUntil: 0,
    outside: { frame: "belt", beltIndex: 0, x: 120, z: 0 },
    inside: { x: 150, z: 0 },
  },
  pocketLives: {},
}));

console.log(JSON.stringify({
  ok: true,
  account: uname,
  race: "anunnaki",
  commandShip: ship0 ? `${ship0.name} (${ship0.class})` : null,
  engineer: heroId,
  shipAt: SHIP_AT,
}));
