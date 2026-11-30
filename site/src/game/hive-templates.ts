// hive-templates.ts — HIVE TEMPLATES (Wave 5 — World + Hives,
// owner-approved answers Q2/Q4/Q5/Q6/Q8/Q9/Q10, Nov 9 2026).
//
// THE LAW THIS MODULE CARRIES:
//   · Q5 — officers STAMP a template; a template is ADVICE ONLY.
//     Nothing here moves, reserves, or refuses a placement. Q1 (free
//     roam) outranks every template, forever. There is deliberately
//     NO write path from this module to any colony's position — the
//     stamp lives on the alliance record; the reads are pure.
//   · Q2A — diagonals count: ring membership and slot geometry use
//     Chebyshev distance (world-grid.sectionRingDistance). A diagonal
//     neighbour is IN the ring (2,276 m < the Thresher's 2,414 m).
//   · Q4B — Hive City flies the TWIN-CORE standard.
//   · Q6B — the INNER job's anti-air slot stands a third Chaingun
//     until air matters (one flag in the data flips it back to Flak).
//   · Q8B — a member's SUB-COLONY can fill that member's slot: the
//     slot model reads colonies and sub-colonies alike.
//   · Q9A — no hive bonus beyond geometry. This module computes who
//     covers whom; it grants nothing.
//   · Q10A — templates scale to each MEMBER's Defense Systems level:
//     a job's loadout filters to the kinds that member can build, in
//     slot-priority order (the formations sheet's Appendix C pattern).
//
// The formations themselves are the sheet's (formations-sheet.md,
// Nov 7 2026): The Block, The Ring, The Bastion, Hive City, Loose Ring.
// Ranges are TRUE (world-grid.NEIGHBOUR_REACH_M): only Trebuchet /
// Thunder / Thresher bear on a neighbour's centre; the field turrets
// (EMP 250 m, Gravitron 300 m, Aegis 300 m) never cross a border, so
// no template pretends they do.
//
// Pure data + pure functions. No UI, no clock, no I/O.

import {
  memberRole,
  touchAlliance,
  type Alliance,
} from "./war/alliances";
import { turretKindUnlocked } from "./defense-systems";
import {
  sectionRingDistance,
  type SectionRef,
} from "./world-grid";

// ---------------------------------------------------------------------------
// Jobs — what a slot DOES. Each job's loadout is slot-priority ordered:
// Q10A scaling keeps the EARLIEST slots a member can build.
// ---------------------------------------------------------------------------

export type HiveJobId = "OUTER" | "INNER" | "CORE" | "RESERVE" | "OUTRIDER";

export interface HiveJob {
  id: HiveJobId;
  /** Player-facing name. */
  name: string;
  /** The job in one line — what the member is FOR. */
  duty: string;
  /** Full-strength loadout, in slot-priority order (owner's sheet). */
  loadout: readonly string[];
}

/** Q6B: until air targets matter, the anti-air slot of the INNER job
 *  stands a THIRD CHAINGUN (a gun that exists and shoots today). When
 *  air matters, flip this one flag and the Flak stands there again. */
export const AIR_MATTERS = false;

export const HIVE_JOBS: Readonly<Record<HiveJobId, HiveJob>> = {
  OUTER: {
    id: "OUTER",
    name: "Rampart",
    duty: "The neighbours' Threshers bear on this colony's centre — the Thresher answers, the Chaingun shreds what closes, the Longeye calls the shots.",
    loadout: ["rocket-turret", "chaingun", "longeye-post"],
  },
  INNER: {
    id: "INNER",
    name: "Hearthguard",
    duty: "The ring's guns bear on this colony, never the reverse — so it fields the home guns: shredders and lances for the breakthrough, the air slot for what flies.",
    // Slot 3 is the ANTI-AIR slot. Q6B: a third Chaingun stands in it
    // while AIR_MATTERS is false; the Flak returns when air matters.
    loadout: AIR_MATTERS
      ? ["chaingun", "plasma-lance", "flak-turret"]
      : ["chaingun", "plasma-lance", "chaingun"],
  },
  CORE: {
    id: "CORE",
    name: "Heart",
    duty: "Every neighbour's long guns bear on the core and none of its own reach out — the core is the anvil: maximum home defense, the field turrets at last on ground where they work.",
    loadout: ["emp-turret", "graviton-turret", "aegis-interceptor"],
  },
  RESERVE: {
    id: "RESERVE",
    name: "Reserve",
    duty: "The swing slot (Hive City): a second Rampart in waiting — when a rampart colony falls or goes dark, the reserve steps into its ground and its job.",
    loadout: ["rocket-turret", "chaingun", "longeye-post"],
  },
  OUTRIDER: {
    id: "OUTRIDER",
    name: "Outrider",
    duty: "The Block's eyes (and any formation's volunteer): stands a full ring out, unwatched by the hive's guns and watching everything — early warning is the whole job.",
    loadout: ["longeye-post", "chaingun", "rocket-turret"],
  },
};

/** A job's loadout AS A MEMBER OF A GIVEN LEVEL fields it (Q10A):
 *  the kinds their Defense Systems level unlocks, in slot-priority
 *  order. An L2 Rampart fields Thresher + Chaingun + Longeye (all
 *  unlocked by L2); an L1 Rampart fields the Chaingun alone, and the
 *  read NAMES the gap instead of pretending otherwise. */
export function jobLoadoutForLevel(job: HiveJob, level: number): string[] {
  return job.loadout.filter((kind) => turretKindUnlocked(kind, level));
}

/** The kinds of a job's full loadout a member CANNOT yet field — the
 *  honest gap list the template read shows beside their slot. */
export function jobLoadoutGap(job: HiveJob, level: number): string[] {
  return job.loadout.filter((kind) => !turretKindUnlocked(kind, level));
}

// ---------------------------------------------------------------------------
// Formations — role grids over section offsets from the anchor (the
// anchor is the formation's own 0,0 — where the core/first core
// stands). Rotations apply quarter-turns to these offsets.
// ---------------------------------------------------------------------------

export interface HiveSlot {
  /** Offset from the anchor, in sections (pre-rotation). */
  dx: number;
  dy: number;
  job: HiveJobId;
}

export interface HiveFormation {
  id: string;
  name: string;
  /** Member band the formation is designed for. */
  minMembers: number;
  maxMembers: number;
  /** Sections between neighbouring colonies (1 = adjacent sections;
   *  the Loose Ring stands 2 apart — inside Thresher cover of the
   *  ring's centre ground, never of each other: the honest price). */
  spacing: number;
  /** One line of doctrine. */
  doctrine: string;
  slots: readonly HiveSlot[];
  /** Hand count at which the formation flies SHORT (the Bastion's
   *  11–14 band) — named on the read, never hidden. */
  shortBelow?: number;
}

function gridSlots(
  width: number,
  height: number,
  jobAt: (dx: number, dy: number) => HiveJobId,
  spacing = 1,
): HiveSlot[] {
  const out: HiveSlot[] = [];
  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      out.push({ dx: dx * spacing, dy: dy * spacing, job: jobAt(dx, dy) });
    }
  }
  return out;
}

const isEdge = (dx: number, dy: number, w: number, h: number) =>
  dx === 0 || dy === 0 || dx === w - 1 || dy === h - 1;

export const HIVE_FORMATIONS: readonly HiveFormation[] = [
  {
    id: "block",
    name: "The Block",
    minMembers: 3,
    maxMembers: 5,
    spacing: 1,
    doctrine:
      "Four colonies on a 2×2, every one a Rampart — the smallest thing that is already a hive: every centre covered by three Threshers. The fifth stands Outrider, a full ring out.",
    slots: [
      ...gridSlots(2, 2, () => "OUTER"),
      { dx: -1, dy: -1, job: "OUTRIDER" },
    ],
  },
  {
    id: "ring",
    name: "The Ring",
    minMembers: 6,
    maxMembers: 10,
    spacing: 1,
    doctrine:
      "Eight Ramparts around one Heart. The first design with a true inside: the core fields the field turrets on the only ground where they work — its own.",
    slots: gridSlots(3, 3, (dx, dy) => (dx === 1 && dy === 1 ? "CORE" : "OUTER")),
  },
  {
    id: "bastion",
    name: "The Bastion",
    minMembers: 11,
    maxMembers: 20,
    shortBelow: 15,
    spacing: 1,
    doctrine:
      "A 4×4 with TWIN CORES (the Q8 pair): twelve Ramparts, two Hearthguards, two Hearts standing diagonal — kill one heart and the hive still has one. Below 15 hands it flies short: corners first, an inner slot stands empty before a core does.",
    slots: gridSlots(4, 4, (dx, dy) => {
      if ((dx === 1 && dy === 1) || (dx === 2 && dy === 2)) return "CORE";
      if ((dx === 1 && dy === 2) || (dx === 2 && dy === 1)) return "INNER";
      return "OUTER";
    }),
  },
  {
    id: "hive-city",
    name: "Hive City",
    minMembers: 20,
    maxMembers: Number.MAX_SAFE_INTEGER,
    spacing: 1,
    doctrine:
      "The 5×5 twin-core city (Q4B — the bigger standard): sixteen Ramparts, five Hearthguards, two Reserves, two Hearts. A city is a place, and places get attacked like places — it is built like one.",
    slots: gridSlots(5, 5, (dx, dy) => {
      if ((dx === 1 && dy === 1) || (dx === 3 && dy === 3)) return "CORE";
      if ((dx === 2 && dy === 1) || (dx === 1 && dy === 2)) return "RESERVE";
      if (isEdge(dx, dy, 5, 5)) return "OUTER";
      return "INNER";
    }),
  },
  {
    id: "loose-ring",
    name: "The Loose Ring",
    minMembers: 6,
    maxMembers: 10,
    spacing: 2,
    doctrine:
      "The Ring at two-section spacing, for bands that want elbow room: the ring's Threshers still bear on the centre ground, but no colony covers another's centre — the honest price of space, named on the tin.",
    slots: gridSlots(3, 3, (dx, dy) => (dx === 1 && dy === 1 ? "CORE" : "OUTER"), 2),
  },
];

export function formationById(id: string): HiveFormation | null {
  return HIVE_FORMATIONS.find((f) => f.id === id) ?? null;
}

/** The formation a headcount calls for (the sheet's ladder). Above
 *  Hive City's band the city simply takes more ground around itself. */
export function formationForHeadcount(n: number): HiveFormation {
  if (n <= 5) return HIVE_FORMATIONS[0];
  if (n <= 10) return HIVE_FORMATIONS[1];
  if (n <= 20) return HIVE_FORMATIONS[2];
  return HIVE_FORMATIONS[3];
}

/** Rotate a slot offset by quarter-turns clockwise. */
export function rotateOffset(dx: number, dy: number, rotation: number): { dx: number; dy: number } {
  const r = ((rotation % 4) + 4) % 4;
  if (r === 0) return { dx, dy };
  if (r === 1) return { dx: -dy, dy: dx };
  if (r === 2) return { dx: -dx, dy: -dy };
  return { dx: dy, dy: -dx };
}

/** The formation's slots as absolute sections, anchor + rotation
 *  applied. The anchor is the formation's 0,0 (the Ring's NW rampart;
 *  the core stands at +1,+1 from it). */
export function formationSections(
  formation: HiveFormation,
  anchor: SectionRef,
  rotation = 0,
): { section: SectionRef; job: HiveJobId }[] {
  return formation.slots.map((s) => {
    const r = rotateOffset(s.dx, s.dy, rotation);
    return { section: { col: anchor.col + r.dx, row: anchor.row + r.dy }, job: s.job };
  });
}

// ---------------------------------------------------------------------------
// THE STAMP (Q5) — leader/officers write advice onto the alliance
// record. Members are refused IN WORDS. Clearing is a stamp of null.
// ---------------------------------------------------------------------------

export interface HiveStampInput {
  formationId: string;
  anchor: SectionRef;
  rotation?: number;
}

export function stampHiveTemplate(
  alliance: Alliance,
  byColonyId: string,
  stamp: HiveStampInput | null,
  now: number,
): { ok: boolean; error?: string } {
  const role = memberRole(alliance, byColonyId);
  if (role !== "leader" && role !== "officer") {
    return {
      ok: false,
      error: "Only the leader and officers stamp the hive template — a template is the band's shared advice, not one member's say-so.",
    };
  }
  if (stamp === null) {
    alliance.hiveStamp = null;
    touchAlliance(alliance);
    return { ok: true };
  }
  const formation = formationById(stamp.formationId);
  if (!formation) return { ok: false, error: "No such formation in the book." };
  alliance.hiveStamp = {
    formationId: formation.id,
    anchorCol: Math.floor(stamp.anchor.col),
    anchorRow: Math.floor(stamp.anchor.row),
    rotation: ((Math.floor(stamp.rotation ?? 0) % 4) + 4) % 4,
    stampedBy: byColonyId,
    stampedAt: now,
  };
  touchAlliance(alliance);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// THE HIVE READ — who stands where the geometry wants, and what each
// member's slot asks of them. Pure read over (stamp, standings).
// A standing = a colony (or sub-colony, Q8B) on a section, with its
// owner's id and Defense Systems level.
// ---------------------------------------------------------------------------

export interface HiveStanding {
  colonyId: string;
  ownerName: string;
  section: SectionRef;
  /** The standing member's Defense Systems level (Q10A scaling) —
   *  a PUBLIC read (census.ts: defenses are public, and the level
   *  gates the defenses). null = this reader has NO public read of
   *  the level (never scouted, or the member stands on another
   *  world): the read then says levelUnknown and scales NOTHING for
   *  them — an honest blank, never a guessed number. */
  defenseLevel: number | null;
  /** True when this standing is a SUB-COLONY standing in for its
   *  owner's slot (Q8B). */
  isSubColony?: boolean;
}

export interface HiveSlotRead {
  section: SectionRef;
  job: HiveJobId;
  jobName: string;
  /** The standing on this slot's section, or null — an EMPTY slot is
   *  an invitation, never a claim on anyone's ground (Q1/Q5). */
  standing: HiveStanding | null;
}

export interface HiveMemberRead {
  colonyId: string;
  ownerName: string;
  /** The slot this member's standing fills, or null when they stand
   *  outside the stamped geometry (free roam — legal, named). */
  slot: HiveSlotRead | null;
  /** Their job's loadout at THEIR level (Q10A). Empty when the
   *  level is unknown — nothing is scaled on a guess. */
  loadout: string[];
  /** Kinds their job wants that their level can't field yet.
   *  Empty when the level is unknown (a gap list computed from a
   *  guessed level would be a lie in both directions). */
  loadoutGap: string[];
  /** True when this member's Defense Systems level is not a public
   *  read for the reader (defenseLevel null). Surfaces name it in
   *  words instead of showing a scaled loadout. */
  levelUnknown: boolean;
  /** Ring distance from their standing to the anchor's core ground —
   *  the adjacency read (diagonals count, Q2A). */
  ringFromAnchor: number;
}

export interface HiveRead {
  formation: HiveFormation;
  /** True when the band flies the formation short-handed. */
  shortHanded: boolean;
  slots: HiveSlotRead[];
  members: HiveMemberRead[];
  /** Members standing outside the geometry entirely. */
  outside: HiveMemberRead[];
}

/** Build the read for an alliance's stamp against the standings the
 *  caller knows (the reader's own census/map truth). Returns null
 *  when no template is stamped — no stamp, no advice, no read. */
export function hiveReadFor(
  alliance: Alliance,
  standings: readonly HiveStanding[],
): HiveRead | null {
  const stamp = alliance.hiveStamp;
  if (!stamp) return null;
  const formation = formationById(stamp.formationId);
  if (!formation) return null;
  const anchor: SectionRef = { col: stamp.anchorCol, row: stamp.anchorRow };
  const slotSections = formationSections(formation, anchor, stamp.rotation);
  const bySection = new Map<string, HiveStanding>();
  for (const s of standings) {
    const key = `${s.section.col}x${s.section.row}`;
    if (!bySection.has(key)) bySection.set(key, s);
  }
  const slots: HiveSlotRead[] = slotSections.map(({ section, job }) => ({
    section,
    job,
    jobName: HIVE_JOBS[job].name,
    standing: bySection.get(`${section.col}x${section.row}`) ?? null,
  }));
  const slotBySection = new Map(slots.map((s) => [`${s.section.col}x${s.section.row}`, s]));
  const members: HiveMemberRead[] = [];
  const outside: HiveMemberRead[] = [];
  for (const st of standings) {
    const slot = slotBySection.get(`${st.section.col}x${st.section.row}`) ?? null;
    const job = slot ? HIVE_JOBS[slot.job] : null;
    const read: HiveMemberRead = {
      colonyId: st.colonyId,
      ownerName: st.ownerName,
      slot,
      loadout: job && st.defenseLevel !== null ? jobLoadoutForLevel(job, st.defenseLevel) : [],
      loadoutGap: job && st.defenseLevel !== null ? jobLoadoutGap(job, st.defenseLevel) : [],
      levelUnknown: st.defenseLevel === null,
      ringFromAnchor: sectionRingDistance(st.section, anchor),
    };
    if (slot) members.push(read);
    else outside.push(read);
  }
  return {
    formation,
    shortHanded: (formation.shortBelow ?? formation.minMembers) > standings.length,
    slots,
    members,
    outside,
  };
}
