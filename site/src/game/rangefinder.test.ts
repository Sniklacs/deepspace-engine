// rangefinder.test.ts — THE CROSSHAIR RANGEFINDER (owner,
// Nov 12 2026): plain meter words, and the terrain strike of a view
// ray — the point under the crosshair when no target stands there.
import { describe, expect, test } from "bun:test";
import { rangefinderText, terrainRangeM } from "./rangefinder";

describe("the words", () => {
  test("whole meters, plainly; nonsense reads as silence", () => {
    expect(rangefinderText(0)).toBe("0 m");
    expect(rangefinderText(128.4)).toBe("128 m");
    expect(rangefinderText(4828)).toBe("4828 m");
    expect(rangefinderText(-3)).toBe("");
    expect(rangefinderText(Number.NaN)).toBe("");
  });
});

describe("the terrain strike", () => {
  const flat = () => 0;

  test("a descending ray strikes flat ground where the math says", () => {
    // Eye 10 m up, falling 0.1 m per meter marched → ground at 100 m.
    expect(terrainRangeM(flat, 0, 0, 10, 1, 0, -0.1, 600)).toBeCloseTo(100, 0);
  });

  test("a level or rising ray over flat ground holds sky — no strike, no number", () => {
    expect(terrainRangeM(flat, 0, 0, 10, 1, 0, 0, 600)).toBeNull();
    expect(terrainRangeM(flat, 0, 0, 10, 1, 0, 0.05, 600)).toBeNull();
  });

  test("a hill face strikes where the land rises to meet the ray", () => {
    const hill = (x: number) => (x > 50 ? 20 : 0);
    const hit = terrainRangeM(hill, 0, 0, 10, 1, 0, 0, 600);
    expect(hit).not.toBeNull();
    expect(hit!).toBeGreaterThan(49);
    expect(hit!).toBeLessThan(52); // the face at 50, read at the march's own grain
  });

  test("an eye already under the land reads zero, not a march", () => {
    expect(terrainRangeM(() => 30, 0, 0, 10, 1, 0, -0.1, 600)).toBe(0);
  });
});
