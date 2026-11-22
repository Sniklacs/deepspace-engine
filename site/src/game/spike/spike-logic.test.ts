// spike-logic.test.ts — THE 3D SPIKE'S CONTROL LAWS (Nov 22 2026).
//
// Pins for the pure half of the spike: Hans's wheel (drag turns it,
// ±120° of travel, the angle IS the steering), the standing fire law
// (tap fires, hold fires, double-tap inside 500 ms toggles auto), the
// drive step (80 mph base buggy, steering that bends with speed), the
// fps ledger's arithmetic, and the renderer's pixel discipline — the
// cap that keeps a cheap phone out of the 1.4M freeze.
import { describe, expect, test } from "bun:test";
import {
  BUGGY_TOP_SPEED_MS,
  DOUBLE_TAP_MS,
  FireControl,
  FpsLedger,
  PIXEL_RATIO_CAP,
  TOTAL_PIXEL_CAP,
  WHEEL_MAX_RAD,
  cappedPixelRatio,
  newDriveState,
  pointerAngle,
  speedKph,
  stepDrive,
  wheelAngleFromDrag,
  wheelAngleFromSlide,
  wheelToSteer,
} from "./spike-logic";

describe("the wheel", () => {
  test("a circular drag turns the wheel by the pointer's own arc", () => {
    const start = pointerAngle(100, 100, 100, 40); // pointer above center
    const now = pointerAngle(100, 100, 160, 100); // pointer right of center
    const angle = wheelAngleFromDrag(start, now, 0);
    expect(angle).toBeCloseTo(Math.PI / 2, 5);
  });

  test("the wheel clamps at ±120° of travel, Hans's pencil", () => {
    expect(wheelAngleFromDrag(0, 3.0, 0)).toBe(WHEEL_MAX_RAD);
    expect(wheelAngleFromDrag(0, -3.0, 0)).toBe(-WHEEL_MAX_RAD);
    expect(wheelAngleFromSlide(0, 10000)).toBe(WHEEL_MAX_RAD);
  });

  test("crossing the ±π seam mid-drag never snaps the wheel", () => {
    const a = wheelAngleFromDrag(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
    expect(a).toBeCloseTo(0.7, 5);
  });

  test("wheel angle maps to a steering factor in -1..1", () => {
    expect(wheelToSteer(WHEEL_MAX_RAD)).toBe(1);
    expect(wheelToSteer(-WHEEL_MAX_RAD)).toBe(-1);
    expect(wheelToSteer(0)).toBe(0);
  });
});

describe("the fire law", () => {
  test("tap fires; release stops", () => {
    const f = new FireControl();
    f.press(1000);
    expect(f.firing).toBe(true);
    f.release(1100);
    expect(f.firing).toBe(false);
    expect(f.auto).toBe(false);
  });

  test("hold fires the whole hold", () => {
    const f = new FireControl();
    f.press(0);
    expect(f.firing).toBe(true);
    f.release(5000);
    expect(f.firing).toBe(false);
  });

  test("a double-tap inside 500 ms latches auto; auto fires unheld", () => {
    const f = new FireControl();
    f.press(1000);
    f.release(1080);
    f.press(1000 + DOUBLE_TAP_MS - 100);
    expect(f.auto).toBe(true);
    f.release(1300);
    expect(f.firing).toBe(true); // auto carries it, finger off
  });

  test("a second double-tap stops auto", () => {
    const f = new FireControl();
    f.press(0); f.release(60);
    f.press(200); f.release(260); // auto on
    expect(f.auto).toBe(true);
    f.press(2000); f.release(2060);
    f.press(2200); // second double-tap
    expect(f.auto).toBe(false);
    f.release(2260);
    expect(f.firing).toBe(false);
  });

  test("two presses farther apart than 500 ms are NOT a double-tap", () => {
    const f = new FireControl();
    f.press(0); f.release(60);
    f.press(DOUBLE_TAP_MS + 400);
    expect(f.auto).toBe(false);
  });
});

describe("the drive step", () => {
  test("full throttle drives toward the 80 mph base and never past it", () => {
    let s = newDriveState();
    for (let i = 0; i < 60 * 20; i++) s = stepDrive(s, { throttle: 1, brake: 0, steer: 0 }, 1 / 60);
    expect(s.speed).toBeGreaterThan(BUGGY_TOP_SPEED_MS * 0.9);
    expect(s.speed <= BUGGY_TOP_SPEED_MS).toBe(true);
    expect(speedKph(s)).toBeGreaterThan(115); // ~129 kph at 80 mph
    expect(s.z).toBeLessThan(-500); // she actually went somewhere (north)
  });

  test("a parked buggy does not pivot on its wheel", () => {
    const s0 = newDriveState();
    const s1 = stepDrive(s0, { throttle: 0, brake: 0, steer: 1 }, 1 / 60);
    expect(s1.heading).toBe(0);
  });

  test("at speed the wheel bends the heading", () => {
    let s = newDriveState();
    for (let i = 0; i < 60 * 5; i++) s = stepDrive(s, { throttle: 1, brake: 0, steer: 0 }, 1 / 60);
    const before = s.heading;
    for (let i = 0; i < 60; i++) s = stepDrive(s, { throttle: 1, brake: 0, steer: 1 }, 1 / 60);
    expect(s.heading).toBeGreaterThan(before + 0.3);
  });

  test("brake stops her; brake at a standstill reverses, gently", () => {
    let s = newDriveState();
    for (let i = 0; i < 60 * 5; i++) s = stepDrive(s, { throttle: 1, brake: 0, steer: 0 }, 1 / 60);
    for (let i = 0; i < 60 * 5; i++) s = stepDrive(s, { throttle: 0, brake: 1, steer: 0 }, 1 / 60);
    expect(s.speed).toBeLessThan(0);
    expect(Math.abs(s.speed) <= 6).toBe(true);
  });

  test("an empty tank does not pull", () => {
    const s0 = { ...newDriveState(), fuel: 0 };
    const s1 = stepDrive(s0, { throttle: 1, brake: 0, steer: 0 }, 1);
    expect(s1.speed).toBe(0);
  });
});

describe("the fps ledger", () => {
  test("steady 60 fps reads as 60 with a clean p95", () => {
    const l = new FpsLedger();
    for (let i = 0; i < 600; i++) l.push(1000 / 60);
    const sum = l.summary();
    expect(sum.fpsAvg).toBeCloseTo(60, 0);
    expect(sum.frameP95Ms).toBeCloseTo(1000 / 60, 1);
    expect(sum.hitchesOver250Ms).toBe(0);
    expect(sum.frames).toBe(600);
  });

  test("hitches are counted at both thresholds", () => {
    const l = new FpsLedger();
    for (let i = 0; i < 100; i++) l.push(16);
    l.push(300);
    l.push(1500);
    const sum = l.summary();
    expect(sum.hitchesOver250Ms).toBe(2);
    expect(sum.hitchesOver1000Ms).toBe(1);
    expect(sum.frameMaxMs).toBe(1500);
  });
});

describe("the pixel discipline", () => {
  test("the ratio never exceeds Hans's 1.5 cap", () => {
    const r = cappedPixelRatio(3, 360, 780);
    expect(r.ratio <= PIXEL_RATIO_CAP).toBe(true);
  });

  test("the total-pixel cap bites on a big CSS canvas", () => {
    // House glass geometry: 720x1640 CSS — uncapped at 1.5 that is
    // 2.66M backing pixels, deep in freeze country. The cap must bite.
    const r = cappedPixelRatio(2.6, 720, 1640);
    expect(r.backingPixels <= TOTAL_PIXEL_CAP + 2000).toBe(true);
    expect(r.ratio).toBeLessThan(1.5);
  });

  test("a small CSS canvas keeps the full capped ratio", () => {
    // The moto's true geometry: ~277x630 CSS at DPR 2.6.
    const r = cappedPixelRatio(2.6, 277, 630);
    expect(r.ratio).toBe(PIXEL_RATIO_CAP);
    expect(r.backingPixels).toBe(416 * 945);
  });
});
