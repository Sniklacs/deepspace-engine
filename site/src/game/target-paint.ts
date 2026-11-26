// ============================================================================
// TARGET PAINTING — PAINTED FIRE CONTROL (owner, Nov 9 2026
// ~20:42 EST): "When I paint targets on the radar, and it's there
// in range, they're firing on them." A painted target is engaged
// by every FRIENDLY turret whose range covers it — the painter's
// own guns, his sub-colonies' guns, and ALIGNED colonies' guns (the
// diplomacy book) — through their existing fire judges, as their
// PRIORITY target. Two standing laws bind the paint:
//   · THE SUPPLY LAW stands above it: a turret that cannot pay its
//     feed NEVER answers a paint (the fire judges' own gate — this
//     module never feeds a gun).
//   · ARBITRATION (owner, Nov 9 2026 ~20:43 EST): "whoever's closest
//     to the turret gets the logistic on it" — each turret answers
//     its NEAREST painter: among live paints whose target that
//     turret can reach, the painter nearest the turret wins it;
//     a nearer painter whose paint the turret cannot reach falls
//     through to the next-nearest painter whose paint it can.
//
// A paint is a SERVER RECORD (this module's shape lives on the
// painter's GameState as targetPaints): who painted, what, from
// where, when, and when it fades. One standing paint per painter —
// a fresh paint replaces his old one (a ship works one mark at a
// time; the wheel's star verb stays singular and honest).
//
// Placement is judged here: the target must stand inside the
// painting ship's REACH (PAINT_REACH_M, stretched by the seated
// logistics officer's bends — logistics-skills.ts). The paint's
// LIFE is PAINT_DURATION_MS, stretched the same way. EVERY NUMBER
// IS PENCIL — the owner's pen settles the true reach and life.
// ============================================================================

import type { LogisticsBends } from "./logistics-skills";

/** How long a paint stands before it fades (PENCIL). */
export const PAINT_DURATION_MS = 30_000;
/** How far from his ship a painter may lay a mark (PENCIL — inside
 *  the Trebuchet's own 4,828 m designation reach, outside the
 *  Thresher's 2,414 m: painting is a designator's work). */
export const PAINT_REACH_M = 3_000;

export interface PaintRecord {
  /** The paint's own id (one standing paint per painter). */
  id: string;
  /** The colony whose ship laid the mark. */
  painterColonyId: string;
  /** The painting ship's position when the mark was laid (the
   *  arbitration's distance read — a caller with a live ship
   *  position may override at judge time, see winningPaint). */
  painterX: number;
  painterZ: number;
  /** The painted target's id in the caller's target set (a fight
   *  member id on the ground; a contact id on the radar). */
  targetId: string;
  /** The hero who laid the mark — the seated logistics officer at
   *  paint time (ship-fire-control.ts, Nov 26 2026). Absent on the
   *  designation book's records (placePaint's placements carry no
   *  hero input); the shipboard book stamps it so the gunner's list
   *  can say whose hand laid each mark. Null = painted solo. */
  paintedByHeroId?: string | null;
  placedAt: number;
  expiresAt: number;
}

export interface PaintPlacement {
  painterColonyId: string;
  painterPos: { x: number; z: number };
  target: { id: string; x: number; z: number };
  now: number;
  /** The seated logistics officer's bends (neutral when solo). */
  bends: LogisticsBends;
}

export type PaintResult =
  | { ok: true; paint: PaintRecord }
  | { ok: false; error: string; need?: number; have?: number };

const dist = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

/** PLACE A PAINT, judged: the target must stand inside the ship's
 *  reach (the officer's bends stretch it); the life is the base
 *  duration stretched by the same bends. The book is the caller's
 *  array (the painter's GameState.targetPaints): the new paint
 *  REPLACES any standing paint of his own, and expired paints are
 *  pruned on the way through — the book never grows stale marks. */
export function placePaint(book: PaintRecord[], input: PaintPlacement): PaintResult {
  const reach = PAINT_REACH_M * input.bends.paintRangeMul;
  const d = dist(input.painterPos.x, input.painterPos.z, input.target.x, input.target.z);
  if (d > reach) {
    return {
      ok: false,
      error: `Too far to paint — the mark must stand within ${Math.round(reach)} m of your ship; that one is ${Math.round(d)} m out.`,
      need: Math.round(d),
      have: Math.round(reach),
    };
  }
  const paint: PaintRecord = {
    id: `paint:${input.painterColonyId}`,
    painterColonyId: input.painterColonyId,
    painterX: input.painterPos.x,
    painterZ: input.painterPos.z,
    targetId: input.target.id,
    placedAt: input.now,
    expiresAt: input.now + PAINT_DURATION_MS * input.bends.paintDurationMul,
  };
  const live = book.filter((p) => p.expiresAt > input.now && p.painterColonyId !== input.painterColonyId);
  book.length = 0;
  book.push(...live, paint);
  return { ok: true, paint };
}

/** The live paints at a moment (a paint lives until its expiry,
 *  exclusive). Pure read — pruning for storage is placePaint's and
 *  the verbs' housekeeping. */
export function livePaints(book: readonly PaintRecord[], now: number): PaintRecord[] {
  return book.filter((p) => p.placedAt <= now && p.expiresAt > now);
}

/** Drop a painter's standing paint (the wheel's unpaint, a target's
 *  death, a ship's loss). Returns whether one stood. */
export function clearPaint(book: PaintRecord[], painterColonyId: string): boolean {
  const i = book.findIndex((p) => p.painterColonyId === painterColonyId);
  if (i < 0) return false;
  book.splice(i, 1);
  return true;
}

/**
 * THE ARBITRATION, judged for ONE turret: among the live paints
 * whose target this turret can REACH (the target's live position
 * inside the turret's range), the painter NEAREST THE TURRET wins
 * — and his target is the turret's priority. A nearer painter
 * whose paint this turret cannot reach never enters the candidate
 * set, so the call falls through to the next-nearest reachable
 * paint by construction. `targetPosOf` resolves a paint's target
 * to its live position (null = the target is gone; its paint
 * cannot be answered). `painterPosOf` may override a paint's
 * stored painter position with a live one.
 */
export function winningPaint(
  paints: readonly PaintRecord[],
  turret: { x: number; z: number; rangeM: number },
  targetPosOf: (targetId: string) => { x: number; z: number } | null,
  now: number,
  painterPosOf?: (paint: PaintRecord) => { x: number; z: number },
): { paint: PaintRecord; targetPos: { x: number; z: number } } | null {
  let best: { paint: PaintRecord; targetPos: { x: number; z: number } } | null = null;
  let bestPainterDist = Infinity;
  for (const paint of livePaints(paints, now)) {
    const targetPos = targetPosOf(paint.targetId);
    if (!targetPos) continue;
    if (dist(turret.x, turret.z, targetPos.x, targetPos.z) > turret.rangeM) continue;
    const pp = painterPosOf ? painterPosOf(paint) : { x: paint.painterX, z: paint.painterZ };
    const pd = dist(turret.x, turret.z, pp.x, pp.z);
    if (pd < bestPainterDist) {
      bestPainterDist = pd;
      best = { paint, targetPos };
    }
  }
  return best;
}
