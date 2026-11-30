// OWN-COLONY TAB — the doors on the Globe when it centers on the
// player's OWN colony (Hans, Nov 29 2026: "all those have to be an
// option from the globe").
//
// When the globe's selected marker is the home marker, a tab stands
// offering the commander's three doors — ENTER COLONY · GO TO
// GROUND · GO TO POV — his choice, never a forced path past his own
// colony. This kernel judges only WHEN the tab stands and WHICH
// ground the two ground doors name; the doors themselves ride the
// existing entry paths (the cradle-entry chain for Enter Colony,
// the presence return for the ground) — no new camera system, no
// new crossing is built here.
//
// THE HOME MARKER is the one marker whose id is "home". The hive
// candidate also carries the home ref kind while it is being
// picked — it is NOT the colony, and it stands no tab: the id, not
// the ref kind, is the judge. Foreign colonies (ref kind "colony"),
// sites, battles — every other selection stands no tab; their
// sheets keep their existing behavior.
//
// THE GROUND DOORS name the home ground (game/home-ground). While
// the colony is still founding no home ground stands yet: the tab
// still stands (Enter Colony is live — the cradle chain needs no
// ground record) and the ground doors carry a null groundId, so
// the surface keeps them visible and explains the gate on tap
// (the Button Law).

export interface ColonyTab {
  /** The home ground the GO TO GROUND / GO TO POV doors name, or
   *  null while the colony is still founding. */
  groundId: string | null;
}

export function colonyTabFor(input: {
  /** The globe's selected marker id — selection is the globe's
   *  centering act (a tap flies to the marker and selects it). */
  selectedId: string | null;
  /** The system (solar) view stands over the globe — no tab there. */
  inSystem: boolean;
  /** homeGroundOf(state)?.id — null while founding. */
  homeGroundId: string | null;
}): ColonyTab | null {
  if (input.inSystem) return null;
  if (input.selectedId !== "home") return null;
  return { groundId: input.homeGroundId };
}
