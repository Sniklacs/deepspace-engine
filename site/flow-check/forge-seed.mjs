// forge-seed — a stocked colony for the Forge-proper proof drives
// (Nov 23 2026). Modeled on production-seed.mjs, trimmed to what the
// Forge room reads:
//   · stores: alloys to refine, embers/chipsets/warplate stocked,
//     PLASMA AT ZERO so the TEMPER burn's answer (0 → 1) is visible on
//     the dial and in the ledger;
//   · the line mid-work: a POWER CELL job started ~3 min ago, landing
//     ~25 s after the room first opens (its bill already paid, as a
//     real in-flight job's is);
//   · a REMNANT CHAINGUN in the locker (the repair ingot's customer);
//   · plasma_refinement researched (TEMPER's gate).
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/forge-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { ensureStarterScout } = await import(`${SITE}src/game/shipyard.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);
const { grantSalvageGear } = await import(`${SITE}src/game/salvage.ts`);
const { ensureRelics } = await import(`${SITE}src/game/relics.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";
const uname = "forgevet";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Forgevet Prime", "draconians", day60);
game.createdAt = day60;
game.lastTick = now;
game.techsResearched = [
  "t1_unlock", "t2_unlock", "t3_unlock", "t4_unlock",
  "scout_probe", "muster_1", "muster_2", "muster_3",
  "gravimetric_1", "gravimetric_2", "armory_hub", "plasma_refinement",
];
game.resources.supplies = 500000;
game.resources.embers = 5000;
game.resources.chipsets = 500;
game.resources.alloys = 1000;
game.resources.warplate = 40;
game.resources.plasma = 0;
game.resources.gas = 50;
game.resources.battery = 50;
game.resources.armorkit = 20;
game.resources.mats = { grays: 500, nephilim: 500, draconians: 1000, anunnaki: 500, ashtar: 500, watchers: 500 };
game.codices = 100;
ensureRelics(game).dust = 10;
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

grantSalvageGear(game, { kind: "gun", ref: "chaingun", qty: 1, remnant: true });

// The line mid-work: one power cell on the burn, landing ~25 s after
// the room opens; a weapon mount already on the parts shelf.
game.production = {
  parts: { "weapon-mount": 1 },
  jobs: [
    { id: "prod-forge-seed-1", kind: "component", ref: "power-cell", name: "Power Cell", startedAt: now - 170000, readyAt: now + 25000 },
  ],
  seq: 5,
};

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(`[forge-seed] veteran ${uname} founded; power cell lands ~25s after first sync; plasma 0 (temper answers 0 -> 1)`);
