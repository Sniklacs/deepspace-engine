// ============================================================================
// PLANET FRAME — where a body stands on the WORLD, in the ground's own
// metres (planet stitch, Nov 20 2026 — Hans: "start stitching the whole
// planet together").
//
// The ground scene has always stepped in metres from its own origin.
// The stitch gives that origin a name: THE PLAYER'S HOME SECTION
// CENTRE. +x runs east (+col), +z runs north (−row — globe rows grow
// southward, ground z grows north; world-grid's own compass). Every
// other section's centre stands at its shortest wrapped delta from
// the anchor × SECTION_M — a colony across the wrap seam stands at
// its NEAR representative, never 200 km away, because the world is a
// torus and the short way around is the only way anything is measured
// here (world-grid, Nov 10 2026).
//
// Pure data + pure functions, like world-grid: no state, no UI, no
// clock. The view resolves the body's section per frame from these;
// the stitch streams colony grounds by them.
// ============================================================================

import {
  DEFAULT_WORLD_SIZE,
  SECTION_M,
  sectionRingDistanceFor,
  worldRimBounds,
  wrapCoord,
  wrapSection,
  wrappedSectionDelta,
  type SectionRef,
  type WorldSize,
} from "../world-grid";

/** The section a planet-frame point stands in. The anchor section
 *  owns the square [−S/2, +S/2) around the origin on both axes; each
 *  step of SECTION_M east moves one column east, each step north
 *  moves one row NORTH (row − 1). The result wraps around the torus —
 *  there is no point that stands in no section. */
export function sectionAtPoint(
  anchor: SectionRef,
  x: number,
  z: number,
  size: WorldSize = DEFAULT_WORLD_SIZE,
): SectionRef {
  const dCol = Math.floor((x + SECTION_M / 2) / SECTION_M);
  const dRow = -Math.floor((z + SECTION_M / 2) / SECTION_M);
  return wrapSection({ col: anchor.col + dCol, row: anchor.row + dRow }, size);
}

/** A section centre's position in the planet frame (metres from the
 *  anchor's centre), by the SHORTEST wrapped delta on each axis. The
 *  anchor's own centre is exactly {0, 0}. */
export function sectionCentreOffsetM(
  anchor: SectionRef,
  section: SectionRef,
  size: WorldSize = DEFAULT_WORLD_SIZE,
): { x: number; z: number } {
  const dCol = wrappedSectionDelta(anchor.col, section.col, size.side);
  const dRow = wrappedSectionDelta(anchor.row, section.row, size.side);
  // `|| 0` folds the −0 the negated row delta can produce: a centre
  // on the anchor's own row stands at z = 0, never z = −0.
  return { x: dCol * SECTION_M || 0, z: -dRow * SECTION_M || 0 };
}

/** Wrapped ring distance (Chebyshev, diagonals count) between two
 *  sections — the stream radius measure. */
export function sectionRingBetween(
  a: SectionRef,
  b: SectionRef,
  size: WorldSize = DEFAULT_WORLD_SIZE,
): number {
  return sectionRingDistanceFor(a, b, size);
}

/** Every section within `ring` of `centre` (the (2·ring+1)² square,
 *  wrapped, de-duplicated — at the world's rim the square folds over
 *  itself on a small world; on the 128-side track it never does for
 *  the rings the stitch uses). Centre first, then ring by ring. */
export function sectionsInRing(
  centre: SectionRef,
  ring: number,
  size: WorldSize = DEFAULT_WORLD_SIZE,
): SectionRef[] {
  const out: SectionRef[] = [];
  const seen = new Set<string>();
  for (let dc = -ring; dc <= ring; dc++) {
    for (let dr = -ring; dr <= ring; dr++) {
      const s = wrapSection({ col: centre.col + dc, row: centre.row + dr }, size);
      const key = `${s.col}x${s.row}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(s);
    }
  }
  return out;
}

/** Planet coords as the nav panel speaks them on a stitched
 *  ground: metres east / north of the home section's centre — the
 *  scene frame itself, no scale fiction (west/south read
 *  negative). */
export function planetCoordsOf(p: { x: number; z: number }): { east: number; north: number } {
  return { east: Math.round(p.x), north: Math.round(p.z) };
}

/** Typed planet coords back to a scene point, wrapped onto the
 *  torus (a mark typed past the rim stands across the wrap — NO
 *  WALLS). The wrap box is the roam box's own (centre-anchored);
 *  a home-anchored wrap would differ by whole world periods only,
 *  and every consumer of a mark reads it period-correctly. Null
 *  on junk input. */
export function scenePointFromPlanetCoords(
  east: unknown,
  north: unknown,
): { x: number; z: number } | null {
  const e = typeof east === "number" ? east : Number(east);
  const n = typeof north === "number" ? north : Number(north);
  if (!Number.isFinite(e) || !Number.isFinite(n)) return null;
  const b = worldRimBounds(
    { col: Math.floor(DEFAULT_WORLD_SIZE.side / 2), row: Math.floor(DEFAULT_WORLD_SIZE.side / 2) },
    DEFAULT_WORLD_SIZE,
  );
  return { x: wrapCoord(e, b.minX, b.maxX), z: wrapCoord(n, b.minZ, b.maxZ) };
}
