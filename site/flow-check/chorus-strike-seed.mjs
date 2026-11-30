// chorus-strike-seed — plant the Chorus-strike fixture through the
// STORE layer, with the strike filed by the REAL raise path
// (game/chorus-strike.ts) on a stocked veteran colony whose Chorus
// pressure stands over the trigger line (attention 80 + corruption
// 50 = 130 ≥ 120). Two modes:
//
//   STRIKE_MODE=watched (default): satellite stage STRIKE_STAGE (3)
//     over the home node; the filed strike's touchdown is compressed
//     to 25 min after the seed — long enough for a defense rally to
//     muster (the 15-minute lead rule), short enough to fast-forward
//     after RESPOND; the klaxon is up when the player lands, and
//     touchdown happens on glass after the drive's fast-forward.
//   STRIKE_MODE=blind: satellite stage 0; the strike was filed 32
//     minutes ago and fell due 2 minutes ago — still inbound in the
//     save, because no advance has run. The drive fast-forwards
//     through the real advance() before ever logging in.
//
// Account: STRIKE_USER / test1234 — a stocked Watchers veteran.
// Usage: cd <site> && WORLD_ID=watchers-beta bun flow-check/chorus-strike-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, TIMER_REBASE_STAMP, RUN_TIME_REBASE_STAMP } = await import(`${SITE}src/game/engine.ts`);
const { createAlliance } = await import(`${SITE}src/game/war/alliances.ts`);
const { addCohort, emptyTroopHome } = await import(`${SITE}src/game/war/troops.ts`);
const { colonyNodeId, setSatelliteStage } = await import(`${SITE}src/game/satellites.ts`);
const { raiseChorusStrike, CHORUS_STRIKE_WARNING_MS } = await import(`${SITE}src/game/chorus-strike.ts`);

const MODE = process.env.STRIKE_MODE ?? "watched";
const STAGE = Number(process.env.STRIKE_STAGE ?? (MODE === "blind" ? 0 : 3));
const uname = process.env.STRIKE_USER ?? (MODE === "blind" ? "strikevet0" : "strikevet");
const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const founded = now - 60 * DAY;
const password = "test1234";
const ME = uname;

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: founded };
  await saveAccounts(accounts);
}

const game = newGame("Strike Vet", "watchers", founded);
game.createdAt = founded;
game.lastTick = now;
game.resources.supplies = 500_000;
game.resources.embers = 5_000;
game.resources.chipsets = 500;
game.codices = 100;
game.scientists = 50;
game.isTestAccount = true;
game.gameId = ME;
game.timerRebase = TIMER_REBASE_STAMP();
game.timerRebaseRunTime = RUN_TIME_REBASE_STAMP();
if (!game.troops) game.troops = { home: emptyTroopHome(now), bands: [], history: [] };
addCohort(game.troops.home.roster, "bulwark", 900, now);
addCohort(game.troops.home.roster, "reaver", 400, now);

// The pressure the Chorus answers: deep digging, taint uncleansed.
game.chorusAttention = 80;
game.corruption = 50;

// An alliance stands (RESPOND's war band) — founded two days ago.
const al = createAlliance(game, { id: ME, name: "Strike Vet" }, { name: "Gate Watch" }, now - 2 * DAY);
if (!al.ok) throw new Error(`createAlliance failed: ${al.error}`);

// The sky over home: the drive's stage (3 = the full picture, 0 = blind).
const node = colonyNodeId(game);
setSatelliteStage(game, node, STAGE);

// File the strike through the REAL trigger + filing path.
let strike;
if (MODE === "blind") {
  strike = raiseChorusStrike(game, now - CHORUS_STRIKE_WARNING_MS - 120_000);
} else {
  strike = raiseChorusStrike(game, now);
  if (!strike) throw new Error("raiseChorusStrike filed nothing (watched)");
  // Compress the touchdown fuse to 25 min (build + login + klaxon +
  // RESPOND happen inside it). The fuse must stay MUSTER-FEASIBLE:
  // callRally refuses a rally with under 15 minutes of lead
  // (war/rallies.ts minLeadMs), and the shipped warning is 30 min —
  // a shorter fuse makes RESPOND impossible by the game's own rule
  // (the first run's 270 s fuse proved exactly that). The drive
  // fast-forwards the save once the rally is called.
  strike.landsAt = now + 1_500_000;
  const alert = (game.worldMap?.incomingRaids ?? []).find((r) => r.raidId === strike.raidId);
  if (alert) alert.landsAt = strike.landsAt;
}
if (!strike) throw new Error("raiseChorusStrike filed nothing");

const saves = { games: { [ME]: game }, activeGameId: ME };
await saveAccountSaves(uname, saves);

const outDir = new URL("./shots-chorus-strike/", import.meta.url).pathname;
await mkdir(outDir, { recursive: true });
const summary = {
  user: uname,
  mode: MODE,
  stage: STAGE,
  node,
  raidId: strike.raidId,
  strikeId: strike.id,
  originZoneId: strike.originZoneId,
  grade: strike.grade,
  forceTroops: strike.force.troops,
  filedAt: strike.filedAt,
  landsAt: strike.landsAt,
  supplies: game.resources.supplies,
  embers: game.resources.embers,
};
await writeFile(`${outDir}seed-${uname}.json`, JSON.stringify(summary, null, 2));
console.log(`[seed] ${JSON.stringify(summary)}`);
