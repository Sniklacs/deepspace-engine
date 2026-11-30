// home-ground.test.ts — THE HOME SECTION (owner Nov 3 2026): the
// Cradle's own section-sized ground as a real Beachhead record in its
// own state field. The proofs:
//   • the record is one true section (SECTION_SIDE_M) with five held
//     plots, held by the colony's own ref from birth;
//   • it is NOT a war beachhead: dedicated field, never the war list;
//   • the ground scene builds from it (buildGroundScene): five bunker
//     boxes read as MINE, the command center + door stand, spawn at the
//     door, nothing is "demo";
//   • packs deploy onto a home plot through the shared verb and
//     dismantle back to a pack — the placement laws hold at home;
//   • ensure is additive + idempotent: a second ensure changes nothing,
//     and a war-list beachhead is never created by it.
import { describe, expect, test } from "bun:test";
import { buildHomeGround, homeGroundOf, homeSectionSideM, HOME_GROUND_ID } from "./home-ground";
import { SECTION_SIDE_M } from "./site-sections";
import { buildGroundScene } from "./ground/ground-model";
import { holderOf } from "./ground/ground-model";
import { deployPack, dismantleFieldedTurret, emptyTurretPackState } from "./turret-packs";
import { ensureHomeGround } from "./engine";
import type { GameState } from "./types";

const ARGS = { colonyId: "col-1", colonyName: "Snacks Hell", worldId: "w-draconians", now: 1_000_000 };

describe("buildHomeGround", () => {
  test("one true section, five held plots, owner's own ref", () => {
    const hg = buildHomeGround(ARGS);
    expect(hg.id).toBe(HOME_GROUND_ID);
    expect(homeSectionSideM()).toBe(SECTION_SIDE_M);
    expect(SECTION_SIDE_M).toBe(1609.34);
    expect(hg.sectors).toHaveLength(1);
    expect(hg.sectors[0].bunkerIds).toHaveLength(5);
    expect(hg.bunkers).toHaveLength(5);
    for (const b of hg.bunkers) {
      expect(b.controller?.colonyId).toBe("col-1");
      expect(b.garrison).toBeNull();
      expect(b.conversion).toBeNull();
      expect(b.depot).toBe(0);
      expect(holderOf(b, "col-1")).toBe("mine");
      expect(holderOf(b, "someone-else")).toBe("other");
    }
    // The rear plot is the bastion beside the headquarters.
    const rear = hg.bunkers.find((b) => b.depth === "rear");
    expect(rear?.size).toBe("bastion");
    // Deterministic: same args, same ground.
    expect(buildHomeGround(ARGS)).toEqual(hg);
  });

  test("the ground scene stands on it — mine, doored, not demo", () => {
    const hg = buildHomeGround(ARGS);
    const scene = buildGroundScene(hg, "col-1");
    expect(scene.demo).toBe(false);
    expect(scene.bunkerCount).toBe(5);
    const bunkers = scene.boxes.filter((b) => b.kind === "bunker");
    expect(bunkers).toHaveLength(5);
    expect(bunkers.every((b) => b.holder === "mine")).toBe(true);
    expect(scene.boxes.some((b) => b.kind === "command")).toBe(true);
    expect(scene.door).toEqual({ x: 0, z: 125 });
    // Spawn stands at the door threshold, clear of every plot.
    expect(Math.abs(scene.spawn.z - 122.6)).toBeLessThan(0.001);
  });
});

describe("packs at home", () => {
  test("deploy onto a home plot through the shared verb; dismantle returns the pack", () => {
    const hg = buildHomeGround(ARGS);
    const plot = hg.bunkers[0];
    const ps = emptyTurretPackState();
    ps.packs["chaingun"] = 1;
    const res = deployPack(ps, 3, { kind: "chaingun", spotId: plot.id, chair: "ground" }, ARGS.now);
    expect(res.ok).toBe(true);
    expect(ps.fielded).toHaveLength(1);
    expect(ps.fielded[0].spotId).toBe(plot.id);
    const back = dismantleFieldedTurret(ps, ps.fielded[0].id);
    expect(back.ok).toBe(true);
    expect(ps.fielded).toHaveLength(0);
    expect(ps.packs["chaingun"]).toBe(1);
  });
});

describe("ensureHomeGround (engine)", () => {
  test("seeds once, idempotent, never touches the war list", () => {
    const st = {
      race: "draconians",
      gameId: "game-1",
      playerName: "Snacks Hell",
      beachheads: [],
    } as unknown as GameState;
    ensureHomeGround(st, 5_000);
    const first = homeGroundOf(st);
    expect(first).not.toBeNull();
    expect(first!.bunkers).toHaveLength(5);
    expect(first!.worldId).toBe("game-1");
    expect(first!.bunkers[0].controller?.colonyName).toBe("Snacks Hell");
    expect(st.beachheads).toEqual([]);
    const snapshot = JSON.stringify(st.homeGround);
    ensureHomeGround(st, 9_999);
    expect(JSON.stringify(st.homeGround)).toBe(snapshot);
  });

  test("an empty shell (field present, no plots, no sectors) is re-seeded whole", () => {
    const st = {
      race: "grays",
      gameId: "game-2",
      playerName: "Hanska",
      beachheads: [],
      homeGround: { id: "bh-home", bunkers: [], sectors: [], columns: [] },
    } as unknown as GameState;
    ensureHomeGround(st, 7_000);
    const hg = homeGroundOf(st);
    expect(hg).not.toBeNull();
    expect(hg!.bunkers).toHaveLength(5);
    expect(hg!.sectors).toHaveLength(1);
  });
});
