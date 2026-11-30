// world-grid.ts — THE SECTION GRID + THE PLACEMENT JUDGE (Wave 5 —
// World + Hives, owner rulings Nov 8–9 2026).
//
// THE LAW THIS MODULE CARRIES (Q1, Hans's own words, Nov 8 2026):
// NO walls, NO borders, FREE ROAM. "If I wanna run to the guy next door
// I should be able to run there… It's all free" — with at least 3 miles
// (4,828 m, a Trebuchet's reach) of ground guaranteed to roam. The old
// regime (assigned hash placement + a relocation validator refusing
// landings within 4° of any colony) is replaced by this grid and its
// judge. A placement is never refused for DISTANCE. The 4,828 m floor
// lives as the founding guarantee + the clearance readout (below): a
// warning with a name on it, never a wall.
//
// THE WORLD WRAPS (owner ruling, Nov 10 2026): "I don't want a
// boundary. I want to wrap, world wrap… you go around." The rim is
// DEAD. The grid is a torus: section columns AND rows wrap at the
// world's side, every distance is the SHORTEST way around, and the
// placement judge's only refusal left is OCCUPANCY. Travel reads price
// by the wrapped distance — "put it by the hourly time": the short way
// around is the way the clock runs.
//
// Pure data + pure functions. No state, no UI, no clock, no I/O. The
// server judges with the census's real colony list; the client reads
// with what it knows. Client proposes, server rules.

// ---------------------------------------------------------------------------
// The section — the surveyor's unit the whole game already stands on
// (site-sections.ts): 1 mile × 1 mile, 1,609.34 m a side.
// ---------------------------------------------------------------------------

/** One section's side, in metres. THE unit — never a second value. */
export const SECTION_M = 1609.34;

/** Diagonal of one section: 2,276 m. It matters because it is UNDER
 *  the Thresher's 2,414 m reach — the geometric fact Q2A (diagonals
 *  count) and the whole hive design stand on. */
export const SECTION_DIAGONAL_M = Math.round(SECTION_M * Math.SQRT2); // 2276

/** A Trebuchet's reach — the Q1 floor: 3 miles of ground, 4,828 m.
 *  (turret-defs via war/beachheads.ts: trebuchet rangeM 4828.) */
export const TREBUCHET_REACH_M = 4828;

/** Kinds whose guns reach a NEIGHBOUR's centre from a colony centre
 *  (the formations sheet's published truth — beachheads.ts ranges).
 *  Everything else fights at home and never crosses a border. */
export const NEIGHBOUR_REACH_M: Readonly<Record<string, number>> = {
  trebuchet: 4828,
  "thunder-turret": 3219,
  "rocket-turret": 2414, // the Thresher (Hans named the rocket turret)
};

/** Does this kind's gun bear on a neighbour's centre at all? */
export function reachesNeighbour(kind: string): boolean {
  return (NEIGHBOUR_REACH_M[kind] ?? 0) > SECTION_M;
}

// ---------------------------------------------------------------------------
// World sizing — Hans's formula, AS DATA. Never hardcode one world's
// size into a judge: a world declares its inputs, this module derives.
//   sections = (capacity × 1.5 + siteSections + wildSections) × 9
// ---------------------------------------------------------------------------

export interface WorldSizeInputs {
  /** Player capacity, in colonies the world is built for. */
  capacity: number;
  /** Sections the world's sites account for. */
  siteSections: number;
  /** Sections of wild country in the base count. */
  wildSections: number;
}

export interface WorldSize {
  inputs: WorldSizeInputs;
  /** Total sections by the formula (before grid rounding). */
  sections: number;
  /** Grid side in sections: ceil(√sections). The grid holds
   *  side² cells ≥ sections — the surplus IS wild country. */
  side: number;
  /** Total grid cells (side²). */
  cells: number;
  /** Across, in miles (side sections × 1 mile). */
  acrossMiles: number;
}

export function worldSizeFor(inputs: WorldSizeInputs): WorldSize {
  const capacity = Math.max(0, Math.floor(inputs.capacity) || 0);
  const siteSections = Math.max(0, Math.floor(inputs.siteSections) || 0);
  const wildSections = Math.max(0, Math.floor(inputs.wildSections) || 0);
  const sections = (capacity * 1.5 + siteSections + wildSections) * 9;
  const side = Math.max(1, Math.ceil(Math.sqrt(sections)));
  return {
    inputs: { capacity, siteSections, wildSections },
    sections,
    side,
    cells: side * side,
    acrossMiles: side,
  };
}

/** Hans's working track — the 1,000-player row: (1000 × 1.5 + 300) × 9
 *  = 16,200 sections, ~127 miles across. The site+wild allowance of
 *  300 is the row's own data (pencil: the split between sites and wild
 *  is the world's to declare; the total is what his row fixes). */
export const WORKING_TRACK_INPUTS: WorldSizeInputs = {
  capacity: 1000,
  siteSections: 200,
  wildSections: 100,
};

export const WORKING_TRACK_SIZE: WorldSize = worldSizeFor(WORKING_TRACK_INPUTS);

/** The world THIS build serves, until a world declares its own inputs
 *  (pencil: world-config carries no capacity today; every live world
 *  plans on the working track — named in the wave checkpoint §4). */
export const DEFAULT_WORLD_SIZE: WorldSize = WORKING_TRACK_SIZE;

// ---------------------------------------------------------------------------
// THE WRAP — the world is round (owner ruling, Nov 10 2026). There is
// no rim: the grid's rectangle, measured from a ground's anchor, is
// the WRAP BOX — cross its line in the scene and you stand on the
// opposite side of the same box, on the same world. The box type
// keeps its historic name (WorldRimBounds) because a dozen consumers
// read it as "the world's rectangle in my scene frame"; what changed
// is what the rectangle DOES: it wraps, it never walls.
// A ground stands on its anchor section's centre: scene +x runs east
// (+col), scene +z runs north (−row — globe rows grow southward,
// ground z grows north, ground-model's compass).
// ---------------------------------------------------------------------------

/** The world's rectangle in a ground's scene frame (metres from the
 *  anchor section's centre): the wrap box, per direction. */
export interface WorldRimBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The world's wrap box for a ground standing on `anchor`'s centre. */
export function worldRimBounds(anchor: SectionRef, size: WorldSize): WorldRimBounds {
  return {
    minX: -(anchor.col + 0.5) * SECTION_M,
    maxX: (size.side - anchor.col - 0.5) * SECTION_M,
    minZ: -(size.side - anchor.row - 0.5) * SECTION_M,
    maxZ: (anchor.row + 0.5) * SECTION_M,
  };
}

/** The wrap period of one axis, in metres: the world's own size.
 *  For the 1,000-player working track (side 128): 128 sections ×
 *  1,609.34 m = 206,000 m ≈ 206 km around, on BOTH axes (the grid is
 *  square). Every wrapped read divides by this, never by a constant
 *  of its own. */
export function worldPeriodM(size: WorldSize): number {
  return size.side * SECTION_M;
}

/** Wrap one scene coordinate into [min, max): the opposite side of
 *  the world is the same ground, continued. A value already inside
 *  the box returns EXACTLY itself — the modulo path's floating dust
 *  (~1e-12) once slid a body sideways around a boulder by tripping a
 *  collision band a hair early; in-range ground must stay bit-exact,
 *  as the old clamp's passthrough was. */
export function wrapCoord(v: number, min: number, max: number): number {
  const span = max - min;
  if (!(span > 0)) return min;
  if (v >= min && v < max) return v;
  let r = (v - min) % span;
  if (r < 0) r += span;
  return min + r;
}

/** Wrap a point into the world's box (both axes). */
export function wrapPointToBounds<T extends { x: number; z: number }>(
  p: T,
  bounds: WorldRimBounds,
): { x: number; z: number } {
  return {
    x: wrapCoord(p.x, bounds.minX, bounds.maxX),
    z: wrapCoord(p.z, bounds.minZ, bounds.maxZ),
  };
}

/** The SHORTEST signed delta between two scene coordinates on a
 *  wrapped axis: positive = the short way runs +, negative = −.
 *  |result| ≤ period/2 always — the distance every judge reads. */
export function wrappedDeltaM(a: number, b: number, periodM: number): number {
  if (!(periodM > 0)) return b - a;
  let d = (b - a) % periodM;
  if (d > periodM / 2) d -= periodM;
  if (d < -periodM / 2) d += periodM;
  return d;
}

/** Shortest distance between two scene points, the short way around
 *  on both axes (the ground frame's wrapped distance). */
export function wrappedSceneDistanceM(
  a: { x: number; z: number },
  b: { x: number; z: number },
  periodM: number,
): number {
  const dx = wrappedDeltaM(a.x, b.x, periodM);
  const dz = wrappedDeltaM(a.z, b.z, periodM);
  return Math.hypot(dx, dz);
}

/** A section address wrapped into the grid: col/row mod side. There
 *  is no "outside the world" for an address any more — an address
 *  resolves around the torus. */
export function wrapSection(s: SectionRef, size: WorldSize): SectionRef {
  const m = (v: number) => ((Math.floor(v) % size.side) + size.side) % size.side;
  return { col: m(s.col), row: m(s.row) };
}

/** The shortest signed section delta on one wrapped axis, in
 *  (-side/2, side/2]. */
export function wrappedSectionDelta(a: number, b: number, side: number): number {
  if (!(side > 0)) return b - a;
  let d = (b - a) % side;
  if (d > side / 2) d -= side;
  if (d < -side / 2) d += side;
  return d;
}

// ---------------------------------------------------------------------------
// Sections — addresses, centres, distances.
// ---------------------------------------------------------------------------

export interface SectionRef {
  col: number;
  row: number;
}

/** Stable id for a section: `sec:12x40`. */
export function sectionId(s: SectionRef): string {
  return `sec:${s.col}x${s.row}`;
}

/** Parse a section id back to its address (null when malformed). */
export function parseSectionId(id: string): SectionRef | null {
  const m = /^sec:(\d+)x(\d+)$/.exec(id);
  if (!m) return null;
  return { col: Number(m[1]), row: Number(m[2]) };
}

/** Is the address a stored-grid address (0 ≤ col/row < side)? Since
 *  the wrap (Nov 10 2026) this is a DATA validity read, not a refusal:
 *  stored sections stand in range; candidate addresses WRAP into
 *  range (wrapSection) instead of being refused at an edge. */
export function sectionInWorld(s: SectionRef, size: WorldSize): boolean {
  return (
    Number.isInteger(s.col) &&
    Number.isInteger(s.row) &&
    s.col >= 0 &&
    s.row >= 0 &&
    s.col < size.side &&
    s.row < size.side
  );
}

/** The section's centre on the globe. The bridge that lets every
 *  existing globe reader (markers, raid fans, snap-to-site) keep
 *  working: a placed colony's marker stands at its section's centre.
 *  Longitude spans the full 360°; latitude stays inside the ±78 clamp
 *  the hash positions already use (156° of span). */
export function sectionCentre(s: SectionRef, size: WorldSize): { lat: number; lon: number } {
  return {
    lon: -180 + ((s.col + 0.5) * 360) / size.side,
    lat: 78 - ((s.row + 0.5) * 156) / size.side,
  };
}

/** Which section contains a globe position (the migration derivation:
 *  an existing colony's section is the section its standing position
 *  falls in — nobody is ever moved by this read). Clamped to the grid:
 *  a position always resolves to SOME section. */
export function sectionOfPosition(
  pos: { lat: number; lon: number },
  size: WorldSize,
): SectionRef {
  const col = Math.floor(((pos.lon + 180) / 360) * size.side);
  const row = Math.floor(((78 - pos.lat) / 156) * size.side);
  return {
    col: Math.max(0, Math.min(size.side - 1, col)),
    row: Math.max(0, Math.min(size.side - 1, row)),
  };
}

/** Centre-to-centre distance between two sections, in metres — the
 *  SHORTEST way around the torus (Nov 10 2026): each axis delta wraps
 *  (wrappedSectionDelta against the DEFAULT world's side — the grid
 *  every live world stands on; a caller ruling a differently-sized
 *  world reads sectionDistanceMFor). Straight = Δ × SECTION_M,
 *  diagonal = Δ × SECTION_M × √2 (2,276 m for a single diagonal step). */
export function sectionDistanceM(a: SectionRef, b: SectionRef): number {
  return sectionDistanceMFor(a, b, DEFAULT_WORLD_SIZE);
}

/** sectionDistanceM against an explicit world size. */
export function sectionDistanceMFor(a: SectionRef, b: SectionRef, size: WorldSize): number {
  const dx = wrappedSectionDelta(a.col, b.col, size.side);
  const dy = wrappedSectionDelta(a.row, b.row, size.side);
  return Math.sqrt(dx * dx + dy * dy) * SECTION_M;
}

/** Grid distance in sections (the relocation fuel scale reads this). */
export function sectionDistanceSections(a: SectionRef, b: SectionRef): number {
  return sectionDistanceM(a, b) / SECTION_M;
}

/** Chebyshev distance — the ring measure, WRAPPED (Nov 10 2026):
 *  DIAGONALS COUNT (Q2A), and a diagonal ACROSS THE SEAM counts too —
 *  the last column and the first column are neighbours. */
export function sectionRingDistance(a: SectionRef, b: SectionRef): number {
  return sectionRingDistanceFor(a, b, DEFAULT_WORLD_SIZE);
}

/** sectionRingDistance against an explicit world size. */
export function sectionRingDistanceFor(a: SectionRef, b: SectionRef, size: WorldSize): number {
  return Math.max(
    Math.abs(wrappedSectionDelta(a.col, b.col, size.side)),
    Math.abs(wrappedSectionDelta(a.row, b.row, size.side)),
  );
}

/** True when b stands in a's ring: adjacent INCLUDING diagonals, and
 *  not a itself. The adjacency the recognition law (alliance +
 *  adjacency + standing) reads. */
export function sectionsAdjacent(a: SectionRef, b: SectionRef): boolean {
  return sectionRingDistance(a, b) === 1;
}

// ---------------------------------------------------------------------------
// Occupancy — the judge's one hard refusal, read from a colony list.
// A "colony" here is the placement-relevant minimum: who + where + the
// public defense summary (turret counts by kind — public by owner law).
// The server builds this from the census; the client from its map.
// ---------------------------------------------------------------------------

export interface PlacedColony {
  /** Colony id (gameId on its world). */
  id: string;
  /** Display name for refusals/warnings ("Too close to X" is dead law;
   *  "Y already holds this ground" is the living one). */
  ownerName: string;
  /** The section the colony stands on (derived or stamped). */
  section: SectionRef;
  /** Trebuchets standing at this colony (public for foreign colonies
   *  via the census; real fielded count for the reader's own). */
  trebuchets: number;
  /** Defense Systems level when it is a PUBLIC read for this colony:
   *  the reader's own level, or the level a census last reported
   *  (defenses are public — census.ts). null/absent = not known to
   *  this reader (never scouted, or another world's member): hive
   *  template scaling must say so, never guess a level. */
  defenseLevel?: number | null;
  /** True when this colony is the reader's own. */
  own?: boolean;
  /** True when this colony is allied to the reader (their Trebuchets
   *  are cover, never a warning). */
  allied?: boolean;
}

/** The colony holding a section, if any. First holder wins a read —
 *  the judge never evicts; a contested derived section still refuses
 *  newcomers. */
export function colonyAtSection(
  colonies: readonly PlacedColony[],
  s: SectionRef,
): PlacedColony | null {
  for (const c of colonies) {
    if (c.section.col === s.col && c.section.row === s.row) return c;
  }
  return null;
}

/** Sections → holder, for map reads (the WIDE PICTURE: the whole world
 *  readable at once — presence yes, headcount never, and nothing here
 *  touches a depot, a garrison, or a store: satellite honesty). */
export function occupancyBySection(
  colonies: readonly PlacedColony[],
): Map<string, PlacedColony> {
  const out = new Map<string, PlacedColony>();
  for (const c of colonies) {
    const id = sectionId(c.section);
    if (!out.has(id)) out.set(id, c);
  }
  return out;
}

// ---------------------------------------------------------------------------
// THE Q1 CLEARANCE JUDGE — inside / outside a Trebuchet's reach.
// ---------------------------------------------------------------------------

export interface TrebuchetThreat {
  colony: PlacedColony;
  /** Centre-to-centre distance from the colony to the candidate. */
  distanceM: number;
}

/** Every non-allied, non-own colony whose standing Trebuchets bear on
 *  the candidate section (distance ≤ TREBUCHET_REACH_M and at least one
 *  Trebuchet standing). Sorted nearest first. This is a READ — the
 *  placement flow warns with it; it refuses NOTHING (Q1). */
export function trebuchetThreatsAt(
  colonies: readonly PlacedColony[],
  candidate: SectionRef,
): TrebuchetThreat[] {
  const out: TrebuchetThreat[] = [];
  for (const c of colonies) {
    if (c.own || c.allied) continue;
    if (c.trebuchets < 1) continue;
    const d = sectionDistanceM(c.section, candidate);
    if (d <= TREBUCHET_REACH_M) out.push({ colony: c, distanceM: d });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM);
}

/** True when the candidate has the full Q1 floor: at least 3 miles of
 *  ground from any stranger's Trebuchet. The founding read LEADS with
 *  sections where this holds — the guarantee, made visible. */
export function hasTrebuchetClearance(
  colonies: readonly PlacedColony[],
  candidate: SectionRef,
): boolean {
  return trebuchetThreatsAt(colonies, candidate).length === 0;
}

// ---------------------------------------------------------------------------
// THE PLACEMENT JUDGE — the whole refusal list, in words.
// ---------------------------------------------------------------------------

export interface PlacementVerdict {
  ok: boolean;
  /** The refusal, in plain words naming what blocks and what fixes it
   *  (Button Law). Set only when ok is false. */
  error?: string;
  /** Clearance warnings — present on ok AND on refused verdicts when
   *  the ground stands inside a stranger's Trebuchet reach. Warnings
   *  never block (Q1). */
  warnings: string[];
}

/** Judge one placement. THE refusal list (all of it, since the wrap,
 *  Nov 10 2026):
 *  1. another colony already holds the section.
 *  There is no edge refusal — the world wraps, so a candidate address
 *  resolves AROUND the torus (wrapSection) and is judged where it
 *  lands. Everything else is freedom — adjacency is legal (it is the
 *  hive), landing inside an enemy's reach is legal (it is warned, in
 *  words). `selfId` excludes the placer's own standing colony (a
 *  relocation never collides with itself). */
export function judgePlacement(
  size: WorldSize,
  colonies: readonly PlacedColony[],
  candidateIn: SectionRef,
  selfId?: string,
): PlacementVerdict {
  const candidate = wrapSection(candidateIn, size);
  const warnings: string[] = [];
  // The placer's own guns never warn the placer (a census-shaped list
  // may not carry the own flag — selfId is the authority).
  const others = selfId ? colonies.filter((c) => c.id !== selfId) : colonies;
  for (const t of trebuchetThreatsAt(others, candidate)) {
    warnings.push(
      `That ground stands inside ${t.colony.ownerName}'s Trebuchet reach — ` +
        `${Math.round(t.distanceM).toLocaleString()} m from their colony, under their 3-mile guns. ` +
        `The ground is still yours to take; their guns are the neighbourhood you choose.`,
    );
  }
  const holder = colonyAtSection(colonies, candidate);
  if (holder && holder.id !== selfId) {
    return {
      ok: false,
      error: `${holder.ownerName} already holds that section — one colony to a section. Pick ground that stands empty.`,
      warnings,
    };
  }
  return { ok: true, warnings };
}

/** Free-ground reading for a player choosing where to land: the first
 *  sections (scanning outward from `near`) that are UNOCCUPIED and at
 *  FULL Trebuchet clearance — the founding floor, listed. Stops at
 *  `limit`. Pure scan over the grid; worlds are ≤ 128×128, so the full
 *  scan is bounded and cheap. */
export function freeGroundNear(
  size: WorldSize,
  colonies: readonly PlacedColony[],
  near: SectionRef,
  limit = 8,
): SectionRef[] {
  const held = occupancyBySection(colonies);
  const out: SectionRef[] = [];
  const seen = new Set<string>();
  // The scan wraps (Nov 10 2026): clear ground ACROSS THE SEAM is
  // still near. Rings past half the world only revisit wrapped
  // addresses, so the scan stops there.
  const maxRing = Math.floor(size.side / 2);
  for (let ring = 0; ring <= maxRing && out.length < limit; ring++) {
    for (let dx = -ring; dx <= ring && out.length < limit; dx++) {
      for (let dy = -ring; dy <= ring && out.length < limit; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const s = wrapSection({ col: near.col + dx, row: near.row + dy }, size);
        const id = sectionId(s);
        if (seen.has(id)) continue;
        seen.add(id);
        if (held.has(id)) continue;
        if (!hasTrebuchetClearance(colonies, s)) continue;
        out.push(s);
      }
    }
  }
  return out;
}
