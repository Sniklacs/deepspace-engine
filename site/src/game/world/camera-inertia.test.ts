import { describe, expect, test } from "bun:test";
import {
  INERTIA_DAMPING_PER_S,
  INERTIA_MAX_DEG_S,
  INERTIA_STOP_DEG_S,
  inertiaActive,
  seedInertia,
  stepInertia,
  type InertiaState,
} from "./camera-inertia";

/** Run a glide to rest at a fixed step size; returns total travel + steps. */
function glideToRest(start: InertiaState, dt: number): { dSpin: number; dTilt: number; steps: number } {
  let s = start;
  let dSpin = 0;
  let dTilt = 0;
  let steps = 0;
  while (inertiaActive(s) && steps < 100000) {
    const step = stepInertia(s, dt);
    dSpin += step.dSpin;
    dTilt += step.dTilt;
    s = step.next;
    steps++;
    if (!step.active) break;
  }
  return { dSpin, dTilt, steps };
}

describe("seedInertia", () => {
  test("clamps to the flick ceiling — gesture noise is not intent", () => {
    const s = seedInertia(5000, -5000);
    expect(s.velSpin).toBe(INERTIA_MAX_DEG_S);
    expect(s.velTilt).toBe(-INERTIA_MAX_DEG_S);
  });
  test("non-finite velocity seeds rest", () => {
    expect(seedInertia(NaN, Infinity)).toEqual({ velSpin: 0, velTilt: 0 });
  });
});

describe("stepInertia — frame-rate independence", () => {
  test("the same glide travels the same distance at 30, 60 and 120 Hz", () => {
    const start = seedInertia(360, 90);
    const at30 = glideToRest(start, 1 / 30);
    const at60 = glideToRest(start, 1 / 60);
    const at120 = glideToRest(start, 1 / 120);
    expect(at60.dSpin).toBeCloseTo(at30.dSpin, 0);
    expect(at120.dSpin).toBeCloseTo(at60.dSpin, 0);
    expect(at120.dTilt).toBeCloseTo(at30.dTilt, 0);
    // Sanity: a 360 °/s flick travels on the order of v/k ≈ 97°.
    expect(at60.dSpin).toBeGreaterThan(80);
    expect(at60.dSpin).toBeLessThan(100);
  });

  test("two half-steps land on the same pose as one full step", () => {
    const start = seedInertia(500, -200);
    const whole = stepInertia(start, 0.1);
    const half1 = stepInertia(start, 0.05);
    const half2 = stepInertia(half1.next, 0.05);
    expect(half1.dSpin + half2.dSpin).toBeCloseTo(whole.dSpin, 10);
    expect(half1.dTilt + half2.dTilt).toBeCloseTo(whole.dTilt, 10);
    expect(half2.next.velSpin).toBeCloseTo(whole.next.velSpin, 10);
  });

  test("velocity decays by the shipped feel: 0.94 per 1/60 s", () => {
    const start = seedInertia(600, 0);
    const step = stepInertia(start, 1 / 60);
    expect(step.next.velSpin).toBeCloseTo(600 * 0.94, 6);
    expect(INERTIA_DAMPING_PER_S).toBeCloseTo(3.713, 2);
  });
});

describe("stepInertia — settling", () => {
  test("the glide ends below the stop threshold and snaps to rest", () => {
    const start = seedInertia(3, 0);
    const step = stepInertia(start, 0.5);
    expect(step.active).toBe(false);
    expect(step.next).toEqual({ velSpin: 0, velTilt: 0 });
  });

  test("a resting state never moves, whatever dt says", () => {
    const rest = { velSpin: 0, velTilt: 0 };
    expect(stepInertia(rest, 0.016).dSpin).toBe(0);
    expect(stepInertia(seedInertia(300, 0), 0).dSpin).toBe(0);
    expect(stepInertia(seedInertia(300, 0), NaN).dSpin).toBe(0);
    expect(INERTIA_STOP_DEG_S).toBe(2);
  });
});
