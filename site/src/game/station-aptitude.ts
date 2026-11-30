// ============================================================================
// STATION APTITUDE — THE APTITUDE LAW (owner, Nov 9 2026 ~20:47 EST):
// "We are paying attention to what their skills are, what their talents
// are as heroes themselves. So if they're actually talented and skilled
// in that area that they're placed in, they excel and have better
// percentages than any other that's not so skilled in that area. To
// begin with."
//
// THE LAW: a station's percentages pay BETTER for a hero whose own
// talents match the station than for a hero without the gift in that
// area — from the beginning, before seasoning. Aptitude is a
// multiplier ON TOP of a line level's percentages: talented > 1.00,
// untalented = exactly 1.00. Talent is a BONUS, never a penalty: no
// hero's bend ever falls below his line's plain numbers for want of
// a gift. (Amendment, Nov 9 2026 ~20:49 EST: aptitude rides EVERY
// station percentage, the L10 buggy speed rung included — the rung
// stands at exactly ×1.25 for an untalented engineer, and a talented
// engineer's aptitude multiplies on top.)
//
// ONE READ: stationAptitude() below is the only aptitude read in the
// game. The pilot line's seat multipliers, the engineer's seat ladder
// (mech-skills.ts), and the logistics bends (logistics-skills.ts) all
// consume it; nobody re-derives talent at a call site.
//
// THE TALENT SOURCES (the hero truth that already exists — nothing
// invented):
//   · HeroAttributes {power, guard, craft, presence} — the hero's
//     LIVE attributes (hero-xp's HeroUnit record on the colony).
//   · HeroSkill records (heroes-data's HERO_DEFS): published skills
//     keyed by battle action (march / capture / escort / haul /
//     shield / purify / defense), each carrying values.strength.
//   · The Leader record (types.ts): specialty (tactician /
//     horticulturist / economist / engineer / logistician) and the
//     leader attributes {research, economy, combat, engineering}.
//
// THE PER-STATION MAPPING (chosen here, defended in the crew
// checkpoint from the data above):
//   · engineer ← craft + the Leader engineering attribute + the
//     engineer SPECIALTY (a trade is a gift outright — the same fact
//     the mech gate's path 1 already stands on).
//   · gunner ← power + offensive (march-action) skill strength + the
//     Leader combat attribute + the tactician specialty.
//   · logistics ← presence + craft (half weight) + haul-action skill
//     strength (hauling IS logistics in the deed catalog — "The
//     Supplier") + the logistician specialty.
//   · pilot ← craft + escort-action skill strength. THE THIN SEAT,
//     named honestly: no flight attribute, flight specialty, or
//     flight-action skill exists in today's hero data — escort is
//     the closest true read (moving with and covering a charge in
//     transit) and craft is the machine-affinity attribute. No
//     Leader term maps to pilot at all; none is invented.
//
// EVERY NUMBER HERE IS PENCIL — one table, the owner's pen settles
// the true weights.
// ============================================================================

import { HERO_DEFS } from "./heroes-data";

/** The four command-ship / machine stations aptitude speaks for. */
export type StationId = "pilot" | "engineer" | "gunner" | "logistics";
export const STATION_IDS: readonly StationId[] = ["pilot", "engineer", "gunner", "logistics"];

/** The most a gift can add to a station percentage (PENCIL): a
 *  maximally gifted hero's percentages pay ×1.25 over the plain
 *  line numbers. */
export const APTITUDE_MAX_BONUS = 0.25;
/** A talent score at or above this reads FULLY gifted (PENCIL). */
export const APTITUDE_SCORE_FULL = 12;
/** talent01 at or above this earns the surface's "gifted" mark
 *  (PENCIL) — the word the seating surface shows. */
export const APTITUDE_GIFTED_AT = 0.5;
/** A matching trade specialty is a gift outright (PENCIL points —
 *  the engineer/logistician term in the mapping). */
export const APTITUDE_SPECIALTY_POINTS = 6;
/** The tactician's smaller term on the gunner's seat (PENCIL). */
export const APTITUDE_TACTICIAN_POINTS = 4;
/** One point of published skill strength (0.15 order) is worth this
 *  many score points (PENCIL) — a full published skill ≈ 3 points. */
export const APTITUDE_SKILL_POINT_VALUE = 20;

/** The holder shape — a colony state (or any record) carrying the
 *  hero truth. Structural on purpose: this module never imports
 *  GameState. */
export interface AptitudeHolder {
  leaders?: {
    id: string;
    specialty?: string | null;
    attributes?: { research?: number; economy?: number; combat?: number; engineering?: number };
  }[];
  earnedHeroes?: {
    id: string;
    attributes?: { power?: number; guard?: number; craft?: number; presence?: number };
  }[];
}

export interface StationAptitude {
  station: StationId;
  /** The raw talent score the mapping produced. */
  score: number;
  /** 0..1 — the score against APTITUDE_SCORE_FULL. */
  talent01: number;
  /** The multiplier: 1.00 (no gift) .. 1 + APTITUDE_MAX_BONUS. */
  mul: number;
  /** The surface's mark: this hero is gifted for this seat. */
  gifted: boolean;
  /** What fed the score, in plain words (the read explains itself —
   *  the checkpoint and any future surface can show its work). */
  sources: string[];
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
const num = (v: number | undefined): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, v) : 0);

/** Published skill strength summed over one action family, read off
 *  the hero's HERO_DEFS record (the defs are the skills' home; a
 *  hero with no def record has no published skills to read). The
 *  haul family publishes its size as SCORING (the Supplier's own
 *  numbers), so haul reads strength + scoring; the war families
 *  publish strength. */
function skillStrength(heroId: string, actions: readonly string[]): number {
  const def = HERO_DEFS.find((h) => h.id === heroId);
  if (!def) return 0;
  let sum = 0;
  for (const s of def.skills) {
    if (!actions.includes(s.action)) continue;
    sum += num(s.values?.strength);
    if (s.action === "haul") sum += num(s.values?.scoring);
  }
  return sum;
}

/** THE ONE APTITUDE READ. Pure over the holder: the same hero, the
 *  same seat, the same answer everywhere it is asked. A hero the
 *  colony does not hold reads the plain 1.00 — absence is not a
 *  penalty, it is simply no gift on record. */
export function stationAptitude(
  holder: AptitudeHolder | null | undefined,
  heroId: string,
  station: StationId,
): StationAptitude {
  const sources: string[] = [];
  let score = 0;
  if (holder && heroId) {
    const unit = (holder.earnedHeroes ?? []).find((h) => h.id === heroId);
    const attrs = unit?.attributes;
    const leader = (holder.leaders ?? []).find((l) => l.id === heroId);
    const lattrs = leader?.attributes;
    const add = (points: number, label: string) => {
      if (points > 0) {
        score += points;
        sources.push(label);
      }
    };
    switch (station) {
      case "engineer": {
        add(num(attrs?.craft), "his craft");
        add(num(lattrs?.engineering), "his engineering study");
        if (leader?.specialty === "engineer") add(APTITUDE_SPECIALTY_POINTS, "an engineer's trade");
        break;
      }
      case "gunner": {
        add(num(attrs?.power), "his power");
        add(skillStrength(heroId, ["march"]) * APTITUDE_SKILL_POINT_VALUE, "his offensive skills");
        add(num(lattrs?.combat), "his combat study");
        if (leader?.specialty === "tactician") add(APTITUDE_TACTICIAN_POINTS, "a tactician's trade");
        break;
      }
      case "logistics": {
        add(num(attrs?.presence), "his presence");
        add(num(attrs?.craft) * 0.5, "his craft");
        add(skillStrength(heroId, ["haul"]) * APTITUDE_SKILL_POINT_VALUE, "his hauling skills");
        if (leader?.specialty === "logistician") add(APTITUDE_SPECIALTY_POINTS, "a logistician's trade");
        break;
      }
      case "pilot": {
        add(num(attrs?.craft), "his craft");
        add(skillStrength(heroId, ["escort"]) * APTITUDE_SKILL_POINT_VALUE, "his escort skills");
        break;
      }
    }
  }
  const talent01 = clamp01(score / APTITUDE_SCORE_FULL);
  return {
    station,
    score,
    talent01,
    mul: 1 + APTITUDE_MAX_BONUS * talent01,
    gifted: talent01 >= APTITUDE_GIFTED_AT,
    sources,
  };
}

/** The multiplier alone — the call sites' usual question. */
export function aptitudeMul(holder: AptitudeHolder | null | undefined, heroId: string, station: StationId): number {
  return stationAptitude(holder, heroId, station).mul;
}

/** Apply aptitude to a GAIN-style multiplier (1.45 → the gain over
 *  1.00 deepens by the aptitude factor; the base never moves). */
export function bendGain(lineMul: number, aptMul: number): number {
  return 1 + (lineMul - 1) * Math.max(1, aptMul);
}

/** Apply aptitude to a FACTOR below 1 whose smallness is the benefit
 *  (a burn factor 0.85, a refit factor 0.50, a dispersion 0.70): the
 *  distance below 1 deepens by the aptitude factor; the factor never
 *  crosses 0 and an untalented hero's factor is untouched. */
export function bendFactor(lineFactor: number, aptMul: number): number {
  return Math.max(0, 1 - (1 - lineFactor) * Math.max(1, aptMul));
}
