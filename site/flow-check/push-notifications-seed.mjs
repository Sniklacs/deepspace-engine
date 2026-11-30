// push-notifications-seed — plant the account the push glass drive
// walks in as: a stocked Watchers veteran + a minted session, so the
// drive can skip the login UI (not this feature's surface) and stand
// directly on the doors that are: the play ask overlay and Settings.
//
// Account: pushvet / test1234. Writes shots-push/seed-pushvet.json
// with the session token for the drive to inject.
// Usage: cd <site> && WORLD_ID=watchers-beta bun flow-check/push-notifications-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves, loadSessions, saveSessions } =
  await import(`${SITE}src/game/store.ts`);
const { newGame } = await import(`${SITE}src/game/engine.ts`);
const { addCohort, emptyTroopHome } = await import(`${SITE}src/game/war/troops.ts`);

const uname = "pushvet";
const password = "test1234";
const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const founded = now - 60 * DAY;

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = {
    passwordHash: scryptSync(password, salt, 64).toString("hex"),
    salt,
    createdAt: founded,
  };
  await saveAccounts(accounts);
}

const game = newGame("Push Vet", "watchers", founded);
game.gameId = uname;
game.createdAt = founded;
game.lastTick = now;
if (!game.troops) game.troops = { home: emptyTroopHome(now), bands: [], history: [] };
addCohort(game.troops.home.roster, "bulwark", 300, now - 1000);
game.resources.supplies = 500_000;
game.resources.embers = 5_000;
const saves = { games: { [uname]: game }, activeGameId: uname };
await saveAccountSaves(uname, saves);

const token = randomBytes(24).toString("hex");
const sessions = await loadSessions();
sessions[token] = { accountId: uname, createdAt: now };
await saveSessions(sessions);

const SHOTS = new URL("./shots-push/", import.meta.url).pathname;
await mkdir(SHOTS, { recursive: true });
await writeFile(`${SHOTS}seed-pushvet.json`, JSON.stringify({ uname, token }, null, 2));
console.log(`[push-seed] account ${uname} + session planted`);
