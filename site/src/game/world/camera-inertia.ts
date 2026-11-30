// camera-inertia.ts — FRAME-RATE-INDEPENDENT SPIN INERTIA for the globe.
//
// Hans (Nov 29 2026, the smooth-camera order): drag/flick the globe and it
// keeps spinning with velocity, then settles with damping — never stops
// dead. The shipped fling (WorldGlobe, Oct 14 2026) ran on a SIDE
// requestAnimationFrame loop with a FIXED 16 ms step and a fixed 0.94
// decay per frame — frame-rate DEPENDENT: at 120 Hz it decayed twice as
// fast and travelled half as far per second as at 60 Hz, and on a
// struggling 30 Hz tablet it did the opposite. This kernel replaces the
// math: velocity integrates EXACTLY under exponential damping, so any
// subdivision of the same elapsed time lands on the same pose — the feel
// is the device's frame rate no longer matters.
//
// The numbers preserve the shipped feel at 60 Hz (the feel Hans already
// has): decay 0.94/frame → damping rate −ln(0.94)·60 ≈ 3.71 /s; the hard
// flick ceiling stays 900 °/s (gesture noise beyond that is not intent);
// the glide ends below 2 °/s, same as before.
//
// Pure kernel: no I/O, no DOM, no Date.now(). WorldGlobe's frame loop
// owns the state and writes the returned deltas into its ViewState.

/** Exponential damping rate (per second) — the shipped 0.94-per-frame
 *  decay at 60 fps, expressed frame-rate-free. */
export const INERTIA_DAMPING_PER_S = -Math.log(0.94) * 60;

/** A flick faster than this is gesture noise, not intent (shipped
 *  FLING_MAX, Oct 14 2026). Degrees per second. */
export const INERTIA_MAX_DEG_S = 900;

/** Below this speed the glide is over — the globe has settled. */
export const INERTIA_STOP_DEG_S = 2;

/** Spin/tilt velocity, degrees per second. */
export interface InertiaState {
  velSpin: number;
  velTilt: number;
}

export const INERTIA_REST: InertiaState = { velSpin: 0, velTilt: 0 };

function clampVel(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-INERTIA_MAX_DEG_S, Math.min(INERTIA_MAX_DEG_S, v));
}

/** Seed an inertia state from a drag's release velocity (clamped to the
 *  flick ceiling). */
export function seedInertia(velSpin: number, velTilt: number): InertiaState {
  return { velSpin: clampVel(velSpin), velTilt: clampVel(velTilt) };
}

/** True while the glide still has somewhere to go. */
export function inertiaActive(s: InertiaState): boolean {
  return Math.abs(s.velSpin) >= INERTIA_STOP_DEG_S || Math.abs(s.velTilt) >= INERTIA_STOP_DEG_S;
}

export interface InertiaStep {
  /** Degrees to add to spin this step. */
  dSpin: number;
  /** Degrees to add to tilt this step (caller clamps tilt to its range). */
  dTilt: number;
  /** The velocity state after this step — store it back. */
  next: InertiaState;
  /** True while the glide continues after this step. */
  active: boolean;
}

/**
 * Advance the glide by dt seconds. The displacement is the exact integral
 * of the exponentially decaying velocity over the step
 * (v·(1−e^(−k·dt))/k), so stepping 1×dt and 2×dt/2 agree — that agreement
 * IS the frame-rate independence. Velocity decays by e^(−k·dt); once both
 * axes fall below the stop threshold the state snaps to rest.
 */
export function stepInertia(s: InertiaState, dt: number): InertiaStep {
  if (!Number.isFinite(dt) || dt <= 0 || !inertiaActive(s)) {
    return { dSpin: 0, dTilt: 0, next: inertiaActive(s) ? s : INERTIA_REST, active: inertiaActive(s) };
  }
  const decay = Math.exp(-INERTIA_DAMPING_PER_S * dt);
  const travel = (1 - decay) / INERTIA_DAMPING_PER_S;
  const dSpin = s.velSpin * travel;
  const dTilt = s.velTilt * travel;
  const raw: InertiaState = { velSpin: s.velSpin * decay, velTilt: s.velTilt * decay };
  const active = inertiaActive(raw);
  return { dSpin, dTilt, next: active ? raw : INERTIA_REST, active };
}
