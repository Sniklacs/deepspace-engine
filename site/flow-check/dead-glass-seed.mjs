// dead-glass-seed — plant ONE returning-veteran fixture through the
// STORE layer (the seed-local.mjs recipe, single account).
//
// The veteran: account retvet / test1234, a day-60 Draconian colony
// with stocked resources, researched tiers, a standing roster — and
// the one-time starter Scout in its personal shipyard
// (ensureStarterScout, the same grant the live server lands), so the
// home ground stands BOTH machines: the factory Doom Buggy and the
// colony's own ship. No vehicleMachines record is planted: a veteran
// whose machines were never moved carries none, and GroundView
// spawns both machines at the door parks from the shipyard truth.
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/dead-glass-seed.mjs
// (the store's data dir follows process.cwd() — run from the site dir,
// exactly like serve-dist's server.)
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { ensureStarterScout } = await import(`${SITE}src/game/shipyard.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);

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

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(JSON.stringify({
  ok: true,
  account: uname,
  starterScout: granted ? granted.id : "already-held",
  ships: game.worldMap?.shipyard?.ships?.length ?? 0,
  cwd: process.cwd(),
}));
