// ============================================================================
// MECHANICAL SKILL — the wrench line (owner, Nov 6 2026).
//
// THE FIELD-REFIT RULING (owner, Nov 6 2026): "If you have the guns or
// the turret mounts in your rack, you can stop and change them out — as
// long as you have mechanical skill." And mechanic packs are what the
// packs are FOR: "mechanical packs or advanced mechanics packs."
//
// This module is the SKILL half of that ruling, built on the game's own
// pattern for a hero skill line (game/pilot-skills.ts): a per-hero
// record on the colony state, the proven Leader spine for the level
// curve (leader-xp.ts — imported, never re-derived), multipliers never
// — this line is a GATE, not a bend: either the hands aboard can do the
// work or they can't.
//
// WHO HAS THE SKILL (the gate's read — one place, named in full):
//   1. an ENGINEER by trade: a Leader whose specialty is engineering
//      carries the skill outright — it is his profession;
//   2. a SEASONED WRENCH: a hero at level ≥ 2 on THIS line (he has done
//      the work, supervised, until it took);
//   3. SKILLED MECHANICS ABOARD: an advanced mechanics pack in the
//      vehicle's rack (resources.skmech — the store's own name for it
//      is "skilled mechanics": the know-how rides as crew-gear).
// Paths 1 and 2 live here; path 3 is read by the refit gate in
// vehicle-loadouts.ts, where the rack is in scope.
//
// XP: event-sourced from the deed itself — a completed field refit
// seasons the driver who did it (MECH_XP_SOURCES.fieldRefit). Nothing
// purchasable, no other source in this build: base fits are the
// Armory's cranes, not a man's hands, and season nobody. Amounts are
// PENCIL — named here, the owner's pen settles them.
// ============================================================================

import { levelFromXp, MAX_LEVEL } from "./leader-xp";
import { aptitudeMul, bendFactor, type AptitudeHolder } from "./station-aptitude";

/** The line's ceiling — the Leader spine's cap, shared on purpose. */
export const MECH_MAX_LEVEL = MAX_LEVEL;

/** The level at which a hero's own seasoning qualifies him at the
 *  refit gate (paths 1 and 3 in the header are the other doors). */
export const MECH_SKILLED_LEVEL = 2;

/** XP sources — the deed only (PENCIL amounts). */
export const MECH_XP_SOURCES = {
  /** A completed field refit, awarded to the driver who did the work. */
  fieldRefit: 25,
  /** Per full minute DRIVING the buggy with this hero in her seat
   *  (the engineer's seat ladder, Nov 9 2026 — the mirror of the
   *  pilot line's flightMinute: the seat seasons the man). */
  buggySeatMinute: 2,
} as const;

export type MechXpSource = keyof typeof MECH_XP_SOURCES;

/** One hero's standing on the line. Absent record = never wrenched. */
export interface MechSkillRecord {
  xp: number;
}

/** The holder shape — a colony state (or any record) carrying the
 *  line. Structural on purpose: this module never imports GameState.
 *  Widened with the aptitude holder: the seat ladder's bends read
 *  the seated hero's talent from the same state (the Aptitude Law's
 *  one read lives in station-aptitude.ts). */
export interface MechSkillHolder extends AptitudeHolder {
  mechSkills?: Record<string, MechSkillRecord>;
}

/** The hero's raw record, or null when he has never done field work. */
export function mechRecordOf(holder: MechSkillHolder | null | undefined, heroId: string): MechSkillRecord | null {
  const rec = holder?.mechSkills?.[heroId];
  if (!rec || typeof rec.xp !== "number" || !Number.isFinite(rec.xp)) return null;
  return rec;
}

/** The hero's level on the wrench line (1..10). No record = L1: he
 *  can hold a wrench, he is not yet a mechanic. */
export function mechLevelOf(holder: MechSkillHolder | null | undefined, heroId: string): number {
  const rec = mechRecordOf(holder, heroId);
  if (!rec) return 1;
  return levelFromXp(Math.max(0, rec.xp));
}

/** Get-or-create the hero's record (the writer's door). */
export function ensureMechRecord(holder: MechSkillHolder, heroId: string): MechSkillRecord {
  if (!holder.mechSkills || typeof holder.mechSkills !== "object") holder.mechSkills = {};
  const cur = holder.mechSkills[heroId];
  if (!cur || typeof cur.xp !== "number" || !Number.isFinite(cur.xp)) {
    holder.mechSkills[heroId] = { xp: 0 };
  }
  return holder.mechSkills[heroId];
}

/** Award wrench XP for a field deed. Returns the new standing. */
export function awardMechXp(
  holder: MechSkillHolder,
  heroId: string,
  source: MechXpSource,
  times = 1,
): { xp: number; level: number; leveledUp: boolean } {
  const rec = ensureMechRecord(holder, heroId);
  const before = levelFromXp(Math.max(0, rec.xp));
  rec.xp = Math.max(0, rec.xp) + MECH_XP_SOURCES[source] * Math.max(0, Math.floor(times));
  const level = levelFromXp(rec.xp);
  return { xp: rec.xp, level, leveledUp: level > before };
}

/** The shape of a person the gate may be asked about — a Leader
 *  (specialty is his trade) or any hero (judged on this line alone). */
export interface MechCandidate {
  id: string;
  specialty?: string | null;
}

/** THE GATE'S SKILL READ (paths 1 + 2 from the header): does this
 *  person carry mechanical skill in his own right? Path 3 (skilled
 *  mechanics riding the rack) is the refit gate's own check, where
 *  the rack is in scope. */
export function hasMechanicalSkill(holder: MechSkillHolder | null | undefined, person: MechCandidate | null | undefined): boolean {
  if (!person || !person.id) return false;
  if (person.specialty === "engineer") return true;
  return mechLevelOf(holder, person.id) >= MECH_SKILLED_LEVEL;
}

// ============================================================================
// THE ENGINEER'S BUGGY-SEAT LADDER (owner, Nov 9 2026 ~20:33 EST):
// "As the engineer gains experience in the buggy seat, he gets every
// one of those as experience grows — first one is fuel mileage,
// better. Second, refit faster. Third, gun handles tighter. Fourth,
// a repair trickle while he rides. And fifth, speed: the buggy
// travels 25% faster — but he has to gain all the others before he
// gets to the speed; that'll be the last one."
//
// THE RUNGS, in the owner's order, earned in sequence on this line's
// own level spine (the PLACEMENT on the spine is PENCIL — the order
// and the speed number are RULED):
//   L2  FUEL MILEAGE — the machine burns less per meter.
//   L4  REFIT FASTER — field-refit work takes less time.
//   L6  GUN HANDLES TIGHTER — the mount's dispersion tightens.
//   L8  REPAIR TRICKLE — the hull mends while he rides.
//   L10 SPEED ×1.25 — RULED, not a pencil: the buggy travels 25%
//       faster, and only with every rung below it standing.
//
// THE APTITUDE LAW RIDES EVERY RUNG (owner amendment, Nov 9 2026
// ~20:49 EST: "stretch the twenty-five with talents" — the speed
// rung included): sub-1 factors deepen by bendFactor, rates scale
// by the aptitude multiplier, and the speed rung multiplies
// outright — an untalented L10 engineer reads EXACTLY ×1.25; a
// talented one reads ×1.25 × his aptitude. engineerSeatBends is
// THE ONE READ every consumer (burn, refit gate, mount, trickle,
// top speed) takes the seated hero's bends from.
// ============================================================================

/** Rung levels on the line's spine (PENCIL placement; order RULED). */
export const ENGINEER_MILEAGE_LEVEL = 2;
export const ENGINEER_REFIT_LEVEL = 4;
export const ENGINEER_GUN_LEVEL = 6;
export const ENGINEER_REPAIR_LEVEL = 8;
export const ENGINEER_SPEED_LEVEL = 10;
/** L2: the burn factor at the rung (PENCIL — 15% less per meter). */
export const ENGINEER_MILEAGE_BURN_FACTOR = 0.85;
/** L4: refit duration factor at the rung (PENCIL — half the time). */
export const ENGINEER_REFIT_DURATION_FACTOR = 0.5;
/** L6: the mount's dispersion factor at the rung (PENCIL — the
 *  brief's −30%: dispersion × 0.70). */
export const ENGINEER_DISPERSION_FACTOR = 0.7;
/** L8: hull mended per minute while he rides (PENCIL — 2% of the
 *  normalized hull a minute: a slow, honest trickle). */
export const ENGINEER_REPAIR_HULL_PER_MIN = 0.02;
/** L10: the speed multiplier — RULED by the owner (25% faster),
 *  the one number in this ladder that is not a pencil. */
export const ENGINEER_SPEED_MUL = 1.25;

export interface EngineerSeatBends {
  /** The seated hero whose bends these are. */
  heroId: string;
  /** His level on the wrench line. */
  level: number;
  /** His aptitude multiplier for the engineer seat (1.00 plain). */
  aptitude: number;
  /** Which rungs stand earned, in the owner's order. */
  rungs: { mileage: boolean; refit: boolean; gun: boolean; repair: boolean; speed: boolean };
  /** Burn factor for vehicle-power's step (1 = the plain burn). */
  burnFactor: number;
  /** Refit duration factor at the gate (1 = the plain duration). */
  refitDurationFactor: number;
  /** Mount dispersion factor (1 = the mount's plain spread). */
  dispersionFactor: number;
  /** Hull mended per minute while he rides (0 below the rung). */
  repairHullPerMin: number;
  /** Top-speed multiplier: EXACTLY ×1.25 at L10 untalented,
   *  ×1.25 × aptitude talented, 1 below the rung. */
  speedMul: number;
}

/** THE ONE SEAT READ: the seated engineer's ladder bends, rungs in
 *  the owner's order, aptitude on top of every rung. A hero below a
 *  rung reads that rung's plain number — the ladder never takes
 *  anything away. */
export function engineerSeatBends(holder: MechSkillHolder | null | undefined, heroId: string): EngineerSeatBends {
  const level = mechLevelOf(holder, heroId);
  const apt = aptitudeMul(holder, heroId, "engineer");
  const rungs = {
    mileage: level >= ENGINEER_MILEAGE_LEVEL,
    refit: level >= ENGINEER_REFIT_LEVEL,
    gun: level >= ENGINEER_GUN_LEVEL,
    repair: level >= ENGINEER_REPAIR_LEVEL,
    speed: level >= ENGINEER_SPEED_LEVEL,
  };
  return {
    heroId,
    level,
    aptitude: apt,
    rungs,
    burnFactor: rungs.mileage ? bendFactor(ENGINEER_MILEAGE_BURN_FACTOR, apt) : 1,
    refitDurationFactor: rungs.refit ? bendFactor(ENGINEER_REFIT_DURATION_FACTOR, apt) : 1,
    dispersionFactor: rungs.gun ? bendFactor(ENGINEER_DISPERSION_FACTOR, apt) : 1,
    repairHullPerMin: rungs.repair ? ENGINEER_REPAIR_HULL_PER_MIN * apt : 0,
    speedMul: rungs.speed ? ENGINEER_SPEED_MUL * apt : 1,
  };
}

// ---- the seat-minute ledger: the view's side of the seasoning ---------------
//
// The mirror of pilot-skills' deed ledger, for the buggy seat: the
// ground view observes the machine's DRIVEN minutes (distance
// travelled, not existence — a parked buggy seasons nobody), the
// ledger settles each whole minute exactly once to the seat that
// held it, and the flush pays through the server gate
// (vehicle-loadouts.ts applyMechSeatAwards), which re-judges the
// seat against the fit record before any XP lands.

export interface MechSeatLedger {
  /** Whole driven minutes already settled. */
  settledMinutes: number;
  /** Minutes waiting for the flush, per earning driver. */
  due: Record<string, number>;
}

export function createMechSeatLedger(settledMinutes = 0): MechSeatLedger {
  return { settledMinutes: Math.max(0, Math.floor(settledMinutes) || 0), due: {} };
}

/** Observe the buggy's driven-minute accumulator under its current
 *  seat. Call after every drive step; each whole minute settles
 *  exactly once, to the seat at the crossing. A minute completing
 *  with the seat empty settles silently — nobody earns another
 *  man's driving. */
export function observeBuggySeatMinutes(
  ledger: MechSeatLedger,
  seatedDriverId: string | null | undefined,
  drivenMinutes: number,
): void {
  const whole = Math.max(0, Math.floor(Number.isFinite(drivenMinutes) ? drivenMinutes : 0));
  if (whole <= ledger.settledMinutes) return;
  const fresh = whole - ledger.settledMinutes;
  ledger.settledMinutes = whole;
  if (seatedDriverId) ledger.due[seatedDriverId] = (ledger.due[seatedDriverId] ?? 0) + fresh;
}

/** Empty the ledger into per-driver minute counts for the flush. */
export function drainMechSeatMinutes(ledger: MechSeatLedger): { heroId: string; minutes: number }[] {
  const out = Object.entries(ledger.due)
    .filter(([, minutes]) => minutes > 0)
    .map(([heroId, minutes]) => ({ heroId, minutes }));
  ledger.due = {};
  return out;
}
