// seed-local — plant the /api/seed warlord fixtures through the STORE layer.
//
// WHY THIS EXISTS: vercel-entry's runSeed writes raw Neon SQL and throws
// "no database" without DATABASE_URL, so the standard QA fixtures can
// never be planted on the store's filesystem battery — the local sandbox
// every flow drive runs on. This script mirrors runSeed's fixture recipe
// (same accounts, same day-60 states, same inter-known census stubs) but
// writes through store.ts (loadAccounts/saveAccounts/saveAccountSaves),
// so it plants on ANY backend the store supports. On real deployments
// /api/seed remains the fixture door; this is the local-drive twin.
//
// The warlord ALLIANCE + ships from runSeed are NOT planted: nothing in
// the probe/census path reads them. Everything the census, the probe
// card and raid targeting read — accounts, saves, world maps — is.
//
// Usage: cd <world-scratch-dir> && WORLD_ID=<world> bun <site>/flow-check/seed-local.mjs
// (the store's data dir follows process.cwd() — run it from the world's
// own scratch dir, exactly like the server.)
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { censusColonyOf } = await import(`${SITE}src/game/census.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";
const testPlayers = [1, 2, 3, 4, 5].map((n) => ({ name: `testwarlord${n}`, display: `Testwarlord${n}` }));

// Accounts (same record shape + scrypt as auth.ts / runSeed).
const accounts = await loadAccounts();
for (const tp of testPlayers) {
  const uname = tp.name.toLowerCase();
  if (!accounts[uname]) {
    const salt = randomBytes(16).toString("hex");
    accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  }
}
await saveAccounts(accounts);

// Day-60 game states (runSeed's recipe, verbatim deltas).
const createdGames = [];
for (const tp of testPlayers) {
  const uname = tp.name.toLowerCase();
  const game = newGame(tp.display, "draconians", day60);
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
  createdGames.push({ uname, game });
}

// World maps + saves (second pass — real inter-known census stubs).
const seedWorldId = process.env.WORLD_ID || "draconians-world";
for (const { uname, game } of createdGames) {
  const wm = emptyWorldMap(now);
  wm.scoutTechResearched = true;
  wm.probes = 5;
  for (const other of createdGames) {
    if (other.uname === uname) continue;
    const c = censusColonyOf(other.uname, other.game, now);
    if (!c) continue;
    wm.known[`${seedWorldId}:${c.gameId}`] = {
      id: c.gameId,
      serverId: seedWorldId,
      ownerName: c.colonyName,
      race: c.race,
      status: c.status,
      lastScouted: now,
      defenses: c.defenses,
    };
  }
  game.worldMap = wm;
  await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
}

console.log(JSON.stringify({ ok: true, colonies: createdGames.length, worldId: seedWorldId, cwd: process.cwd() }));
