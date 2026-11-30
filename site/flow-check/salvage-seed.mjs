// salvage-seed — a veteran for the salvage proof (Nov 22 2026):
// his command ship stands fueled at her door park, a SALVAGE
// MODULE and a remnant chaingun rest in his gear locker (granted
// through the game's own grantSalvageGear record path), and the
// WORLD carries two salvage truths planted through the game's own
// records (transactWorldWrecks + the manifest builders):
//   · a planet-frame WRECK 40 m east of the ship's park — inside
//     work range of her stand, inside the Gravimetric-I scan;
//   · a battlefield's FALLEN GEAR on the ship's own park spot —
//     worked from the air the moment she lifts straight up.
// Gravimetric Training I+II are researched (the scan stands).
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/salvage-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { ensureStarterScout } = await import(`${SITE}src/game/shipyard.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);
const { HOME_GROUND_ID } = await import(`${SITE}src/game/home-ground.ts`);
const { DOOR_Z } = await import(`${SITE}src/game/ground/ground-model.ts`);
const { transactWorldWrecks } = await import(`${SITE}src/game/store.ts`);
const { buildWreck, buildFieldGear, grantSalvageGear } = await import(`${SITE}src/game/salvage.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";
const uname = "salvvet";

const accounts = await loadAccounts();
if (!accounts[uname]) {
  const salt = randomBytes(16).toString("hex");
  accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
  await saveAccounts(accounts);
}

const game = newGame("Salvvet Prime", "draconians", day60);
game.createdAt = day60;
game.lastTick = now;
game.techsResearched = [
  "t1_unlock", "t2_unlock", "t3_unlock", "t4_unlock",
  "scout_probe", "muster_1", "muster_2", "muster_3",
  "gravimetric_1", "gravimetric_2",
];
game.resources.supplies = 500000;
game.resources.embers = 5000;
game.resources.chipsets = 500;
game.resources.alloys = 1000;
game.resources.gas = 50;
game.resources.battery = 50;
game.resources.armorkit = 20;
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

// THE LOCKER: a whole salvage module + a remnant chaingun, granted
// through the game's own locker path (what a wreck's unload or a
// production grant would write).
grantSalvageGear(game, { kind: "tool", ref: "salvage", qty: 1, remnant: false });
grantSalvageGear(game, { kind: "gun", ref: "chaingun", qty: 1, remnant: true });

await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });

// THE WORLD'S SALVAGE TRUTHS (planted through the world file's own
// transact — the same door the scuttle seam writes through). The
// builders are deterministic in id; walk ids until the fates leave
// a manifest worth reading (>= 3 pieces on the wreck, >= 2 on the
// field) so the proof never hinges on one roll.
let wreck = null;
for (let i = 0; i < 50 && !wreck; i++) {
  const candidate = buildWreck(
    `wreck-salv-seed-${i}`,
    {
      shipName: "Kestrel Dawn",
      cls: "frigate",
      chorus: false,
      mass: 120,
      gunKind: "chaingun",
      tier: 2,
      toolKind: "mining",
      rack: [
        { type: "resource", id: "supplies", qty: 5 },
        { type: "pack", id: "chaingun", qty: 1 },
      ],
      modifierLines: [["mod-hot-load"]],
      holdEmbers: 12,
      holdAlloys: 0,
    },
    { frame: "planet", beltIndex: null, x: SHIP_AT.x + 40, z: SHIP_AT.z, ownerId: "another-colony" },
    now,
  );
  if (candidate.items.length >= 3) wreck = candidate;
}
let field = null;
for (let i = 0; i < 50 && !field; i++) {
  const candidate = buildFieldGear(
    `field-salv-seed-${i}`,
    { weaponKinds: ["chaingun", "chaingun", "chaingun"], modifierLines: [["mod-plate-weave"]] },
    { groundId: HOME_GROUND_ID, label: "Fallen gear — the Kestrel's escort", x: SHIP_AT.x, z: SHIP_AT.z },
    now,
  );
  if (candidate.items.length >= 2) field = candidate;
}
await transactWorldWrecks((file) => {
  file.wrecks = file.wrecks.filter((w) => !w.id.startsWith("wreck-salv-seed"));
  file.fields = file.fields.filter((f) => !f.id.startsWith("field-salv-seed"));
  if (wreck) file.wrecks.push(wreck);
  if (field) file.fields.push(field);
});

console.log(JSON.stringify({
  ok: true,
  account: uname,
  starterScout: granted ? granted.id : "already-held",
  wreckId: wreck?.id ?? null,
  wreckItems: wreck?.items.length ?? 0,
  wreckDestroyed: wreck?.destroyedCount ?? 0,
  fieldId: field?.id ?? null,
  fieldItems: field?.items.length ?? 0,
  shipAt: SHIP_AT,
  cwd: process.cwd(),
}));
