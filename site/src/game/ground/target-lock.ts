// TARGET LOCK — vehicle guns only (owner, Nov 12 2026 — the raid
// kit law). Troops are excluded: they are ORDERED, not driven. This
// lock belongs to the two driven seats — the command ship's guns and
// the buggy's mount.
//
// THE LAW, as ruled:
//   · The player designates a target the standing way (a radar tap /
//     the spoke designation — ground-optics' RadarDesignation). A
//     designation that names a BODY (memberId set) can seed a lock;
//     a PRESENCE designation never can — presence is not a firing
//     solution, here as everywhere.
//   · While the lock stands, the vehicle's guns TRACK the target:
//     shots resolve against the locked body while it is in weapon
//     range and line of sight — the crosshair does not have to hold
//     the body (that is what tracking MEANS).
//   · FIRE STAYS MANUAL. The lock never pulls the trigger: the
//     player's fire control (held trigger, or his own auto-fire
//     latch) fires exactly as before; the lock only chooses and
//     holds the target. Hand-aim is fully available and unaffected
//     the moment no lock stands.
//   · The lock STRAINS and SLIPS against dodging, fast-crossing
//     targets: crossing speed builds strain, strain taxes the shot
//     (the ladder's ballistic price, partially recovered by the
//     tracking, then taxed by the strain).
//   · The lock BREAKS on cover (line of sight lost), on range exit,
//     and when the target goes down. A break is reported with its
//     reason — the player is told why his guns let go.
//
// The state is a small record the view holds; every function here is
// pure. ALL NUMBERS ARE PENCILS.

import {
  trackingHitFactor,
  VEHICLE_MOUNT_TRACKING_CLASS,
} from "../war/tracking";

/** Crossing speed (m/s across the line of fire) at which strain
 *  builds at full rate. PENCIL. */
export const LOCK_STRAIN_REF_MPS = 6;
/** Seconds of full-rate crossing to strain a lock out completely.
 *  PENCIL. */
export const LOCK_STRAIN_BUILD_S = 1.2;
/** How fast strain bleeds off when the target stops crossing
 *  (fraction of full strain per second). PENCIL. */
export const LOCK_STRAIN_DECAY_PER_S = 0.6;
/** The most strain may tax a locked shot's hit factor. PENCIL. */
export const LOCK_STRAIN_MAX_CUT = 0.45;
/** How much of the ladder's motion loss the tracking recovers: the
 *  locked factor is the ladder factor scaled by this, capped at 1 —
 *  a tracked gun beats a hand-swung gun against a mover, and never
 *  beats certainty against a still target. PENCIL. */
export const LOCK_TRACK_RECOVERY = 1.35;

/** The ship's guns carry no range gate of their own (altitude is
 *  their gate) — the LOCK still needs an honest reach: the ground
 *  field's own span. Beyond it there is nothing on this ground to
 *  hold. PENCIL. */
export const SHIP_LOCK_RANGE_M = 500;

export interface VehicleLock {
  /** The locked member's id (a body — never a presence). */
  targetId: string;
  /** 0..1 — how hard the target's motion is working the lock. */
  strain01: number;
  /** Seconds this lock has continuously stood (the view's break
   *  announcements read it — a flicker is not a loss worth a line). */
  heldS: number;
}

export type LockBreakReason = "cover" | "range" | "down" | "lost" | "scrambled";

/** Acquire a lock on a designated body. */
export function acquireLock(targetId: string): VehicleLock {
  return { targetId, strain01: 0, heldS: 0 };
}

/** Acquire against a target whose fit is known: a SCRAMBLER carrier
 *  (the ANTI family, modifiers.ts — Hans Nov 21 2026) refuses the
 *  lock whole — acquisition returns null, the guns never take hold. */
export function acquireLockOn(
  targetId: string,
  opts?: { scrambled?: boolean },
): VehicleLock | null {
  if (opts?.scrambled) return null;
  return acquireLock(targetId);
}

/** The target's speed ACROSS the line of fire (m/s) — the component
 *  of his velocity perpendicular to the vehicle→target line. Radial
 *  motion (charging the gun, fleeing it) does not strain a lock;
 *  crossing does. */
export function crossingSpeedMps(
  vehX: number, vehZ: number,
  t: { x: number; z: number; vx: number; vz: number },
): number {
  const dx = t.x - vehX;
  const dz = t.z - vehZ;
  const dist = Math.hypot(dx, dz);
  if (dist <= 0.001) return 0;
  const ux = dx / dist;
  const uz = dz / dist;
  // Lateral component = velocity minus its projection on the line.
  const radial = t.vx * ux + t.vz * uz;
  const latX = t.vx - radial * ux;
  const latZ = t.vz - radial * uz;
  return Math.hypot(latX, latZ);
}

/** Step the lock one frame. Returns the surviving lock (or null)
 *  and, when it broke, the reason. The caller supplies the LOS
 *  verdict from the fight judge's own sight law — the lock invents
 *  no second opinion about cover. */
export function stepVehicleLock(
  lock: VehicleLock,
  ctx: {
    vehX: number;
    vehZ: number;
    /** The mount's reach — the lock holds only inside it. */
    rangeM: number;
    /** The locked body, resolved live this frame; null when gone. */
    target: { id: string; x: number; z: number; vx: number; vz: number; dead: boolean } | null;
    /** The judge's sight verdict vehicle→target this frame. */
    losClear: boolean;
    /** The target carries a fitted SCRAMBLER (modifiers.ts): the lock
     *  cannot hold on her — it breaks "scrambled" the moment the
     *  judge steps it, whatever the range or the sight line says. */
    targetScrambled?: boolean;
    dtS: number;
  },
): { lock: VehicleLock | null; broke?: LockBreakReason } {
  const t = ctx.target;
  if (!t) return { lock: null, broke: "lost" };
  if (t.dead) return { lock: null, broke: "down" };
  if (ctx.targetScrambled) return { lock: null, broke: "scrambled" };
  const dist = Math.hypot(t.x - ctx.vehX, t.z - ctx.vehZ);
  if (dist > ctx.rangeM) return { lock: null, broke: "range" };
  if (!ctx.losClear) return { lock: null, broke: "cover" };
  const cross = crossingSpeedMps(ctx.vehX, ctx.vehZ, t);
  let strain = lock.strain01;
  if (cross > 0.25) {
    strain += (ctx.dtS * (cross / LOCK_STRAIN_REF_MPS)) / LOCK_STRAIN_BUILD_S;
  } else {
    strain -= ctx.dtS * LOCK_STRAIN_DECAY_PER_S;
  }
  return {
    lock: {
      targetId: lock.targetId,
      strain01: Math.max(0, Math.min(1, strain)),
      heldS: lock.heldS + Math.max(0, ctx.dtS),
    },
  };
}

/** The hit factor a locked shot prices: the tracking ladder's
 *  ballistic price against the target's whole motion (war/tracking),
 *  partially recovered by the tracking itself, then taxed by the
 *  lock's strain. 1 against a still, unstrained target. */
export function lockHitFactor(
  lock: VehicleLock,
  distM: number,
  targetSpeedMps: number,
): number {
  const ladder = trackingHitFactor(VEHICLE_MOUNT_TRACKING_CLASS, distM, targetSpeedMps, true);
  const tracked = Math.min(1, ladder * LOCK_TRACK_RECOVERY);
  return tracked * (1 - LOCK_STRAIN_MAX_CUT * lock.strain01);
}

/** The hit factor an UNLOCKED vehicle shot prices — the plain ladder
 *  (the mount is ballistic class; a mover beats it most often). */
export function unlockedMountHitFactor(distM: number, targetSpeedMps: number): number {
  return trackingHitFactor(VEHICLE_MOUNT_TRACKING_CLASS, distM, targetSpeedMps, true);
}
