// ============================================================================
// SPACE STITCH — the Room Doctrine made geography (owner, Nov 21 2026):
//
//   "The universe is built as ROOMS, and A ROOM IS A WHOLE SOLAR
//    SYSTEM — every planet in the system stitched into one continuous
//    space, fly planet to planet, no doors or seams inside the system.
//    Stargates are the only doors between rooms. Wormholes are the
//    wild exception."
//
//   "Space stitches together like the planet did — orbit, the three
//    belts, and the wormhole's mouth are ONE continuous space; a
//    player just flies straight into the asteroids, no belt door, no
//    crossing verb, no frame swap."
//
// BEFORE THIS MODULE, a belt was a separate ledger: its own frame
// (heart at 0,0), entered by a 5-minute transit TIMER started from a
// scan contact, left by a stand button. The planet position froze
// while the belt numbers moved. That scaffolding is RETIRED. A belt
// now STANDS IN the planet frame: its heart at a fixed point of the
// system's sky, its field the disc of BELT_RADIUS_M around it, in the
// orbit band (belts are up there — altitude is the system's third
// axis, and the band is where the rocks are). A ship crosses the rim
// by FLYING across it; her belt-local position is her planet position
// minus the heart — one position, two readings, never a swap.
//
// The wormhole's ENTER survives (her pocket is genuinely another
// space). The cross-server raid wire / piloted ship jump survive
// (planets on other servers — the room's one server seam, running
// invisibly under the flight). Everything else inside the room is
// just flying.
//
// Pure data + pure functions, the sector-scan pattern: the view
// asks which belt a point stands in and translates frames here.
// ============================================================================

import { BELT_RADIUS_M, BELTS_PER_WORLD, beltsOfWorld, spaceBelt, type SpaceBelt } from "./space-belts";
import { ORBIT_ALTITUDE_M } from "./ground/ship-flight";

/** How far the belt hearts stand from the frame origin (the home
 *  anchor), metres — PENCIL. At the ship's 300 mph law base that is
 *  under a minute of honest flight from home: far enough to be a
 *  trip, near enough to be a commute. The three discs (radius
 *  2,600 m) at 120° spacing stand ~12.5 km apart heart-to-heart —
 *  they never touch. */
export const BELT_ORBIT_DIST_M = 7200;

/** A belt heart's bearing, radians — the sector scan's rim bearings
 *  (orbitBeltContacts places belt i at index × 120°, +x east /
 *  +z north, sin/cos the scan's own convention), so the scan's rim
 *  and the sky's truth are the same map. */
export function beltBearingRad(index: number): number {
  return ((index * 120) * Math.PI) / 180;
}

/** A belt's heart in the planet frame (home-anchored metres).
 *  World-free on purpose: the hearts are the SYSTEM's geography,
 *  the same shape over every world — the scan's rim bearings are
 *  index-only for the same reason, and the two must agree. */
export function beltHeart(index: number): { x: number; z: number } {
  const rad = beltBearingRad(index);
  return {
    x: Math.sin(rad) * BELT_ORBIT_DIST_M,
    z: Math.cos(rad) * BELT_ORBIT_DIST_M,
  };
}

/** Every belt of the world WITH its heart — the stitch's census. */
export function stitchedBelts(worldId: string): { belt: SpaceBelt; heart: { x: number; z: number } }[] {
  return beltsOfWorld(worldId).map((belt) => ({ belt, heart: beltHeart(belt.index) }));
}

/** Planet frame → belt-local (the belt frame every belt judge,
 *  scan contact and wormhole spot already reads). */
export function toBeltLocal(heart: { x: number; z: number }, x: number, z: number): { x: number; z: number } {
  return { x: x - heart.x, z: z - heart.z };
}

/** Belt-local → planet frame. */
export function toPlanetPoint(heart: { x: number; z: number }, lx: number, lz: number): { x: number; z: number } {
  return { x: heart.x + lx, z: heart.z + lz };
}

/** Distance from a planet-frame point to a belt's heart. */
export function heartDistance(heart: { x: number; z: number }, x: number, z: number): number {
  return Math.hypot(x - heart.x, z - heart.z);
}

/** THE REGION JUDGE: the belt whose field a planet-frame point
 *  stands in — inside the disc AND in the orbit band. Belts live up
 *  there: below ORBIT_ALTITUDE_M inside a footprint you are over
 *  the planet's surface in the same continuous space, and no belt
 *  holds you. (The pocket is NOT judged here — she is another
 *  space, entered by her ENTER alone.) */
export function beltAtPoint(
  worldId: string,
  x: number,
  z: number,
  altitudeM: number,
): { belt: SpaceBelt; heart: { x: number; z: number }; local: { x: number; z: number } } | null {
  if (altitudeM < ORBIT_ALTITUDE_M) return null;
  // Hearts are arithmetic — the full belt (81 rocks) is built only
  // for the one field she actually stands in; this judge runs on
  // the flight loop's own cadence.
  for (let i = 0; i < BELTS_PER_WORLD; i++) {
    const heart = beltHeart(i);
    if (heartDistance(heart, x, z) <= BELT_RADIUS_M) {
      return { belt: spaceBelt(worldId, i), heart, local: toBeltLocal(heart, x, z) };
    }
  }
  return null;
}

/** Distance to the NEAREST belt rim (negative inside a field) —
 *  the jump drive's proximity judge reads it: near anything real,
 *  you fly on engines. Frame-blind to altitude: a drive cares
 *  about the mass, not the band. */
export function nearestBeltRimM(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < BELTS_PER_WORLD; i++) {
    best = Math.min(best, heartDistance(beltHeart(i), x, z) - BELT_RADIUS_M);
  }
  return best;
}
