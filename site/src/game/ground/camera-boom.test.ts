import { describe, expect, test } from "bun:test";
import {
  BOOM_DEFAULT_M,
  BOOM_MAX_M,
  BOOM_MIN_M,
  SNAPBACK_DELAY_MS,
  SNAPBACK_RETURN_MS,
  boomZoomAfterPinch,
  boomZoomAfterWheel,
  clampBoomZoom,
  createSnapbackState,
  stepSnapback,
  type SnapbackState,
} from "./camera-boom";

// THE CAMERA BUILD's pins (owner rulings, Nov 9 2026): the boom band
// + zoom math, and the snapback state machine — held → no return;
// released 999 ms → no return; released 1000 ms → return engages
// and lands on heading-center; fresh input inside the return
// cancels it; no snapback on foot.

const FRAME_MS = 100;

function run(st: SnapbackState, frames: number, inp: Partial<Parameters<typeof stepSnapback>[1]>) {
  let out = { yaw: inp.yaw ?? 0, pitch: inp.pitch ?? 0 };
  const { yaw: _y, pitch: _p, ...rest } = inp;
  for (let i = 0; i < frames; i++) {
    // yaw/pitch EVOLVE (each frame feeds the last frame's output
    // back, as the live pose does); the rest of inp stands fixed.
    out = stepSnapback(st, {
      seated: true,
      heading: 0,
      looking: false,
      dtMs: FRAME_MS,
      ...rest,
      yaw: out.yaw,
      pitch: out.pitch,
    });
  }
  return out;
}

describe("the boom band + zoom", () => {
  test("the band ships as ruled: 4 m in, 60 m out, 6.5 m the stand", () => {
    expect(BOOM_MIN_M).toBe(4);
    expect(BOOM_MAX_M).toBe(60);
    expect(BOOM_DEFAULT_M).toBe(6.5);
  });

  test("clamp holds the rails and heals a corrupt read to the stand", () => {
    expect(clampBoomZoom(1)).toBe(BOOM_MIN_M);
    expect(clampBoomZoom(500)).toBe(BOOM_MAX_M);
    expect(clampBoomZoom(20)).toBe(20);
    expect(clampBoomZoom(Number.NaN)).toBe(BOOM_DEFAULT_M);
  });

  test("pinch: spreading fingers push in, closing pulls back, rails hold", () => {
    expect(boomZoomAfterPinch(20, 100)).toBeCloseTo(12, 5); // spread 100px → 8 m in
    expect(boomZoomAfterPinch(20, -100)).toBeCloseTo(28, 5); // close 100px → 8 m out
    expect(boomZoomAfterPinch(BOOM_MIN_M, 10_000)).toBe(BOOM_MIN_M);
    expect(boomZoomAfterPinch(BOOM_MAX_M, -10_000)).toBe(BOOM_MAX_M);
  });

  test("wheel: down pulls back, up pushes in, rails hold", () => {
    expect(boomZoomAfterWheel(20, 100)).toBeCloseTo(21.6, 5);
    expect(boomZoomAfterWheel(20, -100)).toBeCloseTo(18.4, 5);
    expect(boomZoomAfterWheel(BOOM_MAX_M, 100)).toBe(BOOM_MAX_M);
    expect(boomZoomAfterWheel(BOOM_MIN_M, -100)).toBe(BOOM_MIN_M);
  });
});

describe("the snapback", () => {
  test("his numbers stand as named constants", () => {
    expect(SNAPBACK_DELAY_MS).toBe(1000);
    expect(SNAPBACK_RETURN_MS).toBe(200);
  });

  test("a held offset is never pulled, however long it stands", () => {
    const st = createSnapbackState();
    const out = run(st, 50, { yaw: 1.2, pitch: 0.3, looking: true });
    expect(out.yaw).toBeCloseTo(1.2, 6);
    expect(out.pitch).toBeCloseTo(0.3, 6);
    expect(st.ret).toBeNull();
  });

  test("released 999 ms → no return yet; the offset stands whole", () => {
    const st = createSnapbackState();
    // 9 frames of 100 ms + one of 99 ms = 999 ms of quiet.
    let out = run(st, 9, { yaw: 1.2, pitch: 0.3 });
    out = stepSnapback(st, { seated: true, heading: 0, yaw: out.yaw, pitch: out.pitch, looking: false, dtMs: 99 });
    expect(st.ret).toBeNull();
    expect(out.yaw).toBeCloseTo(1.2, 6);
    expect(out.pitch).toBeCloseTo(0.3, 6);
  });

  test("released 1000 ms → the return engages and lands on heading-center", () => {
    const st = createSnapbackState();
    let out = run(st, 10, { yaw: 1.2, pitch: 0.3 }); // exactly 1000 ms of quiet
    expect(st.ret).not.toBeNull();
    // The return rides SNAPBACK_RETURN_MS and lands exactly centered.
    out = run(st, 3, { yaw: out.yaw, pitch: out.pitch });
    expect(st.ret).toBeNull();
    expect(out.yaw).toBeCloseTo(0, 6);
    expect(out.pitch).toBeCloseTo(0, 6);
  });

  test("center is the machine's CURRENT heading — the return tracks her turns", () => {
    const st = createSnapbackState();
    let out = run(st, 10, { yaw: 1.2, heading: 0 });
    expect(st.ret).not.toBeNull();
    // She turns mid-return: heading 0 → 0.8. The ride lands on 0.8.
    out = run(st, 3, { yaw: out.yaw, heading: 0.8 });
    expect(out.yaw).toBeCloseTo(0.8, 6);
    expect(out.pitch).toBeCloseTo(0, 6);
  });

  test("a fresh look input inside the return cancels it where it stands", () => {
    const st = createSnapbackState();
    let out = run(st, 10, { yaw: 1.2 });
    expect(st.ret).not.toBeNull();
    out = run(st, 1, { yaw: out.yaw }); // mid-return: offset partly ridden home
    const midYaw = out.yaw;
    expect(midYaw).toBeLessThan(1.2);
    expect(midYaw).toBeGreaterThan(0);
    // The hand speaks: the return dies, the offset stands as-is.
    out = stepSnapback(st, { seated: true, heading: 0, yaw: midYaw, pitch: 0, looking: true, dtMs: FRAME_MS });
    expect(st.ret).toBeNull();
    expect(out.yaw).toBeCloseTo(midYaw, 6);
  });

  test("a wrapped offset (looked behind, past ±π) returns the short way", () => {
    const st = createSnapbackState();
    // Heading 3.0, look at -3.0: the true offset is +0.283 (wrapped).
    let out = run(st, 10, { yaw: -3.0, heading: 3.0 });
    expect(st.ret).not.toBeNull();
    expect(st.ret!.yaw0).toBeCloseTo(2 * Math.PI - 6.0, 5);
    out = run(st, 3, { yaw: out.yaw, heading: 3.0 });
    expect(out.yaw).toBeCloseTo(3.0, 6);
  });

  test("centered already → nothing is owed, no timer runs", () => {
    const st = createSnapbackState();
    const out = run(st, 30, { yaw: 0.0005, pitch: -0.0005 });
    expect(st.ret).toBeNull();
    expect(st.idleMs).toBeNull();
    expect(out.yaw).toBeCloseTo(0.0005, 6);
  });

  test("NO snapback on foot — the machine stands down and clears", () => {
    const st = createSnapbackState();
    let out = run(st, 5, { yaw: 1.2 }); // seated, timer running
    expect(st.idleMs).not.toBeNull();
    out = stepSnapback(st, { seated: false, heading: 0, yaw: out.yaw, pitch: 0.2, looking: false, dtMs: 5000 });
    expect(out.yaw).toBeCloseTo(1.2, 6);
    expect(out.pitch).toBeCloseTo(0.2, 6);
    expect(st.ret).toBeNull();
    expect(st.idleMs).toBeNull();
  });
});
