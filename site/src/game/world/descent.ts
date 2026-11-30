// descent.ts — THE STAGED FALL: the globe camera's descent to a fight or a
// site, in the stages Hans ruled on Nov 29 2026:
//
//   CRUISE → DESCENT → LOW-ORBIT (rest) → CLOUD-PASS → DOOR (rest)
//
// - TWO SPEEDS: zipping around in space (cruise — centering on the target)
//   is FAST. Descending into a battle is DELIBERATELY SLOWER — the extra
//   time is the signal that you're entering a battle.
// - LOW-ORBIT is a real RESTING STATE ("the ground floor, but it's orbit"):
//   the fall stops at the low-altitude band (bandCenter Z3) with the fight
//   visible below in miniature, and WAITS. Going down from there is the
//   player's choice (continueDescent), never automatic.
// - The CLOUD-PASS is the final leg, through the fog deck (cloud-deck.ts
//   owns the mask math; its deck band sits exactly on this leg), and the
//   fall ends AT THE DOOR: over the target, at the framing the ground view
//   opens with — bandCenter Z4 on foot; a wider framing in a ship, which
//   needs room in the frame (both PENCILS below).
// - The DESTINATION rides the state the whole way down (id, kind, lat/lon,
//   and the descent MODE — on foot, or in a ship and which ship) so the
//   JOIN-crossing build can consume it at the door exactly as exposed by
//   game/globe-descent-store.ts.
//
// Pure kernel: no I/O, no DOM, no Date.now(). WorldGlobe owns the
// ViewState and the frame loop; this module only computes. Poses
// interpolate like camera-flights (shortest spin path, octave-space zoom).

import {
  easeCubicInOut,
  flightDurationS,
  shortestDegDelta,
  type CameraPose,
} from "./camera-flights";
import { BAND_Z3, bandCenter } from "./zoom-bands";

// ---------------------------------------------------------------------------
// Destination + mode — what the fall is FOR, exposed for the crossing
// ---------------------------------------------------------------------------

/** What kind of place the fall ends at. */
export type DescentDestinationKind = "battle" | "site" | "colony" | "coords";

/** How the commander makes the descent — the ground-entry/ship-landing
 *  mechanics belong to the crossing build; the flag and the camera's end
 *  framing per mode belong here (Hans, Nov 29 2026). */
export interface DescentMode {
  kind: "foot" | "ship";
  /** The ship making the descent, when kind is "ship" — null on foot. */
  shipId: string | null;
}

export const FOOT_MODE: DescentMode = { kind: "foot", shipId: null };

export interface DescentDestination {
  /** The site/raid/battle id — null for a bare coordinate fall. */
  id: string | null;
  kind: DescentDestinationKind;
  lat: number;
  lon: number;
  mode: DescentMode;
}

// ---------------------------------------------------------------------------
// Stage scales + pacing pencils
// ---------------------------------------------------------------------------

/** The low-orbit vantage: the middle of the low-altitude band, where the
 *  battle overview lives and the fight reads in miniature. */
export const LOW_ORBIT_SCALE = bandCenter("Z3"); // 9

/** The door framing on foot: the ground band's own representative scale —
 *  the framing the ground view opens with. */
export const DOOR_SCALE_FOOT = bandCenter("Z4"); // 18

/** The door framing in a ship (PENCIL): wider than on foot — the ship
 *  itself needs room in the frame — still inside the ground band (≥14). */
export const DOOR_SCALE_SHIP = 15;

/** The scale the door sits at for a descent mode. */
export function doorScaleFor(mode: DescentMode): number {
  return mode.kind === "ship" ? DOOR_SCALE_SHIP : DOOR_SCALE_FOOT;
}

/** Cruise is brisk space travel — the flight-duration formula, clamped
 *  tighter than a dive's. */
export const CRUISE_MIN_S = 0.6;
export const CRUISE_MAX_S = 2.2;

/** The descent's deliberate pace (PENCIL): seconds per octave of zoom.
 *  From the descent gate (Z3's edge, 6) to low orbit (9) is ~0.58 octaves
 *  ≈ 1.4 s at this pace before the minimum binds — the minimum is what a
 *  shallow fall feels; a fall that starts higher pays the per-octave rate. */
export const DESCENT_SECONDS_PER_OCTAVE = 1.6;
export const DESCENT_MIN_S = 1.8;
export const DESCENT_MAX_S = 5;

/** The cloud-pass leg's duration (PENCIL): long enough for the fog to
 *  close over the handoff and clear onto the ground — a beat, on purpose. */
export const CLOUD_PASS_S = 2.6;

// ---------------------------------------------------------------------------
// The descent state machine
// ---------------------------------------------------------------------------

export type DescentStage = "cruise" | "descent" | "low-orbit" | "cloud-pass" | "door";

export interface DescentState {
  stage: DescentStage;
  /** The pose this stage eases FROM (snapshot at stage entry). */
  from: CameraPose;
  /** The pose this stage eases TO. */
  to: CameraPose;
  durationS: number;
  elapsedS: number;
  /** The destination pose (centered on the target) every stage serves. */
  destPose: { spin: number; tilt: number };
  destination: DescentDestination;
}

function lerpPose(from: CameraPose, to: CameraPose, spinDelta: number, e: number): CameraPose {
  const fromOct = Math.log2(Math.max(1e-6, from.scale));
  const toOct = Math.log2(Math.max(1e-6, to.scale));
  return {
    spin: from.spin + spinDelta * e,
    tilt: from.tilt + (to.tilt - from.tilt) * e,
    scale: Math.pow(2, fromOct + (toOct - fromOct) * e),
  };
}

function stageState(
  stage: DescentStage,
  from: CameraPose,
  to: CameraPose,
  durationS: number,
  destPose: { spin: number; tilt: number },
  destination: DescentDestination,
): DescentState {
  return { stage, from: { ...from }, to: { ...to }, durationS, elapsedS: 0, destPose, destination };
}

function cruiseDurationS(from: CameraPose, to: CameraPose): number {
  return Math.min(CRUISE_MAX_S, Math.max(CRUISE_MIN_S, flightDurationS(from, to)));
}

function descentDurationS(fromScale: number, toScale: number): number {
  const octaves = Math.abs(Math.log2(Math.max(1e-6, toScale) / Math.max(1e-6, fromScale)));
  return Math.min(DESCENT_MAX_S, Math.max(DESCENT_MIN_S, octaves * DESCENT_SECONDS_PER_OCTAVE));
}

/**
 * Begin a staged fall. `destPose` is the spin/tilt that centers the
 * destination (WorldGlobe computes it with focusViewTarget — the kernel
 * stays free of the component). Starting deep skips the early stages: a
 * fall that begins at or below low orbit starts at the descent stage
 * (a short centering settle onto the vantage), never teleports.
 */
export function startDescent(
  from: CameraPose,
  destPose: { spin: number; tilt: number },
  destination: DescentDestination,
): DescentState {
  if (from.scale >= LOW_ORBIT_SCALE) {
    const to: CameraPose = { spin: destPose.spin, tilt: destPose.tilt, scale: LOW_ORBIT_SCALE };
    return stageState("descent", from, to, descentDurationS(from.scale, LOW_ORBIT_SCALE), destPose, destination);
  }
  // Cruise: center the target while rising toward the descent gate (the
  // Z3 band edge) — never deeper; the descent owns everything below it.
  const gateScale = Math.max(from.scale, Math.min(BAND_Z3, LOW_ORBIT_SCALE));
  const to: CameraPose = { spin: destPose.spin, tilt: destPose.tilt, scale: gateScale };
  return stageState("cruise", from, to, cruiseDurationS(from, to), destPose, destination);
}

/** The player's choice at the vantage: go down. Only meaningful at
 *  low-orbit; anywhere else it returns the state unchanged. */
export function continueDescent(state: DescentState): DescentState {
  if (state.stage !== "low-orbit") return state;
  const from: CameraPose = { spin: state.destPose.spin, tilt: state.destPose.tilt, scale: LOW_ORBIT_SCALE };
  const to: CameraPose = { ...from, scale: doorScaleFor(state.destination.mode) };
  return stageState("cloud-pass", from, to, CLOUD_PASS_S, state.destPose, state.destination);
}

export interface DescentStep {
  /** The state after this step — store it back. */
  state: DescentState;
  pose: CameraPose;
  /** True on the step where the stage changed (cruise→descent→…). */
  stageChanged: boolean;
  /** True while resting at the door (the terminal stage). */
  atDoor: boolean;
  /** True while resting at the low-orbit vantage. */
  atLowOrbit: boolean;
}

function advance(state: DescentState, pose: CameraPose): DescentState {
  switch (state.stage) {
    case "cruise": {
      const to: CameraPose = { spin: state.destPose.spin, tilt: state.destPose.tilt, scale: LOW_ORBIT_SCALE };
      return stageState("descent", pose, to, descentDurationS(pose.scale, LOW_ORBIT_SCALE), state.destPose, state.destination);
    }
    case "descent":
      return stageState(
        "low-orbit",
        { spin: state.destPose.spin, tilt: state.destPose.tilt, scale: LOW_ORBIT_SCALE },
        { spin: state.destPose.spin, tilt: state.destPose.tilt, scale: LOW_ORBIT_SCALE },
        0,
        state.destPose,
        state.destination,
      );
    case "cloud-pass":
      return stageState("door", state.to, state.to, 0, state.destPose, state.destination);
    default:
      return state;
  }
}

/**
 * Advance the fall by dt seconds. Resting stages (low-orbit, door) hold
 * their pose forever — the camera dwells until the player acts. Moving
 * stages ease with the cinematic cubic; on completion the machine walks
 * to the next stage in the same step, so no frame is ever lost between
 * stages.
 */
export function stepDescent(state: DescentState, dt: number): DescentStep {
  if (state.stage === "low-orbit" || state.stage === "door") {
    const pose: CameraPose = { spin: state.destPose.spin, tilt: state.destPose.tilt, scale: state.to.scale };
    return { state, pose, stageChanged: false, atDoor: state.stage === "door", atLowOrbit: state.stage === "low-orbit" };
  }
  const elapsed = Math.min(state.durationS, state.elapsedS + Math.max(0, dt));
  const t = state.durationS > 0 ? elapsed / state.durationS : 1;
  const e = easeCubicInOut(Math.max(0, Math.min(1, t)));
  const pose = lerpPose(state.from, state.to, shortestDegDelta(state.from.spin, state.to.spin), e);
  if (elapsed < state.durationS) {
    return {
      state: { ...state, elapsedS: elapsed },
      pose,
      stageChanged: false,
      atDoor: false,
      atLowOrbit: false,
    };
  }
  const next = advance(state, pose);
  return {
    state: next,
    pose,
    stageChanged: true,
    atDoor: next.stage === "door",
    atLowOrbit: next.stage === "low-orbit",
  };
}
