// ============================================================================
// SECTOR SCAN — the mass/gravity read of the sector a ship stands in
// (space warfare foundation, owner Nov 20 2026: "a sector scan reads
// mass/gravity anomalies — anything giving off weight/mass/gravity
// shows; it also shows OTHER SHIPS, classified/distinguished").
//
// NO BUTTON LISTS (the owner's ruling, same night): the scan is a
// SPATIAL read — contacts stand where they stand in the sector, and
// the read of a contact is a tap away. (The "travel is never the
// scan's business" line of that first night was SUPERSEDED the
// same morning, Nov 21 2026: "make scan contacts flyable — retire
// the belt list." Every contact's read now carries FLY THERE, and
// the flight it starts is the game's real travel — the belt jump,
// the belt approach, the autopilot's road home. The plot is still
// the interface; there is still no list.)
//
// WHAT A CONTACT IS, honestly:
//   · ANOMALY — a mass the sector's own records carry. In a belt
//     that is the belt's rocks (space-belts.ts: deterministic system
//     geography, the same field for every pilot). A rock's mass
//     class is read off its yield body — the number the economy
//     already keeps. System contacts, never dressed as factions:
//     they take no stance colour, ever.
//   · SHIP — a hull a record places in the sector. v1's record is
//     the berth book (belt-ledger's visiting reads: the player's
//     own hulls flown in from his other worlds, standing at his
//     colony). NO record anywhere carries another player's live
//     ship position today, so the scan invents none — the model
//     carries a stance for the day such a record exists, and until
//     then an unknown stance reads NEUTRAL (the radar color law).
//
// Pure data + pure functions: the view gathers the frame's inputs
// (belt + lives + claims, or the berth book) and this module turns
// them into contacts and reads. Frames ride the game's own frames:
// the belt frame (space-belts) and the planet frame (planet-frame),
// +x east / +z north in both — one compass for every read.
// ============================================================================

import { BELT_RADIUS_M, rockRemaining, type RockLife, type SpaceBelt, type SpaceRock } from "../space-belts";
import { chorusHullOf, pocketDefenseFor } from "../chorus-ships";
import type { PresenceGrade } from "../ship-positions";
import type { BeltClaimRead } from "../belt-ledger";
import type { VisitingShipRead } from "../ship-jump";
import { SECTION_M } from "../world-grid";

/** A contact's stance — the RADAR COLOR LAW's factions, plus
 *  "system" for masses that belong to no faction (anomalies). */
export type ScanStanding = "system" | "mine" | "neutral" | "aligned" | "enemy";

export interface ScanLine {
  label: string;
  value: string;
}

export interface SectorContact {
  /** Stable id within the frame (rock id / ship id). */
  id: string;
  cls: "anomaly" | "ship" | "wormhole" | "wreck" | "chorus";
  /** Display name (the rock's designation / the hull's name). */
  name: string;
  /** The class line: mass class for an anomaly, ship class for a hull. */
  classLine: string;
  /** Position in the scan's frame (metres from the frame origin). */
  x: number;
  z: number;
  standing: ScanStanding;
  /** The contact's own read lines (CLASS/DIST/BEARING are the
   *  view's — they move with the reader; these stand still). */
  lines: ScanLine[];
  /** A field that RINGS the reader's world (an asteroid belt in
   *  the orbit read): it stands on the plot's rim, not at a point
   *  in the sector — the view reads its Dist as the orbit line
   *  and its Bearing as all around. */
  rim?: boolean;
  /** The belt this contact stands for, when it is one (the orbit
   *  read's belt fields): the view's FLY THERE flies her to its
   *  heart on the space approach (space-stitch — the crossing
   *  verb is retired; flying is just flying). */
  beltIndex?: number;
  /** A planet-frame point that stands in the ORBIT BAND (the
   *  wormhole's mouth when she stands in a belt, read from the
   *  planet frame): FLY THERE flies the space approach to it —
   *  the orbit-band cruise, no landing — not the ground road. */
  space?: boolean;
  /** A FOREIGN hull read presence-grade (the scan intel law):
   *  the contact's x/z are NOT her position — they are the plot
   *  placement of her bearing point × distance band around the
   *  reader. FLY THERE / JUMP THERE refuse her with the law's
   *  own line: presence is all a scanner ever gets. */
  presenceOnly?: boolean;
  /** A WRECK contact's world-record id (salvage build, Nov 22
   *  2026): the view's WORK IT door and manifest read key off it.
   *  Wrecks are not ships — the scan intel law governs ships only,
   *  so a wreck reads by name, in the open. */
  wreckId?: string;
}

/** The mass-class pencils (owner grades space numbers): a rock's
 *  mass class reads off its yield body — the economy's own measure
 *  of how much rock there is. Mining bodies run 900–3,500; Victor
 *  bodies 6,000–12,000, so the classes split the field honestly:
 *  the many light, the rich heavy, the Victors great. */
export const MASS_LIGHT_MAX = 1800;
export const MASS_HEAVY_MAX = 3600;

export function massClassOf(yieldTotal: number): "Light mass" | "Heavy mass" | "Great mass" {
  if (yieldTotal < MASS_LIGHT_MAX) return "Light mass";
  if (yieldTotal < MASS_HEAVY_MAX) return "Heavy mass";
  return "Great mass";
}

/** The belt sector's contacts: every rock in the field is a mass
 *  anomaly — that is what the scan IS in a belt. Lives price the
 *  LEFT line; claims name a Victor's holding. */
export function beltScanContacts(
  belt: SpaceBelt,
  lives: Readonly<Record<string, RockLife>> | null | undefined,
  claims: readonly BeltClaimRead[] | null | undefined,
): SectorContact[] {
  const claimOf = new Map((claims ?? []).map((c) => [c.rockId, c]));
  return belt.rocks.map((rock: SpaceRock) => {
    const lines: ScanLine[] = [
      { label: "Mass", value: `${Math.round(rock.yieldTotal).toLocaleString("en-US")} units of rock` },
      { label: "Yield", value: rock.yieldKind === "embers" ? "Ember-veined" : "Alloy metal" },
      { label: "Left", value: `${Math.floor(rockRemaining(rock, lives?.[rock.id])).toLocaleString("en-US")} units` },
    ];
    if (rock.kind === "victor") {
      const claim = claimOf.get(rock.id);
      lines.push({
        label: "Claim",
        value: !claim || !claim.holderId ? "Unclaimed — open water" : claim.yours ? "Held by your colony" : "Held by another colony",
      });
    }
    return {
      id: rock.id,
      cls: "anomaly",
      name: rock.name,
      classLine: `${massClassOf(rock.yieldTotal)} — ${rock.kind === "victor" ? "Victor rock" : "mining rock"}`,
      x: rock.x,
      z: rock.z,
      standing: "system",
      lines,
    };
  });
}

/** FOREIGN HULLS, PRESENCE-GRADE (the scan intel law, Nov 21
 *  2026): the server's read (ship-positions.ts presenceGradeFor)
 *  answers bearing points + distance bands and nothing else —
 *  this builder places each grade on the plot at its bearing
 *  point's centre angle and its band's radius (PENCIL fractions
 *  of the read's range: close a quarter out, near half, far near
 *  the rim). The contact carries no name but "Ship contact", no
 *  class but the law's own words, and the NEUTRAL stance of an
 *  unknown reader (the radar color law). Her true position is
 *  not in this shape because it was never on the wire. */
const BAND_PLOT_FRACTION: Record<PresenceGrade["band"], number> = {
  close: 0.25,
  near: 0.55,
  far: 0.85,
};

const BAND_WORDS: Record<PresenceGrade["band"], string> = {
  close: "Close — under 500 m",
  near: "Near — under 1.5 km",
  far: "Far — beyond 1.5 km",
};

export function foreignShipContacts(
  grades: readonly PresenceGrade[],
  cx: number,
  cz: number,
  rangeM: number,
): SectorContact[] {
  return grades.map((g, i) => {
    const rad = (g.bearingIdx * 45 * Math.PI) / 180;
    const d = rangeM * BAND_PLOT_FRACTION[g.band];
    return {
      id: `foreign-${i}`,
      cls: "ship",
      name: "Ship contact",
      classLine: "Ship — presence only",
      x: cx + Math.sin(rad) * d,
      z: cz + Math.cos(rad) * d,
      standing: "neutral",
      lines: [
        { label: "Bearing", value: g.bearingPoint },
        { label: "Dist", value: BAND_WORDS[g.band] },
      ],
      presenceOnly: true,
    };
  });
}

/** The planet sector's ship contacts: hulls the berth book places
 *  at the reader's colony — his own ships flown in from his other
 *  worlds (standing MINE: his account, his hulls). They stand at
 *  the colony's stand: the planet-frame origin when the frame is
 *  home-anchored, which is the only frame the ground flies. A
 *  future record carrying another commander's hull passes its
 *  stance in and reads by the color law; nothing here invents one. */
export function berthedShipContacts(
  visiting: readonly VisitingShipRead[] | null | undefined,
  stand: { x: number; z: number } = { x: 0, z: 0 },
  opts?: {
    /** The viewer owns these hulls (the standing v1 read). Any other
     *  viewer is an ENEMY reader for cloak purposes. */
    viewerIsOwner?: boolean;
    /** Ship ids carrying a fitted CLOAK (modifiers.ts, ship-only —
     *  Hans Nov 21 2026): a cloaked hull is ABSENT from an enemy
     *  reader's contacts. It is a radar absence, never an optical
     *  one — eyes on the hull still see her. The owner always reads
     *  his own hulls, cloaked or not. */
    cloakedShipIds?: ReadonlySet<string>;
  },
): SectorContact[] {
  const foreign = opts?.viewerIsOwner === false;
  const visible = (visiting ?? []).filter(
    (v) => !foreign || !(opts?.cloakedShipIds?.has(v.shipId) ?? false),
  );
  return visible.map((v) => ({
    id: `ship-${v.shipId}`,
    cls: "ship",
    name: v.name,
    classLine: `${v.shipClass} class hull`,
    x: stand.x,
    z: stand.z,
    standing: "mine",
    lines: [
      { label: "From", value: v.originWorldName },
      { label: "Berthed", value: new Date(v.arrivedAt).toISOString().slice(0, 10) },
    ],
  }));
}

/** The orbit read's belt fields (scan-flight, Nov 21 2026 — the
 *  ruling that made the scan the travel surface and retired the
 *  belt stand's jump list): in orbit the belts of this world
 *  stand in the scan as mass contacts in their own right — a
 *  belt IS the largest mass field in the system, and the scan's
 *  founding law is that anything giving off mass shows. A belt
 *  rings the whole world, so it has no point in the sector: it
 *  stands on the plot's RIM at a bearing by its index. Under the
 *  SPACE STITCH (Nov 21 2026, later the same day) the rim bearing
 *  is also the belt heart's true bearing in the planet frame —
 *  the plot's rim and the sky agree — and its FLY THERE is a
 *  real flight on the space approach, not a verb: the crossing
 *  timer is retired. Its mass class reads off the field's whole
 *  yield body — the economy's own measure, as ever. */
export const BELT_RIM_FRACTION = 0.92;

export function orbitBeltContacts(
  belts: readonly SpaceBelt[],
  cx: number,
  cz: number,
  rangeM: number,
): SectorContact[] {
  return belts.map((belt) => {
    const mining = belt.rocks.filter((r) => r.kind === "mining").length;
    const victors = belt.rocks.filter((r) => r.kind === "victor").length;
    const body = belt.rocks.reduce((sum, r) => sum + r.yieldTotal, 0);
    const rad = ((belt.index * 120) * Math.PI) / 180;
    const rim = rangeM * BELT_RIM_FRACTION;
    return {
      id: `belt-${belt.id}`,
      cls: "anomaly" as const,
      name: belt.name,
      classLine: `${massClassOf(body)} — asteroid belt`,
      x: cx + Math.sin(rad) * rim,
      z: cz + Math.cos(rad) * rim,
      standing: "system" as const,
      lines: [
        { label: "Field", value: `${mining} mining rocks · ${victors} Victor rocks` },
        { label: "Band", value: "Orbit — fly the bearing, straight in" },
      ],
      rim: true,
      beltIndex: belt.index,
    };
  });
}

/** THE WORMHOLE (owner, Nov 21 2026): the one contact that is
 *  NOT a mass — she is the negative anomaly, the signature that
 *  pushes instead of pulling, and the gravimetric scan is the
 *  ONLY instrument that ever shows her (never radar, never the
 *  star map). Her read obeys the owner's no-numbers law: her
 *  class (a spawn-scale hint) and the tell — never how much of
 *  her is left, never how long she has. The view places this
 *  contact in whichever frame her mouth stands in (her belt,
 *  the planet frame, or the pocket from inside). */
/** WRECK CONTACTS (salvage build, Nov 22 2026): a scuttled ship
 *  stands in the sector read as a NAMED wreck contact — she is a
 *  world object, not a ship, so the scan intel law does not veil
 *  her: her name, her class, and how much of her still stands are
 *  the read. Frame-matched like every contact (belt wrecks carry
 *  their belt's index; pocket wrecks stand in the pocket frame,
 *  which the belt read serves under frame "pocket"). */
export function wreckScanContacts(
  wrecks: readonly import("../salvage").WreckRecord[],
  frame: "planet" | "belt" | "pocket",
  beltIndex?: number | null,
): SectorContact[] {
  const out: SectorContact[] = [];
  for (const w of wrecks) {
    if (w.frame !== frame) continue;
    if (frame === "belt" && beltIndex != null && w.beltIndex !== beltIndex) continue;
    out.push({
      id: `wreck-${w.id}`,
      cls: "wreck",
      name: `Wreck — ${w.shipName}`,
      classLine: w.chorus ? `Chorus wreck · ${w.cls}` : `${w.cls} wreck`,
      x: w.x,
      z: w.z,
      standing: "system",
      wreckId: w.id,
      lines: [
        { label: "Salvage", value: `${w.items.length} piece${w.items.length === 1 ? "" : "s"} stand` },
        { label: "Lost", value: `${w.destroyedCount} destroyed in the fall` },
      ],
    });
  }
  return out;
}

/** CHORUS CONTACTS (ships-program wave 1, Nov 22 2026): the pocket's
 *  defense stands as BODIES — named Chorus hulls on the pocket's own
 *  scan (chorus-ships.ts pocketDefenseFor). They are world objects,
 *  not player ships: the scan intel law governs scans of PLAYER
 *  hulls, so a Chorus guard reads by name and grade, in the open —
 *  the same law the wreck contacts stand on. Standing "enemy" (the
 *  radar color law: enemies red). No door rides a Chorus contact in
 *  this build — there is no space combat to open one with; the read
 *  is the warning: the riches are guarded, and here is the guard. */
export function chorusScanContacts(worldId: string): SectorContact[] {
  return pocketDefenseFor(worldId).map((s, i) => {
    const hull = chorusHullOf(s.hullId);
    return {
      id: `chorus-${s.hullId}-${i}`,
      cls: "chorus" as const,
      name: s.name,
      classLine: `Chorus · ${hull.name}`,
      x: s.x,
      z: s.z,
      standing: "enemy" as const,
      lines: [
        { label: "Grade", value: hull.line },
        { label: "Crew", value: "None — grown, not built" },
        { label: "Retreat", value: "Never" },
      ],
    };
  });
}

export function wormholeContact(cls: "Light" | "Heavy" | "Great", x: number, z: number): SectorContact {
  return {
    id: "wormhole",
    cls: "wormhole",
    name: "Wormhole",
    classLine: `${cls} wormhole`,
    x,
    z,
    standing: "system",
    lines: [{ label: "Signature", value: "Negative mass — she pushes" }],
  };
}

/** The planet-frame sector read's plot radius: the ship's section
 *  plus its ring of neighbours — 3 sections across, the stitch's
 *  own stream ring. */
export const PLANET_SCAN_RANGE_M = SECTION_M * 1.5;

/** The belt sector read's plot radius: the field's working radius. */
export const BELT_SCAN_RANGE_M = BELT_RADIUS_M;

/** THE GRAVIMETRIC REACH TABLE (owner, Nov 21 2026): the sector
 *  scan is a TRAINED instrument — Gravimetric Training
 *  (research.ts) opens it at level 1 and every level buys a
 *  little more distance. This table is the single source: the
 *  scan's mirror and the Lab's NOW → NEXT read it, nobody else
 *  keeps a copy. Indexed by level 0..5 (0 = no scan at all; the
 *  row stands so the Lab can read "now" at level 0 honestly).
 *  The top rung is the reach the scan shipped with — the whole
 *  belt, a section and a half — so mastery loses nothing.
 *  PENCIL increments — the owner's pen settles them. */
export const SCAN_RANGE_TABLE: { belt: readonly number[]; planet: readonly number[] } = {
  belt: [0, 900, 1_400, 1_900, 2_300, BELT_SCAN_RANGE_M],
  planet: [0, 800, 1_200, 1_600, 2_000, PLANET_SCAN_RANGE_M],
};

/** The scan's reach in a frame at a Gravimetric level. */
export function scanRangeFor(frame: "belt" | "planet", level: number): number {
  const table = SCAN_RANGE_TABLE[frame];
  const lv = Math.max(0, Math.min(table.length - 1, Math.floor(level) || 0));
  return table[lv];
}

/** Distance from the reader to a contact, metres. */
export function contactDistance(cx: number, cz: number, c: SectorContact): number {
  return Math.hypot(c.x - cx, c.z - cz);
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

/** Bearing from the reader to a point, the planet frame's compass
 *  (+x east, +z north): degrees clockwise from north + the point
 *  of the compass. A contact dead on the reader reads "—". */
export function bearingOf(dx: number, dz: number): { deg: number; point: string } | null {
  if (Math.hypot(dx, dz) < 0.5) return null;
  const deg = ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360;
  const point = COMPASS[Math.round(deg / 45) % 8];
  return { deg: Math.round(deg), point };
}

/** A distance as the read speaks it: metres under a kilometre,
 *  kilometres over — one fact, short line (the ledger law). */
export function distanceLine(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(2)} km`;
}

/** Contacts inside the read's range of the reader, nearest first —
 *  the plot clips to its glass the same way. */
export function contactsInRange(
  contacts: readonly SectorContact[],
  cx: number,
  cz: number,
  rangeM: number,
): SectorContact[] {
  return contacts
    .filter((c) => contactDistance(cx, cz, c) <= rangeM)
    .sort((a, b) => contactDistance(cx, cz, a) - contactDistance(cx, cz, b));
}
