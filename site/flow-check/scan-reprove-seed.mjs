// scan-reprove-seed — veterans for the SCAN RE-PROVE proof
// (Nov 22 2026). Two identical DRACONIAN veterans (drive 1 flies
// scanvet on the shipping build; drive 2 flies scanvet2 on the
// fixed build — the wormhole cycle is world-shared and drive 1's
// pass leaves scanvet's ship in the pocket, so the accounts must
// not share a hull):
//   · Gravimetric Training I–III + a level-3 engineer seated
//     (the wormhole crew's module-layer pattern: XP 450 = L3);
//   · a starter scout (mass 40, no gun fitted — the pass debit
//     reads exactly her converged mass) parked fueled at the
//     salvage-proven park (-15, DOOR_Z+6);
//   · a salvage module in the gear locker (drive 2 fits it and
//     works the wreck it flies to).
// The WORLD carries (planted through the game's own records):
//   · the wormhole cycle, Heavy / 800, mouth in belt 0 at
//     (120, 0), inside mouth (150, 0) — the ships-seed shape
//     verbatim, so the wave-1 comparison is apples to apples;
//   · a planet-frame WRECK 900 m EAST of the park — far enough
//     that FLY THERE must actually fly (the salvage drive's
//     40 m wreck stood at the nose and could never convict the
//     missing scanFlyThere arm).
//
// Usage: cd <site> && WORLD_ID=draconians-world bun flow-check/scan-reprove-seed.mjs
import { randomBytes, scryptSync } from "node:crypto";
import { writeFileSync } from "node:fs";

const SITE = new URL("..", import.meta.url).pathname;
const { loadAccounts, saveAccounts, saveAccountSaves, transactWorldWrecks } = await import(`${SITE}src/game/store.ts`);
const { newGame, ensureTroops } = await import(`${SITE}src/game/engine.ts`);
const { emptyWorldMap } = await import(`${SITE}src/game/worldmap.ts`);
const { ensureStarterScout } = await import(`${SITE}src/game/shipyard.ts`);
const { addCohort } = await import(`${SITE}src/game/war/troops.ts`);
const { HOME_GROUND_ID } = await import(`${SITE}src/game/home-ground.ts`);
const { DOOR_Z } = await import(`${SITE}src/game/ground/ground-model.ts`);
const { buildWreck, grantSalvageGear } = await import(`${SITE}src/game/salvage.ts`);

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const day60 = now - 60 * DAY;
const password = "test1234";

const SHIP_AT = { x: -15, z: DOOR_Z + 6 };
const BUGGY_AT = { x: 12, z: DOOR_Z + 6 };

async function seedVet(uname, display) {
  const accounts = await loadAccounts();
  if (!accounts[uname]) {
    const salt = randomBytes(16).toString("hex");
    accounts[uname] = { passwordHash: scryptSync(password, salt, 64).toString("hex"), salt, createdAt: day60 };
    await saveAccounts(accounts);
  }
  const game = newGame(display, "draconians", day60);
  game.createdAt = day60;
  game.lastTick = now;
  game.techsResearched = [
    "t1_unlock", "t2_unlock", "t3_unlock", "t4_unlock",
    "scout_probe", "muster_1", "muster_2", "muster_3",
    "gravimetric_1", "gravimetric_2", "gravimetric_3",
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
  ensureStarterScout(game, now);

  const heroId = game.leaders?.[0]?.id ?? game.earnedHeroes?.[0]?.id ?? null;
  if (heroId) {
    game.vehicleFits = game.vehicleFits ?? {};
    game.vehicleFits.ship = { ...(game.vehicleFits.ship ?? {}), engineerId: heroId };
    game.mechSkills = { ...(game.mechSkills ?? {}), [heroId]: { xp: 450 } };
  }

  game.vehicleMachines = {
    buggy: {
      groundId: HOME_GROUND_ID,
      x: BUGGY_AT.x, z: BUGGY_AT.z,
      heading: 0, hull01: 1, destroyed: false,
      power: { fuel: 4, battery: 4, active: "fuel" },
    },
    ship: {
      groundId: HOME_GROUND_ID,
      x: SHIP_AT.x, z: SHIP_AT.z,
      heading: 0, mode: "parked", hull01: 1, pilotHeroId: null,
      power: { fuel: 4, battery: 4, active: "fuel" },
    },
  };

  grantSalvageGear(game, { kind: "tool", ref: "salvage", qty: 1, remnant: false });

  await saveAccountSaves(uname, { version: 2, activeGameId: uname, games: { [uname]: game } });
  return heroId;
}

const eng1 = await seedVet("scanvet", "Scanvet Prime");
const eng2 = await seedVet("scanvet2", "Scanvet Second");

// THE WORMHOLE CYCLE (ships-seed shape verbatim).
writeFileSync(`${SITE}data/world-wormhole.json`, JSON.stringify({
  version: 1,
  cycle: {
    cycleIndex: 0, phase: "open", cls: "Heavy",
    capacityTotal: 800, capacityLeft: 800,
    spawnedAt: now, closesAt: now + 48 * 3600_000, darkUntil: 0,
    outside: { frame: "belt", beltIndex: 0, x: 120, z: 0 },
    inside: { x: 150, z: 0 },
  },
  pocketLives: {},
}));

// THE FAR PLANET WRECK (the game's own builders + transact).
let wreck = null;
for (let i = 0; i < 50 && !wreck; i++) {
  const candidate = buildWreck(
    `wreck-scan-seed-${i}`,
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
    { frame: "planet", beltIndex: null, x: SHIP_AT.x + 900, z: SHIP_AT.z, ownerId: "another-colony" },
    now,
  );
  if (candidate.items.length >= 3) wreck = candidate;
}
await transactWorldWrecks((file) => {
  file.wrecks = file.wrecks.filter((w) => !w.id.startsWith("wreck-scan-seed") && !w.id.startsWith("wreck-scan-live"));
  if (wreck) file.wrecks.push(wreck);
});

console.log(JSON.stringify({
  ok: true,
  accounts: ["scanvet", "scanvet2"],
  engineers: [eng1, eng2],
  shipAt: SHIP_AT,
  wreckId: wreck?.id ?? null,
  wreckItems: wreck?.items.length ?? 0,
  wreckAt: wreck ? { x: wreck.x, z: wreck.z } : null,
}));
