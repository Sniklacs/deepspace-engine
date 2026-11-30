// ground-height.test.ts — the hill the satellite draws is the hill under
// your boots. Pins: the satellite's seed law reproduced exactly, the height
// function deterministic, hill centers carrying their peaks (and true local
// maxima where no bigger neighbor's skirt intervenes), the sampler agreeing
// with the exact truth it renders.
import { describe, expect, test } from "bun:test";
import {
  GROUND_HILL_COUNT,
  beachheadHills,
  createHeightSampler,
  groundHeightAt,
  groundHeightFn,
} from "./ground-height";
import { FIELD_D, FIELD_W, hash01, normToMeters } from "./ground-model";

describe("the satellite contract", () => {
  test("hill placement mirrors beachhead-satellite's fieldBake law, roll for roll", () => {
    // Independent recomputation from the satellite's own formulas
    // (beachhead-satellite.ts: hx/hy/hr from satHash01 — the same FNV-1a
    // %10000 hash ground-model exports as hash01), read into ground meters
    // through the tile's normToMeters. If either side drifts, this fails.
    for (const id of ["bh-test", "bh-1", "bh-27"]) {
      const hills = beachheadHills(id);
      expect(hills.length).toBe(GROUND_HILL_COUNT);
      hills.forEach((hill, k) => {
        const hx = 0.08 + 0.84 * hash01(`${id}:hill:${k}:x`);
        const hy = 0.48 + 0.44 * hash01(`${id}:hill:${k}:y`);
        const hr = 0.07 + 0.06 * hash01(`${id}:hill:${k}:r`);
        const c = normToMeters(hx, hy);
        expect(hill.cx).toBeCloseTo(c.x, 9);
        expect(hill.cz).toBeCloseTo(c.z, 9);
        expect(hill.rx).toBeCloseTo(hr * FIELD_W, 9);
        expect(hill.rz).toBeCloseTo(hr * FIELD_D, 9);
        expect(hill.peak).toBeGreaterThan(4.499);
        expect(hill.peak).toBeLessThan(11.5);
      });
    }
  });

  test("deterministic: same id, same ground, every call, every device", () => {
    const fn = groundHeightFn("bh-test");
    for (const [x, z] of [[0, 0], [-60.5, 78], [123.4, -56.7], [259, 159]] as const) {
      expect(groundHeightAt("bh-test", x, z)).toBe(groundHeightAt("bh-test", x, z));
      expect(fn(x, z)).toBe(groundHeightAt("bh-test", x, z));
    }
    // A different beachhead is different ground.
    expect(groundHeightAt("bh-2", 10, 10)).not.toBe(groundHeightAt("bh-test", 10, 10));
  });

  test("every hill center carries its own peak (undulation can only shade it ±0.75)", () => {
    for (const id of ["bh-test", "bh-1", "bh-2", "bh-27", "bh-104"]) {
      for (const hill of beachheadHills(id)) {
        const h = groundHeightAt(id, hill.cx, hill.cz);
        // Own bump contributes exactly `peak` at d=0; other hills only add;
        // undulation is bounded by ±0.75.
        expect(h).toBeGreaterThan(hill.peak - 0.752);
      }
    }
  });

  test("hill centers are local maxima where the hills stand apart (bh-test)", () => {
    // bh-test's five hills do not overlap (verified margins ≥ 0.5 m), so
    // each center must beat every point on its half-radius ellipse — the
    // summit you see shaded from orbit is a summit under your boots.
    const id = "bh-test";
    for (const hill of beachheadHills(id)) {
      const hc = groundHeightAt(id, hill.cx, hill.cz);
      for (let a = 0; a < 8; a++) {
        const th = (a / 8) * Math.PI * 2;
        const px = hill.cx + Math.cos(th) * 0.5 * hill.rx;
        const pz = hill.cz + Math.sin(th) * 0.5 * hill.rz;
        expect(groundHeightAt(id, px, pz)).toBeLessThan(hc);
      }
    }
  });

  test("relief stays in the fought-over band: rises a man can crest, not mountains", () => {
    let max = -Infinity;
    let min = Infinity;
    for (let x = -260; x <= 260; x += 10) {
      for (let z = -160; z <= 160; z += 10) {
        const h = groundHeightAt("bh-test", x, z);
        if (h > max) max = h;
        if (h < min) min = h;
      }
    }
    expect(max).toBeGreaterThan(3);
    expect(max).toBeLessThan(13);
    expect(min).toBeGreaterThan(-1.0);
  });
});

describe("the sampler (the render's read of the same truth)", () => {
  test("agrees with the exact function to interpolation error", () => {
    const sampler = createHeightSampler("bh-test");
    let worst = 0;
    for (let x = -255; x <= 255; x += 7.3) {
      for (let z = -155; z <= 155; z += 6.1) {
        worst = Math.max(worst, Math.abs(sampler.at(x, z) - groundHeightAt("bh-test", x, z)));
      }
    }
    expect(worst).toBeLessThan(0.35);
  });

  test("shade answers slopes: the sunny side of a hill differs from the dark side", () => {
    const sampler = createHeightSampler("bh-test");
    const hill = beachheadHills("bh-test")[2];
    const nw = sampler.shade(hill.cx - hill.rx * 0.45, hill.cz - hill.rz * 0.45);
    const se = sampler.shade(hill.cx + hill.rx * 0.45, hill.cz + hill.rz * 0.45);
    expect(nw).not.toBeCloseTo(se, 3);
  });
});
