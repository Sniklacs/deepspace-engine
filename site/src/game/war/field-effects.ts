// ============================================================================
// FIELD EFFECTS — THE EMP + THE GRAVITON IN REAL TIME (owner, Nov 2 2026:
// the fields are radius weapons; Nov 3 2026: build them into the real-time
// scenes). ONE TRUTH, THREE SURFACES: the beachhead judge resolved these
// fields per-fight in aggregate (war/beachheads.ts resolveEmpField); the
// battle scene and the ground resolve them continuously, per body. The
// numbers are NOT re-struck here — every constant is READ from the judge's
// own book, so the surfaces can never drift apart:
//
//   • RADII — the roster specs (beachheads.ts TURRETS): the EMP Turret's
//     250 m point field, the Graviton Turret's 300 m working radius.
//     Real meters in every scene (Consistent Range doctrine, owner
//     2026-11-02: no per-scene compression, no second copy). Callers in
//     world-unit frames convert at their edge (METERS_PER_WORLD_UNIT),
//     exactly as they convert every other range.
//   • EMP (§2.4) — inside a hostile EMP field, Warden shields do not
//     re-form (the judge: the pool spends once — recharge cycles 1, not
//     shieldRechargeCycles), and energy-cycling weapons slow: their
//     power is cut by BEACHHEAD_CONFIG.empEnergySlowFrac. Kinetic power
//     walks through untouched (§3: EMP is answered by kinetic).
//   • GRAVITON (§2.12) — an active tear at protection: the shield pool
//     is torn by GRAVITON_TEAR_FRAC before it drinks (the judge's exact
//     fraction), and armor — the defense divisors a body hides behind —
//     is compressed toward nothing by the same fraction while the field
//     holds the body. It kills nothing, ever: no hull, no body, no
//     turret takes a point of damage from a field. It makes things
//     killable; the guns still have to do the killing.
//
// THE FIELD LAW the judge and the book agree on, kept structural here:
//   • A field ignores line of sight and terrain — this module takes no
//     cover, no boxes, no sight lines. Only distance defends.
//   • A field works only the OTHER side. The garrison's own power is
//     never its own field's prey (resolveEmpField, §2.4).
//   • A dead emitter throws no field. Emitter death ends the field the
//     moment it happens — the same moment its continuous voice stops
//     (battle-sfx setEmitter: the noise and the effect are one event).
//
// Pure: positions in, verdicts out. Positions are METERS in the caller's
// own frame (the ground is meters natively; the battle scene converts
// world units × METERS_PER_WORLD_UNIT at its edge).
// ============================================================================
import {
  BEACHHEAD_CONFIG,
  GRAVITON_TEAR_FRAC,
  TURRETS,
  type TurretKind,
} from "./beachheads";
import { weaponKindFor, type WeaponKind } from "./troops";

/** The two field kinds. (The roster spells the projector "graviton-turret";
 *  the owner's name for the weapon is the Gravitron.) */
export type FieldKind = "emp-turret" | "graviton-turret";

/** A standing field emitter, in meters in the caller's frame. */
export interface FieldEmitter {
  x: number;
  y: number;
  /** The side that owns the field. Fields work only the other side. */
  side: string;
  kind: FieldKind;
  /** A dead or still-building emitter throws no field. */
  up: boolean;
}

/** The field's reach, read from the roster spec — never re-struck. */
export function fieldRadiusM(kind: FieldKind): number {
  return TURRETS[kind].rangeM;
}

/** The one distance question a field ever asks: is this body inside a
 *  HOSTILE field of `kind`? No sight line, no cover term — fields do
 *  not know what a wall is. */
export function inHostileField(
  emitters: ReadonlyArray<FieldEmitter>,
  kind: FieldKind,
  xM: number,
  yM: number,
  bodySide: string,
): boolean {
  const r = fieldRadiusM(kind);
  for (const e of emitters) {
    if (!e.up || e.kind !== kind) continue;
    if (e.side === bodySide) continue; // never its own side's prey
    if (Math.hypot(e.x - xM, e.y - yM) <= r) return true;
  }
  return false;
}

/** Convenience: a body's whole field state in one pass. */
export function fieldStateAt(
  emitters: ReadonlyArray<FieldEmitter>,
  xM: number,
  yM: number,
  bodySide: string,
): { emp: boolean; graviton: boolean } {
  return {
    emp: inHostileField(emitters, "emp-turret", xM, yM, bodySide),
    graviton: inHostileField(emitters, "graviton-turret", xM, yM, bodySide),
  };
}

// ---- the EMP: shields do not re-form; energy cycles slow -------------------

/** The EMP's cut on energy-cycling power (the judge's empEnergySlowFrac,
 *  read from BEACHHEAD_CONFIG — the same number resolveEmpField deals). */
export const EMP_ENERGY_SLOW_FRAC = BEACHHEAD_CONFIG.empEnergySlowFrac;

/** Is this weapon one the EMP slows? The judge's line (§2.4, resolveEmp-
 *  Field): everything that cycles electronically — weaponKindFor reads
 *  "energy" for warden emitters and "siege" for thunder cannons, and the
 *  judge cuts both. Only "kinetic" walks through. */
export function empSlowsWeapon(weaponKind: WeaponKind): boolean {
  return weaponKind !== "kinetic";
}

/** A TURRET kind's weapon nature, for the EMP's prey list (§2.4 names
 *  "lances, turrets, emitters" — the energy seats; the counter web names
 *  the kinetic seats just as plainly: "chainguns and Bulwarks walk
 *  through it", a trebuchet throws mass, rockets are rockets). */
export function turretWeaponKindFor(kind: TurretKind): WeaponKind {
  if (kind === "plasma-lance") return "energy";
  if (kind === "beam-turret") return "energy"; // a held ray cycles electronically, like the Lance
  if (kind === "thunder-turret") return "siege"; // cycles electronically (judge's line)
  return "kinetic";
}

/** Damage-dealt multiplier for a shooter standing in a hostile EMP
 *  field: energy-cycling weapons deal (1 − empEnergySlowFrac); kinetic
 *  weapons and unfielded shooters deal full. The shooter's position is
 *  meters in the caller's frame. */
export function empDealtMul(
  emitters: ReadonlyArray<FieldEmitter>,
  shooterXM: number,
  shooterYM: number,
  shooterSide: string,
  weaponKind: WeaponKind,
): number {
  if (!empSlowsWeapon(weaponKind)) return 1;
  return inHostileField(emitters, "emp-turret", shooterXM, shooterYM, shooterSide)
    ? 1 - EMP_ENERGY_SLOW_FRAC
    : 1;
}

/** A troop-kind shooter's EMP multiplier — weaponKindFor reads the kind. */
export function empDealtMulForKind(
  emitters: ReadonlyArray<FieldEmitter>,
  shooterXM: number,
  shooterYM: number,
  shooterSide: string,
  shooterKind: string,
): number {
  return empDealtMul(emitters, shooterXM, shooterYM, shooterSide, weaponKindFor(shooterKind));
}

// ---- the Graviton: the tear --------------------------------------------------

/** The tear fraction, read from the judge's book (GRAVITON_TEAR_FRAC —
 *  the fraction resolveEmpField tears off the shield pool). */
export const GRAVITON_TEAR = GRAVITON_TEAR_FRAC;

/** A shield pool under the tear: what stands is what is left of the
 *  protection (the judge deals exactly this to the strike's pool). A
 *  body outside the field keeps its whole pool. */
export function tornShieldMax(shieldMax: number, inGravitonField: boolean): number {
  return inGravitonField ? shieldMax * (1 - GRAVITON_TEAR) : shieldMax;
}

/** An armor divisor under the tear: protection is compressed toward
 *  nothing by the tear fraction — a divisor of 2 (twice the protection)
 *  reads 1.5 inside the field; a divisor of 1 (no protection) is already
 *  nothing and stays nothing. Outside the field, untouched. */
export function tornDivisor(divisor: number, inGravitonField: boolean): number {
  if (!inGravitonField || divisor <= 1) return divisor;
  return 1 + (divisor - 1) * (1 - GRAVITON_TEAR);
}
