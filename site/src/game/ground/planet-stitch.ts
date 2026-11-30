// ============================================================================
// PLANET STITCH — other colonies STAND in the world (Nov 20 2026,
// Hans: "start stitching the whole planet together").
//
// The world census (game/census.ts) already carries every colony's
// public truth: where it stands (its section, derived from its globe
// position), its fielded turrets by kind, the bunkers it holds, the
// kit emplaced on them. This module turns that read into a GROUND:
// a representative Beachhead record for the colony — the game's own
// representative-ground convention (ground-model's demoBunkers: "a
// representative ground, reported as such — never passed off as live
// data") fed with the colony's REAL public counts.
//
// WHAT IS TRUE, WHAT IS REPRESENTATIVE — said in the open:
//   · TRUE: the colony stands on that section (the census's own
//     position), its name, its holder colour (diplomacy paints it),
//     the COUNTS of its public defenses (kit kinds, fielded kinds).
//   · REPRESENTATIVE: the placement of those defenses on its field.
//     Every home ground in this game stands the same five-plot line
//     around its command center (home-ground.ts HOME_PLOTS — the
//     universal home law), so a foreign home ground stands those
//     five plots, dressed with its public kit. Positions of
//     individual guns are the representative part; nothing here
//     invents a count the census did not publish.
//   · NOT HERE: the colony's commander. Colonies stand from their
//     records; no other player's hero walks this ground (live
//     same-scene presence is beyond this wave — checkpoint §design).
//
// The merged boxes ride the scene's ordinary box list (ids prefixed
// `stitch:<colonyId>:`), so movement collision, both renderers, the
// fight's line-of-sight and the radar read them exactly like the home
// ground's own boxes. The foreign command center is a BUILDING: its
// door is not an exit (the exit is the player's own door — NO
// DEATH-DODGE), and nothing here writes to any save.
// ============================================================================

import {
  BEACHHEAD_LAYOUT_V,
  type Beachhead,
  type BeachheadSector,
  type Bunker,
  type ControllerRef,
} from "../war/beachheads";
import type { SectionRef } from "../world-grid";
import { buildGroundScene, hash01, turretTexFor, type GroundBox } from "./ground-model";
import { sectionCentreOffsetM, sectionRingBetween } from "./planet-frame";

/** One colony as the ground read carries it — the wire shape of
 *  api.ts's groundColoniesFn, assembled from the world census. */
export interface GroundColonyRead {
  /** Colony id (gameId on its world). */
  id: string;
  /** The colony's display name (its owner's colony name). */
  ownerName: string;
  /** The section the colony stands on (from its census position). */
  section: SectionRef;
  /** True when this colony is the reader's own. */
  own: boolean;
  /** True when this colony is allied to the reader. */
  allied: boolean;
  /** Bunkers this colony holds on its home front (public). */
  bunkersHeld: number;
  /** Emplaced bunker kit, by kind (public). */
  bunkerKit: { kind: string; count: number }[];
  /** Fielded player turrets (Armory packs deployed), by kind (public). */
  fieldedTurrets: { kind: string; count: number }[];
  /** Defense Systems level (public), null when unknown. */
  defenseLevel: number | null;
}

/** Box id prefix for every stitched box — the reconcile seam: the
 *  view removes exactly the boxes carrying it and no others. */
export const STITCH_BOX_PREFIX = "stitch:";

export function isStitchBoxId(id: string): boolean {
  return id.startsWith(STITCH_BOX_PREFIX);
}

/** The stream radius: colonies within this ring of the section the
 *  hero stands in have their grounds built. Ring 1 = the 3 × 3 —
 *  a colony's field is 520 m wide around its centre, so a ring-1
 *  colony's works can stand within ~1.1 km of the hero crossing its
 *  section line; a ring-2 colony's nearest work is over 2.6 km out,
 *  past every horizon the ground draws. */
export const STITCH_RING = 1;

/** Which colonies stream for a hero standing in `current`: every
 *  colony but the reader's own (the home scene IS the reader's own
 *  ground, from its real record) within STITCH_RING of current. */
export function coloniesToStream(
  colonies: readonly GroundColonyRead[],
  current: SectionRef,
): GroundColonyRead[] {
  return colonies.filter(
    (c) => !c.own && sectionRingBetween(c.section, current) <= STITCH_RING,
  );
}

/** The colony holding a section, if any (the readout's question). */
export function groundColonyAtSection(
  colonies: readonly GroundColonyRead[],
  s: SectionRef,
): GroundColonyRead | null {
  for (const c of colonies) {
    if (c.section.col === s.col && c.section.row === s.row) return c;
  }
  return null;
}

// ---- the representative record ----------------------------------------------

/** The five-plot home line — home-ground.ts's HOME_PLOTS, mirrored
 *  (positions + sizes are the universal home law; the module there
 *  owns the player's own record, this one dresses a foreign field
 *  with the same law so every home ground reads alike). */
const FOREIGN_HOME_PLOTS: readonly { x: number; y: number; depth: Bunker["depth"]; size: NonNullable<Bunker["size"]> }[] = [
  { x: 0.3, y: 0.22, depth: "shore", size: "outpost" },
  { x: 0.7, y: 0.22, depth: "shore", size: "outpost" },
  { x: 0.22, y: 0.52, depth: "mid", size: "outpost" },
  { x: 0.78, y: 0.52, depth: "mid", size: "outpost" },
  { x: 0.5, y: 0.78, depth: "rear", size: "bastion" },
];

/** Expand a kind/count list into individual kinds, in list order. */
function expandKinds(list: { kind: string; count: number }[], cap: number): string[] {
  const out: string[] = [];
  for (const e of list) {
    for (let i = 0; i < e.count && out.length < cap; i++) out.push(e.kind);
  }
  return out;
}

/** The representative Beachhead record for a foreign colony: the
 *  five home plots held by the colony, dressed with its public
 *  emplaced kit (round-robin, at most the two mounts per bunker
 *  buildGroundScene stands). Deterministic — the same census read
 *  grows the same ground on every device. */
export function foreignBeachheadFor(colony: GroundColonyRead, worldId: string): Beachhead {
  const id = `bh-stitch-${colony.id}`;
  const owner: ControllerRef = {
    colonyId: colony.id,
    colonyName: colony.ownerName,
    worldId,
  };
  const sector: BeachheadSector = {
    id: `sec-${id}-0`,
    index: 0,
    label: "Home Section",
    bunkerIds: [],
  };
  // Emplaced kit: two mounts per bunker is the ground's own law, so
  // the kit list is dealt two to a plot until it runs out.
  const kit = expandKinds(colony.bunkerKit, FOREIGN_HOME_PLOTS.length * 2);
  const bunkers: Bunker[] = FOREIGN_HOME_PLOTS.map((p, n) => {
    const mine = kit.slice(n * 2, n * 2 + 2);
    const b: Bunker = {
      id: `bk-${id}-${n}`,
      sectorId: sector.id,
      x: p.x,
      y: p.y,
      depth: p.depth,
      size: p.size,
      depot: 0,
      controller: owner,
      garrison: null,
      conversion: null,
      ...(mine.length
        ? { emplaced: mine.map((kind) => ({ kind, name: kind })) }
        : {}),
    };
    sector.bunkerIds.push(b.id);
    return b;
  });
  return {
    id,
    name: colony.ownerName,
    layoutV: BEACHHEAD_LAYOUT_V,
    worldId,
    sectors: [sector],
    bunkers,
    columns: [],
    columnSeq: 0,
    createdAt: 0,
    lastAdvanceAt: 0,
  };
}

// ---- the merge ----------------------------------------------------------------

/** Cap on fielded turret figures per foreign ground — a census can
 *  publish a park of guns; the ground stands a readable line of
 *  them, not a forest of boxes. */
export const STITCH_FIELDED_CAP = 12;

/** Build one colony's ground and translate it onto its section: the
 *  boxes buildGroundScene grows (bunkers, corner kit, the command
 *  center, its rocks) plus its fielded turrets standing on a
 *  shore-side line — all offset by the section centre's planet-frame
 *  position, all ids prefixed for the reconcile. */
export function stitchedBoxesFor(
  colony: GroundColonyRead,
  anchor: SectionRef,
  viewerColonyId: string,
  worldId: string,
  relationOf?: (owner: ControllerRef) => "aligned" | "enemy" | "neutral" | undefined,
): GroundBox[] {
  const bh = foreignBeachheadFor(colony, worldId);
  const scene = buildGroundScene(bh, viewerColonyId, relationOf);
  const off = sectionCentreOffsetM(anchor, colony.section);
  const prefix = `${STITCH_BOX_PREFIX}${colony.id}:`;
  const boxes: GroundBox[] = scene.boxes.map((b) => ({
    ...b,
    id: `${prefix}${b.id}`,
    cx: b.cx + off.x,
    cz: b.cz + off.z,
  }));
  // Fielded turrets: the colony's deployed packs stand on their own
  // line across the shore side of its field, spaced by a hash walk
  // so two colonies never grow the same line.
  const fielded = expandKinds(colony.fieldedTurrets, STITCH_FIELDED_CAP);
  fielded.forEach((kind, i) => {
    const fx = (hash01(`${bh.id}:fielded:${i}:x`) - 0.5) * 380;
    const fz = -58 - hash01(`${bh.id}:fielded:${i}:z`) * 52;
    boxes.push({
      id: `${prefix}gf-fielded-${i}`,
      kind: "turret",
      cx: fx + off.x,
      cz: fz + off.z,
      hw: 0.85,
      hd: 0.85,
      height: 2.0,
      tex: turretTexFor(kind, false),
      kitKind: kind,
    });
  });
  return boxes;
}
