// ============================================================================
// THE SHIP MODIFIER SEAM — the ONE named seam between the ship
// loadout and the modifier system (ship-loadout build, Nov 21 2026).
//
// The modifier crew's build (branch `modifiers`) owns the catalogue,
// the parts ledger on GameState, and the fitting verbs (their
// ModifierBench + modifierFitFn / modifierUnfitFn). That system is
// NOT in this tree, so this seam returns the honest in-tree truth:
// no lines. The ship loadout surface DISPLAYS whatever this returns
// and never fits parts itself — fitting stays the bench's one door.
//
// MERGE INSTRUCTION (coordinator): wire shipModifierLinesOf to the
// modifier crew's fitted-parts read for host "ship" — each fitted
// part maps to { id, name, effect } off their MODIFIER_CATALOGUE
// (e.g. Chaff Choir — enemy locks break; Quiet Hull — absent from
// enemy hull contacts; Fine Controls — handling ×1.20; Lightening —
// mass ×0.80). At the same merge, the loadout read's mass takes
// their shipMassMult export through shipMassOf's massMult input.
// ============================================================================

import type { VehicleFitHolder } from "./vehicle-loadouts";

/** One fitted modifier line as the loadout displays it: the part's
 *  name and its effect in plain words (the modifier catalogue's own
 *  copy, post-merge). */
export interface ShipModifierLine {
  id: string;
  name: string;
  effect: string;
}

/** The ship's fitted modifier lines. In this tree: none — the
 *  modifier system lands with the modifier crew's merge (above). */
export function shipModifierLinesOf(_holder: VehicleFitHolder): ShipModifierLine[] {
  return [];
}

/** The fitted lines' combined mass multiplier (Lightening's read).
 *  In this tree: 1 — no lines bend her mass yet. */
export function shipMassMultOf(_holder: VehicleFitHolder): number {
  return 1;
}
