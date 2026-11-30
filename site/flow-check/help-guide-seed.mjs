// help-guide-seed — the TEST account for the HELP GUIDE proof
// (Nov 22 2026): commandermax / test1234, a founded Draconian save
// in the prologue-seed idiom, tuned for DETERMINISTIC officer
// behaviour:
//   · techsResearched holds only the seed's muster/scout grants —
//     no domain-line progress, no Armory hub, no Gravimetrics — so
//     the director's first suggestion is the Armory-hub path;
//   · codices 50 — enough to afford the hub (6) and Gravimetrics I
//     (4), so suggestions are affordable paths, not gates;
//   · no research running, no course laid in, no raid forming.
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/help-guide-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame } = await import(`${SITE}src/game/engine.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";
const uname = "commandermax";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Commandermax Prime", "draconians", day60);
game.createdAt = day60;
game.lastTick = now;
game.techsResearched = [
  "t1_unlock", "t2_unlock", "t3_unlock", "t4_unlock",
  "scout_probe", "muster_1", "muster_2", "muster_3",
];
game.codices = 50;
game.resources.supplies = 500000;
game.resources.embers = 5000;
game.resources.chipsets = 500;
game.resources.alloys = 1000;

game.isTestAccount = true;
game.gameId = uname;
await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(`[help-guide-seed] ${uname} seeded — codices ${game.codices}, leaders ${game.leaders?.length ?? 0}`);
