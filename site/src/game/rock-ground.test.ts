// ROCK GROUND — pins (space follow-ons F2): the ground-id contract
// (the registry key IS victorRockGround's id), the aprons read FLAT
// (a ship sets down on level ground), the field is deterministic,
// and an unregistered victor id falls back honestly (null sampler).
import { describe, expect, test as it } from "bun:test";
import {
  ROCK_APRON_FAR,
  ROCK_APRON_NEAR,
  groundIdForRock,
  isVictorRockGroundId,
  registerVictorRock,
  rockGroundHeightAt,
  rockGroundHeightSampler,
  rockIdFromGroundId,
} from "./rock-ground";
import { victorRockGround, type SpaceRock } from "./space-belts";
import { groundHeightAt } from "./ground/ground-height";

const rock: SpaceRock = {
  id: "iron-reach-v1",
  kind: "victor",
  x: 400,
  z: -250,
  yieldTotal: 5000,
  yieldKind: "embers",
  name: "Victor One",
};

describe("the ground-id contract", () => {
  it("groundIdForRock equals victorRockGround's id", () => {
    expect(groundIdForRock(rock)).toBe(victorRockGround(rock).id);
    expect(isVictorRockGroundId(groundIdForRock(rock))).toBe(true);
    expect(isVictorRockGroundId("home-1")).toBe(false);
    expect(rockIdFromGroundId(groundIdForRock(rock))).toBe(rock.id);
    expect(rockIdFromGroundId("home-1")).toBeNull();
  });
});

describe("the terrain", () => {
  it("is deterministic — the same point reads the same height", () => {
    expect(rockGroundHeightAt(rock, 37, -81)).toBe(rockGroundHeightAt(rock, 37, -81));
  });
  it("the aprons are flat — a disc around each landing spot reads one height", () => {
    for (const apron of [ROCK_APRON_NEAR, ROCK_APRON_FAR]) {
      const h = rockGroundHeightAt(rock, apron.x, apron.z);
      expect(rockGroundHeightAt(rock, apron.x + 10, apron.z + 6)).toBe(h);
      expect(rockGroundHeightAt(rock, apron.x - 14, apron.z)).toBe(h);
    }
  });
  it("the field between the aprons is not flat — the rock has ground", () => {
    const hs = new Set<number>();
    for (let x = -200; x <= 200; x += 40) hs.add(Math.round(rockGroundHeightAt(rock, x, 0) * 100));
    expect(hs.size).toBeGreaterThan(3);
  });
});

describe("the height seam", () => {
  it("an unregistered victor id yields no sampler (generic fallback)", () => {
    expect(rockGroundHeightSampler("victor-never-registered")).toBeNull();
    expect(rockGroundHeightSampler("home-1")).toBeNull();
  });
  it("registered, groundHeightAt samples the rock's own field", () => {
    registerVictorRock(rock);
    const viaSeam = groundHeightAt(groundIdForRock(rock), 25, 40);
    expect(viaSeam).toBe(rockGroundHeightAt(rock, 25, 40));
  });
});
