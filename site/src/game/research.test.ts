// research.test.ts — the Orbital research line (Space Chapter,
// Hans Nov 8 2026): four levels on the Extraction line's shape,
// completions in techsResearched, the level read off the sequential
// prefix. (No research.test.ts existed before this line; the other
// lines carry their own files.)
import { describe, expect, test } from "bun:test";
import {
  ORBITAL_MAX_LEVEL,
  ORBITAL_TREE,
  getOrbitalTech,
  isOrbitalTech,
  orbitalLevel,
} from "./research";

describe("the Orbital line", () => {
  test("levels by the sequential prefix of techsResearched", () => {
    expect(orbitalLevel([])).toBe(0);
    expect(orbitalLevel(["orbital_1"])).toBe(1);
    expect(orbitalLevel(["orbital_1", "orbital_2", "orbital_3"])).toBe(3);
    expect(orbitalLevel(["orbital_2"])).toBe(0); // a gap levels nothing
    expect(orbitalLevel(["orbital_1", "orbital_2", "orbital_3", "orbital_4"])).toBe(ORBITAL_MAX_LEVEL);
  });
  test("ids are disjoint from the other lines and resolve", () => {
    expect(isOrbitalTech("orbital_1")).toBe(true);
    expect(isOrbitalTech("extraction_1")).toBe(false);
    expect(getOrbitalTech("orbital_3").unlocksLevel).toBe(3);
    expect(ORBITAL_TREE).toHaveLength(ORBITAL_MAX_LEVEL);
  });
});
