// vehicles-seed — the FREE-TRAVEL LAW drive's fixture: the dead-glass
// returning veteran (retvet / test1234 — stocked day-60 Draconian
// colony, starter Scout in the shipyard, NO machine record) PLUS one
// standing beachhead (bh-1, seeded with the game's own
// seedFirstStripBeachhead — the beachhead-figures fixture pattern),
// so the drive can stand on all three ground kinds: home, beachhead,
// and a Circuit exploration site (the veteran's own island carries
// the sites; no fixture needed for those).
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/vehicles-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { ensureStarterScout } = await import(`${SITE}src/game/shipyard.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);
const { seedFirstStripBeachhead } = await import(`${SITE}src/game/war/beachheads.ts`);
const { freshSiteName } = await import(`${SITE}src/game/war/beachhead-names.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";
const uname = "retvet";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Retvet Prime", "draconians", day60);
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
const granted = ensureStarterScout(game, now);

// The standing beachhead (the drive's second ground).
if (!(game.beachheads ?? []).length) {
  game.beachheads = [
    seedFirstStripBeachhead({ id: "bh-1", name: freshSiteName(uname).name, worldId: uname, now }),
  ];
}

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(JSON.stringify({
  ok: true,
  account: uname,
  starterScout: granted ? granted.id : "already-held",
  ships: game.worldMap?.shipyard?.ships?.length ?? 0,
  beachheads: (game.beachheads ?? []).map((b) => b.id),
  cwd: process.cwd(),
}));
