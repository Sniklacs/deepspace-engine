// ============================================================================
// THE SHIP MODIFIER SEAM — the ONE named seam between the ship
// loadout and the modifier system (ship-loadout build, Nov 21 2026).
//
// The modifier crew's build owns the catalogue, the parts ledger on
// GameState, and the fitting verbs (their ModifierBench +
// modifierFitFn / modifierUnfitFn). This surface DISPLAYS the lines
// and never fits parts itself — fitting stays the bench's one door.
//
// MERGE STATE (merge wave 2, Nov 21 2026): WIRED. The modifier
// system is in this tree now, so both reads below delegate to it:
// the fitted lines come from the part standing on the command
// hull's bench host ({ kind: "ship", ref: "command" } — the same
// host the bench fits Chaff Choir / Quiet Hull / Fine Controls /
// Lightening onto), and the mass multiplier is the modifier
// system's own shipMassMult for that host, fed into shipMassOf's
// massMult by the loadout read AND by the wormhole pass debit —
// one mass number, bent the same way everywhere it is read.
//
// The seam's callers hand it the colony holder; the loadout
// surfaces always pass the full colony state (ShipLoadoutBody
// passes its GameState), which is what the modifier reads are
// typed on — hence the cast at the door, nowhere else.
// ============================================================================

import { modifierDef, partFittedOn, shipMassMult, type ModifierHostRef } from "./modifiers";
import type { GameState } from "./types";
import type { VehicleFitHolder } from "./vehicle-loadouts";

/** The command hull's bench host — the bench's own ref for the
 *  ship the player flies (fleet hulls carry their shipyard ids;
 *  the loadout reads the command ship). */
const COMMAND_HULL_HOST: ModifierHostRef = { kind: "ship", ref: "command" };

/** One fitted modifier line as the loadout displays it: the part's
 *  name and its effect in plain words (the modifier catalogue's own
 *  copy). */
export interface ShipModifierLine {
  id: string;
  name: string;
  effect: string;
}

/** The command ship's fitted modifier lines, read off the modifier
 *  system's ledger — the part fitted on her hull host, each of its
 *  lines spelled out from the catalogue. */
export function shipModifierLinesOf(holder: VehicleFitHolder): ShipModifierLine[] {
  const state = holder as unknown as GameState;
  const part = partFittedOn(state, COMMAND_HULL_HOST);
  if (!part) return [];
  return part.lines
    .map((id) => modifierDef(id))
    .filter((d): d is NonNullable<typeof d> => d !== null)
    .map((d) => ({ id: d.id, name: d.name, effect: d.line }));
}

/** The fitted lines' combined mass multiplier (Lightening's read),
 *  straight from the modifier system. 1 = no lines bend her mass. */
export function shipMassMultOf(holder: VehicleFitHolder): number {
  return shipMassMult(holder as unknown as GameState, COMMAND_HULL_HOST.ref);
}
