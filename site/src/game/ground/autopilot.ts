// ============================================================================
// AUTOPILOT — the machine flies/drives the route herself (owner ruling,
// Nov 20 2026, the FREE-TRAVEL LAW's second half: "autopilot by waypoint
// — that way it's really easy to navigate").
//
// THE SHAPE: a pure judge beside the machine judges (vehicles.ts /
// ship-flight.ts). Given the machine's standing truth and a target
// point (the waypoint book's active mark, game/waypoints.ts), it hands
// back the SAME inputs a player's hands would give — {throttle, steer}
// for the buggy, {throttle, pitch, roll} for the ship — so every law
// downstream (the burn, the slope, the collision, the flight model)
// judges an autopilot step exactly like a flown one. The view owns
// the engagement: it feeds these inputs only while autopilot stands,
// and ANY hand on the stick takes the machine back the same frame
// (the cancel is judged in the view, not here).
//
// THE TARGET FRAME: ground-scene meters with the world's wrap — the
// deltas run through the same wrappedDeltaM the waypoint book reads,
// so a mark just across the wrap line steers the SHORT way around.
//
// PENCILS (owner grades; each one a named constant):
//   · AP_BUGGY_STOP_M = 6 — the buggy stops this close to the mark.
//     (The book's own arrival radius is 25 m — the route advances
//     there; the machine herself rolls the rest of the way in.)
//   · AP_CRUISE_ALT_M = 60 — the ship's travel altitude: high enough
//     to clear the field's furniture, low enough to stay a ship and
//     not an orbit problem.
//   · The ship's arrival is the book's own WAYPOINT_ARRIVAL_M: inside
//     it the view lands her by the standing landing verb — the spot
//     she settles on is the mark's ground, judged by park honesty.
// ============================================================================

import { DEFAULT_WORLD_SIZE, worldPeriodM, wrappedDeltaM } from "../world-grid";
import { WAYPOINT_ARRIVAL_M } from "../waypoints";
import { ORBIT_ALTITUDE_M } from "./ship-flight";

const SCENE_PERIOD_M = worldPeriodM(DEFAULT_WORLD_SIZE);

export const AP_BUGGY_STOP_M = 6;
export const AP_CRUISE_ALT_M = 60;

export interface ApPoint {
  x: number;
  z: number;
}

/** Wrap an angle to [-π, π]. */
export function wrapPi(a: number): number {
  let r = a % (2 * Math.PI);
  if (r > Math.PI) r -= 2 * Math.PI;
  if (r < -Math.PI) r += 2 * Math.PI;
  return r;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** The wrapped scene delta from a machine to its target, and the
 *  heading that faces it (the ground frame's own convention — the
 *  bearing atan2(dx, dz) that waypointNav reads). */
export function apDelta(
  from: ApPoint,
  to: ApPoint,
): { dx: number; dz: number; distM: number; desired: number } {
  const dx = wrappedDeltaM(from.x, to.x, SCENE_PERIOD_M);
  const dz = wrappedDeltaM(from.z, to.z, SCENE_PERIOD_M);
  return { dx, dz, distM: Math.hypot(dx, dz), desired: Math.atan2(dx, dz) };
}

// ---- the buggy ------------------------------------------------------------------

export interface BuggyAutopilotInput {
  throttle: number;
  steer: number;
  distM: number;
  /** Inside the stop radius — the view cuts her throttle and, when
   *  the book's seat has also cleared, stands the autopilot down. */
  arrived: boolean;
}

/** One frame of buggy autopilot: steer her nose at the mark (the
 *  wheels only bite with pace, so a mark dead astern still rolls —
 *  a slow wide turn, the honest car answer), throttle priced by the
 *  distance left and the swing still owed. */
export function buggyAutopilotDrive(
  m: { x: number; z: number; heading: number },
  target: ApPoint,
): BuggyAutopilotInput {
  const { distM, desired } = apDelta(m, target);
  if (distM <= AP_BUGGY_STOP_M) return { throttle: 0, steer: 0, distM, arrived: true };
  const err = wrapPi(desired - m.heading);
  const steer = clamp(err * 1.5, -1, 1);
  const swing = Math.abs(err);
  const throttle =
    swing > 2.2 ? 0.25
    : distM > 40 ? 1
    : distM > 15 ? 0.7
    : distM > 8 ? 0.45
    : 0.3;
  return { throttle, steer, distM, arrived: false };
}

// ---- the ship -------------------------------------------------------------------

export type ShipAutopilotPhase = "climb" | "cruise" | "approach" | "arrived";

export interface ShipAutopilotInput {
  throttle: number;
  pitch: number;
  roll: number;
  distM: number;
  phase: ShipAutopilotPhase;
}

/** One frame of ship autopilot (flying only — the view owns the
 *  takeoff roll and the landing). She climbs to cruise on the fans,
 *  banks toward the mark (at VTOL pace the roll yaws her directly —
 *  ship-flight's own blend), holds her altitude with the nose, and
 *  bleeds pace + altitude on approach so the arrival reads as a
 *  place she meant to stop, not a wall she hit. */
export function shipAutopilotDrive(
  s: { x: number; z: number; heading: number; altitudeM: number },
  target: ApPoint,
): ShipAutopilotInput {
  const { distM, desired } = apDelta(s, target);
  if (distM <= WAYPOINT_ARRIVAL_M) {
    return { throttle: 0, pitch: 0, roll: 0, distM, phase: "arrived" };
  }
  const err = wrapPi(desired - s.heading);
  const roll = clamp(err * 1.1, -0.75, 0.75);
  // Her altitude errand: full cruise far out, a sinking glide inside
  // 200 m so she meets the mark low and slow.
  const targetAlt =
    distM > 200 ? AP_CRUISE_ALT_M
    : Math.max(12, (distM / 200) * AP_CRUISE_ALT_M);
  const altErr = targetAlt - s.altitudeM;
  const pitch = clamp(altErr * 0.03, -0.35, 0.85);
  const throttle =
    distM > 400 ? 1
    : distM > 150 ? 0.8
    : distM > 60 ? 0.55
    : 0.35;
  const phase: ShipAutopilotPhase =
    s.altitudeM < AP_CRUISE_ALT_M - 8 && distM > 200 ? "climb"
    : distM <= 200 ? "approach"
    : "cruise";
  return { throttle, pitch, roll, distM, phase };
}

// ---- the space approach (space stitch, Nov 21 2026) --------------------

/** The space approach's cruise: the orbit band's floor plus a
 *  working margin (PENCIL) — she crosses the system IN the band,
 *  where the belts and the wormhole's mouth stand. */
export const AP_SPACE_CRUISE_ALT_M = ORBIT_ALTITUDE_M + 40;

export interface SpaceApproachInput {
  throttle: number;
  pitch: number;
  roll: number;
  distM: number;
  /** Inside the arrival band — the view cuts her throttle and
   *  stands the flight down. There is no landing in space: she
   *  settles at the mark on the flight model's own drag. */
  arrived: boolean;
}

/** One frame of the space approach: the ship autopilot's hands,
 *  priced for the orbit band — the ship AP's steering, but the
 *  altitude errand is the BAND, never the ground: she climbs to
 *  cruise and HOLDS it, bleeding pace on approach so the arrival
 *  reads as a place she meant to stop. FLY THERE on a belt heart
 *  or the wormhole's mouth flies this judge (the stitch: flying
 *  is just flying — no crossing verb, no frame swap). */
export function spaceApproachDrive(
  s: { x: number; z: number; heading: number; altitudeM: number },
  target: ApPoint,
): SpaceApproachInput {
  const { distM, desired } = apDelta(s, target);
  if (distM <= WAYPOINT_ARRIVAL_M) {
    return { throttle: 0, pitch: 0, roll: 0, distM, arrived: true };
  }
  const err = wrapPi(desired - s.heading);
  const roll = clamp(err * 1.1, -0.75, 0.75);
  const altErr = AP_SPACE_CRUISE_ALT_M - s.altitudeM;
  const pitch = clamp(altErr * 0.03, -0.35, 0.85);
  const throttle =
    distM > 600 ? 1
    : distM > 250 ? 0.7
    : distM > 120 ? 0.4
    : 0.2;
  return { throttle, pitch, roll, distM, arrived: false };
}

// ---- the belt approach (scan-flight, Nov 21 2026) ---------------------

/** The belt approach's arrival band: the autopilot's own
 *  WAYPOINT_ARRIVAL_M — inside it she is AT the rock (the rock's
 *  work range, MINING_RANGE_M 120 m in space-belts.ts, stands far
 *  outside it, so an arrival in the band is an arrival at work). */
export const BELT_ARRIVAL_M = WAYPOINT_ARRIVAL_M;

export interface BeltApproachInput {
  throttle: number;
  roll: number;
  distM: number;
  /** Inside the arrival band — the view cuts her throttle and
   *  stands the flight down; she coasts the last metres on the
   *  flight model's own drag, at creep pace by then. */
  arrived: boolean;
}

/** One frame of the belt approach: the ship judge's hands, aimed
 *  in the BELT frame. The belt is a local field (space-belts.ts
 *  positions ride from its heart), so the delta is the plain one
 *  — no scene wrap, no waypoint book. Roll yaws her nose at the
 *  rock with the ship judge's own gain; throttle is priced by the
 *  distance left, bleeding to a creep inside the work range so
 *  the arrival reads as a place she meant to stop. Pitch is NOT
 *  this judge's: the belt position ignores altitude, and the view
 *  feeds an altitude hold at the engagement altitude. */
export function beltApproachDrive(
  s: { x: number; z: number; heading: number },
  target: ApPoint,
): BeltApproachInput {
  const dx = target.x - s.x;
  const dz = target.z - s.z;
  const distM = Math.hypot(dx, dz);
  if (distM <= BELT_ARRIVAL_M) return { throttle: 0, roll: 0, distM, arrived: true };
  const desired = Math.atan2(dx, dz);
  const err = wrapPi(desired - s.heading);
  const roll = clamp(err * 1.1, -0.75, 0.75);
  const throttle =
    distM > 600 ? 1
    : distM > 250 ? 0.7
    : distM > 120 ? 0.4
    : distM > 50 ? 0.18
    : 0.1;
  return { throttle, roll, distM, arrived: false };
}
