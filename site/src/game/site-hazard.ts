// ---------------------------------------------------------------------------
// SITE HAZARDS (Site Build Phase 5) — the read that joins two systems
// that never touched: the audit found the vehicle rack's radiation
// hazard-duty and the sites' radiation levels lived in separate
// worlds. This module is the join.
//
// A site at or past DEEP radiation (35 — engine's DEEP, restated the
// way site-sections restates its measures) is hazard ground. The
// cover is the game's own pattern, the same one expeditions roll
// under: a vehicle FITTED for radiation duty with hazmat suits in
// its rack for the whole crew (rackRequirements' ledger, read not
// re-derived). No fit column, no colony pool of suits — the machine
// you bring IS the cover, or there is none.
//
// THE CONSEQUENCE (PENCIL, named for Hans's grade): uncovered hazard
// ground wears machines at TWICE the rate — the extractor tick reads
// wearMult from here. Nothing else bites in v1: no hero harm (heroes
// already take the expedition radiation read on runs), no yield cut.
// The hazard catalogue past radiation does not exist in the game's
// data (radiationLevel is the only hazard field a zone carries) —
// when one lands, it lands here.
// ---------------------------------------------------------------------------

import type { GameState, Zone } from "./types";
import { VEHICLE_IDS, crewFor, fitOf, rackCount, type VehicleId } from "./vehicle-loadouts";

/** engine's DEEP (src/game/engine.ts) — the radiation line past
 *  which ground counts as hazard ground. Restated, not imported:
 *  the hazard read must not drag the engine into the bench's graph. */
export const DEEP_RADIATION = 35;

/** Machines on uncovered hazard ground wear at this rate (PENCIL). */
export const UNCOVERED_WEAR_MULT = 2;

export interface SiteHazardRead {
  /** "radiation" on hazard ground; null on clean ground. */
  hazard: "radiation" | null;
  /** True when clean, or when a suited vehicle stands ready. */
  covered: boolean;
  /** The vehicle whose rack covers the ground (null when uncovered
   *  or the ground is clean). */
  coveredBy: VehicleId | null;
  /** The wear multiplier the extractor tick applies on this ground:
   *  UNCOVERED_WEAR_MULT uncovered, 1 otherwise. */
  wearMult: number;
}

export function siteHazardRead(state: GameState, zone: Zone): SiteHazardRead {
  if ((zone.radiationLevel ?? 0) < DEEP_RADIATION) {
    return { hazard: null, covered: true, coveredBy: null, wearMult: 1 };
  }
  const coveredBy =
    VEHICLE_IDS.find((v) => {
      const fit = fitOf(state, v);
      return fit.hazardDuty === "radiation" && rackCount(fit, "resource", "hazmat") >= crewFor(v);
    }) ?? null;
  return {
    hazard: "radiation",
    covered: coveredBy !== null,
    coveredBy,
    wearMult: coveredBy !== null ? 1 : UNCOVERED_WEAR_MULT,
  };
}
