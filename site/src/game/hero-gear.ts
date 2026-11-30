// HERO GEAR — armor & modifiers, built on each hero's strong traits
// (design/hero-gear.md, owner-ruled 2026-10-17).
//
// THE PRINCIPLE (owner, verbatim in spirit): "take every hero and break
// them down — what were their strong traits — and that's what we base
// their gear on." A hero's gear extends who the hero already is: the wall
// gets wall-plate, the revealer gets lenses, the ledger-keeper gets
// ledger-tools. Every def below is traced to the hero's built skills in
// heroes-data.ts (HERO_DEFS); names and blurbs are the design doc's own.
//
// THE ADAPTABILITY RULING (owner, 2026-10-17): the rack is NOT
// identity-locked. A piece is FORGED FOR a hero (its signature piece —
// provenance and flavor), but any hero may WEAR any piece: its bends land
// on whatever of the wearer's skills carry the bent numbers. Traits are
// who a hero IS; gear is who a hero can BECOME for this war.
//
// HOW BENDS WORK. A bend is an additive delta on one of the five skill
// value keys hero skills already publish (heroes-data.ts HeroSkill
// values): strength, damageReduction, guardPenalty, scoring,
// costReduction. At battle-commit time the server folds a hero's worn
// bends into that hero's snapshot skills (engine.applyHeroGearToSnapshot)
// — the same flat numbers the battle engine already reads (strength →
// heroUnitPower; damageReduction/guardPenalty → skillCasualtyMult;
// scoring rides the snapshot for the contribution windows; costReduction
// rides too — no engine consumer reads it yet, exactly the status of the
// base skills' own costReduction values). A bend lands only on a skill
// that CARRIES the key: gear never invents a number a hero doesn't have.
//
// GRADES. Five, on the Forge's own ladder (forge.ts FORGE_GRADES —
// makeshift → prewar), because the Forge is where gear is made and the
// game already speaks that ladder. A def publishes its PREWAR (top)
// magnitudes; lower grades scale on GEAR_CONFIG.gradeScale.
//
// THE GAMES BAR (competitions design): gear is real-war only and is
// barred from the competitions' mirrored slates. No mirrored battle
// context exists in code yet; the bar lives at the effect path —
// engine.applyHeroGearToSnapshot refuses to fold when the commit is
// flagged mirrored — and this module's pieces can only ever be forged
// into a player's own racks, never into a borrowed slate.
//
// PURE DATA + pure helpers — no engine/api/UI imports. The instance type
// lives here too; player state (types.ts) holds instances of it.
import type { ForgeGradeId } from "./forge";
import { FORGE_GRADE_IDS } from "./forge";
import type { HeroSkill } from "./heroes-data";

// ============================================================================
// §1 CONFIG — every tunable number for hero gear, one place.
// ============================================================================
export const GEAR_CONFIG = {
  /** Fraction of a def's published (prewar) bend each grade delivers, in
   *  FORGE_GRADES order (makeshift → prewar). */
  gradeScale: [0.2, 0.4, 0.6, 0.8, 1] as readonly number[],
  /** Lab industry gates — the Forge's own recovered-AI gates, mirrored:
   *  armor patterns recover at Industry L1, modifier patterns at L2
   *  (forge.ts FORGE_RECIPES unlocks: assault L1, defence L2). */
  unlock: {
    armor: { domain: "industry", level: 1 },
    modifier: { domain: "industry", level: 2 },
  } as const,
  /** Rack limit for owned gear pieces — a save cannot grow without bound
   *  (the Forge's own rack cap is FORGE_CONFIG.maxItems = 48). */
  maxPieces: 68,
} as const;

/** Craft costs per piece kind and grade — real currencies only
 *  (warplate / supplies / embers, all state.resources fields, the same
 *  three the Forge's own recipes burn). NO artifact cost: artifacts do
 *  not exist as a held resource anywhere in the game yet — the Chorus
 *  site loot table publishes artifact chances, but no resolution path
 *  pays them into player state (audited 2026-10-19). When artifacts
 *  land as a resource, the relic-grade recipes can price them; v1 does
 *  not fake a currency. */
export const GEAR_CRAFT_COSTS: Record<GearKind, Record<ForgeGradeId, { warplate: number; supplies: number; embers: number }>> = {
  armor: {
    makeshift: { warplate: 3, supplies: 75, embers: 20 },
    patterned: { warplate: 6, supplies: 150, embers: 40 },
    tempered: { warplate: 10, supplies: 250, embers: 80 },
    masterworked: { warplate: 16, supplies: 400, embers: 140 },
    prewar: { warplate: 24, supplies: 600, embers: 220 },
  },
  modifier: {
    makeshift: { warplate: 2, supplies: 60, embers: 30 },
    patterned: { warplate: 4, supplies: 120, embers: 60 },
    tempered: { warplate: 8, supplies: 200, embers: 110 },
    masterworked: { warplate: 12, supplies: 320, embers: 180 },
    prewar: { warplate: 18, supplies: 500, embers: 280 },
  },
};

// ============================================================================
// §2 TYPES
// ============================================================================
export type GearKind = "armor" | "modifier";
export type GearFamily = "wall" | "power" | "presence" | "craft";
/** The bendable numbers — exactly the keys of HeroSkill.values. */
export type GearBendKey = keyof HeroSkill["values"];

export interface HeroGearDef {
  /** `${heroId}-armor` / `${heroId}-modifier` — stable forever. */
  id: string;
  /** The hero this piece was designed for (signature provenance — NOT
   *  an equip lock; see the adaptability ruling in the header). */
  heroId: string;
  kind: GearKind;
  family: GearFamily;
  name: string;
  /** Plain words: what this piece deepens, and how it reads in play. */
  blurb: string;
  /** PREWAR magnitudes per bent key (fractions, e.g. 0.05 = +5%). Lower
   *  grades scale by GEAR_CONFIG.gradeScale. One key for most pieces;
   *  a few carry two, where the design doc's basis names two. */
  bends: Partial<Record<GearBendKey, number>>;
}

/** One owned piece — materialized at craft time, never re-derived. */
export interface HeroGearItem {
  id: string;
  defId: string;
  grade: ForgeGradeId;
  /** The hero wearing it, or null on the racks. One field = one body:
   *  a piece can never be on two heroes at once. */
  equippedHeroId: string | null;
  provenance: { craftedAt: number; gameId: string | null; seq: number };
}

// ============================================================================
// §3 HELPERS — grade scaling, plain-word bend lines, lookups.
// ============================================================================
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** The bends a def delivers at a grade (scaled, 3dp-clean). */
export function gearBendsAt(def: HeroGearDef, grade: ForgeGradeId): Partial<Record<GearBendKey, number>> {
  const idx = Math.max(0, FORGE_GRADE_IDS.indexOf(grade));
  const scale = GEAR_CONFIG.gradeScale[idx] ?? 1;
  const out: Partial<Record<GearBendKey, number>> = {};
  for (const k of Object.keys(def.bends) as GearBendKey[]) {
    const top = def.bends[k];
    if (typeof top === "number" && top > 0) out[k] = round3(top * scale);
  }
  return out;
}

/** Plain-word labels for the bend keys (UI composes lines from these). */
export const GEAR_BEND_LABELS: Record<GearBendKey, string> = {
  strength: "skill strength",
  damageReduction: "damage reduction",
  guardPenalty: "enemy guard penalty",
  scoring: "scoring",
  costReduction: "energy cost reduction",
};

/** The bends of a def at a grade as {key, pct} pairs, for display. */
export function gearBendLines(def: HeroGearDef, grade: ForgeGradeId): { key: GearBendKey; pct: number }[] {
  const bends = gearBendsAt(def, grade);
  return (Object.keys(bends) as GearBendKey[]).map((key) => ({ key, pct: Math.round((bends[key] ?? 0) * 100) }));
}

// ============================================================================
// §4 THE CATALOG — one armor + one modifier per hero, from the design
// doc's breakdown. Bends deepen the hero's OWN published skill numbers
// (heroes-data.ts); the doc's "Gear basis" line for each hero is quoted
// in the comment above their pieces.
// ============================================================================
export const HERO_GEAR_DEFS: readonly HeroGearDef[] = [
  // ---- THE WALL LINE (guard-led) ----
  // GADREEL 6/4/1/2 — "Wall-plate — armor that deepens damage reduction
  // while holding; modifier The Blows, Sharpened — his march strength climbs."
  { id: "gadreel-armor", heroId: "gadreel", kind: "armor", family: "wall", name: "Wall-plate",
    blurb: "Plate in the shape of the Wall himself. Deepens the damage reduction of every skill that carries it — gear him and the wall endures longer without ever moving.",
    bends: { damageReduction: 0.05 } },
  { id: "gadreel-modifier", heroId: "gadreel", kind: "modifier", family: "wall", name: "The Blows, Sharpened",
    blurb: "An edge kept the way he taught the world to strike. Deepens the strength of his skills — the wall hits back harder.",
    bends: { strength: 0.05 } },
  // AZAZEL-3 3/6/1/3 — "Lecturer's plate — stand-guard armor; modifier
  // Still Standing — march damage reduction deepens."
  { id: "azazel-3-armor", heroId: "azazel-3", kind: "armor", family: "wall", name: "Lecturer's Plate",
    blurb: "Defense taught as a lecture, worn as plate. Deepens damage reduction — the Apology Stand, standing taller.",
    bends: { damageReduction: 0.05 } },
  { id: "azazel-3-modifier", heroId: "azazel-3", kind: "modifier", family: "wall", name: "Still Standing",
    blurb: "He is still standing afterwards. Deepens damage reduction further — protection on the march as well as the stand.",
    bends: { damageReduction: 0.04 } },
  // THE CHAINED SYLLABUS 2/7/2/2 — "Chain plate — the heaviest armor
  // family in the game; modifier The Chain Held — shield-assist strength."
  // (His built skills publish the guard stand as strength — HERO_DEFS is
  // the truth the bends must deepen.)
  { id: "chained-syllabus-armor", heroId: "chained-syllabus", kind: "armor", family: "wall", name: "Chain Plate",
    blurb: "The heaviest armor family in the game belongs to the roster's deepest tank. Deepens skill strength — his stand and his shields hold harder.",
    bends: { strength: 0.05 } },
  { id: "chained-syllabus-modifier", heroId: "chained-syllabus", kind: "modifier", family: "wall", name: "The Chain Held",
    blurb: "The chain held. Deepens skill strength — the shields he throws over his squad hold harder.",
    bends: { strength: 0.05 } },
  // OHYA 5/5/1/2 — "Giant's plate — stand-guard armor at giant scale;
  // modifier Weight — march protection for the squad behind his shadow."
  { id: "ohya-armor", heroId: "ohya", kind: "armor", family: "wall", name: "Giant's Plate",
    blurb: "Stand-guard armor at giant scale. Deepens damage reduction — the line holds where he plants his feet, longer.",
    bends: { damageReduction: 0.05 } },
  { id: "ohya-modifier", heroId: "ohya", kind: "modifier", family: "wall", name: "Weight",
    blurb: "The weight of the firstborn, lent to the squad behind his shadow. Deepens damage reduction on the march.",
    bends: { damageReduction: 0.04 } },

  // ---- THE POWER LINE ----
  // THE UNWRITTEN ANSWER 7/2/2/2 — "no heavy plate — Ache-mail, light
  // armor that never slows the question; modifier Kept Unwritten — march
  // strength; his gear family is pure offense, the anti-wall."
  { id: "unwritten-answer-armor", heroId: "unwritten-answer", kind: "armor", family: "power", name: "Ache-mail",
    blurb: "Light mail that never slows the question. Deepens skill strength — even his armor is offense. The anti-wall.",
    bends: { strength: 0.05 } },
  { id: "unwritten-answer-modifier", heroId: "unwritten-answer", kind: "modifier", family: "power", name: "Kept Unwritten",
    blurb: "Nothing to write down. Deepens skill strength on the march — the Ache, aching harder.",
    bends: { strength: 0.05 } },
  // THE LAST LECTURER 6/3/2/2 — "Argument plate; modifier The Question,
  // Pressed — capture contribution deepens."
  { id: "last-lecturer-armor", heroId: "last-lecturer", kind: "armor", family: "power", name: "Argument Plate",
    blurb: "A sustained argument, worn. Deepens skill strength — his marches argue louder.",
    bends: { strength: 0.05 } },
  { id: "last-lecturer-modifier", heroId: "last-lecturer", kind: "modifier", family: "power", name: "The Question, Pressed",
    blurb: "The enemy must answer. Deepens scoring — his capture contribution counts for more.",
    bends: { scoring: 0.05 } },
  // ENLIL 6/3/1/3 — "Storm-mail; modifier What the Waters Keep — capture power."
  { id: "enlil-armor", heroId: "enlil", kind: "armor", family: "power", name: "Storm-mail",
    blurb: "The storm does not ask permission, and neither does its mail. Deepens skill strength.",
    bends: { strength: 0.05 } },
  { id: "enlil-modifier", heroId: "enlil", kind: "modifier", family: "power", name: "What the Waters Keep",
    blurb: "What he decrees, the waters keep. Deepens skill strength on captures — the Flood Decree, decreed deeper.",
    bends: { strength: 0.04 } },
  // TIAMAT 7/3/1/2 — "Brood plate — armor grown, not forged (the Forge
  // finishes but does not design); modifier The Name the Ground Keeps —
  // capture scoring."
  { id: "tiamat-armor", heroId: "tiamat", kind: "armor", family: "power", name: "Brood Plate",
    blurb: "Armor grown, not forged — the one family the Forge finishes but does not design. Deepens skill strength.",
    bends: { strength: 0.05 } },
  { id: "tiamat-modifier", heroId: "tiamat", kind: "modifier", family: "power", name: "The Name the Ground Keeps",
    blurb: "She decides whose name the ground keeps. Deepens scoring — her captures write more names.",
    bends: { scoring: 0.05 } },

  // ---- THE PRESENCE LINE (shield, reveal, command) ----
  // SEMIRA 2/2/2/7 — "Revealer's lenses — her armor is optics, not plate;
  // modifier The Flaw, Widened — the guard penalty deepens. The only hero
  // whose gear attacks the enemy's numbers."
  { id: "semira-revealer-armor", heroId: "semira-revealer", kind: "armor", family: "presence", name: "Revealer's Lenses",
    blurb: "Her armor is optics, not plate. Deepens the enemy guard penalty — the flaw she reveals gapes wider. The only armor in the game that attacks the enemy's numbers instead of raising her own.",
    bends: { guardPenalty: 0.04 } },
  { id: "semira-revealer-modifier", heroId: "semira-revealer", kind: "modifier", family: "presence", name: "The Flaw, Widened",
    blurb: "Seen clearly, then widened. Deepens the enemy guard penalty further.",
    bends: { guardPenalty: 0.04 } },
  // MAHAWAY 2/2/2/7 — "Messenger's harness — wing-rig armor; modifier
  // Seen the Ending — the march guard-penalty deepens."
  { id: "mahaway-armor", heroId: "mahaway", kind: "armor", family: "presence", name: "Messenger's Harness",
    blurb: "A wing-rig harness. Deepens the enemy guard penalty — he has seen how the story ends and says where it hurts.",
    bends: { guardPenalty: 0.04 } },
  { id: "mahaway-modifier", heroId: "mahaway", kind: "modifier", family: "presence", name: "Seen the Ending",
    blurb: "He remembers the ending. Deepens the enemy guard penalty on marches.",
    bends: { guardPenalty: 0.04 } },
  // SEMJAZA 3/3/2/5 — "Oath-clasp armor — every buckle a sworn name;
  // modifier None Left Uncovered — shield strength for the bound company."
  { id: "semjaza-armor", heroId: "semjaza", kind: "armor", family: "presence", name: "Oath-clasp Armor",
    blurb: "Every buckle a sworn name. Deepens skill strength — the Binding Oath binds tighter.",
    bends: { strength: 0.05 } },
  { id: "semjaza-modifier", heroId: "semjaza", kind: "modifier", family: "presence", name: "None Left Uncovered",
    blurb: "None who swore is left uncovered. Deepens skill strength — his shields cover the whole bound company, harder.",
    bends: { strength: 0.05 } },
  // ASHTAR SHERAN 3/3/2/5 — "Command harness — armor as a communications
  // rig; modifier His Calm — the defense reduction deepens."
  { id: "ashtar-sheran-armor", heroId: "ashtar-sheran", kind: "armor", family: "presence", name: "Command Harness",
    blurb: "Armor as a communications rig — fleet gear, worn by one man. Deepens damage reduction.",
    bends: { damageReduction: 0.05 } },
  { id: "ashtar-sheran-modifier", heroId: "ashtar-sheran", kind: "modifier", family: "presence", name: "His Calm",
    blurb: "His calm is a fortification. Deepens damage reduction — the Open Channel opens wider.",
    bends: { damageReduction: 0.04 } },
  // BROTHER CANDLE 1/3/3/6 — "Candle-plate — armor that carries light,
  // not weight; modifier The Light, Kept Longer — his cost reductions
  // deepen: the efficiency hero's gear makes the whole squad cheaper."
  { id: "brother-candle-armor", heroId: "brother-candle", kind: "armor", family: "presence", name: "Candle-plate",
    blurb: "Armor that carries light, not weight. Deepens energy cost reduction — a small atonement, compounded.",
    bends: { costReduction: 0.05 } },
  { id: "brother-candle-modifier", heroId: "brother-candle", kind: "modifier", family: "presence", name: "The Light, Kept Longer",
    blurb: "Keep the light — longer. Deepens energy cost reduction: the efficiency hero's gear makes the whole squad cheaper to run.",
    bends: { costReduction: 0.05 } },

  // ---- THE CRAFT LINE (knowledge, ledgers, routes) ----
  // KEEPER MEND 1/2/6/4 — "Ledger tools — an accountant's kit worn like a
  // bandolier; modifier The Ledger Never Lies — haul scoring and cost cuts."
  { id: "keeper-mend-armor", heroId: "keeper-mend", kind: "armor", family: "craft", name: "Ledger Tools",
    blurb: "An accountant's kit worn like a bandolier. Deepens scoring — the price is listed, and the hauls count for more. Gear for the hero who wins wars with arithmetic.",
    bends: { scoring: 0.05 } },
  { id: "keeper-mend-modifier", heroId: "keeper-mend", kind: "modifier", family: "craft", name: "The Ledger Never Lies",
    blurb: "The ledger never lies. Deepens energy cost reduction — her own actions run cheaper, to the last digit.",
    bends: { costReduction: 0.05 } },
  // ENKI 2/2/5/4 — "Tablet harness — the Me themselves, carried; modifier
  // The Arts, Handed Over — capture contribution deepens."
  { id: "enki-armor", heroId: "enki", kind: "armor", family: "craft", name: "Tablet Harness",
    blurb: "The Me themselves, carried into the field. Deepens scoring — the arts by which cities are taken and kept.",
    bends: { scoring: 0.05 } },
  { id: "enki-modifier", heroId: "enki", kind: "modifier", family: "craft", name: "The Arts, Handed Over",
    blurb: "He hands over the arts. Deepens scoring further — his capture contribution counts for more.",
    bends: { scoring: 0.05 } },
  // VESPER 2/3/4/4 — "Scout's rig — route-mapped light armor; modifier
  // Already in the Syllabus — escort scoring deepens."
  { id: "vesper-syllabus-armor", heroId: "vesper-syllabus", kind: "armor", family: "craft", name: "Scout's Rig",
    blurb: "Route-mapped light armor. Deepens damage reduction — walking fire, walked through.",
    bends: { damageReduction: 0.04 } },
  { id: "vesper-syllabus-modifier", heroId: "vesper-syllabus", kind: "modifier", family: "craft", name: "Already in the Syllabus",
    blurb: "The route is already in the syllabus. Deepens scoring — his escorts count for more.",
    bends: { scoring: 0.05 } },
  // J-ROD 1/2/4/6 — "Descendant's kit — repair tools as armor, tech from
  // a future that already lost this war once; modifier Fix What Broke —
  // shield strength deepens."
  { id: "j-rod-armor", heroId: "j-rod", kind: "armor", family: "craft", name: "Descendant's Kit",
    blurb: "Repair tools worn as armor — tech from a future that already lost this war once. Deepens the enemy guard penalty: he remembers this battle, and where it broke.",
    bends: { guardPenalty: 0.04 } },
  { id: "j-rod-modifier", heroId: "j-rod", kind: "modifier", family: "craft", name: "Fix What Broke",
    blurb: "He is here to fix what broke. Deepens skill strength — his shields repair the line, harder.",
    bends: { strength: 0.05 } },
];

export const HERO_GEAR_BY_ID: Readonly<Record<string, HeroGearDef>> = Object.fromEntries(
  HERO_GEAR_DEFS.map((d) => [d.id, d]),
) as Record<string, HeroGearDef>;

export function gearDef(id: string): HeroGearDef | undefined {
  return HERO_GEAR_BY_ID[id];
}

/** A hero's signature pieces: [armor, modifier] (either may be absent for
 *  a future hero whose gear hasn't been designed — the catalog test pins
 *  full coverage for the current 17). */
export function signatureGearFor(heroId: string): { armor?: HeroGearDef; modifier?: HeroGearDef } {
  return {
    armor: HERO_GEAR_DEFS.find((d) => d.heroId === heroId && d.kind === "armor"),
    modifier: HERO_GEAR_DEFS.find((d) => d.heroId === heroId && d.kind === "modifier"),
  };
}

/** The craft cost of a def at a grade, or null if the def/grade is bad. */
export function gearCraftCost(def: HeroGearDef, grade: ForgeGradeId): { warplate: number; supplies: number; embers: number } {
  return GEAR_CRAFT_COSTS[def.kind][grade];
}
