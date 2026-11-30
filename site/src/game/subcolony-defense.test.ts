// Pins for SUB-COLONY DEFENSE + TURRET HANDLING (owner, Nov 4 2026):
// the kitty's accounting, the section record, free placement, the
// place caps, the feed-after-move law, garrison residency + draw-out,
// and the raid read's wall (defenses public, the kitty never).
import { describe, expect, test } from "bun:test";
import {
  claimHusk,
  resolveStarvedSubColonies,
  resolveSubColonies,
  resolveSubColonyMusters,
  enqueueSubColonyMuster,
  settleSubColonyKittyUpkeep,
  resolveSubColonyDefections,
  subColonyFeedOutlook,
  SUBCOLONY_DEFECTION_GRACE_MS,
  shipSubColonySupplies,
  subColonyTroopCount,
  SUBCOLONY_SETUP_MS,
  SUBCOLONY_STARVE_MS,
  SUBCOLONY_UPKEEP_PER_DAY,
} from "./subcolonies";
import { ensureKitty, kittyBalance, kittyCredit, kittyDebit } from "./subcolony-kitty";
import {
  COLONY_SECTION_SPOT_ID,
  COLONY_TURRET_CAP,
  SUBCOLONY_TURRET_CAP,
  deployAtPlace,
  drawOutSubColonyTroops,
  ensureSubColonySection,
  moveFieldedTurret,
  placeDeployGate,
  placeTurretCount,
  resolveSubColonyTurretShot,
  subColonyDefenderStocks,
  subColonyDefenseRead,
  subColonyDefensivePositions,
  subColonyFeedPlan,
  subColonyFeedBook,
  subColonyGarrisonStands,
  subColonySectionId,
  subColonySpotId,
  subColonyTileHeightAt,
} from "./subcolony-defense";
import { groundHeightAt } from "./ground/ground-height";
import { sectionDeposits } from "./site-sections";
import { ZONES } from "./zones";
import { emptyWorldMap, colonyKey, type KnownColony } from "./worldmap";
import { WORLD_CONFIG_PUBLIC } from "./world-config";
import { ensureBuildingTiers } from "./building-tiers";
import type { GameState } from "./types";
import {
  emptyTurretPackState,
  packCount,
  resolveFieldedTurrets,
  turretCanFire,
  type TurretPackState,
} from "./turret-packs";
import { emptyRoster, rosterCount } from "./war/troops";
import { fieldedKitAt, turretFeedPlanCombined, type Bunker } from "./war/beachheads";

const NOW = 1_700_000_000_000;
const DAY = SUBCOLONY_SETUP_MS; // the 24h clock the whole system ticks on
const HOME = WORLD_CONFIG_PUBLIC.worldId;
const LEVEL = 10; // Defense Systems level: chaingun unlocked, global cap 7+

function husk(id: string): KnownColony {
  return {
    id,
    serverId: HOME,
    ownerName: "Old Owner",
    race: "draconians",
    status: "husk",
    lastScouted: NOW - 1000,
  };
}

function testState(supplies = 1_000_000): GameState {
  const s = {
    gameId: "colony-1",
    playerName: "TestWarlord",
    resources: { supplies },
    techsResearched: ["tech-a"],
    worldMap: emptyWorldMap(NOW),
    troops: {
      home: { roster: emptyRoster(), musterQueue: [], hungerSince: null, lastUpkeepAt: NOW, seq: 1 },
      bands: [],
      history: [],
    },
    turretPacks: emptyTurretPackState(),
  } as unknown as GameState;
  ensureBuildingTiers(s);
  return s;
}

/** A claimed, live sub colony + its key. */
function liveSub(s: GameState, id = "husk-1"): { key: string; colony: KnownColony; liveAt: number } {
  const key = colonyKey(HOME, id);
  s.worldMap!.known[key] = husk(id);
  claimHusk(s, key, NOW);
  const liveAt = NOW + DAY + 1;
  resolveSubColonies(s, liveAt);
  return { key, colony: s.worldMap!.known[key], liveAt };
}

function packs(s: GameState, kind: string, n: number): TurretPackState {
  const ps = s.turretPacks!;
  ps.packs[kind] = (ps.packs[kind] ?? 0) + n;
  return ps;
}

// ============================================================================
// THE KITTY — accounting exact to the unit.
// ============================================================================

describe("the kitty — the receiving pool for the ship-supplies flow", () => {
  test("a shipped 1,000 lands IN the kitty; the parent is debited exactly 1,000", () => {
    const s = testState();
    const { key, colony } = liveSub(s);
    const before = s.resources.supplies;
    const res = shipSubColonySupplies(s, key, NOW + DAY + 2);
    expect(res.ok).toBe(true);
    expect(s.resources.supplies).toBe(before - SUBCOLONY_UPKEEP_PER_DAY);
    expect(kittyBalance(colony)).toBe(1000);
    const ledger = colony.subKitty!.ledger;
    expect(ledger.length).toBe(1);
    expect(ledger[0].delta).toBe(1000);
    expect(ledger[0].reason).toBe("shipment");
  });

  test("NO CAP: the pool accrues without limit", () => {
    const s = testState();
    const { colony } = liveSub(s);
    for (let i = 0; i < 250; i++) kittyCredit(colony, 1000, "shipment", NOW + i);
    expect(kittyBalance(colony)).toBe(250_000);
  });

  test("a debit the pool cannot cover is refused WHOLE — balance and ledger untouched", () => {
    const s = testState();
    const { colony } = liveSub(s);
    kittyCredit(colony, 400, "shipment", NOW);
    expect(kittyDebit(colony, 401, "upkeep", NOW)).toBe(false);
    expect(kittyBalance(colony)).toBe(400);
    expect(colony.subKitty!.ledger.length).toBe(1); // only the credit line
    expect(kittyDebit(colony, 400, "upkeep", NOW)).toBe(true);
    expect(kittyBalance(colony)).toBe(0);
  });

  test("the settle draws upkeep day by day, exact, stamped at the day it pays for", () => {
    const s = testState();
    const { key, colony, liveAt } = liveSub(s);
    shipSubColonySupplies(s, key, liveAt);
    shipSubColonySupplies(s, key, liveAt);
    shipSubColonySupplies(s, key, liveAt);
    expect(kittyBalance(colony)).toBe(3000);
    const due0 = colony.subClaim!.nextUpkeepDue!;
    const now = due0 + 2 * DAY + 1; // three days have come due
    const paid = settleSubColonyKittyUpkeep(s, now);
    expect(paid).toBe(3);
    expect(kittyBalance(colony)).toBe(0);
    expect(colony.subClaim!.nextUpkeepDue).toBe(due0 + 3 * DAY);
    const upkeep = colony.subKitty!.ledger.filter((l) => l.reason === "upkeep");
    expect(upkeep.length).toBe(3);
    expect(upkeep.map((l) => l.at)).toEqual([due0, due0 + DAY, due0 + 2 * DAY]);
    expect(upkeep.every((l) => l.delta === -1000)).toBe(true);
  });

  test("a kitty that cannot cover a due day stops the settle — the due date stays past (one hunger clock)", () => {
    const s = testState();
    const { key, colony, liveAt } = liveSub(s);
    shipSubColonySupplies(s, key, liveAt); // one day in the pool
    const due0 = colony.subClaim!.nextUpkeepDue!;
    const paid = settleSubColonyKittyUpkeep(s, due0 + 5 * DAY);
    expect(paid).toBe(1);
    expect(colony.subClaim!.nextUpkeepDue).toBe(due0 + DAY); // day 2 unpaid, in the past
  });

  test("starvation: an unfunded kitty collapses on the EXISTING 48h clock; a funded one pays inside the starve call", () => {
    // Unfunded — collapses exactly as the pre-kitty build did.
    const s1 = testState();
    const a = liveSub(s1);
    const dueA = a.colony.subClaim!.nextUpkeepDue!;
    expect(resolveStarvedSubColonies(s1, dueA + SUBCOLONY_STARVE_MS - 1)).toBe(0);
    expect(resolveStarvedSubColonies(s1, dueA + SUBCOLONY_STARVE_MS + 1)).toBe(1);
    expect(a.colony.status).toBe("husk");
    expect(a.colony.subKitty).toBeNull();
    expect(a.colony.subSection).toBeNull();
    // Funded at the last moment — the kitty pays inside the call.
    const s2 = testState();
    const b = liveSub(s2);
    ensureSubColonySection(s2, b.key, b.liveAt);
    expect(b.colony.subSection).not.toBeNull();
    const dueB = b.colony.subClaim!.nextUpkeepDue!;
    shipSubColonySupplies(s2, b.key, dueB + SUBCOLONY_STARVE_MS - 1000);
    expect(resolveStarvedSubColonies(s2, dueB + SUBCOLONY_STARVE_MS + 1)).toBe(0);
    expect(b.colony.status).toBe("sub_colony");
    expect(kittyBalance(b.colony)).toBe(0); // the day was paid out of the pool
  });
});

// ============================================================================
// THE PLACE — section record, height, positions.
// ============================================================================

describe("the section record — a place, keyed by the colony", () => {
  test("seeds only when live; idempotent; never enters state.beachheads", () => {
    const s = testState();
    const key = colonyKey(HOME, "husk-9");
    s.worldMap!.known[key] = husk("husk-9");
    claimHusk(s, key, NOW);
    expect(ensureSubColonySection(s, key, NOW + 1000)).toBeNull(); // still setting up
    const liveAt = NOW + DAY + 1;
    resolveSubColonies(s, liveAt);
    const sec = ensureSubColonySection(s, key, liveAt);
    expect(sec).not.toBeNull();
    expect(sec!.id).toBe(subColonySectionId(key));
    expect(sec!.sectors.length).toBe(1);
    expect(sec!.bunkers.length).toBe(1);
    expect(sec!.bunkers[0].controller?.colonyId).toBe("colony-1");
    expect(sec!.bunkers[0].depot).toBe(0); // feed is the kitty, never a depot
    expect(ensureSubColonySection(s, key, liveAt + 5) === sec).toBe(true); // same record
    expect((s.beachheads ?? []).some((b) => b.id === sec!.id)).toBe(false);
    // The shared height truth is defined under the section's own id.
    expect(Number.isFinite(groundHeightAt(sec!.id, 0, 0))).toBe(true);
  });

  test("tile height: bare read IS groundHeightAt; a formed read differs somewhere on its deposit patch", () => {
    const id = subColonySectionId("world:husk-1");
    const zone = ZONES[0];
    // The fought tile stands on a deposit patch (seam S-T1): center
    // the tile on the zone's first deposit, in the section frame.
    const dep = sectionDeposits(zone)[0];
    let differs = false;
    for (let x = -240; x <= 240 && !differs; x += 12) {
      for (let z = -150; z <= 150; z += 12) {
        expect(subColonyTileHeightAt(id, null, dep.x, dep.z, x, z)).toBe(groundHeightAt(id, x, z));
        if (subColonyTileHeightAt(id, zone, dep.x, dep.z, x, z) !== groundHeightAt(id, x, z)) differs = true;
      }
    }
    expect(differs).toBe(true); // the husk's site forms stand on its ground
    // Deterministic: the formed read is a pure function of the ground.
    expect(subColonyTileHeightAt(id, zone, dep.x, dep.z, 37, -42)).toBe(subColonyTileHeightAt(id, zone, dep.x, dep.z, 37, -42));
  });

  test("defensive positions: deterministic, separated, highest first", () => {
    const id = subColonySectionId("world:husk-1");
    const a = subColonyDefensivePositions(id, 4);
    const b = subColonyDefensivePositions(id, 4);
    expect(a).toEqual(b);
    expect(a.length).toBe(4);
    for (let i = 1; i < a.length; i++) {
      expect(a[i - 1].height >= a[i].height).toBe(true);
      expect(Math.hypot(a[i - 1].x - a[i].x, a[i - 1].z - a[i].z) >= 25).toBe(true);
    }
    for (const p of a) expect(p.height).toBe(groundHeightAt(id, p.x, p.z));
  });

  test("garrison stands: none for an empty garrison, one per started hundred", () => {
    const s = testState();
    const { key, colony, liveAt } = liveSub(s);
    const id = subColonySectionId(key);
    expect(subColonyGarrisonStands(colony, id).length).toBe(0);
    enqueueSubColonyMuster(s, key, "bulwark", 150, liveAt);
    resolveSubColonyMusters(s, liveAt + Math.ceil((150 * 30_000) / 2) + 1);
    expect(subColonyTroopCount(colony)).toBe(150);
    expect(subColonyGarrisonStands(colony, id).length).toBe(2);
  });
});

// ============================================================================
// FREE PLACEMENT — positions, caps, the move.
// ============================================================================

describe("free placement — packs on open ground", () => {
  test("a planted pack's record carries its OWN ground position; the pack is spent", () => {
    const s = testState();
    const { key, liveAt } = liveSub(s);
    const ps = packs(s, "chaingun", 2);
    const res = deployAtPlace(ps, LEVEL, {
      kind: "chaingun",
      spotId: subColonySpotId(key),
      cap: SUBCOLONY_TURRET_CAP,
      placeLabel: "Sub colony",
      groundPos: { x: 120, z: -60 },
      chair: "ground",
    }, liveAt);
    expect(res.ok).toBe(true);
    expect(res.turret!.groundPos).toEqual({ x: 120, z: -60 });
    expect(res.turret!.spotId).toBe(subColonySpotId(key));
    expect(packCount(ps, "chaingun")).toBe(1);
    expect(turretCanFire(res.turret!, liveAt)).toBe(false); // building = silent
    resolveFieldedTurrets(ps, res.turret!.readyAt);
    expect(turretCanFire(res.turret!, res.turret!.readyAt)).toBe(true);
  });

  test("the place cap (7) refuses the 8th gun with the place's own line — and spends nothing", () => {
    const s = testState();
    const { key, liveAt } = liveSub(s);
    const ps = packs(s, "chaingun", 9);
    for (let i = 0; i < SUBCOLONY_TURRET_CAP; i++) {
      const r = deployAtPlace(ps, LEVEL, {
        kind: "chaingun", spotId: subColonySpotId(key), cap: SUBCOLONY_TURRET_CAP,
        placeLabel: "Sub colony", groundPos: { x: i * 10, z: 0 }, chair: "bench",
      }, liveAt + i);
      expect(r.ok).toBe(true);
    }
    expect(placeTurretCount(ps, subColonySpotId(key))).toBe(7);
    const eighth = deployAtPlace(ps, LEVEL, {
      kind: "chaingun", spotId: subColonySpotId(key), cap: SUBCOLONY_TURRET_CAP,
      placeLabel: "Sub colony", groundPos: { x: 200, z: 0 }, chair: "bench",
    }, liveAt + 99);
    expect(eighth.ok).toBe(false);
    expect((eighth.error ?? "").includes("cap reached")).toBe(true);
    expect((eighth.error ?? "").includes("7/7")).toBe(true);
    expect(packCount(ps, "chaingun")).toBe(2); // 9 − 7 planted; the refusal spent nothing
  });

  test("the colony section carries the same 7 (its own gate, its own spot)", () => {
    const ps = emptyTurretPackState();
    for (let i = 0; i < COLONY_TURRET_CAP; i++) {
      ps.fielded.push({ id: `f-${i}`, kind: "chaingun", spotId: COLONY_SECTION_SPOT_ID, chair: "ground", status: "live", readyAt: 0 });
    }
    const gate = placeDeployGate(ps, COLONY_SECTION_SPOT_ID, COLONY_TURRET_CAP, "Colony section");
    expect(gate.ok).toBe(false);
    expect((gate.error ?? "").includes("7/7")).toBe(true);
  });

  test("off-tile ground is refused before anything is spent", () => {
    const s = testState();
    const { key, liveAt } = liveSub(s);
    const ps = packs(s, "chaingun", 1);
    const res = deployAtPlace(ps, LEVEL, {
      kind: "chaingun", spotId: subColonySpotId(key), cap: SUBCOLONY_TURRET_CAP,
      placeLabel: "Sub colony", groundPos: { x: 9999, z: 0 }, chair: "ground",
    }, liveAt);
    expect(res.ok).toBe(false);
    expect(packCount(ps, "chaingun")).toBe(1);
    expect(ps.fielded.length).toBe(0);
  });

  test("MOVE = dismantle to pack + replant at the new ground, same spot, clock restarted", () => {
    const s = testState();
    const { key, liveAt } = liveSub(s);
    const ps = packs(s, "chaingun", 1);
    const planted = deployAtPlace(ps, LEVEL, {
      kind: "chaingun", spotId: subColonySpotId(key), cap: SUBCOLONY_TURRET_CAP,
      placeLabel: "Sub colony", groundPos: { x: 10, z: 10 }, chair: "ground",
    }, liveAt);
    const old = planted.turret!;
    resolveFieldedTurrets(ps, old.readyAt);
    const moveAt = old.readyAt + 5000;
    const moved = moveFieldedTurret(ps, LEVEL, old.id, { x: -50, z: 40 }, SUBCOLONY_TURRET_CAP, "Sub colony", moveAt);
    expect(moved.ok).toBe(true);
    expect(ps.fielded.length).toBe(1);
    expect(ps.fielded[0].groundPos).toEqual({ x: -50, z: 40 });
    expect(ps.fielded[0].spotId).toBe(subColonySpotId(key)); // the feed book never moved
    expect(ps.fielded[0].status).toBe("building"); // it rebuilds — no teleport
    expect(ps.fielded[0].readyAt > moveAt).toBe(true);
    expect(packCount(ps, "chaingun")).toBe(0); // pack out and back, net zero
  });

  test("SECTION FEED: a beachhead gun moved onto open ground still eats from its OWN bunker's depot", () => {
    const ps = emptyTurretPackState();
    ps.packs["chaingun"] = 1;
    const bunker = {
      id: "bk-bh-1-0", sectorId: "sec-bh-1-0", x: 0.5, y: 0.5, depth: "mid",
      size: "bastion", emplaced: [], depot: 100, controller: null, garrison: null, conversion: null,
    } as unknown as Bunker;
    // Planted AS a bunker gun (the slot organization), then moved in person.
    const planted = deployAtPlace(ps, LEVEL, {
      kind: "chaingun", spotId: bunker.id, cap: 99, placeLabel: "Bunker",
      groundPos: { x: 0, z: 0 }, chair: "ground",
    }, NOW);
    expect(planted.ok).toBe(true);
    resolveFieldedTurrets(ps, planted.turret!.readyAt);
    const moved = moveFieldedTurret(ps, LEVEL, planted.turret!.id, { x: 80, z: -30 }, 99, "Bunker", planted.turret!.readyAt + 1);
    expect(moved.ok).toBe(true);
    expect(moved.turret!.spotId).toBe(bunker.id); // still slotted to its section
    resolveFieldedTurrets(ps, moved.turret!.readyAt);
    // The judge's own reads: the moved gun stands in its bunker's array…
    const kit = fieldedKitAt(bunker, ps.fielded, moved.turret!.readyAt);
    expect(kit.length).toBe(1);
    expect(kit[0].kind).toBe("chaingun");
    // …and its feed plan pays from that bunker's depot.
    const plan = turretFeedPlanCombined(bunker, ps.fielded, moved.turret!.readyAt);
    expect(plan.length).toBe(1);
    expect(plan[0].fed).toBe(true);
  });
});

// ============================================================================
// THE FIRE BOOK — shots debit the kitty per gun; dry kitty = silent.
// ============================================================================

describe("the kitty's fire book", () => {
  test("shots debit per gun, exact to the unit; the shot the kitty cannot pay is SILENT", () => {
    const s = testState();
    const { colony, liveAt } = liveSub(s);
    kittyCredit(colony, 100, "shipment", liveAt);
    const book = subColonyFeedBook();
    // Chaingun feed is 5/shot (supply-runs' table, ground-turret-fire pins).
    for (let i = 0; i < 20; i++) {
      const r = resolveSubColonyTurretShot(colony, book, "gun-1", "chaingun", liveAt + i);
      expect(r.fired).toBe(true);
      expect(r.feedDrawn).toBe(5);
    }
    expect(kittyBalance(colony)).toBe(0);
    const dry = resolveSubColonyTurretShot(colony, book, "gun-1", "chaingun", liveAt + 99);
    expect(dry.fired).toBe(false);
    expect(dry.silent).toBe(true);
    expect(dry.feedDrawn).toBe(0);
    expect(book.turrets["gun-1"].shotsFired).toBe(20);
    expect(book.turrets["gun-1"].shotsSilenced).toBe(1);
    const shotLines = colony.subKitty!.ledger.filter((l) => l.reason === "turret-shot");
    expect(shotLines.length).toBe(20);
    expect(shotLines.reduce((sum, l) => sum + l.delta, 0)).toBe(-100);
    expect(shotLines.every((l) => l.gun === "chaingun")).toBe(true);
  });

  test("the Fed/Silent plan pays in deployment order — the second gun reads Silent at a 5-unit kitty", () => {
    const s = testState();
    const { key, colony, liveAt } = liveSub(s);
    const ps = packs(s, "chaingun", 2);
    deployAtPlace(ps, LEVEL, { kind: "chaingun", spotId: subColonySpotId(key), cap: 7, placeLabel: "Sub colony", groundPos: { x: 0, z: 0 }, chair: "ground" }, liveAt);
    deployAtPlace(ps, LEVEL, { kind: "chaingun", spotId: subColonySpotId(key), cap: 7, placeLabel: "Sub colony", groundPos: { x: 30, z: 0 }, chair: "ground" }, liveAt);
    resolveFieldedTurrets(ps, liveAt + 10 * 60_000);
    kittyCredit(colony, 5, "shipment", liveAt);
    const plan = subColonyFeedPlan(colony, ps, key, liveAt + 10 * 60_000);
    expect(plan.length).toBe(2);
    expect(plan[0].fed).toBe(true);
    expect(plan[1].fed).toBe(false); // silent — the kitty is spoken for
    // And a gun still building never reads Fed.
    const ps2 = packs(s, "chaingun", 1);
    deployAtPlace(ps2, LEVEL, { kind: "chaingun", spotId: subColonySpotId(key), cap: 7, placeLabel: "Sub colony", groundPos: { x: 60, z: 0 }, chair: "ground" }, liveAt);
    const plan2 = subColonyFeedPlan(colony, ps2, key, liveAt);
    expect(plan2[2].fed).toBe(false);
  });
});

// ============================================================================
// THE GARRISON — resident until drawn out.
// ============================================================================

describe("the garrison — resident, drawn out only by its owner's verb", () => {
  test("mustered troops stand at the sub colony and are NEVER pooled home on their own", () => {
    const s = testState();
    const { key, colony, liveAt } = liveSub(s);
    enqueueSubColonyMuster(s, key, "bulwark", 100, liveAt);
    resolveSubColonyMusters(s, liveAt + Math.ceil((100 * 30_000) / 2) + 1);
    expect(subColonyTroopCount(colony)).toBe(100);
    expect(rosterCount(s.troops!.home.roster)).toBe(0); // home heard nothing about it
  });

  test("draw-out moves troops home newest-first; the queue never travels", () => {
    const s = testState();
    const { key, colony, liveAt } = liveSub(s);
    enqueueSubColonyMuster(s, key, "bulwark", 100, liveAt);
    enqueueSubColonyMuster(s, key, "reaver", 50, liveAt);
    resolveSubColonyMusters(s, liveAt + Math.ceil((100 * 30_000) / 2) + 1);
    const res = drawOutSubColonyTroops(s, key, 40, "bulwark", liveAt + 999_999);
    expect(res.ok).toBe(true);
    expect(res.moved!.bulwark).toBe(40);
    expect(subColonyTroopCount(colony)).toBe(110);
    expect(rosterCount(s.troops!.home.roster)).toBe(40);
    // Drawing more than stands moves only what stands.
    const rest = drawOutSubColonyTroops(s, key, 9999, undefined, liveAt + 1_000_000);
    expect(rest.ok).toBe(true);
    expect(subColonyTroopCount(colony)).toBe(0);
    expect(rosterCount(s.troops!.home.roster)).toBe(150);
    // And an empty garrison refuses plainly.
    expect(drawOutSubColonyTroops(s, key, 10, undefined, liveAt + 1_000_001).ok).toBe(false);
  });
});

// ============================================================================
// THE RAID SEAM — defenses public, the kitty never.
// ============================================================================

describe("the raid seam", () => {
  test("the public read carries garrison, guns and ground — and NO kitty at any depth", () => {
    const s = testState();
    const { key, colony, liveAt } = liveSub(s);
    const ps = packs(s, "chaingun", 1);
    deployAtPlace(ps, LEVEL, { kind: "chaingun", spotId: subColonySpotId(key), cap: 7, placeLabel: "Sub colony", groundPos: { x: 44, z: -22 }, chair: "ground" }, liveAt);
    enqueueSubColonyMuster(s, key, "bulwark", 100, liveAt);
    resolveSubColonyMusters(s, liveAt + Math.ceil((100 * 30_000) / 2) + 1);
    kittyCredit(colony, 4321, "shipment", liveAt);
    const read = subColonyDefenseRead(s, key)!;
    expect(read).not.toBeNull();
    expect(read.garrisonTotal).toBe(100);
    expect(read.turrets.length).toBe(1);
    expect(read.turrets[0]).toEqual({ kind: "chaingun", status: "building", x: 44, z: -22 });
    expect(read.stands.length >= 1).toBe(true);
    const keys: string[] = [];
    const walk = (v: unknown): void => {
      if (v && typeof v === "object") {
        for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
          keys.push(k);
          walk(val);
        }
      }
    };
    walk(read);
    expect(keys.some((k) => /kitty|balance/i.test(k))).toBe(false);
    expect(JSON.stringify(read).includes("4321")).toBe(false);
    // The holder-side stocks read DOES carry it — for the defender card.
    const stocks = subColonyDefenderStocks(s, key)!;
    expect(stocks.kittyBalance).toBe(4321);
    expect(stocks.upkeepPerDay).toBe(SUBCOLONY_UPKEEP_PER_DAY);
    expect(ensureKitty(colony).balance).toBe(4321);
  });
});

// ============================================================================
// DEFECTION — unfed troops become mercenaries (owner, Nov 4 2026).
// ============================================================================

describe("defection — the garrison the kitty cannot feed walks", () => {
  function garrisonedSub() {
    const s = testState();
    const { key, colony, liveAt } = liveSub(s);
    enqueueSubColonyMuster(s, key, "bulwark", 100, liveAt);
    enqueueSubColonyMuster(s, key, "reaver", 50, liveAt);
    resolveSubColonyMusters(s, liveAt + Math.ceil((100 * 30_000) / 2) + 1);
    expect(subColonyTroopCount(colony)).toBe(150);
    return { s, key, colony, liveAt, due: colony.subClaim!.nextUpkeepDue! };
  }

  test("hungry is stamped by the settle at the first unpaid due date; the outlook names the defection moment", () => {
    const { s, colony, due } = garrisonedSub();
    settleSubColonyKittyUpkeep(s, due + 1); // kitty is empty — cannot pay
    expect(colony.subClaim!.hungrySince).toBe(due);
    const outlook = subColonyFeedOutlook(colony);
    expect(outlook.daysLeft).toBe(0);
    expect(outlook.hungrySince).toBe(due);
    expect(outlook.defectAt).toBe(due + SUBCOLONY_DEFECTION_GRACE_MS);
    // Inside the grace: nobody walks yet.
    expect(resolveSubColonyDefections(s, due + SUBCOLONY_DEFECTION_GRACE_MS - 1)).toBe(0);
    expect(subColonyTroopCount(colony)).toBe(150);
  });

  test("past the grace the WHOLE garrison defects — a band in the server pool, ledgered on the place, mailed", () => {
    const { s, colony, due } = garrisonedSub();
    settleSubColonyKittyUpkeep(s, due + 1);
    const at = due + SUBCOLONY_DEFECTION_GRACE_MS;
    expect(resolveSubColonyDefections(s, at)).toBe(150);
    expect(subColonyTroopCount(colony)).toBe(0);
    // Destination: the server's existing deserter pool.
    expect(s.troops!.bands.length).toBe(1);
    const band = s.troops!.bands[0];
    expect(band.sourceColony).toBe(colony.ownerName);
    expect(band.serverId).toBe(colony.serverId);
    expect(band.cohorts).toEqual([
      { type: "bulwark", count: 100, veterans: 0 },
      { type: "reaver", count: 50, veterans: 0 },
    ]);
    // Ledgered on the place: date + headcount by kind.
    expect(colony.subDefections!.length).toBe(1);
    expect(colony.subDefections![0].at).toBe(at);
    expect(colony.subDefections![0].total).toBe(150);
    expect(colony.subDefections![0].byType).toEqual({ bulwark: 100, reaver: 50 });
    // The owner is told.
    const box = (s as unknown as { mailbox?: { subject: string }[] }).mailbox ?? [];
    expect(box.some((m) => /Garrison defected/.test(m.subject))).toBe(true);
    // Idempotent: a second pass defects nobody (the roster is empty).
    expect(resolveSubColonyDefections(s, at + DAY)).toBe(0);
    expect(s.troops!.bands.length).toBe(1);
  });

  test("a shipment inside the grace RESCUES the garrison — the settle pays, the hunger clock clears", () => {
    const { s, key, colony, due } = garrisonedSub();
    settleSubColonyKittyUpkeep(s, due + 1);
    expect(colony.subClaim!.hungrySince).toBe(due);
    const ship = shipSubColonySupplies(s, key, due + 2);
    expect(ship.ok).toBe(true);
    settleSubColonyKittyUpkeep(s, due + 3); // the kitty now covers the due day
    expect(colony.subClaim!.hungrySince).toBeNull();
    expect(kittyBalance(colony)).toBe(0); // 1,000 in, 1,000 of upkeep out — exact
    expect(resolveSubColonyDefections(s, due + SUBCOLONY_DEFECTION_GRACE_MS + DAY)).toBe(0);
    expect(subColonyTroopCount(colony)).toBe(150);
  });

  test("the outlook prices feed in whole days at the daily draw", () => {
    const s = testState();
    const { colony } = liveSub(s);
    kittyCredit(colony, 2500, "shipment", NOW);
    const outlook = subColonyFeedOutlook(colony);
    expect(outlook.balance).toBe(2500);
    expect(outlook.daysLeft).toBe(2);
    expect(outlook.hungrySince).toBeNull();
    expect(outlook.defectAt).toBeNull();
  });

  test("an empty garrison never defects and spawns no band", () => {
    const s = testState();
    const { colony } = liveSub(s);
    const due = colony.subClaim!.nextUpkeepDue!;
    settleSubColonyKittyUpkeep(s, due + 1);
    expect(colony.subClaim!.hungrySince).toBe(due);
    expect(resolveSubColonyDefections(s, due + SUBCOLONY_DEFECTION_GRACE_MS + DAY)).toBe(0);
    expect(s.troops!.bands.length).toBe(0);
    expect(colony.subDefections ?? []).toEqual([]);
  });

  test("the troops walk BEFORE the place collapses (defection precedes the 48h starve death)", () => {
    const { s, colony, due } = garrisonedSub();
    // One resolver pass at the collapse moment: the band exists and
    // the defection is on the record even as the colony dies.
    resolveStarvedSubColonies(s, due + SUBCOLONY_STARVE_MS + 1);
    expect(s.troops!.bands.length).toBe(1);
    expect(s.troops!.bands[0].cohorts.reduce((a, c) => a + c.count, 0)).toBe(150);
    expect(colony.status).toBe("husk"); // the place still died unfed
  });
});
