// ===========================================================================
// FLAG WAVE — the pure math of a flying banner (skin-show build, Nov 15
// 2026; owner condition Nov 13 2026: a banner that waves wrong does not
// ship — the motion must be a real wave, smooth and eased, never a
// jitter or a static picture pretending).
//
// The ground renderer draws a flag as vertical stripes of the banner
// painting. Each stripe is displaced along the flag's fly direction by
// a travelling sine wave: the displacement grows from the hoist (the
// pole edge, pinned) to the fly end (free), the phase travels outward,
// and a slower second harmonic keeps the motion from reading as a
// machine. Everything here is a pure function of (time, geometry) so
// the wave can be pinned by tests — the renderer's job is only to
// project and blit the stripes this module places.
//
// Eased, per the standing animation law: the amplitude envelope is a
// smoothstep from hoist to fly, so the cloth leaves the pole cleanly
// and the free end carries the motion — how a real banner behaves.
// ===========================================================================

/** Stripes a flag is drawn in. Enough for a smooth wave at flagpole
 *  size; the whip banner uses the same count at smaller scale. */
export const FLAG_STRIPES = 12;

/** Wave travel speed, radians per second of the primary harmonic. */
export const FLAG_WAVE_SPEED = 5.2;

/** Peak displacement of the fly end, as a fraction of flag WIDTH.
 *  A banner in a working breeze, not a storm: the end swings about a
 *  fifth of the cloth's length. */
export const FLAG_WAVE_AMP = 0.2;

/** Smoothstep envelope: 0 at the hoist, 1 at the fly end. */
export function flagEnvelope(u: number): number {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
}

/**
 * One stripe's placement.
 * @param u      stripe centre along the cloth, 0 (hoist) → 1 (fly)
 * @param tSec   time in seconds (any steady clock)
 * @param widthM flag width in metres (the fly direction's length)
 * @returns displacement along the fly-perpendicular axis, in metres —
 *          the renderer adds it to the stripe's projected position,
 *          and a smaller vertical lift that sells the cloth's billow.
 */
export function flagStripeOffset(u: number, tSec: number, widthM: number): { sway: number; lift: number } {
  const env = flagEnvelope(u);
  const phase = tSec * FLAG_WAVE_SPEED - u * 4.4;
  const sway = Math.sin(phase) * FLAG_WAVE_AMP * widthM * env;
  // The second harmonic: slower, smaller, out of step — the billow.
  const lift = Math.sin(phase * 0.5 + 1.3) * FLAG_WAVE_AMP * 0.32 * widthM * env;
  return { sway, lift };
}

/** The source slice of the banner painting one stripe draws: stripe i
 *  of n takes its proportional slice — the painting is never stretched,
 *  only displaced (the wave moves cloth, it does not redraw it). */
export function flagStripeSrc(i: number, n: number, srcW: number): { sx: number; sw: number } {
  const sw = srcW / n;
  return { sx: i * sw, sw };
}
