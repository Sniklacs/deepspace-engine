// ground-stick.ts — the VISIBLE STICK (owner's ruling, Nov 2 2026,
// from his grade walk on TEST 4bbbcdf): movement on the ground is a
// joystick the player can SEE — rendered at all times, at a home HE
// chose, in a size, opacity and color HE set. "I don't want to have
// the screen being my movement." The floating-origin stick (spawn
// where the thumb lands, vanish on release) is retired by that
// ruling; this module owns the fixed stick's geometry and dress so
// the view layer stays a thin hand over pure, testable math.
//
// VISIBILITY IS THE POINT (owner, three times): nothing here — and
// nothing in the view — ever fades, dims, hides or auto-collapses
// the stick. The only opacity the stick ever wears is the player's
// own setting. The default dress is built to read at a glance in a
// dark dusk fight frame: a bright ring and a lit knob over a dark
// under-shadow, so it pops on bright lava and black sky alike.
//
// Pure and framework-free: positions in, positions out. The record
// (position/size/opacity/color) lives on the device record
// (game/i18n/device.ts) beside the rest of his ground instruments.

/** Base diameter (px) at size 1.0 — the stick he graded the layout
 *  around (the old floating base was also 112px). */
export const STICK_BASE_PX = 112;
/** Knob diameter (px) at size 1.0. */
export const STICK_KNOB_PX = 48;
/** The knob's travel radius (px) at size 1.0 — full deflection. The
 *  control layer scales it by the stick's size, so the magnitude a
 *  push reads is the same fraction of the rim at every size (the
 *  true-analog contract and the rim-burst threshold are fractions,
 *  never raw pixels). */
export const STICK_TRAVEL_PX = 56;
/** Thumb grace around the base (px): a press this close to the rim
 *  still takes the stick — a thumb is wider than its contact point. */
export const STICK_GRAB_PAD_PX = 18;

/** Size multiplier range (diameter). PENCIL bounds, owner's hands
 *  are the grade: small enough to tuck away, big enough to drive
 *  with a thumb in gloves. */
export const STICK_SIZE_MIN = 0.7;
export const STICK_SIZE_MAX = 1.6;
export const STICK_SIZE_DEFAULT = 1;
/** Opacity range. The floor is HIS choice, never the game's: the
 *  setting may go low because he asked for the dial, but no game
 *  behavior ever moves it. */
export const STICK_OPACITY_MIN = 0.35;
export const STICK_OPACITY_MAX = 1;
export const STICK_OPACITY_DEFAULT = 1;

/** The pickup: hold the stick STILL this long and it lifts into the
 *  hand (then drag it home; release sets it down and saves). A
 *  steering thumb is never still this long inside the slop, so the
 *  pickup can never fire mid-drive; while fighting, the stick only
 *  drives movement — the pickup needs a deliberate still hold. */
export const STICK_PICKUP_MS = 550;
/** Travel (px) under which a held press still counts as "still". */
export const STICK_PICKUP_SLOP_PX = 10;

/** The stick's colors — his shelf. Each entry carries everything
 *  the view paints: the ring, the base tint, the knob's lit gradient
 *  (light → core) and the outer glow. All read against dusk ground
 *  because the dark under-shadow is part of the view's dress. */
export type StickColorKey = "ember" | "emerald" | "sky" | "violet" | "rose" | "bone";
export const STICK_COLOR_KEYS: readonly StickColorKey[] = [
  "ember",
  "emerald",
  "sky",
  "violet",
  "rose",
  "bone",
];
export const STICK_COLOR_DEFAULT: StickColorKey = "ember";

export interface StickColor {
  /** the base's ring (border) */
  ring: string;
  /** the base disc's tint over the dark underlay */
  fill: string;
  /** knob gradient: lit edge → core */
  knobHi: string;
  knobLo: string;
  /** the soft halo the base throws */
  glow: string;
}

export const STICK_COLORS: Record<StickColorKey, StickColor> = {
  ember: {
    ring: "#fbbf24",
    fill: "rgba(245, 158, 11, 0.20)",
    knobHi: "#fde68a",
    knobLo: "#d97706",
    glow: "rgba(245, 158, 11, 0.45)",
  },
  emerald: {
    ring: "#34d399",
    fill: "rgba(52, 211, 153, 0.20)",
    knobHi: "#a7f3d0",
    knobLo: "#059669",
    glow: "rgba(52, 211, 153, 0.45)",
  },
  sky: {
    ring: "#38bdf8",
    fill: "rgba(56, 189, 248, 0.20)",
    knobHi: "#bae6fd",
    knobLo: "#0284c7",
    glow: "rgba(56, 189, 248, 0.45)",
  },
  violet: {
    ring: "#a78bfa",
    fill: "rgba(167, 139, 250, 0.22)",
    knobHi: "#ddd6fe",
    knobLo: "#7c3aed",
    glow: "rgba(167, 139, 250, 0.45)",
  },
  rose: {
    ring: "#fb7185",
    fill: "rgba(251, 113, 133, 0.20)",
    knobHi: "#fecdd3",
    knobLo: "#e11d48",
    glow: "rgba(251, 113, 133, 0.45)",
  },
  bone: {
    ring: "#f8fafc",
    fill: "rgba(248, 250, 252, 0.16)",
    knobHi: "#ffffff",
    knobLo: "#94a3b8",
    glow: "rgba(248, 250, 252, 0.40)",
  },
};

export function isStickColorKey(v: unknown): v is StickColorKey {
  return typeof v === "string" && (STICK_COLOR_KEYS as readonly string[]).includes(v);
}

/** The stick's saved home: its CENTER as fractions of the ground's
 *  width/height, so the home survives rotation and resize shaped
 *  like the screen it was set on. Null on the record = never placed
 *  → the default home below. */
export interface StickHome {
  x: number;
  y: number;
}

/** The stick's full layout as the record resolves it. */
export interface StickSettings {
  size: number;
  opacity: number;
  color: StickColorKey;
  home: StickHome | null;
}

export function stickDiameterPx(size: number): number {
  return STICK_BASE_PX * size;
}

export function stickKnobPx(size: number): number {
  return STICK_KNOB_PX * size;
}

/** Full-deflection travel (px) at this size. */
export function stickTravelPx(size: number): number {
  return STICK_TRAVEL_PX * size;
}

/** Keep a center (px) far enough inside a w×h ground that the whole
 *  base (plus a breath of margin) stays on the glass. On a ground
 *  smaller than the base, the center is the ground's center. */
export function clampStickCenter(
  cx: number,
  cy: number,
  size: number,
  w: number,
  h: number,
): { x: number; y: number } {
  const r = stickDiameterPx(size) / 2 + 4;
  const x = w <= r * 2 ? w / 2 : Math.min(w - r, Math.max(r, cx));
  const y = h <= r * 2 ? h / 2 : Math.min(h - r, Math.max(r, cy));
  return { x, y };
}

/** The default home, in px, for a player who never placed the
 *  stick: low on the left, under the posture stack (its foot stands
 *  160px off the bottom), clear of the bottom-center hint and of
 *  the fire pad on the right. Center ≈ (92px, 108px off the floor). */
export function defaultStickCenterPx(size: number, w: number, h: number): { x: number; y: number } {
  return clampStickCenter(92, h - 108, size, w, h);
}

/** The stick's center (px) on a w×h ground: the saved home when he
 *  placed it, the default when he didn't — always fully on-glass. */
export function stickCenterPx(
  s: StickSettings,
  w: number,
  h: number,
): { x: number; y: number } {
  if (!s.home) return defaultStickCenterPx(s.size, w, h);
  return clampStickCenter(s.home.x * w, s.home.y * h, s.size, w, h);
}

/** Did this press land on the stick? The base plus the thumb's
 *  grace — presses anywhere else are never movement (the ruling). */
export function stickHit(
  s: StickSettings,
  w: number,
  h: number,
  x: number,
  y: number,
): boolean {
  const c = stickCenterPx(s, w, h);
  const r = stickDiameterPx(s.size) / 2 + STICK_GRAB_PAD_PX;
  return Math.hypot(x - c.x, y - c.y) <= r;
}

/** A center (px) back into the record's fractions (4 decimals —
 *  sub-pixel homes are a fiction the record doesn't need). */
export function stickHomeFromCenter(cx: number, cy: number, w: number, h: number): StickHome {
  const round = (v: number) => Math.round(v * 10000) / 10000;
  return {
    x: w > 0 ? round(Math.min(1, Math.max(0, cx / w))) : 0.5,
    y: h > 0 ? round(Math.min(1, Math.max(0, cy / h))) : 0.5,
  };
}
