// ============================================================================
// THE HOME SECTION — the Cradle's own ground (owner, Nov 3 2026).
//
// There is no safe solo play: a player can be jumped at the beachhead, at
// a site, at their own colony — "so we better get our terrain, get our
// section land up at our Cradle. Let's build that so we can put our
// [defenses] up, so we can run around."
//
// WHAT THIS IS: the home colony's land as a real `Beachhead` record — one
// true SECTION (site-sections.ts: SECTION_SIDE_M = 1,609.34 m a side) with
// five held defense plots (bunkers) the colony's own ref controls. It
// lives in its own state field (`GameState.homeGround`), NEVER in
// `state.beachheads`: the war advance loop, marching columns, raze
// windows and the season board-wipe iterate the war list, and none of
// them may ever touch a player's home.
//
// WHAT IT REUSES (no second engine, no second scale):
//   · The GROUND: components/GroundView + game/ground/ground-model's
//     buildGroundScene render ANY Beachhead — command center + THE DOOR,
//     door-gated exit, the ruled controls package. The section is a true
//     section in the world model and renders through the same
//     normalized→field mapping every war beachhead ground uses.
//   · The GUNS: turret packs (game/turret-packs.ts) deploy onto the
//     plots through the same both-chairs verb; dismantle returns the
//     pack. Feed law is the site-section law (site-sections P5): home
//     guns eat from HOME STORES at the moment of a fight — the plots
//     carry no depot, and stocking home from home would be a circle.
//
// SEAMS (named, not smoothed over — see the checkpoint):
//   · No judge fires on this ground yet: raids resolve through the
//     existing machinery against beachheads/stores. The record sits in
//     the defender's own save, where the raid defender card already
//     reads — a home-assault judge slots in without a data move.
//   · No garrison verb addresses home plots in v1 (the beachhead order
//     verbs address `state.beachheads` only). The plots are gun anchors;
//     the hero's own body walks this ground today.
// ============================================================================
import {
  BEACHHEAD_LAYOUT_V,
  type Beachhead,
  type BeachheadSector,
  type Bunker,
  type ControllerRef,
} from "./war/beachheads";
import { SECTION_SIDE_M } from "./site-sections";

/** The one home section's id — stable per colony (the record lives
 *  inside the colony's own save, so a constant id cannot collide). */
export const HOME_GROUND_ID = "bh-home";

/** The home section IS one standard section — the same surveyor's unit
 *  the site sections carry. Read at call time so the tie to
 *  site-sections' constant can never drift into a second number. */
export function homeSectionSideM(): number {
  return SECTION_SIDE_M;
}

interface HomePlot {
  x: number;
  y: number;
  depth: Bunker["depth"];
  size: NonNullable<Bunker["size"]>;
}

/** The defense line around the command center: two shore plots watching
 *  the landing edge, two mid plots, one rear bastion beside the
 *  headquarters. Fixed positions (not hashed): a player's home ground
 *  must read the same on every visit, and the layout is part of the
 *  colony's identity, not dressing. The command center itself is NOT a
 *  plot — ground-model stands it at rear-center on every scene. */
const HOME_PLOTS: readonly HomePlot[] = [
  { x: 0.3, y: 0.22, depth: "shore", size: "outpost" },
  { x: 0.7, y: 0.22, depth: "shore", size: "outpost" },
  { x: 0.22, y: 0.52, depth: "mid", size: "outpost" },
  { x: 0.78, y: 0.52, depth: "mid", size: "outpost" },
  { x: 0.5, y: 0.78, depth: "rear", size: "bastion" },
];

/**
 * Build the home section record — pure, deterministic: the same colony
 * at the same moment grows the same ground. The plots stand HELD by the
 * colony from birth (controller = the owner's own ref; garrison null —
 * no bodies are dedicated until a future verb dedicates them; depot 0 —
 * home guns feed from home stores, never from a plot depot).
 */
export function buildHomeGround(args: {
  colonyId: string;
  colonyName: string;
  worldId: string;
  now: number;
}): Beachhead {
  const owner: ControllerRef = {
    colonyId: args.colonyId,
    colonyName: args.colonyName,
    worldId: args.worldId,
  };
  const sector: BeachheadSector = {
    id: `sec-${HOME_GROUND_ID}-0`,
    index: 0,
    label: "Home Section",
    bunkerIds: [],
  };
  const bunkers: Bunker[] = HOME_PLOTS.map((p, n) => {
    const b: Bunker = {
      id: `bk-${HOME_GROUND_ID}-${n}`,
      sectorId: sector.id,
      x: p.x,
      y: p.y,
      depth: p.depth,
      size: p.size,
      depot: 0,
      controller: owner,
      garrison: null,
      conversion: null,
    };
    sector.bunkerIds.push(b.id);
    return b;
  });
  return {
    id: HOME_GROUND_ID,
    name: args.colonyName,
    layoutV: BEACHHEAD_LAYOUT_V,
    worldId: args.worldId,
    sectors: [sector],
    bunkers,
    columns: [],
    columnSeq: 0,
    createdAt: args.now,
    lastAdvanceAt: args.now,
  };
}

/** Read a state's home ground tolerantly (pre-build saves carry none). */
export function homeGroundOf(holder: { homeGround?: Beachhead | null }): Beachhead | null {
  const hg = holder.homeGround;
  if (!hg || typeof hg !== "object" || !Array.isArray(hg.bunkers)) return null;
  return hg;
}

/** Is this beachhead id the home section's? The api's held-ground lookup
 *  uses it to resolve the home record beside the war list. */
export function isHomeGroundId(id: string): boolean {
  return id === HOME_GROUND_ID;
}
