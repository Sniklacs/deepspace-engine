// production-seed — a veteran for the production-line proof
// (Nov 22 2026): the chain's whole cast, planted through the game's
// own records —
//   · stores stocked for the line (alloys to refine, the five
//     materials, race material, relic dust earned and held);
//   · a REMNANT CHAINGUN in the gear locker (grantSalvageGear) —
//     the repair desk's customer;
//   · the line mid-work: a POWER CELL job landing seconds after
//     the bench first opens, a MINING MODULE job landing seconds
//     after that (their bills already paid, as a real in-flight
//     job's are), and the mount + sensor parts the module's start
//     would have eaten already in stock from an earlier run;
//   · an extractor pack CARRIED on the command ship's rack (the
//     claim-planting price) and one more in inventory;
//   · a HELD VICTOR CLAIM on belt 0's first Victor rock, written
//     into the world belt file the way a won landing writes it.
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/production-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves, transactWorldBelts } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { ensureStarterScout } = await import(`${SITE}src/game/shipyard.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);
const { HOME_GROUND_ID } = await import(`${SITE}src/game/home-ground.ts`);
const { DOOR_Z } = await import(`${SITE}src/game/ground/ground-model.ts`);
const { grantSalvageGear } = await import(`${SITE}src/game/salvage.ts`);
const { ensureRelics } = await import(`${SITE}src/game/relics.ts`);
const { ensureVehicleFits } = await import(`${SITE}src/game/vehicle-loadouts.ts`);
const { turretPackStateOf } = await import(`${SITE}src/game/turret-packs.ts`);
const { spaceBelt } = await import(`${SITE}src/game/space-belts.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";
const uname = "prodvet";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Prodvet Prime", "draconians", day60);
game.createdAt = day60;
game.lastTick = now;
game.techsResearched = [
  "t1_unlock", "t2_unlock", "t3_unlock", "t4_unlock",
  "scout_probe", "muster_1", "muster_2", "muster_3",
  "gravimetric_1", "gravimetric_2", "armory_hub",
];
game.resources.supplies = 500000;
game.resources.embers = 5000;
game.resources.chipsets = 500;
game.resources.alloys = 1000;
game.resources.warplate = 40;
game.resources.plasma = 30;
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

// Her park: the pilot-recovery seed's proven clear spot.
const SHIP_AT = { x: -15, z: DOOR_Z + 6 };
const BUGGY_AT = { x: 12, z: DOOR_Z + 6 };
game.vehicleMachines = {
  buggy: {
    groundId: HOME_GROUND_ID,
    x: BUGGY_AT.x,
    z: BUGGY_AT.z,
    heading: 0,
    hull01: 1,
    destroyed: false,
    power: { fuel: 4, battery: 4, active: "fuel" },
  },
  ship: {
    groundId: HOME_GROUND_ID,
    x: SHIP_AT.x,
    z: SHIP_AT.z,
    heading: 0,
    mode: "parked",
    hull01: 1,
    pilotHeroId: null,
    power: { fuel: 4, battery: 4, active: "fuel" },
  },
};

// The repair desk's customer: a remnant chaingun in the locker.
grantSalvageGear(game, { kind: "gun", ref: "chaingun", qty: 1, remnant: true });

// An extractor pack CARRIED on the ship's rack (+1 in inventory):
// the pool counts both, the rack carries one.
const packs = turretPackStateOf(game);
packs.packs["extractor"] = 2;
game.turretPacks = packs;
const fits = ensureVehicleFits(game);
fits.ship.rack.push({ type: "pack", id: "extractor", qty: 1 });

// The line mid-work: two jobs whose bills are already paid, landing
// seconds apart once the bench's first sync runs; the parts shelf
// holds the mount + sensor an earlier run banked.
game.production = {
  parts: { "weapon-mount": 1, "sensor-core": 1 },
  jobs: [
    { id: "prod-seed-1", kind: "component", ref: "power-cell", name: "Power cell", readyAt: now + 15000 },
    { id: "prod-seed-2", kind: "module", ref: "mining", name: "Mining module", readyAt: now + 45000 },
  ],
  seq: 2,
};

// The held claim: belt 0's first Victor rock, garrisoned.
const victor = spaceBelt("draconians-world", 0).rocks.find((r) => r.kind === "victor");
await transactWorldBelts((f) => {
  f.claims[victor.id] = {
    rockId: victor.id,
    holderId: uname,
    claimedAt: now - DAY,
    garrison: [{ id: "c-reaver-seed", type: "reaver", tier: 1, count: 12, veterans: 0, musteredAt: now - DAY }],
  };
  return f;
});

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(`[prod-seed] veteran ${uname} founded; claim on ${victor.id} (${victor.name}); line jobs land at +15s/+45s`);
