// SHIP JUMP — the piloted cross-world jump (space follow-ons F3,
// Nov 9 2026). The raid wire carries PARTIES cross-world; this
// carries a PILOTED HULL: the ship herself, her seated pilot, and
// her record — hull, fit, tanks and all — from the colony that
// launched her to the SAME PLAYER's colony on another world.
//
// The wire posture is the raid wire's, unchanged: the shared secret
// rides in the POST body to /api/ship-jump, the receiver fails
// closed (503 with no secret configured, 403 on a mismatch, 400 on
// a malformed payload), and the sender treats anything but
// { delivered: true } as a refusal — the origin departs ONLY on a
// confirmed delivery, and a refused jump is never charged (the
// launch verb charges after delivery, the raid pattern).
//
// Berthing law: a hull berths only at a colony whose owner's
// ACCOUNT NAME matches the pilot's — you jump to your own colony
// on the other world, addressed the way raids address targets
// (the destination colony id learned through the census / known-
// colonies book). No berth, no delivery: the wire refuses and the
// hull never leaves.
//
// Arrival: the destination files the jump into the berth colony's
// worldMap.shipArrivals; the colony's own reads settle due
// arrivals into worldMap.visitingShips — the hull STANDS there,
// listed at the belt stand with a Jump-home door (the same verb,
// fromVisiting). NAMED SEAMS (not built, not faked): flying the
// arrived hull on the destination ground (adoption into that
// colony's machines record), and the pilot hero's roster seat
// transfer — the payload's pilot snapshot aboard serves the pilot
// clause until that build lands.

import type { ShipClass } from "./worldmap";
import type { MachinePower } from "./vehicle-power";

/** One piloted jump in flight — the whole truth that crosses. */
export interface ShipJumpPayload {
  jumpId: string;
  originWorldId: string;
  originWorldName: string;
  /** The colony the hull launched from (its home berth). */
  originColonyId: string;
  /** The pilot's account name — the berth key: the destination
   *  colony must belong to this same account. */
  pilotAccountName: string;
  /** The destination colony id (learned via census/known). */
  berthColonyId: string;
  ship: {
    shipClass: ShipClass;
    name: string;
    fitGunKind: string | null;
    fitTier: number;
    hull01: number;
    power: MachinePower | null;
  };
  pilot: { heroId: string; name: string; pilotLevel: number };
  launchedAt: number;
  arrivesAt: number;
}

/** A hull standing at a foreign berth — worldMap.visitingShips. */
export interface VisitingShipRecord extends ShipJumpPayload {
  arrivedAt: number;
}

/** The belt stand's read of a visiting hull (ids + names only). */
export interface VisitingShipRead {
  shipId: string;
  name: string;
  shipClass: ShipClass;
  originWorldId: string;
  originWorldName: string;
  arrivedAt: number;
}

/** The slice of a colony state the jump helpers read — worldMap is
 *  optional on the raw type, so every helper tolerates its absence
 *  (an unensured save simply has no jumps). */
type JumpStateLike = {
  worldMap?: {
    shipArrivals?: ShipJumpPayload[];
    visitingShips?: VisitingShipRecord[];
  };
};

export function visitingShipReads(state: JumpStateLike): VisitingShipRead[] {
  return (state.worldMap?.visitingShips ?? []).map((v) => ({
    shipId: v.jumpId,
    name: v.ship.name,
    shipClass: v.ship.shipClass,
    originWorldId: v.originWorldId,
    originWorldName: v.originWorldName,
    arrivedAt: v.arrivedAt,
  }));
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/** The receiver's shape gate — a malformed payload is refused
 *  whole (400), never partially filed. Mirrors the raid payload
 *  sanitizer's posture: strict on the fields the filing reads. */
export function sanitizeShipJump(raw: unknown): ShipJumpPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Record<string, unknown>;
  const ship = j.ship as Record<string, unknown> | undefined;
  const pilot = j.pilot as Record<string, unknown> | undefined;
  if (!ship || !pilot) return null;
  if (
    !isStr(j.jumpId) || !isStr(j.originWorldId) || !isStr(j.originWorldName) ||
    !isStr(j.originColonyId) || !isStr(j.pilotAccountName) || !isStr(j.berthColonyId) ||
    !isNum(j.launchedAt) || !isNum(j.arrivesAt)
  ) return null;
  if (!isStr(ship.shipClass) || !isStr(ship.name) || !isNum(ship.fitTier) || !isNum(ship.hull01)) return null;
  if (!(ship.fitGunKind === null || typeof ship.fitGunKind === "string")) return null;
  if (!isStr(pilot.heroId) || !isStr(pilot.name) || !isNum(pilot.pilotLevel)) return null;
  const power = ship.power as MachinePower | null;
  if (power !== null && (typeof power !== "object" || !isNum((power as MachinePower).battery) || !isNum((power as MachinePower).fuel))) return null;
  return j as unknown as ShipJumpPayload;
}

/** File an arrived jump into a colony state (the receiver's half,
 *  deduped by jumpId — a re-delivered wire never berths twice). */
export function fileShipJumpArrival(
  state: JumpStateLike,
  jump: ShipJumpPayload,
): boolean {
  if (!state.worldMap) state.worldMap = {};
  const arrivals = (state.worldMap.shipArrivals ??= []);
  if (arrivals.some((a) => a.jumpId === jump.jumpId)) return false;
  arrivals.push(jump);
  return true;
}

/** Settle due arrivals into standing visiting hulls (lazy, on the
 *  colony's own reads — the raid arrival pattern). Returns how
 *  many hulls berthed. Idempotent. */
export function settleShipArrivals(state: JumpStateLike, now: number): number {
  if (!state.worldMap) return 0;
  const arrivals = state.worldMap.shipArrivals ?? [];
  if (arrivals.length === 0) return 0;
  const due = arrivals.filter((a) => a.arrivesAt <= now);
  if (due.length === 0) return 0;
  const visiting = (state.worldMap.visitingShips ??= []);
  let berthed = 0;
  for (const jump of due) {
    if (!visiting.some((v) => v.jumpId === jump.jumpId)) {
      visiting.push({ ...jump, arrivedAt: jump.arrivesAt });
      berthed++;
    }
  }
  state.worldMap.shipArrivals = arrivals.filter((a) => a.arrivesAt > now);
  return berthed;
}

/** Take a visiting hull back off the stand for her jump home. */
export function takeVisitingShip(
  state: JumpStateLike,
  jumpId: string,
): VisitingShipRecord | null {
  const visiting = state.worldMap?.visitingShips ?? [];
  const idx = visiting.findIndex((v) => v.jumpId === jumpId);
  if (idx < 0) return null;
  const [rec] = visiting.splice(idx, 1);
  return rec ?? null;
}
