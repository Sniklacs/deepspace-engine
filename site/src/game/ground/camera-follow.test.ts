import { describe, expect, test } from "bun:test";
import {
  FOLLOW_SETTLE_RAD,
  FOLLOW_TAU_MS,
  createFollowState,
  stepCameraFollow,
  type FollowState,
} from "./camera-follow";

// THE CAMERA-FOLLOW LAW's pins (owner ruling, Nov 21 2026): the
// camera turns WITH the machine — eased, continuous, and
// integral-preserving: total delivered always equals total turned,
// the delivery never steps (no single frame hands over the whole
// turn), never snaps, wraps clean, and stands down off the seats.

const DT = 1000 / 60;

/** Drive a scripted heading path; returns the per-frame deliveries. */
function drive(st: FollowState, headings: number[], dtMs = DT): number[] {
  return headings.map((heading) => stepCameraFollow(st, { seated: true, heading, dtMs }));
}

describe("camera follow — the chase", () => {
  test("standing down on foot: no delivery, state cleared", () => {
    const st = createFollowState();
    drive(st, [0, 0.5, 1.0]);
    expect(st.prevHeading).toBe(1.0);
    const d = stepCameraFollow(st, { seated: false, heading: 2.0, dtMs: DT });
    expect(d).toBe(0);
    expect(st.prevHeading).toBeNull();
    expect(st.residual).toBe(0);
  });

  test("the first seated frame adopts the heading silently", () => {
    const st = createFollowState();
    const d = stepCameraFollow(st, { seated: true, heading: 2.4, dtMs: DT });
    expect(d).toBe(0);
    expect(st.prevHeading).toBe(2.4);
    expect(st.residual).toBe(0);
  });

  test("a still heading delivers nothing", () => {
    const st = createFollowState();
    const out = drive(st, [1, 1, 1, 1, 1]);
    expect(out.every((d) => d === 0)).toBe(true);
  });

  test("integral-preserving: a hard 90° turn is delivered whole, in the end", () => {
    const st = createFollowState();
    // Board at 0, then the heading steps 90° in one frame (the
    // harshest corner there is) and holds.
    const headings = [0, ...Array(240).fill(Math.PI / 2)];
    const out = drive(st, headings);
    const total = out.reduce((a, b) => a + b, 0);
    expect(Math.abs(total - Math.PI / 2)).toBeLessThan(1e-9);
    expect(st.residual).toBe(0);
  });

  test("eased, never a snap: the corner's first frame delivers only its share", () => {
    const st = createFollowState();
    const out = drive(st, [0, Math.PI / 2, Math.PI / 2, Math.PI / 2]);
    const k = 1 - Math.exp(-DT / FOLLOW_TAU_MS);
    expect(out[1]).toBeCloseTo((Math.PI / 2) * k, 10);
    expect(out[1]).toBeLessThan(Math.PI / 4);
    // …and the delivery decays smoothly, each frame less than the last.
    expect(out[2]).toBeLessThan(out[1]);
    expect(out[3]).toBeLessThan(out[2]);
    expect(out[2]).toBeGreaterThan(0);
  });

  test("no stepped plateaus: a sustained turn delivers every single frame", () => {
    const st = createFollowState();
    // Turn at the buggy's full rate (1.35 rad/s) for a second.
    const headings = Array.from({ length: 61 }, (_, i) => (i * 1.35) / 60);
    const out = drive(st, headings);
    for (let i = 1; i < out.length; i++) expect(out[i]).toBeGreaterThan(0);
    // The chase lags by about rate × τ while the turn runs…
    const delivered = out.reduce((a, b) => a + b, 0);
    const turnedTotal = headings[headings.length - 1];
    const lag = turnedTotal - delivered;
    expect(lag).toBeGreaterThan(0.05);
    expect(lag).toBeLessThan(0.3);
    // …and settles fully home once the turn stops.
    const settle = drive(st, Array(240).fill(turnedTotal));
    const settled = delivered + settle.reduce((a, b) => a + b, 0);
    expect(Math.abs(settled - turnedTotal)).toBeLessThan(1e-9);
  });

  test("frame-rate independent: 30 fps and 120 fps land the same total", () => {
    const path = (fps: number) => {
      const st = createFollowState();
      const frames = Math.round(fps * 0.5);
      let total = 0;
      for (let i = 0; i <= frames; i++) {
        total += stepCameraFollow(st, { seated: true, heading: (i / frames) * 1.2, dtMs: 1000 / fps });
      }
      // Let both settle.
      for (let i = 0; i < fps * 2; i++) {
        total += stepCameraFollow(st, { seated: true, heading: 1.2, dtMs: 1000 / fps });
      }
      return total;
    };
    expect(Math.abs(path(30) - 1.2)).toBeLessThan(1e-9);
    expect(Math.abs(path(120) - 1.2)).toBeLessThan(1e-9);
  });

  test("wraps clean: a turn across the ±π seam delivers the short way", () => {
    const st = createFollowState();
    const out = drive(st, [3.1, -3.1, -3.1]);
    const turned = 2 * Math.PI - 6.2; // +0.0832 the short way round
    expect(out[1]).toBeGreaterThan(0);
    expect(out[1]).toBeLessThan(turned);
    const rest = drive(st, Array(240).fill(-3.1));
    const total = out.reduce((a, b) => a + b, 0) + rest.reduce((a, b) => a + b, 0);
    expect(Math.abs(total - turned)).toBeLessThan(1e-9);
  });

  test("a reversal banks back: turn out, turn home, net zero", () => {
    const st = createFollowState();
    const out = drive(st, [0, 0.4, 0.8, 0.4, 0, 0, 0]);
    const settle = drive(st, Array(240).fill(0));
    const total = out.reduce((a, b) => a + b, 0) + settle.reduce((a, b) => a + b, 0);
    expect(Math.abs(total)).toBeLessThan(1e-9);
    expect(st.residual).toBe(0);
  });

  test("the settle hands the last rest over whole", () => {
    const st = createFollowState();
    drive(st, [0, FOLLOW_SETTLE_RAD / 2]);
    expect(st.residual).toBe(0);
  });

  test("dt of zero banks the turn but delivers nothing yet", () => {
    const st = createFollowState();
    drive(st, [0]);
    const d = stepCameraFollow(st, { seated: true, heading: 0.5, dtMs: 0 });
    expect(d).toBe(0);
    expect(st.residual).toBeCloseTo(0.5, 10);
  });
});
