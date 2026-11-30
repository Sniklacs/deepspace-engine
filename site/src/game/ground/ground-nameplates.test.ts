import { describe, expect, test } from "bun:test";
import {
  plateSpecs, layoutPlates, plateHeightPx,
  ALLY_FADE_END_M, ENEMY_ALPHA_FLOOR,
  type PlateCandidate,
} from "./ground-nameplates";
import { SIGHT_RANGE_M } from "./ground-party";

const cand = (over: Partial<PlateCandidate>): PlateCandidate => ({
  key: "k", text: "X", tone: "ally", dist: 10, ...over,
});

describe("nameplate gates (the owner's who's-who doctrine)", () => {
  test("the hero's plate always shows at full strength, any distance", () => {
    const s = plateSpecs([cand({ tone: "hero", text: "Ohya", dist: 400 })]);
    expect(s).toHaveLength(1);
    expect(s[0].alpha).toBe(1);
    expect(s[0].text).toBe("Ohya");
  });

  test("his squads show at fighting range and fade out with distance", () => {
    expect(plateSpecs([cand({ dist: 12 })])[0].alpha).toBe(1);
    const mid = plateSpecs([cand({ dist: 55 })])[0];
    expect(mid.alpha).toBeGreaterThan(0);
    expect(mid.alpha).toBeLessThan(1);
    expect(plateSpecs([cand({ dist: ALLY_FADE_END_M + 5 })])).toHaveLength(0);
  });

  test("an enemy beyond sight with no engagement wears NO plate (no X-ray names)", () => {
    expect(plateSpecs([cand({ tone: "enemy", dist: SIGHT_RANGE_M + 10 })])).toHaveLength(0);
    expect(plateSpecs([cand({ tone: "enemy", dist: SIGHT_RANGE_M + 10, engaged: false })])).toHaveLength(0);
  });

  test("an enemy inside sight range is named, fading to a floor at the edge", () => {
    expect(plateSpecs([cand({ tone: "enemy", dist: 20 })])[0].alpha).toBe(1);
    const edge = plateSpecs([cand({ tone: "enemy", dist: SIGHT_RANGE_M })])[0];
    expect(edge.alpha).toBeCloseTo(ENEMY_ALPHA_FLOOR, 5);
  });

  test("an ENGAGED enemy is named at full strength even past sight range", () => {
    const s = plateSpecs([cand({ tone: "enemy", dist: SIGHT_RANGE_M + 25, engaged: true })]);
    expect(s).toHaveLength(1);
    expect(s[0].alpha).toBe(1);
  });

  test("dead/dropped candidates never resurrect: empty in, empty out", () => {
    expect(plateSpecs([])).toEqual([]);
  });
});

describe("nameplate layout (never soup)", () => {
  const box = (key: string, cx: number, bottom: number) => ({ key, cx, bottom, w: 80, h: plateHeightPx("ally") });

  test("a lone plate sits centered over its head", () => {
    const [p] = layoutPlates([box("a", 200, 300)], 760);
    expect(p.x).toBe(160);
    expect(p.y).toBe(300 - plateHeightPx("ally"));
  });

  test("stacked plates lift UP in priority order, never overlap", () => {
    const ps = layoutPlates([box("hero", 200, 300), box("sq", 205, 302), box("en", 198, 298)], 760);
    expect(ps).toHaveLength(3);
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlap).toBe(false);
      }
    }
    // priority: the first plate keeps its ground; later ones climb
    expect(ps[0].y).toBe(300 - plateHeightPx("ally"));
    expect(ps[1].y).toBeLessThan(ps[0].y);
    expect(ps[2].y).toBeLessThan(ps[1].y);
  });

  test("side-by-side plates at the same height do not lift", () => {
    const ps = layoutPlates([box("a", 100, 300), box("b", 400, 300)], 760);
    expect(ps[0].y).toBe(ps[1].y);
  });

  test("plates clamp inside the view edges", () => {
    const [l] = layoutPlates([box("l", 4, 300)], 760);
    expect(l.x).toBe(2);
    const [r] = layoutPlates([box("r", 758, 300)], 760);
    expect(r.x + r.w).toBe(758);
  });
});
