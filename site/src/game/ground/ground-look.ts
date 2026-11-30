// ground-look.ts — the look pipeline between the player's hand and
// the hero's eyes (ground controls build, Nov 2 2026 — the owner's
// CoD-ease bar; spec = the audit checkpoint's Slice 4 + Slice 5).
//
// THE PROBLEM IT SOLVES: one fixed rate can't be both a sniper's
// nudge and a 180° turn. The audit drove the old direct application:
// micro-aim was perfect (nine 2px nudges = nine exact 0.5° steps) but
// a half-turn cost ≈731px ≈ 1.9 screen widths, and pitch stopped at
// ±18°. So: the BASE RATE DOES NOT MOVE — instead, fast drags earn a
// multiplier (the acceleration curve), and every delta rides a short
// smoothing spring so high-rate application never steps.
//
// Pure and framework-free: the view pushes raw pointer deltas with
// their timestamps, and drains the state once per frame. The drain is
// INTEGRAL-PRESERVING — the spring only decides WHEN rotation lands,
// never how much: the total applied always equals the total pushed
// (times the accel multiplier each delta earned at push time).
//
// Every number here is PENCIL (the audit spec's word) until the
// owner's own hands grade them.

/** rad of yaw per pixel of drag — the rate the audit PROVED at micro
 *  scale (0.5° per 2px nudge). It stays. */
export const LOOK_YAW_RATE = 0.0043;
/** rad of pitch per pixel of drag (existing code fact, unchanged). */
export const LOOK_PITCH_RATE = 0.003;
/** Drag speed (px/ms) at or below which the multiplier is 1.0 — slow
 *  hands get the proven rate, exactly. PENCIL. */
export const LOOK_ACCEL_KNEE = 0.35;
/** Drag speed at which the multiplier tops out. PENCIL. */
export const LOOK_ACCEL_FULL = 1.4;
/** The top multiplier. A hard 180° swipe (≥1.4 px/ms) then costs
 *  ≈ π / (0.0043 × 2.2) ≈ 332px ≈ one screen width. PENCIL. */
export const LOOK_ACCEL_MAX = 2.2;
/** The smoothing spring's time constant. Kills per-event stepping at
 *  high rates; a settled drag's tail lands within ~3τ ≈ 90ms.
 *  PENCIL. */
export const LOOK_SMOOTH_TAU_MS = 30;
/** How far back drag speed is sampled when a delta lands. PENCIL. */
export const LOOK_SPEED_WINDOW_MS = 80;
/** Pitch clamp: ±80° (was ±18° / 0.32 rad — at 18° the hero could
 *  not look up at trebuchet shells in flight, which the owner ruled
 *  must be SEEN). PENCIL. */
export const PITCH_LIMIT = 1.4;

/** AIM FRICTION (Slice 5) — the look slows as the crosshair closes
 *  on a body. Friction ONLY: no magnetism, no pull — the player's
 *  line stays theirs; the rate just brakes so a small far target can
 *  be settled on instead of skated across. PENCIL. */
/** crosshair inside the target's projected box → rate × this */
export const AIM_FRICTION_IN = 0.45;
/** crosshair within the margin of the box → rate × this */
export const AIM_FRICTION_NEAR = 0.55;
/** the margin around the box that counts as "near", in CSS px */
export const AIM_FRICTION_MARGIN_PX = 12;

export function lookAccelMultiplier(speedPxPerMs: number): number {
  if (!(speedPxPerMs > LOOK_ACCEL_KNEE)) return 1;
  if (speedPxPerMs >= LOOK_ACCEL_FULL) return LOOK_ACCEL_MAX;
  const t = (speedPxPerMs - LOOK_ACCEL_KNEE) / (LOOK_ACCEL_FULL - LOOK_ACCEL_KNEE);
  return 1 + (LOOK_ACCEL_MAX - 1) * t;
}

export interface LookState {
  /** residual pixels not yet applied (already accel-scaled) */
  rx: number;
  ry: number;
  /** recent pushes as (timestamp ms, cumulative |delta| px) — the
   *  speed sampler's memory; pruned to the window + one anchor */
  samples: Array<{ t: number; cum: number }>;
  cum: number;
}

export function createLookState(): LookState {
  return { rx: 0, ry: 0, samples: [], cum: 0 };
}

/** One raw pointer delta lands. Its speed is read off the recent
 *  stream (this delta included), the curve prices it, and the priced
 *  delta joins the residual the frame drain will apply. */
export function pushLookDelta(st: LookState, dx: number, dy: number, nowMs: number): void {
  st.cum += Math.hypot(dx, dy);
  st.samples.push({ t: nowMs, cum: st.cum });
  // Keep one anchor at or before the window's edge, drop the rest of
  // the old stream — the sampler never needs more.
  const edge = nowMs - LOOK_SPEED_WINDOW_MS;
  while (st.samples.length > 2 && st.samples[1].t <= edge) st.samples.shift();
  let anchor = st.samples[0];
  for (const s of st.samples) {
    if (s.t <= edge) anchor = s;
    else break;
  }
  const span = Math.max(1, nowMs - anchor.t);
  const speed = (st.cum - anchor.cum) / span;
  const m = lookAccelMultiplier(speed);
  st.rx += dx * m;
  st.ry += dy * m;
}

/** Drain one frame's worth of the residual through the spring.
 *  Returns the pixels to apply this frame; the unapplied remainder
 *  stays in the state, so nothing is ever lost — a sub-visible tail
 *  (< 0.01px) snaps shut so the eyes truly settle. */
export function stepLook(st: LookState, dtMs: number): { dx: number; dy: number } {
  if (dtMs <= 0) return { dx: 0, dy: 0 };
  const alpha = 1 - Math.exp(-dtMs / LOOK_SMOOTH_TAU_MS);
  let dx = st.rx * alpha;
  let dy = st.ry * alpha;
  if (Math.abs(st.rx - dx) < 0.01) dx = st.rx;
  if (Math.abs(st.ry - dy) < 0.01) dy = st.ry;
  st.rx -= dx;
  st.ry -= dy;
  return { dx, dy };
}

/** Clamp a pitch to the ground's limit (±80°). */
export function clampPitch(pitch: number): number {
  return Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
}
