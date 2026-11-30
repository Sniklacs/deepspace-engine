// staging-post.test.ts — THE STAGING POST (owner, Nov 14 2026):
// the light foothold on foreign ground, pinned at every seam the
// build claims:
//   · the model verbs — plant charges the pencil cost and sets the
//     standing waypoint; stock moves supplies under the cap; strike
//     returns the store whole and takes the mark down with it;
//   · the engine plant — judged against his recorded stand;
//   · the feed — a post-fed turret in the ground fight FIRES while
//     the store lasts and stands SILENT (and says so) when it runs
//     dry, through the standing ledgers (the Supply Law's grain);
//   · the anchor — the post's waypoint stands in the rally muster's
//     place reads, and a solo crossing flown TO the post lands him
//     on it.
import { describe, expect, test } from "bun:test";
import { blankColony } from "./engine";
import * as engine from "./engine";
import { recordStand } from "./presence";
import {
  plantStagingPost,
  stockStagingPost,
  strikeStagingPost,
  stagingPostStateOf,
  stagingPostFeedKey,
  stagingPostFeedSources,
  stagingPostForWorldArrival,
  STAGING_POST_PLANT_COST_SUPPLIES,
  STAGING_POST_STORE_CAP,
  type StagingPostHolder,
} from "./staging-post";
import { waypointBookFor } from "./waypoints";
import { musterPlaceOptions } from "./war/rally-muster";
import { beginSoloFlight, settleSoloFlight, soloFlightOf, soloArrivalGroundId } from "./solo-flight";
import { ensureWorldMap } from "./worldmap";
import { censusSites } from "./census";
import { createFight, type FightTurretSupply } from "./ground/ground-fight";
import { createTurretAutoState, stepTurretAuto, drainTurretAutoEvents, type TurretAutoState } from "./ground/ground-turret-auto";
import { createOpticsState } from "./ground/ground-optics";
import { turretFeedPerShot, resolveTurretFire } from "./supply-runs";
import type { GroundBox, GroundScene } from "./ground/ground-model";
import type { Beachhead } from "./war/beachheads";
import type { GameState } from "./types";

const T0 = 1_700_000_000_000;
const FOREIGN = "grays-world";
const GROUND = `xw:${FOREIGN}`;

function holder(supplies = 9_000): StagingPostHolder {
  return { resources: { supplies } };
}

describe("the model verbs", () => {
  test("plant charges the pencil cost, stands the record, sets the waypoint", () => {
    const h = holder();
    const res = plantStagingPost(h, { groundId: GROUND, x: 12, z: -8 }, T0);
    expect(res.ok).toBe(true);
    expect(h.resources.supplies).toBe(9_000 - STAGING_POST_PLANT_COST_SUPPLIES);
    const posts = stagingPostStateOf(h);
    const post = Object.values(posts)[0];
    expect(post.groundId).toBe(GROUND);
    expect(post.store).toBe(0);
    expect(post.waypointId).not.toBeNull();
    const book = waypointBookFor(h.waypoints, GROUND);
    expect(book.list).toHaveLength(1);
    expect(book.list[0].name).toBe("Staging Post");
    expect(book.list[0].x).toBe(12);
    expect(book.activeId).toBe(post.waypointId);
    expect(stagingPostForWorldArrival(posts, FOREIGN)?.id).toBe(post.id);
  });

  test("plant refuses short stores with the ledger, and writes nothing", () => {
    const h = holder(STAGING_POST_PLANT_COST_SUPPLIES - 1);
    const res = plantStagingPost(h, { groundId: GROUND, x: 0, z: 0 }, T0);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain(`NEED ${STAGING_POST_PLANT_COST_SUPPLIES} supplies`);
      expect(res.error).toContain("SHORT 1");
    }
    expect(Object.keys(stagingPostStateOf(h))).toHaveLength(0);
    expect(h.resources.supplies).toBe(STAGING_POST_PLANT_COST_SUPPLIES - 1);
  });

  test("one foothold per ground — a second plant on the same ground refuses", () => {
    const h = holder();
    expect(plantStagingPost(h, { groundId: GROUND, x: 0, z: 0 }, T0).ok).toBe(true);
    const res = plantStagingPost(h, { groundId: GROUND, x: 40, z: 40 }, T0 + 1);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("already stands");
    // …but another ground takes its own post.
    expect(plantStagingPost(h, { groundId: "xw:nephilim-world", x: 0, z: 0 }, T0 + 2).ok).toBe(true);
  });

  test("a full mark book never blocks the plant — the note says so in the open", () => {
    const h = holder();
    const full = { list: Array.from({ length: 12 }, (_, i) => ({ id: `wp-${i + 1}`, name: `WP-${i + 1}`, x: i, z: i })), activeId: null, next: 13 };
    h.waypoints = { [GROUND]: full };
    const res = plantStagingPost(h, { groundId: GROUND, x: 1, z: 1 }, T0);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.note).toContain("could NOT be set");
    const post = Object.values(stagingPostStateOf(h))[0];
    expect(post.waypointId).toBeNull();
  });

  test("stock moves supplies under the cap; the cap and the stores both refuse in ledger words", () => {
    const h = holder();
    const planted = plantStagingPost(h, { groundId: GROUND, x: 0, z: 0 }, T0);
    const post = planted.ok ? planted.post! : null;
    expect(post).not.toBeNull();
    const stocked = stockStagingPost(h, post!.id, 500);
    expect(stocked.ok).toBe(true);
    expect(stagingPostStateOf(h)[post!.id].store).toBe(500);
    expect(h.resources.supplies).toBe(9_000 - STAGING_POST_PLANT_COST_SUPPLIES - 500);
    const overCap = stockStagingPost(h, post!.id, STAGING_POST_STORE_CAP);
    expect(overCap.ok).toBe(false);
    if (!overCap.ok) expect(overCap.error).toContain("ROOM");
    const overStores = stockStagingPost(h, post!.id, 99_000);
    expect(overStores.ok).toBe(false);
    if (!overStores.ok) expect(overStores.error).toContain("SHORT");
  });

  test("strike returns the store whole, keeps the frame cost, and takes the mark down", () => {
    const h = holder();
    const planted = plantStagingPost(h, { groundId: GROUND, x: 3, z: 4 }, T0);
    const post = planted.ok ? planted.post! : null;
    stockStagingPost(h, post!.id, 700);
    const before = h.resources.supplies;
    const res = strikeStagingPost(h, post!.id);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.note).toContain("700 supplies back");
    expect(h.resources.supplies).toBe(before + 700);
    expect(h.resources.supplies).toBe(9_000 - STAGING_POST_PLANT_COST_SUPPLIES);
    expect(Object.keys(stagingPostStateOf(h))).toHaveLength(0);
    expect(waypointBookFor(h.waypoints, GROUND).list).toHaveLength(0);
  });

  test("the sanitizer drops corrupt records and clamps the store to the cap", () => {
    const dirty = {
      good: { id: "good", groundId: GROUND, x: 1, z: 2, store: 99_999, plantedAt: T0, waypointId: null },
      bad: { id: "bad", groundId: "", x: 0, z: 0, store: 5, plantedAt: 0, waypointId: null },
      mismatch: { id: "other", groundId: GROUND, x: 0, z: 0, store: 5, plantedAt: 0, waypointId: null },
    };
    const clean = stagingPostStateOf({ stagingPosts: dirty as never });
    expect(Object.keys(clean)).toEqual(["good"]);
    expect(clean.good.store).toBe(STAGING_POST_STORE_CAP);
    expect(stagingPostFeedSources(clean, GROUND)).toEqual([
      { postId: "good", key: stagingPostFeedKey("good"), x: 1, z: 2, store: STAGING_POST_STORE_CAP },
    ]);
  });
});

describe("the engine plant — judged against his recorded stand", () => {
  function abroadState(): GameState {
    const st = blankColony(T0);
    st.resources.supplies = 9_000;
    recordStand(st, { groundId: GROUND, groundLabel: "Grays — arrival section", x: 20, z: 10, yaw: 0 }, T0);
    return st;
  }

  test("plants where he stands; the colony log carries the receipt", () => {
    const st = abroadState();
    const res = engine.plantStagingPost(st, { groundId: GROUND, x: 22, z: 11 }, T0);
    expect(res.ok).toBe(true);
    const post = Object.values(stagingPostStateOf(st))[0];
    expect(post.x).toBe(22);
    expect(st.log.some((l) => l.includes("Staging post planted"))).toBe(true);
  });

  test("refuses a plant on a ground he is not standing on", () => {
    const st = abroadState();
    const res = engine.plantStagingPost(st, { groundId: "bh-home", x: 0, z: 0 }, T0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("not the ground under your boots");
  });

  test("refuses a plant beyond arm's reach of his boots", () => {
    const st = abroadState();
    const res = engine.plantStagingPost(st, { groundId: GROUND, x: 200, z: 10 }, T0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("arm's reach");
  });
});

// ---------------------------------------------------------------------------
// The feed — the ground fight's own rig (ground-turret-auto's pattern):
// a gp- turret box whose feed key names the post, a bare beachhead
// (no bunkers at all), the post's store handed in as extraFeed.
// ---------------------------------------------------------------------------

const POST_ID = "sp-test";
const FEED_KEY = stagingPostFeedKey(POST_ID);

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

function feedRig(store: number) {
  const scene = sceneOf([turretBox("gp-pt-1", "chaingun", 0, 0, FEED_KEY)]);
  const bh = bareBeachhead();
  const supply = new Map<string, FightTurretSupply>();
  const extraFeed = new Map([[FEED_KEY, store]]);
  const auto: TurretAutoState = createTurretAutoState(scene, bh, "me-colony", supply, extraFeed);
  const fight = createFight(scene, "staging-post-test");
  // One target stands 30 m out with a clear line; the rest fall.
  fight.members.forEach((m, i) => {
    if (i === 0) { m.x = 0; m.z = -30; } else { m.state = "dead"; m.hp01 = 0; }
  });
  return { auto, supply, fight, scene };
}

function runRig(r: ReturnType<typeof feedRig>, seconds: number) {
  const out: string[] = [];
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) {
    r.fight.t += 0.05;
    stepTurretAuto(r.auto, r.supply, r.fight, r.scene.boxes);
    for (const ev of drainTurretAutoEvents(r.auto)) out.push(ev.type);
  }
  return out;
}

describe("the feed — the Supply Law at the post", () => {
  test("a stocked post feeds its turret: it fires, and the post's ledger pays per shot", () => {
    const r = feedRig(40);
    expect(r.auto.turrets.map((t) => t.id)).toEqual(["gp-pt-1"]);
    expect(r.supply.get(FEED_KEY)!.ledger.frontStockpile).toBe(40);
    const evs = runRig(r, 6);
    const fired = evs.filter((e) => e === "fired").length;
    expect(fired).toBeGreaterThan(0);
    expect(r.supply.get(FEED_KEY)!.ledger.frontStockpile).toBe(40 - turretFeedPerShot("chaingun") * fired);
  });

  test("a dry post: the turret stands silent and SAYS so — it never fires", () => {
    const r = feedRig(0);
    const evs = runRig(r, 6);
    expect(evs.filter((e) => e === "fired")).toHaveLength(0);
    expect(evs.filter((e) => e === "silent")).toHaveLength(1);
    expect(r.auto.turrets[0].dry).toBe(true);
  });

  test("the optics ledger strikes from the post's store too (the shared book)", () => {
    const scene = sceneOf([turretBox("gp-pt-2", "thunder-turret", 5, 5, FEED_KEY)]);
    const optics = createOpticsState(scene, bareBeachhead(), "me-colony", new Map([[FEED_KEY, 33]]));
    const entry = optics.supply.get(FEED_KEY);
    expect(entry).toBeDefined();
    expect(entry!.ledger.frontStockpile).toBe(33);
    // The commanded-fire gate IS resolveTurretFire on this same
    // book: fed while the post's store covers the shot, and the
    // draw lands on the post's ledger.
    const shot = resolveTurretFire(entry!.book, entry!.ledger, "gp-pt-2", "thunder-turret");
    expect(shot.fired).toBe(true);
    expect(shot.feedDrawn).toBe(turretFeedPerShot("thunder-turret"));
    expect(entry!.ledger.frontStockpile).toBe(33 - turretFeedPerShot("thunder-turret"));
    const dry = createOpticsState(scene, bareBeachhead(), "me-colony", new Map([[FEED_KEY, 0]]));
    const dryEntry = dry.supply.get(FEED_KEY)!;
    const dryShot = resolveTurretFire(dryEntry.book, dryEntry.ledger, "gp-pt-2", "thunder-turret");
    expect(dryShot.fired).toBe(false);
    expect(dryShot.silent).toBe(true);
  });
});

describe("the anchor — muster reads and the solo landing", () => {
  test("the post's waypoint stands in the rally muster's place reads", () => {
    const st = blankColony(T0);
    st.playerName = "Test Colony";
    st.resources.supplies = 9_000;
    recordStand(st, { groundId: GROUND, groundLabel: "Grays — arrival section", x: 7, z: 9, yaw: 0 }, T0);
    expect(engine.plantStagingPost(st, { groundId: GROUND, x: 7, z: 9 }, T0).ok).toBe(true);
    const options = musterPlaceOptions(st, "Test Colony");
    const opt = options.find((o) => o.label === "Staging Post");
    expect(opt).toBeDefined();
    expect(opt!.groundId).toBe(GROUND);
    expect(opt!.x).toBe(7);
    expect(opt!.z).toBe(9);
  });

  function flightState(withPost: boolean): GameState {
    const st = blankColony(T0);
    st.playerName = "Test Colony";
    st.race = "watchers";
    st.resources.supplies = 9_000;
    const wm = ensureWorldMap(st, T0);
    const t1 = censusSites().find((s) => s.tier === 1)!;
    wm.reports[FOREIGN] = {
      id: "report-p1", serverId: FOREIGN, playerCount: 3, colonyCount: 4,
      abandonedCount: 1, receivedAt: T0, sites: [t1],
    } as GameState["worldMap"] extends { reports: Record<string, infer R> } | undefined ? R : never;
    st.vehicleMachines = {
      ship: { groundId: "bh-home", x: 10, z: 5, heading: 0, mode: "parked", hull01: 1 },
      buggy: { groundId: "bh-home", x: 1, z: 2, heading: 0 },
    } as GameState["vehicleMachines"];
    recordStand(st, { groundId: "bh-home", groundLabel: "Test Colony", x: 0, z: 0, yaw: 0 }, T0);
    if (withPost) {
      const planted = plantStagingPost(st, { groundId: GROUND, x: 34, z: -21 }, T0);
      expect(planted.ok).toBe(true);
    }
    return st;
  }

  test("a crossing flown TO the post lands him on it — stand and ship alike", () => {
    const st = flightState(true);
    const res = beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN, landAtPost: true }, T0);
    expect(res.ok).toBe(true);
    expect(soloFlightOf(st)!.landAt).toEqual({ x: 34, z: -21 });
    expect(settleSoloFlight(st, T0 + 120_000)).toBe(true);
    const stand = st.presence?.stand;
    expect(stand?.groundId).toBe(soloArrivalGroundId(FOREIGN));
    expect(stand?.x).toBe(34);
    expect(stand?.z).toBe(-21);
    expect(stand?.groundLabel).toContain("staging post");
    const vm = st.vehicleMachines as unknown as { ship: { groundId: string; x: number; z: number } };
    expect(vm.ship.groundId).toBe(soloArrivalGroundId(FOREIGN));
  });

  test("the post door refuses in the open when no post stands there", () => {
    const st = flightState(false);
    const res = beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN, landAtPost: true }, T0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("No staging post");
    expect(soloFlightOf(st)).toBeNull();
  });

  test("the plain crossing still lands at the arrival point, untouched", () => {
    const st = flightState(true);
    expect(beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN }, T0).ok).toBe(true);
    expect(settleSoloFlight(st, T0 + 120_000)).toBe(true);
    expect(st.presence?.stand?.x).toBe(0);
    expect(st.presence?.stand?.groundLabel).toContain("arrival section");
  });
});
