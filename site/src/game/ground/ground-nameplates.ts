// ============================================================================
// GROUND NAMEPLATES — who's who on the ground (owner ruling, Hans, Nov 2
// 2026 grade walk): "I'm going to have to have a name above my head, and
// everybody else out here is going to have to have a name so we know who's
// who out here."
//
// This module is the pure plate LOGIC — which figures earn a plate, at
// what strength, and how stacked plates resolve — with no canvas in it,
// so the suite can pin the doctrine. GroundView does the drawing: it
// collects candidates during its figure passes, asks here, and paints
// the result on the frame buffer in one pass (no DOM churn — performance
// is the standing priority).
//
// The doctrine, in the owner's terms:
//   · Every HERO wears his name. In this scene the only hero figure is
//     the player's own (third person) — his plate never fades.
//   · His troops read by SQUAD and KIND ("Squad 1 · Bulwark") — the
//     same words the radio answers to. Plates fade with distance.
//   · Enemy troops read by KIND only, and only when the game's own
//     sight doctrine would show them: inside SIGHT_RANGE_M (the party's
//     sight constant — a squad reports only what it can see), or
//     ENGAGED (firing / hit within the last moments — a machine that is
//     shooting at you has announced itself). No X-ray names: the view
//     additionally depth-tests each plate against the wall pass, so a
//     figure hidden by a bunker wears no floating label.
// ============================================================================

import { SIGHT_RANGE_M } from "./ground-party";

export type PlateTone = "hero" | "ally" | "enemy";

export interface PlateCandidate {
  key: string;
  text: string;
  tone: PlateTone;
  /** World distance from the hero, meters. */
  dist: number;
  /** Enemy only: in the fight right now (fired or was hit recently). */
  engaged?: boolean;
  /** Own squads: 0..1 health — the plate grows a hurt strip under 1. */
  hp01?: number;
}

export interface PlateSpec {
  key: string;
  text: string;
  tone: PlateTone;
  /** 0..1 — the view multiplies its paint alpha by this. */
  alpha: number;
  hp01?: number;
}

/** How long after an enemy last fired / was hit it counts as ENGAGED. */
export const ENGAGED_WINDOW_S = 2.5;

/** Own troops: full strength to here, gone by the far edge. */
export const ALLY_FADE_START_M = 30;
export const ALLY_FADE_END_M = 80;

/** Enemies: full strength to here, fading to a floor at sight's edge. */
export const ENEMY_FADE_START_M = 45;
export const ENEMY_ALPHA_FLOOR = 0.45;

function fade(dist: number, start: number, end: number, floor: number): number {
  if (dist <= start) return 1;
  if (dist >= end) return floor;
  return 1 - (1 - floor) * ((dist - start) / (end - start));
}

/** The gate + fade rules, applied to one frame's candidates. Returns
 *  only the plates that should be drawn, in the order given (the view
 *  passes hero first, then squads, then enemies — layout priority). */
export function plateSpecs(cands: readonly PlateCandidate[]): PlateSpec[] {
  const out: PlateSpec[] = [];
  for (const c of cands) {
    if (c.tone === "hero") {
      // His own name never fades and is never gated.
      out.push({ key: c.key, text: c.text, tone: c.tone, alpha: 1, hp01: c.hp01 });
    } else if (c.tone === "ally") {
      const alpha = fade(c.dist, ALLY_FADE_START_M, ALLY_FADE_END_M, 0);
      if (alpha <= 0) continue;
      out.push({ key: c.key, text: c.text, tone: c.tone, alpha, hp01: c.hp01 });
    } else {
      // Enemy: sight doctrine or engagement, nothing else earns a name.
      if (!c.engaged && c.dist > SIGHT_RANGE_M) continue;
      const alpha = c.engaged
        ? 1
        : fade(c.dist, ENEMY_FADE_START_M, SIGHT_RANGE_M, ENEMY_ALPHA_FLOOR);
      out.push({ key: c.key, text: c.text, tone: c.tone, alpha, hp01: c.hp01 });
    }
  }
  return out;
}

// ---- layout: plates must never stack into soup -----------------------------

export interface PlateBox {
  key: string;
  /** Desired center x (buffer px). */
  cx: number;
  /** Desired BOTTOM y (buffer px) — the plate sits above this line. */
  bottom: number;
  w: number;
  h: number;
}

export interface PlacedPlate {
  key: string;
  /** Final left x (buffer px). */
  x: number;
  /** Final top y (buffer px). */
  y: number;
  w: number;
  h: number;
}

const STACK_GAP = 2;
const MAX_LIFTS = 6;

/** Resolve a frame's plate boxes into non-overlapping placements.
 *  Input order is priority order: an earlier plate keeps its spot and
 *  later plates lift above it (never below — a plate belongs over its
 *  own head, so it climbs rather than sink onto the next figure).
 *  Centers are clamped inside the view. Deterministic: same boxes in,
 *  same placements out (the drives read these back). */
export function layoutPlates(boxes: readonly PlateBox[], viewW: number): PlacedPlate[] {
  const placed: PlacedPlate[] = [];
  for (const b of boxes) {
    const x = Math.max(2, Math.min(viewW - 2 - b.w, b.cx - b.w / 2));
    let y = b.bottom - b.h;
    for (let lift = 0; lift < MAX_LIFTS; lift++) {
      const hit = placed.some(
        (p) => x < p.x + p.w + STACK_GAP && x + b.w + STACK_GAP > p.x && y < p.y + p.h + STACK_GAP && y + b.h + STACK_GAP > p.y,
      );
      if (!hit) break;
      y -= b.h + STACK_GAP;
    }
    placed.push({ key: b.key, x, y, w: b.w, h: b.h });
  }
  return placed;
}

// ---- paint facts the view shares with the tests -----------------------------

/** Plate font size (buffer px) by tone — the buffer is capped at 760 px
 *  wide and upscaled to the display, so these read ~1.5x on a tablet. */
export function plateFontPx(tone: PlateTone): number {
  return tone === "hero" ? 12 : 11;
}

export const PLATE_PAD_X = 5;
export const PLATE_PAD_Y = 3;

export function plateHeightPx(tone: PlateTone): number {
  return plateFontPx(tone) + PLATE_PAD_Y * 2;
}

/** Tone paint: [text color, edge color] — the view's existing palette
 *  (amber for the hero's gold, emerald for his own, rose for the enemy). */
export function plateColors(tone: PlateTone): { text: string; edge: string } {
  if (tone === "hero") return { text: "#fcd34d", edge: "rgba(251,191,36,0.55)" };
  if (tone === "ally") return { text: "#a7f3d0", edge: "rgba(52,211,153,0.5)" };
  return { text: "#fecdd3", edge: "rgba(251,113,133,0.55)" };
}
