// lastactive-seed — plant the two save-compat fixtures for the
// lastActivityOf drive (lastactive-fix crew, Nov 3 2026) through the
// STORE layer, mirroring flow-check/seed-local.mjs's account/save shape.
//
// THE TWO FIXTURES (the compat gate, as stored saves exist in the wild):
//   freshplay — map created 60d ago (worldMap.lastActive frozen there,
//     exactly as every live save carries it), createdAt 60d ago, but the
//     owner PLAYED an hour ago (lastTick fresh). Must read ACTIVE.
//   idle31 — created 90d ago, map stamp 45d ago, last real activity
//     (lastTick) 31 days ago. Must read ABANDONED.
// Password for both: test1234 (scrypt, same record shape as auth.ts).
//
// Usage: cd <world-scratch-dir> && bun <site>/flow-check/lastactive-seed.mjs
// (the store's data dir follows process.cwd() — run from the world's own
// scratch dir, exactly like the server.)
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 3600 * 1000;
const password = "test1234";

const fixtures = [
  { uname: "freshplay", display: "Freshplay", created: now - 60 * DAY, mapStamp: now - 60 * DAY, lastTick: now - 1 * HOUR, embers: 555 },
  { uname: "idle31", display: "Idle31", created: now - 90 * DAY, mapStamp: now - 45 * DAY, lastTick: now - 31 * DAY, embers: 777 },
];

const accounts = await loadAccounts();
for (const f of fixtures) {
  if (!accounts[f.uname]) {
    const salt = randomBytes(16).toString("hex");
    accounts[f.uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: f.created };
  }
}
await saveAccounts(accounts);

for (const f of fixtures) {
  const game = newGame(f.display, "draconians", f.created);
  game.createdAt = f.created;
  game.lastTick = f.lastTick;
  // emptyWorldMap(stamp) sets lastActive = stamp — the map "created then".
  game.worldMap = emptyWorldMap(f.mapStamp);
  game.resources.supplies = 5000;
  // Distinct ember counts per fixture: the header chip shows embers, so
  // the drive frames themselves prove WHICH account's state is on screen
  // (555 = freshplay, 777 = idle31) — no session mix-up can hide.
  game.resources.embers = f.embers;
  game.isTestAccount = true;
  game.gameId = f.uname;
  await saveAccountSaves(f.uname, { version: 2, activeGameId: f.uname, games: { [f.uname]: game } });
}

console.log(JSON.stringify({ ok: true, fixtures: fixtures.map((f) => f.uname), cwd: process.cwd(), now }));
