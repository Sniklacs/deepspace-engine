// formation-load-seed — a stocked veteran colony standing FIVE troop
// kinds at home, with one standby formation whose ship stands reserved
// and empty, ready for the loader drive. Plants through the STORE
// layer + the game's own engine verbs (createFormation /
// assignFormationShip), the same road the server walks.
// Account: LOAD_USER (default loadvet) / test1234 — Watchers veteran.
// Usage: cd <site> && WORLD_ID=watchers-beta bun flow-check/formation-load-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, TIMER_REBASE_STAMP, RUN_TIME_REBASE_STAMP, createFormation, assignFormationShip, formationLeaderRoster } = await import(`${SITE}src/game/engine.ts`);
const { addCohort, emptyTroopHome } = await import(`${SITE}src/game/war/troops.ts`);

const uname = process.env.LOAD_USER ?? "loadvet";
const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const founded = now - 60 * DAY;
const password = "test1234";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: founded };
  await saveAccounts(accounts);
}

const game = newGame("Load Vet", "watchers", founded);
game.createdAt = founded;
game.lastTick = now;
game.resources.supplies = 500_000;
game.resources.embers = 5_000;
game.resources.chipsets = 500;
game.codices = 100;
game.scientists = 50;
game.isTestAccount = true;
game.gameId = uname;
game.timerRebase = TIMER_REBASE_STAMP();
game.timerRebaseRunTime = RUN_TIME_REBASE_STAMP();
if (!game.troops) game.troops = { home: emptyTroopHome(now), bands: [], history: [] };
// FIVE kinds standing at home — the colony the picker must serve whole.
addCohort(game.troops.home.roster, "bulwark", 30, now - 40 * DAY, 0, 1);
addCohort(game.troops.home.roster, "bulwark", 10, now - 10 * DAY, 0, 2);
addCohort(game.troops.home.roster, "reaver", 52, now - 50 * DAY, 0, 1);
addCohort(game.troops.home.roster, "longeye", 12, now - 20 * DAY, 0, 1);
addCohort(game.troops.home.roster, "thunder", 6, now - 5 * DAY, 0, 1);
addCohort(game.troops.home.roster, "warden", 25, now - 30 * DAY, 0, 1);

if (process.env.LOAD_SCAR === "1") {
  // THE SCARRED SAVE (formation-load fix proof): the same five kinds,
  // written the way older builds left them — the shapes the convicted
  // derivations choked on. Reavers stay clean (Hans could load those);
  // every other kind carries a scar. Totals are unchanged: the picker
  // must still read bulwark 40 / reaver 52 / longeye 12 / thunder 6 /
  // warden 25, and the null entry must not kill the read.
  const cohorts = game.troops.home.roster.cohorts;
  const bw = cohorts.find((c) => c.type === "bulwark" && c.count === 30);
  if (bw) { bw.kind = "bulwark"; delete bw.type; } // legacy kind field
  const wd = cohorts.find((c) => c.type === "warden");
  if (wd) wd.type = "Warden"; // capitalized type
  const th = cohorts.find((c) => c.type === "thunder");
  if (th) th.count = "6"; // string count
  const le = cohorts.find((c) => c.type === "longeye");
  if (le) le.type = " longeye "; // padded type
  cohorts.push(null); // the proven production scar: a null entry
}

const leaders = formationLeaderRoster(game);
if (!leaders.length) throw new Error("seed: no formation leader on a fresh newGame");
const hero = leaders[0];
const cf = createFormation(game, "Load Test Wing", "raid", hero.id, now);
if (!cf.ok) throw new Error(`seed: createFormation failed: ${cf.error}`);
const ship = game.worldMap?.shipyard?.ships?.[0];
if (!ship) throw new Error("seed: no ship in the yard");
const as = assignFormationShip(game, cf.formationId, ship.id, now);
if (!as.ok) throw new Error(`seed: assignFormationShip failed: ${as.error}`);

await saveAccountSaves(uname, { games: { [game.gameId]: game }, activeGameId: game.gameId });
await mkdir(new URL("./shots-formation-load/", import.meta.url).pathname, { recursive: true });
await writeFile(new URL(`./shots-formation-load/seed-${uname}.json`, import.meta.url).pathname, JSON.stringify({ uname, formationId: cf.formationId, shipId: ship.id, shipClass: ship.class, hero: hero.name }, null, 2));
console.log(`[seed] ${uname}: formation ${cf.formationId} led by ${hero.name}, ship ${ship.id} (${ship.class}) reserved`);
