// cloud-deck.ts — THE CLOUD DECK: the fog of war's face on the globe, and
// the mask the camera falls through on its way to the ground.
//
// Hans (Nov 29 2026): "we actually go through basically the atmosphere and
// the fog — we come through the clouds, which would look like more like
// fog of war for us." Two laws live here:
//
// 1. THE DECK IS THE FOG OF WAR. From altitude, cloud cover sits over what
//    the player can't see into; watched/held ground reads CLEAR. The deck
//    is a seeded, stable blob field over the world; cover at a point is
//    the field's density there, PARTED around every watched point the
//    caller supplies (home, own colonies, live battles being watched, the
//    descent destination…). The caller owns the watched list — that list
//    IS the visibility seam: a future fog-of-war/intel build feeds it from
//    real exploration data without touching this math.
//
// 2. THE PASS IS THE MASK. The deck band sits between the low-orbit
//    vantage (bandCenter Z3 = 9, where the camera rests ABOVE the deck
//    and the wash is zero) and the ground band's edge (BAND_Z4 = 14,
//    where the camera is UNDER the deck and the wash is zero again).
//    Between them the wash rises to near-full and falls back — a pure
//    function of scale, so EVERY crossing of the band (staged fall,
//    pinch, wheel, cradle dive, ascent) is masked the same way, and the
//    handoff at the bottom of the fall happens inside the fog, where the
//    eye can't catch a seam.
//
// Pure kernel: no I/O, no DOM, no Date.now(). WorldGlobe draws what these
// functions return (blob sprites blitted at the projected positions).

import { greatCircleDeg } from "../globe-layers";
import { BAND_Z4, smoothstepBand } from "./zoom-bands";
import { LOW_ORBIT_SCALE } from "./descent";

// ---------------------------------------------------------------------------
// The deck band + wash
// ---------------------------------------------------------------------------

/** Top of the deck: just above the low-orbit vantage, so a camera RESTING
 *  at low orbit sits clear above the fog it is about to enter. */
export const CLOUD_DECK_TOP_SCALE = LOW_ORBIT_SCALE + 0.5; // 9.5

/** Bottom of the deck: the ground band's edge — under it, the ground is
 *  simply there, and the wash must be zero (the cradle's INSIDE rests at
 *  exactly this scale and must land clear). */
export const CLOUD_DECK_BOTTOM_SCALE = BAND_Z4; // 14

/** Peak wash opacity mid-pass: the frame is fog, not a hint of fog. */
export const CLOUD_WASH_MAX = 0.94;

/**
 * The pass wash for a camera scale: 0 outside the deck band, rising to
 * CLOUD_WASH_MAX at the band's octave midpoint and falling back to 0 at
 * the bottom. Symmetric — ascending through the deck masks the same way.
 */
export function cloudPassWash(scale: number): number {
  if (!Number.isFinite(scale)) return 0;
  if (scale <= CLOUD_DECK_TOP_SCALE || scale >= CLOUD_DECK_BOTTOM_SCALE) return 0;
  const fromOct = Math.log2(CLOUD_DECK_TOP_SCALE);
  const toOct = Math.log2(CLOUD_DECK_BOTTOM_SCALE);
  const t = (Math.log2(scale) - fromOct) / (toOct - fromOct);
  return Math.pow(Math.sin(Math.PI * Math.max(0, Math.min(1, t))), 1.3) * CLOUD_WASH_MAX;
}

/**
 * The deck layer's own opacity factor by scale: present from orbit
 * (thinner far away — the planet still reads), full through the high and
 * low altitude bands, gone once the camera is under the deck (≥14) and
 * in the system view (<0.62, where there is no surface to fog).
 */
export function cloudDeckAlpha(scale: number): number {
  if (!Number.isFinite(scale)) return 0;
  if (scale < 0.62 || scale >= CLOUD_DECK_BOTTOM_SCALE) return 0;
  if (scale < 1) return 0.3 + 0.2 * smoothstepBand(0.62, 1, scale);
  if (scale < 2) return 0.5 + 0.3 * smoothstepBand(1, 2, scale);
  if (scale < CLOUD_DECK_TOP_SCALE) return 0.8 + 0.2 * smoothstepBand(2, CLOUD_DECK_TOP_SCALE, scale);
  // Inside the deck band the blobs themselves thin out as the wash takes
  // over — by the bottom the fog is a wash, not a texture.
  return 1 - smoothstepBand(CLOUD_DECK_TOP_SCALE, CLOUD_DECK_BOTTOM_SCALE, scale);
}

// ---------------------------------------------------------------------------
// The blob field — seeded, stable, the same sky in every session
// ---------------------------------------------------------------------------

export interface CloudBlob {
  lat: number;
  lon: number;
  /** Angular radius of the puff, degrees. */
  rDeg: number;
  /** Density weight 0..1 — thin wisps and heavy banks share one sky. */
  shade: number;
}

/** Deterministic RNG — the same mulberry32 family the globe's own
 *  procedural detail uses, seeded for the deck alone. */
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildDeck(): CloudBlob[] {
  const rand = mulberry32(0xC10D5);
  const blobs: CloudBlob[] = [];
  for (let i = 0; i < 240; i++) {
    // Latitude biased off the poles (cos-weighted, like real weather
    // bands); longitude uniform.
    const lat = Math.asin(rand() * 2 - 1) * (180 / Math.PI) * 0.92;
    const lon = rand() * 360 - 180;
    blobs.push({
      lat,
      lon,
      rDeg: 6 + rand() * 11,
      shade: 0.35 + rand() * 0.65,
    });
  }
  return blobs;
}

/** The world's cloud field — stable across sessions and frames. */
export const CLOUD_BLOBS: readonly CloudBlob[] = buildDeck();

// ---------------------------------------------------------------------------
// Cover — the fog-of-war law
// ---------------------------------------------------------------------------

/** A point the player has eyes on: cover parts around it. rDeg is the
 *  radius of the clearing. */
export interface WatchedPoint {
  lat: number;
  lon: number;
  rDeg: number;
}

/** The clearing a watched point opens in the deck (PENCIL): battles and
 *  the descent target read through a wider hole than a quiet colony —
 *  the caller picks the radius; this is the default for a watched fight. */
export const WATCHED_CLEARING_DEG = 16;

/**
 * Cloud cover 0..1 at a point: the blob field's combined density there
 * (probabilistic union of every puff covering the point), parted by the
 * watched points — at a watched point's center the cover is ZERO however
 * thick the field is: watched ground reads clear, by law.
 */
export function cloudCoverAt(lat: number, lon: number, watched: readonly WatchedPoint[]): number {
  let clear = 1;
  for (const b of CLOUD_BLOBS) {
    const d = greatCircleDeg(lat, lon, b.lat, b.lon);
    if (d >= b.rDeg) continue;
    const fall = 1 - (d / b.rDeg) ** 2;
    clear *= 1 - b.shade * fall * fall;
  }
  let cover = 1 - clear;
  for (const w of watched) {
    const d = greatCircleDeg(lat, lon, w.lat, w.lon);
    if (d >= w.rDeg) continue;
    // Smooth parting: fully clear at the center, feathered at the rim.
    const part = 1 - smoothstepBand(0, w.rDeg, d);
    cover *= 1 - part;
  }
  return Math.max(0, Math.min(1, cover));
}
