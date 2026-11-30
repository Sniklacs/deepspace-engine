// ground-topography.test.ts — the land fights (owner, Nov 4 2026).
// Staged on bh-test's real seeded hills (hill 2: center ≈ (51.6, 114.2),
// peak ≈ 10.2 m, rz ≈ 26 m — read from beachheadHills, never hardcoded):
// a crest breaks a shot like a wall, the summit sees the valley, arcing
// fire keeps its exemption, and climbing costs speed — for the patrol's
// advance and the hero's own boots alike.
import { describe, expect, test } from "bun:test";
import {
  createFight,
  heroShoot,
  losClear,
  sightClear,
  stepFight,
  terrainLosClear,
  turretShoot,
  type FightState,
} from "./ground-fight";
import { beachheadHills, groundHeightAt } from "./ground-height";
import {
  slopeSpeedFactor,
  stepBody,
  type GroundBox,
  type GroundScene,
  type Pose,
} from "./ground-model";

const ID = "bh-test";
const HILL = beachheadHills(ID)[2];
/** South skirt of hill 2 (d = 0.7 of its z-radius). */
const A = { x: HILL.cx, z: HILL.cz - 0.7 * HILL.rz };
/** North skirt, the same distance past the summit. */
const B = { x: HILL.cx, z: HILL.cz + 0.7 * HILL.rz };
const CREST = { x: HILL.cx, z: HILL.cz };
/** The far valley south of hill 2 (1.8 z-radii out — past the shoulder,
 *  where the summit's sight line decisively clears the face). At 0.7
 *  radii the convex shoulder makes true dead ground — the blocked pins
 *  above live there; the visible pins live out here. */
const VALLEY = { x: HILL.cx, z: HILL.cz - 1.8 * HILL.rz };

const SCENE: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};
const NO_BOXES: GroundBox[] = [];

function loneLongeye(f: FightState) {
  f.members.forEach((m, i) => {
    if (i < 4) { m.state = "dead"; m.hp01 = 0; }
  });
  const eye = f.members[4];
  expect(eye.kind).toBe("longeye");
  eye.standoff = 999; // parked: it holds wherever the test stands it
  return eye;
}

describe("the stage is real", () => {
  test("hill 2 stands ~10 m over its skirts", () => {
    const hc = groundHeightAt(ID, CREST.x, CREST.z);
    expect(hc - groundHeightAt(ID, A.x, A.z)).toBeGreaterThan(5);
    expect(hc - groundHeightAt(ID, B.x, B.z)).toBeGreaterThan(5);
    expect(Math.hypot(B.x - A.x, B.z - A.z)).toBeLessThan(45); // inside the hero's band
  });
});

describe("crest line of sight", () => {
  test("concrete law alone leaves the A→B line open — the LAND closes it", () => {
    expect(losClear(A.x, A.z, B.x, B.z, NO_BOXES)).toBe(true);
    expect(terrainLosClear(ID, A.x, A.z, 1.78, B.x, B.z, 1.09)).toBe(false);
    expect(terrainLosClear(ID, B.x, B.z, 1.78, A.x, A.z, 1.09)).toBe(false); // both ways
    expect(sightClear(ID, A.x, A.z, B.x, B.z, NO_BOXES, 1.78, 1.09)).toBe(false);
  });

  test("from the summit, the far valley is visible — and the valley sees the summit", () => {
    expect(terrainLosClear(ID, CREST.x, CREST.z, 1.78, VALLEY.x, VALLEY.z, 1.09)).toBe(true);
    expect(terrainLosClear(ID, VALLEY.x, VALLEY.z, 1.78, CREST.x, CREST.z, 1.09)).toBe(true);
  });

  test("open flat ground sights exactly as the flat law did", () => {
    // The empty south-east: no hill's ellipse reaches it.
    expect(sightClear(ID, 200, -120, 200, -76, NO_BOXES, 1.78, 1.09)).toBe(true);
  });

  test("the exchange obeys the crest: a Longeye across it cannot land a round", () => {
    const f = createFight(SCENE, ID);
    f.heroHp01 = 999;
    const eye = loneLongeye(f);
    eye.x = B.x; eye.z = B.z; eye.state = "hold";
    const hero: Pose = { x: A.x, z: A.z, yaw: 0, pitch: 0 };
    let shots = 0;
    for (let t = 0; t < 3; t += 1 / 30) {
      shots += stepFight(f, 1 / 30, hero, NO_BOXES).filter((e) => e.type === "enemy-shot").length;
    }
    expect(shots).toBe(0);
    expect(f.heroHp01).toBe(999);
    // The same Longeye, standing ON the crest, bears on the hero in the
    // far valley immediately — the summit is a firing step.
    eye.x = CREST.x; eye.z = CREST.z;
    const valleyHero: Pose = { x: VALLEY.x, z: VALLEY.z, yaw: 0, pitch: 0 };
    shots = 0;
    for (let t = 0; t < 3; t += 1 / 30) {
      shots += stepFight(f, 1 / 30, valleyHero, NO_BOXES).filter((e) => e.type === "enemy-shot").length;
    }
    expect(shots).toBeGreaterThan(0);
    expect(f.heroHp01).toBeLessThan(999);
  });

  test("the hero's gun obeys the crest too — and pays from the summit", () => {
    const f = createFight(SCENE, ID);
    const target = f.members[0];
    target.x = B.x; target.z = B.z; target.state = "hold";
    const hero: Pose = { x: A.x, z: A.z, yaw: 0, pitch: 0 };
    expect(heroShoot(f, hero, target, NO_BOXES)).toBe(0);
    expect(target.hp01).toBe(1);
    // From ON the summit the same gun reaches the south skirt decisively
    // (1.5 radii out, 39 m — inside the 45 m band, past the shoulder).
    const summitHero: Pose = { x: CREST.x, z: CREST.z, yaw: Math.PI, pitch: 0 };
    target.x = HILL.cx; target.z = HILL.cz - 1.5 * HILL.rz;
    expect(heroShoot(f, summitHero, target, NO_BOXES)).toBeGreaterThan(0);
    expect(target.hp01).toBeLessThan(1);
  });
});

describe("arcing exemption, direct discipline (turretShoot)", () => {
  test("a Trebuchet shell lands across the crest that stops a Plasma Lance cold", () => {
    // The far target stands on the SAME line, 850 m past the summit
    // (re-pinned Nov 12 2026): the DEAD ZONE ruling put the
    // Trebuchet's minimum range at 800 m, so the old near-skirt
    // target (B, ~a hill's width away) is inside the great gun's
    // blind ring and it lawfully never fires there. The crest
    // between A and the far point is the same summit that blocks
    // the Lance below — the exemption's whole point, at lawful range.
    const B_FAR = { x: HILL.cx, z: HILL.cz + 850 };
    const arcFight = createFight(SCENE, ID);
    const arcTarget = arcFight.members[0];
    arcTarget.x = B_FAR.x; arcTarget.z = B_FAR.z; arcTarget.state = "hold";
    const arcDmg = turretShoot(arcFight, { x: A.x, z: A.z, kind: "trebuchet" }, arcTarget, B_FAR.x, B_FAR.z, NO_BOXES);
    expect(arcDmg).toBeGreaterThan(0);
    expect(arcTarget.hp01).toBeLessThan(1);

    const directFight = createFight(SCENE, ID);
    const directTarget = directFight.members[0];
    directTarget.x = B_FAR.x; directTarget.z = B_FAR.z; directTarget.state = "hold";
    const pedestal: GroundBox = {
      id: "t-lance", kind: "turret", cx: A.x, cz: A.z, hw: 1.1, hd: 1.1, height: 2.0, tex: 0,
    };
    expect(turretShoot(directFight, { x: A.x, z: A.z, kind: "plasma-lance" }, directTarget, B_FAR.x, B_FAR.z, [pedestal])).toBe(0);
    expect(directTarget.hp01).toBe(1);
    // The same Lance, its target standing on the crest in plain sight:
    directTarget.x = CREST.x; directTarget.z = CREST.z;
    expect(turretShoot(directFight, { x: A.x, z: A.z, kind: "plasma-lance" }, directTarget, CREST.x, CREST.z, [pedestal])).toBeGreaterThan(0);
  });
});

describe("the slope law (movement)", () => {
  test("the factor: flat 1, uphill taxed to a floor, downhill pays a capped bonus", () => {
    expect(slopeSpeedFactor(0)).toBe(1);
    expect(slopeSpeedFactor(0.25)).toBeCloseTo(0.6, 9);
    expect(slopeSpeedFactor(1)).toBe(0.45);
    expect(slopeSpeedFactor(-0.2)).toBeCloseTo(1.09, 9);
    expect(slopeSpeedFactor(-1)).toBe(1.12);
  });

  test("the hero's boots: uphill covers less ground than flat, downhill more", () => {
    const run = (heightAt?: (x: number, z: number) => number) => {
      let body = { x: 0, z: 0, vx: 0, vz: 0 };
      for (let i = 0; i < 90; i++) {
        body = stepBody(body, { fwd: 1, strafe: 0 }, Math.PI / 2, 1 / 30, NO_BOXES, undefined, heightAt);
      }
      return body.x;
    };
    const flat = run(() => 0);
    const up = run((x) => x * 0.25);
    const down = run((x) => -x * 0.25);
    expect(up).toBeLessThan(flat * 0.8);
    expect(up).toBeGreaterThan(flat * 0.45);
    expect(down).toBeGreaterThan(flat * 1.03);
  });

  test("legacy callers are untouched: no heightAt, no tax, identical step", () => {
    const a = stepBody({ x: 3, z: 4, vx: 0, vz: 0 }, { fwd: 1, strafe: 0 }, 0.7, 1 / 30, NO_BOXES);
    const b = stepBody({ x: 3, z: 4, vx: 0, vz: 0 }, { fwd: 1, strafe: 0 }, 0.7, 1 / 30, NO_BOXES, undefined, undefined);
    expect(a).toEqual(b);
  });

  test("the patrol's advance pays the same tax: the hill crossing closes slower", () => {
    const stage = (heroPos: Pose) => {
      const f = createFight(SCENE, ID);
      f.heroHp01 = 999;
      const start = f.members.map((m) => Math.hypot(heroPos.x - m.x, heroPos.z - m.z));
      // 40 s: long enough for the patrol to spend most of the march ON
      // hill 2's face in the uphill stage (they spawn ~80 m south of it).
      for (let t = 0; t < 40; t += 1 / 30) stepFight(f, 1 / 30, heroPos, NO_BOXES);
      return f.members.reduce((sum, m, i) => {
        const now = Math.hypot(heroPos.x - m.x, heroPos.z - m.z);
        return sum + Math.max(0, start[i] - now);
      }, 0);
    };
    // Hero north of hill 2: the patrol must climb its face to reach him.
    const uphill = stage({ x: HILL.cx, z: 150, yaw: Math.PI, pitch: 0 });
    // Hero on the open east flat at the same depth: an untaxed march.
    const flat = stage({ x: 200, z: 150, yaw: Math.PI, pitch: 0 });
    expect(uphill).toBeLessThan(flat * 0.92);
  });
});
