// chat-channel-seed — THE NOV 23 INCIDENT, planted honestly: a returning
// veteran account (the dead-glass recipe, which the seat drive proved
// reaches the shell) whose SECOND game carries an alliance record with
// NO member list — a shape a long-lived account can hold from an older
// build / partial write — plus a world channel whose newest lines are
// old (Nov 13). That is the owner's arrangement when his World tab sat
// on "The channel did not load": shell alive, chat dead.
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/chat-channel-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves, appendChatMessage } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { ensureStarterScout } = await import(`${SITE}src/game/shipyard.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const NOV13 = new Date("2026-11-13T22:28:00").getTime();
const password = "test1234";
const uname = "chatvet";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Chatvet Prime", "draconians", day60);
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
ensureStarterScout(game, now);

// The active colony's own house is in order — including a healthy
// alliance MIRROR whose members are other colonies (mirrors arrive via
// invites/applications; it does not claim this colony).
game.alliances = { mirror1: { id: "mirror1", name: "Distant Banner", members: [{ colonyId: "someone-else" }] } };

// THE SCAR sits in the account's SECOND game — the arrangement that
// matches the owner's night: his shell loaded (advance only walks the
// ACTIVE game, and its allianceOf calls are path-dependent), while
// chatSync's covenant resolver walks EVERY game's alliances
// unconditionally and threw on this record — `alliance.members.some`
// with members undefined — rejecting every sync for the account.
// (The same record in the ACTIVE game also trips advance itself via
// allianceOf — field-logged Nov 23 as the wider sibling conviction.)
const game2 = newGame("Chatvet Minor", "watchers", day60);
game2.gameId = "chatvet2";
game2.createdAt = day60;
game2.lastTick = now;
game2.alliances = { scar1: { id: "scar1", name: "Scarred Band" } };

await saveAccountSaves(uname, {
  version: 2,
  activeGameId: uname,
  games: { [uname]: game, chatvet2: game2 },
});

// The channel: two old lines and silence since — a healthy table.
await appendChatMessage({
  id: "chatvet-seed-1", channel: "world", accountId: "chatvet", colonyName: "Chatvet Prime",
  lang: "en", body: "Yep I really think about it", createdAt: NOV13,
});
await appendChatMessage({
  id: "chatvet-seed-2", channel: "world", accountId: "chatvet", colonyName: "Chatvet Prime",
  lang: "en", body: "For the love of God help me", createdAt: NOV13 + 67 * 60_000,
});

console.log(`[chat-seed] account=${uname} colony="Chatvet Prime" scarred alliance planted (no members), 2 world lines at Nov 13`);
