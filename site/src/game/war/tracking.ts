// THE TRACKING LADDER (owner, Nov 12 2026 — the raid kit rulings).
//
// Tracking quality follows the ROUND, not the gun: one set of
// per-weapon-class parameters every fire judge reads — the ground
// judge's turret fire, the vehicle's mounts — instead of per-call-site
// hacks. The ladder, in the owner's words:
//
//   (a) THRESHER rocket salvos SEEK — best against movers.
//   (b) PLASMA LANCE tracks strongly because its round is FAST
//       (minimal lead error).
//   (c) BALLISTIC guns (Thunder, Trebuchet, chaingun class) track
//       WEAKEST — a dodging target beats them most often.
//
// THE MECHANIC (one model, both shot families): a shot is aimed where
// the target STANDS at fire time. While the round flies, the target
// moves on. The round's class decides how much of that flight
// displacement the fire control erases:
//
//   effective displacement = target speed × flight time × (1 − guidance)
//
//   · ARCING guns (splash priced): the splash center stays where it
//     was aimed; the TARGET's pricing position is displaced by the
//     effective displacement along his velocity — the falloff ladder
//     prices the walk-out honestly.
//   · DIRECT guns (body priced): the round either connects or it
//     doesn't — the hit factor is 1 − displacement / DODGE_WINDOW_M,
//     floored: a man who has moved a full dodge window out of the
//     line beats the shot down to the floor, never to zero (spray,
//     luck and shrapnel are real).
//
// A STILL target is never priced: factor 1, displacement 0, and the
// judges consume no rolls for him — standing fire stays bit-identical
// to the pre-ladder judge.
//
// EVERY NUMBER BELOW IS A PENCIL (owner-tunable): projectile speeds
// follow each round's visible nature (rockets correct in flight,
// plasma is near-instant, shells lob slow), guidance follows the
// ladder's order, and the dodge window is one man's evasive step.

import type { TurretKind } from "./beachheads";

/** The three tracking classes, best to worst against a mover. */
export type WeaponTrackingClass = "seeker" | "fast" | "ballistic";

/** Round speed, meters per second — decides flight time, hence how
 *  far a mover walks out while the round is in the air. PENCILS. */
export const TRACKING_PROJECTILE_SPEED_MPS: Record<WeaponTrackingClass, number> = {
  // Salvos visibly home; their flight is the correction's own time.
  seeker: 160,
  // The lance's round is effectively instantaneous at field ranges.
  fast: 900,
  // Lobbed shells and slugs: real time in the air.
  ballistic: 90,
};

/** Direct-fire slug speed (chaingun-class mounts) — faster than a
 *  lobbed shell, still honestly ballistic. PENCIL. */
export const BALLISTIC_SLUG_SPEED_MPS = 260;

/** Fraction of the target's flight displacement the class's fire
 *  control erases. The ladder's order lives here. PENCILS. */
export const TRACKING_GUIDANCE: Record<WeaponTrackingClass, number> = {
  seeker: 0.92,
  fast: 0.5,
  ballistic: 0,
};

/** A target slower than this is standing still for pricing purposes
 *  (posture sway, not a dodge). PENCIL, meters per second. */
export const TRACKING_STILL_MPS = 0.25;

/** The displacement (meters) at which a direct shot is fully dodged
 *  down to its floor. One man's evasive step. PENCIL. */
export const DODGE_WINDOW_M = 5;

/** A dodged direct shot still connects this often at worst (spray,
 *  luck, shrapnel). PENCIL. */
export const TRACKING_HIT_FLOOR = 0.25;

/** Which class a turret kind's round flies as. Non-guns read null —
 *  there is no shot to track. */
export function trackingClassForKind(kind: TurretKind): WeaponTrackingClass | null {
  switch (kind) {
    case "rocket-turret":
      return "seeker"; // The Thresher — salvos seek.
    case "plasma-lance":
      return "fast"; // The fast round — minimal lead error.
    case "thunder-turret":
    case "trebuchet":
    case "chaingun":
    case "flak-turret":
      return "ballistic"; // Shells and slugs — the weakest tracking.
    default:
      return null; // Fields, posts and stores fire no round.
  }
}

/** The vehicle mounts (buggy gun, command ship's gun) are chaingun
 *  family — ballistic class, slug speed. */
export const VEHICLE_MOUNT_TRACKING_CLASS: WeaponTrackingClass = "ballistic";

/** Flight time (seconds) for a round of `cls` over `distM`. Slug
 *  rounds (chaingun-class direct fire) fly at the slug speed. */
export function trackingFlightTimeS(
  cls: WeaponTrackingClass,
  distM: number,
  slug = false,
): number {
  const speed = slug ? BALLISTIC_SLUG_SPEED_MPS : TRACKING_PROJECTILE_SPEED_MPS[cls];
  return distM > 0 ? distM / speed : 0;
}

/** How far (meters) a target moving at `speedMps` effectively walks
 *  out of a shot of class `cls` fired from `distM` — the displacement
 *  the ladder leaves unpriced-corrected. 0 for a still target. */
export function trackingDisplacementM(
  cls: WeaponTrackingClass,
  distM: number,
  speedMps: number,
  slug = false,
): number {
  if (speedMps <= TRACKING_STILL_MPS) return 0;
  const flight = trackingFlightTimeS(cls, distM, slug);
  return speedMps * flight * (1 - TRACKING_GUIDANCE[cls]);
}

/** The direct-fire hit factor (0..1 multiplier on a hit chance) for a
 *  round of class `cls` against a target moving at `speedMps`. 1 for
 *  a still target — standing fire is never taxed. */
export function trackingHitFactor(
  cls: WeaponTrackingClass,
  distM: number,
  speedMps: number,
  slug = false,
): number {
  const disp = trackingDisplacementM(cls, distM, speedMps, slug);
  if (disp <= 0) return 1;
  return Math.max(TRACKING_HIT_FLOOR, 1 - disp / DODGE_WINDOW_M);
}

/** Where a moving target effectively STANDS for splash pricing: his
 *  position displaced along his velocity by the displacement his
 *  class of round leaves uncorrected. Arcing judges splash against
 *  this point; the falloff ladder prices the walk-out. A still
 *  target's point is his own position, unchanged. */
export function trackingDisplacedPos(
  cls: WeaponTrackingClass,
  distM: number,
  x: number,
  z: number,
  vx: number,
  vz: number,
  slug = false,
): { x: number; z: number } {
  const speed = Math.hypot(vx, vz);
  if (speed <= TRACKING_STILL_MPS) return { x, z };
  const flight = trackingFlightTimeS(cls, distM, slug);
  const k = flight * (1 - TRACKING_GUIDANCE[cls]);
  return { x: x + vx * k, z: z + vz * k };
}
