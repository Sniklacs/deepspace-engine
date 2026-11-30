// stranded-recovery-seed — HANS'S LIVE STRANDED STATE, planted honestly
// (Nov 22 2026): ONE ship — the tow/logistics hull herself — INTACT and
// DRY ~2,970 m from the Cradle door, no buggy standing, the pilot's
// presence stand beside her. Variants by env:
//   SR_SHAPE=tender (default): the roster holds ONE ship — a Tender,
//     and she IS the standing command hull (ships[0]). She is the tow
//     ship; nobody in his fleet can answer her.
//   SR_SHAPE=fleet: the roster holds a scout (ships[0], the stranded
//     command hull, dry in the field) AND a ready Tender berthed at
//     the Cradle — his logistics exists, fueled, elsewhere.
//   SR_SHAPE=buggytow: the command ship stands DRY AT HER HOME PARK
//     (she cannot answer), the buggy lies WRECKED in the deep field.
//   SR_SHIP=down: the standing ship is a wreck (mode "down", hull 0).
//   SR_STORES=stocked (default): stores hold gas 50 / battery 50.
//   SR_STORES=empty: stores hold NO gas and NO battery — the instant
//     store-load has nothing to load; supplies still stocked.
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/stranded-recovery-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap, shipName } = await import(`${SITE}src/game/worldmap.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);
const { HOME_GROUND_ID } = await import(`${SITE}src/game/home-ground.ts`);
const { DOOR_Z } = await import(`${SITE}src/game/ground/ground-model.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";
const uname = "strandvet";

const SHAPE = process.env.SR_SHAPE || "tender";
const STORES = process.env.SR_STORES || "stocked";
const DOWN = process.env.SR_SHIP === "down";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Strandvet Prime", "draconians", day60);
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
game.resources.gas = STORES === "empty" ? 0 : 50;
game.resources.battery = STORES === "empty" ? 0 : 50;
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

// THE ROSTER, planted by hand (no starter grant — the stamp says it
// already landed, so ensureStarterScout never fires on this save).
const { ensurePersonalShipyard } = await import(`${SITE}src/game/shipyard.ts`);
ensurePersonalShipyard(wm);
wm.shipyard.starterGrantedAt = day60;
wm.shipyard.seq = 3;
const mkShip = (id, cls) => ({
  id,
  class: cls,
  raceId: "draconians",
  name: shipName("draconians", cls),
  status: "ready",
});
if (SHAPE === "tender") {
  wm.shipyard.ships = [mkShip("ship-tender-1", "tender")];
} else {
  // fleet + buggytow: the command hull is a scout; the Tender berthed
  // at the Cradle is the second hull (buggytow doesn't carry her —
  // the colony fallback is what that shape grades).
  wm.shipyard.ships = SHAPE === "fleet"
    ? [mkShip("ship-scout-1", "scout"), mkShip("ship-tender-1", "tender")]
    : [mkShip("ship-scout-1", "scout")];
}

// THE FIELD: the ship ~2,970 m from the Cradle door (the pilot-
// recovery field plant's own spot), the pilot standing beside her.
const SHIP_FIELD = { x: 2100, z: 2225 };
const SHIP_HOME = { x: -15, z: DOOR_Z + 6 };
const shipAt = SHAPE === "buggytow" ? SHIP_HOME : SHIP_FIELD;
game.vehicleMachines = {
  buggy: SHAPE === "buggytow"
    ? {
        groundId: HOME_GROUND_ID,
        x: SHIP_FIELD.x + 15,
        z: SHIP_FIELD.z,
        heading: 0,
        hull01: 0,
        destroyed: true,
        power: { fuel: 0, battery: 0, active: "fuel" },
      }
    : null,
  ship: {
    groundId: HOME_GROUND_ID,
    x: shipAt.x,
    z: shipAt.z,
    heading: 0,
    mode: DOWN ? "down" : "parked",
    hull01: DOWN ? 0 : 1,
    pilotHeroId: null,
    power: { fuel: 0, battery: 0, active: "fuel" },
  },
};
game.presence = {
  stand: {
    groundId: HOME_GROUND_ID,
    groundLabel: "the deep field",
    // Beside the machine he serves: the ship's prompt radius is
    // 6 m (a +3/+3 stand reads), the buggy's is 4 m — the same
    // offset left him 4.24 m from the buggy, outside her radius,
    // so the buggytow stand hugs her at +2/+2 (2.83 m).
    x: (SHAPE === "buggytow" ? SHIP_FIELD.x + 15 : shipAt.x) + (SHAPE === "buggytow" ? 2 : 3),
    z: (SHAPE === "buggytow" ? SHIP_FIELD.z : shipAt.z) + (SHAPE === "buggytow" ? 2 : 3),
    yaw: 0,
  },
};

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
console.log(JSON.stringify({
  ok: true,
  account: uname,
  shape: SHAPE,
  stores: STORES,
  down: DOWN,
  roster: wm.shipyard.ships.map((s) => `${s.class}:${s.name}`),
  shipAt,
  shipPower: game.vehicleMachines.ship.power,
  storeStock: { gas: game.resources.gas, battery: game.resources.battery, supplies: game.resources.supplies },
  cwd: process.cwd(),
}));
