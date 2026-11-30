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
// THE RULED KINDS (Hans, Nov 21 2026): "mining" first — small
// asteroids are mined directly from the ship with a mining module
// fitted; the big Victor-class rocks take landed extractors. The
// SALVAGE build (same day) registered the second kind: "salvage" —
// the module the wreck law requires in this seat before a ship may
// work a wreck or a battlefield's dead (game/salvage.ts).
//
// THE CONTRACT, LANDED (salvage build, Nov 22 2026):
//   1. The fit record (game/vehicle-loadouts.ts ShipFit) carries
//      `toolKind: ShipToolKind | null` (+ the locker instance it
//      is), server-authoritative through applyVehicleFitFn like
//      every other fit field.
//   2. shipToolOf below reads that field — the loadout's read
//      (game/ship-loadout-read.ts) consumes it, and the loadout
//      window displays the seat.
//   3. Fitting lives in the fitting body as its own "tool" section
//      (VehicleFitWindowBody) with the usual gates — never a second
//      fitting surface. The verb is fitTool (vehicle-loadouts.ts):
//      a module is an INSTANCE in the gear locker (game/salvage.ts)
//      — fitting moves it from the locker to the seat; unfitting
//      returns it. Until the production line lands, modules reach
//      the locker as loot and grants (a dead ship's fitted module
//      is in her salvage manifest).
// ============================================================================

import { ensureVehicleFits, type VehicleFitHolder } from "./vehicle-loadouts";

/** The ruled tool-module kinds. "mining" is Hans's first (Nov 21
 *  2026); "salvage" registered with the wreck law the same day.
 *  New kinds register HERE, nowhere else. */
export type ShipToolKind = "mining" | "salvage";

export const SHIP_TOOL_KINDS: readonly ShipToolKind[] = ["mining", "salvage"];

export function isShipToolKind(v: unknown): v is ShipToolKind {
  return v === "mining" || v === "salvage";
}

/** The ship's fitted tool module, or null when the seat stands
 *  empty — read off the fit record, the one truth. */
export function shipToolOf(holder: VehicleFitHolder): ShipToolKind | null {
  return ensureVehicleFits(holder).ship.toolKind ?? null;
}
