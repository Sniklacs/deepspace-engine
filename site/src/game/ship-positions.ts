// ============================================================================
// SHIP POSITIONS — the record the scan intel law reads (owner,
// Nov 21 2026):
//
//   "A scan of another ship gives PRESENCE-GRADE only — a contact,
//    rough bearing, rough distance band. Never exact coordinates,
//    never a headcount, never identity. A CLOAKED ship gives not
//    even the contact. Precise truth comes only at visual range —
//    eyes, not scanners."
//
// THE RECORD: one live entry per colony — the hull she is FLYING
// now, posted by her own session (frame, position in that frame,
// altitude), kept in the world's ship file (store.ts, the belt
// ledger's pattern). The record itself is exact — a ship's own
// truth always is — but NO READ of another colony's entry ever
// carries the exact truth out: presenceGradeFor (below) is the
// only foreign read, and it returns a bearing POINT and a distance
// BAND. The law lives in the read, not the display: a client
// cannot leak what it never receives.
//
// THE CLOAK IS JUDGED AT THE POST, server-side, from the colony's
// real fit records (modifiers.ts shipCloaked) — the client never
// asserts it, and a cloaked entry is filtered out of every foreign
// read before the wire: not even the contact.
//
// Frames: "planet" (the one stitched space), "belt" (belt-local
// coords, beltIndex names the field), "pocket" (the wormhole's
// other space — her ships read each other there, and only there).
// ============================================================================

import { bearingOf } from "./ground/sector-scan";

export type ShipFrame = "planet" | "belt" | "pocket";

export interface ShipPositionEntry {
  colonyId: string;
  frame: ShipFrame;
  /** The belt field's index when frame is "belt", else null. */
  beltIndex: number | null;
  /** Position in the entry's frame (planet frame / belt-local). */
  x: number;
  z: number;
  altitudeM: number;
  /** Server-judged at the post: her fitted cloak (modifiers.ts). */
  cloaked: boolean;
  updatedAt: number;
}

export interface WorldShipsFile {
  version: 1;
  ships: Record<string, ShipPositionEntry>;
}

export function emptyWorldShips(): WorldShipsFile {
  return { version: 1, ships: {} };
}

/** A position is a live truth for this long after its post
 *  (PENCIL): sessions post every few seconds while flying; a
 *  silence longer than this is a ship that landed, left, or died —
 *  her contact fades with her last word. */
export const SHIP_POSITION_TTL_MS = 30_000;

function saneNum(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function sanitizeEntry(colonyId: string, raw: unknown): ShipPositionEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const frame = o.frame === "belt" || o.frame === "pocket" ? o.frame : "planet";
  return {
    colonyId,
    frame,
    beltIndex: typeof o.beltIndex === "number" && Number.isFinite(o.beltIndex) ? Math.floor(o.beltIndex) : null,
    x: saneNum(o.x),
    z: saneNum(o.z),
    altitudeM: saneNum(o.altitudeM),
    cloaked: o.cloaked === true,
    updatedAt: saneNum(o.updatedAt),
  };
}

export function normalizeWorldShips(raw: Partial<WorldShipsFile> | null | undefined): WorldShipsFile {
  const out = emptyWorldShips();
  if (raw?.ships && typeof raw.ships === "object") {
    for (const [colonyId, e] of Object.entries(raw.ships)) {
      const s = sanitizeEntry(colonyId, e);
      if (s) out.ships[colonyId] = s;
    }
  }
  return out;
}

/** Drop entries whose last word is older than the TTL. Mutates
 *  and returns the file (the transact pattern's housekeeping). */
export function pruneShipPositions(file: WorldShipsFile, now: number): WorldShipsFile {
  for (const [id, e] of Object.entries(file.ships)) {
    if (now - e.updatedAt > SHIP_POSITION_TTL_MS) delete file.ships[id];
  }
  return file;
}

// ---- the presence-grade read (THE LAW) ----------------------------------------

/** Distance bands, metres (PENCILS): the rough truth a scan may
 *  tell about another hull. */
export const SHIP_BAND_CLOSE_M = 500;
export const SHIP_BAND_NEAR_M = 1500;

export type ShipDistanceBand = "close" | "near" | "far";

export function shipBandOf(distM: number): ShipDistanceBand {
  if (distM < SHIP_BAND_CLOSE_M) return "close";
  if (distM < SHIP_BAND_NEAR_M) return "near";
  return "far";
}

/** One foreign contact, presence-grade: a bearing POINT (the
 *  8-point compass — 45° of honest roughness) and a distance
 *  BAND. Nothing else exists in this shape: no coordinates, no
 *  name, no class, no colony. This is ALL the wire ever carries
 *  about another player's ship. */
export interface PresenceGrade {
  /** Compass index 0..7 (N, NE, E, …) — the plot places the
   *  contact at the point's centre angle. */
  bearingIdx: number;
  bearingPoint: string;
  band: ShipDistanceBand;
}

export interface PresenceReader {
  colonyId: string;
  frame: ShipFrame;
  beltIndex: number | null;
  x: number;
  z: number;
  rangeM: number;
}

const COMPASS_IDX: Record<string, number> = { N: 0, NE: 1, E: 2, SE: 3, S: 4, SW: 5, W: 6, NW: 7 };

/** THE FOREIGN READ: every live, uncloaked, foreign hull in the
 *  reader's frame and range, graded. Own hulls never appear (the
 *  reader's own reads are exact, elsewhere); a different frame —
 *  or a different belt — is a different sector and reads empty;
 *  the pocket reads only the pocket. Sorted nearest-band first,
 *  then bearing, so contact order is stable between reads. */
export function presenceGradeFor(
  file: WorldShipsFile,
  reader: PresenceReader,
  now: number,
): PresenceGrade[] {
  const out: { grade: PresenceGrade; dist: number }[] = [];
  for (const e of Object.values(file.ships)) {
    if (e.colonyId === reader.colonyId) continue;
    if (now - e.updatedAt > SHIP_POSITION_TTL_MS) continue;
    if (e.cloaked) continue; // THE LAW: not even the contact.
    if (e.frame !== reader.frame) continue;
    if (reader.frame === "belt" && e.beltIndex !== reader.beltIndex) continue;
    const dist = Math.hypot(e.x - reader.x, e.z - reader.z);
    if (dist > reader.rangeM) continue;
    const b = bearingOf(e.x - reader.x, e.z - reader.z);
    // A hull standing exactly on the reader has no bearing; she
    // is at visual range anyway — eyes, not scanners. Skip.
    if (!b) continue;
    out.push({
      dist,
      grade: {
        bearingIdx: COMPASS_IDX[b.point] ?? 0,
        bearingPoint: b.point,
        band: shipBandOf(dist),
      },
    });
  }
  out.sort((a, b2) => a.dist - b2.dist);
  return out.map((o) => o.grade);
}
