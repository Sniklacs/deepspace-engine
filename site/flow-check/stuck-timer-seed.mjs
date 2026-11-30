// stuck-timer-seed — plant the stuck-timer proof fixture through the
// STORE layer (the dead-glass-seed recipe, single account).
//
// The colony: account stucktest / test1234, a stocked Draconian colony
// carrying the convicted legacy shapes on REAL records:
//  (a) a study whose durationMs is GONE (the parked row),
//  (b) a research job whose startedAt is GONE,
//  (c) a null entry in expeditions beside a run whose durationMs is GONE,
//  (d) a due domain deploy whose deployablePrograms is a MAP, not a list,
//  (e) controls that must behave exactly as before: a healthy 5h study
//      (keeps counting) and a healthy DUE armory build (lands its tier).
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/stuck-timer-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, TIMER_REBASE_STAMP, RUN_TIME_REBASE_STAMP } = await import(`${SITE}src/game/engine.ts`);
const { raceFamilies } = await import(`${SITE}src/game/armory.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const H = 60 * 60 * 1000;
const founded = now - 60 * DAY;
const password = "test1234";
const uname = "stucktest";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: founded };
  await saveAccounts(accounts);
}

const game = newGame("Stuck Timer Prime", "draconians", founded);
game.createdAt = founded;
game.lastTick = now;
game.resources.supplies = 500_000;
game.resources.embers = 5_000;
game.resources.chipsets = 500;
game.resources.alloys = 1_000;
game.codices = 100;
game.scientists = 50;
game.insight = 1_000;
game.isTestAccount = true;
game.gameId = uname;
game.timerRebase = TIMER_REBASE_STAMP();
game.timerRebaseRunTime = RUN_TIME_REBASE_STAMP();

// (a) THE PARKED STUDY — no durationMs at all.
const stuckStudy = { id: "st-stuck", kind: "ember", startedAt: now - 1000, status: "studying" };
game.studies.push(stuckStudy);
// (e) control — a healthy chipset study with 5h to run.
game.studies.push({ id: "st-healthy", kind: "chipset", startedAt: now, durationMs: 5 * H, status: "studying" });
// (b) THE PARKED JOB — no startedAt at all.
const stuckJob = { id: "st-job", techId: "w1", leaderId: game.leaders[0]?.id ?? "l1", durationMs: 1000, status: "researching" };
game.researchJobs.push(stuckJob);
// (c) THE SCARRED EXPEDITION LIST — a null entry, then a clockless run.
game.expeditions.push(null);
const stuckRun = { id: "st-run", zoneId: "outer-ruins", label: "Clockless Team", assignedScientists: 1, suppliesCost: 0, startedAt: now - 1000, status: "out" };
game.expeditions.push(stuckRun);
// (d) THE DRIFTED DEPLOY — due, but deployablePrograms is a map.
game.deployablePrograms = {};
game.programDeploy = { domain: "industry", startedAt: now - 1000, durationMs: 1000 };
// (e) control — a healthy DUE armory build (done an hour ago).
const fam = raceFamilies("draconians")[0];
game.armoryBuilds = { [fam.id]: { targetTier: 2, startedAt: now - 2 * H, doneAt: now - H } };

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(JSON.stringify({ ok: true, account: uname, seededAt: now, family: fam.id, completedExpeditions: game.completedExpeditions }));
