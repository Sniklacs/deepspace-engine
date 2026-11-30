// ============================================================================
// THE COCKPIT DASH — the model (owner doctrine, Nov 8 2026; built
// Nov 9 2026 on his "build and pour it all").
//
// THE RULINGS this file serves:
//   · THE WHEEL TURNS: in the seat, the steering wheel (the buggy) or
//     the helm yoke (the ship) visibly turns with the machine's
//     steering — tied to the REAL steer input the judges consume
//     (stepBuggy / stepShip read the one steerIn channel), animated:
//     the drawn angle CHASES the input at a follow rate, it never
//     teleports and never wobbles on its own.
//   · THE RADAR IS IN THE DASH: the scope is a piece of the dash
//     furniture (components/CockpitDash.tsx draws it into the
//     binnacle; the glass itself is the ONE shared renderer,
//     GroundRadarDisc's RadarDiscGlass — same marks, same colour
//     law, same tap-to-designate seam as every radar in the game).
//   · INSTRUMENTS ARE DRAWN IN: speed, the ACTIVE power source and
//     its count aboard (vehicle-power's read — battery running is
//     SILENT MODE), and the seat's state are dash instruments, not
//     floating chrome.
//   · SET COURSE: designating a mark on any radar sets the course;
//     the dash reads it back as a bearing + distance (or, for an
//     enemy-hero presence, a bearing sector and NO fix — presence,
//     not precision, on this glass as on every glass).
//
// This file owns the numbers only: the wheel's travel and follow,
// the power read's shape, the course's bearing math (the disc's own
// frame: compass bearing = atan2(east, north) over TRUE beachhead
// meters — the same conversion buildRadarDisc plots by, so the
// course the dash reads is the course the glass shows).
// ============================================================================

import {
  activeWholePacks,
  machineCanMove,
  machineSilent,
  powerAboard,
  type MachinePower,
  type PowerSourceId,
} from "../vehicle-power";
import { sceneToNorm, normToTrueM } from "./ground-radar-disc";
import { DEFAULT_WORLD_SIZE, worldPeriodM, wrappedDeltaM } from "../world-grid";

export type CockpitSeat = "buggy" | "ship";

/** The buggy wheel's full travel, degrees each way (PENCIL — a
 *  truckish wheel, ~3/4 turn lock to lock reads at dash size). */
export const WHEEL_MAX_DEG = 135;
/** The ship yoke's travel (PENCIL): a yoke tilts, it does not spin —
 *  the helm plate's grips roll a short arc each way. */
export const YOKE_MAX_DEG = 42;
/** How fast the drawn angle closes on the input, per second
 *  (exponential approach). Fast enough to read as tied, slow enough
 *  to read as a wheel with weight (PENCIL). */
export const WHEEL_FOLLOW_RATE = 11;

function clampSteer(steer: number): number {
  if (!Number.isFinite(steer)) return 0;
  return Math.max(-1, Math.min(1, steer));
}

/** The angle the wheel/yoke is HEADED for: the live steer input,
 *  scaled by the seat's travel. Positive steer (stick right, → key)
 *  turns the wheel clockwise — the way the machine turns. */
export function wheelTargetDeg(steer: number, seat: CockpitSeat): number {
  const max = seat === "ship" ? YOKE_MAX_DEG : WHEEL_MAX_DEG;
  return clampSteer(steer) * max;
}

/** The yoke's roll, from the ship's BANK (jet stick, Nov 10 2026):
 *  full bank (SHIP_BANK_MAX_RAD ≈ 1.13 rad in ship-flight.ts) maps
 *  to the yoke's full travel. The yoke does not read the steer
 *  input in the ship seat anymore — it reads the attitude the
 *  stick actually produced. */
export const YOKE_BANK_FULL_RAD = 1.13;
export function yokeRollDeg(bankRad: number): number {
  if (!Number.isFinite(bankRad)) return 0;
  const f = Math.max(-1, Math.min(1, bankRad / YOKE_BANK_FULL_RAD));
  return f * YOKE_MAX_DEG;
}

/** The yoke's push/pull, in px at dash scale: pull (nose up) draws
 *  the yoke toward the pilot — down-screen; push sends it away.
 *  Full pitch (SHIP_PITCH_MAX_RAD ≈ 0.96) maps to this travel
 *  (PENCIL). */
export const YOKE_PUSH_MAX_PX = 9;
export const YOKE_PITCH_FULL_RAD = 0.96;
export function yokePushPx(pitchRad: number): number {
  if (!Number.isFinite(pitchRad)) return 0;
  const f = Math.max(-1, Math.min(1, pitchRad / YOKE_PITCH_FULL_RAD));
  return f * YOKE_PUSH_MAX_PX;
}

/** One animation step of the drawn angle toward its target. Pure:
 *  the component feeds it frame dt; the wheel eases (fast catch-up,
 *  soft settle) and snaps the last fraction so it can rest exactly
 *  on the input. dt<=0 holds still. */
export function stepWheelAngle(current: number, target: number, dt: number): number {
  if (!(dt > 0)) return current;
  const k = 1 - Math.exp(-WHEEL_FOLLOW_RATE * dt);
  const next = current + (target - current) * k;
  return Math.abs(target - next) < 0.05 ? target : next;
}

// ---- the per-frame record GroundView publishes for the dash ------------------

/** What the dash reads each frame. GroundView writes `steer` at
 *  frame rate (the exact value the judges step on) and the rest on
 *  its standing 4 Hz seat tick; the dash's own rAF consumes it. The
 *  power block is the machine's LIVE block (the burn mutates it in
 *  place) — the dash only reads. */
export interface CockpitFrame {
  steer: number;
  /** THE DRIVE INPUT the judges step on (cockpit skin build,
   *  Nov 23 2026): the ship's thrust lever setting 0..1, or the
   *  buggy's signed throttle −1..1 — the throttle cut-outs in the
   *  dash ride THIS, never a parallel guess. */
  throttle: number;
  /** THE AIM, relative: the look's yaw minus the machine's
   *  heading, degrees wrapped to [−180, 180). The buggy's aim
   *  stick tilts on it — where the gun's eye actually points
   *  against where she rolls. */
  aimRelDeg: number;
  /** THE JET STICK's attitude (Nov 10 2026): the ship judge's live
   *  pitch/bank, radians — the yoke FOLLOWS THE STICK through them
   *  (roll = bank, push/pull = pitch). 0 in the buggy seat. */
  pitch: number;
  bank: number;
  speedMps: number;
  altitudeM: number;
  /** The ship judge's mode word ("parked" | "flying" | "landing");
   *  "" in the buggy seat. */
  shipMode: string;
  latched: boolean;
  power: MachinePower | null;
  tank: { battery: number; fuel: number };
  /** VEHICLE HIT POINTS (Nov 12 2026): the seated machine's hull in
   *  hit points — current over fitted whole (the buggy's 300, the
   *  Scout's 500 before tiers). Null on foot: no machine, no
   *  instrument. The dash draws it beside the power gauge, colored
   *  by what's left — near death reads near death at a glance. */
  hull: { points: number; maxPoints: number } | null;
}

export function emptyCockpitFrame(): CockpitFrame {
  return {
    steer: 0,
    throttle: 0,
    aimRelDeg: 0,
    pitch: 0,
    bank: 0,
    speedMps: 0,
    altitudeM: 0,
    shipMode: "",
    latched: false,
    power: null,
    tank: { battery: 1, fuel: 1 },
    hull: null,
  };
}

// ---- the skin's moving furniture (cockpit skin build, Nov 23 2026) -----------

/** Wrap an angle to [−180, 180). */
export function wrapDeg180(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let r = deg % 360;
  if (r >= 180) r -= 360;
  if (r < -180) r += 360;
  return r;
}

/** The aim stick's tilt, degrees: the aim's relative bearing
 *  clamped to the stick's physical travel (PENCIL ±30° — past
 *  that the stick stands at its stop and the eye keeps turning). */
export const STICK_TILT_MAX_DEG = 30;
export function stickTiltDeg(aimRelDeg: number): number {
  const rel = wrapDeg180(aimRelDeg);
  return Math.max(-STICK_TILT_MAX_DEG, Math.min(STICK_TILT_MAX_DEG, rel));
}

/** A lever's travel as a fraction 0..1 of its slot: the ship's
 *  thrust setting already lives 0..1; the buggy's signed throttle
 *  maps −1 (full reverse) .. 1 (full drive) onto the same slot. */
export function leverTravelPct(value: number, signed: boolean): number {
  if (!Number.isFinite(value)) return signed ? 0.5 : 0;
  if (signed) return Math.max(0, Math.min(1, (value + 1) / 2));
  return Math.max(0, Math.min(1, value));
}

/** A painted gauge's needle angle for a 0..1 fraction: the Lab
 *  faces sweep 240°, from −120° (empty, needle left-down) to
 *  +120° (full, right-down). */
export const NEEDLE_SWEEP_DEG = 240;
export function needleDeg(frac: number): number {
  const f = Number.isFinite(frac) ? Math.max(0, Math.min(1, frac)) : 0;
  return -NEEDLE_SWEEP_DEG / 2 + f * NEEDLE_SWEEP_DEG;
}

/** The buggy's speed fraction for her SPEED needle: her law base
 *  is 80 mph ≈ 128.7 km/h (vehicle speeds, Nov 20 2026); the
 *  needle pegs past it rather than invent a second scale. */
export const BUGGY_SPEED_PEG_KMH = 128.7;
export function speedFrac(speedKmh: number, pegKmh: number): number {
  if (!Number.isFinite(speedKmh) || !(pegKmh > 0)) return 0;
  return Math.max(0, Math.min(1, Math.abs(speedKmh) / pegKmh));
}

// ---- the power instrument ------------------------------------------------------

export interface CockpitPowerRead {
  active: PowerSourceId;
  /** Whole packs/cells of the ACTIVE source aboard — the supply
   *  count's own read (activeWholePacks). */
  activeWhole: number;
  /** The active tank's fill, 0..1 — the gauge bar's length. */
  activeFrac: number;
  other: PowerSourceId;
  /** Whole packs/cells of the RESERVE source aboard. */
  otherWhole: number;
  /** Running on battery — the quiet voice (vehicle-power's read). */
  silent: boolean;
  /** Both sources dry: she is dead where she stands. */
  dead: boolean;
  /** BOTH TANKS, aboard and capacity (stranded-recovery fix,
   *  Nov 22 2026): the at-a-glance ledger the dash's tank line
   *  speaks — a man reads his fuel state where he sits, without
   *  opening a window or hunting a keeper tab. */
  fuel: number;
  battery: number;
  fuelTank: number;
  batteryTank: number;
}

/** The dash's power read: one shape over the burn build's block, so
 *  the dash, the supply chip and the refusal line can never disagree
 *  about what she's burning. */
export function cockpitPowerRead(p: MachinePower, tank: { battery: number; fuel: number }): CockpitPowerRead {
  const other: PowerSourceId = p.active === "battery" ? "fuel" : "battery";
  const cap = Math.max(1, tank[p.active]);
  return {
    active: p.active,
    activeWhole: activeWholePacks(p),
    activeFrac: Math.max(0, Math.min(1, powerAboard(p, p.active) / cap)),
    other,
    otherWhole: Math.max(0, Math.floor(powerAboard(p, other))),
    silent: machineSilent(p),
    dead: !machineCanMove(p),
    fuel: powerAboard(p, "fuel"),
    battery: powerAboard(p, "battery"),
    fuelTank: tank.fuel,
    batteryTank: tank.battery,
  };
}

// ---- the course ------------------------------------------------------------------

/** A set course, resolved by GroundView's disc tick from the standing
 *  designation (the radarDesignation record every radar tap feeds):
 *   · "point" — a mark with an honest place: bearing + distance in
 *     TRUE beachhead meters, bearing absolute (compass, disc frame).
 *   · "presence" — an enemy hero: a bearing sector ONLY. There is
 *     deliberately no distance field on this shape (presence, not
 *     precision — the type itself refuses the fix). */
export type CockpitCourse =
  | { kind: "point"; markKind: string; distM: number; absDeg: number }
  | { kind: "presence"; markKind: "presence"; absDeg: number };

/** Compass bearing (0 N · 90 E · 180 S, the disc's frame) of a
 *  true-meter delta: east over north, exactly the glass's plot. */
export function bearingDegOf(dxTrue: number, dzTrue: number): number {
  const d = (Math.atan2(dxTrue, dzTrue) * 180) / Math.PI;
  return ((d % 360) + 360) % 360;
}

/** A target's bearing + distance from the viewer, both in scene
 *  meters in, TRUE beachhead meters out — the one conversion
 *  (sceneToNorm → normToTrueM) the disc model plots by, so the
 *  dash's course and the glass's picture are the same truth. */
export function courseToScenePoint(
  viewer: { x: number; z: number },
  target: { x: number; z: number },
  sectorCount: number,
): { distM: number; absDeg: number } {
  const vN = sceneToNorm(viewer.x, viewer.z);
  const tN = sceneToNorm(target.x, target.z);
  const v = normToTrueM(vN.nx, vN.ny, sectorCount);
  const t = normToTrueM(tN.nx, tN.ny, sectorCount);
  const dx = t.x - v.x;
  const dz = t.z - v.z;
  return { distM: Math.hypot(dx, dz), absDeg: bearingDegOf(dx, dz) };
}

/** A target's bearing + distance in PLAIN scene metres, the delta
 *  taken the short way around the torus — the stitched planet's
 *  course read (Nov 20 2026), where scene metres ARE true metres
 *  and the beachhead scale fiction would misread both numbers. */
export function courseDirect(
  viewer: { x: number; z: number },
  target: { x: number; z: number },
): { distM: number; absDeg: number } {
  const dx = wrappedDeltaM(viewer.x, target.x, worldPeriodM(DEFAULT_WORLD_SIZE));
  const dz = wrappedDeltaM(viewer.z, target.z, worldPeriodM(DEFAULT_WORLD_SIZE));
  return { distM: Math.hypot(dx, dz), absDeg: bearingDegOf(dx, dz) };
}

/** Same, for a target already standing in NORMALIZED beachhead
 *  coords (bunkers, forward bases — the disc input's own shape). */
export function courseToNormPoint(
  viewer: { x: number; z: number },
  targetNorm: { nx: number; ny: number },
  sectorCount: number,
): { distM: number; absDeg: number } {
  const vN = sceneToNorm(viewer.x, viewer.z);
  const v = normToTrueM(vN.nx, vN.ny, sectorCount);
  const t = normToTrueM(targetNorm.nx, targetNorm.ny, sectorCount);
  const dx = t.x - v.x;
  const dz = t.z - v.z;
  return { distM: Math.hypot(dx, dz), absDeg: bearingDegOf(dx, dz) };
}

/** A bearing relative to the machine's heading, in [-180, 180):
 *  negative = the mark bears LEFT of the nose, positive = RIGHT —
 *  the number the dash's course arrow rotates by and the driver
 *  steers toward. */
export function relBearingDeg(absDeg: number, headingDeg: number): number {
  let r = (absDeg - headingDeg) % 360;
  if (r >= 180) r -= 360;
  if (r < -180) r += 360;
  return r;
}
