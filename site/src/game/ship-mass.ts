// ============================================================================
// SHIP MASS — THE ONE MASS SOURCE (ship-loadout build, Nov 21 2026).
//
// A ship's mass is hull + fitted gun + plating + cargo (+ the buggy
// when she rides aboard). The wormhole's pass judge debits it; the
// ship loadout's read spells it out. Both read THIS module — there
// is no second mass number anywhere in the game.
//
// MERGE NOTE (coordinator): the wormhole crew stood up SHIP_MASS +
// shipMassOf inside their wormhole.ts with these exact pencils and
// this exact signature. At the merge, wormhole.ts deletes its copies
// and imports from here — the numbers below were verified line by
// line against WORMHOLE-CHECKPOINT.md, so the swap changes no value.
//
// PENCILS (Hans's pen settles them): the hull table tells the
// roster's own size story — the fatcat the heavy hauler, the bulwark
// the wall, the scout the eyes. Cargo is light per unit until it
// isn't: a full fatcat hold (500 units) outweighs her hull.
// ============================================================================

import type { ShipClass } from "./worldmap";

/** Hull mass by class (mass units, PENCIL). */
export const SHIP_MASS: Record<ShipClass, number> = {
  scout: 40,
  frigate: 120,
  vanguard: 180,
  bulwark: 260,
  fatcat: 320,
  herald: 90,
  /** The Tender (7th hull, owner Nov 21 2026): PENCIL 150 — between
   *  frigate 120 and vanguard 180, as the spec's addendum seats her. */
  tender: 150,
};

/** A fitted gun's mass (her own integral hull gun is part of the
 *  hull's number; only a pack-backed fitted kind adds). PENCIL. */
export const SHIP_FIT_GUN_MASS = 8;
/** Mass per fitted plating (hull) tier. PENCIL. */
export const SHIP_PLATING_MASS_PER_TIER = 6;
/** Mass per unit of cargo in the hold. PENCIL. */
export const SHIP_CARGO_MASS_PER_UNIT = 0.02;
/** The buggy's mass when she rides aboard the ship. PENCIL. */
export const SHIP_BUGGY_ABOARD_MASS = 25;
/** Mass per tier of a fitted SHIELD GENERATOR (loadout-stage build,
 *  Nov 22 2026 — PENCIL): a generator is powered iron; she weighs
 *  less than a gun and more than nothing, and a wormhole pass
 *  debits her like everything else aboard. */
export const SHIP_SHIELD_MASS_PER_TIER = 4;

export interface ShipMassParts {
  cls: ShipClass;
  /** A fitted (pack-backed) gun kind stands on her, or null for her
   *  own hull gun — the mass judge cares only that one stands. */
  fitGun: string | null;
  /** Fitted hull/plating tier (0..3). */
  fitTier: number;
  /** The fitted shield generator's tier (0 = none stands). */
  shieldTier?: number;
  /** Cargo units in the hold (the belt hold while spacefaring). */
  holdUnits: number;
  /** The buggy rides aboard. */
  buggyAboard: boolean;
  /** THE MODIFIER SEAM: the fitted modifier lines' mass multiplier
   *  (the modifier crew's Lightening read — mass ×0.80). Default 1:
   *  no lines fitted, or the modifier system not yet merged. Applied
   *  to the WHOLE ship, the way the wormhole judge debits her. */
  massMult?: number;
  /** THE RACE-BEND SEAM (ships-program wave 1, Nov 22 2026): her
   *  race's design tilt on the HULL line only (game/race-hulls.ts —
   *  Grays hulls are built light, Nephilim heavy; her cargo is just
   *  cargo, her gun is just a gun). Default 1: the spine itself. */
  hullMult?: number;
}

export interface ShipMassBreakdown {
  hull: number;
  gun: number;
  plating: number;
  shield: number;
  cargo: number;
  buggy: number;
  /** The modifier multiplier applied (1 = no lines bend her mass). */
  massMult: number;
  total: number;
}

/** The ship's mass, spelled out part by part — the loadout read and
 *  the wormhole judge both take their number from here. */
export function shipMassOf(parts: ShipMassParts): ShipMassBreakdown {
  const hullMult =
    typeof parts.hullMult === "number" && Number.isFinite(parts.hullMult) && parts.hullMult > 0
      ? parts.hullMult
      : 1;
  const hull = (SHIP_MASS[parts.cls] ?? SHIP_MASS.scout) * hullMult;
  const gun = parts.fitGun ? SHIP_FIT_GUN_MASS : 0;
  const tier = Math.max(0, Math.floor(Number.isFinite(parts.fitTier) ? parts.fitTier : 0));
  const plating = tier * SHIP_PLATING_MASS_PER_TIER;
  const shieldTier = Math.max(0, Math.floor(Number.isFinite(parts.shieldTier ?? NaN) ? (parts.shieldTier as number) : 0));
  const shield = shieldTier * SHIP_SHIELD_MASS_PER_TIER;
  const units = Math.max(0, Number.isFinite(parts.holdUnits) ? parts.holdUnits : 0);
  const cargo = units * SHIP_CARGO_MASS_PER_UNIT;
  const buggy = parts.buggyAboard ? SHIP_BUGGY_ABOARD_MASS : 0;
  const massMult =
    typeof parts.massMult === "number" && Number.isFinite(parts.massMult) && parts.massMult > 0
      ? parts.massMult
      : 1;
  const raw = hull + gun + plating + shield + cargo + buggy;
  return { hull, gun, plating, shield, cargo, buggy, massMult, total: raw * massMult };
}
