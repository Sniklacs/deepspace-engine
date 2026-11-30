// cockpit-dash.test.ts — THE COCKPIT'S NUMBERS (owner doctrine,
// Nov 8 2026; built Nov 9 2026). What markup and drives cannot pin,
// this pins:
//   · the wheel is TIED to the input: its target IS the steer value
//     scaled by the seat's travel — sign, magnitude, clamp, and the
//     ship yoke's shorter arc;
//   · the drawn angle ANIMATES: it chases, never teleports — a step
//     moves partway, repeated steps converge exactly, and a held
//     input holds the angle (no decorative wobble, no drift home);
//   · the power read is the burn build's own truth: active count,
//     tank fraction, the reserve's count, SILENT on battery (incl.
//     the Unbound's battery-primary order), DEAD when both are dry;
//   · the course math is the disc's own frame: bearings by
//     atan2(east, north) over TRUE meters (a section is 1,609.34 m),
//     relative bearings signed left/right, and the presence shape
//     carries NO distance field at all (presence, not precision).
import { describe, expect, test } from "bun:test";
import {
  WHEEL_MAX_DEG,
  YOKE_MAX_DEG,
  bearingDegOf,
  cockpitPowerRead,
  courseToNormPoint,
  courseToScenePoint,
  relBearingDeg,
  stepWheelAngle,
  BUGGY_SPEED_PEG_KMH,
  STICK_TILT_MAX_DEG,
  emptyCockpitFrame,
  leverTravelPct,
  needleDeg,
  speedFrac,
  stickTiltDeg,
  wrapDeg180,
  wheelTargetDeg,
  type CockpitCourse,
} from "./cockpit-dash";
import { createMachinePower, type MachinePower } from "../vehicle-power";
import { FIELD_D, FIELD_W } from "./ground-model";

describe("the wheel is tied to the steer input", () => {
  test("target = steer × travel, signed like the turn", () => {
    expect(wheelTargetDeg(0, "buggy")).toBe(0);
    expect(wheelTargetDeg(1, "buggy")).toBe(WHEEL_MAX_DEG);
    expect(wheelTargetDeg(-1, "buggy")).toBe(-WHEEL_MAX_DEG);
    expect(wheelTargetDeg(0.5, "buggy")).toBe(WHEEL_MAX_DEG / 2);
    expect(wheelTargetDeg(-0.25, "buggy")).toBe(-WHEEL_MAX_DEG / 4);
  });

  test("the ship's yoke travels its shorter arc on the same input", () => {
    expect(wheelTargetDeg(1, "ship")).toBe(YOKE_MAX_DEG);
    expect(wheelTargetDeg(-1, "ship")).toBe(-YOKE_MAX_DEG);
    expect(YOKE_MAX_DEG).toBeLessThan(WHEEL_MAX_DEG);
  });

  test("out-of-range and broken inputs clamp to the stops", () => {
    expect(wheelTargetDeg(2.5, "buggy")).toBe(WHEEL_MAX_DEG);
    expect(wheelTargetDeg(-7, "buggy")).toBe(-WHEEL_MAX_DEG);
    expect(wheelTargetDeg(Number.NaN, "buggy")).toBe(0);
  });

  test("the drawn angle chases — a step moves partway, steps converge exactly", () => {
    const target = wheelTargetDeg(1, "buggy");
    let a = stepWheelAngle(0, target, 1 / 60);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(target); // animated: never a teleport
    for (let i = 0; i < 240; i++) a = stepWheelAngle(a, target, 1 / 60);
    expect(a).toBe(target); // and it settles exactly on the input
  });

  test("a held input holds the angle; zero dt holds still; release returns to center", () => {
    let a = wheelTargetDeg(-0.5, "buggy");
    for (let i = 0; i < 30; i++) a = stepWheelAngle(a, wheelTargetDeg(-0.5, "buggy"), 1 / 60);
    expect(a).toBe(wheelTargetDeg(-0.5, "buggy")); // no wobble, no drift
    expect(stepWheelAngle(40, -40, 0)).toBe(40);
    let back = stepWheelAngle(a, wheelTargetDeg(0, "buggy"), 1 / 60);
    expect(back).toBeGreaterThan(a); // easing back toward center
    for (let i = 0; i < 240; i++) back = stepWheelAngle(back, 0, 1 / 60);
    expect(back).toBe(0);
  });
});

describe("the power read is the burn build's truth", () => {
  const tank = { battery: 4, fuel: 4 };

  test("fleet default: fuel active, counts and fill read off the block", () => {
    const p: MachinePower = { battery: 2, fuel: 3.5, active: "fuel" };
    const r = cockpitPowerRead(p, tank);
    expect(r.active).toBe("fuel");
    expect(r.activeWhole).toBe(3);
    expect(r.activeFrac).toBeCloseTo(3.5 / 4, 6);
    expect(r.other).toBe("battery");
    expect(r.otherWhole).toBe(2);
    expect(r.silent).toBe(false);
    expect(r.dead).toBe(false);
  });

  test("battery running is SILENT — and the Unbound's order starts there", () => {
    const p = createMachinePower("unbound");
    expect(p.active).toBe("battery");
    const r = cockpitPowerRead(p, tank);
    expect(r.silent).toBe(true);
    expect(r.active).toBe("battery");
  });

  test("both dry reads DEAD; one dry source does not", () => {
    expect(cockpitPowerRead({ battery: 0, fuel: 0, active: "fuel" }, tank).dead).toBe(true);
    expect(cockpitPowerRead({ battery: 0, fuel: 0.25, active: "fuel" }, tank).dead).toBe(false);
  });

  test("the fill clamps to the tank even on a corrupt block", () => {
    const r = cockpitPowerRead({ battery: 0, fuel: 99, active: "fuel" }, tank);
    expect(r.activeFrac).toBe(1);
  });
});

describe("the course reads in the disc's own frame", () => {
  test("bearings: north 0, east 90, south 180, west 270", () => {
    expect(bearingDegOf(0, 1)).toBeCloseTo(0, 6);
    expect(bearingDegOf(1, 0)).toBeCloseTo(90, 6);
    expect(bearingDegOf(0, -1)).toBeCloseTo(180, 6);
    expect(bearingDegOf(-1, 0)).toBeCloseTo(270, 6);
  });

  test("scene points convert to TRUE meters — one field depth north is one section", () => {
    // A target a full field-depth north of the viewer (scene +z is
    // the disc's north) stands one SECTION (1,609.34 m) away.
    const c = courseToScenePoint({ x: 0, z: 0 }, { x: 0, z: FIELD_D }, 3);
    expect(c.distM).toBeCloseTo(1609.34, 1);
    expect(c.absDeg).toBeCloseTo(0, 6);
    // A full field-width east: three sectors of span over FIELD_W.
    const e = courseToScenePoint({ x: 0, z: 0 }, { x: FIELD_W, z: 0 }, 3);
    expect(e.distM).toBeCloseTo(3 * 1609.34, 1);
    expect(e.absDeg).toBeCloseTo(90, 6);
  });

  test("normalized points (bunkers, bases) read the same truth", () => {
    const c = courseToNormPoint({ x: 0, z: -FIELD_D / 2 }, { nx: 0.5, ny: 1 }, 2);
    expect(c.distM).toBeCloseTo(1609.34, 1);
    expect(c.absDeg).toBeCloseTo(0, 6);
  });

  test("relative bearings sign left and right of the nose", () => {
    expect(relBearingDeg(90, 90)).toBe(0);
    expect(relBearingDeg(120, 90)).toBe(30); // right
    expect(relBearingDeg(60, 90)).toBe(-30); // left
    expect(relBearingDeg(10, 350)).toBe(20); // across north, no 340s
    expect(relBearingDeg(350, 10)).toBe(-20);
    expect(relBearingDeg(180, 0)).toBe(-180); // dead astern reads the seam, either sign honest
  });

  test("the skin's furniture reads the frame's real inputs (Nov 23 2026)", () => {
    // wrap: the aim's relative bearing never leaves [−180, 180)
    expect(wrapDeg180(190)).toBe(-170);
    expect(wrapDeg180(-190)).toBe(170);
    expect(wrapDeg180(540)).toBe(-180);
    expect(wrapDeg180(Number.NaN)).toBe(0);
    // the stick tilts with the aim and stops at its travel
    expect(stickTiltDeg(12)).toBe(12);
    expect(stickTiltDeg(95)).toBe(STICK_TILT_MAX_DEG);
    expect(stickTiltDeg(-95)).toBe(-STICK_TILT_MAX_DEG);
    expect(stickTiltDeg(190)).toBe(-STICK_TILT_MAX_DEG); // wrapped first
    // levers: ship thrust is already 0..1; buggy throttle is signed
    expect(leverTravelPct(0.4, false)).toBe(0.4);
    expect(leverTravelPct(2, false)).toBe(1);
    expect(leverTravelPct(0, true)).toBe(0.5);
    expect(leverTravelPct(-1, true)).toBe(0);
    expect(leverTravelPct(1, true)).toBe(1);
    // needles sweep −120°..+120° over the fraction, clamped
    expect(needleDeg(0)).toBe(-120);
    expect(needleDeg(1)).toBe(120);
    expect(needleDeg(0.5)).toBe(0);
    expect(needleDeg(7)).toBe(120);
    // speed fraction pegs at the buggy's law base, never past
    expect(speedFrac(BUGGY_SPEED_PEG_KMH / 2, BUGGY_SPEED_PEG_KMH)).toBeCloseTo(0.5, 6);
    expect(speedFrac(9999, BUGGY_SPEED_PEG_KMH)).toBe(1);
    // the empty frame carries the new fields at rest
    const f = emptyCockpitFrame();
    expect(f.throttle).toBe(0);
    expect(f.aimRelDeg).toBe(0);
  });

  test("the presence shape carries NO distance — by type", () => {
    const c: CockpitCourse = { kind: "presence", markKind: "presence", absDeg: 123 };
    expect("distM" in c).toBe(false);
    expect(c.absDeg).toBe(123);
  });
});
