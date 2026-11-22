// ============================================================================
// THE SHIP TOOL SEAM — the loadout's seat for TOOL / UTILITY modules
// (ship-loadout build, Nov 21 2026; Hans's ruling the same day).
//
// THE TAXONOMY VERDICT (surveyed, not assumed): the ship's standing
// fit kinds do NOT honestly hold a tool module —
//   · the GUN slot is weapons-only (the Scout law: her hull gun or
//     one chaingun-class kind backed by a rack pack) — a mining
//     module is not a gun and must never wear the gun seat;
//   · the RACK is carriage (packs, resources, crates ride aboard) —
//     a fitted tool WORKS while fitted; riding in the rack is not
//     being fitted, and conflating the two would lie in the read;
//   · HAZARD DUTY is a rack toggle, not a module seat;
//   · the CREW STATIONS seat heroes, not hardware.
// So the taxonomy gains ONE named seat of its own: the TOOL slot.
//
// THE RULED FIRST KIND (Hans, Nov 21 2026): "mining" — the mining
// module. Small asteroids are mined directly from the ship with a
// mining module fitted to her; the big Victor-class rocks take
// landed extractors instead (a separate coming build). The module's
// mechanics are THAT build's — this seam is only its seat.
//
// THE CONTRACT for the belt/mining build that lands it:
//   1. The fit record (game/vehicle-loadouts.ts ShipFit) gains
//      `toolKind: ShipToolKind | null`, server-authoritative through
//      applyVehicleFitFn like every other fit field.
//   2. shipToolOf below reads that field (replacing the null here) —
//      the loadout's read (game/ship-loadout-read.ts) already
//      consumes it, and the loadout window already displays the seat.
//   3. Fitting joins the fitting body as its own "tool" section
//      (VehicleFitWindowBody's sections) with the usual gates —
//      never a second fitting surface.
// Until then the seat stands EMPTY and the read says so plainly.
// ============================================================================

import type { VehicleFitHolder } from "./vehicle-loadouts";

/** The ruled tool-module kinds. "mining" is Hans's first (Nov 21
 *  2026); new kinds register HERE, nowhere else. */
export type ShipToolKind = "mining";

/** The ship's fitted tool module, or null when the seat stands
 *  empty. In this tree the seat is always empty — the fit record
 *  carries no tool field yet (see the contract above). */
export function shipToolOf(_holder: VehicleFitHolder): ShipToolKind | null {
  return null;
}
