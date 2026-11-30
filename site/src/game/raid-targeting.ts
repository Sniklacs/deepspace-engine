import { EMPTY_LOOT, lootTotal, type KnownColony } from "./worldmap";

/**
 * Raid target eligibility, mirrored from engine.setRaidTarget (owner 2026-10-03).
 *
 * The UI target button must apply the SAME rule as the server so the player
 * never taps "Target this colony" only to be silently rejected. Returns null
 * when the selected colony can be targeted, otherwise a hint key the UI can
 * render with an honest explanation (Hans's UI rule: always explain why).
 *
 * Regression (2026-10-04): tapping an ABANDONED colony card selected it, but
 * the button did nothing and showed "Tap a colony card on the map first" —
 * even though a card WAS tapped. The real reason was the status gate.
 */
export type TargetBlock = "noColonySelected" | "notRaidable" | "alignedPact" | null;

export function targetBlockReason(
  colony: KnownColony | null,
  selectedKey: string | null,
  myColonyId: string | undefined,
  /** DIPLOMACY (owner Nov 8 2026): the caller's effective stance
   *  toward this colony's COMMANDER on the colony's own world
   *  (game/diplomacy stanceToward, resolved by the caller — for a sub
   *  colony the commander is its claimer). ALIGNED is a hard block:
   *  a pact is not a target. Optional so older callers keep their
   *  shape; the server refuses regardless (engine.setRaidTarget). */
  stanceTowardColony?: "neutral" | "aligned" | "enemy",
): TargetBlock {
  if (!colony || !selectedKey) return "noColonySelected";
  if (stanceTowardColony === "aligned") return "alignedPact";
  // SUB COLONY (owner 2026-10-03): rivals can raid sub colonies — a decisive
  // win seizes them. You can't raid your own.
  const isRivalSub =
    colony.status === "sub_colony" && colony.subClaim?.claimedBy !== (myColonyId ?? "");
  if (colony.status === "active" || isRivalSub) return null;
  return "notRaidable";
}

export type GleanTargetBlock = "noColonySelected" | "notGleanable" | null;

/**
 * Gleaning target eligibility, mirrored from engine.setRaidTarget's
 * glean branch (owner Nov 13 2026). Judged on INTEL, never truth
 * (fog law): the colony must be known, abandoned, and the last look
 * (lootObserved) must promise something — the same rule the server
 * applies, so the desk's target button never promises what the
 * engine will refuse.
 */
export function gleanTargetBlockReason(
  colony: KnownColony | null,
  selectedKey: string | null,
): GleanTargetBlock {
  if (!colony || !selectedKey) return "noColonySelected";
  if (colony.status !== "abandoned") return "notGleanable";
  if (lootTotal(colony.lootObserved ?? EMPTY_LOOT) <= 0) return "notGleanable";
  return null;
}
