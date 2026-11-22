// ============================================================================
// VEHICLE PERSISTENCE — the machines stand where you left them (Nov 6 2026).
//
// The Doom Buggy and the player's ship lived in the ground view's refs:
// session-scoped, re-parked by the door on every entry (the joinery
// crew's named seam — "positions do NOT persist in the save yet"). The
// FIT record (game/vehicle-loadouts.ts) already persists on GameState;
// this module is its sibling: the MACHINES' own record — where each
// machine stands on its ground, and the ship's hull as she was left.
//
// THE SAVE IT RIDES: GameState itself (types.ts `vehicleMachines`),
// round-tripped by the account save exactly like vehicleFits — no
// parallel storage, no second format. Writes arrive through ONE
// server verb (api.ts vehicleMachinesSyncFn) that sanitizes through
// this module before anything is stored, and every read sanitizes
// again: a corrupt or absent block degrades to today's behavior —
// machines spawn bare at the door park — and NEVER fails a load.
//
// WHAT IS NOT STORED, and why:
//   · Sim clocks (speed, gun cooldowns, run-over hit marks, the
//     landing telegraph): a restored machine stands still with fresh
//     clocks. A reload is not a time machine.
//   · The buggy's carriedKind: it derives from the fit record's rack
//     head at spawn (applyBuggyFit) — the two-writers seam the
//     joinery named, record wins at spawn; this module does not grow
//     a third writer.
//   · Altitude / flight: THE MID-FLIGHT RULE — a ship saved while
//     flying or landing restores PARKED on the ground at her recorded
//     x/z. The coercion happens HERE, in the sanitizer, so what is
//     stored is already parked-normal: no reader can resurrect a
//     mid-air machine. A ship saved DOWN restores down — a wreck
//     lies where she fell, hull spent.
//
// Ground identity rides each record: machines restore only on the
// ground they were left on (today the home ground is the one vehicle
// ground; a record from another ground never teleports a machine).
// ============================================================================

import { createBuggy, BUGGY_HULL, GUN_FEED_CAP, GUN_FEED_FACTORY, buggyDestroyed, buggyFeedSupplies, buggyHull01, type BuggyState } from "./ground/vehicles";
import { shipFeedSupplies, shipHullMax, SHIP_HULL, SHIP_HULL_MAX_TIER, SHIP_HULL_PER_TIER, type ShipState } from "./ground/ship-flight";
import { DEFAULT_ROAM_BOUNDS } from "./ground/ground-model";
import { wrapCoord } from "./world-grid";
import { BUGGY_TANK, SHIP_TANK, sanitizeMachinePower } from "./vehicle-power";

// ---- the record ---------------------------------------------------------------

export interface ParkedBuggyRecord {
  groundId: string;
  x: number;
  z: number;
  /** Ground-model yaw convention (forwardVec). */
  heading: number;
  /** Hull as left, normalized (burn-cascade build) — saved damage is
   *  never healed by a reload. Absent on pre-build records = whole. */
  hull01?: number;
  /** She was a wreck where she stood (burn-cascade build). */
  destroyed?: boolean;
  /** Her tanks + active source (burn-cascade build,
   *  game/vehicle-power.ts). Absent on pre-build records — the spawn
   *  seam fields her at the factory fill. */
  power?: import("./vehicle-power").MachinePower;
  /** Her gun feed aboard (camera build): the supplies her gun
   *  eats, spent shot by shot afield, topped by the keeper from
   *  the colony stores at home. Absent on pre-build records —
   *  she fields at the factory load. */
  feed?: number;
  /** HER SHIELD AS LEFT (loadout-stage build, Nov 22 2026): the
   *  fitted generator's pool when she was parked — points standing,
   *  the whole, the collapse read, and the fit key it was stamped
   *  from (so a restore under an UNCHANGED fit keeps the spent
   *  pool — saved damage is never healed by a reload, the hull01
   *  law in shield words — while a changed fit re-stamps whole).
   *  Absent = no generator stood, or a pre-shield record. */
  shield?: { pool: number; max: number; collapsed: boolean; key: string };
}

export interface ParkedShipRecord {
  groundId: string;
  x: number;
  z: number;
  heading: number;
  /** Only ground states persist: "parked", or "down" for a wreck.
   *  Flying/landing coerce to "parked" in the sanitizer. */
  mode: "parked" | "down";
  /** Hull as left, in the judge's normalized units — past SHIP_HULL
   *  when hull tiers are fitted (shipHullMax is her current whole). */
  hull01: number;
  /** The hero who last flew her (the spawn pilot; the fit's seated
   *  pilot still wins when the fit seats one — applyShipFit). */
  pilotHeroId: string | null;
  /** Flight minutes banked toward the next pilot-XP award (the
   *  ship-flight accumulator's home, carried across sessions). */
  airMinutes: number;
  /** Her tanks + active source (burn-cascade build,
   *  game/vehicle-power.ts). Absent on pre-build records — the spawn
   *  seam fields her at the factory fill. */
  power?: import("./vehicle-power").MachinePower;
  /** Her gun feed aboard (camera build) — the buggy record's
   *  sibling field, same law. */
  feed?: number;
  /** HER SHIELD AS LEFT (loadout-stage build) — the buggy record's
   *  sibling field, same law. */
  shield?: { pool: number; max: number; collapsed: boolean; key: string };
}

export interface VehicleMachinesState {
  buggy: ParkedBuggyRecord | null;
  ship: ParkedShipRecord | null;
}

export function emptyVehicleMachines(): VehicleMachinesState {
  return { buggy: null, ship: null };
}

/** The colony shape this module works on — structural, the
 *  vehicle-loadouts holder pattern: never imports GameState. */
export interface VehicleMachinesHolder {
  vehicleMachines?: VehicleMachinesState | null;
}

// ---- sanitize (tolerant: anything untrue reads as absent) ----------------------

function finiteOr(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

/** A stored position's sanity bound (metres): the WORLD'S RIM scale
 *  (ground-model's default roam bounds — the largest rim distance of
 *  the working track, ≈104 km). OPEN BORDERS (Nov 9 2026): the old
 *  bound was the tile + the buggy's roam margin, which silently
 *  TELEPORTED any machine parked past it back to the tile's edge on
 *  the next sanitize. A machine parked two sections out now stays two
 *  sections out; this only refuses nonsense (presence.ts's stand
 *  bound is the same shape). */
const ROAM_SANITY_M = Math.max(
  Math.abs(DEFAULT_ROAM_BOUNDS.minX),
  Math.abs(DEFAULT_ROAM_BOUNDS.maxX),
  Math.abs(DEFAULT_ROAM_BOUNDS.minZ),
  Math.abs(DEFAULT_ROAM_BOUNDS.maxZ),
);

/** THE WRAP (Nov 10 2026): a stored roam position NORMALIZES AROUND
 *  THE WORLD instead of clamping to a rim — a machine parked across
 *  the wrap line loads standing on the world's other side, exactly
 *  where it was left; nothing teleports home, nothing drops. The
 *  sanity bound above still refuses true nonsense first (a corrupt
 *  record wraps to nowhere meaningful either way — the bound keeps
 *  the failure shape the old code had). */
function clampRoamPos(v: number, axis: "x" | "z" = "x"): number {
  const min = axis === "x" ? DEFAULT_ROAM_BOUNDS.minX : DEFAULT_ROAM_BOUNDS.minZ;
  const max = axis === "x" ? DEFAULT_ROAM_BOUNDS.maxX : DEFAULT_ROAM_BOUNDS.maxZ;
  const bounded = Math.max(-ROAM_SANITY_M * 4, Math.min(ROAM_SANITY_M * 4, v));
  return wrapCoord(bounded, min, max);
}

function normHeading(v: unknown): number {
  let h = finiteOr(v, 0);
  while (h > Math.PI) h -= 2 * Math.PI;
  while (h < -Math.PI) h += 2 * Math.PI;
  return h;
}

/** A stored shield read, tolerantly: whole numbers, pool inside
 *  its whole, a string key — anything bent reads as no shield. */
function sanitizeShieldRead(raw: unknown): { pool: number; max: number; collapsed: boolean; key: string } | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as { pool?: unknown; max?: unknown; collapsed?: unknown; key?: unknown };
  const max = typeof r.max === "number" && Number.isFinite(r.max) ? Math.max(0, Math.floor(r.max)) : 0;
  if (max <= 0 || typeof r.key !== "string" || r.key.length === 0) return undefined;
  const pool = typeof r.pool === "number" && Number.isFinite(r.pool) ? Math.max(0, Math.min(max, Math.floor(r.pool))) : max;
  return { pool, max, collapsed: r.collapsed === true, key: r.key };
}

function sanitizeBuggy(raw: unknown): ParkedBuggyRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<ParkedBuggyRecord>;
  if (typeof r.groundId !== "string" || r.groundId.length === 0) return null;
  if (typeof r.x !== "number" || !Number.isFinite(r.x)) return null;
  if (typeof r.z !== "number" || !Number.isFinite(r.z)) return null;
  const power = sanitizeMachinePower(r.power, BUGGY_TANK, null);
  return {
    groundId: r.groundId,
    x: clampRoamPos(r.x, "x"),
    z: clampRoamPos(r.z, "z"),
    heading: normHeading(r.heading),
    hull01: Math.max(0, Math.min(BUGGY_HULL, finiteOr(r.hull01, BUGGY_HULL))),
    destroyed: r.destroyed === true,
    ...(power ? { power } : {}),
    feed: Math.max(0, Math.min(GUN_FEED_CAP, Math.floor(finiteOr(r.feed, GUN_FEED_FACTORY)))),
    ...(sanitizeShieldRead(r.shield) ? { shield: sanitizeShieldRead(r.shield) } : {}),
  };
}

function sanitizeShip(raw: unknown): ParkedShipRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<ParkedShipRecord> & { mode?: unknown };
  if (typeof r.groundId !== "string" || r.groundId.length === 0) return null;
  if (typeof r.x !== "number" || !Number.isFinite(r.x)) return null;
  if (typeof r.z !== "number" || !Number.isFinite(r.z)) return null;
  return {
    groundId: r.groundId,
    x: clampRoamPos(r.x, "x"),
    z: clampRoamPos(r.z, "z"),
    heading: normHeading(r.heading),
    // THE MID-FLIGHT RULE: only the wreck keeps her mode; anything
    // airborne in the record was a machine in the air at save time
    // and comes back parked on the ground beneath her.
    mode: r.mode === "down" ? "down" : "parked",
    // The hull ceiling is the FITTED whole (tiers raise it past
    // SHIP_HULL); applyShipRecord clamps to the current fit's whole.
    hull01: Math.max(0, Math.min(SHIP_HULL * (1 + SHIP_HULL_PER_TIER * SHIP_HULL_MAX_TIER), finiteOr(r.hull01, SHIP_HULL))),
    pilotHeroId: typeof r.pilotHeroId === "string" && r.pilotHeroId.length > 0 ? r.pilotHeroId : null,
    airMinutes: Math.max(0, finiteOr(r.airMinutes, 0)),
    ...(sanitizeMachinePower(r.power, SHIP_TANK, null) ? { power: sanitizeMachinePower(r.power, SHIP_TANK, null)! } : {}),
    feed: Math.max(0, Math.min(GUN_FEED_CAP, Math.floor(finiteOr(r.feed, GUN_FEED_FACTORY)))),
    ...(sanitizeShieldRead(r.shield) ? { shield: sanitizeShieldRead(r.shield) } : {}),
  };
}

/** The tolerant read: any shape → a clean record. Pure. */
export function sanitizeVehicleMachines(raw: unknown): VehicleMachinesState {
  if (!raw || typeof raw !== "object") return emptyVehicleMachines();
  const r = raw as { buggy?: unknown; ship?: unknown };
  return { buggy: sanitizeBuggy(r.buggy), ship: sanitizeShip(r.ship) };
}

/** States this module has already sanitized — ensure returns the
 *  SAME object once clean (the ensureVehicleFits WeakSet pattern),
 *  so a caller's mutations are never stranded on a detached copy. */
const sanitizedMachines = new WeakSet<object>();

/** The colony's machine record — get-or-create, sanitized. */
export function ensureVehicleMachines(holder: VehicleMachinesHolder): VehicleMachinesState {
  const raw = holder.vehicleMachines;
  if (!raw || typeof raw !== "object") {
    holder.vehicleMachines = emptyVehicleMachines();
    sanitizedMachines.add(holder.vehicleMachines);
    return holder.vehicleMachines;
  }
  if (sanitizedMachines.has(raw)) return raw as VehicleMachinesState;
  const clean = sanitizeVehicleMachines(raw);
  holder.vehicleMachines = clean;
  sanitizedMachines.add(clean);
  return clean;
}

/** The server verb's write: sanitize what arrived and store it. */
export function storeVehicleMachines(holder: VehicleMachinesHolder, raw: unknown): VehicleMachinesState {
  const clean = sanitizeVehicleMachines(raw);
  holder.vehicleMachines = clean;
  sanitizedMachines.add(clean);
  return clean;
}

// ---- the snapshot (live judges → the record) -----------------------------------

/** Build the record from the standing machines — the ground view's
 *  sync reads this, and nothing else shapes what is sent. A machine
 *  that does not stand writes null; the ship's in-flight modes are
 *  written as they are and the sanitizer (both ends) parks them. */
export function vehicleMachinesOf(
  buggy: BuggyState | null,
  ship: ShipState | null,
  groundId: string,
): VehicleMachinesState {
  return sanitizeVehicleMachines({
    buggy: buggy
      ? {
          groundId,
          x: buggy.x,
          z: buggy.z,
          heading: buggy.heading,
          hull01: buggyHull01(buggy),
          destroyed: buggyDestroyed(buggy),
          ...(buggy.power ? { power: buggy.power } : {}),
          feed: buggyFeedSupplies(buggy),
          ...((buggy.shieldMaxPts ?? 0) > 0
            ? {
                shield: {
                  pool: Math.max(0, Math.floor(buggy.shieldPoolPts ?? 0)),
                  max: Math.floor(buggy.shieldMaxPts ?? 0),
                  collapsed: buggy.shieldCollapsed === true,
                  key: buggy.shieldFitKey ?? "",
                },
              }
            : {}),
        }
      : null,
    ship: ship
      ? {
          groundId,
          x: ship.x,
          z: ship.z,
          heading: ship.heading,
          mode: ship.mode,
          hull01: ship.hull01,
          pilotHeroId: ship.pilotHeroId,
          airMinutes: ship.airMinutes,
          ...(ship.power ? { power: ship.power } : {}),
          feed: shipFeedSupplies(ship),
          ...((ship.shieldMaxPts ?? 0) > 0
            ? {
                shield: {
                  pool: Math.max(0, Math.floor(ship.shieldPoolPts ?? 0)),
                  max: Math.floor(ship.shieldMaxPts ?? 0),
                  collapsed: ship.shieldCollapsed === true,
                  key: ship.shieldFitKey ?? "",
                },
              }
            : {}),
        }
      : null,
  });
}

// ---- ground-matched reads (the spawn's question) --------------------------------

/** The saved buggy record FOR THIS GROUND — null when she was left
 *  elsewhere or never stood. Sanitizes what it is handed. */
export function savedBuggyFor(raw: unknown, groundId: string): ParkedBuggyRecord | null {
  const rec = sanitizeVehicleMachines(raw).buggy;
  return rec && rec.groundId === groundId ? rec : null;
}

/** The saved ship record FOR THIS GROUND. */
export function savedShipFor(raw: unknown, groundId: string): ParkedShipRecord | null {
  const rec = sanitizeVehicleMachines(raw).ship;
  return rec && rec.groundId === groundId ? rec : null;
}

// ---- restore (the record → live judges) ------------------------------------------

/** A buggy standing where she was left: position + heading from the
 *  record, everything else fresh from createBuggy (parked, still,
 *  fresh clocks). The caller dresses her with applyBuggyFit. */
export function buggyFromRecord(rec: ParkedBuggyRecord): BuggyState {
  const b = createBuggy(rec.x, rec.z, rec.heading);
  // The record's truth rides home (burn-cascade build): saved damage
  // is never healed by a reload, a wreck stands as a wreck, and her
  // tanks hold what she left with.
  b.hull01 = rec.hull01 ?? BUGGY_HULL;
  b.destroyed = rec.destroyed === true || b.hull01 <= 0;
  if (b.destroyed) b.speed = 0;
  if (rec.power) b.power = { ...rec.power };
  b.feedSupplies = rec.feed ?? GUN_FEED_FACTORY;
  // HER SHIELD AS LEFT: the pool + its fit key ride home — the
  // caller's applyBuggyFit sees the key unchanged and keeps the
  // spent pool (a changed fit re-stamps whole, as a refit should).
  if (rec.shield) {
    b.shieldPoolPts = rec.shield.pool;
    b.shieldMaxPts = rec.shield.max;
    b.shieldCollapsed = rec.shield.collapsed;
    b.shieldFitKey = rec.shield.key;
    b.shieldRegenWaitS = 0;
  }
  return b;
}

/**
 * Settle a restored ship AFTER the fit has dressed her (the caller
 * runs createShip at the record's position, then applyShipFit, then
 * this): the hull as she was left — clamped to the fitted whole, so
 * saved damage survives a tier change honestly (plate stripped caps
 * her; plate added never heals her) — her banked air minutes, her
 * last pilot (a seated fit pilot has already won inside
 * applyShipFit; the record only fills an unseated helm), and her
 * ground mode: parked, or the wreck she was.
 */
export function applyShipRecord(s: ShipState, rec: ParkedShipRecord): void {
  s.hull01 = rec.mode === "down" ? 0 : Math.max(0, Math.min(rec.hull01, shipHullMax(s)));
  s.airMinutes = Math.max(0, rec.airMinutes);
  if (rec.pilotHeroId && !s.pilotHeroId) s.pilotHeroId = rec.pilotHeroId;
  s.mode = rec.mode === "down" ? "down" : "parked";
  s.altitudeM = 0;
  s.speed = 0;
  s.landingT = 0;
  if (rec.power) s.power = { ...rec.power };
  s.feedSupplies = rec.feed ?? GUN_FEED_FACTORY;
  // HER SHIELD AS LEFT (this settle runs AFTER applyShipFit): the
  // pool as she was parked wins over the fit's fresh stamp — clamp
  // to the fitted whole so a stripped generator never leaves a
  // pool standing over nothing.
  if (rec.shield && (s.shieldMaxPts ?? 0) > 0) {
    s.shieldPoolPts = Math.max(0, Math.min(rec.shield.pool, s.shieldMaxPts ?? 0));
    s.shieldCollapsed = s.shieldPoolPts <= 0 ? true : rec.shield.collapsed;
    s.shieldRegenWaitS = 0;
  }
}
