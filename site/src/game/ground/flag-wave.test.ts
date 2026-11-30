// flag-wave.test.ts — the banner wave's pins (owner condition, Nov 13
// 2026: a flag that waves wrong does not ship). The wave must be:
//   · pinned at the hoist (the pole edge never moves);
//   · smooth in time (no jumps between nearby moments);
//   · travelling (the phase moves outward along the cloth);
//   · bounded (the fly end never swings past its amplitude);
//   · honest (stripes slice the painting proportionally, never stretch).
import { describe, expect, test } from "bun:test";
import { FLAG_STRIPES, FLAG_WAVE_AMP, flagEnvelope, flagStripeOffset, flagStripeSrc } from "./flag-wave";

describe("flag wave", () => {
  test("the hoist is pinned at every moment", () => {
    for (const t of [0, 0.37, 1.9, 12.75]) {
      const o = flagStripeOffset(0, t, 2.2);
      // |x| form: a signed zero from the sine is still zero motion.
      expect(Math.abs(o.sway)).toBe(0);
      expect(Math.abs(o.lift)).toBe(0);
    }
  });

  test("the envelope is a smoothstep: 0 at hoist, 1 at fly, monotonic", () => {
    expect(flagEnvelope(0)).toBe(0);
    expect(flagEnvelope(1)).toBe(1);
    let prev = -1;
    for (let u = 0; u <= 1.0001; u += 0.05) {
      const v = flagEnvelope(Math.min(1, u));
      expect(v >= prev).toBe(true);
      prev = v;
    }
  });

  test("motion is smooth in time — no teleporting stripes", () => {
    for (const u of [0.25, 0.6, 1]) {
      let prev = flagStripeOffset(u, 0, 2.2).sway;
      for (let t = 0.05; t < 3; t += 0.05) {
        const cur = flagStripeOffset(u, t, 2.2).sway;
        // 50 ms of wave travel: the fastest legal move is the fly
        // end's peak derivative (amp × width × speed ≈ 2.3 m/s), so
        // a step is bounded by ~0.115 m — continuity, never a jump.
        expect(Math.abs(cur - prev)).toBeLessThan(0.13);
        prev = cur;
      }
    }
  });

  test("the wave travels: a stripe's sway is the hoist wave, delayed by distance", () => {
    // sway(u, t) = sin(t·speed − u·4.4) · amp · width · env(u): the
    // phase at the fly end LAGS the hoist by u·4.4 rad — the ripple
    // runs outward along the cloth instead of flapping in place.
    for (const [u, t] of [[0.8, 1.234], [0.45, 3.7], [1, 0.42]] as const) {
      const expected = Math.sin(t * 5.2 - u * 4.4) * FLAG_WAVE_AMP * 2.2 * flagEnvelope(u);
      expect(flagStripeOffset(u, t, 2.2).sway).toBeCloseTo(expected, 9);
    }
  });

  test("displacement is bounded by the ruled amplitude", () => {
    for (let t = 0; t < 6; t += 0.11) {
      for (const u of [0.3, 0.7, 1]) {
        const o = flagStripeOffset(u, t, 2.2);
        expect(Math.abs(o.sway) <= FLAG_WAVE_AMP * 2.2 + 1e-9).toBe(true);
      }
    }
  });

  test("stripes slice the painting proportionally — full cover, no stretch", () => {
    const n = FLAG_STRIPES;
    const srcW = 512;
    let covered = 0;
    for (let i = 0; i < n; i++) {
      const { sx, sw } = flagStripeSrc(i, n, srcW);
      expect(sx).toBeCloseTo(i * (srcW / n), 6);
      expect(sw).toBeCloseTo(srcW / n, 6);
      covered += sw;
    }
    expect(covered).toBeCloseTo(srcW, 6);
  });
});
