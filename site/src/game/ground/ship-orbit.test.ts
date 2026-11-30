// ship-orbit.test.ts — the space chapter, Phase 1 (owner, Nov 8 2026):
// the surface ceiling is a door, not a wall — hold climb and the
// command ship punches through to low orbit; orbit is an altitude
// band on the SAME hull (no parallel fleet, no new mode); the sky's
// cross-fade reads off altitude alone; and the way down from orbit is
// the landing law that already stands — telegraphed procedure and
// gentle flown set-down both deliver her home.
import { describe, expect, test } from "bun:test";
import {
  ORBIT_ALTITUDE_M,
  ORBIT_CLIMB_MS,
  SHIP_JET_CLIMB_CAP_MS,
  SHIP_EFFECTIVE_CEILING_M,
  SHIP_MAX_ALTITUDE_M,
  SHIP_PITCH_MAX_RAD,
  SHIP_TOP_SPEED_MS,
  beginLanding,
  createShip,
  orbitSkyBlend,
  resolveTouchdown,
  shipInGroundFight,
  shipInOrbit,
  stepShip,
  takeOff,
  type ShipState,
} from "./ship-flight";
import { pilotGunneryMul, pilotHandlingMul, pilotSpeedMul } from "../pilot-skills";

const L1 = { level: 1, handling: pilotHandlingMul(1), gunnery: pilotGunneryMul(1), speed: pilotSpeedMul(1) };

function flyingAt(altitudeM: number): ShipState {
  const s = createShip(0, 0, 0, "hero-1");
  takeOff(s);
  s.altitudeM = altitudeM;
  return s;
}

/** THE JET CLIMB (Nov 10 2026): full throttle, stick pulled — the
 *  nose goes up and flight follows it, through the ceiling. */
function climb(s: ShipState, seconds: number) {
  const steps = Math.round(seconds * 20);
  for (let i = 0; i < steps; i++) stepShip(s, { throttle: 1, pitch: 1, roll: 0 }, 1 / 20, L1);
}

/** A ship already at flying speed with the nose fully up — the
 *  state the rate pins below measure one step of. */
function fastNoseUp(altitudeM: number): ShipState {
  const s = flyingAt(altitudeM);
  s.speed = SHIP_TOP_SPEED_MS;
  s.pitch = SHIP_PITCH_MAX_RAD;
  return s;
}

describe("the punch-through", () => {
  test("holding the nose up at the surface ceiling keeps climbing — the ceiling is a door", () => {
    const s = flyingAt(SHIP_MAX_ALTITUDE_M);
    climb(s, 2);
    expect(s.altitudeM).toBeGreaterThan(SHIP_MAX_ALTITUDE_M);
  });

  test("the punch rate above the ceiling is the orbit rate, not the jet cap", () => {
    // Re-derived for the jet model (Nov 10 2026): at full speed with
    // the nose at max pitch, airspeed × sin(pitch) demands ~34 m/s —
    // above the ceiling the ORBIT_CLIMB_MS cap is what she gets,
    // exactly; below it the lower jet cap would have held her.
    const s = fastNoseUp(SHIP_MAX_ALTITUDE_M);
    const before = s.altitudeM;
    stepShip(s, { throttle: 1, pitch: 1, roll: 0 }, 1 / 20, L1);
    const gained = s.altitudeM - before;
    expect(gained).toBeCloseTo(ORBIT_CLIMB_MS * (1 / 20), 3);
    expect(gained).toBeGreaterThan(SHIP_JET_CLIMB_CAP_MS * (1 / 20));
  });

  test("below the ceiling the jet climb cap governs the same demand", () => {
    const s = fastNoseUp(60);
    const before = s.altitudeM;
    stepShip(s, { throttle: 1, pitch: 1, roll: 0 }, 1 / 20, L1);
    expect(s.altitudeM - before).toBeCloseTo(SHIP_JET_CLIMB_CAP_MS * (1 / 20), 3);
  });

  test("the climb stops at the orbit floor — orbit is a band with a floor, not open sky", () => {
    const s = flyingAt(SHIP_MAX_ALTITUDE_M);
    climb(s, 120);
    expect(s.altitudeM).toBe(ORBIT_ALTITUDE_M);
    expect(shipInOrbit(s)).toBe(true);
  });

  test("releasing the stick in the band holds altitude — she stays where she's put", () => {
    const s = flyingAt(250);
    for (let i = 0; i < 40; i++) stepShip(s, { throttle: 0, pitch: 0, roll: 0 }, 1 / 20, L1);
    expect(s.altitudeM).toBeCloseTo(250, 6);
    expect(shipInOrbit(s)).toBe(false);
  });
});

describe("orbit and the altitude law", () => {
  test("orbit is far outside the ground fight — both directions, as ever", () => {
    const s = flyingAt(ORBIT_ALTITUDE_M);
    expect(shipInGroundFight(s)).toBe(false);
  });

  test("a parked or landing ship is never 'in orbit', whatever the number says", () => {
    const s = createShip(0, 0, 0, "hero-1");
    s.altitudeM = ORBIT_ALTITUDE_M;
    expect(shipInOrbit(s)).toBe(false);
  });
});

describe("the sky blend", () => {
  test("dusk owns the sky at and below the fight ceiling", () => {
    expect(orbitSkyBlend(0)).toBe(0);
    expect(orbitSkyBlend(SHIP_EFFECTIVE_CEILING_M)).toBe(0);
  });

  test("space owns the sky at orbit", () => {
    expect(orbitSkyBlend(ORBIT_ALTITUDE_M)).toBe(1);
    expect(orbitSkyBlend(ORBIT_ALTITUDE_M + 500)).toBe(1);
  });

  test("the blend rises monotonically through the climb band", () => {
    let prev = 0;
    for (let a = SHIP_EFFECTIVE_CEILING_M; a <= ORBIT_ALTITUDE_M; a += 25) {
      const b = orbitSkyBlend(a);
      expect(b >= prev).toBe(true);
      prev = b;
    }
    expect(prev).toBeCloseTo(1, 2);
  });
});

describe("the way down", () => {
  test("the telegraphed landing begins from orbit and delivers her parked", () => {
    const s = flyingAt(ORBIT_ALTITUDE_M);
    const r = beginLanding(s);
    expect(r.ok).toBe(true);
    // Sink under the committed descent until she meets the ground.
    for (let i = 0; i < 20 * 90 && s.altitudeM > 0; i++) {
      stepShip(s, { throttle: 0, pitch: 0, roll: 0 }, 1 / 20, L1);
    }
    expect(s.altitudeM).toBe(0);
    const events = resolveTouchdown(s, []);
    expect(events).toEqual([]);
    expect(s.mode).toBe("parked");
  });

  test("the gentle flown descent from orbit parks her with no telegraph owed", () => {
    const s = flyingAt(ORBIT_ALTITUDE_M);
    // Stick pushed, throttle idle: the fans lower her at their rate
    // the whole way down (the VTOL descent — no throttle, no speed,
    // the nose law has nothing to say at a standstill).
    for (let i = 0; i < 20 * 120 && s.mode === "flying"; i++) {
      stepShip(s, { throttle: 0, pitch: -1, roll: 0 }, 1 / 20, L1);
    }
    expect(s.mode).toBe("parked");
    expect(s.altitudeM).toBe(0);
  });
});
