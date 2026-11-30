import { describe, expect, test as it } from "bun:test";
import { BELT_RADIUS_M } from "./space-belts";
import { ORBIT_ALTITUDE_M } from "./ground/ship-flight";
import {
  BELT_ORBIT_DIST_M,
  beltAtPoint,
  beltBearingRad,
  beltHeart,
  heartDistance,
  nearestBeltRimM,
  stitchedBelts,
  toBeltLocal,
  toPlanetPoint,
} from "./space-stitch";

const WORLD = "watchers-beta";

describe("space stitch — the belts stand in the planet frame", () => {
  it("hearts ride the scan's rim bearings at the orbit distance", () => {
    for (let i = 0; i < 3; i++) {
      const h = beltHeart(i);
      expect(Math.hypot(h.x, h.z)).toBeCloseTo(BELT_ORBIT_DIST_M, 6);
      expect(beltBearingRad(i)).toBeCloseTo(((i * 120) * Math.PI) / 180, 10);
    }
    // Belt 0 stands due north of home (the scan rim's own placement).
    const h0 = beltHeart(0);
    expect(h0.x).toBeCloseTo(0, 6);
    expect(h0.z).toBeCloseTo(BELT_ORBIT_DIST_M, 6);
  });

  it("the three discs never touch each other", () => {
    const hs = stitchedBelts(WORLD).map((s) => s.heart);
    for (let i = 0; i < hs.length; i++) {
      for (let j = i + 1; j < hs.length; j++) {
        expect(Math.hypot(hs[i].x - hs[j].x, hs[i].z - hs[j].z)).toBeGreaterThan(BELT_RADIUS_M * 2);
      }
    }
  });

  it("frame translation round-trips exactly", () => {
    const heart = beltHeart(1);
    const p = toPlanetPoint(heart, 300, -450);
    expect(toBeltLocal(heart, p.x, p.z)).toEqual({ x: 300, z: -450 });
  });

  it("the region judge: inside the disc AND the band, or no belt", () => {
    const heart = beltHeart(2);
    const inside = beltAtPoint(WORLD, heart.x + 100, heart.z - 50, ORBIT_ALTITUDE_M);
    expect(inside?.belt.index).toBe(2);
    expect(inside?.local.x).toBeCloseTo(100, 6);
    expect(inside?.local.z).toBeCloseTo(-50, 6);
    // Below the orbit band inside the footprint: over the surface, no belt.
    expect(beltAtPoint(WORLD, heart.x, heart.z, ORBIT_ALTITUDE_M - 1)).toBeNull();
    // In the band but outside every disc: open sky.
    expect(beltAtPoint(WORLD, 0, 0, ORBIT_ALTITUDE_M + 50)).toBeNull();
    // Parked on the ground at home: no belt.
    expect(beltAtPoint(WORLD, 0, 0, 0)).toBeNull();
  });

  it("rim distance: negative inside, positive outside, zero on the rim", () => {
    const heart = beltHeart(0);
    expect(nearestBeltRimM(heart.x, heart.z)).toBeCloseTo(-BELT_RADIUS_M, 6);
    expect(nearestBeltRimM(heart.x + BELT_RADIUS_M, heart.z)).toBeCloseTo(0, 6);
    expect(heartDistance(heart, heart.x, heart.z)).toBe(0);
  });
});
