// burst-gesture.ts — the SWIPE that commands the burst (owner's
// amendment, Oct 27 2026, 04:04 EDT).
//
// The ruling, verbatim in substance: "If you want him in burst speed,
// do a swipe up; if you want to stop him from burst speed, swipe
// down — just in that little frame area. A swipe is a lot easier than
// just pushing and holding." The stick's rim gate was retired by
// that ruling — and then, the same morning (04:18 EDT), the owner
// restored it as a FAILSAFE beside the swipe: "keep the whatever-rod
// as well — that way it's a fail safe." The rim lives in the control
// layer now (read from the stick's magnitude; see ground-model's
// TRIGGERS) and never passes through this module — a held rim is a
// posture, not a gesture — so nothing here changed: the swipe
// remains the latch, and this discriminator's bar stands untouched.
//
// The gesture lives on the MOVEMENT thumb's pointer only (the
// floating joystick, GroundView). It is never fed the look pointer,
// never the mouse (desktop taps Shift), and never the FIRE pad —
// that pointer belongs to a <button> the container input ignores
// before a gesture can start. So by construction no aiming drag and
// no firing hold can reach this module; the discriminator below is
// the second wall, proven against combat-shaped traces in
// burst-gesture.test.ts.
//
// WHY RELEASE-COMMITTED: a flick is classified only when the thumb
// LEAVES the glass. A fast throw that stays down is steering — a man
// slamming the stick forward to run in a fight must never find burst
// he didn't order, because (owner's note, same hour) the swipe WILL
// be used mid-fight: closing, disengaging, flanking. The stamina
// pool is a COMBAT resource — the tank burned crossing the section
// is the tank missing in the fight — so a misfire isn't a hiccup,
// it's a tax the player never agreed to. The bar is zero misfires
// against steering and combat traces, and the price of that bar is
// the two-touch truth of the design: flick (release), then touch
// the stick again to steer on the burst. The latch in ground-model
// holds the order between touches.
//
// The classification measures the gesture's FINAL VERTICAL THROW:
// the segment from the trailing window's extreme point (the lowest
// the thumb sat, for an up-flick) to the release. So a flick thrown
// at the end of a long steer still reads (steer, then command),
// while a throw diluted by slow travel fails on mean velocity —
// only a throw that is fast THROUGHOUT its window passes. A throw
// that ended stale (the thumb stopped, THEN lifted) is a steering
// release, not a command: the travel must still be moving at the
// moment of release.
//
// ALL NUMBERS BELOW ARE PENCIL.

/** Milliseconds the final vertical run may span, at most. PENCIL. */
export const FLICK_MAX_MS = 280;
/** Vertical travel the final run must cover, in px. PENCIL. */
export const FLICK_MIN_DY_PX = 56;
/** Mean vertical speed the final run must sustain, px/s. PENCIL. */
export const FLICK_MIN_VY_PX_S = 400;
/** |dy| must be at least this many times |dx| over the run. PENCIL. */
export const FLICK_VERTICALITY = 2.2;
/** Vertical jitter, in px, that does not break a run's monotonicity
 *  (a thumb on glass is never a ruler). PENCIL. */
export const FLICK_NOISE_PX = 3;
/** The run's last real movement must be within this many ms of the
 *  release, else the throw went stale before the thumb lifted.
 *  PENCIL. */
export const FLICK_TAIL_MS = 90;

export type BurstToggle = "burst-on" | "burst-off";

export interface FlickSample {
  /** Monotonic ms (PointerEvent.timeStamp's clock). */
  t: number;
  /** Container-relative px. */
  x: number;
  y: number;
}

/** Classify a completed gesture's samples. Pure — the same trace
 *  always reads the same way, which is what lets the test battery
 *  prove the discriminator instead of hoping at it. Returns the
 *  toggle the flick commands, or null for "that was steering (or
 *  aiming, or nothing)". Screen y grows downward: up is −y. */
export function classifyFlick(samples: readonly FlickSample[]): BurstToggle | null {
  if (samples.length < 2) return null;
  const end = samples[samples.length - 1];

  // The run's direction: the last vertical movement bigger than the
  // noise band, scanning backward from the release.
  let dir = 0;
  for (let i = samples.length - 1; i > 0; i--) {
    const dy = samples[i].y - samples[i - 1].y;
    if (Math.abs(dy) > FLICK_NOISE_PX) {
      dir = dy < 0 ? -1 : 1;
      break;
    }
  }
  if (dir === 0) return null; // the thumb never really travelled

  // Freshness: that last real movement must be near the release.
  // A throw that stopped and sat before the lift is stale. Find the
  // newest sample that still sat outside the final position's noise
  // band: the thumb left that point on its way into the release, so
  // its timestamp bounds how long the thumb has been still. (If no
  // sample ever sat outside the band, the travel was a within-band
  // creep whose deltas the direction scan already weighed.)
  let lastMoveT = samples[0].t;
  for (let i = samples.length - 1; i > 0; i--) {
    if (Math.abs(samples[i].y - end.y) > FLICK_NOISE_PX) {
      lastMoveT = samples[i].t;
      break;
    }
  }
  if (end.t - lastMoveT > FLICK_TAIL_MS) return null;

  // The throw's start: extend a segment backward from the release
  // while the segment stays THROW-CLEAN — its total BACKTRACK (the
  // largest travel against the throw's direction anywhere inside
  // it, measured against the segment's own running extreme) stays
  // within the noise band, in TOTAL. Per-step tolerance ratchets —
  // a long steer whose every step sits inside the band would
  // accumulate into a fake throw — so the band is spent once,
  // across the whole segment: the re-grip dip before a real throw
  // spends it and stops the extension exactly at the dip, and a
  // steering wander spends it on its first real wiggle. Extending
  // the segment can only grow its backtrack, never shrink it, so
  // the backward walk stops at the first index that breaks the
  // band (or leaves the time window).
  const n = samples.length;
  // suffix extremes + the backtrack of every suffix, in O(n): for
  // an up-flick the backtrack inside [i..n) is the largest RISE —
  // a later sample sitting above an earlier low.
  const backtrack = new Array<number>(n + 1).fill(0);
  {
    let sufExtreme = dir < 0 ? -Infinity : Infinity; // max y (up) / min y (down) of (i, n)
    for (let i = n - 1; i >= 0; i--) {
      const grown =
        dir < 0 ? sufExtreme - samples[i].y : samples[i].y - sufExtreme;
      backtrack[i] = Math.max(backtrack[i + 1], grown === -Infinity ? 0 : grown);
      sufExtreme =
        dir < 0 ? Math.max(sufExtreme, samples[i].y) : Math.min(sufExtreme, samples[i].y);
    }
  }
  let start = n - 1;
  for (let i = n - 2; i >= 0; i--) {
    if (samples[i].t < end.t - FLICK_MAX_MS) break;
    if (backtrack[i] > FLICK_NOISE_PX) break;
    start = i;
  }
  const first = samples[start];
  const dtMs = end.t - first.t;
  if (dtMs <= 0 || dtMs > FLICK_MAX_MS) return null;
  const dy = end.y - first.y;
  const dx = end.x - first.x;
  if (Math.abs(dy) < FLICK_MIN_DY_PX) return null;
  if (Math.abs(dy) / (dtMs / 1000) < FLICK_MIN_VY_PX_S) return null;
  if (Math.abs(dy) < FLICK_VERTICALITY * Math.abs(dx)) return null;
  return dir < 0 ? "burst-on" : "burst-off";
}

/** The live tracker GroundView feeds — joystick pointer only (see
 *  the header: the feeder IS the first discriminator). Samples are
 *  capped to the recent tail: classification only ever reads the
 *  final run, and a long steer shouldn't grow the buffer. */
export class BurstFlickTracker {
  private samples: FlickSample[] = [];
  private active = false;

  down(t: number, x: number, y: number): void {
    this.samples = [{ t, x, y }];
    this.active = true;
  }

  move(t: number, x: number, y: number): void {
    if (!this.active) return;
    this.samples.push({ t, x, y });
    if (this.samples.length > 256) this.samples.splice(0, this.samples.length - 256);
  }

  /** The thumb left the glass: read the gesture, reset, answer. */
  up(t: number, x: number, y: number): BurstToggle | null {
    if (!this.active) return null;
    this.samples.push({ t, x, y });
    const verdict = classifyFlick(this.samples);
    this.active = false;
    this.samples = [];
    return verdict;
  }

  /** The gesture died (pointercancel) — no verdict, ever. */
  cancel(): void {
    this.active = false;
    this.samples = [];
  }
}
