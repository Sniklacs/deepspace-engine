// turret-look-seed — plant the audit fixture for the turret look
// audit (Nov 14 2026) through the STORE layer, mirroring
// ground-turret-fire-seed.mjs's shape.
//
// THE FIXTURE: account "tlcrew" (password test1234), a founded
// Draconian colony whose TurretPackState.fielded carries ALL 13
// turret kinds as FREE-PLACED packs (groundPos) in one row on the
// home beachhead ground: z = 100, x from -60 to +60 in 10 m steps
// (spawn stands at (0, 122.6) facing the shore (-z), so the row
// stands 22.6 m ahead of the door). Two WRECKED stands (hp01 0)
// close the row's ends at the same z: a chaingun wreck at x -70
// and a thunder wreck at x +70 — the wreck read rides the same pass.
// Row order (west -> east) is printed as JSON for the drive.
//
// Usage: cd <world-scratch-dir> && bun <site>/flow-check/turret-look-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureBeachheads } = await import(`${SITE}src/game/engine.ts`);

const now = Date.now();
const password = "test1234";
const UNAME = "tlcrew";

const accounts = await loadAccounts();
if (!accounts[UNAME]) {
  const salt = randomBytes(16).toString("hex");
  accounts[UNAME] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: now };
  await saveAccounts(accounts);
}

const game = newGame("TlCrew Cradle", "draconians", now);
game.lastTick = now;
game.resources.supplies = 9000;
game.resources.warplate = 1000;
game.resources.plasma = 500;
game.isTestAccount = true;
game.gameId = UNAME;
ensureBeachheads(game, now);

const bh = game.beachheads[0];
const spotId = bh.bunkers[0]?.id ?? "place:bh-home";

const KINDS = [
  "chaingun", "rocket-turret", "longeye-post", "supply-turret",
  "plasma-lance", "emp-turret", "flak-turret", "thunder-turret",
  "targeting-array", "aegis-interceptor", "radar-tower",
  "graviton-turret", "trebuchet",
];
const ROW_Z = 100;
const fielded = KINDS.map((kind, i) => ({
  id: `tl-${kind}`,
  kind,
  spotId,
  chair: "ground",
  status: "live",
  readyAt: now - 1000,
  deployedAt: now - 61000,
  groundPos: { x: -60 + i * 10, z: ROW_Z },
}));
fielded.push({
  id: "tl-wreck-chaingun", kind: "chaingun", spotId, chair: "ground",
  status: "live", readyAt: now - 1000, deployedAt: now - 61000,
  hp01: 0, groundPos: { x: -70, z: ROW_Z },
});
fielded.push({
  id: "tl-wreck-thunder", kind: "thunder-turret", spotId, chair: "ground",
  status: "live", readyAt: now - 1000, deployedAt: now - 61000,
  hp01: 0, groundPos: { x: 70, z: ROW_Z },
});
game.turretPacks = { packs: {}, building: [], fielded };

await saveAccountSaves(UNAME, { version: 2, activeGameId: UNAME, games: { [UNAME]: game } });
console.log(JSON.stringify({
  ok: true, account: UNAME, beachhead: bh.id, spotId,
  row: KINDS.map((kind, i) => ({ kind, x: -60 + i * 10, z: ROW_Z })),
  wrecks: [{ kind: "chaingun", x: -70, z: ROW_Z }, { kind: "thunder-turret", x: 70, z: ROW_Z }],
}));
