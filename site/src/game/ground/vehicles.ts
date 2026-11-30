// ============================================================================
// THE DOOM BUGGY — a drivable vehicle on the shared ground (owner,
// Nov 4 2026: "a drivable buggy that can drive around his section, move
// turrets around, carry a mounted gun, and chase down and run over other
// heroes"; ruled FREE ROAM the same sitting — "not limited to his own
// section, it can be driven wherever he wants, because the game has x, y
// coordinates and actual terrain, which Hans called keeping it real").
//
// This module is the buggy's JUDGE — pure, deterministic, DOM-free, the
// ground-fight.ts pattern: the view drives it and renders it, the math
// lives here and is pinned by vehicles.test.ts.
//
// THE GROUND IT DRIVES ON: the shared height truth (ground-height.ts).
// The buggy reads the SAME heightAt the hero's boots read and pays the
// SAME slope law (ground-model.ts slopeSpeedFactor — climbing taxed to
// 0.45×, descending paid back to 1.12×): one land, one tax, every wheel
// and boot alike. Height pays in sight and movement only — the buggy
// gains no damage or armor term from elevation, ever (owner, Nov 4).
//
// FREE ROAM, HONESTLY BOUNDED: no body is held by the tile any more.
// OPEN BORDERS (Nov 9 2026) drove the one clamp out to the WORLD'S RIM
// (ground-model clampToField + world-grid's rim): the buggy roams its
// section and across section lines like every body, over ground the
// height truth still answers (undulation runs everywhere; the seeded
// hills belong to their own beachhead). Crossing INTO another ground
// (another beachhead's record, the world map) is a surface transition
// no body in the game makes yet — that door is still named, not hidden.
// (The tile + 80 m margin this module once kept — BUGGY_ROAM_MARGIN_M —
// is retired law: the margin only ever moved the wall, never opened it.)
//
// PACK HAULING rides the ONE pack machine (turret-packs.ts): the rack
// is an intent, not a second inventory — loading names the pack the
// buggy carries; the pack itself leaves inventory only through
// deployPack, the same verb both chairs use, consumed exactly once.
// The buggy's deploy passes chair "ground" and stamps its own position
// as the turret's groundPos (free placement — the Nov 4 doctrine for
// new ground). Nothing parallel was invented.
//
// THE MOUNTED GUN — PENCIL (a), NOT DECIDED HERE: whether the gun is
// the buggy's own voice or an existing turret kind riding the cage is
// the owner's open pencil. The mount is built kind-agnostic: today it
// carries the CHAINGUN kind's mechanics as the placeholder (the same
// 0.28 s tick the chaingun turret fires on), and swapping the kind is
// one constant (BUGGY_GUN_KIND). The gun eats no depot in v1 — the
// hero's own gun doesn't either (ground-fight heroShoot); a feed model
// for the mount rides the same pencil.
//
// RUN-OVER — PENCIL (b), SPLIT BY THE OWNER'S SHIP RULING: the ship
// crush ruling (Nov 5) covers SHIPS. For the buggy: running down an
// ordinary figure deals real damage scaled by speed. Against a
// WARMONGER the buggy does NOT breach the Aegis — contact shoves and
// staggers him (displacement + a stagger window), no damage to pool or
// hull. That split is flagged in code and in the crew report; the
// owner's pen settles it.
// ============================================================================

import {
  ROCK_STEP_OVER_M,
  clampToField,
  forwardVec,
  slopeSpeedFactor,
  type GroundBox,
  type HeightAtFn,
  type WorldRimBounds,
} from "./ground-model";
import {
  deployPack,
  packCount,
  turretPackSpec,
  type PackResult,
  type TurretPackState,
} from "../turret-packs";
import { aegisAbsorb } from "../war/troop-xp";
import { TURRETS } from "../war/beachheads";
import { remnantIntervalS } from "../modifiers";
import { armorEffectiveness, armorPoolAbsorb, type ArmorKind } from "../armor";
import type { DamageKind } from "../weapons";
import type { BuggyAngle, BuggyFineAngle } from "./buggy-skins";

// ---- dimensions & pace (PENCIL — the owner's hands settle the feel) -------

/** The machine's footprint, meters — the sprite is painted to it. */
export const BUGGY_LENGTH_M = 4.4;
export const BUGGY_WIDTH_M = 2.2;
/** Contact radius for run-over and box collision, from the center. */
export const BUGGY_RADIUS_M = 1.7;
/** Top pace on the flat — the BASE the bonuses stack on: 80 mph,
 *  owner LAW (Nov 20 2026, the speed ruling: "the buggy drives
 *  80 mph base, bonuses/upgrades stack on top of those bases"). */
export const BUGGY_TOP_SPEED_MS = 35.7632;
export const BUGGY_REVERSE_SPEED_MS = 6;
/** Velocity approach rates: weighty off the line, firm on the brake. */
export const BUGGY_ACCEL_LAMBDA = 2.0;
export const BUGGY_BRAKE_LAMBDA = 3.5;
/** Steering authority, rad/s at full lock; bites with speed (below). */
export const BUGGY_TURN_RATE = 1.35;
/** Past the tile edge the buggy once roamed this far. RETIRED Nov 9
 *  2026 (open borders): the roam bound is the world's rim now, for the
 *  buggy exactly as for boots (ground-model clampToField). The name
 *  stays only so old saves/imports read it as history, never as law. */
export const BUGGY_ROAM_MARGIN_M = 80;
/** Below this pace a meeting is a nudge, not a run-over. */
export const RUN_OVER_MIN_SPEED_MS = 3;
/** Run-over damage at full pace, hp01 — two full-speed passes put a
 *  whole troop down; a glancing pass wounds. */
export const RUN_OVER_DMG = 0.55;
/** The Warmonger shove: displacement meters + his stagger window.
 *  NO damage rides this — pencil (b), see the header. */
export const WARMONGER_SHOVE_M = 2.6;
export const WARMONGER_STAGGER_S = 1.2;
/** One figure can be struck once per this window (a pass is a pass,
 *  not a blender). */
export const RUN_OVER_REHIT_S = 0.9;

// ---- the mounted gun (PENCIL (a): kind placeholder, see header) -----------

/** The kind whose mechanics ride the mount TODAY. Swapping the kind
 *  is this one constant — the mount itself is kind-agnostic. */
export const BUGGY_GUN_KIND = "chaingun";
/** The chaingun's own tick (the turret's 0.28 s) and a ground-honest
 *  reach for a cage gun: past the hero's 45 m rifle, far under a
 *  turret's full array range — a buggy is not a bunker. */
export const BUGGY_GUN_INTERVAL_S = 0.28;
export const BUGGY_GUN_RANGE_M = 120;
/** Damage per landed round, hp01 — the hero-gun family (ground-fight
 *  prices a hero hit at this order); sustained fire kills, a graze
 *  doesn't. */
export const BUGGY_GUN_DMG = 0.05;
/** The mount's DISPERSION (crew-lines build, Nov 9 2026): the shot's
 *  hit chance falls linearly with range — 1.00 at the muzzle,
 *  1 − dispersion at the profile's full reach. The ship gun's shape
 *  (SHIP_GUN_HIT_CHANCE's family), priced for a cage gun: at the
 *  chaingun's 120 m a plain mount lands 70% of its rounds. The
 *  engineer's L6 rung tightens THIS term (vehicles read it through
 *  buggyGunFire's dispersionFactor — mech-skills' ladder). PENCIL. */
export const BUGGY_GUN_DISPERSION = 0.3;

// ---- fitted mounts (the loadout build, Nov 6 2026) -------------------------
//
// THE FIT IS REAL: the cage takes any OWNED turret kind with a gun that
// shoots at figures (game/vehicle-loadouts.ts owns the fitting; this
// judge reads the result off BuggyState.mountKind). A fitted kind fires
// with ITS OWN weight: damage scales off the turret array's published
// power for the kind against the chaingun's (TURRETS[kind].power / 6),
// the chaingun itself keeping today's exact constants — it is the
// cage's factory gun, the pencil-(a) baseline. Kinds with no figure-
// shooting gun (Supply, Longeye, EMP, arrays, radar, graviton's field,
// and the sky/shell guns Flak + Aegis whose array power vs troops is 0)
// CANNOT ride the mount: mountProfileFor answers null and the fitting
// refuses in plain words. Every number here is PENCIL — one table, the
// owner's pen settles the cage's true ballistics.

export interface MountProfile {
  dmg: number;
  intervalS: number;
  rangeM: number;
  /** The mount's dispersion (BUGGY_GUN_DISPERSION): the range-falloff
   *  on the shot's hit chance. One term for the cage in v1 — fitted
   *  kinds share the mount's handling; the engineer's hands tighten
   *  it at the fire call, not in the fit. */
  dispersion: number;
}

/** The chaingun's array power — the derivation's denominator. */
const CHAINGUN_ARRAY_POWER = 6;

export function mountProfileFor(kind: string): MountProfile | null {
  const spec = (TURRETS as Record<string, { power: number; weapon: boolean }>)[kind];
  if (!spec || !spec.weapon || spec.power <= 0) return null;
  if (kind === BUGGY_GUN_KIND) {
    return { dmg: BUGGY_GUN_DMG, intervalS: BUGGY_GUN_INTERVAL_S, rangeM: BUGGY_GUN_RANGE_M, dispersion: BUGGY_GUN_DISPERSION };
  }
  const ratio = spec.power / CHAINGUN_ARRAY_POWER;
  return {
    dmg: Math.max(0.02, Math.min(0.15, BUGGY_GUN_DMG * ratio)),
    intervalS: BUGGY_GUN_INTERVAL_S,
    rangeM: Math.max(80, Math.min(260, Math.round(BUGGY_GUN_RANGE_M * Math.sqrt(ratio)))),
    dispersion: BUGGY_GUN_DISPERSION,
  };
}

/** The profile the mounted gun fires with RIGHT NOW — the fitted
 *  kind's, or the factory chaingun's when nothing (valid) is fitted.
 *  A REMNANT mount (salvage law) fires at half rate: the interval
 *  doubles, the damage is untouched — remnantIntervalS is the one
 *  arithmetic (game/salvage.ts). */
export function buggyMountProfile(b: BuggyState): MountProfile {
  const base = (() => {
    if (b.mountKind) {
      const p = mountProfileFor(b.mountKind);
      if (p) return p;
    }
    return { dmg: BUGGY_GUN_DMG, intervalS: BUGGY_GUN_INTERVAL_S, rangeM: BUGGY_GUN_RANGE_M, dispersion: BUGGY_GUN_DISPERSION };
  })();
  if (b.mountRemnant) return { ...base, intervalS: remnantIntervalS(base.intervalS, true) };
  return base;
}

// ---- plating (the loadout build, Nov 6 2026) -------------------------------
//
// Armor bought with speed (owner's frame, brief Nov 6): tiers of
// armorkit committed to the hull. The tax is REAL in stepBuggy (the
// machine drives slower, measurably); the soak is exposed as a read —
// no ground-fire-vs-buggy consumer exists in this judge yet, and the
// scene/fight build that shoots at the buggy reads buggyPlatingSoak
// when it lands (named seam, not a hidden no-op: the tier also costs
// pace every meter the machine moves). Values PENCIL.

/** Plating tiers the cage can carry (0 = bare). */
export const BUGGY_PLATING_MAX_TIER = 3;
/** Pace kept per plating tier (PENCIL): tier 3 runs at 0.76×. */
export const BUGGY_PLATING_SPEED_PER_TIER = 0.08;
/** Hull soak per tier against figure-scale fire (PENCIL) — the read a
 *  future ground-fire consumer applies. */
export const BUGGY_PLATING_SOAK_PER_TIER = 0.15;

export function buggyPlatingTier(b: BuggyState): number {
  const t = Math.floor(b.platingTier ?? 0);
  return Math.max(0, Math.min(BUGGY_PLATING_MAX_TIER, Number.isFinite(t) ? t : 0));
}

export function buggyPlatingSpeedFactor(b: BuggyState): number {
  return 1 - BUGGY_PLATING_SPEED_PER_TIER * buggyPlatingTier(b);
}

/** The buggy's top pace as fitted — plating tax included, and the
 *  seated engineer's speed rung (seatSpeedMul, written by the seat
 *  seam from mech-skills' engineerSeatBends) on top: exactly ×1.25
 *  at L10 for an untalented engineer, stretched by his aptitude. */
export function buggyTopSpeedMs(b: BuggyState): number {
  return BUGGY_TOP_SPEED_MS * buggyPlatingSpeedFactor(b) * (b.seatSpeedMul ?? 1);
}

/** Damage soak (fraction) the fitted plating turns aside — the read
 *  for whoever resolves fire against the buggy. A REMNANT plating
 *  piece (salvage law) protects at half. */
export function buggyPlatingSoak(b: BuggyState): number {
  return BUGGY_PLATING_SOAK_PER_TIER * buggyPlatingTier(b) * (b.platingRemnant ? 0.5 : 1);
}

// ---- state ------------------------------------------------------------------

export interface BuggyState {
  x: number;
  z: number;
  /** Heading — the ground-model yaw convention (forwardVec). */
  heading: number;
  /** Signed pace along the heading, m/s. */
  speed: number;
  /** The pack kind on the rack, or null. An intent only — the pack
   *  leaves inventory at deploy, through deployPack (see header). */
  carriedKind: string | null;
  /** THE FITTED MOUNT (loadout build): the turret kind bolted to the
   *  cage, written by applyBuggyFit (game/vehicle-loadouts.ts) from
   *  the colony's fit record. Null/absent = the factory chaingun.
   *  buggyGunFire fires THIS kind's profile — the fit is read here,
   *  in the judge, never painted on by a view. */
  mountKind?: string | null;
  /** THE FITTED MOUNT IS A REMNANT (salvage law, Nov 21 2026):
   *  the fitted gun is a salvaged piece — it fires at HALF rate of
   *  fire (its interval doubles), damage untouched. Written by
   *  applyBuggyFit from the fit record's gun instance. */
  mountRemnant?: boolean;
  /** THE FITTED PLATING tier (loadout build): armorkit tiers on the
   *  hull, written by applyBuggyFit. Taxes pace in stepBuggy. */
  platingTier?: number;
  /** THE FITTED PLATING IS A REMNANT (salvage law): a salvaged
   *  plating piece — it protects at HALF (buggyPlatingSoak halves);
   *  its pace tax stands whole (the piece weighs what it weighs). */
  platingRemnant?: boolean;
  /** THE PLATING'S KIND (weapons & armor wave, Nov 22 2026 — spec
   *  §3): plate / ablative / reactive, written by applyBuggyFit.
   *  Absent = plate, the standing skin. buggyTakeHit prices the
   *  kind against the firing weapon's damage word. */
  platingKind?: ArmorKind;
  /** THE SOAK POOL (spec §3): ablative/reactive fits carry a pool
   *  (tier × 150) that eats its own damage word before the hull.
   *  Spent by hits here; restored only by a refit (applyBuggyFit
   *  restores it when the kind or tier changed). Absent = 0. */
  armorPoolPts?: number;
  /** THE SEATED ENGINEER'S SPEED RUNG (crew-lines build, Nov 9
   *  2026): the top-speed multiplier the seat seam writes from
   *  mech-skills' engineerSeatBends (1 = no rung; ×1.25 at L10,
   *  stretched by aptitude). Absent = 1. Read by buggyTopSpeedMs
   *  and stepBuggy's wish — one term, both doors agree. */
  seatSpeedMul?: number;
  /** THE HULL (burn-cascade build, Nov 9 2026): normalized like the
   *  ship's (BUGGY_HULL at whole). Absent on pre-build states = whole
   *  (buggyHull01 is the read). Spent ONLY by buggyTakeHit — the
   *  ground-fire consumer that calls it is the view's fight seam,
   *  the same seam the plating soak named. */
  hull01?: number;
  /** DESTROYED (burn-cascade build): at hull 0 she is a WRECK — she
   *  stands where she died, drives nothing, fires nothing, runs
   *  nothing over, and is no longer a target (buggyTargetable). The
   *  tow/repair verbs are WAVE 2 (named in vehicle-power.ts). */
  destroyed?: boolean;
  /** HER POWER (burn-cascade build): the tanks aboard + the active
   *  source, judged by game/vehicle-power.ts. Absent = a machine
   *  that predates the burn; the spawn seam fields her at the
   *  factory fill (vehicleMachinesOf writes it into the record). */
  power?: import("../vehicle-power").MachinePower;
  /** HER GUN FEED (camera build — owner correction, Nov 9 2026):
   *  the supplies aboard that her gun eats, priced per shot by
   *  buggyGunFire (GUN_FEED_PER_SHOT). Absent = a machine that
   *  predates the feed; she fields at the factory load
   *  (buggyFeedSupplies is the read). The record rides it home
   *  (game/vehicle-persistence.ts); the keeper tops it from the
   *  colony stores at home (keeperFeed, game/vehicle-loadouts.ts). */
  feedSupplies?: number;
  /** Sim seconds until the mounted gun may fire again. */
  gunCooldownS: number;
  /** Sim-time of each figure's last run-over contact (rehit window). */
  hitMarks: Record<string, number>;
  /** Sim seconds this buggy has existed (the rehit clock's base). */
  t: number;
}

export function createBuggy(x: number, z: number, heading: number): BuggyState {
  return {
    x,
    z,
    heading,
    speed: 0,
    carriedKind: null,
    gunCooldownS: 0,
    hitMarks: {},
    t: 0,
    hull01: BUGGY_HULL,
    destroyed: false,
    feedSupplies: GUN_FEED_FACTORY,
  };
}

// ---- the hull: damage + the destroyed state ----------------------------------
//
// THE WRECKED-MACHINE LAW (burn-cascade build, Nov 9 2026 — the
// wrecked-turret law's sibling, the ship's "down" in buggy shape): a
// machine at zero hull is DESTROYED. The wreck STANDS in the world
// where she died, stops operating (no drive, no gun, no run-over),
// and stops being targeted (a wreck is terrain, not a combatant).
// Recovery — tow, repair, salvage — is WAVE 2, named in
// vehicle-power.ts; nothing here resurrects her.

/** The buggy's whole hull, normalized (the ship convention). */
export const BUGGY_HULL = 1;

export function buggyHull01(b: BuggyState): number {
  const h = b.hull01;
  return typeof h === "number" && Number.isFinite(h) ? Math.max(0, Math.min(BUGGY_HULL, h)) : BUGGY_HULL;
}

export function buggyDestroyed(b: BuggyState): boolean {
  return b.destroyed === true || buggyHull01(b) <= 0;
}

/** May a gun still shoot AT her? A wreck is not a target. */
export function buggyTargetable(b: BuggyState): boolean {
  return !buggyDestroyed(b);
}

/** One landed round against the buggy. Fitted plating soaks its
 *  fraction first (buggyPlatingSoak — the read that waited for this
 *  consumer). At 0 she is DESTROYED: pace zeroes, the wreck stands.
 *  Fire at a wreck is refused by the read itself (no-op, not a
 *  re-kill).
 *
 *  THE KIND READ (weapons & armor wave, Nov 22 2026 — spec §3): when
 *  the caller names the hit's damage word, the soak pool eats its
 *  own word first (in points, at the BUGGY_HP_MAX line) and the
 *  plating's effectiveness against that word scales the standing
 *  soak fraction — so plate under kinetic fire, or any hit with no
 *  word named, prices EXACTLY the standing numbers above. */
export function buggyTakeHit(b: BuggyState, dmg: number, dmgKind?: DamageKind): { destroyed: boolean } {
  if (buggyDestroyed(b)) return { destroyed: false };
  let rest = Math.max(0, dmg);
  let soakFrac = buggyPlatingSoak(b);
  if (dmgKind) {
    const kind = b.platingKind ?? "plate";
    const eat = armorPoolAbsorb(kind, b.armorPoolPts ?? 0, dmgKind, rest * BUGGY_HP_MAX);
    if (eat.absorbed > 0) {
      b.armorPoolPts = (b.armorPoolPts ?? 0) - eat.absorbed;
      rest = eat.through / BUGGY_HP_MAX;
    }
    if (rest <= 0) return { destroyed: false };
    soakFrac = soakFrac * armorEffectiveness(kind, dmgKind, { remnant: b.platingRemnant === true });
  }
  const soaked = rest * (1 - soakFrac);
  const hull = buggyHull01(b) - soaked;
  // The points doors divide by 300 (a repeating binary fraction):
  // three ruled Thunder hits must land EXACTLY on the wreck, not on
  // 1e-16 of a hull — residue at that scale is snapped to zero.
  b.hull01 = hull <= 1e-9 ? 0 : Math.max(0, hull);
  if (b.hull01 <= 0) {
    b.destroyed = true;
    b.speed = 0;
    return { destroyed: true };
  }
  return { destroyed: false };
}

// ---- HIT POINTS (owner ruling, Nov 12 2026) -----------------------------------
//
// Until tonight the hull was a bare fraction that NOTHING spent —
// buggyTakeHit had no caller, and the ship's twin neither: vehicles
// had no hit points in any fight that was actually fought. The owner
// has now ruled the buggy's number outright: 300 HIT POINTS, priced
// on the war ledger the turret damages already speak (game/war/
// beachheads.ts's designated table: God's Eye 250 · Thunder 100 ·
// Trebuchet 75 · Thresher 15/rocket — the judge's designated units
// × 100; game/ground/vehicle-hp.ts carries the one scale). The
// fraction stays the STORED truth (the record, the tow, the repair
// trickle all read it); points are its face, and every damage door
// below converts at this line and no other. On the bare hull the
// ruled math is exact: a God's Eye direct hit leaves her at 50 —
// alive, able to bug out; the 4th Trebuchet hit / 3rd Thunder hit
// wrecks her. (Fitted plating's soak predates the ruling and still
// prices first inside buggyTakeHit — plated, she lasts longer; that
// trade was already the game's, untouched here.)

/** The buggy's whole hull in HIT POINTS — the owner's ruled number
 *  (Nov 12 2026). LAW, not a pencil. */
export const BUGGY_HP_MAX = 300;
/** The buggy's whole hull in the ground judge's designated units
 *  (Thunder shell = 1.00): 300 points at 100 points per unit. */
export const BUGGY_JUDGE_WHOLE = BUGGY_HP_MAX / 100;

/** Her hull as the player reads it: hit points remaining. */
export function buggyHullPoints(b: BuggyState): number {
  return Math.round(buggyHull01(b) * BUGGY_HP_MAX);
}

/** Her hull in the ground judge's designated units — the shape the
 *  fight's exchange prices a seated hero's shield in (ground-fight's
 *  heroVehicleHullUnits), and the shape its verdict comes back in. */
export function buggyJudgeHullUnits(b: BuggyState): number {
  return buggyHull01(b) * BUGGY_JUDGE_WHOLE;
}

/** One landed hit priced in HIT POINTS (the ledger's face: a
 *  Thunder shell is 100). The wreck law rides buggyTakeHit. */
export function buggyTakePointsHit(b: BuggyState, points: number, dmgKind?: DamageKind): { destroyed: boolean } {
  return buggyTakeHit(b, Math.max(0, points) / BUGGY_HP_MAX, dmgKind);
}

/** One landed hit priced in the judge's designated units (a Thunder
 *  shell is 1.00) — the door the ground judge's own damage walks
 *  through, so a turret means the same thing to a buggy as to a man. */
export function buggyTakeJudgeHit(b: BuggyState, dmgJudgeUnits: number, dmgKind?: DamageKind): { destroyed: boolean } {
  return buggyTakeHit(b, Math.max(0, dmgJudgeUnits) / BUGGY_JUDGE_WHOLE, dmgKind);
}

/** Apply the ground judge's hull VERDICT (the run-over pattern: the
 *  judge prices, the view applies): her hull in designated units,
 *  as the exchange left it. At zero she is DESTROYED — the wreck
 *  stands, the tow is her road home. */
export function buggySetJudgeHull(b: BuggyState, units: number): { destroyed: boolean } {
  b.hull01 = Math.max(0, Math.min(BUGGY_HULL, Math.max(0, units) / BUGGY_JUDGE_WHOLE));
  if (b.hull01 <= 0 && b.destroyed !== true) {
    b.destroyed = true;
    b.speed = 0;
    return { destroyed: true };
  }
  return { destroyed: b.destroyed === true };
}

export interface BuggyInput {
  /** -1..1 — + is forward along the heading. */
  throttle: number;
  /** -1..1 — + steers right (heading increases, the yaw convention). */
  steer: number;
}

// ---- the step -----------------------------------------------------------------

/** The buggy's collision truth at one point: inside any box's
 *  padded rect (the radius read the slide uses) the machine cannot
 *  stand — and cannot step INTO. Low rock is rubble underwheel (the
 *  ROCK_STEP_OVER_M rule the boots use). */
export function buggyBlockedAt(px: number, pz: number, boxes: GroundBox[]): boolean {
  for (const b of boxes) {
    if (b.kind === "rock" && b.height < ROCK_STEP_OVER_M) continue;
    if (
      Math.abs(px - b.cx) < b.hw + BUGGY_RADIUS_M * 0.7 &&
      Math.abs(pz - b.cz) < b.hd + BUGGY_RADIUS_M * 0.7
    ) {
      return true;
    }
  }
  return false;
}

/** A park spot the machine can actually DRIVE from. A spot inside a
 *  box's padded rect is a hard pin: each drive step's candidate is
 *  computed from the current position, so no sequence of sub-meter
 *  steps ever escapes — the machine turns in place forever. (Found
 *  Nov 6 2026 by the vehicle-persistence drive: the door park,
 *  spawn+(6,6) = (6, 128.6), sits inside the command center's rect —
 *  x ±9.19, z 123.8–136.2 — and the record proved the buggy had
 *  never translated once.) A clear spot returns unchanged; a pinned
 *  one spirals outward on a 2 m lattice (findSpawn's pattern) to the
 *  nearest spot the slide would let her leave. */
export function clearBuggySpot(x: number, z: number, boxes: GroundBox[]): { x: number; z: number } {
  if (!buggyBlockedAt(x, z, boxes)) return { x, z };
  for (let r = 2; r < 40; r += 2) {
    for (let a = 0; a < 8; a++) {
      const nx = x + Math.cos((a / 8) * Math.PI * 2) * r;
      const nz = z + Math.sin((a / 8) * Math.PI * 2) * r;
      if (!buggyBlockedAt(nx, nz, boxes)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

/** Circle-vs-box, axis separated like stepBody's slide: the buggy
 *  slides along a bunker wall instead of sticking to it. */
function slideBuggy(
  x: number,
  z: number,
  dx: number,
  dz: number,
  boxes: GroundBox[],
): { x: number; z: number } {
  let nx = x + dx;
  if (buggyBlockedAt(nx, z, boxes)) nx = x;
  let nz = z + dz;
  if (buggyBlockedAt(nx, nz, boxes)) nz = z;
  return { x: nx, z: nz };
}

/** One drive step. Pure: the wish is taxed by the slope law along the
 *  direction of travel (the height truth probed across the step,
 *  stepBody's pattern), the roam bound is the tile + the margin, and
 *  boxes slide. Returns the same state, mutated — the view holds it. */
export function stepBuggy(
  b: BuggyState,
  input: BuggyInput,
  dt: number,
  boxes: GroundBox[],
  heightAt?: HeightAtFn,
  bounds?: WorldRimBounds,
): BuggyState {
  const step = Math.max(0, Math.min(dt, 1 / 20));
  b.t += step;
  b.gunCooldownS = Math.max(0, b.gunCooldownS - step);
  // A WRECK DOES NOT DRIVE (burn-cascade build): whatever pace she
  // carried bleeds off against the ground and she stands — the
  // driver's throttle is not read, the wheels are dead metal.
  if (buggyDestroyed(b)) {
    b.speed += (0 - b.speed) * (1 - Math.exp(-BUGGY_BRAKE_LAMBDA * step));
    if (Math.abs(b.speed) < 0.02) b.speed = 0;
    return b;
  }
  const throttle = Math.max(-1, Math.min(1, input.throttle));
  const steer = Math.max(-1, Math.min(1, input.steer));
  // Pace: approach the wished pace — gently off the line, firmly when
  // the wish fights the current direction (the brake). FITTED PLATING
  // TAXES THE WISH: armor bought with speed, paid every step.
  const plateF = buggyPlatingSpeedFactor(b);
  // Forward wish carries the seated engineer's speed rung
  // (seatSpeedMul); reverse is the machine's own crawl — the rung is
  // a TRAVEL prize, not a backing-up prize.
  const wish = throttle >= 0 ? throttle * BUGGY_TOP_SPEED_MS * plateF * (b.seatSpeedMul ?? 1) : throttle * BUGGY_REVERSE_SPEED_MS * plateF;
  const opposing = wish !== 0 && Math.sign(wish) !== Math.sign(b.speed) && b.speed !== 0;
  const lambda = opposing ? BUGGY_BRAKE_LAMBDA : BUGGY_ACCEL_LAMBDA;
  const blend = 1 - Math.exp(-lambda * step);
  b.speed += (wish - b.speed) * blend;
  if (throttle === 0 && Math.abs(b.speed) < 0.02) b.speed = 0;
  // Steering bites with pace: at a crawl the wheels barely turn the
  // machine; at speed a full lock is BUGGY_TURN_RATE; reversing flips
  // the steer, as wheels do.
  const bite = Math.min(1, Math.abs(b.speed) / 4);
  b.heading += steer * BUGGY_TURN_RATE * bite * Math.sign(b.speed || 1) * step;
  if (b.speed === 0) return b;
  const fwd = forwardVec(b.heading);
  let mx = fwd.x * b.speed * step;
  let mz = fwd.z * b.speed * step;
  // THE SLOPE LAW: the grade across this step taxes (or pays) the
  // travel — the same factor the boots pay, read off the same truth.
  if (heightAt) {
    const dist = Math.hypot(mx, mz);
    if (dist > 1e-6) {
      const grade = (heightAt(b.x + mx, b.z + mz) - heightAt(b.x, b.z)) / dist;
      const f = slopeSpeedFactor(grade);
      mx *= f;
      mz *= f;
    }
  }
  const moved = slideBuggy(b.x, b.z, mx, mz, boxes);
  b.x = moved.x;
  b.z = moved.z;
  // FREE ROAM (open borders, Nov 9 2026): the world's rim, the same
  // clamp every body answers — the section line is not a wall, and
  // neither is the tile's edge. Silent here (the buggy carries no
  // contact sink; the seam's report belongs to the hero's own body).
  const c = clampToField(b.x, b.z, "chorus", undefined, bounds);
  b.x = c.x;
  b.z = c.z;
  return b;
}

/** Ground height under the buggy right now (the render stands the
 *  sprite on it; the judge's read is the same function). */
export function buggyGroundHeight(b: BuggyState, heightAt: HeightAtFn): number {
  return heightAt(b.x, b.z);
}

// ---- pack hauling ---------------------------------------------------------------

/** LOAD THE RACK: name the pack the buggy will carry. Refuses plainly
 *  when the rack is full or the pack isn't in inventory. Consumes
 *  NOTHING — the pack leaves inventory only at deploy (deployPack),
 *  so a loaded buggy can never double-spend a pack another chair
 *  deploys first: that deploy consumes it, and the buggy's own deploy
 *  then refuses at the gate with the plain line. */
export function buggyLoadPack(
  b: BuggyState,
  packState: TurretPackState,
  kind: string,
): PackResult {
  const spec = turretPackSpec(kind);
  if (!spec) return { ok: false, error: "No such turret in the array." };
  if (b.carriedKind) {
    const cur = turretPackSpec(b.carriedKind);
    return { ok: false, error: `The rack already carries a ${cur?.name ?? b.carriedKind} — deploy it or stow it first.` };
  }
  if (packCount(packState, kind) <= 0) {
    return { ok: false, error: `No ${spec.name} pack in inventory — build one in the Armory first.` };
  }
  b.carriedKind = kind;
  return { ok: true, note: `${spec.name} pack loaded on the buggy's rack.` };
}

/** STOW THE RACK: the carried pack goes back to being just inventory
 *  (it never left — see buggyLoadPack). */
export function buggyStowPack(b: BuggyState): PackResult {
  if (!b.carriedKind) return { ok: false, error: "The rack is empty — nothing to stow." };
  const spec = turretPackSpec(b.carriedKind);
  b.carriedKind = null;
  return { ok: true, note: `${spec?.name ?? "Pack"} stowed — it stays in inventory until a deploy spends it.` };
}

/**
 * DEPLOY WHERE THE BUGGY STANDS — the haul's whole purpose. Rides
 * deployPack untouched (same gates, same clock, chair "ground") with
 * the buggy's position as the free-placement groundPos; `spotId` is
 * the place's feed spot (the section/bunker whose depot or kitty the
 * gun will eat from — the caller's seam, exactly as the ground build
 * panel passes it).
 */
export function buggyDeployCarried(
  b: BuggyState,
  packState: TurretPackState,
  level: number,
  req: { spotId: string },
  now: number,
): PackResult & { turret?: import("../turret-packs").FieldedTurret } {
  if (!b.carriedKind) return { ok: false, error: "The rack is empty — load a pack before you deploy." };
  const kind = b.carriedKind;
  const res = deployPack(packState, level, {
    kind,
    spotId: req.spotId,
    chair: "ground",
    groundPos: { x: b.x, z: b.z },
  }, now);
  if (res.ok) b.carriedKind = null;
  return res;
}

// ---- the mounted gun -----------------------------------------------------------

/** A figure the gun (or the wheels) can meet — the view maps its fight
 *  members onto this shape; the verdicts are applied by the caller,
 *  the ground-fight pattern (the fight is the judge of its own dead). */
export interface GroundFigure {
  id: string;
  x: number;
  z: number;
  hp01: number;
  /** True for a Warmonger-rank figure (the Aegis carrier). */
  warmonger?: boolean;
  /** The figure's Aegis pool in normalized units, when it carries
   *  one (war/troop-xp.ts aegisEntryPool). The mounted gun burns it
   *  first (aegisAbsorb); the WHEELS never touch it (pencil (b)). */
  aegis01?: number;
  dead?: boolean;
}

// ---- the gun's feed (owner correction, Nov 9 2026 ~20:29 EST) -----------------
//
// Verbatim: "There's always a gun fitted, the main gun. It's
// whether or not we have any packs for the other specific guns.
// And then whether or not we have supplies to actually shoot the
// gun."
//
// So FIRING EATS SUPPLIES: every shot the mount speaks is priced
// against the feed aboard her, at the chaingun family's standing
// price — the turret chaingun debits its bunker's depot 5 supplies
// a shot in the battle judge, and the cage's gun is that family.
// The feed ABOARD is her carried ledger (the afield truth); at home
// the keeper tops it from the colony stores on his rounds
// (keeperFeed — the colony-stores ledger pays there). A gun whose
// feed can't pay DOES NOT FIRE, and the refusal names the shortage
// in NEED / HAVE / SHORT. All numbers PENCIL until his grade.

/** Supplies one mounted-gun shot eats — the chaingun family's
 *  standing depot price, applied to the cage's gun. */
export const GUN_FEED_PER_SHOT = 5;
/** The feed a fresh machine fields with (her as-delivered load). */
export const GUN_FEED_FACTORY = 250;
/** The most feed she carries — the keeper tops to this, no further. */
export const GUN_FEED_CAP = 250;
/** The refusal's mark — the view surfaces feed refusals (and only
 *  feed refusals) out of the fire loop's per-tick reasons. */
export const GUN_FEED_MARK = "NO FEED";

/** The feed aboard, read honestly: an absent block is a machine
 *  that predates the feed — she fields at the factory load. */
export function buggyFeedSupplies(b: BuggyState): number {
  const f = b.feedSupplies;
  return typeof f === "number" && Number.isFinite(f) ? Math.max(0, Math.floor(f)) : GUN_FEED_FACTORY;
}

/** The NO FEED refusal — the Supply Law's own shape: what a shot
 *  NEEDS, what she HAS, what she's SHORT, in the player's words. */
export function gunFeedRefusal(have: number): string {
  const h = Math.max(0, Math.floor(have));
  return `${GUN_FEED_MARK} — the gun eats ${GUN_FEED_PER_SHOT} supplies a shot and she holds ${h}. Short ${Math.max(0, GUN_FEED_PER_SHOT - h)}. The keeper loads her feed at home; afield she shoots what she carries.`;
}

/** The buggy gun's press-time refusal: the state in which the
 *  mount cannot bear at all — today exactly one, the wreck, in the
 *  judge's own words (single-sourced with buggyGunFire below). The
 *  feed shortage is NOT here: it is priced per shot inside the
 *  judge — a starved gun still bears; it just can't pay. */
export function buggyGunRefusal(b: BuggyState): string | null {
  if (buggyDestroyed(b)) return "She's wrecked — the gun is dead metal.";
  return null;
}

/** The gun's target: the nearest living figure inside its reach.
 *  The pintle traverses the full circle — the gunner is not the
 *  driver, and the mount turns where the driver can't look. */
export function buggyGunTarget(b: BuggyState, figures: readonly GroundFigure[]): GroundFigure | null {
  if (buggyDestroyed(b)) return null; // a wreck's gun traverses nothing
  let best: GroundFigure | null = null;
  let bestD = buggyMountProfile(b).rangeM;
  for (const f of figures) {
    if (f.dead || f.hp01 <= 0) continue;
    const d = Math.hypot(f.x - b.x, f.z - b.z);
    if (d <= bestD) {
      best = f;
      bestD = d;
    }
  }
  return best;
}

export type BuggyGunEvent =
  | { type: "gun-hit"; id: string; dmg: number; aegisDmg: number }
  | { type: "gun-down"; id: string; dmg: number; aegisDmg: number };

/** Fire the mounted gun at a target the caller resolved (buggyGunTarget
 *  or the view's own aim). One round per call, the chaingun tick gates
 *  the rate. Damage burns AEGIS FIRST, hull second — the ship ruling's
 *  shape (Nov 5: vehicle fire vs a Warmonger is real damage, the pool
 *  takes it first), resolved through the game's own aegisAbsorb so the
 *  burn order can never drift from the battle scene's. Whether the
 *  buggy's lighter mount should meet the Aegis exactly as a ship's
 *  guns do is pencil (b)'s family — flagged in the crew report. */
export function buggyGunFire(
  b: BuggyState,
  target: GroundFigure,
  opts: { roll?: number; dispersionFactor?: number; hitFactor?: number } = {},
): { fired: boolean; hit?: boolean; event?: BuggyGunEvent; reason?: string } {
  const refusal = buggyGunRefusal(b);
  if (refusal) return { fired: false, reason: refusal };
  if (b.gunCooldownS > 0) return { fired: false, reason: "The gun is cycling." };
  // THE FEED (owner correction, Nov 9 2026): a shot is BOUGHT
  // before it is spoken — the feed aboard pays, or the gun is
  // silent with the shortage named. The debit lands where the
  // shot commits (the cooldown set below), never on a refusal.
  const feed = buggyFeedSupplies(b);
  if (feed < GUN_FEED_PER_SHOT) return { fired: false, reason: gunFeedRefusal(feed) };
  const profile = buggyMountProfile(b);
  const d = Math.hypot(target.x - b.x, target.z - b.z);
  if (d > profile.rangeM) return { fired: false, reason: "Out of the mount's reach." };
  if (target.dead || target.hp01 <= 0) return { fired: false, reason: "That one's already down." };
  b.gunCooldownS = profile.intervalS;
  b.feedSupplies = feed - GUN_FEED_PER_SHOT;
  // DISPERSION (crew-lines build): the round resolves against the
  // mount's dispersion — hit chance 1 at the muzzle falling to
  // 1 − dispersion × factor at full reach. The caller passes its
  // rng roll (the fight's stream, replays agree — the ship gun's
  // own pattern) and the seated engineer's dispersion factor (his
  // L6 rung tightens the term; 1 = plain hands). A caller that
  // passes no roll fires the old deterministic shot (roll 0 always
  // lands) — the bench callers keep their truth. The debit above
  // stands on a miss too (camera build: a miss eats; a refusal
  // never debits).
  const dispersion = profile.dispersion * (opts.dispersionFactor ?? 1);
  // THE TRACKING LADDER (owner, Nov 12 2026 — war/tracking.ts via
  // ground/target-lock.ts): the mount is ballistic class; the caller
  // prices the target's MOTION into hitFactor (the plain ladder
  // unlocked, the lock's tracked-and-strained factor locked). Absent
  // = 1, the pre-ladder price — bench callers keep their truth.
  const hitChance = (1 - dispersion * (d / profile.rangeM)) * (opts.hitFactor ?? 1);
  if ((opts.roll ?? 0) > hitChance) return { fired: true, hit: false };
  const pool = target.aegis01 ?? 0;
  const { pool: poolAfter, hpLoss } = aegisAbsorb(pool, profile.dmg);
  if (target.aegis01 !== undefined) target.aegis01 = poolAfter;
  target.hp01 = Math.max(0, target.hp01 - hpLoss);
  const down = target.hp01 <= 0;
  if (down) target.dead = true;
  return {
    fired: true,
    hit: true,
    event: { type: down ? "gun-down" : "gun-hit", id: target.id, dmg: hpLoss, aegisDmg: pool - poolAfter },
  };
}

/** THE REPAIR TRICKLE (the engineer's L8 rung, crew-lines build):
 *  while a qualified engineer rides, the hull mends at
 *  repairHullPerMin of the normalized hull per minute (mech-skills'
 *  engineerSeatBends prices the rate, aptitude included). A wreck
 *  does NOT mend — destroyed is the wreck law's word, and the tow
 *  is its only road home. Returns the hull actually restored. */
export function stepBuggyRepairTrickle(b: BuggyState, dtS: number, repairHullPerMin: number): number {
  if (!(repairHullPerMin > 0) || !(dtS > 0)) return 0;
  if (buggyDestroyed(b)) return 0;
  const before = buggyHull01(b);
  const after = Math.min(BUGGY_HULL, before + (repairHullPerMin * dtS) / 60);
  b.hull01 = after;
  return after - before;
}

// ---- run-over --------------------------------------------------------------------

export type RunOverEvent =
  | { type: "runover-hit"; id: string; dmg: number }
  | { type: "runover-down"; id: string; dmg: number }
  | { type: "warmonger-shove"; id: string; dx: number; dz: number; staggerS: number };

/**
 * THE MEETING OF WHEELS AND MEN. Called by the view each step with
 * the figures on this ground. Contact = within BUGGY_RADIUS_M of the
 * buggy's center while the machine travels at or past
 * RUN_OVER_MIN_SPEED_MS. Verdicts:
 *   · ordinary figure — speed-scaled damage to hull; the caller
 *     applies deaths to its own fight bookkeeping off the event.
 *   · a WARMONGER — NO damage, to Aegis or hull (pencil (b)): the
 *     shove event carries his displacement along the buggy's heading
 *     and his stagger window; the caller moves him.
 * One strike per figure per RUN_OVER_REHIT_S — drive-throughs wound,
 * they do not blend.
 */
export function runOverSweep(
  b: BuggyState,
  figures: readonly GroundFigure[],
): RunOverEvent[] {
  const events: RunOverEvent[] = [];
  if (buggyDestroyed(b)) return events; // a wreck runs nothing over
  const speed = Math.abs(b.speed);
  if (speed < RUN_OVER_MIN_SPEED_MS) return events;
  const fwd = forwardVec(b.heading);
  const dirX = fwd.x * Math.sign(b.speed);
  const dirZ = fwd.z * Math.sign(b.speed);
  for (const f of figures) {
    if (f.dead || f.hp01 <= 0) continue;
    const d = Math.hypot(f.x - b.x, f.z - b.z);
    if (d > BUGGY_RADIUS_M) continue;
    const last = b.hitMarks[f.id];
    if (last !== undefined && b.t - last < RUN_OVER_REHIT_S) continue;
    b.hitMarks[f.id] = b.t;
    if (f.warmonger) {
      events.push({
        type: "warmonger-shove",
        id: f.id,
        dx: dirX * WARMONGER_SHOVE_M,
        dz: dirZ * WARMONGER_SHOVE_M,
        staggerS: WARMONGER_STAGGER_S,
      });
      continue;
    }
    const dmg = RUN_OVER_DMG * Math.min(1, speed / BUGGY_TOP_SPEED_MS);
    f.hp01 = Math.max(0, f.hp01 - dmg);
    const down = f.hp01 <= 0;
    if (down) f.dead = true;
    events.push({ type: down ? "runover-down" : "runover-hit", id: f.id, dmg });
  }
  return events;
}

/** The sprite angle the render wears for a buggy seen from a camera
 *  yaw: the figure seam's front/back language, extended by the side —
 *  "back" when the machine drives away from the camera, "front" when
 *  it comes on, "side" across. (buggy-skins.ts owns the art.) This is
 *  the COARSE three-way read, kept for its pins; the render itself
 *  reads buggyViewBlend below, which melts between five masters. */
export function buggyViewAngle(buggyHeading: number, cameraYaw: number): "back" | "front" | "side" {
  let rel = buggyHeading - cameraYaw;
  while (rel > Math.PI) rel -= 2 * Math.PI;
  while (rel < -Math.PI) rel += 2 * Math.PI;
  const a = Math.abs(rel);
  if (a < Math.PI / 4) return "back";
  if (a > (3 * Math.PI) / 4) return "front";
  return "side";
}

// ---- THE SMOOTH TURN (owner, Nov 10 2026) ----------------------------
// "When it turns it needs a smooth turn, not a 90 degree angle look."
// The judge above was never the problem — stepBuggy integrates the
// heading continuously. The SNAP was the render's: three paintings
// with hard sector cuts at |rel| = 45°/135°, so the drawn viewpoint
// jumped a full quarter-turn in one frame, and the one profile
// painting stood for both flanks, so half the compass showed the
// wrong side of the machine. The fix is this blend: EIGHT directions
// stand around the machine — a painted master every 45° (back,
// back-side, side, front-side, front) with the mirrored masters
// covering the other flank — and inside a blend band around each
// 45° boundary the two neighbouring paintings CROSSFADE, so a turn
// melts through the viewpoints (Animation Law: smooth/eased motion).
//
// THE PAINTINGS' NOSE TRUTH (verified by eye over every shipped
// profile, Nov 10 2026): each set's paintings point the machine's
// NOSE LEFT in image space — base and all six races alike. Bearing
// θ = heading − cameraYaw wrapped to [0°, 360°) measures where the
// camera stands around the machine: 0° dead astern, 90° on her LEFT
// flank (there her nose crosses the screen rightward), 180° dead
// ahead, 270° on her RIGHT flank (nose leftward, the painting as
// painted). A nose-left painting therefore stands UNFLIPPED on the
// right-flank half (180°–360°) and FLIPPED on the left-flank half
// (0°–180°) — the flip turns exactly on the nose/tail line (θ = 0°
// and θ = 180°), never anywhere else.

/** The crossfade band around each 45° direction boundary, in
 *  degrees of bearing: inside it the two neighbouring paintings
 *  blend; outside it one painting stands alone at alpha 1. PENCIL —
 *  widen for a lazier melt, narrow for a snappier one. */
export const BUGGY_TURN_BLEND_BAND_DEG = 12;

/** One pass of the buggy's draw: a master painting, its mirror, and
 *  its share of the light. */
export interface BuggyViewPass {
  /** A coarse master, or a FINE half-step master when the wearer's
   *  set carries the doubled frames (buggyViewBlend's fine read). */
  angle: BuggyAngle | BuggyFineAngle;
  flip: boolean;
  /** 1 standing alone; inside a band the under-painting carries
   *  (1 − blend) and the over-painting carries blend. */
  alpha: number;
}

export interface BuggyViewBlend {
  under: BuggyViewPass;
  /** Null outside a blend band — at rest, or holding any steady
   *  bearing, the buggy draws exactly ONE painting at alpha 1. */
  over: BuggyViewPass | null;
}

/** A blend pass of the COARSE read: its angle is a coarse master,
 *  never a fine half-step. This is the whole truth of a call made
 *  without the fine flag — the coarse slot table below carries no
 *  fine angle, so a coarse blend cannot name one. */
export interface BuggyCoarseViewPass extends BuggyViewPass {
  angle: BuggyAngle;
}

/** The blend of a coarse call (see buggyViewBlend's overloads). */
export interface BuggyCoarseViewBlend extends BuggyViewBlend {
  under: BuggyCoarseViewPass;
  over: BuggyCoarseViewPass | null;
}

/** The eight directions, one per 45° of bearing: slot k stands at
 *  bearing k × 45°. Slots 5–7 re-wear the front-side, side and
 *  back-side masters of the other flank un-flipped; slots 1–3 wear
 *  the same masters flipped (the nose truth above). */
const BUGGY_VIEW_SLOTS: ReadonlyArray<{ angle: BuggyAngle; flip: boolean }> = [
  { angle: "back", flip: false }, //      0° — dead astern
  { angle: "backside", flip: true }, //   45° — rear + her left flank
  { angle: "side", flip: true }, //       90° — her left profile
  { angle: "frontside", flip: true }, // 135° — front + her left flank
  { angle: "front", flip: false }, //    180° — dead ahead
  { angle: "frontside", flip: false }, // 225° — front + her right flank
  { angle: "side", flip: false }, //      270° — her right profile
  { angle: "backside", flip: false }, // 315° — rear + her right flank
];

/** THE DOUBLED SWEEP (skin sweep, Nov 23 2026): sixteen directions,
 *  one per 22.5° of bearing, for a set that carries the FINE masters
 *  (buggy-skins' fine seams). The coarse eight stand at their own
 *  bearings unchanged; the eight half-step slots wear the fine
 *  paintings, flipped by the same nose truth — a nose-left painting
 *  flips on the left-flank half (0°–180°), stands plain on the
 *  right-flank half. A set WITHOUT fine masters never reads this
 *  table: buggyViewBlend's fine flag stays false and the coarse
 *  sweep above remains its whole truth. */
const BUGGY_FINE_VIEW_SLOTS: ReadonlyArray<{ angle: BuggyAngle | BuggyFineAngle; flip: boolean }> = [
  { angle: "back", flip: false }, //              0° — dead astern
  { angle: "backquarter", flip: true }, //        22.5°
  { angle: "backside", flip: true }, //           45°
  { angle: "backsidequarter", flip: true }, //    67.5°
  { angle: "side", flip: true }, //               90°
  { angle: "sidequarter", flip: true }, //        112.5°
  { angle: "frontside", flip: true }, //          135°
  { angle: "frontsidequarter", flip: true }, //   157.5°
  { angle: "front", flip: false }, //             180° — dead ahead
  { angle: "frontsidequarter", flip: false }, //  202.5°
  { angle: "frontside", flip: false }, //         225°
  { angle: "sidequarter", flip: false }, //       247.5°
  { angle: "side", flip: false }, //              270°
  { angle: "backsidequarter", flip: false }, //   292.5°
  { angle: "backside", flip: false }, //          315°
  { angle: "backquarter", flip: false }, //       337.5°
];

/** The render's direction truth: which painting(s) a buggy at this
 *  heading wears from this camera, and at what shares. Pure — the
 *  sweep is pinned degree by degree in vehicles.test.ts. With
 *  `fine` set (the wearer's set carries the doubled frames), the
 *  same read runs over the sixteen-slot table: the turn steps at
 *  22.5° and melts inside the same 12° band, so a turning machine
 *  crossfades twice as often and never jumps a whole 45° painting.
 *
 *  The overloads state the read's own truth by flag: a call WITHOUT
 *  the fine flag (or with it false) steps the coarse table only, so
 *  its passes are BuggyCoarseViewPass — a consumer holding only
 *  coarse masters (the engine-compare harness) needs no cast. A
 *  fine call, or a flag the caller cannot narrow to a literal,
 *  returns the wide blend. */
export function buggyViewBlend(buggyHeading: number, cameraYaw: number, fine?: false): BuggyCoarseViewBlend;
export function buggyViewBlend(buggyHeading: number, cameraYaw: number, fine: true): BuggyViewBlend;
export function buggyViewBlend(buggyHeading: number, cameraYaw: number, fine: boolean): BuggyViewBlend;
export function buggyViewBlend(buggyHeading: number, cameraYaw: number, fine = false): BuggyViewBlend {
  const slots = fine ? BUGGY_FINE_VIEW_SLOTS : BUGGY_VIEW_SLOTS;
  const count = slots.length;
  const seg = 360 / count;
  let rel = ((buggyHeading - cameraYaw) * 180) / Math.PI;
  rel = ((rel % 360) + 360) % 360;
  const u = rel / seg; // bearing in slot units, [0, count)
  // The nearest direction boundary (boundaries stand at u = k + 0.5)
  // and the signed distance to it in degrees of bearing.
  const n = Math.round(u + 0.5);
  const dDeg = (u - (n - 0.5)) * seg;
  if (Math.abs(dDeg) > BUGGY_TURN_BLEND_BAND_DEG / 2) {
    const slot = slots[Math.round(u) % count];
    return { under: { ...slot, alpha: 1 }, over: null };
  }
  const blend = 0.5 + dDeg / BUGGY_TURN_BLEND_BAND_DEG;
  return {
    under: { ...slots[(n - 1 + count) % count], alpha: 1 - blend },
    over: { ...slots[n % count], alpha: blend },
  };
}
