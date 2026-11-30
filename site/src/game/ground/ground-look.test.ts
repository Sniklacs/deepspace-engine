import { describe, expect, test } from "bun:test";
import {
  AIM_FRICTION_IN,
  AIM_FRICTION_MARGIN_PX,
  AIM_FRICTION_NEAR,
  LOOK_ACCEL_FULL,
  LOOK_ACCEL_KNEE,
  LOOK_ACCEL_MAX,
  PITCH_LIMIT,
  clampPitch,
  createLookState,
  lookAccelMultiplier,
  pushLookDelta,
  stepLook,
} from "./ground-look";

describe("lookAccelMultiplier (Slice 4 curve)", () => {
  test("slow hands get exactly the proven rate", () => {
    expect(lookAccelMultiplier(0)).toBe(1);
    expect(lookAccelMultiplier(0.1)).toBe(1);
    expect(lookAccelMultiplier(LOOK_ACCEL_KNEE)).toBe(1);
  });
  test("a hard swipe tops out at the max multiplier", () => {
    expect(lookAccelMultiplier(LOOK_ACCEL_FULL)).toBe(LOOK_ACCEL_MAX);
    expect(lookAccelMultiplier(9)).toBe(LOOK_ACCEL_MAX);
  });
  test("the ramp between is monotone", () => {
    const mid = lookAccelMultiplier((LOOK_ACCEL_KNEE + LOOK_ACCEL_FULL) / 2);
    expect(mid).toBeGreaterThan(1);
    expect(mid).toBeLessThan(LOOK_ACCEL_MAX);
    expect(lookAccelMultiplier(0.8)).toBeLessThan(lookAccelMultiplier(1.1));
  });
  test("a 180° turn at full swipe speed costs about one screen width", () => {
    const px = Math.PI / (0.0043 * lookAccelMultiplier(2));
    expect(px).toBeGreaterThan(280);
    expect(px).toBeLessThan(390);
  });
});

describe("the look pipeline", () => {
  test("micro-nudges earn no multiplier and land whole", () => {
    const st = createLookState();
    // nine 2px nudges, 60ms apart — the audit's micro-aim pattern
    for (let i = 0; i < 9; i++) pushLookDelta(st, 2, 0, i * 60);
    let total = 0;
    for (let i = 0; i < 40; i++) total += stepLook(st, 16.7).dx;
    expect(total).toBeCloseTo(18, 6);
    expect(st.rx).toBeCloseTo(0, 6);
  });
  test("a fast swipe is multiplied — more rotation than pixels pushed", () => {
    const st = createLookState();
    // 70px every 30ms ≈ 2.3 px/ms — a hard swipe
    for (let i = 0; i < 5; i++) pushLookDelta(st, 70, 0, i * 30);
    let total = 0;
    for (let i = 0; i < 60; i++) total += stepLook(st, 16.7).dx;
    expect(total).toBeGreaterThan(350 * 1.8);
    expect(total).toBeLessThan(350 * LOOK_ACCEL_MAX + 0.001);
  });
  test("the drain is integral-preserving at any frame rate", () => {
    const st = createLookState();
    pushLookDelta(st, 40, -25, 0);
    let tx = 0;
    let ty = 0;
    for (let i = 0; i < 200; i++) {
      const d = stepLook(st, 33);
      tx += d.dx;
      ty += d.dy;
    }
    expect(tx).toBeCloseTo(40, 6);
    expect(ty).toBeCloseTo(-25, 6);
  });
  test("the spring settles: a settled drag's tail lands within ~90ms", () => {
    const st = createLookState();
    pushLookDelta(st, 100, 0, 0);
    let applied = 0;
    for (let i = 0; i < 6; i++) applied += stepLook(st, 16.7).dx; // ≈100ms
    expect(applied).toBeGreaterThan(95);
  });
  test("zero/negative dt applies nothing and loses nothing", () => {
    const st = createLookState();
    pushLookDelta(st, 10, 0, 0);
    expect(stepLook(st, 0)).toEqual({ dx: 0, dy: 0 });
    expect(stepLook(st, -5)).toEqual({ dx: 0, dy: 0 });
    expect(st.rx).toBeCloseTo(10, 9);
  });
});

describe("pitch + friction constants", () => {
  test("pitch clamps at ±80°, not the old ±18°", () => {
    expect(PITCH_LIMIT).toBeCloseTo(1.4, 9);
    expect(clampPitch(9)).toBe(PITCH_LIMIT);
    expect(clampPitch(-9)).toBe(-PITCH_LIMIT);
    expect(clampPitch(0.3)).toBe(0.3);
  });
  test("friction brakes, never stops, and orders in < near < 1", () => {
    expect(AIM_FRICTION_IN).toBeGreaterThan(0);
    expect(AIM_FRICTION_IN).toBeLessThan(AIM_FRICTION_NEAR);
    expect(AIM_FRICTION_NEAR).toBeLessThan(1);
    expect(AIM_FRICTION_MARGIN_PX).toBe(12);
  });
});
