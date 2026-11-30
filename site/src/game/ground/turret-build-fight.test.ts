// turret-build-fight.test.ts — THE BUILDING LAW in the fight judge
// (owner, Nov 12 2026): a pack turret still building IS targetable,
// and TWO hits while building junk it — the wreck stands. Hull
// (hp01) pricing does not apply to a frame still going up; a LIVE
// turret (pack or emplaced) keeps the standing hp01 pricing, and
// emplaced kit is never hit-counted (the law's scope is packs).
import { describe, expect, test } from "bun:test";
import {
  createFight,
  fightTurretsFromScene,
  godsEyeStrike,
  turretShoot,
  type FightTurret,
} from "./ground-fight";
import type { GroundBox, GroundScene } from "./ground-model";

const SCENE: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};

const BUILDING_PACK: FightTurret = {
  id: "gp-pt-chaingun-1", kind: "chaingun", x: 60, z: 0, hp01: 1, building: true, buildHits: 0,
};

/** A Thunder turret firing a designated shell onto (x, z). The
 *  gun stands at (-500, 0): 560 m from the target — outside the
 *  Thunder's 400 m DEAD ZONE (owner, Nov 12 2026: a lobbed gun
 *  cannot hit what stands in close under it). */
function thunderOnto(f: ReturnType<typeof createFight>, x: number, z: number) {
  return turretShoot(f, { x: -500, z: 0, kind: "thunder-turret" }, null, x, z, []);
}

describe("two hits junk a building pack turret", () => {
  test("the first hit is free warning: no hull priced, no wreck, no event", () => {
    const f = createFight(SCENE, "build-law", 0, [{ ...BUILDING_PACK }]);
    thunderOnto(f, 60, 0);
    const t = f.turrets[0];
    expect(t.buildHits).toBe(1);
    expect(t.hp01).toBe(1); // a frame has no hull to price
    expect(f.events.some((e) => e.type === "turret-down")).toBe(false);
  });

  test("the second hit junks it — hp01 zero, the turret-down event carries the kill", () => {
    const f = createFight(SCENE, "build-law", 0, [{ ...BUILDING_PACK }]);
    thunderOnto(f, 60, 0);
    thunderOnto(f, 60, 0);
    const t = f.turrets[0];
    expect(t.buildHits).toBe(2);
    expect(t.hp01).toBe(0);
    const downs = f.events.filter((e) => e.type === "turret-down");
    expect(downs.length).toBe(1);
    expect(downs[0].turretId).toBe("gp-pt-chaingun-1");
  });

  test("a junked build takes no third verdict — it is a wreck, not a target with hull", () => {
    const f = createFight(SCENE, "build-law", 0, [{ ...BUILDING_PACK }]);
    thunderOnto(f, 60, 0);
    thunderOnto(f, 60, 0);
    thunderOnto(f, 60, 0);
    expect(f.events.filter((e) => e.type === "turret-down").length).toBe(1);
    expect(f.turrets[0].hp01).toBe(0);
  });

  test("the God's Eye counts too — two strikes from orbit junk the frame", () => {
    const f = createFight(SCENE, "build-law", 0, [{ ...BUILDING_PACK }]);
    godsEyeStrike(f, 60, 0);
    expect(f.turrets[0].buildHits).toBe(1);
    expect(f.turrets[0].hp01).toBe(1);
    godsEyeStrike(f, 60, 0);
    expect(f.turrets[0].hp01).toBe(0);
  });
});

describe("the law's scope — live steel keeps hp01 pricing", () => {
  test("a LIVE pack turret dies by hull in one designated Thunder hit, as before", () => {
    const live: FightTurret = { id: "gp-pt-thunder-2", kind: "thunder-turret", x: 60, z: 0, hp01: 1 };
    const f = createFight(SCENE, "build-law", 0, [live]);
    thunderOnto(f, 60, 0);
    expect(f.turrets[0].hp01).toBe(0);
    expect(f.turrets[0].buildHits ?? 0).toBe(0);
    expect(f.events.some((e) => e.type === "turret-down")).toBe(true);
  });

  test("an EMPLACED turret is never hit-counted, even mid-'build' on paper", () => {
    const emplaced: FightTurret = { id: "gt-b1-0", kind: "chaingun", x: 60, z: 0, hp01: 1 };
    const f = createFight(SCENE, "build-law", 0, [emplaced]);
    thunderOnto(f, 60, 0);
    expect(f.turrets[0].hp01).toBe(0); // hull verdict, first hit — no counting
  });
});

describe("the scene read — which boxes are 'building'", () => {
  const box = (over: Partial<GroundBox>): GroundBox => ({
    id: "gp-x", kind: "turret", kitKind: "chaingun", cx: 10, cz: 10, hw: 0.85, hd: 0.85, height: 2, tex: 0, ...over,
  });

  test("a gp- box still building is a building target; a finished one is not", () => {
    const scene: GroundScene = {
      ...SCENE,
      boxes: [
        box({ id: "gp-a", buildProgress: 0.5 }),
        box({ id: "gp-b", buildProgress: undefined }),
        box({ id: "gt-b1-0", buildProgress: 0.5 }),
      ],
    };
    const ts = fightTurretsFromScene(scene);
    expect(ts.find((t) => t.id === "gp-a")!.building).toBe(true);
    expect(ts.find((t) => t.id === "gp-b")!.building).toBe(false);
    expect(ts.find((t) => t.id === "gt-b1-0")!.building).toBe(false); // emplaced: out of scope
  });
});
