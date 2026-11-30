// Tests for the section grid + placement judge (game/world-grid.ts) —
// Wave 5, owner rulings Q1/Q2A (Nov 8–9 2026). The pins the brief
// demands: sizing at the 1,000-player row, the Q1 clearance judge
// inside/outside 4,828 m, occupancy refusal, diagonals count.
// Run: bun test site/src/game/world-grid.test.ts
import { describe, expect, test } from "bun:test";
import {
  SECTION_DIAGONAL_M,
  SECTION_M,
  TREBUCHET_REACH_M,
  WORKING_TRACK_INPUTS,
  colonyAtSection,
  freeGroundNear,
  hasTrebuchetClearance,
  judgePlacement,
  occupancyBySection,
  sectionCentre,
  sectionDistanceM,
  sectionId,
  sectionOfPosition,
  sectionRingDistance,
  sectionsAdjacent,
  trebuchetThreatsAt,
  worldSizeFor,
  type PlacedColony,
} from "./world-grid";

const SIZE = worldSizeFor(WORKING_TRACK_INPUTS);

function colony(id: string, col: number, row: number, extra: Partial<PlacedColony> = {}): PlacedColony {
  return { id, ownerName: id, section: { col, row }, trebuchets: 0, ...extra };
}

describe("world sizing — Hans's formula as data", () => {
  test("the 1,000-player row: (1000 × 1.5 + 300) × 9 = 16,200 sections", () => {
    expect(SIZE.sections).toBe(16_200);
    // √16,200 ≈ 127.3 sections ≈ 127 miles across (his working track)
    expect(SIZE.side).toBe(128);
    expect(SIZE.cells).toBe(16_384);
    expect(SIZE.acrossMiles).toBe(128);
  });

  test("the formula scales with the inputs — nothing is hardcoded", () => {
    const small = worldSizeFor({ capacity: 100, siteSections: 0, wildSections: 0 });
    expect(small.sections).toBe(1350);
    expect(small.side).toBe(37);
  });
});

describe("section geometry", () => {
  test("a section is the surveyor's mile: 1,609.34 m; the diagonal is 2,276 m", () => {
    expect(SECTION_M).toBe(1609.34);
    expect(SECTION_DIAGONAL_M).toBe(2276);
    expect(sectionDistanceM({ col: 0, row: 0 }, { col: 1, row: 0 })).toBeCloseTo(1609.34, 2);
    expect(sectionDistanceM({ col: 0, row: 0 }, { col: 1, row: 1 })).toBeCloseTo(2276, 0);
  });

  test("centre ↔ position round-trips", () => {
    for (const s of [{ col: 0, row: 0 }, { col: 64, row: 64 }, { col: 127, row: 3 }]) {
      expect(sectionOfPosition(sectionCentre(s, SIZE), SIZE)).toEqual(s);
    }
  });

  test("diagonals count (Q2A): a diagonal neighbour is ring distance 1 and adjacent", () => {
    const a = { col: 10, row: 10 };
    expect(sectionRingDistance(a, { col: 11, row: 11 })).toBe(1);
    expect(sectionsAdjacent(a, { col: 11, row: 11 })).toBe(true);
    expect(sectionsAdjacent(a, { col: 11, row: 10 })).toBe(true);
    expect(sectionsAdjacent(a, { col: 12, row: 10 })).toBe(false);
    expect(sectionsAdjacent(a, a)).toBe(false);
  });
});

describe("occupancy — the judge's hard refusal", () => {
  test("an occupied section refuses and names the holder", () => {
    const held = colonyAtSection([colony("Nadia", 5, 5)], { col: 5, row: 5 });
    expect(held?.ownerName).toBe("Nadia");
    const v = judgePlacement(SIZE, [colony("Nadia", 5, 5)], { col: 5, row: 5 }, "me");
    expect(v.ok).toBe(false);
    expect(v.error ?? "").toMatch(/Nadia already holds/);
  });

  test("the placer never collides with itself (relocation reads)", () => {
    const v = judgePlacement(SIZE, [colony("me", 5, 5)], { col: 5, row: 5 }, "me");
    expect(v.ok).toBe(true);
  });

  test("there is NO outside the world — an address wraps (the wrap, Nov 10 2026)", () => {
    // Was: "outside the world refuses — the edge is a refusal". The
    // owner's wrap ruling killed the edge: col −1 resolves AROUND the
    // torus to the last column and is judged there.
    const v = judgePlacement(SIZE, [], { col: -1, row: 0 }, "me");
    expect(v.ok).toBe(true);
    // …and if the wrapped-to section is HELD, occupancy still refuses.
    const held = judgePlacement(SIZE, [colony("Nadia", SIZE.side - 1, 0)], { col: -1, row: 0 }, "me");
    expect(held.ok).toBe(false);
    expect(held.error ?? "").toMatch(/Nadia already holds/);
    // Adjacent to a stranger is LEGAL — the hive stands on it (Q1).
    const adj = judgePlacement(SIZE, [colony("Nadia", 5, 5)], { col: 6, row: 6 }, "me");
    expect(adj.ok).toBe(true);
    // Adjacent ACROSS THE SEAM is legal too — and warns by wrapped
    // distance when the neighbour's Trebuchets bear (1 section away
    // the short way, not side−1 the long way).
    const seam = judgePlacement(
      SIZE,
      [{ ...colony("Nadia", 0, 5), trebuchets: 1 }],
      { col: SIZE.side - 1, row: 5 },
      "me",
    );
    expect(seam.ok).toBe(true);
    expect(seam.warnings.length).toBe(1);
    expect(seam.warnings[0]).toMatch(/1,609 m/);
  });

  test("occupancyBySection maps holders, first holder wins", () => {
    const map = occupancyBySection([colony("A", 1, 1), colony("B", 1, 1), colony("C", 2, 2)]);
    expect(map.get(sectionId({ col: 1, row: 1 }))?.id).toBe("A");
    expect(map.size).toBe(2);
  });
});

describe("the Q1 clearance judge — inside / outside 4,828 m of a Trebuchet", () => {
  const armed = colony("Gunner", 20, 20, { trebuchets: 2 });

  test("2 sections away (3,219 m) stands INSIDE the reach", () => {
    const threats = trebuchetThreatsAt([armed], { col: 22, row: 20 });
    expect(threats.length).toBe(1);
    expect(threats[0].distanceM).toBeCloseTo(2 * SECTION_M, 1);
    expect(hasTrebuchetClearance([armed], { col: 22, row: 20 })).toBe(false);
  });

  test("3 sections away (4,828.02 m) stands OUTSIDE — just past the reach", () => {
    expect(3 * SECTION_M).toBeGreaterThan(TREBUCHET_REACH_M);
    expect(trebuchetThreatsAt([armed], { col: 23, row: 20 })).toEqual([]);
    expect(hasTrebuchetClearance([armed], { col: 23, row: 20 })).toBe(true);
  });

  test("an unarmed colony threatens nothing; allies and own guns never threaten", () => {
    expect(trebuchetThreatsAt([colony("Peaceful", 20, 20)], { col: 21, row: 20 })).toEqual([]);
    expect(
      trebuchetThreatsAt([colony("Ally", 20, 20, { trebuchets: 3, allied: true })], { col: 21, row: 20 }),
    ).toEqual([]);
    expect(
      trebuchetThreatsAt([colony("Me", 20, 20, { trebuchets: 3, own: true })], { col: 21, row: 20 }),
    ).toEqual([]);
  });

  test("inside a stranger's reach WARNS but never refuses (Q1 is freedom)", () => {
    const v = judgePlacement(SIZE, [armed], { col: 21, row: 21 }, "me");
    expect(v.ok).toBe(true);
    expect(v.warnings.length).toBe(1);
    expect(v.warnings[0]).toMatch(/Gunner's Trebuchet reach/);
    expect(v.warnings[0]).toMatch(/still yours to take/);
  });
});

describe("free ground — the founding floor, listed", () => {
  test("freeGroundNear returns unoccupied, fully-clear sections first", () => {
    const colonies = [colony("Gunner", 20, 20, { trebuchets: 1 }), colony("Squatter", 24, 20)];
    const free = freeGroundNear(SIZE, colonies, { col: 20, row: 24 }, 6);
    expect(free.length).toBe(6);
    for (const s of free) {
      expect(colonyAtSection(colonies, s)).toBeNull();
      expect(hasTrebuchetClearance(colonies, s)).toBe(true);
    }
  });
});
