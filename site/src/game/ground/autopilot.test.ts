// autopilot.test.ts — the waypoint autopilot judges (FREE-TRAVEL LAW,
// Nov 20 2026): the inputs a machine gives herself toward a mark must
// be the inputs a player's hands would give — steering that converges
// on the mark, pace priced by the distance left, and an honest stop.
import { describe, expect, test } from "bun:test";
import {
  AP_BUGGY_STOP_M,
  AP_CRUISE_ALT_M,
  apDelta,
  buggyAutopilotDrive,
  shipAutopilotDrive,
  wrapPi,
} from "./autopilot";
import { createBuggy, stepBuggy } from "./vehicles";
import { createShip, stepShip, takeOff } from "./ship-flight";

describe("apDelta / wrapPi", () => {
  test("desired heading faces the mark (ground frame: atan2(dx, dz))", () => {
    const d = apDelta({ x: 0, z: 0 }, { x: 0, z: 50 });
    expect(d.distM).toBe(50);
    expect(d.desired).toBeCloseTo(0, 6);
    const e = apDelta({ x: 0, z: 0 }, { x: 50, z: 0 });
    expect(e.desired).toBeCloseTo(Math.PI / 2, 6);
  });
  test("wrapPi folds to [-π, π]", () => {
    expect(wrapPi(0.3)).toBeCloseTo(0.3, 6);
    expect(wrapPi(Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2, 6);
    expect(wrapPi(-Math.PI * 1.5)).toBeCloseTo(Math.PI / 2, 6);
  });
});

describe("buggyAutopilotDrive", () => {
  test("dead ahead and far: full throttle, no steer", () => {
    const r = buggyAutopilotDrive({ x: 0, z: 0, heading: 0 }, { x: 0, z: 100 });
    expect(r.throttle).toBe(1);
    expect(r.steer).toBeCloseTo(0, 6);
    expect(r.arrived).toBe(false);
  });
  test("mark to the right steers right (positive err → positive steer)", () => {
    const r = buggyAutopilotDrive({ x: 0, z: 0, heading: 0 }, { x: 60, z: 0 });
    expect(r.steer).toBeGreaterThan(0.9);
  });
  test("inside the stop radius she has arrived and cuts the throttle", () => {
    const r = buggyAutopilotDrive({ x: 0, z: 0, heading: 0 }, { x: 2, z: 2 });
    expect(r.arrived).toBe(true);
    expect(r.throttle).toBe(0);
    expect(AP_BUGGY_STOP_M).toBeGreaterThan(Math.hypot(2, 2));
  });
  test("a driven buggy converges on the mark and stops there", () => {
    const b = createBuggy(0, 0, 0);
    const target = { x: 90, z: 130 };
    let arrived = false;
    for (let i = 0; i < 60 * 45 && !arrived; i++) {
      const inp = buggyAutopilotDrive(b, target);
      if (inp.arrived) { arrived = true; break; }
      stepBuggy(b, { throttle: inp.throttle, steer: inp.steer }, 1 / 30, []);
    }
    expect(arrived).toBe(true);
    expect(Math.hypot(b.x - target.x, b.z - target.z)).toBeLessThan(AP_BUGGY_STOP_M + 0.02);
  });
  test("a mark dead astern still gets reached (the wide honest turn)", () => {
    const b = createBuggy(0, 0, 0);
    const target = { x: 0, z: -120 };
    let arrived = false;
    for (let i = 0; i < 60 * 60 && !arrived; i++) {
      const inp = buggyAutopilotDrive(b, target);
      if (inp.arrived) { arrived = true; break; }
      stepBuggy(b, { throttle: inp.throttle, steer: inp.steer }, 1 / 30, []);
    }
    expect(arrived).toBe(true);
  });
});

describe("shipAutopilotDrive", () => {
  test("far out she climbs toward cruise and rolls toward the mark", () => {
    const r = shipAutopilotDrive({ x: 0, z: 0, heading: 0, altitudeM: 0 }, { x: 300, z: 300 });
    expect(r.phase).toBe("climb");
    expect(r.pitch).toBeGreaterThan(0.5);
    expect(r.roll).toBeGreaterThan(0);
    expect(r.throttle).toBe(1);
  });
  test("inside the arrival radius the phase is arrived, inputs zeroed", () => {
    const r = shipAutopilotDrive({ x: 0, z: 0, heading: 0, altitudeM: 60 }, { x: 10, z: 10 });
    expect(r.phase).toBe("arrived");
    expect(r.throttle).toBe(0);
  });
  test("a flown ship under autopilot reaches the mark's sky", () => {
    const s = createShip(0, 0, 0, "pilot");
    expect(takeOff(s).ok).toBe(true);
    const target = { x: 260, z: 180 };
    let phase = "";
    for (let i = 0; i < 60 * 90; i++) {
      const inp = shipAutopilotDrive(s, target);
      phase = inp.phase;
      if (inp.phase === "arrived") break;
      stepShip(s, { throttle: inp.throttle, pitch: inp.pitch, roll: inp.roll }, 1 / 30, { level: 1, handling: 1, gunnery: 1, speed: 1 });
    }
    expect(phase).toBe("arrived");
    expect(Math.hypot(s.x - target.x, s.z - target.z)).toBeLessThan(25.6);
    expect(s.altitudeM).toBeGreaterThan(0); // she arrives airborne, the landing is the view's verb
    expect(AP_CRUISE_ALT_M).toBe(60);
  });
});
