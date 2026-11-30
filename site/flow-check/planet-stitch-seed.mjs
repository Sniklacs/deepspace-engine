// planet-stitch-seed.mjs — the stitch drive's fixture. Runs AFTER
// vehicles-seed.mjs (which creates the returning veteran "retvet"):
//   1. stamps retvet's derived home section onto his save (the stamp
//      and the globe position agree by construction — homeSectionOf
//      reads the stamp first, every other reader derives from the
//      position; stamping both keeps every seam honest);
//   2. founds the NEIGHBOUR, account "stitchpal", exactly THREE
//      sections EAST of retvet's home section on the same row, with
//      a standing beachhead whose bunkers he holds — kitted (two
//      chainguns, a flak, a trebuchet across the plots) — plus two
//      fielded turret packs, so the census carries real public
//      defence counts for the stitch to stand up;
//   3. prints the census read-back as the fixture's own proof.
// The drive's defining leg: board retvet's ship at home, fly the
// typed-coords waypoint to the neighbour's section centre
// (+3 × 1609.34 m east), land on a real standing ground.
import { randomBytes, scryptSync } from "node:crypto";
import { loadAccountSaves, loadAccounts, saveAccountSaves, saveAccounts } from "../src/game/store.ts";
import { newGame } from "../src/game/engine.ts";
import { emptyWorldMap } from "../src/game/worldmap.ts";
import { DEFAULT_WORLD_SIZE, sectionCentre, wrapSection } from "../src/game/world-grid.ts";
import { homeSectionOf } from "../src/game/hive-relocation.ts";
import { seedFirstStripBeachhead } from "../src/game/war/beachheads.ts";
import { buildWorldCensus } from "../src/game/census.ts";
import { loadAllSaves } from "../src/game/store.ts";

const now = Date.now();
const day60 = now - 60 * 24 * 3600 * 1000;

// ---------- 1 · retvet: stamp the derived home section ----------
const retvetSaves = await loadAccountSaves("retvet");
const retvet = retvetSaves?.games?.retvet;
if (!retvet) {
  console.error("[stitch-seed] retvet save missing — run vehicles-seed.mjs first");
  process.exit(2);
}
const home = homeSectionOf(retvet);
retvet.worldMap = retvet.worldMap ?? emptyWorldMap(now);
retvet.worldMap.homeSection = { col: home.col, row: home.row };
retvet.worldMap.homeGlobeOverride = sectionCentre(home, DEFAULT_WORLD_SIZE);
await saveAccountSaves("retvet", retvetSaves);

// ---------- 2 · the neighbour, three sections east ----------
const NEIGHBOUR = "stitchpal";
const accounts = await loadAccounts();
if (!accounts[NEIGHBOUR]) {
  const salt = randomBytes(16).toString("hex");
  accounts[NEIGHBOUR] = { passwordHash: scryptSync("test1234", salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}
const palSection = wrapSection({ col: home.col + 3, row: home.row }, DEFAULT_WORLD_SIZE);
const pal = newGame("Stitchpal Prime", "draconians", day60);
pal.lastTick = now;
pal.resources.supplies = 5000;
pal.resources.battery = 600;
pal.resources.plasma = 240;
pal.isTestAccount = true;
pal.gameId = NEIGHBOUR;
const pwm = emptyWorldMap(now);
pwm.scoutTechResearched = true;
pwm.homeSection = { col: palSection.col, row: palSection.row };
pwm.homeGlobeOverride = sectionCentre(palSection, DEFAULT_WORLD_SIZE);
pal.worldMap = pwm;

// His standing ground: a first-strip beachhead whose bunkers HE
// holds, with real public kit emplaced — the census counts these,
// and the stitch stands exactly these counts up.
const bh = seedFirstStripBeachhead({ id: "bh-pal-1", name: "Stitchpal Strip", worldId: NEIGHBOUR, now });
const palRef = { colonyId: NEIGHBOUR, colonyName: "Stitchpal Prime", worldId: NEIGHBOUR };
const KIT = [
  [{ kind: "chaingun", name: "Chaingun" }, { kind: "chaingun", name: "Chaingun" }],
  [{ kind: "flak-turret", name: "Flak Turret" }],
  [{ kind: "trebuchet", name: "Trebuchet" }],
];
bh.bunkers.forEach((b, i) => {
  b.controller = { ...palRef };
  b.garrison = null;
  b.conversion = null;
  if (KIT[i]) b.emplaced = KIT[i].map((k) => ({ ...k }));
});
pal.beachheads = [bh];
pal.turretPacks = {
  packs: {},
  building: [],
  fielded: [
    { id: "ft-pal-1", kind: "graviton", spotId: "bh-pal-1", chair: "bench", status: "live", readyAt: now, deployedAt: now },
    { id: "ft-pal-2", kind: "chaingun", spotId: "bh-pal-1", chair: "bench", status: "live", readyAt: now, deployedAt: now },
  ],
};
await saveAccountSaves(NEIGHBOUR, { version: 2, activeGameId: NEIGHBOUR, games: { [NEIGHBOUR]: pal } });

// ---------- 3 · the census read-back ----------
const census = buildWorldCensus(await loadAllSaves(), "draconians-world", now);
const readback = census.colonies
  .filter((c) => c.gameId === "retvet" || c.gameId === NEIGHBOUR)
  .map((c) => ({
    gameId: c.gameId,
    name: c.colonyName,
    status: c.status,
    bunkersHeld: c.defenses.bunkersHeld,
    bunkerKit: c.defenses.bunkerKit,
    fielded: c.defenses.turrets,
  }));
console.log(JSON.stringify({ ok: true, homeSection: home, neighbourSection: palSection, readback }, null, 1));
