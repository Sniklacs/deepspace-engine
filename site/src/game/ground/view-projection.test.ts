// view-projection.test.ts — THE POV PULL-BACK pinned as math
// (owner ruling, Nov 9 2026): the default framing renders the world
// at 0.5× its former apparent size; the band's top is the old
// framing, so pushing in still reaches it.
import { describe, expect, test } from "bun:test";
import {
  BASE_FOV,
  VIEW_SCALE_DEFAULT,
  VIEW_SCALE_MAX,
  VIEW_SCALE_MIN,
  apparentHeightPx,
  clampViewScale,
  projectionScale,
  viewFov,
} from "./view-projection";

describe("THE VIEW SCALE (owner ruling, Nov 9 2026)", () => {
  test("the default is point five — his words, as a constant", () => {
    expect(VIEW_SCALE_DEFAULT).toBe(0.5);
  });

  test("the band: default at the pulled-back end, old framing at the top", () => {
    expect(VIEW_SCALE_MIN).toBe(VIEW_SCALE_DEFAULT);
    expect(VIEW_SCALE_MAX).toBe(1);
    expect(BASE_FOV).toBe(1.25); // the shipped ≈72° framing
  });

  test("at scale 1.0 the FOV is exactly the base framing", () => {
    expect(viewFov(1)).toBeCloseTo(BASE_FOV, 10);
  });

  test("pulling back widens the FOV (≈110.6° at the 0.5 default)", () => {
    const fov = viewFov(VIEW_SCALE_DEFAULT);
    expect(fov).toBeGreaterThan(BASE_FOV);
    expect((fov * 180) / Math.PI).toBeCloseTo(110.6, 0);
  });

  test("an object at distance D renders at 0.5× its former height at the default", () => {
    // The hero (1.92 m) at 10 m on the owner's phone-class buffer,
    // and a turret at 60 m on a small buffer — the ratio is the law,
    // independent of object, distance and buffer width.
    for (const [h, d, w] of [
      [1.92, 10, 1082],
      [5.6, 60, 536],
      [12, 120, 800],
    ] as const) {
      const before = apparentHeightPx(h, d, w, 1);
      const after = apparentHeightPx(h, d, w, VIEW_SCALE_DEFAULT);
      expect(after / before).toBeCloseTo(0.5, 6);
      expect(after).toBeLessThan(before);
    }
  });

  test("zoom-in still reaches the old close framing (the band's top is the old proj)", () => {
    const W = 1082;
    const oldProj = W / 2 / Math.tan(BASE_FOV / 2);
    expect(projectionScale(W, VIEW_SCALE_MAX)).toBeCloseTo(oldProj, 6);
    expect(apparentHeightPx(1.92, 10, W, VIEW_SCALE_MAX)).toBeCloseTo((1.92 * oldProj) / 10, 4);
  });

  test("the default proj is exactly half the old proj", () => {
    const W = 1082;
    expect(projectionScale(W, VIEW_SCALE_DEFAULT) / projectionScale(W, 1)).toBeCloseTo(0.5, 10);
  });

  test("scales outside the band clamp — nothing renders wider or closer than the band", () => {
    expect(clampViewScale(2)).toBe(VIEW_SCALE_MAX);
    expect(clampViewScale(0.1)).toBe(VIEW_SCALE_MIN);
    expect(clampViewScale(Number.NaN)).toBe(VIEW_SCALE_DEFAULT);
    expect(viewFov(2)).toBeCloseTo(viewFov(VIEW_SCALE_MAX), 10);
    expect(viewFov(0.1)).toBeCloseTo(viewFov(VIEW_SCALE_MIN), 10);
  });
});
