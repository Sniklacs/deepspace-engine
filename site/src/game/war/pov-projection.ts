// pov-projection.ts — TRUE first-person perspective for the command-ship
// POV (owner 2026-10-12, phase 2).
//
// Phase 1's "command" camera was the top-down renderer with a vertical
// squash — Hans saw through it instantly: "it doesn't look at all like POV,
// it just zooms in on the map." This module is the real thing: a pinhole
// camera hovering over the field, looking FORWARD. World points project
// through the camera; near troops are large, far troops shrink to the
// horizon, and the ground plane unprojects for tap-to-move.
//
// World frame (unchanged engine units): x east, y SOUTH (screen-like — the
// defender holds the north belt at low y), z up. The field is 1.5×1.5
// engine units; at 500ft per unit the 140ft hover is 0.28 units.
//
// THE GROUND STANDARD (owner verdict 2026-11-01, stranger run on b8cdfd9:
// "POV camera is way too close to the ground" — the 50ft boot-height rig
// read as a turret portrait, not a commander's view): the ship now hovers
// at 140ft with a ~17° downward pitch — the commander's over-shoulder
// seat. These numbers are THE GROUND STANDARD for the beachhead's
// continuous-zoom ladder (owner ruling 2026-11-01): the beachhead camera
// adopts them exactly at the bottom of its zoom.
//
// Pure math only — the renderer (BattleScene) owns the canvas.

/** Feet per engine world unit — the scale the hover height reads in. */
export const POV_FEET_PER_UNIT = 500;
/** The command ship's hover height in feet (THE GROUND STANDARD). */
export const POV_HOVER_FEET = 140;
/** The command ship's hover: 140ft up, in world units. */
export const POV_HOVER_UNITS = POV_HOVER_FEET / POV_FEET_PER_UNIT; // 0.28
/** Cull / full-fog distance in world units (the field diagonal is ~2.12). */
export const POV_MAX_DEPTH = 2.6;

/** The old telescope ceiling (owner 2026-11-10): the zoom-out end of
 *  the travel, back when zoom was an altitude the ship RODE — she rose
 *  to 1,000 ft while the pitch leveled toward overhead. Nov 12 2026 the
 *  owner struck the ride itself (see povVfovForZoom): the ceiling
 *  survives only as the MAGNIFICATION the wide end is equivalent to —
 *  at full pull-back the center of his screen reads at the scale the
 *  1,000 ft seat read at. The ship never goes there any more. */
export const POV_TELESCOPE_FEET = 1000;

/** CAMERA FREEDOM (owner ruling, Nov 2 2026): "some people are going to
 *  want to zoom out far, some are going to want to stay in close, some
 *  players will stay in the mid zone — we don't want to restrict them."
 *  The travel's EQUIVALENCE band: floor 0.10 units (the 50 ft close-in's
 *  magnification — a true close-in a player may CHOOSE; the standard
 *  never sits there) to the ceiling — 500 ft at the Nov 2 ruling, raised
 *  to the 1,000 ft telescope ceiling Nov 10 2026 (see
 *  POV_TELESCOPE_FEET). Since Nov 12 2026 these are scales the
 *  magnification passes through, not altitudes the ship visits; the
 *  ship herself never leaves the Ground Standard (140 ft, pitch 0.30). */
export const POV_ALT_MIN_UNITS = 0.1; // 50 ft
export const POV_ALT_MAX_UNITS = POV_TELESCOPE_FEET / POV_FEET_PER_UNIT; // 1000 ft (telescope ceiling, Nov 10 2026)

/** The zoom store's own fence (battle-scene-ui-store's setZoomLevel). */
const POV_ZOOM_FLOOR = 0.25;
const POV_ZOOM_CAP = 4;
/** Zoom-out exponent, solved from the ends: the zoom floor must land
 *  exactly on the ceiling — HOVER / FLOOR^k = MAX ⇒ k = ln(HOVER/MAX) /
 *  ln(FLOOR) ≈ 1.418 (with the Nov 10 2026 telescope ends). */
const POV_ZOOM_OUT_EXP =
  Math.log(POV_HOVER_UNITS / POV_ALT_MAX_UNITS) / Math.log(POV_ZOOM_FLOOR);

/**
 * The player's zoom level → the altitude the OLD ride assigned it.
 * The zoom level's own fence is the scene store's [0.25, 4]
 * (mode-agnostic); this map spans that whole travel onto the freedom
 * band and passes through the Ground Standard at zoom 1. The two ends
 * demand different steepness — 140→1,000 ft-equivalent happens across
 * zoom-out's travel (1→0.25), 140→50 ft-equivalent across zoom-in's
 * long travel (1→4) — so each side carries its own exponent; both meet
 * exactly at the standard. The clamp is the law: no input reaches past
 * the 50 ft or 1,000 ft EQUIVALENT.
 *
 * Since Nov 12 2026 nothing flies the ship to this altitude — it is
 * kept as the single source of the travel curve, and
 * povVfovForZoom below expresses the same travel as magnification.
 */
export function povAltitudeForZoom(zoomLevel: number): number {
  const uz = Math.max(POV_ZOOM_FLOOR, Math.min(POV_ZOOM_CAP, zoomLevel));
  const alt =
    uz >= 1
      ? POV_HOVER_UNITS / Math.pow(uz, 0.75)
      : POV_HOVER_UNITS / Math.pow(uz, POV_ZOOM_OUT_EXP);
  return Math.max(POV_ALT_MIN_UNITS, Math.min(POV_ALT_MAX_UNITS, alt));
}

/**
 * THE TELESCOPE (owner ruling, Nov 12 2026 — his third word on this:
 * "I don't want it to zoom in like and come down like that. I want to
 * zoom in straight to the target that I'm looking at — it's like in
 * the middle of my screen. Why am I fixed to some kind of hidden
 * line?"). The altitude ride is STRUCK: the ship hovers at the Ground
 * Standard (140 ft) at every zoom, the pitch is the player's own and
 * NEVER follows the zoom, and zoom is pure MAGNIFICATION — the
 * vertical field of view narrows (zoom in) or widens (zoom out) about
 * the screen's exact center. The ground point under the center stays
 * under the center, in place, growing or shrinking around itself —
 * a telescope, not a plane.
 *
 * The travel is the old travel, re-expressed: the magnification at
 * the center ground point equals what the struck altitude ride gave
 * there — POV_HOVER / povAltitudeForZoom(zoom) — so zoom 1 is the
 * graded seat bit-for-bit (vfov = POV_DEFAULTS.vfov), full zoom-in
 * reads at the 50 ft close-in's scale, and full zoom-out at the
 * 1,000 ft ceiling's scale, all without the ship moving a hair.
 */
export function povVfovForZoom(zoomLevel: number): number {
  const mag = POV_HOVER_UNITS / povAltitudeForZoom(zoomLevel);
  return 2 * Math.atan(Math.tan(POV_DEFAULTS.vfov / 2) / mag);
}

/** How far past the field's edge the CENTER of the player's view may
 *  roam, in world units. A hand's breadth — enough to frame an edge,
 *  never enough to get lost in the void past it. */
export const POV_PAN_MARGIN = 0.15;

/**
 * FREE CAMERA pan clamp (owner ruling, Nov 2 2026 — stranger run #2:
 * "I'm bound to the troops… I can't move… I want to be able to back up
 * and see the fucking field"; re-ruled Nov 12 2026 with the telescope:
 * "Why am I fixed to some kind of hidden line or something?"). The
 * ship's ground position is the PLAYER's, set by his drag-scroll and
 * nothing else; this clamp is the only fence.
 *
 * THE FENCE FOLLOWS THE VIEW (Nov 12 2026): what is fenced is the
 * ground point at the CENTER of his screen — the thing he is actually
 * looking at. That point may roam the WHOLE battle area and a hand's
 * breadth past its edge (POV_PAN_MARGIN), at EVERY zoom: one fence,
 * no altitude bands, no hidden lines that move as he zooms. The
 * ship's own position is whatever keeps the center there — she hovers
 * a fixed reach behind the center point along his heading (h and
 * pitch no longer move with zoom, so the reach is constant) — which
 * means the battle area is always reachable at center and the view
 * can never be dragged off into empty void (Wizard philosophy:
 * never lost).
 */
export function clampPovPan(
  x: number,
  y: number,
  cam: Pick<PovCamera, "h" | "pitch" | "heading">,
  fieldW: number,
  fieldH: number,
): { x: number; y: number } {
  // A level or rising eye has no ground point at its center to fence
  // by; fence the ship herself to the field + margin instead. (The
  // battle pitch sits at the 17° standard; this is a guard, not a
  // mode.)
  if (!(cam.pitch > 0.05)) {
    return {
      x: Math.max(-POV_PAN_MARGIN, Math.min(fieldW + POV_PAN_MARGIN, x)),
      y: Math.max(-POV_PAN_MARGIN, Math.min(fieldH + POV_PAN_MARGIN, y)),
    };
  }
  const fx = Math.sin(cam.heading);
  const fy = -Math.cos(cam.heading);
  const reach = cam.h / Math.tan(cam.pitch); // ship → center ground point, horizontal
  const cx = x + fx * reach;
  const cy = y + fy * reach;
  const ccx = Math.max(-POV_PAN_MARGIN, Math.min(fieldW + POV_PAN_MARGIN, cx));
  const ccy = Math.max(-POV_PAN_MARGIN, Math.min(fieldH + POV_PAN_MARGIN, cy));
  return { x: ccx - fx * reach, y: ccy - fy * reach };
}

export interface PovCamera {
  /** Camera ground position (world units). */
  x: number;
  y: number;
  /** Height above the ground plane (world units). */
  h: number;
  /** Heading, radians. 0 = north (−y); positive turns east (right). */
  heading: number;
  /** Pitch DOWN, radians. 0 = level (horizon at screen center). */
  pitch: number;
  /** Vertical field of view, radians. */
  vfov: number;
}

export const POV_DEFAULTS = {
  vfov: 1.0, // ~57° — wide enough to feel present, narrow enough to read
  pitch: 0.3, // ~17° down (GROUND STANDARD): from 140ft the own line reads
  // low in frame, the ground ahead opens up, and the enemy line sits
  // mid-frame at contact distance — horizon still in the upper quarter
  heading: 0,
} as const;

export function createPovCamera(x: number, y: number): PovCamera {
  return {
    x,
    y,
    h: POV_HOVER_UNITS,
    heading: POV_DEFAULTS.heading,
    pitch: POV_DEFAULTS.pitch,
    vfov: POV_DEFAULTS.vfov,
  };
}

/** Focal length in px for a viewport height — the pinhole's scale. */
export function povFocal(viewH: number, vfov: number): number {
  return viewH / 2 / Math.tan(vfov / 2);
}

export interface PovPoint {
  /** Screen position, CSS px. */
  sx: number;
  sy: number;
  /** Forward depth in world units (view-space, post-pitch). */
  depth: number;
  /** Screen px per world unit at this depth — sprite sizing. */
  scale: number;
  /** True when the point is in front of the near plane. */
  visible: boolean;
}

const NEAR = 0.02;

/**
 * Project a world point (wx, wy, wz) to screen. Points behind the camera
 * come back with visible=false and unusable screen coords — never draw
 * them. wz defaults to ground level (0).
 */
export function projectPoint(
  cam: PovCamera,
  viewW: number,
  viewH: number,
  wx: number,
  wy: number,
  wz = 0,
): PovPoint {
  const fx = Math.sin(cam.heading);
  const fy = -Math.cos(cam.heading);
  const rx = Math.cos(cam.heading);
  const ry = Math.sin(cam.heading);
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const dz = wz - cam.h;
  const xc = dx * rx + dy * ry; // lateral (+right)
  const zc = dx * fx + dy * fy; // forward (pre-pitch)
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  const depth = zc * cp - dz * sp;
  const up = zc * sp + dz * cp;
  const f = povFocal(viewH, cam.vfov);
  if (depth <= NEAR) {
    return { sx: 0, sy: 0, depth, scale: 0, visible: false };
  }
  return {
    sx: viewW / 2 + (f * xc) / depth,
    sy: viewH / 2 - (f * up) / depth,
    depth,
    scale: f / depth,
    visible: true,
  };
}

/** Screen y of the horizon line for this camera. */
export function horizonY(cam: PovCamera, viewH: number): number {
  const f = povFocal(viewH, cam.vfov);
  return viewH / 2 - f * Math.tan(cam.pitch);
}

/**
 * Inverse of projectPoint for the GROUND plane (wz = 0): the world point
 * under a screen pixel, or null when the pixel is at/above the horizon
 * (the ray never meets the ground). This is how POV taps become move
 * destinations.
 */
export function unprojectToGround(
  cam: PovCamera,
  viewW: number,
  viewH: number,
  sx: number,
  sy: number,
): { x: number; y: number } | null {
  const f = povFocal(viewH, cam.vfov);
  const a = (sx - viewW / 2) / f; // right, per unit depth
  const b = (viewH / 2 - sy) / f; // up, per unit depth
  const fx = Math.sin(cam.heading);
  const fy = -Math.cos(cam.heading);
  const rx = Math.cos(cam.heading);
  const ry = Math.sin(cam.heading);
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  // View direction back into world: dir = a·right + b·e_up + 1·e_depth,
  // with e_depth = (f·cos p, −sin p) and e_up = (f·sin p, cos p) in
  // (horizontal-forward, z) terms.
  const dirX = a * rx + (b * sp + cp) * fx;
  const dirY = a * ry + (b * sp + cp) * fy;
  const dirZ = b * cp - sp;
  if (dirZ >= -1e-6) return null; // level or rising ray — no ground hit
  const t = cam.h / -dirZ;
  return { x: cam.x + t * dirX, y: cam.y + t * dirY };
}

/**
 * NO atmospheric haze (owner 2026-11-09: "get rid of this fog of war").
 * The depth-haze factor that used to fade the ground and sprites toward
 * a haze color is RETIRED — the battle field renders at full clarity to
 * POV_MAX_DEPTH. Do not reintroduce a depth fade here; the UNSCOUTED
 * intel state is a separate system and is not a visual fade.
 */

/**
 * Screen-space size of a ground-plane circle (radius r at wx, wy) — the
 * ellipse radii for unit rings, blast circles and scorch decals drawn ON
 * the ground. rx from the lateral axis, ry from the forward axis (which
 * foreshortens with the grazing angle). Null when off-camera.
 */
export function groundEllipse(
  cam: PovCamera,
  viewW: number,
  viewH: number,
  wx: number,
  wy: number,
  r: number,
): { sx: number; sy: number; rx: number; ry: number; depth: number } | null {
  const c = projectPoint(cam, viewW, viewH, wx, wy, 0);
  if (!c.visible) return null;
  const fx = Math.sin(cam.heading);
  const fy = -Math.cos(cam.heading);
  const rxP = projectPoint(cam, viewW, viewH, wx + Math.cos(cam.heading) * r, wy + Math.sin(cam.heading) * r, 0);
  const ryP = projectPoint(cam, viewW, viewH, wx + fx * r, wy + fy * r, 0);
  const rx = rxP.visible ? Math.abs(rxP.sx - c.sx) : r * c.scale;
  const ry = ryP.visible ? Math.abs(ryP.sy - c.sy) : r * c.scale * 0.3;
  return { sx: c.sx, sy: c.sy, rx: Math.max(1, rx), ry: Math.max(0.6, ry), depth: c.depth };
}

// ============================================================================
// THE ORBIT (owner ruling, Nov 12 2026 — after grading the telescope:
// "the zoom in and out, okay, that's fine, but the problem is I wanna be
// able to rotate. Why can't I be on an XY axis, be able to rotate up
// around? … That would actually be an X Y and Z. Can I have that? Of
// course I can.")
//
// The camera orbits the ground point at the CENTER of his screen — the
// same point the telescope magnifies and the pan fence fences. Azimuth
// swings the ship AROUND that point through the full 360°; elevation
// tilts the look from a low grazing read across the field to a
// near-top-down one. The ship's position is DERIVED from the center:
// she hangs on a sphere of POV_ORBIT_DIST about it, so the center never
// moves while he swings, the magnification at the center is the same at
// every angle, and at the standard elevation the derivation returns the
// graded seat bit-for-bit (DIST · sin(0.30) = the 140 ft hover exactly).
//
// The geometry stays consistent with everything already pinned because
// height / tan(elevation) = reach identically: clampPovPan,
// unprojectToGround and projectPoint read an orbited camera unchanged.
// ============================================================================

/** The orbit sphere's radius: the standing seat's own distance from the
 *  ground point at its screen center — hover height over sin(pitch) at
 *  the Ground Standard. The seat is a point on this sphere, not a
 *  special case beside it. */
export const POV_ORBIT_DIST = POV_HOVER_UNITS / Math.sin(POV_DEFAULTS.pitch);

/** Elevation travel (radians): a low grazing view across the field … */
export const POV_ORBIT_ELEV_MIN = (5 * Math.PI) / 180;
/** … to a near-top-down read. The standard (17°) sits between them. */
export const POV_ORBIT_ELEV_MAX = (85 * Math.PI) / 180;

/** Gesture rates (PENCILS — the owner's hands grade the feel): a full
 *  360° swing per 720 px of two-finger travel; the full tilt travel per
 *  560 px. */
export const POV_ORBIT_AZ_PER_PX = (Math.PI * 2) / 720;
export const POV_ORBIT_EL_PER_PX = (POV_ORBIT_ELEV_MAX - POV_ORBIT_ELEV_MIN) / 560;

/** Wrap an angle to (−π, π] — azimuth state hygiene, and the shortest
 *  arc between two headings for the ease. */
export function wrapPovAngle(a: number): number {
  let r = a % (Math.PI * 2);
  if (r <= -Math.PI) r += Math.PI * 2;
  else if (r > Math.PI) r -= Math.PI * 2;
  return r;
}

/** The elevation fence: grazing … near-top-down, nothing past either. */
export function clampPovElevation(el: number): number {
  return Math.max(POV_ORBIT_ELEV_MIN, Math.min(POV_ORBIT_ELEV_MAX, el));
}

/** The ship's height above the ground plane at an orbit elevation. */
export function povOrbitHeight(el: number): number {
  return POV_ORBIT_DIST * Math.sin(el);
}

/** Ship → center ground point, horizontal, at an orbit elevation.
 *  Identical to h / tan(el) — the reach clampPovPan already derives. */
export function povOrbitReach(el: number): number {
  return POV_ORBIT_DIST * Math.cos(el);
}

/** The ship's ground position for an orbit state: center point +
 *  azimuth + elevation. She hangs BEHIND the center along the azimuth
 *  (the look runs from her through the center, along the heading). */
export function povOrbitShip(
  cx: number,
  cy: number,
  azimuth: number,
  el: number,
): { x: number; y: number } {
  const reach = povOrbitReach(el);
  return { x: cx - Math.sin(azimuth) * reach, y: cy + Math.cos(azimuth) * reach };
}

/** The ground point at the center of this camera's view — the inverse
 *  of povOrbitShip, read off a live camera (any heading/pitch/height,
 *  orbited or not). This is the point the telescope magnifies, the pan
 *  fence fences, and the orbit swings around. */
export function povOrbitCenter(cam: Pick<PovCamera, "x" | "y" | "h" | "pitch" | "heading">): { x: number; y: number } {
  const reach = cam.h / Math.tan(cam.pitch);
  return { x: cam.x + Math.sin(cam.heading) * reach, y: cam.y - Math.cos(cam.heading) * reach };
}

export interface PovOrbitState {
  /** Azimuth, radians: 0 = the standing north-facing read; positive
   *  turns the look east (right) around the center point. */
  az: number;
  /** Elevation, radians: the look's downward pitch, fenced to
   *  [POV_ORBIT_ELEV_MIN, POV_ORBIT_ELEV_MAX]. */
  el: number;
}

/**
 * The two-finger orbit drag, as a pure reducer (pinned at the state
 * level): the gesture's centroid travel (dcxPx, dcyPx) turns the orbit
 * and NOTHING else. Horizontal travel swings the azimuth, vertical
 * travel tilts the elevation, and each axis is blind to the other —
 * the same separation the pinch keeps (spread → zoom, never orbit).
 * Signs (pencils): drag right, the view swings right around the
 * target; drag UP, the camera climbs toward top-down; drag down, it
 * sinks toward the grazing read.
 */
export function povOrbitDrag(state: PovOrbitState, dcxPx: number, dcyPx: number): PovOrbitState {
  return {
    az: wrapPovAngle(state.az + dcxPx * POV_ORBIT_AZ_PER_PX),
    el: clampPovElevation(state.el - dcyPx * POV_ORBIT_EL_PER_PX),
  };
}
