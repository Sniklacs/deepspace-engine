// ============================================================================
// SHIP FIRE CONTROL — the logistics rundown, the gunner's painted list,
// and the swing-and-lock order (owner, Nov 26 2026 ~15:44 EST):
// "I'm going to hit Logistics — boom, hey Logistics, opens it up. I
// want to paint these targets down, because Logistics gave me a
// rundown of all the red targets on the field — who's who's what.
// And then I want to go to Gunner. The painted targets are the
// priority. I click on a painted target — my gun should swing right
// to that target and lock him."
//
// THE FLOW this module judges, station to station in the command ship:
//   1. LOGISTICS — rundownOf: every RED target the ship's awareness
//      holds, who's who (name / class / standing), nearest first,
//      each row reading whether he already wears a paint.
//   2. PAINT — paintShipTarget: the commander paints targets DOWN
//      from the rundown — several, standing together as his list.
//      Reach and life are judged with target-paint.ts's OWN constants
//      and the seated logistics officer's bends — the same law the
//      designation paint answers to, no second set of numbers.
//   3. GUNNER — gunnerPriority: the painted targets stand as THE
//      priority list, in the order they were painted (the commander's
//      own sequence is his priority statement). orderGunLock: a click
//      on a painted target is judged — painted, live, lockable — and
//      returns the VehicleLock order (ground/target-lock.ts, the
//      standing lock the ship's fire loop already bears on) plus the
//      gun's bearing order; stepGunSwing walks the gun onto it.
//
// THE TWO BOOKS, NAMED PLAINLY: target-paint.ts's designation book
// (GameState.targetPaints) keeps the Nov 9 2026 ONE-PAINT LAW — one
// standing mark per painter, the mark friendly TURRETS answer as
// their priority (winningPaint). This module's shipboard book
// (GameState.shipPaints) is the SHIP'S OWN fire control: plural
// marks, one per target, feeding the gunner alone. Same PaintRecord
// shape, same word "painted", same red diamond — ONE dialect, two
// books, because the turret law and the gunner's list are different
// promises. Nothing here touches placePaint or the turret judges.
//
// FIRE STAYS MANUAL (the lock law, Nov 12 2026): the lock order
// chooses and holds the target; it never pulls the trigger.
//
// EVERY NUMBER IS PENCIL — the owner's pen settles them.
// ============================================================================

import {
  PAINT_DURATION_MS,
  PAINT_REACH_M,
  type PaintRecord,
} from "./target-paint";
import type { LogisticsBends } from "./logistics-skills";
import { acquireLockOn, type VehicleLock } from "./ground/target-lock";
import { compassDeg } from "./ground/ground-model";

/** The gun's traverse — how fast the bearing walks onto an ordered
 *  target, degrees per second. PENCIL. */
export const GUN_TRAVERSE_DEG_PER_S = 180;
/** The gun reads ON TARGET when its bearing stands within this many
 *  degrees of the ordered bearing. PENCIL. */
export const GUN_ON_TARGET_DEG = 0.5;

const dist = (ax: number, az: number, bx: number, bz: number): number =>
  Math.hypot(ax - bx, az - bz);

// ---------------------------------------------------------------------------
// THE RUNDOWN — what Logistics opens on.
// ---------------------------------------------------------------------------

/** One contact in the ship's awareness, as the caller reads him (a
 *  fight member on the ground; a radar contact when the radar's own
 *  set feeds it). The rundown invents nothing about him — who's who
 *  is the caller's truth, carried through. */
export interface RundownContact {
  id: string;
  /** Who he is — his display name. */
  name: string;
  /** His class — troop kind, ship class, the caller's word. */
  kind: string;
  /** The color law's read. Only "hostile" rows stand in the rundown
   *  (it is the RED targets Hans asked for); neutrals and the aligned
   *  are the radar's other business, never this list's. */
  standing: "hostile" | "neutral" | "aligned";
  x: number;
  z: number;
  dead?: boolean;
}

/** One rundown row: the contact, his distance + bearing from the
 *  ship, and his paint read. */
export interface RundownRow {
  contact: RundownContact;
  distM: number;
  /** Compass bearing of the contact from the ship (0 N · 90 E). */
  bearingDeg: number;
  /** He already wears one of this ship's paints. */
  painted: boolean;
  /** Milliseconds of paint life left (0 when unpainted). */
  paintLeftMs: number;
}

// ---------------------------------------------------------------------------
// THE SHIPBOARD BOOK — the gunner's paints (PaintRecord[], plural).
// ---------------------------------------------------------------------------

/** The live marks in a book at a moment — target-paint.ts's own read
 *  shape (a paint lives until its expiry, exclusive), tolerant of a
 *  malformed entry in a stored book (it simply never stands). */
export function liveShipPaints(
  book: readonly PaintRecord[],
  now: number,
): PaintRecord[] {
  return book.filter(
    (p) =>
      !!p &&
      typeof p.targetId === "string" &&
      typeof p.placedAt === "number" &&
      typeof p.expiresAt === "number" &&
      p.placedAt <= now &&
      p.expiresAt > now,
  );
}

/** THE RUNDOWN, derived: the red targets in the ship's awareness —
 *  hostiles only, the living only — nearest first (the radar's own
 *  order), each row carrying his paint read off the shipboard book. */
export function rundownOf(
  ship: { x: number; z: number },
  contacts: readonly RundownContact[],
  book: readonly PaintRecord[],
  now: number,
): RundownRow[] {
  const live = new Map(liveShipPaints(book, now).map((p) => [p.targetId, p]));
  const rows: RundownRow[] = [];
  for (const c of contacts) {
    if (c.standing !== "hostile" || c.dead) continue;
    const paint = live.get(c.id);
    rows.push({
      contact: c,
      distM: dist(ship.x, ship.z, c.x, c.z),
      bearingDeg: compassDeg(Math.atan2(c.x - ship.x, c.z - ship.z)),
      painted: !!paint,
      paintLeftMs: paint ? Math.max(0, paint.expiresAt - now) : 0,
    });
  }
  rows.sort((a, b) => a.distM - b.distM || a.contact.id.localeCompare(b.contact.id));
  return rows;
}

export interface ShipPaintInput {
  /** The colony whose ship lays the mark (who painted, colony grain). */
  painterColonyId: string;
  /** The seated logistics officer who laid it (who painted, hero
   *  grain — null when the commander paints solo). */
  paintedByHeroId: string | null;
  /** The painting ship's position when the mark is laid. */
  painterPos: { x: number; z: number };
  target: { id: string; x: number; z: number };
  now: number;
  /** The seated logistics officer's bends (neutral when solo). */
  bends: LogisticsBends;
}

export type ShipPaintResult =
  | { ok: true; paint: PaintRecord }
  | { ok: false; error: string; need?: number; have?: number };

/** PAINT A TARGET DOWN, judged — the designation paint's own law
 *  (target-paint.ts): the target must stand inside the ship's reach
 *  (PAINT_REACH_M stretched by the officer's bends) and the mark
 *  lives PAINT_DURATION_MS stretched the same way. The shipboard
 *  difference is plurality: a fresh paint ADDS to the book (or
 *  refreshes this painter's standing mark on the same target) —
 *  it never replaces his other marks. Expired marks are pruned on
 *  the way through; the book never grows stale marks. */
export function paintShipTarget(
  book: PaintRecord[],
  input: ShipPaintInput,
): ShipPaintResult {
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
    id: `ship-paint:${input.painterColonyId}:${input.target.id}`,
    painterColonyId: input.painterColonyId,
    painterX: input.painterPos.x,
    painterZ: input.painterPos.z,
    targetId: input.target.id,
    paintedByHeroId: input.paintedByHeroId,
    placedAt: input.now,
    expiresAt: input.now + PAINT_DURATION_MS * input.bends.paintDurationMul,
  };
  const live = liveShipPaints(book, input.now).filter(
    (p) => !(p.painterColonyId === input.painterColonyId && p.targetId === input.target.id),
  );
  book.length = 0;
  book.push(...live, paint);
  return { ok: true, paint };
}

/** Lift this ship's paint off a target (the rundown's unpaint).
 *  Expired marks are pruned on the way through. Returns whether a
 *  live mark stood. */
export function unpaintShipTarget(
  book: PaintRecord[],
  painterColonyId: string,
  targetId: string,
  now: number,
): boolean {
  const live = liveShipPaints(book, now);
  const kept = live.filter(
    (p) => !(p.painterColonyId === painterColonyId && p.targetId === targetId),
  );
  const stood = kept.length !== live.length;
  book.length = 0;
  book.push(...kept);
  return stood;
}

// ---------------------------------------------------------------------------
// THE GUNNER — the priority list and the swing-and-lock order.
// ---------------------------------------------------------------------------

/** One row of the gunner's priority list: a live paint whose target
 *  still stands, resolved against the caller's live contact set. */
export interface GunnerRow {
  paint: PaintRecord;
  contact: RundownContact;
  distM: number;
  /** Compass bearing of the target from the ship — the bearing the
   *  gun is ordered onto when this row is clicked. */
  bearingDeg: number;
  /** Milliseconds of paint life left. */
  paintLeftMs: number;
}

/** THE PRIORITY LIST, derived: this ship's live paints whose targets
 *  still stand (living, hostile, resolvable in the caller's contact
 *  set), in PAINT ORDER — the sequence the commander laid them is
 *  his priority statement. A paint whose target is gone or down
 *  falls off the list (its mark still fades on its own clock in the
 *  book; it simply has nothing to aim at). */
export function gunnerPriority(
  ship: { x: number; z: number },
  book: readonly PaintRecord[],
  contactOf: (targetId: string) => RundownContact | null,
  now: number,
): GunnerRow[] {
  const rows: GunnerRow[] = [];
  for (const paint of liveShipPaints(book, now)) {
    const contact = contactOf(paint.targetId);
    if (!contact || contact.dead || contact.standing !== "hostile") continue;
    rows.push({
      paint,
      contact,
      distM: dist(ship.x, ship.z, contact.x, contact.z),
      bearingDeg: compassDeg(Math.atan2(contact.x - ship.x, contact.z - ship.z)),
      paintLeftMs: Math.max(0, paint.expiresAt - now),
    });
  }
  rows.sort(
    (a, b) => a.paint.placedAt - b.paint.placedAt || a.contact.id.localeCompare(b.contact.id),
  );
  return rows;
}

/** The compass bearing from the gun to a target (0 N · 90 E · 180 S
 *  · 270 W — the ground's own convention, ground-radar's read). */
export function gunBearingTo(
  from: { x: number; z: number },
  to: { x: number; z: number },
): number {
  return compassDeg(Math.atan2(to.x - from.x, to.z - from.z));
}

/** Step the gun's bearing one tick toward the ordered bearing along
 *  the shortest arc, at the traverse law. `onTarget` is the honest
 *  locked-on read: the bearing stands on the order. Pure — the
 *  surface's needle and any gun visual read the same step. */
export function stepGunSwing(
  currentDeg: number,
  targetDeg: number,
  dtS: number,
): { bearingDeg: number; onTarget: boolean } {
  const norm = (d: number) => ((d % 360) + 360) % 360;
  const cur = norm(currentDeg);
  const tgt = norm(targetDeg);
  const delta = ((tgt - cur + 540) % 360) - 180;
  const step = Math.max(0, dtS) * GUN_TRAVERSE_DEG_PER_S;
  if (Math.abs(delta) <= step || Math.abs(delta) <= GUN_ON_TARGET_DEG) {
    return { bearingDeg: tgt, onTarget: true };
  }
  const bearingDeg = norm(cur + Math.sign(delta) * step);
  return { bearingDeg, onTarget: false };
}

export type GunLockOrder =
  | { ok: true; lock: VehicleLock; targetId: string; bearingDeg: number }
  | { ok: false; error: string };

/** THE SWING-AND-LOCK ORDER, judged: the gunner clicks a target on
 *  his priority list and the gun swings to him and locks. The order
 *  refuses, in words:
 *    · NO GUNNER POSTED (owner, Nov 30 2026 — the Gunner hard-lock
 *      closed): the lock is the GUNNER's serve — when the caller
 *      knows the fit and the Gunner post stands empty, the order
 *      refuses in the plain words and no lock is laid. A caller
 *      that does not pass the seat (opts.gunnerId absent) is
 *      judged as before — the seat is stepped by the caller who
 *      knows it, exactly as the scrambled fit is below;
 *    · a target this ship has not painted (the gunner works the
 *      painted list — paint him at Logistics first);
 *    · a paint that has faded;
 *    · a target who is gone (nothing to swing to);
 *    · a SCRAMBLER carrier — the standing lock judge refuses the
 *      acquisition whole (target-lock.ts), when the caller knows
 *      the fit; unknown fits are stepped by the lock judge itself.
 *  A landed order carries the VehicleLock the view stands in the
 *  standing lock ref — GroundView's frame step then holds, strains,
 *  breaks and speaks it exactly as it does a radar tap's lock, and
 *  the fire loop bears on the locked man first. This module never
 *  fires a shot. */
export function orderGunLock(
  book: readonly PaintRecord[],
  targetId: string,
  ship: { x: number; z: number },
  target: { x: number; z: number } | null,
  now: number,
  opts?: { scrambled?: boolean; gunnerId?: string | null },
): GunLockOrder {
  if (opts && "gunnerId" in opts && !opts.gunnerId) {
    return {
      ok: false,
      error: "GUNNER POST IS EMPTY — the lock is the gunner's to lay. Appoint a gunner at the Gunner post and he works the painted list.",
    };
  }
  const paint = liveShipPaints(book, now).find((p) => p.targetId === targetId);
  if (!paint) {
    const stood = book.some((p) => p && p.targetId === targetId);
    return {
      ok: false,
      error: stood
        ? "That paint has faded — paint him again at Logistics."
        : "He's not painted — the gunner works the painted list. Paint him at Logistics first.",
    };
  }
  if (!target) {
    return { ok: false, error: "That target is gone — there's nothing to swing to." };
  }
  const lock = acquireLockOn(targetId, { scrambled: opts?.scrambled });
  if (!lock) {
    return { ok: false, error: "Scrambled — the lock can't take hold of her." };
  }
  return { ok: true, lock, targetId, bearingDeg: gunBearingTo(ship, target) };
}
