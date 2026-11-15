// supply-feed.test.ts — THE SUPPLY TURRET MUST ACTUALLY FEED
// (owner-live, Nov 15 2026): Hans planted a Supply Turret beside
// his Graviton and EMP on foreign arrival ground and asked whether
// it was working. It was not — turretFeeds() defined it as a
// feeder and NOTHING in the live fight called it. These pins hold
// the fix at every seam the build claims:
//   · the stock verb — colony supplies move into the turret's
//     store under its cap, with the NEED/HAVE/SHORT ledger;
//   · the feed sources — only a LIVE supply turret on the gun's
//     own ground lends its store;
//   · the assignment — nearest source wins across kinds (post vs
//     supply turret), bunker feed untouched;
//   · BOTH fight ledgers — a gun fed by the turret FIRES through
//     the auto ledger and the commanded (optics) ledger, drawing
//     the store by the exact per-shot debit, and stands SILENT
//     when the store runs dry;
//   · the working read — the card's STORE / FEEDING / state lines
//     are the same assignment the fight uses;
//   · persistence — the store rides the fielded record through a
//     save round trip, and dismantling returns it whole.
import { describe, expect, test } from "bun:test";
import { blankColony } from "./engine";
import * as engine from "./engine";
import {
  SUPPLY_TURRET_FEED_RADIUS_M,
  SUPPLY_TURRET_STORE_CAP,
  nearestFeedKey,
  stockSupplyTurret,
  supplyFeedRead,
  supplyStoreOf,
  supplyTurretFeedKey,
  supplyTurretFeedSources,
  supplyTurretIdFromFeedKey,
  type FeedSource,
} from "./supply-feed";
import { stagingPostFeedKey } from "./staging-post";
import { turretPackStateOf, type FieldedTurret, type TurretPackState } from "./turret-packs";
import { createFight, type FightTurretSupply } from "./ground/ground-fight";
import { createTurretAutoState, stepTurretAuto, drainTurretAutoEvents, type TurretAutoState } from "./ground/ground-turret-auto";
import { createOpticsState } from "./ground/ground-optics";
import { resolveTurretFire, turretFeedPerShot } from "./supply-runs";
import type { GroundBox, GroundScene } from "./ground/ground-model";
import type { Beachhead } from "./war/beachheads";
import type { GameState } from "./types";

const T0 = 1_700_000_000_000;
const GROUND = "xw:grays-world";

function fielded(over: Partial<FieldedTurret> & Pick<FieldedTurret, "id" | "kind">): FieldedTurret {
  return {
    spotId: GROUND,
    chair: "ground",
    status: "live",
    readyAt: T0,
    groundPos: { x: 0, z: 0 },
    ...over,
  };
}

const building = (over: Partial<FieldedTurret> & Pick<FieldedTurret, "id" | "kind">): FieldedTurret =>
  fielded({ status: "building", readyAt: T0 + 30_000, ...over });
const wrecked = (over: Partial<FieldedTurret> & Pick<FieldedTurret, "id" | "kind">): FieldedTurret =>
  fielded({ hp01: 0, ...over });

function packOf(...fieldedList: FieldedTurret[]): TurretPackState {
  return { packs: {}, building: [], fielded: fieldedList };
}

const SUPPLY_ID = "tp-supply";
const FEED_KEY = supplyTurretFeedKey(SUPPLY_ID);

describe("the stock verb", () => {
  const holderOf = (pack: TurretPackState, supplies = 900) => ({
    resources: { supplies },
    turretPacks: pack,
  });

  test("hauls colony supplies into the store, both books move", () => {
    const pack = packOf(fielded({ id: SUPPLY_ID, kind: "supply-turret" }));
    const holder = holderOf(pack);
    const res = stockSupplyTurret(holder, SUPPLY_ID, 500);
    expect(res.ok).toBe(true);
    expect(holder.resources.supplies).toBe(400);
    expect(supplyStoreOf(pack.fielded[0])).toBe(500);
  });

  test("a turret still building may be stocked — it feeds when it stands live", () => {
    const pack = packOf(building({ id: SUPPLY_ID, kind: "supply-turret" }));
    const holder = holderOf(pack);
    expect(stockSupplyTurret(holder, SUPPLY_ID, 100).ok).toBe(true);
    expect(supplyStoreOf(pack.fielded[0])).toBe(100);
  });

  test("refuses short stores with the NEED / HAVE / SHORT ledger, writes nothing", () => {
    const pack = packOf(fielded({ id: SUPPLY_ID, kind: "supply-turret" }));
    const holder = holderOf(pack, 40);
    const res = stockSupplyTurret(holder, SUPPLY_ID, 100);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain("NEED 100 supplies");
      expect(res.error).toContain("HAVE 40");
      expect(res.error).toContain("SHORT 60");
    }
    expect(holder.resources.supplies).toBe(40);
    expect(supplyStoreOf(pack.fielded[0])).toBe(0);
  });

  test("refuses past the store's room, naming the store and the room", () => {
    const pack = packOf(fielded({ id: SUPPLY_ID, kind: "supply-turret", store: SUPPLY_TURRET_STORE_CAP - 50 }));
    const holder = holderOf(pack, 9_000);
    const res = stockSupplyTurret(holder, SUPPLY_ID, 100);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain(`STORE ${SUPPLY_TURRET_STORE_CAP - 50} / ${SUPPLY_TURRET_STORE_CAP}`);
      expect(res.error).toContain("ROOM 50");
    }
    expect(holder.resources.supplies).toBe(9_000);
  });

  test("refuses a wreck, a gun, and a ghost", () => {
    const holder = holderOf(packOf(), 9_000);
    const wreck = holderOf(packOf(wrecked({ id: SUPPLY_ID, kind: "supply-turret" })), 9_000);
    expect(stockSupplyTurret(wreck, SUPPLY_ID, 100).ok).toBe(false);
    const gun = holderOf(packOf(fielded({ id: SUPPLY_ID, kind: "chaingun" })), 9_000);
    expect(stockSupplyTurret(gun, SUPPLY_ID, 100).ok).toBe(false);
    expect(stockSupplyTurret(holder, "tp-ghost", 100).ok).toBe(false);
    expect(holder.resources.supplies).toBe(9_000);
  });
});

describe("the feed sources", () => {
  test("a live supply turret on the gun's own ground lends its store", () => {
    const pack = packOf(
      fielded({ id: SUPPLY_ID, kind: "supply-turret", store: 750, groundPos: { x: 30, z: -10 } }),
    );
    const sources = supplyTurretFeedSources(pack, T0, new Set([GROUND]));
    expect(sources).toEqual([
      { turretId: SUPPLY_ID, key: FEED_KEY, x: 30, z: -10, radiusM: SUPPLY_TURRET_FEED_RADIUS_M, store: 750 },
    ]);
  });

  test("building, wrecked, and another ground's turrets lend nothing", () => {
    const pack = packOf(
      building({ id: "tp-a", kind: "supply-turret", store: 100 }),
      wrecked({ id: "tp-b", kind: "supply-turret", store: 100 }),
      fielded({ id: "tp-c", kind: "supply-turret", store: 100, spotId: "xw:nephilim-world" }),
      fielded({ id: "tp-d", kind: "chaingun", store: 100 }),
    );
    expect(supplyTurretFeedSources(pack, T0, new Set([GROUND]))).toEqual([]);
    // …and the other ground's turret feeds ITS ground.
    expect(supplyTurretFeedSources(pack, T0, new Set(["xw:nephilim-world"]))).toHaveLength(1);
  });

  test("the store read clamps to the cap and never below zero", () => {
    expect(supplyStoreOf(fielded({ id: "x", kind: "supply-turret", store: 99_999 }))).toBe(SUPPLY_TURRET_STORE_CAP);
    expect(supplyStoreOf(fielded({ id: "x", kind: "supply-turret", store: -5 }))).toBe(0);
    expect(supplyStoreOf(fielded({ id: "x", kind: "supply-turret" }))).toBe(0);
  });

  test("the feed key round-trips", () => {
    expect(supplyTurretIdFromFeedKey(FEED_KEY)).toBe(SUPPLY_ID);
    expect(supplyTurretIdFromFeedKey(stagingPostFeedKey("sp-1"))).toBeNull();
    expect(supplyTurretIdFromFeedKey("bh-1")).toBeNull();
    expect(supplyTurretIdFromFeedKey(null)).toBeNull();
  });
});

describe("the assignment — nearest source wins", () => {
  const post: FeedSource = { key: stagingPostFeedKey("sp-1"), x: 0, z: 0, radiusM: 150, store: 500 };
  const turret: FeedSource = { key: FEED_KEY, x: 100, z: 0, radiusM: 150, store: 500 };

  test("the nearer source feeds, whichever kind it is", () => {
    expect(nearestFeedKey(40, 0, [post, turret])).toBe(post.key);
    expect(nearestFeedKey(60, 0, [post, turret])).toBe(FEED_KEY);
  });

  test("each source's own reach bounds it; out of reach is unfed", () => {
    expect(nearestFeedKey(0, 200, [post, turret])).toBeNull();
    const shortPost: FeedSource = { ...post, radiusM: 30 };
    expect(nearestFeedKey(40, 0, [shortPost, turret])).toBe(FEED_KEY);
  });

  test("an exact tie goes to the earlier-listed source (posts first)", () => {
    expect(nearestFeedKey(50, 0, [post, turret])).toBe(post.key);
  });
});

// ---------------------------------------------------------------------------
// The fight rig (the staging post's pattern): a gp- turret box whose
// feed key names the supply turret, a bare beachhead (no bunkers),
// the turret's store handed in as extraFeed.
// ---------------------------------------------------------------------------

function turretBox(id: string, kind: string, cx: number, cz: number, bunkerId: string): GroundBox {
  return { id, kind: "turret", cx, cz, hw: 0.85, hd: 0.85, height: 2, tex: 0, bunkerId, kitKind: kind };
}

function sceneOf(boxes: GroundBox[]): GroundScene {
  return {
    boxes,
    spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
    door: { x: 0, z: 125 },
    bunkerCount: 0,
    turretCount: boxes.length,
    rockCount: 0,
    demo: false,
  } as GroundScene;
}

function bareBeachhead(): Beachhead {
  return {
    id: GROUND, name: "Grays", worldId: "w", sectors: [], columns: [], columnSeq: 0,
    createdAt: 0, lastAdvanceAt: 0, bunkers: [], bareGround: true,
  } as unknown as Beachhead;
}

const CHAIN_PER_SHOT = turretFeedPerShot("chaingun");

function feedRig(store: number) {
  const scene = sceneOf([turretBox("gp-chain", "chaingun", 0, 0, FEED_KEY)]);
  const bh = bareBeachhead();
  const supply = new Map<string, FightTurretSupply>();
  const extraFeed = new Map([[FEED_KEY, store]]);
  const auto: TurretAutoState = createTurretAutoState(scene, bh, "me-colony", supply, extraFeed);
  const fight = createFight(scene, "supply-feed-test");
  // One target stands 30 m out with a clear line; the rest fall.
  fight.members.forEach((m, i) => {
    if (i === 0) { m.x = 0; m.z = -30; } else { m.state = "dead"; m.hp01 = 0; }
  });
  return { auto, supply, fight, scene };
}

function runRig(r: ReturnType<typeof feedRig>, seconds: number): string[] {
  const out: string[] = [];
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) {
    r.fight.t += 0.05;
    stepTurretAuto(r.auto, r.supply, r.fight, r.scene.boxes);
    for (const ev of drainTurretAutoEvents(r.auto)) out.push(ev.type);
  }
  return out;
}

describe("the auto ledger — a supply-fed gun fires, then stands silent dry", () => {
  test("fires drawing the store by the exact per-shot debit, then silent once", () => {
    const r = feedRig(CHAIN_PER_SHOT * 2);
    expect(r.auto.turrets.map((t) => t.id)).toEqual(["gp-chain"]);
    expect(r.supply.get(FEED_KEY)!.ledger.frontStockpile).toBe(CHAIN_PER_SHOT * 2);
    const evs = runRig(r, 8);
    const fired = evs.filter((e) => e === "fired").length;
    expect(fired).toBe(2);
    expect(r.supply.get(FEED_KEY)!.ledger.frontStockpile).toBe(0);
    expect(evs.filter((e) => e === "silent")).toHaveLength(1);
    expect(r.auto.turrets[0].dry).toBe(true);
  });

  test("a dry store from the start: no shot, one silent word", () => {
    const r = feedRig(0);
    const evs = runRig(r, 6);
    expect(evs.filter((e) => e === "fired")).toHaveLength(0);
    expect(evs.filter((e) => e === "silent")).toHaveLength(1);
    expect(r.auto.turrets[0].dry).toBe(true);
  });
});

describe("the commanded (optics) ledger — the same feed, the same grain", () => {
  // The optics rail seats RAIL kinds only (OPTICS_FAMILY_OF) — a
  // chaingun is an auto-ledger gun and never takes a commanded
  // seat, so this pin rides a thunder turret, the staging post's
  // own optics pin shape.
  const THUNDER_PER_SHOT = turretFeedPerShot("thunder-turret");
  test("the optics ledger strikes from the turret's store and the commanded gate draws it", () => {
    const scene = sceneOf([turretBox("gp-thunder", "thunder-turret", 5, 5, FEED_KEY)]);
    const optics = createOpticsState(scene, bareBeachhead(), "me-colony", new Map([[FEED_KEY, THUNDER_PER_SHOT * 3]]));
    const entry = optics.supply.get(FEED_KEY);
    expect(entry).toBeDefined();
    expect(entry!.ledger.frontStockpile).toBe(THUNDER_PER_SHOT * 3);
    // The commanded-fire gate IS resolveTurretFire on this same
    // book (the staging post's pinned grain): fed while the store
    // covers the shot, and the draw lands on the turret's ledger.
    const shot = resolveTurretFire(entry!.book, entry!.ledger, "gp-thunder", "thunder-turret");
    expect(shot.fired).toBe(true);
    expect(shot.feedDrawn).toBe(THUNDER_PER_SHOT);
    expect(entry!.ledger.frontStockpile).toBe(THUNDER_PER_SHOT * 2);
    const dry = createOpticsState(scene, bareBeachhead(), "me-colony", new Map([[FEED_KEY, 0]]));
    const dryEntry = dry.supply.get(FEED_KEY)!;
    const dryShot = resolveTurretFire(dryEntry.book, dryEntry.ledger, "gp-thunder", "thunder-turret");
    expect(dryShot.fired).toBe(false);
    expect(dryShot.silent).toBe(true);
  });
});

describe("the working read — the card tells the truth", () => {
  const ownSpots = new Set([GROUND]);
  const noBunkers = new Set<string>();

  function readFor(pack: TurretPackState, turretId = SUPPLY_ID) {
    const sources = supplyTurretFeedSources(pack, T0, ownSpots);
    return supplyFeedRead(pack, turretId, sources, noBunkers, ownSpots, T0);
  }

  test("counts the guns assigned to it and reads FEEDING", () => {
    const pack = packOf(
      fielded({ id: SUPPLY_ID, kind: "supply-turret", store: 500, groundPos: { x: 0, z: 0 } }),
      fielded({ id: "tp-gun", kind: "chaingun", groundPos: { x: 40, z: 0 } }),
      fielded({ id: "tp-far", kind: "chaingun", groundPos: { x: 900, z: 0 } }),
    );
    const read = readFor(pack);
    expect(read?.store).toBe(500);
    expect(read?.cap).toBe(SUPPLY_TURRET_STORE_CAP);
    expect(read?.feeding).toBe(1);
    expect(read?.state).toBe("feeding");
  });

  test("a gun nearer the post counts for the post, not the turret", () => {
    const pack = packOf(
      fielded({ id: SUPPLY_ID, kind: "supply-turret", store: 500, groundPos: { x: 100, z: 0 } }),
      fielded({ id: "tp-gun", kind: "chaingun", groundPos: { x: 30, z: 0 } }),
    );
    const postSource: FeedSource = { key: stagingPostFeedKey("sp-1"), x: 0, z: 0, radiusM: 150, store: 500 };
    const sources = [postSource, ...supplyTurretFeedSources(pack, T0, ownSpots)];
    const read = supplyFeedRead(pack, SUPPLY_ID, sources, noBunkers, ownSpots, T0);
    expect(read?.feeding).toBe(0);
    // The store itself is full — DRY is about paying, and the
    // FEEDING count beside it says nobody is eating.
    expect(read?.state).toBe("feeding");
  });

  test("dry below the cheapest assigned shot, and dry standing empty; building and wrecked read plain", () => {
    const dryPack = packOf(
      fielded({ id: SUPPLY_ID, kind: "supply-turret", store: CHAIN_PER_SHOT - 1, groundPos: { x: 0, z: 0 } }),
      fielded({ id: "tp-gun", kind: "chaingun", groundPos: { x: 40, z: 0 } }),
    );
    expect(readFor(dryPack)?.state).toBe("dry");
    const empty = packOf(fielded({ id: SUPPLY_ID, kind: "supply-turret", store: 0 }));
    expect(readFor(empty)?.state).toBe("dry");
    const buildingPack = packOf(building({ id: SUPPLY_ID, kind: "supply-turret" }));
    expect(readFor(buildingPack)?.state).toBe("building");
    const wreckPack = packOf(wrecked({ id: SUPPLY_ID, kind: "supply-turret" }));
    expect(readFor(wreckPack)?.state).toBe("wrecked");
  });

  test("no read for a gun or a ghost", () => {
    const pack = packOf(fielded({ id: "tp-gun", kind: "chaingun" }));
    expect(readFor(pack, "tp-gun")).toBeNull();
    expect(readFor(pack, "tp-ghost")).toBeNull();
  });
});

describe("persistence + the engine verbs", () => {
  test("the store survives a save round trip on the fielded record", () => {
    const pack = packOf(fielded({ id: SUPPLY_ID, kind: "supply-turret", store: 321 }));
    const revived = turretPackStateOf(JSON.parse(JSON.stringify({ turretPacks: pack })) as GameState);
    expect(supplyStoreOf(revived.fielded[0])).toBe(321);
  });

  test("engine stock moves the colony's supplies and logs the haul", () => {
    const st = blankColony(T0);
    st.resources.supplies = 900;
    (st as GameState & { turretPacks?: unknown }).turretPacks = packOf(
      fielded({ id: SUPPLY_ID, kind: "supply-turret" }),
    );
    const res = engine.stockSupplyTurret(st, SUPPLY_ID, 250, T0);
    expect(res.ok).toBe(true);
    expect(st.resources.supplies).toBe(650);
    expect(st.log.some((l) => l.includes("Hauled 250 supplies into the Supply Turret"))).toBe(true);
  });

  test("dismantling returns the pack AND the store, whole, and says so", () => {
    const st = blankColony(T0);
    st.resources.supplies = 100;
    (st as GameState & { turretPacks?: unknown }).turretPacks = packOf(
      fielded({ id: SUPPLY_ID, kind: "supply-turret", store: 275 }),
    );
    const res = engine.dismantleTurretPack(st, SUPPLY_ID, T0);
    expect(res.ok).toBe(true);
    expect(st.resources.supplies).toBe(375);
    expect(st.log.some((l) => l.includes("275 supplies back in the colony stores"))).toBe(true);
    const pack = turretPackStateOf(st);
    expect(pack.fielded.find((f) => f.id === SUPPLY_ID)).toBeUndefined();
    expect(pack.packs["supply-turret"]).toBe(1);
  });

  test("the dry report lands in the colony log once the owner is told", () => {
    const st = blankColony(T0);
    (st as GameState & { turretPacks?: unknown }).turretPacks = packOf(
      fielded({ id: SUPPLY_ID, kind: "supply-turret", store: 0 }),
    );
    const res = engine.reportSupplyTurretDry(st, SUPPLY_ID, T0);
    expect(res.ok).toBe(true);
    expect(st.log.some((l) => l.includes("Your Supply Turret ran dry"))).toBe(true);
    // A gun or a ghost reports nothing.
    expect(engine.reportSupplyTurretDry(st, "tp-ghost", T0).ok).toBe(false);
  });
});
