// ground-turret-fire-seed — plant the drive fixture for the ground
// turret auto-fire drive (ground-turret-fire crew, Nov 3 2026) through
// the STORE layer, mirroring flow-check/lastactive-seed.mjs's shape.
//
// THE FIXTURE: account "gtfcrew" (password test1234), a founded
// Draconian colony whose first-strip beachhead has ONE colony-held
// bunker — the shore-most one — carrying a Chaingun Turret and a
// Plasma Lance emplaced and a depot stocked exactly AT its cap
// (depotCap, read from the sim itself: an over-cap seed gets
// normalized down to cap by the game's own settle, as the first
// drive run proved — 300 came back 192).
//
// Usage: cd <world-scratch-dir> && bun <site>/flow-check/ground-turret-fire-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureBeachheads } = await import(`${SITE}src/game/engine.ts`);
const { depotCap } = await import(`${SITE}src/game/war/beachheads.ts`);

const now = Date.now();
const password = "test1234";
const UNAME = "gtfcrew";

const accounts = await loadAccounts();
if (!accounts[UNAME]) {
  const salt = randomBytes(16).toString("hex");
  accounts[UNAME] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: now };
  await saveAccounts(accounts);
}

const game = newGame("GtfCrew Cradle", "draconians", now);
game.lastTick = now;
game.resources.supplies = 5000;
game.isTestAccount = true;
game.gameId = UNAME;
ensureBeachheads(game, now);

const bh = game.beachheads[0];
const me = { colonyId: UNAME, colonyName: "GtfCrew", worldId: UNAME };
// The shore-most bunker (largest z) — the ground fight forms up
// around the front of the section, inside both guns' reach.
const front = [...bh.bunkers].sort((a, b) => (b.z ?? 0) - (a.z ?? 0))[0];
front.controller = me;
front.garrison = {
  owner: me,
  parts: [{ type: "bulwark", tier: 1, count: 8 }],
  committedAt: now,
};
front.emplaced = [
  { kind: "chaingun", name: "Chaingun Turret" },
  { kind: "plasma-lance", name: "Plasma Lance" },
];
front.depot = depotCap(front);

await saveAccountSaves(UNAME, { version: 2, activeGameId: UNAME, games: { [UNAME]: game } });
console.log(JSON.stringify({ ok: true, account: UNAME, beachhead: bh.id, bunker: front.id, bunkerZ: front.z, depot: front.depot }));
