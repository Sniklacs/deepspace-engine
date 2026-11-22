// ============================================================================
// SHIP FLIGHT — the hero flies his own ship over the ground (owner,
// Nov 4 2026: "players will be in first person quite a bit, and
// eventually will be able to fly their ships to the sites"; the flight
// law itself ruled Nov 5 2026).
//
// SHIP vs WARMONGER — THE RULING (owner, Nov 5 2026, approved verbatim
// and ordered put down):
//   · Ship guns vs a Warmonger = real damage, AEGIS-FIRST, NO one-shot
//     executions — a ship must sustain fire to kill him. "Big weapons
//     kill statues, not players."
//   · A ship must DESCEND into ground-gun reach to be effective
//     against ground heroes: altitude is safety bought with
//     uselessness.
//   · A ship LANDING on a hero is mass, not fire: it crushes even
//     through the Aegis — but a descent is always TELEGRAPHED (shadow
//     + warning, the God's Eye law), so standing under it is the
//     hero's choice, never a cheap death.
//
// THE PILOT CLAUSE (same sitting): the ship is driven by the player
// THROUGH his hero avatar — heroes carry SHIP SKILLS (game/pilot-
// skills.ts), and handling, gunnery and pace scale with the pilot
// hero's level on that line. This module consumes the multipliers; it
// never reads the skill record itself.
//
// This module is the flight JUDGE — pure, deterministic, DOM-free, the
// ground-fight.ts pattern. The view flies it and renders it (shadow
// included); every law above is enforced HERE and pinned by
// ship-flight.test.ts.
//
// SOUND: the owner alone picks sounds. Flight adds NO audio here —
// the view may speak only through the game's existing shelf, and any
// ship voice is his pick to make, flagged in the crew report.
// ============================================================================

import { ROCK_STEP_OVER_M, forwardVec, type GroundBox } from "./ground-model";
import { aegisAbsorb } from "../war/troop-xp";
import { TURRETS } from "../war/beachheads";
import { remnantIntervalS } from "../modifiers";
import { armorKindTakenMult, armorPoolAbsorb, type ArmorKind } from "../armor";
import { shieldAbsorb, shieldSpend, shieldStep } from "../shields";
import { weaponDef, type DamageKind } from "../weapons";
import { raceBendOf } from "../race-hulls";
import {
  GUN_FEED_FACTORY,
  GUN_FEED_PER_SHOT,
  gunFeedRefusal,
  type GroundFigure,
} from "./vehicles";
import type { PilotMultipliers } from "../pilot-skills";

// ---- the altitude law -------------------------------------------------------

/** Ground-gun reach, meters — the hero's own rifle reach
 *  (ground-fight.ts WEAPONS_RANGE_M). At or below this altitude the
 *  ship is IN the fight: its guns resolve against the ground AND the
 *  ground's guns can reach it. Above it, the ship is safe — and its
 *  fire cannot resolve a ground hero. Safety bought with uselessness,
 *  priced in the open. */
export const SHIP_EFFECTIVE_CEILING_M = 45;
/** The flight ceiling of this surface (PENCIL). */
export const SHIP_MAX_ALTITUDE_M = 120;

// ---- orbit (the space chapter, Phase 1 — owner, Nov 8 2026) ----------------
//
// "We start with command ships — number one. I want them to be able to
// reach low orbit or space. We're going through space anyway, so I
// want to SEE a command ship in space."
//
// ORBIT IS AN ALTITUDE BAND, not a new mode and not a new ship: the
// hull that flies the surface is the hull that climbs (the space
// chapter flies the manufactured roster — no parallel fleet). The
// surface ceiling stops being a wall: hold climb at the ceiling and
// the engines punch through at ORBIT_CLIMB_MS up to ORBIT_ALTITUDE_M,
// the floor of low orbit (both PENCILS, the owner's table). The
// altitude law is untouched in spirit — higher is still safety bought
// with uselessness: shipInGroundFight already reads the same 45 m
// line both directions, and orbit is far above it. The landing law is
// untouched in fact: beginLanding and the gentle flown set-down both
// work from orbit — the descent is long, the telegraph honest near
// the ground, the crush verdict still only at touchdown.

/** Low orbit's floor, meters (PENCIL). At or above it, she's in orbit. */
export const ORBIT_ALTITUDE_M = 400;
/** The punch-through climb rate above the surface ceiling, m/s
 *  before the pilot's handling (PENCIL — the engines' second voice). */
export const ORBIT_CLIMB_MS = 26;

/** In orbit: flying, at or above the orbit floor. */
export function shipInOrbit(s: ShipState): boolean {
  return s.mode === "flying" && s.altitudeM >= ORBIT_ALTITUDE_M;
}

/** The sky's cross-fade, 0..1: 0 at/below the ground-fight ceiling
 *  (the dusk band owns the sky), 1 at orbit (the space band owns it),
 *  eased between. The view samples both bands and mixes by this — the
 *  ascent is READ in the sky, not announced in a toast. */
export function orbitSkyBlend(altitudeM: number): number {
  if (altitudeM <= SHIP_EFFECTIVE_CEILING_M) return 0;
  if (altitudeM >= ORBIT_ALTITUDE_M) return 1;
  const t = (altitudeM - SHIP_EFFECTIVE_CEILING_M) / (ORBIT_ALTITUDE_M - SHIP_EFFECTIVE_CEILING_M);
  return t * t * (3 - 2 * t);
}
/** Climb / descent rates, m/s, before the pilot's handling. */
export const SHIP_CLIMB_MS = 11;
export const SHIP_DESCENT_MS = 9;
/** Top pace, m/s, before the pilot's speed multiplier — the BASE
 *  the bonuses stack on: 300 mph, owner LAW (Nov 20 2026, the
 *  speed ruling: "vehicle base speeds are law — the command ship
 *  flies 300 mph base, bonuses/upgrades stack on top"). */
export const SHIP_TOP_SPEED_MS = 134.112;
export const SHIP_TURN_RATE = 1.1;

// ---- THE JET STICK (owner, Nov 10 2026) -------------------------------------
//
// "The fucking joystick has to be like a jet joystick in the ship…
// I want to fly it like a fucking airplane like a jet and it goes
// up. Okay, so it takes off. And then I can fly it."
//
// The boat model is dead for the ship: flight is THROUGH THE NOSE.
// The stick's Y is PITCH (pull = nose up — the jet convention, the
// way a real stick works: pull back and she climbs), the stick's X
// is ROLL into a bank, and heading follows the bank like a real
// airplane (banked turn rate ∝ sin(bank)). Throttle stays thrust:
// forward speed follows it through the pilot's speed multiplier.
// The old separate climb axis is retired as a flight control —
// altitude is no longer a decision beside the flight, it is what
// the nose does at speed: climb/dive rate = airspeed × sin(pitch).
//
// THE VTOL PENCIL (named, not hidden): these hulls carry lift fans
// (they park on open ground and work mining rocks at ~120 m, which
// a pure fixed-wing model cannot do). Below SHIP_VTOL_BLEND_SPEED_MS
// the fans answer the stick directly — pull = lift at SHIP_CLIMB_MS,
// stick X also yaws her at SHIP_TURN_RATE — and both fade out as
// airspeed builds and the nose takes over. At a rock, throttle at
// zero and stick centered, she HOVERS: fine work stays possible.
// On the GROUND the fans do NOT lift her (no helicopter pop): she
// rolls, and leaves the ground only when airspeed and nose say so
// (SHIP_LIFTOFF_SPEED_MS with the nose up past
// SHIP_LIFTOFF_PITCH_RAD) — a jet leaving the ground.
//
// PILOT MAPPING (the pilot clause, restated for the jet): handling
// bends PITCH, ROLL and TURN response (attitude rates + the VTOL
// yaw); speed bends thrust as before. THE DRY SHIP: no power = no
// fans, no thrust (the view already gates the throttle), pitch
// authority fades with airspeed, the nose settles into a shallow
// dive, and she comes down at the standing descent rate — no glide
// model, no saved-by-lift ending. All numbers PENCIL.

/** Nose authority: full-stick pitch attitude, radians (~55°). */
export const SHIP_PITCH_MAX_RAD = 0.96;
/** Full-stick bank angle, radians (~65°). */
export const SHIP_BANK_MAX_RAD = 1.13;
/** Attitude approach rates, /s at full stick, before handling. */
export const SHIP_PITCH_RATE = 1.7;
export const SHIP_ROLL_RATE = 2.4;
/** Spring-to-level rates, /s, stick centered. */
export const SHIP_PITCH_CENTER_RATE = 2.2;
export const SHIP_BANK_CENTER_RATE = 1.8;
/** Banked turn rate at sin(bank) = 1, rad/s (PENCIL). */
export const SHIP_JET_TURN_RATE = 1.9;
/** Small direct rudder from stick X at low bank, rad/s (PENCIL). */
export const SHIP_RUDDER_RATE = 0.3;
/** Airspeed where the VTOL fans have fully handed over to the nose. */
export const SHIP_VTOL_BLEND_SPEED_MS = 14;
/** Liftoff: she leaves the ground at this airspeed, nose up. */
export const SHIP_LIFTOFF_SPEED_MS = 12;
export const SHIP_LIFTOFF_PITCH_RAD = 0.14;
/** Flown climb/descent caps below the surface ceiling, m/s. */
export const SHIP_JET_CLIMB_CAP_MS = 18;
export const SHIP_JET_DESCENT_CAP_MS = 16;
/** The ship's own hull, normalized — ground fire at/below the ceiling
 *  can spend it; at 0 the ship is DOWN (the view owns the fall). */
export const SHIP_HULL = 1;

// ---- ship guns vs the ground -------------------------------------------------

/** Damage per landed round BEFORE the pilot's gunnery, normalized-hp
 *  units — the same units the Aegis pool and hull live in. Against a
 *  Warmonger's full soak (1.00 hull + 2.00 Aegis = 3.00) a lone L1
 *  pilot needs ~67 landed rounds: sustained fire, structurally. */
export const SHIP_GUN_DMG = 0.045;
/** The no-execution guarantee, structural: one round can never take
 *  more than this fraction of the target's ENTRY soak (hull + Aegis
 *  as he entered). Even a hypothetical future gun that outgrows
 *  SHIP_GUN_DMG cannot one-shot through this cap. */
export const SHIP_GUN_MAX_SHOT_FRAC = 0.05;
/** The guns' cycle, seconds per round. */
export const SHIP_GUN_INTERVAL_S = 0.5;
/** Base hit chance at effective altitude (the pilot's gunnery scales
 *  damage, not luck, in v1 — PENCIL). */
export const SHIP_GUN_HIT_CHANCE = 0.8;

// ---- fitted guns + hull (the loadout build, Nov 6 2026) --------------------
//
// THE FIT IS REAL: a ship's guns are FITTED (game/vehicle-loadouts.ts
// owns the fitting; this judge reads ShipState.gunKind). The hull's
// integral gun fires at the baseline constants above. A fitted turret
// kind fires with its own weight — damage scaled off the array's
// published power against the chaingun's (TURRETS[kind].power / 6),
// the same derivation the buggy's cage uses, so a kind means the same
// thing on both machines. The no-execution cap (SHIP_GUN_MAX_SHOT_FRAC)
// binds EVERY profile structurally — a heavier fitted gun still cannot
// one-shot a Warmonger; sustained fire remains the law. Kinds with no
// figure-shooting gun cannot be fitted (shipGunProfileFor answers
// null; the fitting refuses in plain words). Size classes for ship
// guns are the owner's open pencil — kinds, not sizes, until he rules.
// All numbers PENCIL.

export interface ShipGunProfile {
  dmg: number;
  intervalS: number;
}

export function shipGunProfileFor(kind: string | null | undefined): ShipGunProfile | null {
  if (!kind) return { dmg: SHIP_GUN_DMG, intervalS: SHIP_GUN_INTERVAL_S };
  const spec = (TURRETS as Record<string, { power: number; weapon: boolean }>)[kind];
  if (!spec || !spec.weapon || spec.power <= 0) return null;
  return {
    dmg: Math.max(0.02, Math.min(0.12, SHIP_GUN_DMG * (spec.power / 6))),
    intervalS: SHIP_GUN_INTERVAL_S,
  };
}

/** The profile the ship's guns fire with RIGHT NOW. A REMNANT gun
 *  (salvage law) fires at half rate — interval doubled, damage
 *  untouched (remnantIntervalS, game/modifiers.ts).
 *
 *  THE RACE BEND (weapons & armor wave — race-hulls.ts is the one
 *  table): when the caller names the colony's race, a KINETIC gun
 *  deals the bend's kineticDmgMult (Draconians ×1.15) — read from
 *  the fitted weapon's catalogue kind; her hull gun (kind null) is
 *  a kinetic gun by every standing read. No race named = the
 *  standing profile, exactly. */
export function shipGunProfile(s: ShipState, race?: string | null): ShipGunProfile {
  const p = shipGunProfileFor(s.gunKind) ?? { dmg: SHIP_GUN_DMG, intervalS: SHIP_GUN_INTERVAL_S };
  let dmg = p.dmg;
  if (race) {
    const kind = s.gunKind ? weaponDef(s.gunKind)?.kind : "kinetic";
    if (kind === "kinetic") dmg = dmg * raceBendOf(race).kineticDmgMult;
  }
  if (s.gunRemnant) return { dmg, intervalS: remnantIntervalS(p.intervalS, true) };
  return { dmg, intervalS: p.intervalS };
}

// HULL PLATING: tiers of armorkit on the hull — armor bought with
// speed, the buggy's trade at ship scale. The tier buys real hull
// (hullMax01 rises; ground fire must spend more to down her) and pays
// for it in top pace in stepShip. Values PENCIL.

/** Hull plating tiers the frame can carry (0 = bare). */
export const SHIP_HULL_MAX_TIER = 3;
/** Extra hull per tier, as a fraction of SHIP_HULL (PENCIL). */
export const SHIP_HULL_PER_TIER = 0.5;
/** Pace kept per hull tier (PENCIL): tier 3 runs at 0.82×. */
export const SHIP_HULL_SPEED_PER_TIER = 0.06;

export function shipHullTier(s: ShipState): number {
  const t = Math.floor(s.hullTier ?? 0);
  return Math.max(0, Math.min(SHIP_HULL_MAX_TIER, Number.isFinite(t) ? t : 0));
}

/** The ship's whole-hull as fitted — what "undamaged" means for her. */
export function shipHullMax(s: ShipState): number {
  if (typeof s.hullMax01 === "number" && Number.isFinite(s.hullMax01) && s.hullMax01 > 0) return s.hullMax01;
  return SHIP_HULL * (1 + SHIP_HULL_PER_TIER * shipHullTier(s));
}

export function shipHullSpeedFactor(s: ShipState): number {
  return 1 - SHIP_HULL_SPEED_PER_TIER * shipHullTier(s);
}

// ---- the telegraphed landing ---------------------------------------------------

/** The warning, seconds: the shadow is on the ground and the word is
 *  out for this long before mass arrives. Any hero who walks out of
 *  the circle in the window lives — the verdict reads positions AT
 *  TOUCHDOWN, never at the warning. */
export const LANDING_WARN_S = 3;
/** The crush circle, meters from the ship's center — the footprint
 *  a landing ship actually occupies. */
export const SHIP_CRUSH_RADIUS_M = 6;

export type ShipMode = "parked" | "flying" | "landing" | "down";

export interface ShipState {
  x: number;
  z: number;
  /** The ground-model yaw convention (forwardVec). */
  heading: number;
  /** Meters above the ground plane. 0 = on the ground. */
  altitudeM: number;
  /** Signed pace along the heading, m/s. */
  speed: number;
  /** THE JET STICK's attitude (Nov 10 2026): nose pitch, radians —
   *  + is nose up. Flown by stepShip from the stick; the view banks
   *  and pitches her figure by these, the cockpit yoke follows
   *  them. Absent on pre-jet saves — zeroed on first step. */
  pitch?: number;
  /** Bank (roll), radians — + is right wing down (banked right). */
  bank?: number;
  mode: ShipMode;
  /** The ship's hull, normalized (SHIP_HULL at whole). */
  hull01: number;
  /** Seconds left of the telegraph while mode == "landing". */
  landingT: number;
  /** Sim seconds until the guns may fire again. */
  gunCooldownS: number;
  /** The hero flying her — the pilot clause made a field: his skill
   *  line is what the multipliers were read from at takeoff. */
  pilotHeroId: string;
  /** THE FITTED GUNS (loadout build): the turret kind in the mounts,
   *  written by applyShipFit (game/vehicle-loadouts.ts). Null/absent
   *  = the hull's integral gun at baseline. shipFireAtFigure fires
   *  THIS kind's profile — the fit is read in the judge. */
  gunKind?: string | null;
  /** THE FITTED GUN IS A REMNANT (salvage law, Nov 21 2026): a
   *  salvaged piece in the mounts — she fires at HALF rate of fire
   *  (interval doubles), damage untouched. Written by applyShipFit
   *  from the fit record's gun instance. */
  gunRemnant?: boolean;
  /** THE FITTED HULL tier (loadout build): armorkit tiers on the
   *  hull, written by applyShipFit. Raises hullMax01, taxes pace. */
  hullTier?: number;
  /** The whole-hull as fitted (loadout build): SHIP_HULL grown by
   *  the hull tiers. Absent = derived from hullTier (shipHullMax). */
  hullMax01?: number;
  /** THE PLATING'S KIND (weapons & armor wave — spec §3): plate /
   *  ablative / reactive, written by applyShipFit. Absent = plate.
   *  shipTakeHit prices the kind against the firing weapon's word. */
  platingKind?: ArmorKind;
  /** THE FITTED PLATING IS A REMNANT (salvage law): a salvaged
   *  piece — its kind answer bends at half in shipTakeHit (the
   *  tier's hull bonus already halves in applyShipFit). */
  platingRemnant?: boolean;
  /** THE SOAK POOL (spec §3): tier × 150 points of her pool word,
   *  eaten before the hull. Spent by hits; restored only by a
   *  refit (applyShipFit, on a kind/tier change). Absent = 0. */
  armorPoolPts?: number;
  /** THE SHIELD (loadout-stage build, Nov 22 2026 — game/shields.ts
   *  ShieldLiveState): the fitted generator's pool, stamped by
   *  applyShipFit. shipTakeHit eats it FIRST, before the armor
   *  pool; stepShip recharges it out of combat. Absent = no
   *  generator stands — she is unshielded and prices as ever. */
  shieldPoolPts?: number;
  shieldMaxPts?: number;
  shieldRegenWaitS?: number;
  shieldCollapsed?: boolean;
  shieldFitKey?: string;
  /** Flight minutes banked toward the next whole-minute pilot XP
   *  award (the view awards; this is only the accumulator's home). */
  airMinutes: number;
  /** HER POWER (burn-cascade build, Nov 9 2026): the tanks aboard +
   *  the active source, judged by game/vehicle-power.ts — the ship
   *  burns BOTH powers under the same cascade as the buggy, deeper
   *  per meter (SHIP_BURN_MULTIPLIER). Absent = a machine that
   *  predates the burn; the spawn seam fields her at the factory
   *  fill. A DOWN ship burns nothing: stepShip never flies her, and
   *  the view steps her power only in flight. */
  power?: import("../vehicle-power").MachinePower;
  /** HER GUN FEED (camera build — owner correction, Nov 9 2026):
   *  the same carried ledger as the buggy's (game/ground/
   *  vehicles.ts's feed section is the law): her guns eat supplies
   *  at the chaingun family's price, paid from what she carries.
   *  Absent = a machine that predates the feed — she fields at the
   *  factory load (shipFeedSupplies is the read). */
  feedSupplies?: number;
}

/** DESTROYED (burn-cascade build): the ship's wreck state, standing
 *  since the vehicles build — hull 0 puts her DOWN, the wreck lies
 *  where she fell, every verb refuses her, and shipInGroundFight's
 *  flying/landing gate means no gun may target her. This read names
 *  the one truth both the view and the wave-2 tow will consume. */
export function shipDestroyed(s: ShipState): boolean {
  return s.mode === "down" || s.hull01 <= 0;
}

export function createShip(x: number, z: number, heading: number, pilotHeroId: string): ShipState {
  return {
    x,
    z,
    heading,
    altitudeM: 0,
    speed: 0,
    pitch: 0,
    bank: 0,
    mode: "parked",
    hull01: SHIP_HULL,
    landingT: 0,
    gunCooldownS: 0,
    pilotHeroId,
    airMinutes: 0,
    feedSupplies: GUN_FEED_FACTORY,
  };
}

export interface ShipInput {
  /** -1..1 — thrust: + is forward along the heading, through the
   *  pilot's speed multiplier as it always was. */
  throttle: number;
  /** THE STICK, Y: -1..1 — + is PULL (nose up, the jet
   *  convention), − is push (nose down). At speed this pitches the
   *  nose and flight follows it; at VTOL speeds the lift fans
   *  answer it directly. */
  pitch: number;
  /** THE STICK, X: -1..1 — + rolls right into a bank; heading
   *  follows the bank. At VTOL speeds it also yaws her directly. */
  roll: number;
  /** Her power state (the view's dry verdict): false = no thrust
   *  answer, no fans, fading nose authority, the standing powerless
   *  descent. Absent = powered (tests, judges). */
  powered?: boolean;
}

/** Take off from parked: the ship leaves the ground under her pilot. */
export function takeOff(s: ShipState): { ok: boolean; error?: string } {
  if (s.mode === "down") return { ok: false, error: "She's down — a wreck doesn't fly." };
  if (s.mode !== "parked") return { ok: false, error: "She's already airborne." };
  if (s.hull01 <= 0) return { ok: false, error: "Her hull is spent — she can't lift." };
  s.mode = "flying";
  return { ok: true };
}

/** One flight step — THE JET MODEL (Nov 10 2026). Attitude is flown
 *  from the stick (pitch + bank, rates bent by the pilot's
 *  handling), heading follows the bank, climb/dive is airspeed ×
 *  sin(pitch) with the VTOL fans answering the stick below
 *  SHIP_VTOL_BLEND_SPEED_MS. While LANDING the ship is committed:
 *  the stick is dead, she holds her ground track and sinks at the
 *  descent rate — the pilot chose the spot when he began the
 *  descent, and pitch flight hands over to that contract whole. */
export function stepShip(
  s: ShipState,
  input: ShipInput,
  dt: number,
  pilot: PilotMultipliers,
): ShipState {
  const step = Math.max(0, Math.min(dt, 1 / 20));
  s.gunCooldownS = Math.max(0, s.gunCooldownS - step);
  // THE SHIELD'S CLOCK (loadout-stage build): the pool recharges
  // out of combat in EVERY mode — parked at the stage included;
  // a DOWN ship's does not (dead metal).
  if (s.mode !== "down") shieldStep(s, step);
  if (s.mode !== "flying" && s.mode !== "landing") return s;
  if (!Number.isFinite(s.pitch ?? NaN)) s.pitch = 0;
  if (!Number.isFinite(s.bank ?? NaN)) s.bank = 0;
  const throttle = Math.max(-1, Math.min(1, input.throttle));
  const stickPitch = Math.max(-1, Math.min(1, input.pitch));
  const stickRoll = Math.max(-1, Math.min(1, input.roll));
  const powered = input.powered !== false;
  const wasAirborne = s.altitudeM > 0;
  // FITTED HULL TAXES THE PACE: armor bought with speed, paid per step.
  const topSpeed = SHIP_TOP_SPEED_MS * pilot.speed * shipHullSpeedFactor(s) * (s.mode === "landing" ? 0.15 : 1);
  const wish = throttle * topSpeed;
  const blend = 1 - Math.exp(-1.6 * step);
  s.speed += (wish - s.speed) * blend;
  if (throttle === 0 && Math.abs(s.speed) < 0.05) s.speed = 0;
  if (s.mode === "landing") {
    // THE HANDOVER: pitch flight ends where the landing commit
    // begins. The committed branch is the standing contract word
    // for word — stick dead, attitude settling level as she sinks,
    // telegraph counting down, touchdown judged by the caller.
    s.pitch = (s.pitch ?? 0) * Math.exp(-2.5 * step);
    s.bank = (s.bank ?? 0) * Math.exp(-2.5 * step);
    const fwdL = forwardVec(s.heading);
    s.x += fwdL.x * s.speed * step;
    s.z += fwdL.z * s.speed * step;
    s.altitudeM = Math.max(0, s.altitudeM - SHIP_DESCENT_MS * (0.7 + 0.3 * pilot.handling) * step);
    s.landingT = Math.max(0, s.landingT - step);
    return s;
  }
  // ---- attitude: the stick flies the nose and the wings ------------
  // Pitch authority fades on a dry ship as her airspeed bleeds —
  // and her nose settles into a shallow dive on its own.
  const dryAuthority = powered ? 1 : Math.max(0, Math.min(1, s.speed / 20));
  const pitchTarget = powered ? stickPitch * SHIP_PITCH_MAX_RAD : -0.18;
  const pitchRate = (Math.abs(stickPitch) > 0.02 && powered ? SHIP_PITCH_RATE : SHIP_PITCH_CENTER_RATE) * pilot.handling * (powered ? 1 : dryAuthority);
  s.pitch = (s.pitch ?? 0) + (pitchTarget - (s.pitch ?? 0)) * (1 - Math.exp(-Math.max(0.05, pitchRate) * step));
  const bankTarget = powered ? stickRoll * SHIP_BANK_MAX_RAD : 0;
  const bankRate = (Math.abs(stickRoll) > 0.02 && powered ? SHIP_ROLL_RATE : SHIP_BANK_CENTER_RATE) * pilot.handling * (powered ? 1 : dryAuthority);
  s.bank = (s.bank ?? 0) + (bankTarget - (s.bank ?? 0)) * (1 - Math.exp(-Math.max(0.05, bankRate) * step));
  // ---- heading: the bank turns her ---------------------------------
  const vtolBlend = 1 - Math.max(0, Math.min(1, Math.abs(s.speed) / SHIP_VTOL_BLEND_SPEED_MS));
  const bankTurn = Math.sin(s.bank ?? 0) * SHIP_JET_TURN_RATE * (0.35 + 0.65 * (1 - vtolBlend));
  const vtolYaw = stickRoll * SHIP_TURN_RATE * vtolBlend;
  const rudder = stickRoll * SHIP_RUDDER_RATE * (1 - vtolBlend) * (1 - Math.abs(Math.sin(s.bank ?? 0)));
  s.heading += (bankTurn + (vtolYaw + rudder) * pilot.handling) * step;
  const fwd = forwardVec(s.heading);
  s.x += fwd.x * s.speed * step;
  s.z += fwd.z * s.speed * step;
  // ---- altitude: through the nose, fans at low speed ---------------
  const noseVertical = s.speed * Math.sin(s.pitch ?? 0);
  let vertical: number;
  if (!powered) {
    // THE DRY DESCENT: no fans, no glide — the standing descent
    // rate, eased only while she still carries real airspeed.
    const drySink = SHIP_DESCENT_MS * (0.7 + 0.3 * pilot.handling) * (1 - 0.75 * Math.max(0, Math.min(1, Math.abs(s.speed) / SHIP_TOP_SPEED_MS)));
    vertical = Math.min(noseVertical, -drySink);
  } else {
    vertical = noseVertical + stickPitch * SHIP_CLIMB_MS * vtolBlend;
  }
  // Caps: the punch-through band above the surface ceiling flies at
  // ORBIT_CLIMB_MS, as it always did; below it the jet caps rule.
  if (s.altitudeM >= SHIP_MAX_ALTITUDE_M) {
    vertical = Math.max(-SHIP_JET_DESCENT_CAP_MS, Math.min(ORBIT_CLIMB_MS, vertical));
  } else {
    vertical = Math.max(-SHIP_JET_DESCENT_CAP_MS, Math.min(SHIP_JET_CLIMB_CAP_MS, vertical));
  }
  // The cap reads where she IS: a hull already in the orbit band
  // keeps the orbit cap whatever the stick does, so releasing the
  // stick up there never snaps her back to the surface ceiling —
  // altitude changes only at a flown rate.
  const ceiling = vertical > 0 || s.altitudeM > SHIP_MAX_ALTITUDE_M ? ORBIT_ALTITUDE_M : SHIP_MAX_ALTITUDE_M;
  if (!wasAirborne) {
    // THE TAKEOFF ROLL: on the ground she rolls and the nose may
    // rise, but she leaves the ground only when airspeed + nose
    // say so. A roll that dies (throttle cut) parks her honestly.
    const lifts = powered && s.speed >= SHIP_LIFTOFF_SPEED_MS && (s.pitch ?? 0) >= SHIP_LIFTOFF_PITCH_RAD && vertical > 0;
    if (lifts) {
      s.altitudeM = Math.min(ceiling, vertical * step);
    }
    // No liftoff, no park: a ship that took off and rolls to a stop
    // on the ground sits in flying mode at altitude 0 (the standing
    // contract — parking is the landing procedure's or a flown
    // descent's verdict, never a timer's).
  } else {
    s.altitudeM = Math.max(0, Math.min(ceiling, s.altitudeM + vertical * step));
    if (s.altitudeM === 0 && vertical < 0) {
      // A flown descent that reaches the ground WITHOUT the landing
      // procedure sets her down gently — parked, no crush, no
      // telegraph owed: she came down at descent pace under control,
      // she did not fall on anyone. The CRUSH belongs to the landing
      // procedure alone (beginLanding) — mass arriving as a weapon.
      s.mode = "parked";
      s.speed = 0;
      s.pitch = 0;
      s.bank = 0;
    }
  }
  s.airMinutes += step / 60;
  return s;
}

/** THE CEILING VERDICT: can this ship's fire resolve against the
 *  ground right now — and can the ground's fire reach her? One line,
 *  both directions: the ruling prices altitude the same both ways. */
export function shipInGroundFight(s: ShipState): boolean {
  return (s.mode === "flying" || s.mode === "landing") && s.altitudeM <= SHIP_EFFECTIVE_CEILING_M;
}

export type ShipGunEvent =
  | { type: "ship-hit"; id: string; dmg: number; aegisDmg: number }
  | { type: "ship-down"; id: string; dmg: number; aegisDmg: number };

/**
 * ONE ROUND of ship fire against a ground figure. The caller passes
 * its rng roll (the fight's stream — replays agree). Verdicts:
 *   · above the ceiling — refused: "too high" (the altitude law).
 *   · a miss — the round flies, nothing lands.
 *   · a hit — damage = SHIP_GUN_DMG × the pilot's gunnery, hard-capped
 *     at SHIP_GUN_MAX_SHOT_FRAC of the target's entry soak, burned
 *     AEGIS FIRST through aegisAbsorb (the battle scene's own burn).
 * `entrySoak` is the target's hull + Aegis as he ENTERED (the cap's
 * measure — a wounded Warmonger is not cheaper to execute).
 */
/** The feed aboard, read honestly — the buggy's law, the ship's
 *  ledger (an absent block fields at the factory load). */
export function shipFeedSupplies(s: ShipState): number {
  const f = s.feedSupplies;
  return typeof f === "number" && Number.isFinite(f) ? Math.max(0, Math.floor(f)) : GUN_FEED_FACTORY;
}

/** The ship gun's press-time refusal: the states in which her guns
 *  cannot bear at all — parked or down (the judge's own gate, read
 *  without firing; single-sourced with shipFireAtFigure below). */
export function shipGunRefusal(s: ShipState): string | null {
  if (s.mode === "down" || s.mode === "parked") return "She's not flying.";
  return null;
}

export function shipFireAtFigure(
  s: ShipState,
  target: GroundFigure & { entrySoak: number },
  pilot: PilotMultipliers,
  roll: number,
  // THE TRACKING LADDER (owner, Nov 12 2026): the caller's motion
  // price for this target (ground/target-lock.ts — the ladder
  // unlocked, the lock's factor locked). Absent = 1, the old price.
  hitFactor = 1,
  // THE RACE BEND (weapons & armor wave): the firing colony's race —
  // a kinetic gun deals its bend (shipGunProfile prices it). Absent
  // = unbent, the standing price.
  race?: string | null,
): { fired: boolean; hit?: boolean; event?: ShipGunEvent; reason?: string } {
  const refusal = shipGunRefusal(s);
  if (refusal) return { fired: false, reason: refusal };
  if (s.gunCooldownS > 0) return { fired: false, reason: "The guns are cycling." };
  // THE FEED (owner correction, Nov 9 2026): the ship's guns eat
  // from the same carried ledger as the buggy's — a shot is bought
  // before it is spoken, a miss included (the debit lands where
  // the shot commits, below).
  const feed = shipFeedSupplies(s);
  if (feed < GUN_FEED_PER_SHOT) return { fired: false, reason: gunFeedRefusal(feed) };
  if (!shipInGroundFight(s)) {
    return {
      fired: false,
      reason: `Too high — at ${Math.round(s.altitudeM)} m her fire can't resolve the ground. Descend to ${SHIP_EFFECTIVE_CEILING_M} m or below to engage.`,
    };
  }
  if (target.dead || target.hp01 <= 0) return { fired: false, reason: "That one's already down." };
  const profile = shipGunProfile(s, race);
  s.gunCooldownS = profile.intervalS;
  s.feedSupplies = feed - GUN_FEED_PER_SHOT;
  if (roll > SHIP_GUN_HIT_CHANCE * hitFactor) return { fired: true, hit: false };
  const raw = profile.dmg * pilot.gunnery;
  const capped = Math.min(raw, Math.max(0, target.entrySoak) * SHIP_GUN_MAX_SHOT_FRAC);
  const pool = target.aegis01 ?? 0;
  const { pool: poolAfter, hpLoss } = aegisAbsorb(pool, capped);
  if (target.aegis01 !== undefined) target.aegis01 = poolAfter;
  target.hp01 = Math.max(0, target.hp01 - hpLoss);
  const down = target.hp01 <= 0;
  if (down) target.dead = true;
  return {
    fired: true,
    hit: true,
    event: { type: down ? "ship-down" : "ship-hit", id: target.id, dmg: hpLoss, aegisDmg: pool - poolAfter },
  };
}

/** The ship's internal-repair rate (Part B, crew-lines build):
 *  hull per minute her engineer mends while he rides — the buggy
 *  trickle's own pencil (ENGINEER_REPAIR_HULL_PER_MIN's sibling),
 *  one number for both machines' inside work. PENCIL. */
export const SHIP_INTERNAL_REPAIR_PER_MIN = 0.02;

/** INTERNAL REPAIRS (Part B): while a qualified engineer rides
 *  (vehicle-loadouts.ts shipEngineerRepairRate prices the rate,
 *  aptitude included), the hull mends toward her fitted whole. A
 *  DOWN ship does not mend — she is a wreck, and the tow is her
 *  road home (the buggy trickle's same law). Returns the hull
 *  actually restored. */
export function stepShipInternalRepairs(s: ShipState, dtS: number, repairHullPerMin: number): number {
  if (!(repairHullPerMin > 0) || !(dtS > 0)) return 0;
  if (s.mode === "down") return 0;
  const max = typeof s.hullMax01 === "number" && Number.isFinite(s.hullMax01) && s.hullMax01 > 0 ? s.hullMax01 : SHIP_HULL;
  const before = Math.max(0, Math.min(max, s.hull01));
  const after = Math.min(max, before + (repairHullPerMin * dtS) / 60);
  s.hull01 = after;
  return after - before;
}

// ---- HIT POINTS (owner ruling, Nov 12 2026) -----------------------------------
//
// The Scout — the starter command ship, the hull this model flies —
// has her number now, ruled by the owner outright: 500 HIT POINTS,
// priced on the war ledger (God's Eye 250 · Thunder 100 · Trebuchet
// 75 · Thresher 15/rocket; game/ground/vehicle-hp.ts carries the one
// scale). "A paper bag with eyes": five Thunder hits / two God's
// Eye hits put her DOWN. hull01 stays the stored truth, in base
// units (SHIP_HULL at whole); points are its face — one base unit
// IS 500 points, so the fitted tiers' growth (SHIP_HULL_PER_TIER,
// the pre-existing fit machinery) reads in points without a second
// conversion anywhere. Every damage door converts at this line.

/** The Scout's whole hull in HIT POINTS — the owner's ruled number
 *  (Nov 12 2026). LAW, not a pencil. (Other hull classes' hit
 *  points are UNRULED and unbuilt — this model flies the Scout.) */
export const SHIP_HP_MAX = 500;
/** The Scout's whole hull in the ground judge's designated units
 *  (Thunder shell = 1.00): 500 points at 100 points per unit. */
export const SHIP_JUDGE_WHOLE = SHIP_HP_MAX / 100;

/** Her hull as the player reads it: hit points remaining. */
export function shipHullPoints(s: ShipState): number {
  return Math.round(Math.max(0, s.hull01) * SHIP_HP_MAX);
}

/** Her FITTED whole in hit points (tiers raise it past 500, exactly
 *  as they raised the fraction before this face existed). */
export function shipHullMaxPoints(s: ShipState): number {
  return Math.round(shipHullMax(s) * SHIP_HP_MAX);
}

/** Her hull in the ground judge's designated units — the shape the
 *  fight's exchange prices a seated hero's shield in, and the shape
 *  its verdict comes back in. */
export function shipJudgeHullUnits(s: ShipState): number {
  return Math.max(0, s.hull01) * SHIP_JUDGE_WHOLE;
}

/** One landed hit priced in HIT POINTS (a Thunder shell is 100).
 *  The ceiling gate and the DOWN law ride shipTakeHit. */
export function shipTakePointsHit(s: ShipState, points: number, dmgKind?: DamageKind): { down: boolean } {
  return shipTakeHit(s, Math.max(0, points) / SHIP_HP_MAX, dmgKind);
}

/** One landed hit priced in the judge's designated units (a Thunder
 *  shell is 1.00) — the door the ground judge's own damage walks
 *  through. */
export function shipTakeJudgeHit(s: ShipState, dmgJudgeUnits: number, dmgKind?: DamageKind): { down: boolean } {
  return shipTakeHit(s, Math.max(0, dmgJudgeUnits) / SHIP_JUDGE_WHOLE, dmgKind);
}

/** Apply the ground judge's hull VERDICT (the run-over pattern: the
 *  judge prices, the view applies): her hull in designated units,
 *  as the exchange left it. At zero she is DOWN — the wreck lies
 *  where she fell, and salvage is her only road (recovery.ts). */
export function shipSetJudgeHull(s: ShipState, units: number): { down: boolean } {
  s.hull01 = Math.max(0, units) / SHIP_JUDGE_WHOLE;
  if (s.hull01 <= 0 && s.mode !== "down") {
    s.mode = "down";
    s.altitudeM = 0;
    s.speed = 0;
    return { down: true };
  }
  return { down: s.mode === "down" };
}

/** Ground fire reaching UP: one landed round against the ship. Only
 *  inside the ceiling (the same law, the other direction); the ship's
 *  hull spends like any hull. At 0 she is DOWN. */
export function shipTakeHit(s: ShipState, dmg: number, dmgKind?: DamageKind): { down: boolean } {
  if (!shipInGroundFight(s)) return { down: false };
  let rest = Math.max(0, dmg);
  // THE SHIELD EATS FIRST (loadout-stage build, Nov 22 2026): the
  // fitted generator's pool spends BEFORE the armor soak pool and
  // the hull, taxed per word (game/shields.ts — an unnamed hit
  // prices at the kinetic standard), in points at the SHIP_HP_MAX
  // line, the armor pool's own conversion.
  if ((s.shieldMaxPts ?? 0) > 0 && rest > 0) {
    const eat = shieldAbsorb(s, dmgKind ?? "kinetic", rest * SHIP_HP_MAX);
    shieldSpend(s, eat.spent);
    rest = eat.through / SHIP_HP_MAX;
    if (rest <= 0) return { down: s.mode === "down" };
  }
  // THE KIND READ (weapons & armor wave, Nov 22 2026 — spec §3): when
  // the caller names the hit's damage word, the soak pool eats its
  // own word first (in points, at the SHIP_HP_MAX line) and the
  // remainder prices through armorKindTakenMult — plate under
  // kinetic fire (mult 1.0), or any hit with no word named, prices
  // EXACTLY the standing line below.
  if (dmgKind) {
    const kind = s.platingKind ?? "plate";
    const eat = armorPoolAbsorb(kind, s.armorPoolPts ?? 0, dmgKind, rest * SHIP_HP_MAX);
    if (eat.absorbed > 0) {
      s.armorPoolPts = (s.armorPoolPts ?? 0) - eat.absorbed;
      rest = eat.through / SHIP_HP_MAX;
    }
    if (rest > 0) rest = rest * armorKindTakenMult(kind, dmgKind, { remnant: s.platingRemnant === true });
  }
  s.hull01 = Math.max(0, s.hull01 - rest);
  // The points door divides by 500: five ruled Thunder hits must
  // land EXACTLY on the down, not on binary residue (the buggy's
  // snap, vehicles.ts — one truth for both machines).
  if (s.hull01 <= 1e-9) s.hull01 = 0;
  if (s.hull01 <= 0 && s.mode !== "down") {
    s.mode = "down";
    s.altitudeM = 0;
    s.speed = 0;
    return { down: true };
  }
  return { down: false };
}

// ---- the landing: telegraph, then mass -----------------------------------------

/** BEGIN THE DESCENT ONTO A SPOT: the ship commits to land where she
 *  hovers. The telegraph starts NOW — LANDING_WARN_S of shadow +
 *  warning while she sinks. Refused from the ground or when down. */
export function beginLanding(s: ShipState): { ok: boolean; error?: string } {
  if (s.mode === "down") return { ok: false, error: "She's down — a wreck doesn't land, it lies there." };
  if (s.mode === "parked") return { ok: false, error: "She's already on the ground." };
  if (s.mode === "landing") return { ok: false, error: "The descent is already committed." };
  s.mode = "landing";
  s.landingT = LANDING_WARN_S;
  return { ok: true };
}

/** ABORT the descent — climb out while the telegraph still runs. A
 *  landing that never touches down crushes nobody: mass is a verdict
 *  delivered only at touchdown. (Once the hull meets the ground the
 *  moment has happened — resolveTouchdown is the caller's next step,
 *  not an abort.) */
export function abortLanding(s: ShipState): { ok: boolean; error?: string } {
  if (s.mode !== "landing") return { ok: false, error: "No descent to abort." };
  if (s.altitudeM <= 0) return { ok: false, error: "Too late — she's on the ground." };
  s.mode = "flying";
  s.landingT = 0;
  return { ok: true };
}

export interface CrushEvent {
  type: "crushed";
  id: string;
}

/**
 * TOUCHDOWN — the moment mass arrives. Call when a landing ship's
 * altitude reaches 0 (stepShip lands her). Every figure inside
 * SHIP_CRUSH_RADIUS_M is CRUSHED: hull AND Aegis spent whole — mass
 * does not argue with a shield. Every figure outside it is untouched,
 * however close the call: he read the shadow and moved, and the law
 * keeps its word. The ship ends PARKED on the spot she chose.
 */
export function resolveTouchdown(
  s: ShipState,
  figures: readonly GroundFigure[],
): CrushEvent[] {
  const events: CrushEvent[] = [];
  // No committed descent, no touchdown: a flying (or parked, or down)
  // ship crushes nobody, whatever stands beneath her. Mass is a
  // verdict of the landing procedure alone.
  if (s.mode !== "landing") return events;
  s.mode = "parked";
  s.landingT = 0;
  s.speed = 0;
  for (const f of figures) {
    if (f.dead || f.hp01 <= 0) continue;
    const d = Math.hypot(f.x - s.x, f.z - s.z);
    if (d > SHIP_CRUSH_RADIUS_M) continue;
    f.aegis01 = 0;
    f.hp01 = 0;
    f.dead = true;
    events.push({ type: "crushed", id: f.id });
  }
  return events;
}

/** The shadow the ground sees: a landing (or low) ship's footprint
 *  read for the render — radius grows as she sinks, full footprint at
 *  the ground. The God's Eye law's visible half: what a hero reads to
 *  make his choice. */
export function shipShadow(s: ShipState): { x: number; z: number; radiusM: number; landing: boolean } | null {
  if (s.mode === "parked" || s.mode === "down") return null;
  const t = 1 - Math.min(1, s.altitudeM / SHIP_MAX_ALTITUDE_M);
  return {
    x: s.x,
    z: s.z,
    radiusM: 2 + (SHIP_CRUSH_RADIUS_M - 2) * t,
    landing: s.mode === "landing",
  };
}

// ---- the park: honest ground --------------------------------------------------

/** The ship's collision truth at one point: her footprint
 *  (SHIP_CRUSH_RADIUS_M — the ground a landed ship actually
 *  occupies) overlapping any box means she cannot STAND there. Low
 *  rock is rubble she settles over (the ROCK_STEP_OVER_M rule, the
 *  buggy's own read). The buggy has had this honesty since the
 *  door-park pin (buggyBlockedAt / clearBuggySpot in vehicles.ts);
 *  the ship's parks were never tested — she could be hand-landed
 *  into a building's rect and stand inside it (field log,
 *  vehicle-persistence crew). */
export function shipBlockedAt(px: number, pz: number, boxes: GroundBox[]): boolean {
  for (const b of boxes) {
    if (b.kind === "rock" && b.height < ROCK_STEP_OVER_M) continue;
    if (
      Math.abs(px - b.cx) < b.hw + SHIP_CRUSH_RADIUS_M &&
      Math.abs(pz - b.cz) < b.hd + SHIP_CRUSH_RADIUS_M
    ) {
      return true;
    }
  }
  return false;
}

/** A landing spot the ship can honestly STAND on — clearBuggySpot's
 *  pattern, the ship's footprint: a clear spot returns unchanged; a
 *  spot inside a box's padded rect spirals outward on a 2 m lattice
 *  to the nearest ground her footprint clears. Applied where landing
 *  spots are chosen and settled (the descent's commitment, the
 *  touchdown, the spawn/restore park) — never to flight itself: she
 *  flies over anything; she just may not park inside it. */
export function clearShipSpot(x: number, z: number, boxes: GroundBox[]): { x: number; z: number } {
  if (!shipBlockedAt(x, z, boxes)) return { x, z };
  for (let r = 2; r < 48; r += 2) {
    for (let a = 0; a < 8; a++) {
      const nx = x + Math.cos((a / 8) * Math.PI * 2) * r;
      const nz = z + Math.sin((a / 8) * Math.PI * 2) * r;
      if (!shipBlockedAt(nx, nz, boxes)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}
