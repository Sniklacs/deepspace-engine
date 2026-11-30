// command-overview-seed — plant the Command Overview proof fixture
// through the STORE layer (the dead-glass-seed recipe, single account).
//
// The colony: account ovtest / test1234, a stocked Draconian colony
// carrying exactly the states the overview must answer for:
//  (a) a team OUT on a long run ("Dust Team", back in ~6h),
//  (b) a team due to land ~75 seconds after the seed lands
//      ("Homecoming Team") — the drive opens the overview and watches
//      it move OUT → LANDED in view, no reload,
//  (c) work in progress (a study, a research job, an armory build)
//      beside EMPTY queues (production bench, personal shipyard,
//      tier builds) that must stand idle in plain words,
//  (d) an unclaimed balance of 350 Embers (3 rewards) whose only
//      claim door is the Trading Post.
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/command-overview-seed.mjs
// (the store's data dir follows process.cwd() — run from the site dir.)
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
const uname = "ovtest";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: founded };
  await saveAccounts(accounts);
}

const game = newGame("Overview Prime", "draconians", founded);
game.createdAt = founded;
game.lastTick = now;
game.resources.supplies = 500_000;
game.resources.embers = 5_000;
game.resources.chipsets = 500;
game.resources.alloys = 1_000;
game.codices = 100;
game.scientists = 50;
game.isTestAccount = true;
game.gameId = uname;
// TIMER STAMPS: advance() re-bases any OUT expedition whose save
// lacks the current timer stamps (the legacy migrations — a real
// new game never feels them, having no runs out). A save written by
// today's build carries both stamps after its first advance; plant
// them here so the fixture's timers mean what they say — without
// them the 80-second due run was stretched to ~40 minutes on first
// read (drive run 5's evidence: "back in 39m 37s").
game.timerRebase = TIMER_REBASE_STAMP();
game.timerRebaseRunTime = RUN_TIME_REBASE_STAMP();

// (a) OUT — a long run to the Observatories.
game.expeditions.push({
  id: "ov-out",
  zoneId: "observatories",
  label: "Dust Team",
  assignedScientists: 2,
  suppliesCost: 0,
  startedAt: now,
  durationMs: 6 * H,
  status: "out",
});
// (b) DUE — lands ~75s after the seed: out the door 5s ago on an 80s run.
game.expeditions.push({
  id: "ov-due",
  zoneId: "observatories",
  label: "Homecoming Team",
  assignedScientists: 2,
  suppliesCost: 0,
  startedAt: now - 5_000,
  durationMs: 80_000,
  status: "out",
});
// (c) WORKING — a study, a research job, an armory build.
game.studies.push({ id: "ov-study", kind: "ember", startedAt: now, durationMs: 5 * H, status: "studying" });
game.researchJobs.push({
  id: "ov-research",
  techId: "w1",
  leaderId: game.leaders[0]?.id ?? "l1",
  startedAt: now,
  durationMs: 6 * H,
  status: "researching",
});
const fam = raceFamilies("draconians")[0];
game.armoryBuilds = { [fam.id]: { targetTier: 2, startedAt: now, doneAt: now + 4 * H } };
// (c) EMPTY — the bench holds no jobs; the personal yard queues none;
// no tier builds stand. (newGame's own worldMap already carries the
// starter Scout in `ships`, with an empty `queue`.)
game.production = { parts: {}, jobs: [], seq: 1 };
// (d) WAITING — 350 Embers, 3 rewards deep, claimed only at the Post.
game.unclaimedRewards = 350;
game.unclaimedRewardCount = 3;

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(JSON.stringify({
  ok: true,
  account: uname,
  seededAt: now,
  dueAt: now - 5_000 + 80_000,
  family: fam.id,
  shipQueue: game.worldMap?.shipyard?.queue?.length ?? -1,
}));
