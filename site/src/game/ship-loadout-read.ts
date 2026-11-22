// ============================================================================
// THE SHIP LOADOUT READ — the ship AS FITTED, spelled out
// (ship-loadout build, Nov 21 2026).
//
// The fit record (vehicle-loadouts.ts) is the truth; the judges fly
// it. This read is the same truth in one ledger for the ship's own
// loadout surface: her class, her gun, her MASS (game/ship-mass.ts —
// the one source), her fitted top speed (the flight model's own
// arithmetic: the 300 mph base × the seated pilot's speed line ×
// the hull-tier factor), her hull in points, her power against her
// tanks, her hold, her rack, her stations. One fact per line — the
// surface renders these rows and invents nothing.
//
// Cargo: while spacefaring her cargo is the belt hold, which is
// SESSION truth (veh.belt) — a caller standing in the belt passes
// the live units in; every other caller reads hull + fit mass with
// the hold line showing capacity alone. The buggy aboard reads off
// the recovery record, the standing truth both doors already use.
// ============================================================================

import {
  ensureVehicleFits,
  fittedShipPilotMultipliers,
  mountBacked,
  rackCapacityFor,
  rackItems,
  rackReadiness,
  stationHeroOf,
  SHIP_STATIONS,
  type ShipFit,
  type ShipStation,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import { SHIP_HP_MAX, SHIP_HULL, SHIP_HULL_PER_TIER, SHIP_HULL_SPEED_PER_TIER, SHIP_TOP_SPEED_MS, shipGunProfileFor } from "./ground/ship-flight";
import { SHIP_TANK, createMachinePower, type MachinePower } from "./vehicle-power";
import { ensureVehicleMachines, type VehicleMachinesHolder } from "./vehicle-persistence";
import { orbitalLevel } from "./research";
import { shipMassOf, type ShipMassBreakdown } from "./ship-mass";
import { shipToolOf, type ShipToolKind } from "./ship-tool-seam";
import { raceBendOf, raceHoldCapacity } from "./race-hulls";
import { shipName, type ShipClass } from "./worldmap";
import { gunClassAllowed, weaponDef, type DamageKind, type WeaponClass } from "./weapons";
import { armorPoolMax, type ArmorKind } from "./armor";
import { shieldGeneratorDef, shieldPoolMax } from "./shields";

/** The colony shape this read works on — structural, the
 *  vehicle-loadouts pattern: this module never imports GameState. */
export interface ShipLoadoutHolder extends VehicleFitHolder, VehicleMachinesHolder {
  worldMap?: { shipyard?: { ships?: readonly { class: ShipClass }[] } } | null;
  techsResearched?: readonly string[];
  race?: string | null;
  recovery?: { buggyAboardShip?: unknown } | null;
}

export interface ShipLoadoutReadOpts {
  /** Live belt-hold units, when the caller stands in the belt
   *  session (session truth the save doesn't carry). */
  holdUnits?: number;
  /** THE MODIFIER SEAM: the fitted modifier lines' mass multiplier
   *  (the modifier crew's shipMassMult read). Absent = 1. */
  massMult?: number;
}

export interface ShipLoadoutRead {
  cls: ShipClass;
  /** Her race's own name for the class (SHIP_RACE_NAMES — a Watchers
   *  frigate and a Draconian frigate are different ships on one spine). */
  hullName: string;
  /** Her race's bend in one plain line (race-hulls.ts), or null when
   *  no race stands on the record — the surface shows the design she
   *  actually is: her mass and hold below already carry the bend. */
  bendLine: string | null;
  /** The gun she actually fights with: the fitted kind when it
   *  stands backed and lawful, else null = her own hull gun (the
   *  applyShipFit truth — the judge fires what's true). */
  gunKind: string | null;
  /** The kind the fit record NAMES (may differ from gunKind when
   *  its backing pack is gone or the Scout law falls it back). */
  fitGunKind: string | null;
  gunBacked: boolean;
  /** The fitted gun's damage per shot, when a profile stands —
   *  BENT by her race's kinetic bend when the gun's word is kinetic
   *  (the judge's own number: shipGunProfile prices the same). */
  gunDmg: number | null;
  /** THE CATALOGUE CARD (weapons & armor wave — game/weapons.ts):
   *  the effective gun's size class, damage word, and range — the
   *  range bent by her race's weapon-range bend (Watchers ×1.15).
   *  Null when she fights with her own hull gun (no fitted card). */
  gunClass: WeaponClass | null;
  gunDamageKind: DamageKind | null;
  gunRangeM: number | null;
  /** THE ARMOR'S KIND (spec §3) and the soak-pool capacity her fit
   *  carries (tier × 150 for ablative/reactive; 0 for plate). The
   *  pool's live remainder is session truth on the machine state;
   *  this is the capacity the fit record stands behind. */
  armorKind: ArmorKind;
  armorPoolMax: number;
  /** THE SHIELD (loadout-stage build, Nov 22 2026 — game/shields.ts):
   *  the fitted generator's name and the pool it raises, read off
   *  the same fit record the judges price. Null name + 0 max = no
   *  generator stands: the surface shows NO shield line (a shield
   *  is a shield only when one is fitted). The pool's live
   *  remainder is session truth on the machine state — the ground
   *  host reads it there; this is the capacity the fit stands
   *  behind, the armor pool's own read shape. */
  shieldName: string | null;
  shieldGenId: string | null;
  shieldTier: number;
  shieldRemnant: boolean;
  shieldPoolMax: number;
  /** The pool as she was LEFT, from the parked record (vehicle-
   *  persistence carries it, the hull01 pattern) — null when she
   *  isn't standing or no record of the pool stands. The surface
   *  speaks "have X of Y" off this; without it, capacity words. */
  shieldNowPts: number | null;
  hullTier: number;
  mass: ShipMassBreakdown;
  /** Fitted top speed, mph — base 300 × pilot × hull factor. */
  topSpeedMph: number;
  /** The seated pilot (null = the seat stands empty; the speed
   *  line then reads at the base pilot line). */
  pilotId: string | null;
  pilotLevel: number;
  hullNowPts: number | null;
  hullMaxPts: number;
  /** Her standing power record (null = she isn't standing in the
   *  world yet — no machine record). */
  standing: boolean;
  power: MachinePower | null;
  tankFuel: number;
  tankBattery: number;
  holdCapacity: number;
  /** Hold units aboard, when known (belt session); else null. */
  holdUnits: number | null;
  rackItems: number;
  rackCapacity: number;
  /** THE TOOL SEAM (game/ship-tool-seam.ts): the fitted tool
   *  module's kind ("mining" is the ruled first kind), or null —
   *  the seat stands empty until the belt build lands its verb. */
  toolKind: ShipToolKind | null;
  stations: { station: ShipStation; heroId: string | null }[];
  readiness: "racked" | "missing";
}

/** MPH per m/s, anchored so the base reads exactly the law's 300. */
const MPH_PER_MS = 300 / SHIP_TOP_SPEED_MS;

/** The command ship's class — the colony's first shipyard hull,
 *  the read every ground host passes GroundView. */
export function commandShipClassOf(holder: ShipLoadoutHolder): ShipClass {
  return holder.worldMap?.shipyard?.ships?.[0]?.class ?? "scout";
}

export function shipLoadoutRead(holder: ShipLoadoutHolder, opts: ShipLoadoutReadOpts = {}): ShipLoadoutRead {
  const fits = ensureVehicleFits(holder);
  const fit = fits.ship as ShipFit;
  const cls = commandShipClassOf(holder);
  const tier = Math.max(0, Math.floor(fit.tier) || 0);

  const backed = mountBacked(holder, "ship");
  // The gun-class gate (weapons & armor wave): lawful for HER class,
  // not only for the Scout — the applyShipFit truth, one gate.
  const effectiveGun = backed && gunClassAllowed(cls, fit.gunKind) ? fit.gunKind : null;

  const machines = ensureVehicleMachines(holder);
  const rec = machines.ship ?? null;
  const buggyAboard = holder.recovery?.buggyAboardShip != null;

  const holdUnits =
    typeof opts.holdUnits === "number" && Number.isFinite(opts.holdUnits)
      ? Math.max(0, Math.floor(opts.holdUnits))
      : null;

  const bend = raceBendOf(holder.race);
  const shieldGen = fit.shieldInstance ? shieldGeneratorDef(fit.shieldInstance.ref) : null;
  const shieldTier = fit.shieldInstance ? Math.max(0, Math.floor(fit.shieldInstance.tier ?? 0) || 0) : 0;
  const mass = shipMassOf({
    cls,
    fitGun: effectiveGun,
    fitTier: tier,
    shieldTier,
    holdUnits: holdUnits ?? 0,
    buggyAboard,
    massMult: opts.massMult,
    // Her race's design tilt on the hull line (race-hulls.ts) — the
    // same number the wormhole judge debits (api.ts pass judge).
    hullMult: bend.massMult,
  });

  const pilot = fittedShipPilotMultipliers(holder);
  const topSpeedMph = SHIP_TOP_SPEED_MS * pilot.speed * (1 - SHIP_HULL_SPEED_PER_TIER * tier) * MPH_PER_MS;

  // A remnant plating piece's per-tier bonus halves (applyShipFit's
  // own arithmetic — the desk reads the judge's truth).
  const perTier = fit.platingInstance?.remnant ? SHIP_HULL_PER_TIER / 2 : SHIP_HULL_PER_TIER;
  const hullMaxPts = Math.round(SHIP_HP_MAX * (1 + perTier * tier));
  const hullNowPts = rec ? Math.round(Math.max(0, Math.min(rec.hull01 ?? SHIP_HULL, SHIP_HULL * (1 + SHIP_HULL_PER_TIER * tier))) * SHIP_HP_MAX) : null;

  return {
    cls,
    hullName: shipName(holder.race ?? "", cls),
    bendLine: holder.race ? bend.line : null,
    gunKind: effectiveGun,
    fitGunKind: fit.gunKind,
    gunBacked: backed,
    gunDmg: (() => {
      if (!effectiveGun) return null;
      const prof = shipGunProfileFor(effectiveGun);
      if (!prof) return null;
      const word = weaponDef(effectiveGun)?.kind;
      return word === "kinetic" ? prof.dmg * bend.kineticDmgMult : prof.dmg;
    })(),
    gunClass: effectiveGun ? (weaponDef(effectiveGun)?.cls ?? null) : null,
    gunDamageKind: effectiveGun ? (weaponDef(effectiveGun)?.kind ?? null) : null,
    gunRangeM: effectiveGun
      ? Math.round((weaponDef(effectiveGun)?.rangeM ?? 0) * bend.weaponRangeMult)
      : null,
    armorKind: fit.platingKind,
    armorPoolMax: armorPoolMax(fit.platingKind, tier),
    shieldName: shieldGen?.name ?? null,
    shieldGenId: fit.shieldInstance?.ref ?? null,
    shieldTier,
    shieldRemnant: fit.shieldInstance?.remnant === true,
    shieldPoolMax: fit.shieldInstance
      ? shieldPoolMax(fit.shieldInstance.ref, shieldTier, fit.shieldInstance.remnant === true)
      : 0,
    shieldNowPts: rec?.shield ? rec.shield.pool : null,
    hullTier: tier,
    mass,
    topSpeedMph,
    pilotId: fit.pilotId,
    pilotLevel: pilot.level,
    hullNowPts,
    hullMaxPts,
    standing: rec != null,
    power: rec ? (rec.power ?? createMachinePower(holder.race)) : null,
    tankFuel: SHIP_TANK.fuel,
    tankBattery: SHIP_TANK.battery,
    holdCapacity: raceHoldCapacity(holder.race, cls, orbitalLevel(holder.techsResearched ?? [])),
    holdUnits,
    rackItems: rackItems(fit),
    rackCapacity: rackCapacityFor("ship"),
    toolKind: shipToolOf(holder),
    stations: SHIP_STATIONS.map((station) => ({ station, heroId: stationHeroOf(holder, station) })),
    readiness: rackReadiness(holder, "ship").status,
  };
}
