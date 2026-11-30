// THE ADJUTANT — one hero GIVEN at the very beginning (owner directive,
// Nov 1 2026: "make it so"). An ADMINISTRATIVE-qualities hero who IS the
// tutorial as a person: he shows the new commander around, tells them
// everything, and teaches appointing by being the first appointment —
// the player's own personal little Muse within the game.
//
// DOCTRINE (owner-ruled, do not widen):
//   · ASSIGNED STAFF — a veteran adjutant POSTED to a new commander.
//     Not bought, not a reward, not a deed: the earn system
//     (heroes-data.ts / hero-earn.ts) still governs every hero after
//     him, and he is deliberately NOT in the earnable HERO_DEFS catalog
//     (the 17 stand untouched; no deed unlocks him, no vouch names him).
//   · A THIN LAYER — he VOICES systems that already exist: the guided
//     battle's lesson card and comms channel, the door's meet, the real
//     escort appointment verb, the Cradle's first-visit walkthrough.
//     He owns no mechanics of his own.
//   · THE EXIT LAW APPLIES TO HIM MOST OF ALL — every beat skippable
//     from the first second, he never blocks input, and he goes quiet
//     once a beat is done (the meet is remembered on the device, the
//     appointment deferral is the escort system's own server record).
//
// PENCILS (owner's pen may rename / re-price — flagged in the build
// report): his NAME ("Vaskar") and his stat line are pencils. The stat
// line spends the house 13-point base pool (HEROES_CONFIG) the admin
// way: low power/guard, mid craft, high presence.
//
// This module is pure data + device-memory helpers (the door-stash
// pattern) — no engine/api/UI imports.
import type { HeroDef } from "./heroes-data";
import type { RaceId } from "./types";

/** His roster id — one adjutant per colony, granted at founding. */
export const ADJUTANT_ID = "adjutant-vaskar";

/** The ledger/provenance stamp his grant carries (R1-style auditable:
 *  the heroDeed record's deedId and the unit's earnedBy both read it —
 *  a posting, never a deed completion; it is NOT in DEED_CATALOG and
 *  never counts toward any deed family or threshold). */
export const ADJUTANT_POSTING = "adjutant_posting";

/** His post — the field the appointment beat seats him in, through the
 *  real escort verb (game/escort.ts assignFieldHero). The Helm is the
 *  commander's side — where an adjutant stands. */
export const ADJUTANT_FIELD = "helm" as const;

/** His face — the house standard name in public/art/heroes/ (one real
 *  painted portrait, Draconian line). Since Nov 12 2026 every race's
 *  adjutant holds a painting at the same standard path — see
 *  adjutantPortrait() and the per-race roster below. */
export const ADJUTANT_PORTRAIT = `/art/heroes/hero-${ADJUTANT_ID}.webp`;

/** The comms source tag his battle bubbles carry (battle-comms.ts
 *  resolves the "adjutant" kind to this source). */
export const ADJUTANT_COMMS_SOURCE = "VASKAR — ADJUTANT";

/** His opening line on the guided battle's comms channel — he runs the
 *  drill; the player meets the voice here and the man after the story. */
export const ADJUTANT_GREETING =
  "Adjutant Vaskar, on your channel, Commander. I run this drill — I'll talk, you command. Bring them home.";

/** His hero record — shaped exactly like a catalog HeroDef so the
 *  roster, the Hall, and the escort pool consume him unchanged. His
 *  "signature deed" field carries the posting stamp: provenance, not an
 *  earn condition (he is never claimed, vouched, or unlocked). */
export const ADJUTANT_DEF: HeroDef = {
  id: ADJUTANT_ID,
  name: "Vaskar",
  role: "support",
  race: "draconians",
  wave: "wave-1",
  identity:
    "Veteran adjutant of the Ashen Host, posted to every new commander the way a sword is posted to a hand. He has buried three colonies' worth of paperwork and two commanders' worth of mistakes, and keeps a house the way other men keep a blade: counted, oiled, ready. He does not fight your war. He makes sure you can.",
  baseAttributes: { power: 1, guard: 2, craft: 4, presence: 6 },
  skills: [
    {
      id: "vaskar-standing-orders",
      name: "Standing Orders",
      action: "defense",
      effect:
        "Defense-action energy cost −10% for the squad (costReduction 0.10); an order written down is an order half-executed.",
      values: { costReduction: 0.1 },
    },
    {
      id: "vaskar-every-name-counted",
      name: "Every Name Counted",
      action: "escort",
      effect:
        "Escort scoring +10% on runs he rides (scoring 0.10); nobody under his seal is ever 'unaccounted for'.",
      values: { scoring: 0.1 },
    },
  ],
  signatureDeed: ADJUTANT_POSTING,
  alternateDeeds: [],
  oracleVouch: true,
};

// ============================================================================
// THE PER-RACE ROSTER (owner ruling, Nov 12 2026 — "They gotta have their
// own race hero. That's going to be appointing there."): Vaskar was built
// as the one adjutant for every world; Hans walked the Grays world, found
// a Draconian teaching Grays, and ruled it wrong. Every founding race now
// posts its OWN race-native adjutant — same office, same pattern as
// Vaskar (assigned staff, outside HERO_DEFS, the 13-point pool spent the
// administrative way, tilted by race character). ALL names and stat
// lines below are PENCILS — the owner's pen renames and re-prices.
//
// Each adjutant's skills carry the office's two standing skills (the
// mechanics are the office's, not the person's); the flavor text under
// them is per-race. The `hostLine` is the meet card's subtitle — the
// house he is a veteran of.
// ============================================================================

/** One race's adjutant: the hero record plus the office's spoken lines,
 *  templated on his name (Vaskar's stored strings are his originals —
 *  the template reproduces them word-for-word for him). */
export interface AdjutantRecord {
  def: HeroDef;
  /** The meet card's subtitle — his house and his trade. */
  hostLine: string;
  /** The comms source tag his battle bubbles carry ("NAME — ADJUTANT"). */
  commsSource: string;
  /** His opening line on the guided battle's comms channel. */
  greeting: string;
}

function adjutantSkills(id: string, defenseEffect: string, escortEffect: string): HeroDef["skills"] {
  return [
    {
      id: `${id}-standing-orders`,
      name: "Standing Orders",
      action: "defense",
      effect: defenseEffect,
      values: { costReduction: 0.1 },
    },
    {
      id: `${id}-every-name-counted`,
      name: "Every Name Counted",
      action: "escort",
      effect: escortEffect,
      values: { scoring: 0.1 },
    },
  ];
}

function makeAdjutant(args: {
  id: string;
  name: string;
  race: RaceId;
  identity: string;
  baseAttributes: HeroDef["baseAttributes"];
  hostLine: string;
  defenseEffect: string;
  escortEffect: string;
}): AdjutantRecord {
  const def: HeroDef = {
    id: args.id,
    name: args.name,
    role: "support",
    race: args.race,
    wave: "wave-1",
    identity: args.identity,
    baseAttributes: args.baseAttributes,
    skills: adjutantSkills(args.id, args.defenseEffect, args.escortEffect),
    signatureDeed: ADJUTANT_POSTING,
    alternateDeeds: [],
    oracleVouch: true,
  };
  return {
    def,
    hostLine: args.hostLine,
    commsSource: `${args.name.toUpperCase()} — ADJUTANT`,
    greeting: `Adjutant ${args.name}, on your channel, Commander. I run this drill — I'll talk, you command. Bring them home.`,
  };
}

/** Vaskar's record — the original, his strings untouched. */
export const VASKAR_RECORD: AdjutantRecord = {
  def: ADJUTANT_DEF,
  hostLine: "Veteran of the Ashen Host · Administration",
  commsSource: ADJUTANT_COMMS_SOURCE,
  greeting: ADJUTANT_GREETING,
};

/** The six postings, one per founding race. */
export const ADJUTANTS_BY_RACE: Readonly<Record<RaceId, AdjutantRecord>> = {
  draconians: VASKAR_RECORD,
  watchers: makeAdjutant({
    id: "adjutant-sariel",
    name: "Sariel",
    race: "watchers",
    identity:
      "A Grigori who has watched a thousand foundings and buried none of them in paper; the Watch made patient. He does not fight your war. He makes sure you can.",
    baseAttributes: { power: 2, guard: 1, craft: 4, presence: 6 },
    hostLine: "Veteran of the Grigori Watch · Administration",
    defenseEffect:
      "Defense-action energy cost −10% for the squad (costReduction 0.10); a watched order is an order half-executed.",
    escortEffect:
      "Escort scoring +10% on runs he rides (scoring 0.10); nobody under his seal is ever 'unaccounted for'.",
  }),
  grays: makeAdjutant({
    id: "adjutant-tessik",
    name: "Tessik",
    race: "grays",
    identity:
      "A Gray mind that keeps a colony's numbers the way her people keep star charts: exactly, and all of them. She does not fight your war. She makes sure you can.",
    baseAttributes: { power: 1, guard: 1, craft: 6, presence: 5 },
    hostLine: "Veteran of the Concordance Minds · Administration",
    defenseEffect:
      "Defense-action energy cost −10% for the squad (costReduction 0.10); a computed order is an order half-executed.",
    escortEffect:
      "Escort scoring +10% on runs she rides (scoring 0.10); nobody under her seal is ever 'unaccounted for'.",
  }),
  nephilim: makeAdjutant({
    id: "adjutant-arba",
    name: "Arba",
    race: "nephilim",
    identity:
      "A giant who carries a commander's house the way he carries his hammer: like it weighs nothing and matters everything. He does not fight your war. He makes sure you can.",
    baseAttributes: { power: 3, guard: 3, craft: 2, presence: 5 },
    hostLine: "Veteran of the Stone Host · Administration",
    defenseEffect:
      "Defense-action energy cost −10% for the squad (costReduction 0.10); an order set in stone is an order half-executed.",
    escortEffect:
      "Escort scoring +10% on runs he rides (scoring 0.10); nobody under his seal is ever 'unaccounted for'.",
  }),
  anunnaki: makeAdjutant({
    id: "adjutant-namtar",
    name: "Namtar",
    race: "anunnaki",
    identity:
      "A courtier of the Golden Court — courteous, exact, and always three courtesies ahead of you. He does not fight your war. He makes sure you can.",
    baseAttributes: { power: 2, guard: 2, craft: 4, presence: 5 },
    hostLine: "Veteran of the Golden Court · Administration",
    defenseEffect:
      "Defense-action energy cost −10% for the squad (costReduction 0.10); an order sealed in gold is an order half-executed.",
    escortEffect:
      "Escort scoring +10% on runs he rides (scoring 0.10); nobody under his seal is ever 'unaccounted for'.",
  }),
  ashtar: makeAdjutant({
    id: "adjutant-lioren",
    name: "Lioren",
    race: "ashtar",
    identity:
      "A Palladian peacekeeper posted to keep a new commander's house at peace with itself first. He does not fight your war. He makes sure you can.",
    baseAttributes: { power: 1, guard: 3, craft: 3, presence: 6 },
    hostLine: "Veteran of the Palladian Accord · Administration",
    defenseEffect:
      "Defense-action energy cost −10% for the squad (costReduction 0.10); an order sworn in peace is an order half-executed.",
    escortEffect:
      "Escort scoring +10% on runs he rides (scoring 0.10); nobody under his seal is ever 'unaccounted for'.",
  }),
};

/** Every adjutant's record, by hero id. */
export const ADJUTANT_BY_ID: Readonly<Record<string, AdjutantRecord>> = Object.freeze(
  Object.fromEntries(Object.values(ADJUTANTS_BY_RACE).map((r) => [r.def.id, r])),
);

/** Every adjutant hero def (the six postings — still outside HERO_DEFS). */
export const ADJUTANT_DEFS: readonly HeroDef[] = Object.freeze(
  Object.values(ADJUTANTS_BY_RACE).map((r) => r.def),
);

/** The adjutant of a race — the posting a founding of that race receives.
 *  An unknown/absent race falls back to Vaskar's record (the founding
 *  flow always founds AS a race; the fallback exists for legacy states
 *  whose race was never stamped). */
export function adjutantForRace(race: RaceId | null | undefined): AdjutantRecord {
  if (race && (ADJUTANTS_BY_RACE as Record<string, AdjutantRecord>)[race]) {
    return ADJUTANTS_BY_RACE[race];
  }
  return VASKAR_RECORD;
}

/** The adjutant record for a hero id, or null when the id is no adjutant. */
export function adjutantById(heroId: string | null | undefined): AdjutantRecord | null {
  if (!heroId) return null;
  return ADJUTANT_BY_ID[heroId] ?? null;
}

/** A state-like shape the player-adjutant resolver reads — the colony's
 *  granted roster (any shape carrying hero ids) and its race. */
export interface AdjutantStateLike {
  race?: RaceId | null;
  earnedHeroes?: readonly { id: string }[] | null;
}

/** THE PLAYER'S ADJUTANT — the colony's OWN RACE names him, always
 *  (owner correction, Nov 12 2026): the posting follows the world the
 *  colony stands on, never whichever adjutant an older build happened
 *  to grant. A Grays colony is taught by the Grays adjutant even while
 *  its save still carries Vaskar's unit from the universal-grant era —
 *  the posting correction (hero-earn.ts grantAdjutantPosting, run on
 *  state load) brings the roster in line behind him; this resolver
 *  never waits for it and never reads the roster. (The roster field on
 *  AdjutantStateLike stays for shape compatibility; it is not
 *  consulted.) */
export function playerAdjutant(state: AdjutantStateLike | null | undefined): AdjutantRecord {
  return adjutantForRace(state?.race);
}

/** An adjutant's face — the house standard path, uniform across the six. */
export function adjutantPortrait(record: AdjutantRecord): string {
  return `/art/heroes/hero-${record.def.id}.webp`;
}

/** True when a comms source string is an adjutant speaking (any of the
 *  six) — the bubbles component draws his face beside the line. */
export function isAdjutantCommsSource(source: string | null | undefined): boolean {
  if (!source) return false;
  return source === ADJUTANT_COMMS_SOURCE || source.endsWith(" — ADJUTANT");
}

/** True when a roster unit IS an adjutant — any of the six postings
 *  (id match — names are pencils, ids are the contract). */
export function isAdjutantId(heroId: string | null | undefined): boolean {
  return !!heroId && heroId in ADJUTANT_BY_ID;
}

// ============================================================================
// THE MEET'S MEMORY — the door flow's device record (tutorial-store
// family: localStorage, survives sessions; a returning player on this
// device never re-meets him). Marked when the meet is FINISHED or
// SKIPPED — shown-then-abandoned may be offered once more, forgiven.
// ============================================================================
const MET_KEY = "unbound-adjutant-met";

export function adjutantMet(): boolean {
  try {
    return window.localStorage.getItem(MET_KEY) === "1";
  } catch {
    return false;
  }
}

export function markAdjutantMet(): void {
  try {
    window.localStorage.setItem(MET_KEY, "1");
  } catch {
    /* storage is a courtesy, never a gate */
  }
}

export function clearAdjutantMet(): void {
  try {
    window.localStorage.removeItem(MET_KEY);
  } catch {
    /* ignore */
  }
}
