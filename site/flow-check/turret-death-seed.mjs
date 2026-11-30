// turret-death-seed — plant the drive fixture for the turret death
// drive (turret-death finisher crew, Nov 4 2026) through the STORE
// layer, mirroring flow-check/ground-turret-fire-seed.mjs's shape.
//
// THE FIXTURE: account "tdcrew" (password test1234), a founded
// Draconian colony on the first strip:
//   · HOME bunker bk-bh-1-1 (shore bastion) — held by the colony,
//     8 bulwarks garrisoned, a Double Chaingun Turret + a Plasma
//     Lance emplaced, depot at cap. (The ground leg's victim gun.)
//   · ENEMY bunker bk-bh-1-4 — held by the rival colony "Brakka"
//     with 5 reavers, a Double Chaingun Turret + a Thunder Turret
//     emplaced, depot 40: exactly the shape the judge pins wreck
//     under a 60-Thunder all-siege strike (turret-death.test.ts).
//   · Home roster: 60 Thunder (the siege strike) + 8 Reavers.
//   · Wallet: 9000 supplies · 1000 warplate · 500 plasma (emplace
//     costs for the fresh gun after the clear).
//
// Usage: cd <world-scratch-dir> && bun <site>/flow-check/turret-death-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureBeachheads, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { depotCap, TURRETS } = await import(`${SITE}src/game/war/beachheads.ts`);

const now = Date.now();
const password = "test1234";
const UNAME = "tdcrew";

const accounts = await loadAccounts();
if (!accounts[UNAME]) {
  const salt = randomBytes(16).toString("hex");
  accounts[UNAME] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: now };
  await saveAccounts(accounts);
}

const game = newGame("TdCrew Cradle", "draconians", now);
game.lastTick = now;
game.isTestAccount = true;
game.gameId = UNAME;
Object.assign(game.resources, { supplies: 9000, warplate: 1000, plasma: 500 });
ensureBeachheads(game, now);
ensureTroops(game, now);
game.troops.home.roster.cohorts = [
  { id: "c-thunder-90", type: "thunder", tier: 1, count: 60, veterans: 0, musteredAt: now, xp: 0 },
  { id: "c-reaver-91", type: "reaver", tier: 1, count: 8, veterans: 0, musteredAt: now, xp: 0 },
];

const bh = game.beachheads[0];
const me = { colonyId: UNAME, colonyName: "TdCrew", worldId: UNAME };
const rival = { colonyId: "brakka", colonyName: "Brakka", worldId: UNAME };
const gun = (kind) => ({ kind, name: TURRETS[kind].name });

const home = bh.bunkers.find((b) => b.id === "bk-bh-1-1");
home.controller = me;
home.garrison = { owner: me, parts: [{ type: "bulwark", tier: 1, count: 8 }], committedAt: now };
home.emplaced = [gun("chaingun"), gun("plasma-lance")];
home.depot = depotCap(home);

const enemy = bh.bunkers.find((b) => b.id === "bk-bh-1-4");
enemy.controller = rival;
enemy.garrison = { owner: rival, parts: [{ type: "reaver", tier: 1, count: 5 }], committedAt: now };
enemy.emplaced = [gun("chaingun"), gun("thunder-turret")];
enemy.depot = 40;

await saveAccountSaves(UNAME, { version: 2, activeGameId: UNAME, games: { [UNAME]: game } });
console.log(JSON.stringify({ ok: true, account: UNAME, beachhead: bh.id, home: home.id, enemy: enemy.id, homeDepot: home.depot, enemyDepot: enemy.depot }));
