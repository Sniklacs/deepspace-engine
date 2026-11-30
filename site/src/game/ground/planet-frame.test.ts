// planet-frame.test.ts — the stitch's section math, pinned.
import { describe, expect, test } from "bun:test";
import { SECTION_M, worldSizeFor } from "../world-grid";
import {
  sectionAtPoint,
  sectionCentreOffsetM,
  sectionRingBetween,
  sectionsInRing,
  planetCoordsOf,
  scenePointFromPlanetCoords,
} from "./planet-frame";

const A = { col: 64, row: 64 };
const S = SECTION_M;

describe("sectionAtPoint", () => {
  test("the origin stands in the anchor section", () => {
    expect(sectionAtPoint(A, 0, 0)).toEqual(A);
    expect(sectionAtPoint(A, 100, -100)).toEqual(A);
    expect(sectionAtPoint(A, -S / 2 + 1, S / 2 - 1)).toEqual(A);
  });

  test("one section east is col + 1, one north is row − 1", () => {
    expect(sectionAtPoint(A, S, 0)).toEqual({ col: 65, row: 64 });
    expect(sectionAtPoint(A, -S, 0)).toEqual({ col: 63, row: 64 });
    expect(sectionAtPoint(A, 0, S)).toEqual({ col: 64, row: 63 });
    expect(sectionAtPoint(A, 0, -S)).toEqual({ col: 64, row: 65 });
    expect(sectionAtPoint(A, 3 * S, 0)).toEqual({ col: 67, row: 64 });
  });

  test("the eastern section owns the shared boundary line", () => {
    expect(sectionAtPoint(A, S / 2, 0)).toEqual({ col: 65, row: 64 });
    expect(sectionAtPoint(A, S / 2 - 0.01, 0)).toEqual(A);
  });

  test("wraps around the torus — no point stands in no section", () => {
    const edge = { col: 127, row: 0 };
    expect(sectionAtPoint(edge, S, 0)).toEqual({ col: 0, row: 0 });
    expect(sectionAtPoint(edge, 0, S)).toEqual({ col: 127, row: 127 });
    // A full world east and back to the same section.
    expect(sectionAtPoint(A, 128 * S, 0)).toEqual(A);
  });
});

describe("sectionCentreOffsetM", () => {
  test("the anchor's own centre is the origin, exactly", () => {
    expect(sectionCentreOffsetM(A, A)).toEqual({ x: 0, z: 0 });
  });

  test("east is +x, north is +z (row − 1)", () => {
    expect(sectionCentreOffsetM(A, { col: 67, row: 64 })).toEqual({ x: 3 * S, z: 0 });
    expect(sectionCentreOffsetM(A, { col: 64, row: 63 })).toEqual({ x: 0, z: S });
    expect(sectionCentreOffsetM(A, { col: 63, row: 65 })).toEqual({ x: -S, z: -S });
  });

  test("a colony across the wrap seam stands at its NEAR representative", () => {
    const west = { col: 0, row: 64 };
    expect(sectionCentreOffsetM(west, { col: 127, row: 64 })).toEqual({ x: -S, z: 0 });
    expect(sectionCentreOffsetM(west, { col: 1, row: 64 })).toEqual({ x: S, z: 0 });
  });

  test("is the inverse of sectionAtPoint at section centres", () => {
    for (const s of [
      { col: 64, row: 64 },
      { col: 67, row: 61 },
      { col: 0, row: 127 },
      { col: 120, row: 3 },
    ]) {
      const c = sectionCentreOffsetM(A, s);
      expect(sectionAtPoint(A, c.x, c.z)).toEqual(s);
    }
  });
});

describe("ring helpers", () => {
  test("ring distance counts diagonals and wraps", () => {
    expect(sectionRingBetween(A, { col: 65, row: 63 })).toBe(1);
    expect(sectionRingBetween(A, { col: 67, row: 64 })).toBe(3);
    expect(sectionRingBetween({ col: 0, row: 0 }, { col: 127, row: 127 })).toBe(1);
  });

  test("sectionsInRing(1) is the 3×3, centre included, no duplicates", () => {
    const ring = sectionsInRing(A, 1);
    expect(ring.length).toBe(9);
    expect(new Set(ring.map((s) => `${s.col}x${s.row}`)).size).toBe(9);
    // (House matcher note: this tree's bun Matchers stubs don't
    // declare toContainEqual — membership asserted as booleans so
    // the typecheck stays clean.)
    expect(ring.some((s) => s.col === A.col && s.row === A.row)).toBe(true);
    expect(ring.some((s) => s.col === 65 && s.row === 63)).toBe(true);
  });

  test("sectionsInRing folds over itself on a tiny world without duplicating", () => {
    const tiny = worldSizeFor({ capacity: 1, siteSections: 0, wildSections: 0 });
    const ring = sectionsInRing({ col: 0, row: 0 }, 2, tiny);
    expect(new Set(ring.map((s) => `${s.col}x${s.row}`)).size).toBe(ring.length);
  });
});

describe("planet coords (the nav panel's stitch dialect)", () => {
  test("planetCoordsOf reads scene metres straight, rounded", () => {
    expect(planetCoordsOf({ x: 4828.4, z: -12.6 })).toEqual({ east: 4828, north: -13 });
    expect(planetCoordsOf({ x: 0, z: 0 })).toEqual({ east: 0, north: 0 });
  });

  test("typed planet coords land where they were typed, inside the world", () => {
    expect(scenePointFromPlanetCoords(4828, 0)).toEqual({ x: 4828, z: 0 });
    expect(scenePointFromPlanetCoords(-1609, 3218)).toEqual({ x: -1609, z: 3218 });
  });

  test("typed planet coords wrap across the rim — no wall", () => {
    const p = scenePointFromPlanetCoords(103500, 0);
    expect(p).not.toBeNull();
    expect(Math.abs((p?.x ?? 0) - (103500 - 128 * SECTION_M)) < 1).toBe(true);
  });

  test("junk coords are refused", () => {
    expect(scenePointFromPlanetCoords("abc", 0)).toBeNull();
    expect(scenePointFromPlanetCoords(0, Number.NaN)).toBeNull();
  });
});
