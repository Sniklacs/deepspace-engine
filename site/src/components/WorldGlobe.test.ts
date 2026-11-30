// Tests for the snap-to-site focus math (components/WorldGlobe.tsx) —
// owner 2026-10-04: tapping an incoming raid's location eases the globe to
// center the raided site. The easing itself runs in the canvas frame loop;
// these tests cover the pure kernel: spin/tilt targeting + shortest-path
// deltas. Run: bun test site/src/components/WorldGlobe.test.ts
import { describe, expect, test } from "bun:test";
import { ARENA_MARKER_SIZE, DISC_BACKING_BUCKET, DISC_BACKING_CAP, discBackingFor, discCacheKeyFor, discPoseQuantumDeg, discQuantizedPose, focusViewTarget, shortestSpinDelta, TILE_DETAIL_SCALE, TILE_GROUND_SCALE, tileLevelForScale } from "./WorldGlobe";
import { projectGlobe } from "../game/globe-layers";

describe("focusViewTarget", () => {
  test("centers the target: projection lands dead-center on screen", () => {
    const cases: [number, number][] = [
      [10, 40],
      [-25, -120],
      [50, 179],
      [0, 0],
      [-50, 90],
      [14, -73.5],
    ];
    for (const [lat, lon] of cases) {
      const { spin, tilt } = focusViewTarget(lat, lon);
      const p = projectGlobe(lat, lon, spin, tilt);
      expect(p.visible).toBe(true);
      expect(Math.abs(p.x)).toBeLessThan(1e-9);
      expect(Math.abs(p.y)).toBeLessThan(1e-9);
      expect(p.z).toBeGreaterThan(0.99);
    }
  });

  test("spin is normalized to [0, 360)", () => {
    expect(focusViewTarget(0, -50).spin).toBe(50);
    expect(focusViewTarget(0, 370).spin).toBe(350);
    expect(focusViewTarget(0, 180).spin).toBe(180);
    for (const lon of [-180, -0.5, 0, 45, 179.9, 360, 725]) {
      const s = focusViewTarget(10, lon).spin;
      expect(s >= 0 && s < 360).toBe(true);
    }
  });

  test("tilt clamps to the globe's drag range", () => {
    expect(focusViewTarget(80, 0).tilt).toBe(55);
    expect(focusViewTarget(-80, 0).tilt).toBe(-55);
    expect(focusViewTarget(20, 0).tilt).toBe(20);
  });
});

describe("shortestSpinDelta", () => {
  test("takes the short way around the meridian", () => {
    expect(shortestSpinDelta(350, 10)).toBe(20);
    expect(shortestSpinDelta(10, 350)).toBe(-20);
    expect(shortestSpinDelta(0, 90)).toBe(90);
    expect(shortestSpinDelta(90, 0)).toBe(-90);
  });

  test("result stays within [-180, 180]", () => {
    const pairs: [number, number][] = [
      [0, 180],
      [720, -540],
      [123.4, 456.7],
      [-45, -45],
    ];
    for (const [from, to] of pairs) {
      const d = shortestSpinDelta(from, to);
      expect(d >= -180 && d <= 180).toBe(true);
    }
  });

  test("same angle gives zero", () => {
    expect(shortestSpinDelta(42, 42)).toBe(0);
    expect(shortestSpinDelta(10, 370)).toBe(0);
  });
});

describe("WS-A ARENA_MARKER_SIZE", () => {
  test("stadium renders ~2-3x the dot-icon size (reads at small size)", () => {
    const DOT_ICON_PX = 20;
    expect(ARENA_MARKER_SIZE.normal >= 2 * DOT_ICON_PX).toBe(true);
    expect(ARENA_MARKER_SIZE.normal <= 3 * DOT_ICON_PX).toBe(true);
    expect(ARENA_MARKER_SIZE.selected).toBeGreaterThan(ARENA_MARKER_SIZE.normal);
  });
});

describe("discBackingFor (Oct 13 2026 freeze fix)", () => {
  test("small discs pass through at bucket granularity", () => {
    expect(discBackingFor(100)).toBe(DISC_BACKING_BUCKET);
    expect(discBackingFor(587)).toBe(640);
    expect(discBackingFor(640)).toBe(640);
    expect(discBackingFor(641)).toBe(768);
  });

  test("tablet deep-zoom diameters are capped, not proportional", () => {
    // 734px-wide tablet at deep zoom asks for a ~3500px disc; the old
    // code allocated exactly that, per frame, and the renderer died.
    expect(discBackingFor(3524)).toBe(DISC_BACKING_CAP);
    expect(discBackingFor(100000)).toBe(DISC_BACKING_CAP);
  });

  test("a full zoom sweep crosses few backing sizes (no per-frame realloc)", () => {
    const sizes = new Set<number>();
    for (let d = 64; d <= 3600; d += 7) sizes.add(discBackingFor(d));
    expect(sizes.size <= DISC_BACKING_CAP / DISC_BACKING_BUCKET).toBe(true);
  });

  test("backing is never smaller than a bucket and always finite", () => {
    for (const d of [0, 1, 2, 127, 128, 129, 2048, 2049]) {
      const b = discBackingFor(d);
      expect(Number.isFinite(b)).toBe(true);
      expect(b >= DISC_BACKING_BUCKET).toBe(true);
      expect(b <= DISC_BACKING_CAP).toBe(true);
    }
  });
});

describe("disc cache pose quantum (Oct 24 2026 paint diet)", () => {
  test("one quantum of spin moves the limb by under a CSS pixel", () => {
    for (const R of [80, 156, 320, 720]) {
      const arcPx = (discPoseQuantumDeg(R) * Math.PI) / 180 * R;
      expect(arcPx <= 0.76).toBe(true);
      expect(arcPx > 0).toBe(true);
    }
  });

  test("quantum is clamped at both ends", () => {
    expect(discPoseQuantumDeg(100000)).toBe(0.05);
    expect(discPoseQuantumDeg(1)).toBe(0.5);
    expect(discPoseQuantumDeg(156) > 0.2).toBe(true);
    expect(discPoseQuantumDeg(156) < 0.35).toBe(true);
  });

  test("quantized pose stays within half a quantum of the live pose", () => {
    const R = 156;
    const q = discPoseQuantumDeg(R);
    for (const spin of [0, 24, 24.1, 179.9, 359.9]) {
      const qp = discQuantizedPose(spin, 14, R);
      expect(Math.abs(qp.spin - spin) <= q / 2 + 1e-9).toBe(true);
    }
  });

  test("cache key is stable inside a cell and changes across cells", () => {
    const R = 156;
    const q = discPoseQuantumDeg(R);
    // Offset from the cell CENTER (the quantized pose), not an arbitrary
    // pose — a pose near a cell edge legitimately flips cells sooner.
    const c = discQuantizedPose(24, 14, R);
    const a = discCacheKeyFor(3, 384, c.spin, c.tilt, R);
    expect(discCacheKeyFor(3, 384, c.spin + q * 0.4, c.tilt, R)).toBe(a);
    expect(discCacheKeyFor(3, 384, c.spin - q * 0.4, c.tilt, R)).toBe(a);
    expect(discCacheKeyFor(3, 384, c.spin + q * 1.6, c.tilt, R) === a).toBe(false);
    expect(discCacheKeyFor(3, 384, c.spin, c.tilt + q * 1.6, R) === a).toBe(false);
  });

  test("cache key changes with texture serial and backing size", () => {
    const a = discCacheKeyFor(3, 384, 24, 14, 156);
    expect(discCacheKeyFor(4, 384, 24, 14, 156) === a).toBe(false);
    expect(discCacheKeyFor(3, 512, 24, 14, 156) === a).toBe(false);
  });

  test("quantized pose and cache key agree on the cell", () => {
    const R = 200;
    const qp = discQuantizedPose(33.3, -10.2, R);
    expect(discCacheKeyFor(1, 512, qp.spin, qp.tilt, R)).toBe(discCacheKeyFor(1, 512, 33.3, -10.2, R));
  });
});

describe("tileLevelForScale (Oct 13 2026 blur fix — L2 ground LOD)", () => {
  test("rises through the bands at their edges", () => {
    expect(tileLevelForScale(0, 1)).toBe(0);
    expect(tileLevelForScale(0, TILE_DETAIL_SCALE)).toBe(1);
    expect(tileLevelForScale(1, TILE_GROUND_SCALE)).toBe(2);
  });

  test("a dive from orbit to ground settles at L2 in one call", () => {
    expect(tileLevelForScale(0, 24)).toBe(2);
    expect(tileLevelForScale(0, TILE_GROUND_SCALE + 0.01)).toBe(2);
  });

  test("hysteresis: a level is exited only 10% below its entry edge", () => {
    // Hovering just under the L2 edge keeps L2 (12.6 = 14 × 0.9)…
    expect(tileLevelForScale(2, TILE_GROUND_SCALE * 0.95)).toBe(2);
    expect(tileLevelForScale(2, TILE_GROUND_SCALE * 0.89)).toBe(1);
    // …and just under the L1 edge keeps L1 (5.4 = 6 × 0.9).
    expect(tileLevelForScale(1, TILE_DETAIL_SCALE * 0.95)).toBe(1);
    expect(tileLevelForScale(1, TILE_DETAIL_SCALE * 0.89)).toBe(0);
    // But the same scales do NOT enter the level from below.
    expect(tileLevelForScale(1, TILE_GROUND_SCALE * 0.95)).toBe(1);
    expect(tileLevelForScale(0, TILE_DETAIL_SCALE * 0.95)).toBe(0);
  });

  test("zooming far out cascades down in one call", () => {
    expect(tileLevelForScale(2, 3)).toBe(0);
    expect(tileLevelForScale(2, 5.39)).toBe(0);
    expect(tileLevelForScale(2, 5.41)).toBe(1);
  });

  test("out-of-range previous levels are clamped", () => {
    expect(tileLevelForScale(99, 1)).toBe(0);
    expect(tileLevelForScale(-3, 24)).toBe(2);
  });
});
