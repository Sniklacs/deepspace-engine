// THE VIEW SCALE — the ground projection's framing (pure math).
//
// THE POV PULL-BACK (owner ruling, Nov 9 2026, his words): "our POV
// is too close… everything is just too big… that's what's causing a
// lot of our pixelation… bring our point of view back… in the
// settings, normal — fuck normal, go to point 5."
//
// The knob, found not guessed: the ground raycaster's ONE projection
// scale, proj = (W/2) / tan(FOV/2) (GroundView.tsx), sets the
// apparent size of everything on every ground surface — figures,
// turrets, walls, the floor, the sky. There is no other magnification
// in the rig: the first camera sits in the hero's eyes, the third on
// a 6.5 m boom, and neither changes scale (position is not zoom).
//
// THE LAW AS BUILT: the DEFAULT framing renders the world at
// VIEW_SCALE_DEFAULT = 0.5× its former apparent size — a wider field
// of view at the same camera, so sprites and paintings stand at or
// under their painted size instead of blown past it (the pixelation
// mechanism he named), and the screen breathes. His cockpits are
// protected by the same words ("we can still build the cockpits and
// everything") — the dash is furniture with no projection of its own
// and does not read this module.
//
// THE BAND: a view scale is a pure multiplier on the base projection
// (apparent size is exactly linear in it). The default sits at the
// pulled-back end of the band; the top of the band is 1.0 — the old
// "normal" framing — so pushing IN still reaches the old close
// framing exactly. The rig carries no in-session view-zoom input
// today (the camera control is the first/third toggle); the band is
// named here so the Settings dial his words reach for has rails to
// bind to.

/** The base field of view (rad) — the framing the game shipped with
 *  (≈72°), now the band's zoomed-in end (view scale 1.0). */
export const BASE_FOV = 1.25;

/** THE DEFAULT VIEW SCALE (owner ruling, Nov 9 2026): the world
 *  renders at half its former apparent size with no zoom input. */
export const VIEW_SCALE_DEFAULT = 0.5;

/** The pulled-back end of the view band — where the default sits. */
export const VIEW_SCALE_MIN = 0.5;

/** The pushed-in end of the view band: the old close framing. */
export const VIEW_SCALE_MAX = 1;

/** A view scale clamped to the band. */
export function clampViewScale(viewScale: number): number {
  if (!Number.isFinite(viewScale)) return VIEW_SCALE_DEFAULT;
  return Math.min(VIEW_SCALE_MAX, Math.max(VIEW_SCALE_MIN, viewScale));
}

/**
 * The field of view (rad) that renders the world at `viewScale`× its
 * base apparent size: apparent height is (W/2)·s/tan(BASE_FOV/2), so
 * the FOV whose tan-half is the base's divided by s.
 */
export function viewFov(viewScale: number): number {
  const s = clampViewScale(viewScale);
  return 2 * Math.atan(Math.tan(BASE_FOV / 2) / s);
}

/** The renderer's projection scale (buffer px) at a view scale. */
export function projectionScale(bufW: number, viewScale: number): number {
  return (Math.max(1, bufW) / 2 / Math.tan(BASE_FOV / 2)) * clampViewScale(viewScale);
}

/**
 * The on-screen height (buffer px) of a `heightM`-tall object whose
 * perpendicular depth is `depthPerpM` — the figure pass's own formula
 * (topY/botY ride (height × proj) / depthPerp).
 */
export function apparentHeightPx(
  heightM: number,
  depthPerpM: number,
  bufW: number,
  viewScale: number,
): number {
  if (depthPerpM <= 0) return Infinity;
  return (heightM * projectionScale(bufW, viewScale)) / depthPerpM;
}
