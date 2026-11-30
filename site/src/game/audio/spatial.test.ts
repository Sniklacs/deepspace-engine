// Spatial audio mapping tests — direction, the ground listener's ears,
// and the deterministic jitter stream. Pure, no audio nodes.

import { describe, expect, test } from "bun:test";
import {
  clampPan, panTopDown, panBearing, behindDull, relBearing,
  eventPan, eventBehindDull, mulberry32, jit,
  type ListenerPose,
} from "./spatial";

describe("clampPan", () => {
  test("saturates at the ears and fails broken input to center", () => {
    expect(clampPan(0.4)).toBeCloseTo(0.4, 5);
    expect(clampPan(3)).toBe(1);
    expect(clampPan(-3)).toBe(-1);
    expect(clampPan(Number.NaN)).toBe(0);
    expect(clampPan(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("panTopDown (the Helm view)", () => {
  test("center is silent-center, edges saturate", () => {
    expect(panTopDown(0, 0.5)).toBe(0);
    expect(panTopDown(0.25, 0.5)).toBeCloseTo(0.5, 5);
    expect(panTopDown(-0.25, 0.5)).toBeCloseTo(-0.5, 5);
    expect(panTopDown(2, 0.5)).toBe(1);
    expect(panTopDown(-2, 0.5)).toBe(-1);
  });
  test("a broken radius still yields a sane pan", () => {
    expect(Number.isFinite(panTopDown(0.3, 0))).toBe(true);
  });
});

describe("panBearing + behindDull (the ground view)", () => {
  test("ahead 0, right +1, left −1, behind 0 but dull", () => {
    expect(panBearing(0)).toBeCloseTo(0, 5);
    expect(panBearing(Math.PI / 2)).toBeCloseTo(1, 5);
    expect(panBearing(-Math.PI / 2)).toBeCloseTo(-1, 5);
    expect(panBearing(Math.PI)).toBeCloseTo(0, 5);
    expect(behindDull(0)).toBe(1);
    expect(behindDull(Math.PI)).toBeCloseTo(0.7, 5);
    expect(behindDull(Math.PI / 2)).toBe(1);
  });
  test("eventPan with a heading reads the hero's ears", () => {
    // Facing +x (heading 0): an event at +y (down-screen) is on the right.
    const facing: ListenerPose = { x: 0.5, y: 0.5, heading: 0 };
    expect(eventPan(0.9, 0.5, facing, 0.5)).toBeCloseTo(0, 5); // dead ahead
    expect(eventPan(0.5, 0.9, facing, 0.5)).toBeGreaterThan(0.9); // right
    expect(eventPan(0.5, 0.1, facing, 0.5)).toBeLessThan(-0.9); // left
    // Dead behind: centered pan, but the dull gives it away.
    expect(eventPan(0.1, 0.5, facing, 0.5)).toBeCloseTo(0, 5);
    expect(eventBehindDull(0.1, 0.5, facing)).toBeCloseTo(0.7, 5);
    expect(eventBehindDull(0.9, 0.5, facing)).toBe(1);
  });
  test("turning the head turns the world", () => {
    const ev = { x: 0.5, y: 0.9 };
    const south: ListenerPose = { x: 0.5, y: 0.5, heading: Math.PI / 2 };
    const north: ListenerPose = { x: 0.5, y: 0.5, heading: -Math.PI / 2 };
    // Same event: dead ahead facing it, dead behind facing away.
    expect(eventPan(ev.x, ev.y, south, 0.5)).toBeCloseTo(0, 5);
    expect(eventBehindDull(ev.x, ev.y, south)).toBe(1);
    expect(eventBehindDull(ev.x, ev.y, north)).toBeCloseTo(0.7, 5);
    expect(relBearing(ev.x, ev.y, south)).toBeCloseTo(0, 5);
  });
  test("the Helm view has no back of the head", () => {
    const helm: ListenerPose = { x: 0.5, y: 0.5 };
    expect(eventBehindDull(0.1, 0.5, helm)).toBe(1);
    expect(eventPan(0.9, 0.5, helm, 0.5)).toBeCloseTo(0.8, 5);
  });
});

describe("mulberry32 + jit", () => {
  test("same seed, same stream — variation is accountable", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 8; i++) expect(a()).toBe(b());
  });
  test("different seeds diverge; the stream stays in [0, 1)", () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    let diverged = false;
    for (let i = 0; i < 16; i++) {
      const va = a();
      const vb = b();
      expect(va >= 0).toBe(true);
      expect(va).toBeLessThan(1);
      if (va !== vb) diverged = true;
    }
    expect(diverged).toBe(true);
  });
  test("jit stays inside its spread and centers on the middle draw", () => {
    const mid = mulberry32(7);
    // burn to a mid-stream value near 0.5 by construction: use a rigged rng
    expect(jit(() => 0.5, 100, 0.2)).toBeCloseTo(100, 5);
    expect(jit(() => 0, 100, 0.2)).toBeCloseTo(80, 5);
    expect(jit(() => 1, 100, 0.2)).toBeCloseTo(120, 5);
    expect(typeof mid()).toBe("number");
  });
});
