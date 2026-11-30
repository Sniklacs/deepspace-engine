// Spatial audio mappings — pure, unit-tested, no audio nodes.
//
// Owner doctrine (2026-10-05): "Sound is animation: distant bombardment
// sounds distant, T4s sniping crack." Distance entered the battle mix
// first (blastGain / blastCutoff in game/war/battle-sfx.ts — gain and
// low-end falloff with range). This module adds the missing half —
// DIRECTION — plus the listener pose the first-person ground layer
// (branch fps-ground) calls with: positional audio from the hero's
// ears is that layer's native mode, so everything here is a function
// of an event position and a listener pose, never of a camera widget.
//
// Heading convention: a listener's heading is the direction they face,
// in radians, measured exactly like Math.atan2(dy, dx) in world
// coordinates (the scene's world: x right, y down — so heading 0 faces
// +x, +π/2 faces +y/down-screen). A ground client measures its hero's
// facing in the same convention and passes it straight through.

/** Where the ears are. `heading` undefined = the top-down Helm view,
 *  where left/right is simply where the event sits across the view. */
export interface ListenerPose {
  x: number;
  y: number;
  heading?: number;
  /** Audible view radius in world units (the distance normalizer).
   *  Callers supply it; battle-sfx falls back to its camera radius. */
  radius?: number;
  /** True when the ears are down in the dirt (the ground layer) —
   *  near-field punch hits harder there, as it does for the scene's
   *  ground camera. Implied by a heading when omitted. */
  ground?: boolean;
}

/** Stereo pan is a -1..1 law. Non-finite input fails to center — a
 *  broken position must never hard-pan the war into one ear. */
export function clampPan(p: number): number {
  if (!Number.isFinite(p)) return 0;
  return Math.min(1, Math.max(-1, p));
}

/** Top-down (Helm) pan: the event reads left/right by its horizontal
 *  offset from the listener, in view radii, saturated at the edges. */
export function panTopDown(dx: number, radius: number): number {
  const r = Math.max(0.05, radius);
  return clampPan(dx / r);
}

/** Ground (first-person) pan: the sine of the relative bearing — ahead
 *  0, hard right +1, hard left −1, directly behind 0 (the behind-dull
 *  below separates front from back; sine alone cannot). */
export function panBearing(relBearing: number): number {
  return clampPan(Math.sin(relBearing));
}

/** Relative bearing from listener to event, heading-relative. */
export function relBearing(ex: number, ey: number, l: ListenerPose): number {
  return Math.atan2(ey - l.y, ex - l.x) - (l.heading ?? 0);
}

/** Pinna shadow: sound behind the listener loses top end before it
 *  reaches the ear. 1 ahead, easing to 0.7 directly behind. With pan
 *  this makes front/back readable in plain stereo: behind you is
 *  centered but DULL, ahead of you is centered and bright. */
export function behindDull(rel: number): number {
  const c = Math.cos(rel);
  return c >= 0 ? 1 : 1 + 0.3 * c;
}

/** The pan for an event at (ex, ey) heard from a listener pose. */
export function eventPan(ex: number, ey: number, l: ListenerPose, radius: number): number {
  if (l.heading === undefined) return panTopDown(ex - l.x, radius);
  return panBearing(relBearing(ex, ey, l));
}

/** The behind-the-ears dull factor for an event (1 in the Helm view —
 *  a holomap has no back of the head). */
export function eventBehindDull(ex: number, ey: number, l: ListenerPose): number {
  if (l.heading === undefined) return 1;
  return behindDull(relBearing(ex, ey, l));
}

/** Deterministic jitter stream (mulberry32). Battle SFX seeds every
 *  event from a rolling counter, so no two explosions are the same
 *  sound — yet a given seed always renders the same recipe, which is
 *  what lets tests and the measurement script hold the variation
 *  accountable instead of trusting Math.random. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Multiplicative jitter: center × (1 ± spread), drawn from the stream. */
export function jit(rng: () => number, center: number, spread: number): number {
  return center * (1 + (rng() * 2 - 1) * spread);
}
