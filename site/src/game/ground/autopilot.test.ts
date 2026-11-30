// autopilot.test.ts — the waypoint autopilot judges (FREE-TRAVEL LAW,
// Nov 20 2026): the inputs a machine gives herself toward a mark must
// be the inputs a player's hands would give — steering that converges
// on the mark, pace priced by the distance left, and an honest stop.
import { describe, expect, test } from "bun:test";
import {
  AP_BUGGY_STOP_M,
  AP_CRUISE_ALT_M,
  apDelta,
  BELT_ARRIVAL_M,
  beltApproachDrive,
  buggyAutopilotDrive,
  shipAutopilotDrive,
  spaceApproachDrive,
  AP_SPACE_CRUISE_ALT_M,
  wrapPi,
} from "./autopilot";
import { forwardVec } from "./ground-model";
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

describe("beltApproachDrive (scan-flight)", () => {
  test("the arrival band is the autopilot's own 25 m", () => {
    expect(BELT_ARRIVAL_M).toBe(25);
    const r = beltApproachDrive({ x: 0, z: 0, heading: 0 }, { x: 10, z: 10 });
    expect(r.arrived).toBe(true);
    expect(r.throttle).toBe(0);
  });
  test("far out: full throttle, roll toward the rock", () => {
    const r = beltApproachDrive({ x: 0, z: 0, heading: 0 }, { x: 900, z: 0 });
    expect(r.throttle).toBe(1);
    expect(r.roll).toBeGreaterThan(0.7);
    expect(r.arrived).toBe(false);
  });
  test("inside the work range she creeps (throttle priced down)", () => {
    const near = beltApproachDrive({ x: 0, z: 0, heading: 0 }, { x: 0, z: 100 });
    expect(near.throttle).toBe(0.18);
    const closer = beltApproachDrive({ x: 0, z: 0, heading: 0 }, { x: 0, z: 40 });
    expect(closer.throttle).toBe(0.1);
  });
  test("a flown ship under the belt approach arrives at the rock and settles inside work range", () => {
    // The view's own integration, mirrored: stepShip flies the
    // model, the belt position rides heading × speed, pitch is
    // the view's altitude hold at the engagement altitude.
    const s = createShip(0, 0, 0, "pilot");
    expect(takeOff(s).ok).toBe(true);
    s.altitudeM = 420;
    const belt = { x: 0, z: 0 };
    const target = { x: 1500, z: -900 };
    const dt = 1 / 30;
    let arrived = false;
    let minDist = Infinity;
    for (let i = 0; i < 60 * 240 && !arrived; i++) {
      const inp = beltApproachDrive({ x: belt.x, z: belt.z, heading: s.heading }, target);
      minDist = Math.min(minDist, inp.distM);
      if (inp.arrived) { arrived = true; break; }
      const pitch = Math.max(-0.35, Math.min(0.85, (420 - s.altitudeM) * 0.03));
      stepShip(s, { throttle: inp.throttle, pitch, roll: inp.roll }, dt, { level: 1, handling: 1, gunnery: 1, speed: 1 });
      const bf = forwardVec(s.heading);
      belt.x += bf.x * s.speed * dt;
      belt.z += bf.z * s.speed * dt;
    }
    expect(arrived).toBe(true);
    expect(minDist <= BELT_ARRIVAL_M + 1).toBe(true);
    // The coast: throttle cut at the band, the drag settles her —
    // where she rests must stand inside the rock's work range.
    for (let i = 0; i < 60 * 20; i++) {
      stepShip(s, { throttle: 0, pitch: 0, roll: 0 }, dt, { level: 1, handling: 1, gunnery: 1, speed: 1 });
      const bf = forwardVec(s.heading);
      belt.x += bf.x * s.speed * dt;
      belt.z += bf.z * s.speed * dt;
    }
    const rest = Math.hypot(belt.x - target.x, belt.z - target.z);
    expect(rest).toBeLessThan(120); // MINING_RANGE_M — at work on arrival
  });
});

describe("spaceApproachDrive (space stitch)", () => {
  test("arrives inside the waypoint band and never aims at the ground", () => {
    const at = spaceApproachDrive({ x: 0, z: 0, heading: 0, altitudeM: 440 }, { x: 10, z: 10 });
    expect(at.arrived).toBe(true);
    // Below the band, far out: the pitch errand is UP toward the
    // orbit-band cruise, never the ship AP's sinking glide.
    const low = spaceApproachDrive({ x: 0, z: 0, heading: 0, altitudeM: 100 }, { x: 0, z: 5000 });
    expect(low.arrived).toBe(false);
    expect(low.pitch).toBeGreaterThan(0);
    expect(AP_SPACE_CRUISE_ALT_M).toBeGreaterThan(400);
    // At cruise, on bearing: level pitch, full pace far out.
    const cruise = spaceApproachDrive({ x: 0, z: 0, heading: 0, altitudeM: AP_SPACE_CRUISE_ALT_M }, { x: 0, z: 5000 });
    expect(cruise.pitch).toBeCloseTo(0, 6);
    expect(cruise.throttle).toBe(1);
  });

  test("a flown space approach converges on a belt heart", () => {
    const dt = 1 / 30;
    const s = createShip(0, 0, 0, "pilot");
    expect(takeOff(s).ok).toBe(true);
    s.altitudeM = 500;
    const target = { x: 0, z: 7200 }; // belt 0's heart, the stitch's own number
    let arrived = false;
    for (let i = 0; i < 60 * 240 && !arrived; i++) {
      const inp = spaceApproachDrive(s, target);
      if (inp.arrived) { arrived = true; break; }
      stepShip(s, { throttle: inp.throttle, pitch: inp.pitch, roll: inp.roll }, dt, { level: 1, handling: 1, gunnery: 1, speed: 1 });
    }
    expect(arrived).toBe(true);
    expect(s.altitudeM >= 400).toBe(true); // she never left the band (400 is its floor)
  });
});
