// ============================================================================
// RACE PICK + THE UNBOUND PAGE — the hub family's one data/logic home
// (owner-graded design, Nov 26 2026: "That's it" / "Yep").
//
// The graded mocks (~/workspace/unbound-hub/: build_hub3.py → the Unbound
// hub, build_pick.py → the pick hub, build_focus3.py → the details page)
// are the spec. This module carries everything the three surfaces share so
// the pick, the details and the in-play Unbound Page can never drift apart:
//
//   · the hub order and ring angles (mock geometry: RX 660 / RY 445 on a
//     1920×1560 canvas, stations at -90/-30/30/90/150/210 degrees)
//   · each race's lean (PENCILS — the owner's word, not yet struck final),
//     its one plain lines: what it IS, what it FEEDS your book, how it
//     FIGHTS, where it is WEAK, and the perk its trust supplies
//   · the five-axis pentagon WITH scores (the Draconians' row is the one
//     the owner graded on the details mock; the other five are pencils
//     derived from races.ts lore/mods until he strikes them)
//   · the trust-by-light law: state reads by LIGHT alone — bright + gold
//     where trust is given, ~0.6 where earning, 0.32 desaturated where
//     unmet (the mock's enhance numbers, carried verbatim)
//   · the live standing read for the Unbound Page: per-race Oracle favor
//     (her INFLUENCE), standing level, and the colony's contribution dent
//     (engine.contributionScore — explorations ×2 + deeds ×10 + codices
//     + research ×5, the game's own formula, never a second one)
//
// NO borders live here or in the surfaces: no frames, rings, plates, bars
// or outlines — grounds fade into the background and figures stand on them.
// ============================================================================

import type { GameState, RaceId } from "./types";
import { ORACLE_BY_ID, oracleLevel, oracleLevelTitle, type OracleId } from "./oracles";
import { contributionScore } from "./engine";

export const PENTAGON_AXES = [
  { key: "power", label: "POWER" },
  { key: "guard", label: "GUARD" },
  { key: "craft", label: "CRAFT" },
  { key: "build", label: "BUILD" },
  { key: "fleet", label: "FLEET" },
] as const;

export type PentagonAxis = (typeof PENTAGON_AXES)[number]["key"];
export type PentagonScores = Record<PentagonAxis, number>;

export interface RacePickInfo {
  race: RaceId;
  /** The lean word (pencil): Power · Craft · Presence · Guard · Building · Fleet. */
  lean: string;
  /** "{Lean} — {one plain line}" — the line the hub shows under the name. */
  leanLine: string;
  /** The pick hub's third line (graded pick mock). */
  hubLine: string;
  /** WHAT IT IS. */
  isLine: string;
  /** WHAT IT FEEDS YOUR BOOK. */
  feedsLine: string;
  /** HOW IT FIGHTS. */
  fightsLine: string;
  /** WHERE IT IS WEAK. */
  weakLine: string;
  /** The perk line trust supplies (Unbound Page, trusted state). */
  perkLine: string;
  pentagon: PentagonScores;
}

export const RACE_PICK: Record<RaceId, RacePickInfo> = {
  draconians: {
    race: "draconians",
    lean: "Power",
    leanLine: "Power — hits hardest",
    hubLine: "The first through every breach.",
    isLine: "A war race. Born armored, raised on ember and ash.",
    feedsLine: "Power — every troop you field hits harder.",
    fightsLine: "Breaks the line first, then feeds the breach. Siege walks with the band.",
    weakLine: "Slow industry. A long war starves it — win fast or not at all.",
    perkLine: "PERK: your blows land harder — the Maw stands behind every troop you field.",
    // The graded row (details mock v2, owner "Yep", Nov 26 2026).
    pentagon: { power: 95, guard: 70, craft: 45, build: 40, fleet: 30 },
  },
  grays: {
    race: "grays",
    lean: "Craft",
    leanLine: "Craft — builds what others cannot",
    hubLine: "Builds what others cannot.",
    isLine: "Cold, brilliant archivists who catalogued the old world — and saw the war coming.",
    feedsLine: "Craft — your workshops build what others cannot.",
    fightsLine: "Fights from the archive: knows your range, your reload, your fear — then unpicks you.",
    weakLine: "Physically fragile. Caught in the open, the archive burns.",
    perkLine: "PERK: your craft deepens — builds others cannot attempt open to you.",
    pentagon: { power: 35, guard: 40, craft: 95, build: 70, fleet: 55 },
  },
  watchers: {
    race: "watchers",
    lean: "Presence",
    leanLine: "Presence — sees everything first",
    hubLine: "Nothing moves unseen.",
    isLine: "The Fallen Teachers — they watched the old world, and taught it anyway.",
    feedsLine: "Presence — your sky watches back; nothing moves unseen.",
    fightsLine: "Sees the battle before it starts — strikes first, fades before the answer.",
    weakLine: "Every lesson costs corruption. Power borrowed is power owed.",
    perkLine: "PERK: your sky watches back — nothing moves unseen.",
    pentagon: { power: 50, guard: 45, craft: 90, build: 40, fleet: 35 },
  },
  nephilim: {
    race: "nephilim",
    lean: "Guard",
    leanLine: "Guard — holds any line",
    hubLine: "The line that does not break.",
    isLine: "Broken giants who win by standing. They fell, and did not stop holding.",
    feedsLine: "Guard — your lines hold longer under fire.",
    fightsLine: "Plants its feet and becomes the wall. Wins by never moving.",
    weakLine: "The slowest learners. What out-thinks them, out-lives them.",
    perkLine: "PERK: your line holds — troops under fire stand longer.",
    pentagon: { power: 85, guard: 95, craft: 30, build: 50, fleet: 25 },
  },
  anunnaki: {
    race: "anunnaki",
    lean: "Building",
    leanLine: "Building — raises wonders",
    hubLine: "Raises wonders from bare rock.",
    isLine: "The god-architects who built the first cities and the first machines.",
    feedsLine: "Building — your works rise faster and stand taller.",
    fightsLine: "Builds the fortress, then the army inside it. Slow to start, impossible to shift.",
    weakLine: "Pride. The bigger they grow, the blinder to the rot inside.",
    perkLine: "PERK: your building rises — wonders go up faster.",
    pentagon: { power: 60, guard: 55, craft: 65, build: 95, fleet: 45 },
  },
  ashtar: {
    race: "ashtar",
    lean: "Fleet",
    leanLine: "Fleet — rules the sky lanes",
    hubLine: "The sky lanes are theirs.",
    isLine: "Star-folk who came not to take the world, but to keep it from being taken.",
    feedsLine: "Fleet — your ships rule the sky lanes.",
    fightsLine: "Owns the sky. The fleet arrives whole, strikes from above, heals what it holds.",
    weakLine: "Built to hold and heal, not to take. An offense must be borrowed.",
    perkLine: "PERK: your fleet rules — the sky lanes answer to you.",
    pentagon: { power: 55, guard: 80, craft: 50, build: 45, fleet: 95 },
  },
};

/** Hub ring order + base angles (degrees, mock geometry: 0 = east, -90 = top). */
export const HUB_STATIONS: { race: RaceId; angle: number }[] = [
  { race: "watchers", angle: -90 },
  { race: "nephilim", angle: -30 },
  { race: "anunnaki", angle: 30 },
  { race: "ashtar", angle: 90 },
  { race: "grays", angle: 150 },
  { race: "draconians", angle: 210 },
];

/** The front of the hub — the bottom of the ring, nearest the viewer. */
export const HUB_FRONT_ANGLE = 90;

/** The troop band on the details page (graded details mock order). */
export const TROOP_BAND: { unit: string; label: string }[] = [
  { unit: "warden", label: "Warden" },
  { unit: "bulwark", label: "Bulwark" },
  { unit: "reaver", label: "Reaver" },
  { unit: "longeye", label: "Longeye" },
  { unit: "thunder", label: "Thunder" },
  { unit: "turret", label: "Turret" },
  { unit: "dropship", label: "Dropship" },
];

/** The 3D Warden models that exist today (details page touch-spin). */
export const RACE_WARDEN_MODELS: Partial<Record<RaceId, string>> = {
  draconians: "/art/troops/draconian-warden-holo.glb",
  nephilim: "/art/troops/nephilim-warden-holo.glb",
};

export function raceFigureSrc(race: RaceId | "unbound", unit = "warden"): string {
  return `/art/battle/units/${race}/${unit}-front.webp`;
}

export function raceCarpetSrc(race: RaceId | "unbound"): string {
  return `/art/hub/ground-${race}.webp`;
}

// ---------------------------------------------------------------------------
// Trust by light
// ---------------------------------------------------------------------------

export type HubTrust = "trusted" | "earning" | "unmet";

/** Favor at which an Oracle's standing becomes Trusted (oracles.ts level 3). */
export const TRUST_FAVOR = 60;

/**
 * The trust state of one race for one player. Trusted is the Oracle's own
 * word for it — standing level 3 (60 favor, oracles.ts ORACLE_LEVELS);
 * Dawn's gate is Trusted with each of the six.
 */
export function hubTrust(favor: number, met: boolean): HubTrust {
  if (oracleLevel(favor) >= 3) return "trusted";
  if (met || favor > 0) return "earning";
  return "unmet";
}

export interface TrustLight {
  /** Ground (carpet) brightness / saturation — the mock's ground enhance. */
  groundBright: number;
  groundSat: number;
  /** Figure brightness / saturation — the mock's figure enhance. */
  figBright: number;
  figSat: number;
  /** Trusted stations carry the gold glow. */
  goldGlow: boolean;
}

/** The mock's light table, verbatim (build_hub3.py). */
export const TRUST_LIGHT: Record<HubTrust, TrustLight> = {
  trusted: { groundBright: 0.85, groundSat: 1.0, figBright: 1.12, figSat: 1.05, goldGlow: true },
  earning: { groundBright: 0.6, groundSat: 0.95, figBright: 0.95, figSat: 1.0, goldGlow: false },
  unmet: { groundBright: 0.32, groundSat: 0.45, figBright: 0.5, figSat: 0.5, goldGlow: false },
};

/** The pick hub's light: every race stands available to choose (graded pick
 *  mock: grounds at 0.8, figures at 1.05), the Unbound center ghosted.
 *  NOTE: the carpet art is baked at 0.85 brightness, so the surfaces divide
 *  a light's groundBright by 0.85 to land on the mock's number exactly. */
export const PICK_LIGHT: TrustLight = {
  groundBright: 0.8,
  groundSat: 1.0,
  figBright: 1.05,
  figSat: 1.0,
  goldGlow: false,
};

export const UNBOUND_GOAL_LIGHT: TrustLight = {
  groundBright: 0.59,
  groundSat: 0.7,
  figBright: 0.72,
  figSat: 0.65,
  goldGlow: false,
};

// ---------------------------------------------------------------------------
// Rotation — the hub turns
// ---------------------------------------------------------------------------

function angDist(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/** Depth of a station at a ring angle: 1 at the front (bottom), 0 at the back. */
export function stationDepth(angleDeg: number): number {
  const rad = ((angleDeg - HUB_FRONT_ANGLE) * Math.PI) / 180;
  return (Math.cos(rad) + 1) / 2;
}

/** The race standing at the front of the hub for a given rotation. */
export function frontRace(rotationDeg: number): RaceId {
  let best: RaceId = HUB_STATIONS[0].race;
  let bestD = Infinity;
  for (const s of HUB_STATIONS) {
    const d = angDist(s.angle + rotationDeg, HUB_FRONT_ANGLE);
    if (d < bestD) {
      bestD = d;
      best = s.race;
    }
  }
  return best;
}

/** Rotation that brings a race to the front (shortest turn). */
export function rotationForRace(race: RaceId, current: number): number {
  const base = HUB_STATIONS.find((s) => s.race === race)!.angle;
  const target = HUB_FRONT_ANGLE - base;
  const cur = ((current % 360) + 360) % 360;
  const tgt = ((target % 360) + 360) % 360;
  let delta = tgt - cur;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return current + delta;
}

// ---------------------------------------------------------------------------
// The Unbound Page — live standing
// ---------------------------------------------------------------------------

export interface RaceStanding {
  race: RaceId;
  oracleId: OracleId;
  oracleName: string;
  met: boolean;
  /** Her influence — the favor she holds for this colony. */
  favor: number;
  level: number;
  levelTitle: string;
  trust: HubTrust;
  /** Favor still owed before her trust is given (0 once trusted). */
  favorToTrust: number;
}

export interface UnboundStanding {
  races: RaceStanding[];
  trustedCount: number;
  /** All six trusts given — the book is full. */
  allTrusted: boolean;
  /** The colony's contribution dent (engine.contributionScore). */
  contribution: number;
  /** Dawn's own standing (met only once the six are trusted). */
  dawn: { met: boolean; favor: number; levelTitle: string };
}

/** Read-only standing read — never mutates the state it is handed. */
export function unboundStanding(state: GameState): UnboundStanding {
  const book = (state as GameState & { oracles?: { oracles?: Record<string, { met?: boolean; favor?: number }> } }).oracles;
  const favorOf = (id: string): { met: boolean; favor: number } => {
    const f = book?.oracles?.[id];
    return { met: !!f?.met, favor: typeof f?.favor === "number" ? f.favor : 0 };
  };
  const races: RaceStanding[] = HUB_STATIONS.map(({ race }) => {
    const oracleId = race as OracleId;
    const { met, favor } = favorOf(oracleId);
    const level = oracleLevel(favor);
    return {
      race,
      oracleId,
      oracleName: ORACLE_BY_ID[oracleId].name,
      met,
      favor,
      level,
      levelTitle: oracleLevelTitle(level),
      trust: hubTrust(favor, met),
      favorToTrust: Math.max(0, TRUST_FAVOR - favor),
    };
  });
  const trustedCount = races.filter((r) => r.trust === "trusted").length;
  const dawnF = favorOf("unbound");
  return {
    races,
    trustedCount,
    allTrusted: trustedCount === 6,
    contribution: contributionScore(state),
    dawn: { met: dawnF.met, favor: dawnF.favor, levelTitle: oracleLevelTitle(oracleLevel(dawnF.favor)) },
  };
}
