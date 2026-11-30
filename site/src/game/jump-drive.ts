// ============================================================================
// JUMP DRIVE — the stitch's answer to distance (owner, Nov 21 2026):
//
//   "Ships carry jump drives — the deep-space travel mechanism
//    inside a stitched system. Accessible only ABOVE 400 m over a
//    planet. The drive AUTO-DISABLES coming into asteroid belts,
//    the wormhole's mouth, Stargates, and planets themselves —
//    near anything real you fly on engines. Re-enabling costs a
//    CHARGE time scaled by ship size: 2 seconds (smallest) to 20
//    seconds (largest). She jumps to waypoints, scan contacts,
//    and bookmarks."
//
// THE SHAPE: a pure judge + a small state machine, the ship-flight
// pattern. The view owns the clock and the helm; every law above is
// enforced HERE and pinned by jump-drive.test.ts.
//
//   · AVAILABILITY: flying, in the planet frame (never the pocket —
//     she is another space, and never while a belt session stands:
//     inside a field you are among the real things), at or above
//     the orbit floor, and CLEAR of the real: outside every belt
//     disc plus JUMP_BELT_CLEAR_M, outside the wormhole mouth's
//     reach plus JUMP_MOUTH_CLEAR_M, and clear of any stargate
//     (the disable KIND stands in the vocabulary — no stargate
//     stands in Room One yet; when one does, its proximity feeds
//     this same judge, named here so the seam is honest).
//   · CHARGE: a drive that is spent or newly clear of a disable
//     zone CHARGES for JUMP_CHARGE_S of her hull class before she
//     can jump. Entering a disable zone kills a ready drive dead —
//     no partial credit: re-enabling costs the whole charge again.
//   · TARGETS: waypoints, scan contacts, and bookmarks (the
//     bookmark producer is its own queued build — the target union
//     carries the kind now, shaped, so that build plugs into a
//     standing door instead of widening one).
// ============================================================================

import { ORBIT_ALTITUDE_M } from "./ground/ship-flight";
import { WORMHOLE_REACH_M } from "./wormhole";
import type { ShipClass } from "./worldmap";

/** Charge seconds by hull class (spec §5 pencils, owner's table —
 *  2 s smallest to 20 s largest, scaled by ship size). */
export const JUMP_CHARGE_S: Record<ShipClass, number> = {
  scout: 2,
  herald: 5,
  frigate: 7,
  tender: 9,
  vanguard: 11,
  bulwark: 15,
  fatcat: 20,
};

export function jumpChargeS(shipClass: ShipClass | null | undefined): number {
  return JUMP_CHARGE_S[shipClass ?? "scout"] ?? JUMP_CHARGE_S.scout;
}

/** Clearance past a belt's rim before the drive will live (PENCIL). */
export const JUMP_BELT_CLEAR_M = 300;
/** Clearance past the wormhole mouth's reach (PENCIL). */
export const JUMP_MOUTH_CLEAR_M = 100;

/** Why the drive is dead — spoken in the helm, one plain line each.
 *  "stargate" stands ready for the day a gate stands in the room. */
export type JumpDisableReason =
  | "not-flying"
  | "below-orbit"
  | "belt"
  | "wormhole"
  | "stargate"
  | "pocket";

/** The sky the judge reads: the ship's standing truth, gathered by
 *  the view from the flight judge + the stitch + the wormhole read. */
export interface JumpSky {
  /** Seated in a flying ship (mode "flying"). */
  flying: boolean;
  altitudeM: number;
  /** A belt session stands (she is IN a field, among the rocks). */
  inBelt: boolean;
  /** Inside the wormhole's pocket — another space entirely. */
  inPocket: boolean;
  /** Distance to the nearest belt rim (negative inside a disc). */
  nearestBeltRimM: number;
  /** Distance to the wormhole's outside mouth in the planet frame,
   *  or null when her mouth stands in a belt / she is dark. */
  mouthDistM: number | null;
  /** Distance to the nearest stargate, or null — none stands in
   *  Room One yet (the seam for the Ascendants' gates). */
  stargateDistM?: number | null;
}

/** The availability verdict: null = the drive may live here;
 *  otherwise the reason it may not, in the helm's own words order —
 *  the most absolute bars first (another space, not flying), then
 *  the planet, then the real things near her. */
export function jumpDisableReason(sky: JumpSky): JumpDisableReason | null {
  if (sky.inPocket) return "pocket";
  if (!sky.flying) return "not-flying";
  if (sky.inBelt) return "belt";
  if (sky.altitudeM < ORBIT_ALTITUDE_M) return "below-orbit";
  if (sky.nearestBeltRimM < JUMP_BELT_CLEAR_M) return "belt";
  if (sky.mouthDistM !== null && sky.mouthDistM < WORMHOLE_REACH_M + JUMP_MOUTH_CLEAR_M) return "wormhole";
  if (sky.stargateDistM != null && sky.stargateDistM < WORMHOLE_REACH_M + JUMP_MOUTH_CLEAR_M) return "stargate";
  return null;
}

// ---- the state machine --------------------------------------------------------

export type JumpDrivePhase = "ready" | "charging" | "disabled";

export interface JumpDriveState {
  phase: JumpDrivePhase;
  /** The standing disable reason while phase is "disabled". */
  reason: JumpDisableReason | null;
  /** When the current charge completes (ms clock of the caller). */
  readyAt: number;
}

export function jumpDriveIdle(): JumpDriveState {
  return { phase: "disabled", reason: "not-flying", readyAt: 0 };
}

/** One beat of the drive's life. Entering a disable zone kills the
 *  drive (reason stands); clearing the last bar starts the charge
 *  (or keeps a charge already running — a charge is only restarted
 *  by a NEW disable or a spent jump, never by the sky staying
 *  clear); a finished charge stands ready. Pure: returns the next
 *  state and what changed, so the helm speaks transitions only. */
export function stepJumpDrive(
  s: JumpDriveState,
  sky: JumpSky,
  shipClass: ShipClass | null | undefined,
  now: number,
): { state: JumpDriveState; event: "disabled" | "charging" | "ready" | null } {
  const reason = jumpDisableReason(sky);
  if (reason !== null) {
    if (s.phase === "disabled" && s.reason === reason) return { state: s, event: null };
    return { state: { phase: "disabled", reason, readyAt: 0 }, event: "disabled" };
  }
  if (s.phase === "disabled") {
    return {
      state: { phase: "charging", reason: null, readyAt: now + jumpChargeS(shipClass) * 1000 },
      event: "charging",
    };
  }
  if (s.phase === "charging" && now >= s.readyAt) {
    return { state: { phase: "ready", reason: null, readyAt: 0 }, event: "ready" };
  }
  return { state: s, event: null };
}

/** A jump spends the drive: the charge starts over, whole. */
export function spendJumpDrive(
  shipClass: ShipClass | null | undefined,
  now: number,
): JumpDriveState {
  return { phase: "charging", reason: null, readyAt: now + jumpChargeS(shipClass) * 1000 };
}

/** Seconds of charge left (0 when not charging). */
export function jumpChargeLeftS(s: JumpDriveState, now: number): number {
  if (s.phase !== "charging") return 0;
  return Math.max(0, (s.readyAt - now) / 1000);
}

// ---- targets ------------------------------------------------------------------

/** A jump target — a planet-frame point with a name. The
 *  "bookmark" kind is RESERVED (owner's bookmark build is queued
 *  separately): the union carries it now so that build's producer
 *  plugs into this standing door. Nothing produces one yet. */
export type JumpTarget =
  | { kind: "waypoint"; name: string; x: number; z: number }
  | { kind: "contact"; name: string; x: number; z: number }
  | { kind: "bookmark"; name: string; x: number; z: number };
