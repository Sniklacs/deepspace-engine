// overview-commit-seed — plant the Commit Supplies proof fixture
// through the STORE layer (the command-overview-seed recipe).
//
// The colony: account ovrerun / test1234, a stocked Draconian colony
// that can field a run (step-out kits, convoy stores, 50 scientists,
// TWO field slots — deployedDomains.logistics 1 — so a team can be
// out AND a commit can still launch):
//  (a) a STAMPED landing ("the run that came home"): Observatories,
//      5 scientists sent, 2 lost, mauled — its box must show the
//      attrition line (2 of 5 · 40%) and the COMMIT <bill> SUPPLIES
//      button at the engine's own price (printed below as `bill`),
//  (b) a team DUE ~75s after the seed (2 scientists, Observatories)
//      — it lands in view through the real resolver, which stamps
//      its landing and files its report mail; the drive cross-reads
//      the record, the mail, and the board's attrition line.
// Variant SEED_VARIANT=short: supplies drop to 10 — the box must
// answer with the NEED / HAVE / SHORT ledger and no button.
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/overview-commit-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, TIMER_REBASE_STAMP, RUN_TIME_REBASE_STAMP } = await import(`${SITE}src/game/engine.ts`);
const { expeditionBill } = await import(`${SITE}src/game/client-utils.ts`);
const { getZone } = await import(`${SITE}src/game/zones.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const H = 60 * 60 * 1000;
const founded = now - 60 * DAY;
const password = "test1234";
const uname = "ovrerun";
const variant = process.env.SEED_VARIANT || "full";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: founded };
  await saveAccounts(accounts);
}

const game = newGame("Commit Prime", "draconians", founded);
game.createdAt = founded;
game.lastTick = now;
game.resources.supplies = variant === "short" ? 10 : 500_000;
game.resources.embers = 5_000;
game.resources.gas = 100_000;
game.resources.battery = 100_000;
game.resources.skmech = 100_000;
game.resources.hazmat = 1_000;
game.resources.shots = 1_000;
game.resources.alloys = 1_000;
game.resources.medkit = 1;
game.resources.mechkit = 1;
game.resources.armorkit = 1;
game.resources.chipsets = 100;
game.codices = 100;
game.scientists = 50;
game.deployedDomains.logistics = 1; // two field slots
game.isTestAccount = true;
game.gameId = uname;
game.timerRebase = TIMER_REBASE_STAMP();
game.timerRebaseRunTime = RUN_TIME_REBASE_STAMP();

// (a) THE STAMPED LANDING — as the new resolver writes them.
// (the "due" variant skips it: that phase proves the resolver's own
// stamp + mail on a colony with no other landings.)
game.expeditionLandings = variant === "due" ? [] : [{
  id: "rr-landed",
  label: "Observatories of the Still Dark",
  zoneName: "Observatories of the Still Dark",
  landedAt: now - H,
  outcome: "mauled",
  embers: 41,
  suppliesScrap: 0,
  chipset: false,
  plasma: 0,
  warplate: 2,
  relicDust: 0,
  relic: false,
  relicCore: 0,
  codices: 0,
  hazmat: 0,
  shots: 0,
  sciLost: 2,
  zoneId: "observatories",
  scientists: 5,
}];

// (b) DUE — lands ~75s after the seed through the real resolver.
// (the "nodue" variant skips it: the hammer phase wants a still
// board — a landing mid-hammer re-flows the LANDED list.)
if (variant !== "short" && variant !== "nodue") {
  game.expeditions.push({
    id: "rr-due",
    zoneId: "observatories",
    label: "Homecoming Team",
    assignedScientists: 2,
    suppliesCost: 0,
    startedAt: now - 5_000,
    durationMs: 80_000,
    status: "out",
  });
}

const bill = expeditionBill(game, getZone("observatories")).totalSupplies;

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(JSON.stringify({
  ok: true,
  account: uname,
  variant,
  seededAt: now,
  bill,
  supplies: game.resources.supplies,
  dueAt: variant === "short" || variant === "nodue" ? null : now - 5_000 + 80_000,
}));
