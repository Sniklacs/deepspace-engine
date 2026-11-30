// world-wrap.test.ts — THE WORLD WRAPS + THE MOVE WINDOW (owner
// rulings, Nov 10 2026, grading the founding/hive screen on his
// device):
//   · "I don't want a boundary. I want to wrap, world wrap… you don't
//     take the size, put it by the hourly time and make it wrap."
//   · "We have to give them 7 days or maybe a first move of 48 hours
//     moving to a hive… they touch down anywhere in that square 11…
//     and then they can go anywhere else."
// The pins: wrapped distances pick the short way BOTH directions;
// seam-adjacent hive geometry + Trebuchet clearance read across the
// seam; the placement judge has no edge refusal left; the first move
// is free inside its window (and the day-6 interaction seam); the
// grace is 7 days; after the window the standing 7A price + cooldown
// rule unchanged; the founding door stands from colony truth.
import { describe, expect, test } from "bun:test";
import {
  SECTION_M,
  WORKING_TRACK_INPUTS,
  judgePlacement,
  sectionDistanceM,
  sectionRingDistance,
  sectionsAdjacent,
  trebuchetThreatsAt,
  worldPeriodM,
  worldRimBounds,
  worldSizeFor,
  wrapCoord,
  wrapSection,
  wrappedDeltaM,
  type PlacedColony,
} from "./world-grid";
import {
  FIRST_MOVE_WINDOW_MS,
  FOUNDING_GRACE_MS,
  HIVE_MOVE_COOLDOWN_MS,
  HIVE_MOVE_SUPPLIES_FLAT,
  applyFoundingPlacement,
  applyHiveMove,
  firstMoveFreeUntil,
  foundingPlacementAvailable,
  foundingStepStands,
  hiveMoveCost,
  validateHiveMove,
} from "./hive-relocation";
import { sectionCentre } from "./world-grid";
import { emptyWorldMap } from "./worldmap";
import type { GameState } from "./types";

const DAY = 24 * 3600_000;
const NOW = 1_700_000_000_000;
const SIZE = worldSizeFor(WORKING_TRACK_INPUTS); // side 128

function colony(id: string, col: number, row: number, extra: Partial<PlacedColony> = {}): PlacedColony {
  return { id, ownerName: id, section: { col, row }, trebuchets: 0, ...extra };
}

function stateAt(createdAgoMs: number, supplies = 100_000, gas = 5_000): GameState {
  return {
    gameId: "colony-wrap",
    playerName: "Wrap Founder",
    createdAt: NOW - createdAgoMs,
    resources: { supplies, gas },
    worldMap: emptyWorldMap(NOW),
  } as unknown as GameState;
}

describe("the wrap — distances pick the short way, both directions", () => {
  test("the period is the world's own size: 128 sections ≈ 206 km", () => {
    expect(worldPeriodM(SIZE)).toBe(128 * SECTION_M);
    expect(worldPeriodM(SIZE)).toBeGreaterThan(205_000);
    expect(worldPeriodM(SIZE)).toBeLessThan(207_000);
  });

  test("section distance across the seam is 1 section — from both sides", () => {
    const a = { col: 0, row: 64 };
    const b = { col: 127, row: 64 };
    expect(sectionDistanceM(a, b)).toBeCloseTo(SECTION_M, 6);
    expect(sectionDistanceM(b, a)).toBeCloseTo(SECTION_M, 6);
    // The long way is dead: opposite sides of the world are HALF a
    // world apart (64 sections), never 127.
    expect(sectionDistanceM(a, { col: 64, row: 64 })).toBeCloseTo(64 * SECTION_M, 4);
    // Rows wrap too.
    expect(sectionDistanceM({ col: 5, row: 0 }, { col: 5, row: 127 })).toBeCloseTo(SECTION_M, 6);
  });

  test("wrappedDeltaM: the short signed way, either direction", () => {
    const p = worldPeriodM(SIZE);
    expect(wrappedDeltaM(0, p - 10, p)).toBe(-10);
    expect(wrappedDeltaM(p - 10, 0, p)).toBe(10);
    expect(wrappedDeltaM(0, 100, p)).toBe(100);
    expect(Math.abs(wrappedDeltaM(0, p / 2, p))).toBe(p / 2);
  });

  test("wrapCoord + wrapSection resolve around, never refuse", () => {
    const b = worldRimBounds({ col: 0, row: 0 }, worldSizeFor({ capacity: 1, siteSections: 0, wildSections: 0 }));
    expect(wrapCoord(b.maxX + 5, b.minX, b.maxX)).toBeCloseTo(b.minX + 5, 6);
    expect(wrapCoord(b.minX - 5, b.minX, b.maxX)).toBeCloseTo(b.maxX - 5, 6);
    expect(wrapCoord(12, b.minX, b.maxX)).toBe(12); // in-range: bit-exact
    expect(wrapSection({ col: -1, row: 128 }, SIZE)).toEqual({ col: 127, row: 0 });
    expect(wrapSection({ col: 130, row: -3 }, SIZE)).toEqual({ col: 2, row: 125 });
  });

  test("relocation pricing reads the wrapped distance (the hourly time)", () => {
    const cost = hiveMoveCost(sectionCentre({ col: 0, row: 64 }, SIZE), sectionCentre({ col: 127, row: 64 }, SIZE));
    expect(cost.distanceSections).toBeCloseTo(1, 6);
    expect(cost.fuel).toBe(1);
  });
});

describe("the wrap — seam-adjacent hive geometry", () => {
  test("diagonals across the seam count (Q2A, extended around the world)", () => {
    expect(sectionRingDistance({ col: 0, row: 0 }, { col: 127, row: 127 })).toBe(1);
    expect(sectionsAdjacent({ col: 0, row: 5 }, { col: 127, row: 5 })).toBe(true);
    expect(sectionsAdjacent({ col: 0, row: 5 }, { col: 126, row: 5 })).toBe(false);
  });

  test("Trebuchet clearance reads across the seam — the founding guarantee holds there", () => {
    const gun = colony("Nadia", 0, 5, { trebuchets: 1 });
    // Standing on the last column, 1 section the short way from a
    // Trebuchet on the first column: inside its reach, warned.
    const threats = trebuchetThreatsAt([gun], { col: 127, row: 5 });
    expect(threats.length).toBe(1);
    expect(threats[0].distanceM).toBeCloseTo(SECTION_M, 4);
    // Three sections the short way (col 125): outside the 4,828 m.
    expect(trebuchetThreatsAt([gun], { col: 125, row: 5 }).length).toBe(0);
    // …and 2 sections (col 126, 3,219 m) still threatens.
    expect(trebuchetThreatsAt([gun], { col: 126, row: 5 }).length).toBe(1);
  });

  test("the placement judge's ONLY refusal left is occupancy", () => {
    // A candidate past the old edge wraps and is judged where it lands.
    const ok = judgePlacement(SIZE, [], { col: 129, row: 5 }, "me");
    expect(ok.ok).toBe(true);
    const held = judgePlacement(SIZE, [colony("Nadia", 1, 5)], { col: 129, row: 5 }, "me");
    expect(held.ok).toBe(false);
    expect(held.error ?? "").toMatch(/Nadia already holds/);
  });
});

describe("the move window — 7 days to place, a free first move inside 48 hours", () => {
  test("the grace is 7 days: open at day 6, closed at day 8", () => {
    expect(FOUNDING_GRACE_MS).toBe(7 * DAY);
    expect(foundingPlacementAvailable(stateAt(6 * DAY), NOW)).toBe(true);
    expect(foundingPlacementAvailable(stateAt(8 * DAY), NOW)).toBe(false);
  });

  test("the first move inside 48 h of founding is FREE — no kit, no fuel, no cooldown after", () => {
    const s = stateAt(1 * DAY);
    expect(firstMoveFreeUntil(s)).toBe((s.createdAt ?? 0) + FIRST_MOVE_WINDOW_MS);
    const dest = sectionCentre({ col: 40, row: 40 }, SIZE);
    const v = validateHiveMove(s, dest, NOW);
    expect(v.ok).toBe(true);
    expect(v.freeFirstMove).toBe(true);
    expect(v.cost?.supplies).toBe(0);
    expect(v.cost?.fuel).toBe(0);
    applyHiveMove(s, v.cost!, dest, NOW, SIZE, { freeFirstMove: v.freeFirstMove });
    // Nothing was charged, no cooldown started, the move stands spent.
    expect(s.resources.supplies).toBe(100_000);
    expect(s.resources.gas).toBe(5_000);
    expect(s.worldMap!.lastHiveMoveAt).toBeUndefined();
    expect(s.worldMap!.firstMoveUsedAt).toBe(NOW);
    expect(firstMoveFreeUntil(s)).toBeNull();
  });

  test("a penniless founder can still take the free first move (affordability never speaks)", () => {
    const s = stateAt(2 * 3600_000, 0, 0); // 2 h in, broke
    const v = validateHiveMove(s, sectionCentre({ col: 40, row: 40 }, SIZE), NOW);
    expect(v.ok).toBe(true);
    expect(v.freeFirstMove).toBe(true);
  });

  test("after the window the standing 7A price rules — 500 supplies + fuel, 7-day cooldown", () => {
    const s = stateAt(3 * DAY); // 48 h gone, grace still open
    expect(firstMoveFreeUntil(s)).toBe((s.createdAt ?? 0) + FIRST_MOVE_WINDOW_MS); // deadline stands in the past
    const dest = sectionCentre({ col: 40, row: 40 }, SIZE);
    const v = validateHiveMove(s, dest, NOW);
    expect(v.ok).toBe(true);
    expect(v.freeFirstMove).toBeUndefined();
    expect(v.cost?.supplies).toBe(HIVE_MOVE_SUPPLIES_FLAT);
    expect(v.cost?.fuel).toBeGreaterThan(0);
    applyHiveMove(s, v.cost!, dest, NOW);
    expect(s.resources.supplies).toBe(100_000 - HIVE_MOVE_SUPPLIES_FLAT);
    expect(s.worldMap!.lastHiveMoveAt).toBe(NOW);
    expect(HIVE_MOVE_COOLDOWN_MS).toBe(7 * DAY);
    // …and the cooldown blocks the next move, as before.
    const v2 = validateHiveMove(s, sectionCentre({ col: 41, row: 41 }, SIZE), NOW + 1000);
    expect(v2.ok).toBe(false);
    expect(v2.error ?? "").toMatch(/recharging/);
  });

  test("THE INTERACTION SEAM: placed at day 6, the free move lives until day 7 — not day 8", () => {
    // The most generous reading that keeps both numbers true: the
    // 48 h runs from the placement, capped by the 7-day window.
    const s = stateAt(6 * DAY);
    applyFoundingPlacement(s, sectionCentre({ col: 30, row: 30 }, SIZE), NOW);
    const until = firstMoveFreeUntil(s);
    expect(until).toBe((s.createdAt ?? 0) + 7 * DAY);
    // Free at day 6.5…
    const v = validateHiveMove(s, sectionCentre({ col: 40, row: 40 }, SIZE), NOW + DAY / 2);
    expect(v.ok).toBe(true);
    expect(v.freeFirstMove).toBe(true);
    // …priced at day 7.5 (grace and window both closed for free moves).
    const s2 = stateAt(6 * DAY);
    applyFoundingPlacement(s2, sectionCentre({ col: 30, row: 30 }, SIZE), NOW);
    const v2 = validateHiveMove(s2, sectionCentre({ col: 40, row: 40 }, SIZE), NOW + 1.5 * DAY);
    expect(v2.ok).toBe(true);
    expect(v2.freeFirstMove).toBeUndefined();
    expect(v2.cost?.supplies).toBe(HIVE_MOVE_SUPPLIES_FLAT);
  });

  test("the founding door stands from colony truth — and settling closes it for good", () => {
    const s = stateAt(1 * DAY);
    const none = new Set<string>();
    expect(foundingStepStands(s, NOW, none)).toBe(true);
    // Settled (device-remembered): the door never re-asks.
    expect(foundingStepStands(s, NOW, new Set(["colony-wrap"]))).toBe(false);
    // Placed: availability itself ends the door.
    applyFoundingPlacement(s, sectionCentre({ col: 30, row: 30 }, SIZE), NOW);
    expect(foundingStepStands(s, NOW, none)).toBe(false);
    // Past the window: no door, and nobody is yanked — the derived
    // ground stands.
    expect(foundingStepStands(stateAt(9 * DAY), NOW, none)).toBe(false);
  });
});
