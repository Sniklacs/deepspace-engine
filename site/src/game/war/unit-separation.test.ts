// unit-separation.test.ts — the arena spacing law (owner Nov 24 2026):
// no two figures on the same ground, at construction or in the fight.
import { describe, expect, test } from "bun:test";
import {
  MIN_UNIT_SEPARATION,
  minPairDistance,
  relaxSeparation,
  separateLiveUnits,
  standsOnField,
  type SepPoint,
} from "./unit-separation";
import { buildDemoScene, sceneFromBattle } from "./battle-scene-model";
import type { Battle } from "./war-types";

const EPS = 0.002;

/** Floor/ceiling assertions (this repo's typecheck config types
 *  bun:test's Matchers without the OrEqual comparators — booleans). */
const atLeast = (actual: number, floor: number) => expect(actual >= floor).toBe(true);
const atMost = (actual: number, ceil: number) => expect(actual <= ceil).toBe(true);

describe("relaxSeparation", () => {
  test("a fully stacked blob spreads to the separation law", () => {
    const pts: SepPoint[] = Array.from({ length: 20 }, () => ({ x: 0.75, y: 0.9 }));
    relaxSeparation(pts);
    atLeast(minPairDistance(pts), MIN_UNIT_SEPARATION - EPS);
  });

  test("deterministic: the same input lays out the same field", () => {
    const mk = (): SepPoint[] =>
      Array.from({ length: 14 }, (_, i) => ({ x: 0.5 + (i % 4) * 0.01, y: 0.8 + (i % 3) * 0.01 }));
    const a = mk();
    const b = mk();
    relaxSeparation(a);
    relaxSeparation(b);
    expect(a).toEqual(b);
  });

  test("points already standing clear are not moved", () => {
    const pts: SepPoint[] = [
      { x: 0.3, y: 0.3 },
      { x: 0.9, y: 0.9 },
      { x: 0.3, y: 0.9 },
    ];
    const before = pts.map((p) => ({ ...p }));
    relaxSeparation(pts);
    expect(pts).toEqual(before);
  });

  test("the clamp keeps pushed points inside the world", () => {
    const pts: SepPoint[] = Array.from({ length: 12 }, () => ({ x: 0.07, y: 0.07 }));
    const clamp = (p: SepPoint) => {
      p.x = Math.max(0.06, Math.min(1.44, p.x));
      p.y = Math.max(0.06, Math.min(1.44, p.y));
    };
    relaxSeparation(pts, MIN_UNIT_SEPARATION, 64, clamp);
    for (const p of pts) {
      atLeast(p.x, 0.06);
      atMost(p.x, 1.44);
      atLeast(p.y, 0.06);
      atMost(p.y, 1.44);
    }
    atLeast(minPairDistance(pts), MIN_UNIT_SEPARATION - EPS);
  });
});

describe("separateLiveUnits", () => {
  const unit = (id: number, state: string, x = 0.75, y = 0.9) => ({ id, state, x, y });

  test("only standing figures are separated — staging, descending and dead are left alone", () => {
    expect(standsOnField({ state: "holding" })).toBe(true);
    expect(standsOnField({ state: "engaged" })).toBe(true);
    expect(standsOnField({ state: "advancing" })).toBe(true);
    expect(standsOnField({ state: "withdrawing" })).toBe(true);
    expect(standsOnField({ state: "staging" })).toBe(false);
    expect(standsOnField({ state: "descending" })).toBe(false);
    expect(standsOnField({ state: "dead" })).toBe(false);

    const units = [
      unit(1, "holding"),
      unit(2, "holding"),
      unit(3, "staging"),
      unit(4, "dead"),
    ];
    separateLiveUnits(units);
    // the two standing figures no longer share the ground…
    atLeast(Math.hypot(units[0].x - units[1].x, units[0].y - units[1].y), MIN_UNIT_SEPARATION - EPS);
    // …and the ones the law doesn't own never moved
    expect(units[2]).toEqual({ id: 3, state: "staging", x: 0.75, y: 0.9 });
    expect(units[3]).toEqual({ id: 4, state: "dead", x: 0.75, y: 0.9 });
  });

  test("enemy figures count too — a face-to-face pair is still two figures", () => {
    const units = [unit(1, "engaged", 0.7, 0.7), unit(2, "engaged", 0.71, 0.7)];
    separateLiveUnits(units);
    atLeast(Math.hypot(units[0].x - units[1].x, units[0].y - units[1].y), MIN_UNIT_SEPARATION - EPS);
  });
});

describe("scene construction spreads the muster (buildUnits)", () => {
  test("demo scene: fighting stands are separated per side, across squads", () => {
    const scene = buildDemoScene(1_700_000_000_000);
    for (const side of ["attacker", "defender"] as const) {
      const stands = scene.units
        .filter((u) => u.side === side)
        .map((u) => ({ x: u.tx, y: u.ty }));
      atLeast(minPairDistance(stands), MIN_UNIT_SEPARATION - EPS);
    }
  });

  test("demo scene: each entry wave's muster starts are separated", () => {
    const scene = buildDemoScene(1_700_000_000_000);
    const waves = new Map<string, SepPoint[]>();
    for (const u of scene.units) {
      const key = `${u.side}:${u.vector}`;
      const arr = waves.get(key) ?? [];
      arr.push({ x: u.x, y: u.y });
      waves.set(key, arr);
    }
    for (const [, pts] of waves) {
      if (pts.length < 2) continue;
      atLeast(minPairDistance(pts), MIN_UNIT_SEPARATION - EPS);
    }
  });

  test("a live battle's scene is spread the same way, and stays deterministic", () => {
    const battle = {
      id: "b-spacing-1",
      zoneId: "z1",
      zoneName: "Spacing Flats",
      attacker: { colonyId: "c1", colonyName: "Ashen", troops: 900 },
      defender: { colonyId: "c2", colonyName: "Chorus", troops: 800 },
      startedAt: 1_700_000_000_000,
    } as unknown as Battle;
    const a = sceneFromBattle(battle);
    const b = sceneFromBattle(battle);
    expect(a.units.map((u) => [u.tx, u.ty])).toEqual(b.units.map((u) => [u.tx, u.ty]));
    const stands = a.units.filter((u) => u.side === "attacker").map((u) => ({ x: u.tx, y: u.ty }));
    atLeast(minPairDistance(stands), MIN_UNIT_SEPARATION - EPS);
  });
});
