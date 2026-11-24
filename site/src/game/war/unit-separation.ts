// UNIT SEPARATION — no two figures on the same ground (arena spacing,
// owner Nov 24 2026).
//
// Hans, standing in the arena: "troops are too close together — the
// troop skins stack on top of each other and you can't tell what's
// what, who's getting hit — they gotta spread out."
//
// The truth this module carries: a troop figure stands ~0.03–0.056
// world units tall on the field (BattleScene's POV_UNIT_H), so two
// figures closer than MIN_UNIT_SEPARATION centre-to-centre are drawn
// ON TOP of each other — one skin hides the other, and a hit flash on
// the buried man reads as a hit on the man in front. Separation is a
// POSITIONING truth, not a balance lever: nothing here touches weapon
// ranges, targeting, damage, or movement orders. Destinations stay
// what the commander (or the doctrine) stamped; figures simply may
// not occupy the same ground on the way there or while standing.
//
// Two doors enforce it:
//   · Scene construction (battle-scene-model.buildUnits) relaxes the
//     muster starts and the fighting stands so a battle never OPENS
//     stacked.
//   · The scene sim (BattleScene) runs separateLiveUnits every tick
//     after movement, so convergence in the fight — hot drops landing
//     on a point, cover-follow, doctrine stamps — can never re-stack
//     the figures the construction spread out.
//
// Everything here is deterministic (fixed pair order, no Math.random):
// the same seed lays out the same field, so replays match. This module
// imports nothing from the scene model (the model imports IT), so the
// world clamp arrives as a caller-supplied function.

/**
 * Minimum centre-to-centre distance between two troop figures, in
 * world units — one body width. The widest figure on the field (a
 * Thunder, 0.056) fits inside it with air to spare; the smallest
 * (a Longeye, 0.03) stands a full body clear of its neighbour.
 */
export const MIN_UNIT_SEPARATION = 0.06;

/** A plain point the relaxation can move. */
export interface SepPoint {
  x: number;
  y: number;
}

/** Keep a point inside the world (the model's clampWorldX/Y pair). */
export type SepClamp = (p: SepPoint) => void;

/**
 * Relax a set of points until no two are closer than `minSep`
 * (deterministic pairwise relaxation, world-clamped). Each pass walks
 * every pair once in index order and pushes an overlapping pair apart
 * by half the overlap each; coincident points split along a fixed
 * direction derived from their indices, never a die roll. Passes
 * repeat until a pass moves nothing (or the pass budget runs out —
 * the field is 1.5×1.5 and the crowds are dozens, so convergence is
 * quick). Mutates the points in place; returns how many passes ran.
 */
export function relaxSeparation(
  pts: SepPoint[],
  minSep: number = MIN_UNIT_SEPARATION,
  maxPasses = 64,
  clamp?: SepClamp,
): number {
  if (pts.length < 2 || minSep <= 0) return 0;
  const minSq = minSep * minSep;
  let passes = 0;
  for (; passes < maxPasses; passes++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;
        if (dSq >= minSq) continue;
        moved = true;
        if (dSq > 1e-12) {
          const d = Math.sqrt(dSq);
          const push = ((minSep - d) / 2) * 1.02; // a hair past, so float dust can't re-trigger
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        } else {
          // Coincident: split along a deterministic bearing from the
          // pair's indices (stable per pair, never a die roll).
          const ang = ((i * 31 + j * 17) % 360) * (Math.PI / 180);
          const push = minSep / 2;
          a.x -= Math.cos(ang) * push;
          a.y -= Math.sin(ang) * push;
          b.x += Math.cos(ang) * push;
          b.y += Math.sin(ang) * push;
        }
        if (clamp) {
          clamp(a);
          clamp(b);
        }
      }
    }
    if (!moved) break;
  }
  return passes;
}

/**
 * The closest pair distance in a point set — the witness the tests
 * (and any future spacing audit) read. Infinity for fewer than 2.
 */
export function minPairDistance(pts: SepPoint[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
      if (d < best) best = d;
    }
  }
  return best;
}

/** The unit shape separation reads — structural, so this module never
 *  imports the scene model. */
export interface SepUnit extends SepPoint {
  state: string;
}

/** States whose figures stand on the field and must not stack. A unit
 *  still staging hasn't landed; a descending unit is falling onto a
 *  picked spot (its landing is the scatter law's business, and the
 *  moment it steps off as `advancing` the separation owns it); the
 *  dead don't stand. */
const FIELD_STATES: ReadonlySet<string> = new Set([
  "advancing",
  "holding",
  "engaged",
  "withdrawing",
]);

/** True while this unit's figure stands on the field. */
export function standsOnField(u: Pick<SepUnit, "state">): boolean {
  return FIELD_STATES.has(u.state);
}

/**
 * Enforce separation on the LIVE field: every standing figure, both
 * sides, all squads — an enemy in your face is still two figures, and
 * the movement-blocking law already keeps them from ghosting through
 * each other. A few passes per tick: convergence resolves over a
 * fraction of a second instead of teleporting figures the frame a
 * drop lands. Mutates unit positions in place.
 */
export function separateLiveUnits<T extends SepUnit>(
  units: T[],
  clamp?: SepClamp,
  minSep: number = MIN_UNIT_SEPARATION,
): void {
  const live = units.filter(standsOnField);
  if (live.length < 2) return;
  relaxSeparation(live, minSep, 3, clamp);
}
