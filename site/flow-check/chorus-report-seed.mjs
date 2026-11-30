// chorus-report-seed — plant the Chorus-battle fixture through the
// STORE layer, with records written by the REAL game functions (the
// record shapes a real account carries: an alliance founded days ago,
// a chorus-site rally called from the AlliancePanel's exact payload
// shape, pledged, and launched — its battle mid-flight, ending ~90 s
// after the seed lands, so the drive watches it resolve live).
//
// Account: chorusvet / test1234 — a stocked Watchers veteran colony
// ("Sniklacs"), founded 60 days ago.
//
// Usage: cd <site> && WORLD_ID=watchers-beta bun flow-check/chorus-report-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, TIMER_REBASE_STAMP, RUN_TIME_REBASE_STAMP } = await import(`${SITE}src/game/engine.ts`);
const { createAlliance, allianceOf } = await import(`${SITE}src/game/war/alliances.ts`);
const { createRally, pledgeToRally, launchRally } = await import(`${SITE}src/game/war/rallies.ts`);
const { addCohort, emptyTroopHome } = await import(`${SITE}src/game/war/troops.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const founded = now - 60 * DAY;
const password = "test1234";
const uname = "chorusvet";
const ME = uname;

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: founded };
  await saveAccounts(accounts);
}

const game = newGame("Sniklacs", "watchers", founded);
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

function must(r, what) {
  if (!r.ok) throw new Error(`${what} failed: ${r.error}`);
  return r.value;
}

// The alliance — founded two days ago (Hans formed his Nov 22).
const foundedAt = now - 2 * DAY;
must(createAlliance(game, { id: ME, name: "Sniklacs" }, { name: "Hans Band" }, foundedAt), "createAlliance");
const aid = allianceOf(game, ME).id;

// The chorus rally — the AlliancePanel's exact create payload shape
// (targetKind "chorus-site", zoneId `chorus-<ts>`), called an hour ago.
const calledAt = now - 60 * 60 * 1000;
const rally = must(
  createRally(
    game,
    { id: ME, name: "Sniklacs" },
    aid,
    {
      name: "Hit the Chorus",
      target: { kind: "chorus-site", label: "Chorus Site", zoneId: `chorus-${calledAt}` },
      launchAt: calledAt + 30 * 60 * 1000,
    },
    calledAt,
  ),
  "createRally",
);
// CHORUS_WIN=1: pledge a strong hero alongside the troops so the
// pooled force out-powers the scratch garrison (165 vs 40 headless)
// — the WIN variant: loot home, relic dust paid, report carries all
// three. Default: troops only — equal capped power, a STANDOFF.
const winHero =
  process.env.CHORUS_WIN === "1"
    ? [
        {
          id: "hero-seed-1",
          name: "Vaera Sun",
          level: 12,
          attributes: { power: 30, guard: 20, craft: 10, presence: 10 },
          specialization: null,
          skills: [],
        },
      ]
    : [];
must(pledgeToRally(game, rally.id, { id: ME, name: "Sniklacs" }, 500, winHero, calledAt + 60_000), "pledgeToRally");

// Launched through the real launch path; then the battle's clock is
// re-based so it ends ~240 s after the seed lands (a battle a real
// player launched ~one duration ago and is about to watch finish —
// the fuse covers the drive's login + navigation).
const battle = must(launchRally(game, rally.id, ME, now - 1000), "launchRally");
battle.startedAt = now - (battle.durationMs - 240_000);

const saves = { games: { [ME]: game }, activeGameId: ME };
await saveAccountSaves(uname, saves);
console.log(`[seed] account ${uname} planted: rally ${rally.id}, battle ${battle.id} ends in ~240s (durationMs ${battle.durationMs})`);
