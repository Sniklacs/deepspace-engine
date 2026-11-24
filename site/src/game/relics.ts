// THE RELIC SYSTEM — the barrel, the fold, the Vault's engine (owner
// rulings Oct 22 2026; spec: design/relic-forge.md + design/war-room-vault.md).
//
// WHAT A RELIC IS. A tipping point: everybody climbs the same ladder, what
// tips a fight is what a man is PACKING — and no scan, scout or preview can
// see it. A relic is known only when it is SEEN IN A FIGHT; what it did is
// read afterward in the battle report as TRIBUTES (the relic named, the
// lever named, the amount measured). Relics are randomly made — a pick out
// of a big barrel — carry at most THREE attributes at birth (a one-attribute
// relic concentrates the whole purse and is born at the top of the band),
// and ride season after season. They are never melted; the War Room Vault
// recycles the unwanted at season's end into RELIC DUST, and one chosen
// relic a season is incubated — rerolled, grown (cap SIX), nurtured
// (≤ +10% growth per season, compounding), or laid down as an ELDER whose
// whole fortune passes to an HEIR (resonance: like feeds like).
//
// THE PERCENTAGE BAND IS LAW: birth percentage bends live at +2/+3/+5/+7/
// +10 by rung, capped by purse (common +5, deep +7, Vault +10). Levers
// whose effect is not a percentage bend (shares of the dead, suppression
// shares, chances, rates) keep their own honest scales. TYPED HONESTY:
// Regen mends HIT POINTS, never shields; shield-mending is the Aegis
// Cluster and nothing else. A word never does double duty.
//
// HIDDEN EXPERIENCE. A relic accrues XP when its tributes land in battle.
// The XP lives on the record but NEVER ships in any client-facing view —
// the only door to it is an ORACLE READING (readRelic): the Oracle reads
// the relic for the hands that hold it, charges FAVOR from the holder's
// own standing (oracles.ts remains the only favor writer), and repeat
// readings of the same relic inside a window cost escalating favor, so
// nobody taps her shoulder before every little move. Readings are
// holder-bound: a new holder pays his own favor for his own reading.
//
// RAW AND COOKED (owner rulings, Nov 3 2026; forge doc §9). A relic
// is born RAW — unnamed, attributeless, nobody's. The barrel pull
// deals purse and barrel only; the system NEVER names a relic (the
// old composeRelicName word-salad is deleted, and Hans asked where
// it came from: epithet of the fattest attribute × a flat 36-noun
// list × a dice suffix — the audit in the checkpoint answers him in
// plain language). NAMING IS COOKING: the keeper's three-word name
// attaches the relic's three attributes — one from its barrel's
// attached attributes, two from the name's word MEANINGS (the
// meanings law, below) — and makes it his: never sold or given,
// lost only to theft in war or destroyed on a Chorus fall. The three
// stay unknown until an Oracle reads the cooked relic; a raw relic
// cannot be read (she reads names). The Oct 22/27 name-vow — the
// hash re-deal and the lean — stays DELETED: under this law the name
// gives by its meanings, once, at the cooking, never by re-rolling
// what a relic already is.

// THE FOLD. Carried relics fold ONCE at battle composition into a stamp on
// battle.internal (buildRelicFoldPair — cross-side counters and denials
// resolved there); the battle engine only multiplies (the surprise-mod
// pattern). Control/event levers the B4 engine honestly hosts are folded
// as measured multipliers (stun = a firing/movement sequence eaten reads
// as casualty/power effect at this layer); the scene layer's literal
// sequence-eating / scattering / shield-return is named pending in the
// packet report — nothing here fakes it.
//
// EARN-ONLY, like the Forge: dust comes from THE DUST LANDS (the
// sanctified outer land — its dependable home and main supply, owner
// ruling 2026-10-27), Chorus raids, special events and the deep
// exploration sites; pulls are rare finds raiding another race's
// planet. Nothing purchasable touches this module.
import type { GameState, RaceId, Zone } from "./types";
import type { Battle, BattleSide, RelicFoldPart, RelicFoldStamp, RelicTributeLine } from "./war/war-types";
import { finalCasualties } from "./war/battle-engine";
import { chorusSiteOf, CHORUS_SITE_COLONY_ID_PREFIX } from "./war/chorus-sites";
import { chargeFavor, favorOf, hasMetOracle, type OracleId } from "./oracles";
import { currentSeason } from "./seasons";
import { sanitizeSquadName } from "./war/squads";

// ===========================================================================
// CONFIG — every TUNING number in one place, for the owner's pen.
// ===========================================================================
export const RELIC_CONFIG = {
  /** The material's name (Muse's pick, pending the owner's pen). */
  dustName: "Relic Dust",
  /** Purse tiers: weight of 100 pulls, points, and the percentage-rung
   *  ceiling (index into a pct lever's rung ladder) the purse may buy. */
  purses: [
    { id: "common", weight: 60, points: 100, pctCeilingRung: 2 },
    { id: "deep", weight: 30, points: 160, pctCeilingRung: 3 },
    { id: "vault", weight: 10, points: 240, pctCeilingRung: 4 },
  ] as const,
  /** Attribute-count weights for 1 / 2 / 3 attributes at birth. */
  attrCountWeights: [30, 45, 25] as const,
  /** Purse splits by attribute count (the fat share is drawn first). */
  splits: { 1: [1], 2: [0.6, 0.4], 3: [0.5, 0.3, 0.2] } as Record<number, number[]>,
  /** Top-shelf families (Control / Counter / Event) pay ×1.5. */
  topShelfMult: 1.5,
  /** Lever-family draw weights (the top shelf is thin on purpose). */
  familyWeights: { offense: 30, defense: 30, control: 12, counter: 6, event: 8 } as Record<string, number>,
  /** How many relics one hero's rack holds (keeps report tributes readable). */
  rackSize: 2,
  /** Scope strength factors — what a scoped attribute is worth against the
   *  whole-army figure, in the B4 layer's abstract strength. */
  scopeFactors: { army: 1, kind: 0.35, squad: 0.2, hero: 0.2, aura: 0.45, enemyArmy: 1, enemySquad: 0.3, flank: 1 } as Record<RelicScopeKind, number>,
  /** Range bends fold into power at half weight (reach ≠ raw strength). */
  rangePowerFactor: 0.5,
  /** Health folds a quarter of its bend into power (a thicker line also
   *  fights a little stronger); the rest is casualty refusal. */
  healthPowerFactor: 0.25,
  healthCasFactor: 0.8,
  /** Regen / Aegis Cluster rates → casualty refusal per rate point. */
  mendCasPerPoint: 0.004,
  mendCasCap: 0.25,
  /** Control folds at the B4 layer (the scene layer owns the literal form). */
  stunFiringCasCut: 0.5, // × scope share: the struck squad's fire halves (it lost a full sequence)
  stunMovementPowerCut: 0.25, // × scope share: the struck squad fights this much weaker
  displacementCasPerShare: 0.2, // × scattered share × scope share
  displacementPowerPerShare: 0.1,
  /** Aegis Surge (event): damage-taken cut while the line is low, by rung. */
  // (magnitude ladder lives on the lever; the fold reads magnitude as %.)
  /** Relic XP per landed tribute line, by unit class. */
  xpPerTribute: { standard: 4, event: 12, counter: 8 } as Record<string, number>,
  /** Oracle reading: base favor, doubling per repeat reading of the same
   *  relic by the same holder inside the window, capped. */
  readingBaseFavor: 3,
  readingMaxFavor: 24,
  readingWindowMs: 24 * 60 * 60 * 1000,
  /** Dust grants (TUNING). Chorus raid win: per garrison grade. */
  dustPerChorusGrade: [0, 2, 4, 7, 11, 16] as const, // index = grade 0..5
  /** Deep exploration sites: chance + [min,max] by forge depth tier 0..3. */
  dustDeepChanceByTier: [0, 0.1, 0.22, 0.38] as const,
  dustDeepQtyByTier: [[0, 0], [1, 2], [2, 4], [3, 6]] as const,
  /** THE DUST LANDS (owner naming + economy ruling, Oct 27 2026): the
   *  sanctified OUTER land — forge depth tier 0, the safe governed rim —
   *  is dust's dependable home and the dust economy's MAIN SUPPLY: every
   *  completed run there sifts dust, no chance roll. MAXIMUM
   *  INTEGRATION (owner, same night): the Dust Lands sit on FOREIGN
   *  ground — another race's rim, the shared commons, the unowned
   *  shallows. Home ground (the runner's own race) pays NEITHER dust
   *  nor cores; to feed relics you travel, and the traveling is the
   *  point. The duster's work is feeding the cause; the band is PENCIL
   *  (the books name the source, not the rate). Sized against the
   *  Vault's hungers: a nurture throw is 10 dust and a full growth
   *  stake 100, so a steady duster working a few outer runs a day keeps
   *  relics fed with surplus left to trade. */
  dustLandsName: "The Dust Lands",
  dustLandsQtyByRun: [2, 4] as const, // [min, max] per completed run — guaranteed
  /** Relic pull chances (TUNING): raiding another race's planet. */
  pullChanceExpeditionRaid: 0.02, // an expedition into another race's home region
  pullChanceCrossPlanetBattle: 0.05, // winning a war-layer battle on foreign soil
  /** The deep material's name (the Trading Post shelf label agrees). */
  coreName: "Relic Core",
  /** Relic CORE chances. Owner gradient ruling 2026-10-27: safety pays
   *  dust, danger pays cores. Home ground (the runner's own race) NEVER
   *  pays a core. Lawless ground (another race's country, or the unowned
   *  deep) pays by forge depth tier — the closer to the heart, the
   *  truer the faucet (tiers 1–3 are TUNING/PENCIL; the books name the
   *  source but carry no numbers). Exactly 1 core on a find. */
  /** The wandering chance — RULED (owner, Oct 27 2026), not a pencil:
   *  a relic duster working the sanctified outer land has a 0.01%
   *  chance of a core. One in ten thousand. The shallow rim of lawless
   *  ground (depth tier 0) pays this same fluke and nothing more. */
  coreWanderingChance: 0.0001,
  coreLawlessChanceByTier: [0.0001, 0.08, 0.16, 0.28] as const, // index = forge depth tier 0..3; tier 0 = the ruled wandering chance
  /** Growth attempt: fed dust → chance (interpolated; vault doc §4). */
  growthChanceTable: [[0, 0], [10, 0.25], [25, 0.5], [50, 0.75], [75, 0.9], [100, 1]] as const,
  /** A grown attribute's fixed purse share (vault doc §4). */
  grownAttributeShare: 60,
  /** Lifetime attribute cap (owner-ruled): born ≤3, grown to ≤6. */
  attributeCap: 6,
  birthAttributeCap: 3,
  /** Nurture: throws of this many dust; ladder of growth points per throw
   *  within one season, then the trickle; a season's growth caps at 10. */
  nurtureThrowDust: 10,
  nurtureLadder: [2.5, 2, 2, 1.5, 1] as const,
  nurtureTrickle: 0.25,
  nurtureSeasonCap: 10,
  /** Inheritance: dust-equivalent of one full season of growth. */
  seasonEquivalentDust: 90,
  /** Resonance: fortune landing on the elder's stacked lever counts ×this. */
  resonanceMult: 1.5,
  /** NAMING (owner-ruled, Oct 22 2026): a name is at most THREE words —
   *  first, middle, last — and carries NO suffix or title, ever. The
   *  token list is judged case- and punctuation-insensitively against
   *  each word ("Jr." → "jr"). junior/senior stand spelled out beside
   *  their abbreviations — the owner named junior himself. */
  nameMaxWords: 3,
  /** COOKING (forge doc §9; PENCIL): the barrel attribute at naming
   *  is bought at this share of the purse; the cooked shares are the
   *  bookkeeping split (barrel / name-power / name-second). */
  cookBarrelShare: 0.5,
  cookShares: { barrel: 50, power: 30, second: 20 },
  /** THE HIDDEN FOURTH (forge doc §9; PENCIL): shared XP per rung
   *  step of growth with the leaning hero. */
  hiddenXpPerRung: 25,
  /** VAULT RIPENING (forge doc §9; PENCIL): name-experience per
   *  settled account battle / per Oracle reading; every full
   *  threshold deepens one of the name's own attributes by a point. */
  ripenPerBattle: 1,
  ripenPerReading: 2,
  ripenThreshold: 10,
  nameForbiddenTokens: [
    "jr", "sr", "junior", "senior", "mr", "mrs", "ms", "dr",
    "ii", "iii", "iv", "esq", "md", "phd",
  ] as readonly string[],
} as const;

/** The warning the naming ceremony puts in front of the keeper before
 *  he speaks. The Oct 22 wording carried the vow ("it has weight to its
 *  attributes"); the Nov 3 redo struck that clause, and this copy says
 *  the new law plainly — builder's draft, flagged for the owner's pen.
 *  Engine copy for the UI packet's pop-up; the engine itself only enforces. */
export const NAMING_WARNING =
  "Think about it, and research your name before you name your relic — it is not changeable. Naming cooks it: what wakes in it wakes by the name's own law, and no keeper chooses what that is — bane or fame. Until it has a name it is raw: no Oracle can read it, and it can be sold. Once it is cooked, it is yours — it can never be sold or given away, only lost.";
// ===========================================================================
// Seeded RNG — the codebase pattern (daily.ts): FNV hash + mulberry32.
// A pull is MATERIALIZED into the save at grant time (forge discipline):
// the seed decides it once; nothing re-derives a relic at read time.
// ===========================================================================
export function relicHashSeed(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function relicMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ===========================================================================
// THE BARREL — levers, scopes, triggers (forge doc §1).
// ===========================================================================
export type RelicLeverId =
  | "damage" | "damage-boost" | "attrition" | "range" | "target-painting"
  | "defense" | "health" | "block" | "regen" | "aegis-cluster"
  | "flank-denial" | "regen-denial" | "aegis-denial" | "stun-firing" | "stun-movement" | "displacement"
  | "counter"
  | "reincarnation" | "aegis-surge" | "last-stand";

export type RelicFamily = "offense" | "defense" | "control" | "counter" | "event";
export type RelicScopeKind = "army" | "kind" | "squad" | "hero" | "aura" | "enemyArmy" | "enemySquad" | "flank";
export type RelicTriggerKind = "always" | "onHit" | "threshold" | "once" | "counter";
/** Magnitude units — a lever's own honest scale (forge doc §1). */
export type RelicUnit = "pct" | "share" | "chance" | "rate" | "suppress" | "special";

export interface RelicScope {
  kind: RelicScopeKind;
  /** For kind/aura scopes: which troop kind it rides. */
  troopKind?: string;
  /** For flank scopes: the denied vector's plain name ("the west flank"). */
  flank?: string;
}
export interface RelicTrigger {
  kind: RelicTriggerKind;
  /** onHit: proc chance %. threshold: fires below this % strength. */
  pct?: number;
}

export interface RelicLeverDef {
  id: RelicLeverId;
  family: RelicFamily;
  unit: RelicUnit;
  /** Rung ladder, cheapest to dearest: magnitude + purse cost of the rung. */
  rungs: { mag: number; cost: number }[];
  scopes: RelicScopeKind[];
  triggers: RelicTriggerKind[];
  epithets: string[];
}

const PCT_RUNGS = [
  { mag: 2, cost: 20 }, { mag: 3, cost: 35 }, { mag: 5, cost: 55 }, { mag: 7, cost: 80 }, { mag: 10, cost: 110 },
] as const;
const TROOP_KINDS = ["bulwark", "reaver", "longeye", "thunder", "warden"] as const;

export const RELIC_LEVERS: readonly RelicLeverDef[] = [
  { id: "damage", family: "offense", unit: "pct", rungs: [...PCT_RUNGS], scopes: ["army", "kind", "squad", "hero"], triggers: ["always"], epithets: ["Devouring", "Hungry", "Keen", "Ravening", "Bright", "Last"] },
  { id: "damage-boost", family: "offense", unit: "pct", rungs: [...PCT_RUNGS], scopes: ["army", "kind", "squad", "hero"], triggers: ["onHit"], epithets: ["Sudden", "Biting", "Second", "Patient", "Cruel", "Kindled"] },
  { id: "attrition", family: "offense", unit: "pct", rungs: [...PCT_RUNGS], scopes: ["army", "kind", "aura"], triggers: ["always"], epithets: ["Grinding", "Slow", "Pitiless", "Counting", "Patient", "Grey"] },
  { id: "range", family: "offense", unit: "pct", rungs: [...PCT_RUNGS], scopes: ["army", "kind", "hero"], triggers: ["always"], epithets: ["Far-Shot", "Long", "Reaching", "Distant", "High", "Far-Seeing"] },
  { id: "target-painting", family: "offense", unit: "pct", rungs: [...PCT_RUNGS], scopes: ["enemyArmy", "enemySquad", "kind"], triggers: ["always", "onHit"], epithets: ["Painting", "Marking", "Naming", "Patient", "Open", "Gilded"] },
  { id: "defense", family: "defense", unit: "pct", rungs: [...PCT_RUNGS], scopes: ["army", "kind", "squad", "hero", "aura"], triggers: ["always"], epithets: ["Standing", "Broad", "Quiet", "Unyielding", "Plain", "Deep"] },
  { id: "health", family: "defense", unit: "pct", rungs: [...PCT_RUNGS], scopes: ["army", "kind", "squad", "hero", "aura"], triggers: ["always"], epithets: ["Thick", "Hearty", "Rooted", "Warm", "Sturdy", "Full"] },
  { id: "block", family: "defense", unit: "chance", rungs: [{ mag: 10, cost: 20 }, { mag: 15, cost: 35 }, { mag: 20, cost: 55 }, { mag: 25, cost: 80 }], scopes: ["army", "kind", "squad", "hero"], triggers: ["always"], epithets: ["Turning", "Clean", "Sure", "Open-Handed", "Bright", "Still"] },
  { id: "regen", family: "defense", unit: "rate", rungs: [{ mag: 6, cost: 20 }, { mag: 10, cost: 35 }, { mag: 16, cost: 55 }, { mag: 24, cost: 80 }, { mag: 36, cost: 110 }], scopes: ["army", "kind", "aura", "hero"], triggers: ["always"], epithets: ["Mending", "Green", "Closing", "Patient", "Warm", "Quiet"] },
  { id: "aegis-cluster", family: "defense", unit: "rate", rungs: [{ mag: 6, cost: 20 }, { mag: 10, cost: 35 }, { mag: 16, cost: 55 }, { mag: 24, cost: 80 }, { mag: 36, cost: 110 }], scopes: ["army", "kind", "aura", "hero"], triggers: ["always"], epithets: ["Clustered", "Re-Knitting", "Bright", "Gathered", "Patient", "Whole"] },
  { id: "flank-denial", family: "control", unit: "special", rungs: [{ mag: 1, cost: 55 }], scopes: ["flank"], triggers: ["always"], epithets: ["Shut", "Barred", "Closed", "Kept", "Silent", "Plain"] },
  { id: "regen-denial", family: "control", unit: "suppress", rungs: [{ mag: 50, cost: 35 }, { mag: 75, cost: 55 }, { mag: 100, cost: 80 }], scopes: ["enemyArmy", "aura"], triggers: ["always"], epithets: ["Starving", "Dry", "Withholding", "Cold", "Patient", "Empty"] },
  { id: "aegis-denial", family: "control", unit: "suppress", rungs: [{ mag: 50, cost: 35 }, { mag: 75, cost: 55 }, { mag: 100, cost: 80 }], scopes: ["enemyArmy", "aura"], triggers: ["always"], epithets: ["Starving", "Dim", "Withholding", "Cold", "Patient", "Empty"] },
  { id: "stun-firing", family: "control", unit: "special", rungs: [{ mag: 1, cost: 55 }], scopes: ["enemySquad"], triggers: ["onHit", "once"], epithets: ["Silencing", "Still", "Stopping", "Patient", "Sudden", "Grey"] },
  { id: "stun-movement", family: "control", unit: "special", rungs: [{ mag: 1, cost: 55 }], scopes: ["enemySquad"], triggers: ["onHit", "once"], epithets: ["Rooting", "Halting", "Still", "Patient", "Sudden", "Grey"] },
  { id: "displacement", family: "control", unit: "share", rungs: [{ mag: 25, cost: 35 }, { mag: 50, cost: 55 }, { mag: 100, cost: 80 }], scopes: ["enemySquad"], triggers: ["once", "onHit"], epithets: ["Scattering", "Casting", "Wide", "Sudden", "Patient", "Open"] },
  { id: "counter", family: "counter", unit: "special", rungs: [{ mag: 1, cost: 55 }, { mag: 2, cost: 80 }], scopes: ["hero"], triggers: ["counter"], epithets: ["Unmaking", "Answering", "Holy", "Patient", "Still", "Named"] },
  { id: "reincarnation", family: "event", unit: "share", rungs: [{ mag: 20, cost: 80 }, { mag: 28, cost: 95 }, { mag: 35, cost: 110 }], scopes: ["army"], triggers: ["once"], epithets: ["Second-Breath", "Returning", "Patient", "Bright", "Kept", "Risen"] },
  { id: "aegis-surge", family: "event", unit: "pct", rungs: [...PCT_RUNGS], scopes: ["army", "kind", "aura"], triggers: ["threshold"], epithets: ["Surging", "Answering", "Bright", "Patient", "Last", "Gathered"] },
  { id: "last-stand", family: "event", unit: "pct", rungs: [...PCT_RUNGS], scopes: ["army", "kind"], triggers: ["threshold"], epithets: ["Last", "Standing", "Bright", "Patient", "Final", "Keen"] },
];

export const RELIC_LEVER_BY_ID: Readonly<Record<RelicLeverId, RelicLeverDef>> = Object.fromEntries(
  RELIC_LEVERS.map((l) => [l.id, l]),
) as Record<RelicLeverId, RelicLeverDef>;
export function leverDef(id: RelicLeverId): RelicLeverDef {
  return RELIC_LEVER_BY_ID[id];
}
/** Top shelf = Control / Counter / Event (forge doc §2). */
export function isTopShelf(lever: RelicLeverDef): boolean {
  return lever.family === "control" || lever.family === "counter" || lever.family === "event";
}
/** Price of a rung, top-shelf multiplier applied (forge doc §2). */
export function rungCost(lever: RelicLeverDef, rungIdx: number): number {
  const base = lever.rungs[Math.max(0, Math.min(lever.rungs.length - 1, rungIdx))].cost;
  return isTopShelf(lever) ? Math.round(base * RELIC_CONFIG.topShelfMult) : base;
}

// ===========================================================================
// RAW AND COOKED — THE RELIC LAW (owner rulings, Nov 3 2026; forge
// doc §9). A relic is born RAW: drawn from a BARREL, unnamed, carrying
// NO attributes — its tribute is unfixed randomness until its owner
// COOKS it by speaking its three-word name. At the cooking its three
// attributes attach: one from its barrel's attached attributes, two
// from the name's meanings. They stay unknown until an Oracle reads
// the cooked relic; a raw relic cannot be read at all (she reads
// names). A cooked relic is its owner's — never sold, traded, gifted
// or wagered; it changes hands only by theft in war. A raw relic is
// nobody's, and trades on the Post like any sealed gamble.
// ===========================================================================

/** A barrel: a real pool with attributes ATTACHED to it — the
 *  inheritance of every relic drawn from it (forge doc §9). Before
 *  this law there was one global pool and no barrel objects; the
 *  roster and its attached sets are PENCIL, the owner's to strike. */
export interface RelicBarrelDef {
  id: string;
  label: string;
  /** Where its relics are found (card descriptor copy). */
  source: string;
  /** The levers attached to this barrel — its whole inheritance. */
  levers: readonly RelicLeverId[];
}
export const RELIC_BARRELS: readonly RelicBarrelDef[] = [
  {
    id: "vault",
    label: "the Vault Barrel",
    source: "the barrel pull",
    levers: RELIC_LEVERS.map((l) => l.id),
  },
  {
    id: "chorus",
    label: "Chorus Salvage",
    source: "won battles' wreckage",
    levers: ["stun-firing", "stun-movement", "displacement", "flank-denial", "regen-denial", "aegis-denial", "counter", "reincarnation", "attrition", "damage"],
  },
  {
    id: "deep",
    label: "Deep Spoils",
    source: "expeditions and deep foreign sites",
    levers: ["defense", "health", "block", "regen", "aegis-cluster", "aegis-surge", "last-stand", "range", "target-painting", "damage-boost"],
  },
];
export function barrelDef(barrelId: string | undefined): RelicBarrelDef {
  return RELIC_BARRELS.find((b) => b.id === barrelId) ?? RELIC_BARRELS[0];
}
export function barrelLabel(barrelId: string | undefined): string {
  return barrelDef(barrelId).label;
}
/** The levers a relic's barrel holds — the pool its barrel-side
 *  attribute (and its Vault growth) draws from. */
export function barrelLeversOf(rec: RelicRecord): readonly RelicLeverId[] {
  return barrelDef(rec.barrelId).levers;
}
/** RAW: no keeper has ever named it. COOKED: named, and his. The
 *  keeper's mark is the one distinguisher the data has ever had. */
export function isRawRelic(rec: RelicRecord): boolean {
  return !rec.keeperName;
}
export function isCookedRelic(rec: RelicRecord): boolean {
  return !!rec.keeperName;
}

// ===========================================================================
// RECORDS + STATE
// ===========================================================================
export interface RelicAttribute {
  lever: RelicLeverId;
  scope: RelicScope;
  trigger: RelicTrigger;
  /** Magnitude in the lever's own unit — for pct levers this is the
   *  CURRENT value: born inside the band, deepened past it only by
   *  seasons of nurture (vault doc §5) or an elder's bequest. */
  magnitude: number;
  /** The rung it was bought at (birth/reroll bookkeeping). */
  rung: number;
  /** Recorded purse share (points) — the no-nerf ledger: a reroll spends
   *  an attribute at at least this share, growth adds to it, recycling
   *  prices off it. */
  share: number;
  /** Where this attribute came from (forge doc §9): the barrel's
   *  inheritance, the name's meanings, or Vault growth. Undefined on
   *  pre-law records and incubation rerolls (the Vault's own work). */
  source?: "barrel" | "name" | "grown";
  /** Season growth points this attribute has drunk across its life
   *  (the §5 bookkeeping — part of the relic's visible history). */
  grown?: number;
  /** The small bend a counter draw is born carrying (Counter's own
   *  rider pool — forge doc §1). Only barrel-drawn counters carry
   *  riders; name attributes never do (forge doc §9). */
  rider?: { lever: RelicLeverId; magnitude: number };
}

export interface RelicTributeEntry {
  battleId: string;
  at: number;
  /** The tribute sentence as it stood in the report. */
  line: string;
}

/** One spoken renaming — the keeper gave the relic a new name. The
 *  record of these is the relic's naming history: {from, to, at}. */
export interface RelicRenameEntry {
  from: string;
  to: string;
  at: number;
}

/** THE HIDDEN FOURTH (forge doc §9): the attribute no card lists.
 *  It leans toward ONE hero — the carrier it attuned to — and grows
 *  with the experience they share. Born at the cooking, leverless
 *  until the first racking fixes its lever by the pairing. A rack to
 *  a DIFFERENT hero starts the leaning over (stated choice, §9). */
export interface RelicHidden {
  /** The hero it leans toward, or null before the first racking. */
  heroId: string | null;
  /** The lever it woke as (seeded by the pairing), or null unleaned. */
  lever: RelicLeverId | null;
  /** Experience shared with the leaning hero (tribute XP, 1:1). */
  xp: number;
  /** Current magnitude in the lever's unit (the curve's read). */
  magnitude: number;
}

export interface RelicRecord {
  id: string;
  name: string;
  /** Names it outgrew (recomposition on growth) — the record remembers. */
  nameHistory: string[];
  /** Every name its keeper spoke over it, in order (owner ruling,
   *  Oct 22 2026: PLAYERS name their relics — the barrel's composed
   *  name is only the birth name). Naming is ONE-TIME, so this holds
   *  at most one entry: the naming itself. */
  renames?: RelicRenameEntry[];
  /** The name the keeper spoke — set once, at the naming, and never
   *  changed again (owner ruling: naming is PERMANENT). Undefined while
   *  the relic still wears only its birth name. Serialized in the
   *  owner's view: the naming state is his to see. */
  keeperName?: string;
  /** The barrel this relic was drawn from (forge doc §9) — its
   *  inheritance. Stamped at the draw; old-law records default to the
   *  Vault Barrel at migration (their draws were the general pool). */
  barrelId?: string;
  /** When an Oracle's reading revealed this cooked relic's attributes
   *  to its holder. Undefined = veiled (or raw — a raw relic cannot
   *  be read at all, and carries no attributes to reveal). */
  revealedAt?: number;
  /** The hidden fourth attribute (forge doc §9) — born at the
   *  cooking. Never serialized to a client view (relicPublicView
   *  strips it with the XP). */
  hidden?: RelicHidden;
  /** VAULT RIPENING (forge doc §9): name-experience a kept cooked
   *  relic gathers while it sits — witnessed deeds and readings.
   *  Every full 10 deepens one of the name's own attributes. */
  nameXp?: number;
  /** Ripening steps already spent (nameXp / threshold, banked). */
  ripenSteps?: number;
  /** Birth purse tier id ("common" | "deep" | "vault"). */
  purseTier: string;
  /** Birth purse points. */
  purse: number;
  /** Recorded purse — birth + grown shares. Reroll guarantees, recycling
   *  yields and inheritance all price off this, never off the birth purse. */
  purseRecorded: number;
  attributes: RelicAttribute[];
  /** Lifetime relic dust ever fed into this relic (nurture + growth stakes
   *  are booked separately at the Vault; this is the nurture tally). */
  fedTally: number;
  /** HIDDEN experience — accrues when tributes land. Never serialized to
   *  a client view (relicsPublicView strips it); the only door is an
   *  Oracle reading (readRelic). */
  xp: number;
  /** Every fight where it spoke, oldest first (bounded). */
  tributeHistory: RelicTributeEntry[];
  /** The hero whose rack carries it, or null in the Vault. */
  rackedHeroId: string | null;
  /** Locked in incubation for the dead week (vault doc §3). */
  incubated?: boolean;
  bornAt: number;
  /** Dynasty line: the elder this relic inherited from, if any. */
  heirOf?: string;
  /** HIDDEN reading book: holderKey → their readings of this relic.
   *  Holder-bound escalation lives here; never serialized. */
  readings?: Record<string, { at: number; oracleId: string }[]>;
}

export interface IncubationJobs {
  /** Attribute index to reroll (one), if named. */
  rerollIndex?: number;
  /** Dust staked on the growth attempt (chance per the curve). */
  growthDust?: number;
  /** Nurture throws named (each throw costs RELIC_CONFIG.nurtureThrowDust). */
  nurtureThrows?: number;
  /** Inheritance: the elder relic laid down for this pick's heir —
   *  when set, the pick IS the ceremony (no other jobs; vault doc §9). */
  elderId?: string;
}

export interface IncubationDeposit {
  seasonId: string;
  relicId: string;
  jobs: IncubationJobs;
  depositedAt: number;
  /** Dust actually debited for the jobs (growth stake + throws). */
  dustStaked: number;
  resolved?: boolean;
}

export interface IncubationReveal {
  seasonId: string;
  relicId: string;
  /** The relic's name as revealed (an heir carries its own new name). */
  name: string;
  lines: string[];
  revealedAt: number;
}

export interface RelicsState {
  relics: RelicRecord[];
  /** RELIC DUST balance — the Vault's one fuel (the Dust Lands' steady
   *  sift, recycling, Chorus raids, special events, deep sites; spent
   *  only inside the Vault). */
  dust: number;
  /** RELIC CORES — the deep material. The faucet is the risk gradient
   *  (owner ruling Oct 27 2026): cores drop off lawless ground — another
   *  race's sites and the unowned deep — never off home ground, and off
   *  the sanctified commons only as a near-zero wandering chance (see
   *  coreChanceFor / rollRelicCore, resolved in engine.resolveExpedition).
   *  A plain stack beside the dust; tradable at the Trading Post (owner
   *  ruling Oct 27 2026). Optional + backfilled by ensureRelics so
   *  pre-core saves read as 0. */
  cores?: number;
  /** Monotonic pull counter feeding each relic's unique id + draw seed. */
  pullSeq: number;
  incubation: IncubationDeposit | null;
  lastReveal: IncubationReveal | null;
}

export function freshRelics(): RelicsState {
  return { relics: [], dust: 0, pullSeq: 0, incubation: null, lastReveal: null };
}

/** Additive backfill — old saves gain the Vault without losing anything. */
export function ensureRelics(state: GameState): RelicsState {
  const s = state as GameState & { relics?: RelicsState };
  if (!s.relics || typeof s.relics !== "object") {
    s.relics = freshRelics();
    return s.relics;
  }
  const r = s.relics;
  if (!Array.isArray(r.relics)) r.relics = [];
  if (typeof r.dust !== "number" || !isFinite(r.dust) || r.dust < 0) r.dust = 0;
  if (typeof r.cores !== "number" || !isFinite(r.cores) || r.cores < 0) r.cores = 0;
  if (typeof r.pullSeq !== "number") r.pullSeq = r.relics.length;
  if (r.incubation === undefined) r.incubation = null;
  if (r.lastReveal === undefined) r.lastReveal = null;
  for (const rec of r.relics) {
    if (!Array.isArray(rec.attributes)) rec.attributes = [];
    if (!Array.isArray(rec.tributeHistory)) rec.tributeHistory = [];
    if (!Array.isArray(rec.nameHistory)) rec.nameHistory = [];
    if (!Array.isArray(rec.renames)) rec.renames = [];
    // Backfill: a relic with a spoken renaming on its record was
    // keeper-named under the old shape — its current name IS the
    // spoken one, and naming does not open again.
    if (rec.keeperName === undefined && rec.renames.length > 0) rec.keeperName = rec.name;
    if (typeof rec.xp !== "number") rec.xp = 0;
    if (typeof rec.fedTally !== "number") rec.fedTally = 0;
    if (typeof rec.purseRecorded !== "number") rec.purseRecorded = rec.purse;
    if (rec.rackedHeroId === undefined) rec.rackedHeroId = null;
    // THE RAW/COOKED MIGRATION (forge doc §9): old-law records are
    // settled under the new law at first read — owner-named records
    // stand cooked and revealed; system-named records go raw (dealt
    // name into history, dealt attributes struck). Runs after the
    // keeperName backfill above, which is what distinguishes them.
    migrateRelicRecord(rec);
  }
  return r;
}

export function relicById(state: GameState, relicId: string): RelicRecord | undefined {
  return ensureRelics(state).relics.find((r) => r.id === relicId);
}

// ===========================================================================
// THE NAME IS IDENTITY (owner-redo, Nov 3 2026; forge doc §8).
// Everything the old law hung on a spoken name — the lean's word maps
// and its three multipliers, and the name-vow tuning that re-resolved
// a relic's kinds from its name — is DELETED, not damped. What remains
// of the naming in this module is the record of it (keeperName,
// renames) and the one accessor below. A name changes nothing a
// relic does: no draw, no feeding, no fight reads it.
// ===========================================================================

/** The keeper's spoken name — set once by the naming (renameRelic) and
 *  never again. Null while the relic wears only its birth name: the
 *  barrel's composed words are the Forge's, not the keeper's. */
export function spokenNameOf(rec: RelicRecord): string | null {
  return typeof rec.keeperName === "string" && rec.keeperName.length > 0 ? rec.keeperName : null;
}

/** A lever's weight in a draw: its family's standing weight. Inside
 *  a kind-railed pool every lever carries the same family weight, so
 *  the kind's own levers draw evenly — a family's thinness lives in
 *  the KIND draw (forge doc §8), not in the wheel. */
export function leverDrawWeight(lever: RelicLeverDef): number {
  return RELIC_CONFIG.familyWeights[lever.family] ?? 1;
}

// ===========================================================================
// MIGRATION — old-law records under RAW AND COOKED (forge doc §9).
// Every old-law record wears a name the SYSTEM dealt it at birth
// (composeRelicName, now deleted). The keeper's mark is the one
// distinguisher the data has ever had, and it is exact:
//   · keeperName set — an OWNER spoke that name. The relic is COOKED:
//     name and attributes kept whole; it stands revealed (its owner
//     has always seen its attributes); its barrel is the Vault Barrel
//     (old draws were the general pool).
//   · no keeperName — the name is the system's. The relic is RAW: the
//     dealt name moves into its name history (what the system once
//     called it), the name line clears, and its dealt attributes are
//     STRUCK with it — unsettled, back to potential. Purse, feed and
//     experience stay (the physical relic's history is real). At its
//     cooking, attributes attach fresh: one from its barrel, two
//     from its name. Its old readings book is dropped — a raw relic
//     cannot be read, and never lawfully was the thing readings
//     describe under the new law.
// Idempotent: cooked records keep keeperName; raw records have an
// empty name; neither branch can re-fire.
// ===========================================================================
export function migrateRelicRecord(rec: RelicRecord): void {
  // The barrel stamp is the migration's own mark: a record carrying
  // one was born (or already settled) under the new law and is never
  // re-derived — in particular a NEW-law cooked relic keeps its veil
  // until its own reading, which this grandfather clause must not lift.
  if (rec.barrelId !== undefined) return;
  rec.barrelId = "vault";
  if (rec.keeperName) {
    rec.revealedAt = rec.bornAt;
    return;
  }
  if (rec.name) {
    if (!rec.nameHistory.includes(rec.name)) rec.nameHistory.push(rec.name);
    rec.name = "";
    rec.attributes = [];
    rec.readings = undefined;
  }
}

// ===========================================================================
// THE DRAW — three wheels against a purse (forge doc §§1–2, 4).
// ===========================================================================
function pickWeighted<T>(rng: () => number, items: readonly T[], weights: readonly number[]): T {
  let total = 0;
  for (const w of weights) total += Math.max(0, w);
  let roll = rng() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= Math.max(0, weights[i]);
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}
function pickOne<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

export interface DrawOptions {
  /** Force a purse tier (tests, inheritance ceremonies, event grants). */
  purseTierId?: string;
  /** The barrel the draw comes from (forge doc §9). Sources stamp
   *  their own: the pull is the Vault Barrel, won-battle wreckage is
   *  Chorus Salvage, expedition finds are Deep Spoils. */
  barrelId?: string;
  /** Rail a single-attribute draw to a lever pool (the barrel's
   *  attached set, at cooking and in the Vault). Undefined = the
   *  whole table, as the standing barrel always drew. */
  leverPool?: readonly RelicLeverId[];
  /** Levers to exclude (no lever twice on one relic — the guardrail). */
  excludeLevers?: RelicLeverId[];
}

/** Draw ONE attribute bought with `budget` purse points. The draw picks
 *  the lever by family weight (inside the named pool, when one is
 *  named), then scope and trigger off that lever's own lists, then buys
 *  the best rung the budget (and, for pct levers, the purse ceiling)
 *  affords. Leftover points are shavings — the Forge keeps them
 *  (forge doc §2). */
export function drawAttribute(rng: () => number, budget: number, opts?: DrawOptions & { pctCeilingRung?: number }): RelicAttribute {
  const excluded = new Set(opts?.excludeLevers ?? []);
  const ceiling = opts?.pctCeilingRung ?? Number.POSITIVE_INFINITY;
  // THE POOL RAIL: when a pool is named (a barrel's attached set), the
  // draw deals inside it only — no fallback ever deals outside it.
  // The no-lever-twice guardrail yields only in the corner the callers
  // already prevent (a pool fully held), never the rail itself.
  const inPool = (l: RelicLeverDef) => opts?.leverPool === undefined || opts.leverPool.includes(l.id);
  // Candidate levers: not excluded, and able to sell SOMETHING at budget.
  const affordable = (l: RelicLeverDef) => rungCost(l, 0) <= budget;
  let pool = RELIC_LEVERS.filter((l) => inPool(l) && !excluded.has(l.id) && affordable(l));
  if (pool.length === 0) pool = RELIC_LEVERS.filter((l) => inPool(l) && !excluded.has(l.id));
  if (pool.length === 0) pool = RELIC_LEVERS.filter(inPool);
  const lever = pickWeighted(rng, pool, pool.map((l) => leverDrawWeight(l)));

  // Scope + trigger off the lever's own lists (nonsense pairs never exist).
  const scopeKind = pickOne(rng, lever.scopes);
  const scope: RelicScope = { kind: scopeKind };
  if (scopeKind === "kind" || scopeKind === "aura") scope.troopKind = pickOne(rng, TROOP_KINDS);
  if (scopeKind === "flank") scope.flank = pickOne(rng, ["the west flank", "the east flank", "the north flank", "the south flank"]);
  const triggerKind = pickOne(rng, lever.triggers);
  const trigger: RelicTrigger = { kind: triggerKind };
  let triggerCost = 0;
  if (triggerKind === "onHit") {
    // The proc ladder is part of the price: buy the best step the budget
    // leaves after the cheapest rung (30% costs more than 10%).
    const steps = [{ pct: 30, cost: 15 }, { pct: 20, cost: 10 }, { pct: 10, cost: 0 }];
    const step = steps.find((s2) => rungCost(lever, 0) + s2.cost <= budget) ?? steps[steps.length - 1];
    trigger.pct = step.pct;
    triggerCost = step.cost;
  } else if (triggerKind === "threshold") {
    trigger.pct = pickOne(rng, [50, 30]);
  }

  // Buy the best rung the remaining budget affords (pct levers also obey
  // the purse ceiling — the band is the band).
  const spend = budget - triggerCost;
  let rung = 0;
  for (let i2 = lever.rungs.length - 1; i2 >= 0; i2--) {
    if (lever.unit === "pct" && i2 > ceiling) continue;
    if (rungCost(lever, i2) <= spend) { rung = i2; break; }
  }
  const attr: RelicAttribute = {
    lever: lever.id,
    scope,
    trigger,
    magnitude: lever.rungs[rung].mag,
    rung,
    share: budget,
  };
  // A counter may carry a rider — a small bend of its own (the owner's
  // Divine Scepter still bumps his shields). Bought with what's left.
  if (lever.id === "counter") {
    const left = spend - rungCost(lever, rung);
    const riderPool = (["aegis-cluster", "regen", "damage", "block", "health", "range"] as RelicLeverId[])
      .map((id) => RELIC_LEVER_BY_ID[id])
      .filter((l) => rungCost(l, 0) <= left);
    if (riderPool.length > 0 && rng() < 0.6) {
      const rl = pickOne(rng, riderPool);
      let rr = 0;
      for (let i2 = rl.rungs.length - 1; i2 >= 0; i2--) if (rungCost(rl, i2) <= left) { rr = i2; break; }
      attr.rider = { lever: rl.id, magnitude: rl.rungs[rr].mag };
    }
  }
  return attr;
}

/** Draw a full attribute SET against a purse, inside a lever pool —
 *  the standing barrel discipline (count weights, splits, the purse
 *  ceiling). Used where a whole set is dealt at once: a raw relic's
 *  ephemeral battle tribute (forge doc §9 — unfixed randomness, dealt
 *  per battle and never persisted). Cooking deals its attributes
 *  piece by piece instead (barrel + name), not through here. */
export function drawAttributeSet(
  rng: () => number,
  purse: { points: number; pctCeilingRung: number },
  leverPool?: readonly RelicLeverId[],
): RelicAttribute[] {
  const poolSize = leverPool?.length ?? RELIC_LEVERS.length;
  const counts = [1, 2, 3];
  const count = Math.min(pickWeighted(rng, counts, [...RELIC_CONFIG.attrCountWeights]), poolSize);
  const splits = RELIC_CONFIG.splits[count];
  const attributes: RelicAttribute[] = [];
  const used: RelicLeverId[] = [];
  for (let i = 0; i < count; i++) {
    const budget = Math.max(20, Math.round(purse.points * splits[i]));
    const attr = drawAttribute(rng, budget, { excludeLevers: used, pctCeilingRung: purse.pctCeilingRung, leverPool });
    attributes.push(attr);
    used.push(attr.lever);
  }
  return attributes;
}

/** Draw a relic off a barrel — RAW (forge doc §9). The draw rolls the
 *  purse at its standing weights and stamps the barrel it came from,
 *  and that is ALL it does: no name (the system never names a relic),
 *  no attributes (they attach at the cooking, from the barrel and the
 *  name). What the keeper holds is a sealed gamble — barrel and purse
 *  are the descriptors he can see. Pure given the rng — the caller
 *  materializes it into state (grantRelicPull). */
export function drawRelic(rng: () => number, opts?: DrawOptions): Omit<RelicRecord, "id" | "bornAt"> {
  const purses = RELIC_CONFIG.purses;
  const purse = opts?.purseTierId
    ? purses.find((p) => p.id === opts.purseTierId) ?? purses[0]
    : pickWeighted(rng, purses, purses.map((p) => p.weight));
  return {
    name: "",
    nameHistory: [],
    barrelId: barrelDef(opts?.barrelId).id,
    purseTier: purse.id,
    purse: purse.points,
    purseRecorded: purse.points,
    attributes: [],
    fedTally: 0,
    xp: 0,
    tributeHistory: [],
    rackedHeroId: null,
  };
}

// ===========================================================================
// GRANTS — pulls and dust (earn-only doors)
// ===========================================================================
/** The pull door: draw a relic off the barrel and materialize it into the
 *  Vault. Seeded from (colony, pull sequence, moment) so a grant is one
 *  deterministic event; the record is written whole and never re-derived.
 *  Called by the raid/exploration seams and by special events. */
export function grantRelicPull(state: GameState, now: number, opts?: DrawOptions): RelicRecord {
  const rs = ensureRelics(state);
  rs.pullSeq += 1;
  const seed = relicHashSeed(`relic:${state.gameId ?? "0"}:${rs.pullSeq}:${now}`);
  const drawn = drawRelic(relicMulberry32(seed), opts);
  const rec: RelicRecord = { ...drawn, id: `relic-${rs.pullSeq}`, bornAt: now };
  rs.relics.push(rec);
  return rec;
}

/** Credit relic dust. Returns the new balance. Dust is spent ONLY inside
 *  the Vault (incubation) — no other verb in the game reads it. */
export function grantRelicDust(state: GameState, amount: number): number {
  const rs = ensureRelics(state);
  rs.dust += Math.max(0, Math.trunc(amount) || 0);
  return rs.dust;
}

/** Special-event door: events the game puts up grant dust (and, at the
 *  event's own ruling, pulls via grantRelicPull). The label rides along
 *  for the caller's Chronicle line. */
export function grantRelicDustEvent(state: GameState, amount: number, _label: string): number {
  return grantRelicDust(state, amount);
}

/** Dust for a won Chorus raid, by the garrison's grade (chorus-sites). */
export function dustForChorusGrade(grade: number): number {
  const g = Math.max(0, Math.min(RELIC_CONFIG.dustPerChorusGrade.length - 1, Math.trunc(grade) || 0));
  return RELIC_CONFIG.dustPerChorusGrade[g];
}

/** Dust roll for a completed DEEP exploration site, by forge depth tier
 *  (the same tiers that gate warplate — depth is the whole of it). */
export function rollDeepSiteDust(tier: number, rng: () => number): number {
  const t = Math.max(0, Math.min(3, Math.trunc(tier) || 0));
  if (rng() >= RELIC_CONFIG.dustDeepChanceByTier[t]) return 0;
  const [lo, hi] = RELIC_CONFIG.dustDeepQtyByTier[t];
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/** Does this ground belong to the Dust Lands for this runner? The
 *  geography is ownership, not just depth (MAXIMUM INTEGRATION, owner
 *  ruling 2026-10-27): the lands are the sanctified outer rim of OTHER
 *  worlds — foreign race ground, the shared commons, the unowned
 *  shallows. The runner's OWN race's ground is home, and home pays
 *  neither dust nor cores as a faucet. */
export function dustLandsPays(
  zone: Pick<Zone, "owner">,
  ownRace: RaceId | null | undefined,
): boolean {
  if (!ownRace) return false;
  return zone.owner !== ownRace;
}

/** Dust for a completed run in THE DUST LANDS (forge depth tier 0 —
 *  the sanctified outer land): GUARANTEED, every run that comes home.
 *  This is the dust economy's main supply (owner ruling 2026-10-27):
 *  dependable sift, pencil band, no chance gate. */
export function rollDustLandsDust(rng: () => number): number {
  const [lo, hi] = RELIC_CONFIG.dustLandsQtyByRun;
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/** Credit relic cores. Returns the new balance. Nothing spends cores yet —
 *  they are the deep material: earned in lawless country, traded at the
 *  Post, and stockpiled against the Vault's future hungers. */
export function grantRelicCore(state: GameState, amount: number): number {
  const rs = ensureRelics(state);
  rs.cores = (rs.cores ?? 0) + Math.max(0, Math.trunc(amount) || 0);
  return rs.cores;
}

/** The CORE chance for one completed run on this ground — the risk
 *  gradient (owner ruling 2026-10-27) is the whole rule:
 *    · the runner's own race's ground is home: governed, safe, dust
 *      country — a core NEVER drops there;
 *    · SHARED ground is the sanctified commons: only the wandering
 *      chance, a near-zero fluke;
 *    · LAWLESS ground — another race's country, or the unowned deep
 *      (owner "special") — pays by forge depth tier, rising toward the
 *      heart. */
export function coreChanceFor(
  zone: Pick<Zone, "owner">,
  depthTier: number,
  ownRace: RaceId | null | undefined,
): number {
  if (!ownRace || zone.owner === ownRace) return 0;
  if (zone.owner === "shared") return RELIC_CONFIG.coreWanderingChance;
  const t = Math.max(0, Math.min(3, Math.trunc(depthTier) || 0));
  return RELIC_CONFIG.coreLawlessChanceByTier[t];
}

/** Core roll for a completed run: exactly ONE core on a find, none
 *  otherwise. Pure given the rng (the caller seeds it off the run, the
 *  same determinism the battle seam uses). */
export function rollRelicCore(
  zone: Pick<Zone, "owner">,
  depthTier: number,
  ownRace: RaceId | null | undefined,
  rng: () => number,
): number {
  const chance = coreChanceFor(zone, depthTier, ownRace);
  if (chance <= 0) return 0;
  return rng() < chance ? 1 : 0;
}

// ===========================================================================
// THE RACK — a hero carries relics; the Vault holds the rest
// ===========================================================================
export function rackedRelics(state: GameState, heroId: string): RelicRecord[] {
  return ensureRelics(state).relics.filter((r) => r.rackedHeroId === heroId);
}
/** Relics riding a set of heroes into a battle (the fold's input). */
export function carriedRelics(state: GameState, heroIds: readonly string[]): RelicRecord[] {
  const set = new Set(heroIds);
  return ensureRelics(state).relics.filter((r) => r.rackedHeroId !== null && set.has(r.rackedHeroId) && !r.incubated);
}
export function rackRelic(state: GameState, relicId: string, heroId: string): { ok: boolean; error?: string } {
  const rec = relicById(state, relicId);
  if (!rec) return { ok: false, error: "No such relic in your Vault." };
  if (rec.incubated) return { ok: false, error: "That relic is sleeping in incubation." };
  if (rackedRelics(state, heroId).some((r) => r.id !== relicId) && rackedRelics(state, heroId).length >= RELIC_CONFIG.rackSize) {
    return { ok: false, error: `A hero's rack holds ${RELIC_CONFIG.rackSize} relics. This one stays in the Vault.` };
  }
  rec.rackedHeroId = heroId;
  // THE LEANING (forge doc §9): racking a COOKED relic to a hero who
  // is not its leaning hero starts the leaning — the hidden fourth
  // wakes to THIS pairing (lever seeded by relic + hero, first rung,
  // no growth). Re-racking to the SAME hero resumes it; a DIFFERENT
  // hero starts over — the old growth belonged to the old pairing
  // and is lost (stated choice, §9).
  const h = rec.hidden;
  if (h && h.heroId !== heroId) {
    const rng = relicMulberry32(relicHashSeed(`lean:${rec.id}:${heroId}`));
    const def = pickWeighted(rng, RELIC_LEVERS, RELIC_LEVERS.map((l) => leverDrawWeight(l)));
    rec.hidden = { heroId, lever: def.id, xp: 0, magnitude: def.rungs[0].mag };
  }
  return { ok: true };
}
export function unrackRelic(state: GameState, relicId: string): { ok: boolean; error?: string } {
  const rec = relicById(state, relicId);
  if (!rec) return { ok: false, error: "No such relic in your Vault." };
  rec.rackedHeroId = null;
  return { ok: true };
}

// ===========================================================================
// THE MEANINGS LAW — word meanings → components (forge doc §9).
// A name attribute follows what its word MEANS — primary AND
// secondary senses both (goosebumps: cold, or scared; frugal:
// miserly, or slim). Each sense resolves to one component; boons AND
// banes both come from the words (cold steel slows — and is
// brittle). WHICH sense of a word fires is the law's pick, seeded by
// the relic and the name: fixed forever once cooked, unforeseeable
// before. The table is law, not a recipe — no preview is ever shown.
// Every entry and magnitude here is PENCIL for the owner's grade.
// The senses are read in the tongue the name is written in — the
// law is culture-bound (owner direction, Nov 5 2026); the locale
// tables and the governing switch live under the lexicon, below.
// ===========================================================================
export interface RelicSense {
  /** The sense's plain reading (the design doc's table). */
  gloss: string;
  lever: RelicLeverId;
  /** Magnitude in the lever's unit; NEGATIVE bites the bearer (a bane). */
  magnitude: number;
  bane: boolean;
  /** Power-attribute ranking only (higher = the stronger gift). */
  potency: number;
}
const B = (gloss: string, lever: RelicLeverId, magnitude: number, potency: number): RelicSense => ({ gloss, lever, magnitude, bane: false, potency });
const X = (gloss: string, lever: RelicLeverId, magnitude: number, potency: number): RelicSense => ({ gloss, lever, magnitude, bane: true, potency });
export const RELIC_WORD_LEXICON: readonly { words: readonly string[]; senses: readonly RelicSense[] }[] = [
  { words: ["ice", "cold", "frost", "snow", "winter"], senses: [B("slow — their feet freeze", "stun-movement", 1, 3), X("deep chill — the bearer's hands numb", "damage", -4, 1)] },
  { words: ["steel", "iron"], senses: [B("hard", "defense", 8, 2), X("brittle — it breaks before it bends", "defense", -30, 3)] },
  { words: ["glass"], senses: [B("clear sight", "target-painting", 7, 2), X("brittle — glass breaks", "defense", -30, 3)] },
  { words: ["stone", "rock"], senses: [B("sturdy", "health", 8, 2), X("heavy", "range", -4, 1)] },
  { words: ["fire", "flame", "ember", "ash"], senses: [B("burning", "damage", 6, 3), X("scorched bearer — it burns both ways", "health", -6, 2)] },
  { words: ["storm", "thunder", "lightning"], senses: [B("the strike", "damage-boost", 7, 3), X("unsheltered", "block", -8, 1)] },
  { words: ["blood"], senses: [B("it drinks", "attrition", 6, 2), X("it drinks its bearer too", "health", -5, 2)] },
  { words: ["bone"], senses: [B("the frame", "block", 8, 2), X("bone breaks", "defense", -15, 2)] },
  { words: ["thorn"], senses: [B("it pricks back", "counter", 1, 2), X("it pricks its bearer", "health", -4, 1)] },
  { words: ["night", "dark", "shadow"], senses: [B("unseen marks", "target-painting", 6, 2), X("thin in the light", "block", -6, 1)] },
  { words: ["dawn", "sun", "gold"], senses: [B("renewal", "regen", 10, 3)] },
  { words: ["wolf"], senses: [B("pack hunger", "damage", 5, 2)] },
  { words: ["serpent"], senses: [B("venom", "attrition", 5, 2)] },
  { words: ["bear"], senses: [B("the great frame", "health", 7, 2)] },
  { words: ["goosebumps"], senses: [B("cold — the shiver that slows", "stun-movement", 1, 3), B("scared — their hands shake", "stun-firing", 1, 2)] },
  { words: ["frugal"], senses: [X("miserly — it gives grudgingly", "damage", -4, 1), B("slim — light and quick", "range", 4, 1)] },
  { words: ["oath"], senses: [B("sworn", "aegis-cluster", 10, 2), X("bound", "range", -4, 1)] },
  { words: ["grave", "tomb"], senses: [B("the last word", "last-stand", 8, 2), X("the dead do not mend", "regen", -8, 2)] },
  { words: ["king", "queen"], senses: [B("command", "damage-boost", 6, 2), X("proud", "defense", -6, 1)] },
  { words: ["fool"], senses: [B("the fool's luck", "counter", 1, 2), X("a fool's weapon", "damage", -5, 1)] },
  { words: ["beggar"], senses: [B("nothing to lose", "block", 5, 1), X("ill-fed", "health", -4, 1)] },
  { words: ["mirror"], senses: [B("the answer", "counter", 1, 2), X("thin — a mirror is thin", "defense", -20, 2)] },
];
const RELIC_WORD_INDEX = new Map<string, readonly RelicSense[]>();
for (const e of RELIC_WORD_LEXICON) for (const w of e.words) RELIC_WORD_INDEX.set(w, e.senses);

// ===========================================================================
// THE LAW IS CULTURE-BOUND (owner direction, Nov 5 2026: "I might say
// goosebumps here, but in Persia, goosebumps mean something else" —
// "Build it, that's the truth.") A word's senses live in the tongue
// that raised it: the same family of words can carry a different
// freight in Persian than in English — steel's brittleness is an
// English idiom, the sheltering shadow (sâye) is a Persian one. The
// tables below key senses by LOCALE. English stays the complete
// reference — its 22 families above are untouched in meaning and
// magnitude — and every other tongue is seeded HONESTLY: a family is
// SEEDED only with senses its words genuinely carry in that tongue
// (authored below, family by family); where a tongue's words are
// known but their local senses were not honestly authorable, the
// family is UNSEEDED — the words resolve, the senses fall back to
// en, and the fallback is VISIBLE in the resolution (fellBack),
// never silently dressed up as coverage. Magnitudes everywhere stay
// inside the en table's own vocabulary of values; nothing rebalances.
// ===========================================================================
/** The tongues the law can read — the shipped languages (i18n/languages.ts). */
export type RelicWordLocale = "en" | "es" | "pt-BR" | "ru" | "fa";
export const RELIC_WORD_LOCALES: readonly RelicWordLocale[] = ["en", "es", "pt-BR", "ru", "fa"];

/** The cooking cleaner for ONE spoken word: lowercase, letters only —
 *  the letters of ANY script (a Persian word survives it; a title's
 *  punctuation does not), diacritic marks folded away so an accented
 *  and an unaccented typing of the same word read as one word. For
 *  plain-ASCII words it produces exactly the tokens the old [^a-z]
 *  cleaner produced — English cooking is byte-identical under it. */
export function relicCleanWord(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}]/gu, "");
}

/** Family bookkeeping: each en family's FIRST word is its canonical
 *  key — the handle every locale table hangs its own words on. */
const RELIC_FAMILY_BY_KEY = new Map<string, (typeof RELIC_WORD_LEXICON)[number]>();
const RELIC_FAMILY_OF_WORD = new Map<string, string>();
for (const e of RELIC_WORD_LEXICON) {
  RELIC_FAMILY_BY_KEY.set(e.words[0], e);
  for (const w of e.words) RELIC_FAMILY_OF_WORD.set(w, e.words[0]);
}

/** One family as a locale table carries it: the family's words in
 *  that tongue, and — only when seeded — the senses authored for
 *  that tongue. Absent senses = UNSEEDED (en senses stand in). */
export interface RelicLocaleFamily {
  family: string;
  words: readonly string[];
  senses?: readonly RelicSense[];
}

// FA — Persian, seeded FIRST and for real (the owner's own example).
// Every family seeded; the senses that DIFFER from en are the ones
// Persian usage itself carries differently, gloss-noted inline.
export const RELIC_WORD_LEXICON_FA: readonly RelicLocaleFamily[] = [
  { family: "ice", words: ["یخ", "سرد", "برف", "زمستان", "سرما"], senses: [B("slow — feet freeze in the cold", "stun-movement", 1, 3), X("deep chill — the bearer's hands numb", "damage", -4, 1), B("Yalda — the longest night, spent gathered and warm", "regen", 6, 2)] },
  // Steel in Persian idiom is hardness and iron will; the BRITTLE
  // reading is English's (cold steel) and is NOT carried here — an
  // fa-written name's steel does not break. (en is untouched.)
  { family: "steel", words: ["فولاد", "آهن"], senses: [B("hard — an iron will", "defense", 8, 2)] },
  { family: "glass", words: ["شیشه", "بلور"], senses: [B("clear sight", "target-painting", 7, 2), X("brittle — glass breaks", "defense", -30, 3)] },
  { family: "stone", words: ["سنگ", "صخره"], senses: [B("sturdy", "health", 8, 2), B("stone-hearted — it shows no mercy", "attrition", 5, 2), X("heavy", "range", -4, 1)] },
  { family: "fire", words: ["آتش", "شعله", "خاکستر", "اخگر"], senses: [B("burning", "damage", 6, 3), X("scorched bearer — it burns both ways", "health", -6, 2), B("the kept flame — pure, and it guards", "aegis-cluster", 10, 2)] },
  { family: "storm", words: ["طوفان", "رعد", "برق"], senses: [B("the strike", "damage-boost", 7, 3), X("unsheltered", "block", -8, 1)] },
  { family: "blood", words: ["خون"], senses: [B("it drinks", "attrition", 6, 2), X("it drinks its bearer too", "health", -5, 2), B("blood given willingly — it does not fall back", "last-stand", 7, 2)] },
  { family: "bone", words: ["استخوان"], senses: [B("the frame", "block", 8, 2), X("bone breaks", "defense", -15, 2)] },
  { family: "thorn", words: ["خار"], senses: [B("it pricks back", "counter", 1, 2), B("a thorn in the enemy's eye — it never stops pricking", "attrition", 5, 2), X("it pricks its bearer", "health", -4, 1)] },
  // سایه (sâye), a shadow, is a BLESSING in Persian — the sheltering
  // presence over a house ("may your shadow never lessen"). The en
  // "thin in the light" bane is not a Persian reading and is not carried.
  { family: "night", words: ["شب", "تاریکی", "سایه"], senses: [B("unseen marks", "target-painting", 6, 2), B("the shadow that shelters — sâye over the house", "defense", 6, 2)] },
  { family: "dawn", words: ["طلوع", "خورشید", "طلا", "زر"], senses: [B("renewal", "regen", 10, 3), B("Mehr — the sun's covenant, kept", "aegis-cluster", 10, 2)] },
  { family: "wolf", words: ["گرگ"], senses: [B("pack hunger", "damage", 5, 2)] },
  { family: "serpent", words: ["مار"], senses: [B("venom", "attrition", 5, 2)] },
  { family: "bear", words: ["خرس"], senses: [B("the great frame", "health", 7, 2)] },
  // لرز (larz) is the shiver itself, and Persian shivers from cold
  // AND from fear — the owner's two senses hold in Persian too. The
  // idiom for the skin is chicken skin (پوست مرغی), not goose.
  { family: "goosebumps", words: ["لرز", "پوست‌مرغی", "مورمور"], senses: [B("cold — the shiver that slows", "stun-movement", 1, 3), B("scared — their hands shake", "stun-firing", 1, 2)] },
  // Persian splits en's two senses into two different words: خسیس is
  // the miser (pure bane), صرفه‌جو the thrifty one. Both are listed.
  { family: "frugal", words: ["خسیس", "صرفه‌جو"], senses: [X("miserly — it gives grudgingly", "damage", -4, 1), B("lean — light and quick", "range", 4, 1)] },
  { family: "oath", words: ["سوگند", "قسم", "عهد", "پیمان"], senses: [B("sworn", "aegis-cluster", 10, 2), X("bound", "range", -4, 1)] },
  // آرامگاه (ârâmgâh), a tomb, is literally a RESTING place — its
  // root is rest. The en bane "the dead do not mend" is a gothic
  // English reading; the Persian word leans the other way.
  { family: "grave", words: ["گور", "قبر", "آرامگاه"], senses: [B("the last word", "last-stand", 8, 2), B("ârâm — rest that restores", "regen", 8, 2)] },
  // شاه (shâh) is not only a king — it is the CALL in chess: shâh
  // mât, "the king is helpless", is where "checkmate" comes from.
  // In Persian the word for king is also how a king gets marked.
  { family: "king", words: ["شاه", "ملکه"], senses: [B("command", "damage-boost", 6, 2), B("shâh — the call that marks the king", "target-painting", 6, 2), X("proud", "defense", -6, 1)] },
  { family: "fool", words: ["احمق", "نادان", "دیوانه"], senses: [B("the fool's luck", "counter", 1, 2), B("the mad saint's clear eye", "target-painting", 6, 2), X("a fool's weapon", "damage", -5, 1)] },
  { family: "beggar", words: ["گدا", "فقیر", "درویش"], senses: [B("nothing to lose", "block", 5, 1), X("ill-fed", "health", -4, 1)] },
  // آینه (âyene), the mirror, stands on the Haft-Sīn table at the
  // New Year: light, truth, renewal. The en "thin" bane is an
  // English physical pun and is not carried.
  { family: "mirror", words: ["آینه"], senses: [B("the answer", "counter", 1, 2), B("the New Year mirror — light and renewal", "regen", 10, 2)] },
];

// ES — seeded thinly, on the same honesty rule: senses authored
// only where the en senses translate with certainty; the rest of
// the listed families are words-only (UNSEEDED → en senses).
export const RELIC_WORD_LEXICON_ES: readonly RelicLocaleFamily[] = [
  { family: "ice", words: ["hielo", "frío", "nieve", "invierno", "escarcha"], senses: [B("slow — their feet freeze", "stun-movement", 1, 3), X("deep chill — the bearer's hands numb", "damage", -4, 1)] },
  { family: "steel", words: ["acero", "hierro"], senses: [B("hard", "defense", 8, 2), X("brittle — it breaks before it bends", "defense", -30, 3)] },
  { family: "glass", words: ["vidrio", "cristal"] },
  { family: "stone", words: ["piedra", "roca"] },
  { family: "fire", words: ["fuego", "llama", "ceniza"], senses: [B("burning", "damage", 6, 3), X("scorched bearer — it burns both ways", "health", -6, 2)] },
  { family: "storm", words: ["tormenta", "trueno", "rayo"] },
  { family: "blood", words: ["sangre"], senses: [B("it drinks", "attrition", 6, 2), X("it drinks its bearer too", "health", -5, 2)] },
  { family: "bone", words: ["hueso"] },
  { family: "thorn", words: ["espina"] },
  { family: "night", words: ["noche", "sombra", "oscuro"], senses: [B("unseen marks", "target-painting", 6, 2), X("thin in the light", "block", -6, 1)] },
  { family: "dawn", words: ["amanecer", "sol", "oro"] },
  { family: "wolf", words: ["lobo"], senses: [B("pack hunger", "damage", 5, 2)] },
  { family: "serpent", words: ["serpiente"] },
  { family: "bear", words: ["oso"] },
  { family: "oath", words: ["juramento", "pacto"] },
  { family: "grave", words: ["tumba", "sepultura"] },
  { family: "king", words: ["rey", "reina"] },
  { family: "fool", words: ["tonto", "necio"] },
  { family: "beggar", words: ["mendigo", "pobre"] },
  { family: "mirror", words: ["espejo"] },
  // NOT LISTED for es: goosebumps (the everyday term is a phrase —
  // piel de gallina — not a name-word), frugal. Unlisted words read
  // by the en path or cast their shadow, as any unread word does.
];

// PT-BR — seeded thinner still: three families carry authored
// senses; the rest of the listed families are words-only.
export const RELIC_WORD_LEXICON_PT_BR: readonly RelicLocaleFamily[] = [
  { family: "ice", words: ["gelo", "frio", "neve", "inverno"], senses: [B("slow — their feet freeze", "stun-movement", 1, 3), X("deep chill — the bearer's hands numb", "damage", -4, 1)] },
  { family: "steel", words: ["aço", "ferro"] },
  { family: "glass", words: ["vidro"] },
  { family: "stone", words: ["pedra", "rocha"] },
  { family: "fire", words: ["fogo", "chama", "cinza"], senses: [B("burning", "damage", 6, 3), X("scorched bearer — it burns both ways", "health", -6, 2)] },
  { family: "storm", words: ["tempestade", "trovão", "raio"] },
  { family: "blood", words: ["sangue"] },
  { family: "bone", words: ["osso"] },
  { family: "thorn", words: ["espinho"] },
  { family: "night", words: ["noite", "sombra", "escuro"] },
  { family: "dawn", words: ["amanhecer", "sol", "ouro"] },
  { family: "wolf", words: ["lobo"], senses: [B("pack hunger", "damage", 5, 2)] },
  { family: "serpent", words: ["serpente", "cobra"] },
  { family: "bear", words: ["urso"] },
  { family: "goosebumps", words: ["arrepio"] },
  { family: "frugal", words: ["frugal"] },
  { family: "oath", words: ["juramento", "pacto"] },
  { family: "grave", words: ["túmulo", "sepultura"] },
  { family: "king", words: ["rei", "rainha"] },
  { family: "fool", words: ["tolo", "bobo"] },
  { family: "beggar", words: ["mendigo"] },
  { family: "mirror", words: ["espelho"] },
];

// RU — three families carry authored senses; the rest listed are
// words-only. (мурашки, "little ants", is the goosebumps word —
// listed; its senses stand in from en, where they read the same.)
export const RELIC_WORD_LEXICON_RU: readonly RelicLocaleFamily[] = [
  { family: "ice", words: ["лёд", "холод", "снег", "зима", "мороз"], senses: [B("slow — their feet freeze", "stun-movement", 1, 3), X("deep chill — the bearer's hands numb", "damage", -4, 1)] },
  { family: "steel", words: ["сталь", "железо"] },
  { family: "glass", words: ["стекло"] },
  { family: "stone", words: ["камень", "скала"] },
  { family: "fire", words: ["огонь", "пламя", "пепел"] },
  { family: "storm", words: ["гроза", "гром", "молния", "буря"] },
  { family: "blood", words: ["кровь"], senses: [B("it drinks", "attrition", 6, 2), X("it drinks its bearer too", "health", -5, 2)] },
  { family: "bone", words: ["кость"] },
  { family: "thorn", words: ["шип", "колючка"] },
  { family: "night", words: ["ночь", "тьма", "тень"] },
  { family: "dawn", words: ["рассвет", "солнце", "золото"] },
  { family: "wolf", words: ["волк"], senses: [B("pack hunger", "damage", 5, 2)] },
  { family: "serpent", words: ["змея", "змей"] },
  { family: "bear", words: ["медведь"] },
  { family: "goosebumps", words: ["мурашки"] },
  { family: "frugal", words: ["скупой", "бережливый"] },
  { family: "oath", words: ["клятва", "присяга"] },
  { family: "grave", words: ["могила", "гроб"] },
  { family: "king", words: ["король", "царь"] },
  { family: "fool", words: ["дурак", "глупец"] },
  { family: "beggar", words: ["нищий", "бедняк"] },
  { family: "mirror", words: ["зеркало"] },
];

/** Every locale's table in one record — the ledger the coverage is
 *  graded against. en is derived from the reference lexicon itself,
 *  so the two can never drift apart. */
export const RELIC_LOCALE_LEXICONS: Readonly<Record<RelicWordLocale, readonly RelicLocaleFamily[]>> = {
  en: RELIC_WORD_LEXICON.map((e) => ({ family: e.words[0], words: e.words, senses: e.senses })),
  es: RELIC_WORD_LEXICON_ES,
  "pt-BR": RELIC_WORD_LEXICON_PT_BR,
  ru: RELIC_WORD_LEXICON_RU,
  fa: RELIC_WORD_LEXICON_FA,
};

interface RelicLocaleHit {
  family: string;
  /** The locale's own authored senses, or null when UNSEEDED. */
  senses: readonly RelicSense[] | null;
}
function buildLocaleIndex(families: readonly RelicLocaleFamily[]): Map<string, RelicLocaleHit> {
  const m = new Map<string, RelicLocaleHit>();
  for (const f of families) {
    for (const w of f.words) {
      const key = relicCleanWord(w);
      if (key && !m.has(key)) m.set(key, { family: f.family, senses: f.senses ?? null });
    }
  }
  return m;
}
const RELIC_LOCALE_INDEX: Readonly<Record<Exclude<RelicWordLocale, "en">, Map<string, RelicLocaleHit>>> = {
  es: buildLocaleIndex(RELIC_WORD_LEXICON_ES),
  "pt-BR": buildLocaleIndex(RELIC_WORD_LEXICON_PT_BR),
  ru: buildLocaleIndex(RELIC_WORD_LEXICON_RU),
  fa: buildLocaleIndex(RELIC_WORD_LEXICON_FA),
};

// ---------------------------------------------------------------------------
// THE GOVERNING SWITCH — ONE LINE, and it is a PENCIL: the owner has
// NOT ruled which tongue governs a name. The default this build
// ships: the senses are drawn from THE LANGUAGE THE NAME IS WRITTEN
// IN. If the owner rules otherwise (e.g. the keeper's account tongue
// governs), this one value — and the ladder under it — is the whole
// change.
// ---------------------------------------------------------------------------
export const RELIC_NAME_SENSES_GOVERN: "name-language" = "name-language";

/** Which tongue's senses govern a spoken name, under
 *  RELIC_NAME_SENSES_GOVERN. The ladder, in order:
 *    1. The script, when it is decisive: Arabic script → fa,
 *       Cyrillic → ru.
 *    2. A word only ONE other tongue knows (and en does not) →
 *       that tongue.
 *    3. The keeper's account locale, when a caller supplies it.
 *    4. English — the reference tongue. */
export function governingRelicLocale(name: string, accountLocale?: string | null): RelicWordLocale {
  if (/[\u0600-\u06FF\u0750-\u077F]/.test(name)) return "fa";
  if (/[\u0400-\u04FF]/.test(name)) return "ru";
  const words = name.toLowerCase().split(/\s+/).map(relicCleanWord).filter(Boolean);
  const seen = new Set<RelicWordLocale>();
  for (const w of words) {
    if (RELIC_WORD_INDEX.has(w)) continue;
    for (const loc of ["es", "pt-BR", "ru", "fa"] as const) {
      if (RELIC_LOCALE_INDEX[loc].has(w)) seen.add(loc);
    }
  }
  if (seen.size === 1) return [...seen][0];
  if (accountLocale && (RELIC_WORD_LOCALES as readonly string[]).includes(accountLocale)) {
    return accountLocale as RelicWordLocale;
  }
  return "en";
}

/** The ENGLISH reading of a word — direct, then dug: its trimmed
 *  forms (goosebump, frugally) and its two halves (goose+bumps),
 *  because a word is read fully before the law calls it unreadable.
 *  This is the reference reading, byte-for-byte the law as it stood
 *  before senses were keyed by locale; the digging (suffix trims,
 *  compound splits) is ENGLISH morphology and is applied to no
 *  other tongue — other locales read their words whole. */
function enSenses(word: string): { senses: readonly RelicSense[]; family: string } | null {
  const direct = RELIC_WORD_INDEX.get(word);
  if (direct) return { senses: direct, family: RELIC_FAMILY_OF_WORD.get(word) ?? word };
  for (const suf of ["ing", "ed", "es", "s", "ly", "er", "est"]) {
    if (word.length > suf.length + 2 && word.endsWith(suf)) {
      const baseWord = word.slice(0, -suf.length);
      const base = RELIC_WORD_INDEX.get(baseWord);
      if (base) return { senses: base, family: RELIC_FAMILY_OF_WORD.get(baseWord) ?? baseWord };
    }
  }
  for (let i = 3; i < word.length - 2; i++) {
    const aWord = word.slice(0, i);
    const a = RELIC_WORD_INDEX.get(aWord);
    const b = RELIC_WORD_INDEX.get(word.slice(i));
    if (a && b) return { senses: [...a, ...b], family: RELIC_FAMILY_OF_WORD.get(aWord) ?? aWord };
  }
  return null;
}

/** The senses a word carries in the REFERENCE tongue (en). Kept as
 *  the plain accessor it has always been — its results are
 *  unchanged by the locale law. */
export function sensesForWord(word: string): readonly RelicSense[] | null {
  return enSenses(word)?.senses ?? null;
}

/** One word's reading under a governing locale: the senses it
 *  fires, the tongue those senses belong to, the family it read
 *  as, and — the honest seam made visible — whether the governing
 *  tongue had no seeded sense of its own and en stands in. */
export interface RelicWordResolution {
  senses: readonly RelicSense[];
  senseLocale: RelicWordLocale;
  family: string;
  fellBack: boolean;
}

/** Resolve one name word under a governing locale (the word is
 *  run through the cooking cleaner first, so any spoken form —
 *  accented, ZWNJ-joined, unleaned — reads the same):
 *  the locale's own seeded senses first; an UNSEEDED family's
 *  words resolve to the en family's senses (fellBack); a word the
 *  locale does not know at all falls to the en reading (fellBack);
 *  a word no tongue knows returns null — its shadow fills in. */
export function resolveWordSenses(word: string, locale: RelicWordLocale): RelicWordResolution | null {
  const w = relicCleanWord(word);
  if (!w) return null;
  if (locale !== "en") {
    const hit = RELIC_LOCALE_INDEX[locale].get(w);
    if (hit) {
      if (hit.senses) return { senses: hit.senses, senseLocale: locale, family: hit.family, fellBack: false };
      const fam = RELIC_FAMILY_BY_KEY.get(hit.family);
      if (fam) return { senses: fam.senses, senseLocale: "en", family: hit.family, fellBack: true };
    }
    const en = enSenses(w);
    if (en) return { senses: en.senses, senseLocale: "en", family: en.family, fellBack: true };
    return null;
  }
  const en = enSenses(w);
  return en ? { senses: en.senses, senseLocale: "en", family: en.family, fellBack: false } : null;
}

/** The law's last layer (PENCIL mechanism; the FACT that something
 *  always comes is ruled): a word that still won't read casts its
 *  shadow — the weakest rung of one lever, fixed by the word itself,
 *  the same shadow for the same word everywhere. */
function shadowSense(word: string): RelicSense {
  const rng = relicMulberry32(relicHashSeed(`shadow:${word}`));
  const def = pickWeighted(rng, RELIC_LEVERS, RELIC_LEVERS.map((l) => leverDrawWeight(l)));
  return { gloss: "its shadow — a faint, strange gift", lever: def.id, magnitude: def.rungs[0].mag, bane: false, potency: 0 };
}

/** Fire ONE sense of a word (the law's pick, from the cooking
 *  seed), read under the name's governing locale. */
function fireWordSense(rng: () => number, word: string, locale: RelicWordLocale): RelicSense {
  const senses = resolveWordSenses(word, locale)?.senses;
  if (!senses || senses.length === 0) return shadowSense(word);
  return senses[Math.floor(rng() * senses.length)];
}

/** Fire the name's senses, word by word. A sense DOUBLED in the name
 *  — carried by two or more of its words — fires with certainty: the
 *  name insists on it (ice + cold is emphatically cold). Every other
 *  word fires by the law's seeded pick among its senses. */
function fireNameSenses(rng: () => number, words: string[], locale: RelicWordLocale): { word: string; sense: RelicSense }[] {
  const lists = words.map((w) => resolveWordSenses(w, locale)?.senses ?? []);
  const counts = new Map<string, number>();
  for (const list of lists) for (const sense of list) counts.set(sense.gloss, (counts.get(sense.gloss) ?? 0) + 1);
  return words.map((word, i) => {
    const list = lists[i];
    const insisted = list.find((sense) => (counts.get(sense.gloss) ?? 0) >= 2);
    if (insisted) return { word, sense: insisted };
    return { word, sense: fireWordSense(rng, word, locale) };
  });
}

/** Scope/trigger a name component rides — the lever's own first
 *  honest doors (binary stuns proc on hit, as they always have). */
function senseSeat(def: RelicLeverDef): { scope: RelicScope; trigger: RelicTrigger } {
  const scopeKind = def.scopes[0];
  const scope: RelicScope = { kind: scopeKind };
  if (scopeKind === "kind" || scopeKind === "aura") scope.troopKind = TROOP_KINDS[0];
  if (scopeKind === "flank") scope.flank = "the west flank";
  const kind = def.triggers[0];
  const trigger: RelicTrigger = { kind };
  if (kind === "onHit") trigger.pct = 20;
  if (kind === "threshold") trigger.pct = 50;
  return { scope, trigger };
}

function senseAttribute(sense: RelicSense, share: number): RelicAttribute {
  const def = RELIC_LEVER_BY_ID[sense.lever];
  const { scope, trigger } = senseSeat(def);
  // Bookkeeping rung: the ladder step nearest the dealt magnitude.
  let rung = 0;
  for (let i = 0; i < def.rungs.length; i++) if (Math.abs(def.rungs[i].mag) <= Math.abs(sense.magnitude)) rung = i;
  return { lever: sense.lever, scope, trigger, magnitude: sense.magnitude, rung, share, source: "name" };
}

/** COOKING (forge doc §9): the three attributes a naming attaches —
 *  one from the relic's barrel (bought at the cooking share of its
 *  purse, under its purse ceiling), two from the name's meanings.
 *  The power attribute is the strongest gift the fired senses carry;
 *  the second is the law's pick among the rest — boon or bane, the
 *  keeper does not choose. Duplicate components merge: the power
 *  deepens instead of splitting. Deterministic per (relic, name) —
 *  cooking happens once, and there is no re-roll vector. */
export function cookAttributes(
  rec: RelicRecord,
  keeperName: string,
  opts?: { accountLocale?: string | null },
): RelicAttribute[] {
  const rng = relicMulberry32(relicHashSeed(`cook:${rec.id}:${keeperName}`));
  const purse = RELIC_CONFIG.purses.find((p) => p.id === rec.purseTier) ?? RELIC_CONFIG.purses[0];
  const barrelAttr = drawAttribute(rng, Math.max(20, Math.round(rec.purse * RELIC_CONFIG.cookBarrelShare)), {
    leverPool: barrelLeversOf(rec),
    pctCeilingRung: purse.pctCeilingRung,
  });
  barrelAttr.share = RELIC_CONFIG.cookShares.barrel;
  barrelAttr.source = "barrel";

  // The name's words, cleaned by LETTERS of any script — the old
  // [^a-z] cleaner erased every non-Latin word before the law could
  // read it (a Persian name cooked as zero words, and threw). The
  // name's senses are read under its GOVERNING locale (the switch
  // above): the tongue the name is written in, per the ladder.
  const words = keeperName.toLowerCase().split(/\s+/).map(relicCleanWord).filter(Boolean);
  const locale = governingRelicLocale(keeperName, opts?.accountLocale);
  // THE LAW IS TOTAL even when nothing in the name survives as a
  // word (digits, symbols): the name's own shadow speaks for it.
  const fired: { word: string; sense: RelicSense }[] =
    words.length > 0
      ? fireNameSenses(rng, words, locale)
      : [{ word: keeperName, sense: shadowSense(keeperName) }];
  // Power: the strongest fired gift (a name of pure banes makes its
  // biggest bane the power — bane or fame, the law does not flinch).
  let powerIdx = 0;
  for (let i = 1; i < fired.length; i++) if (fired[i].sense.potency > fired[powerIdx].sense.potency) powerIdx = i;
  const power = fired[powerIdx];
  const rest = fired.filter((_, i) => i !== powerIdx);
  // Second: the law's pick among what else fired. A duplicate of the
  // power's component merges into it instead of splitting the slot:
  // numeric magnitudes deepen ×1.5; a binary gift (a stun) simply
  // IS — it cannot be more binary — and the pick moves on.
  let powerSense: RelicSense = power.sense;
  let second: RelicSense | null = null;
  const deepen = (s: RelicSense): RelicSense => {
    const def = RELIC_LEVER_BY_ID[s.lever];
    if (def.unit === "special") return s;
    return { ...s, magnitude: Math.round(s.magnitude * 1.5 * 100) / 100 };
  };
  while (rest.length > 0 && second === null) {
    const pick = rest.splice(Math.floor(rng() * rest.length), 1)[0];
    if (pick.sense.lever === powerSense.lever && pick.sense.bane === powerSense.bane) {
      powerSense = deepen(powerSense);
    } else {
      second = pick.sense;
    }
  }
  if (second === null) {
    // A one-word name (or every other word a duplicate of the power):
    // re-read the power's word for a sense it hasn't fired; failing
    // that, its shadow fills the slot. The law never comes up empty.
    const untried = (resolveWordSenses(power.word, locale)?.senses ?? []).filter((x) => x !== power.sense && x.lever !== powerSense.lever);
    second = untried.length > 0 ? untried[Math.floor(rng() * untried.length)] : shadowSense(power.word);
  }
  return [
    barrelAttr,
    senseAttribute(powerSense, RELIC_CONFIG.cookShares.power),
    senseAttribute(second, RELIC_CONFIG.cookShares.second),
  ];
}

/**
 * NAMING IS COOKING (forge doc §9; owner rulings, Nov 3 2026). The
 * relic came to the keeper RAW — unnamed, attributeless, its tribute
 * unfixed randomness. The speaking of its THREE-WORD name (at most
 * three words — first, middle, last — and NO suffix or title anywhere
 * in it, RELIC_CONFIG.nameForbiddenTokens, judged case- and
 * punctuation-insensitively; the word shape judged on the cleaned,
 * untruncated string, so a four-word name refuses even when it is
 * short; the stored name takes the squad pattern's hygiene) is the
 * cooking: the relic's three attributes attach at this moment — one
 * from its barrel's attached attributes, two from the name's
 * meanings (cookAttributes) — the hidden fourth is born unleaned,
 * and the relic becomes the keeper's: never sold, traded, gifted, or
 * wagered from this day. Naming is ONCE and PERMANENT (Oct 22 2026
 * law stands): the naming is recorded {from, to, at} in renames (its
 * only entry, ever) and keeperName is set — the mark that closes the
 * door. Every refusal changes nothing. Owner-only by construction:
 * the verb acts on this state's own Vault.
 */
export function renameRelic(
  state: GameState,
  relicId: string,
  rawName: string,
  now: number,
  accountLocale?: string | null,
): { ok: boolean; error?: string; name?: string } {
  const rec = relicById(state, relicId);
  if (!rec) return { ok: false, error: "No such relic in your Vault." };
  if (rec.keeperName) {
    return { ok: false, error: `It is named — ${rec.keeperName} — and a spoken name is not changeable.` };
  }
  // Cleaned exactly as the squad pattern cleans, before its char cap,
  // so the word law judges the name the keeper actually spoke.
  const cleaned = (typeof rawName === "string" ? rawName : "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = cleaned ? cleaned.split(" ") : [];
  if (words.length === 0) return { ok: false, error: "That leaves nothing to speak. Give it letters." };
  if (words.length > RELIC_CONFIG.nameMaxWords) {
    return {
      ok: false,
      error: `A name is at most ${RELIC_CONFIG.nameMaxWords} words — first, middle, last. No more.`,
    };
  }
  for (const w of words) {
    const token = w.toLowerCase().replace(/[^a-z]/g, "");
    if (token && RELIC_CONFIG.nameForbiddenTokens.includes(token)) {
      return { ok: false, error: `No titles, no suffixes — "${w}" comes off. A name is first, middle, last.` };
    }
  }
  const name = sanitizeSquadName(typeof rawName === "string" ? rawName : "");
  if (!name) return { ok: false, error: "That leaves nothing to speak. Give it letters." };
  if (name === rec.name) return { ok: false, error: `It already answers to ${rec.name}.` };
  const from = rec.name;
  if (!Array.isArray(rec.renames)) rec.renames = [];
  rec.renames.push({ from, to: name, at: now });
  if (from) rec.nameHistory.push(from);
  rec.keeperName = name;
  rec.name = name;
  // THE COOKING (forge doc §9): the attributes attach NOW — one from
  // the barrel, two from the name's meanings — and the hidden fourth
  // is born, unleaned, waiting for its first carrier. Before this
  // line the relic carried nothing at all.
  rec.attributes = cookAttributes(rec, name, { accountLocale });
  rec.hidden = { heroId: null, lever: null, xp: 0, magnitude: 0 };
  return { ok: true, name };
}

// ===========================================================================
// VIEWS — what may be serialized, and what may NEVER be
// ===========================================================================
/** The owner's inventory view of one relic: everything about the relic
 *  EXCEPT its hidden experience and its reading book. Attributes,
 *  tributes and history are the owner's to read — XP is the Oracle's.
 *  The relic's KIND rides on the record itself, so the shelf can read
 *  the reason for its power straight off the card (forge doc §8). */
/** The owner-facing shape of a relic (forge doc §9): the XP, the
 *  readings book and THE HIDDEN FOURTH never serialize. A RAW relic
 *  shows no attributes (it has none). A COOKED relic's attributes are
 *  VEILED until an Oracle reads it to this holder — the view carries
 *  the count and the veil flag, never the attributes themselves;
 *  after the reading they are shown whole, permanently. */
export interface RelicPublicView extends Omit<RelicRecord, "xp" | "readings" | "hidden" | "attributes"> {
  attributes: RelicAttribute[];
  /** True while the relic is raw (unnamed, attributeless, nobody's). */
  raw: boolean;
  /** True while a cooked relic's attributes await an Oracle reading. */
  veiled: boolean;
  /** How many attributes the relic carries (3 once cooked). */
  attributeCount: number;
}
export function relicPublicView(rec: RelicRecord): RelicPublicView {
  const { xp: _xp, readings: _readings, hidden: _hidden, ...pub } = rec;
  void _xp; void _readings; void _hidden;
  const raw = isRawRelic(rec);
  const veiled = !raw && rec.revealedAt === undefined;
  const view = JSON.parse(JSON.stringify(pub)) as RelicPublicView;
  view.raw = raw;
  view.veiled = veiled;
  view.attributeCount = rec.attributes.length;
  view.attributes = veiled || raw ? [] : (JSON.parse(JSON.stringify(rec.attributes)) as RelicAttribute[]);
  return view;
}

/** VAULT RIPENING, spent (forge doc §9): every full threshold of
 *  name-experience deepens ONE of the name's own two attributes by a
 *  growth point, rotating — the barrel attribute is the barrel's and
 *  never ripens. No-nerf bookkeeping rides deepenAttribute. */
export function ripenNameAttributes(rec: RelicRecord): void {
  if (!isCookedRelic(rec)) return;
  const banked = Math.floor((rec.nameXp ?? 0) / RELIC_CONFIG.ripenThreshold);
  const spent = rec.ripenSteps ?? 0;
  if (banked <= spent) return;
  const nameAttrs = rec.attributes.filter((a) => a.source === "name");
  if (nameAttrs.length === 0) { rec.ripenSteps = banked; return; }
  for (let i = spent; i < banked; i++) deepenAttribute(nameAttrs[i % nameAttrs.length], 1);
  rec.ripenSteps = banked;
}
/** The whole relics block as publicState ships it. */
export function relicsPublicView(state: GameState): RelicsState {
  const rs = ensureRelics(state);
  return {
    ...rs,
    relics: rs.relics.map((r) => relicPublicView(r) as unknown as RelicRecord),
    incubation: rs.incubation ? { ...rs.incubation } : null,
    lastReveal: rs.lastReveal ? { ...rs.lastReveal } : null,
  };
}

// ===========================================================================
// THE ORACLE READING — the only door to a relic's experience
// ===========================================================================
export interface RelicReadingResult {
  ok: boolean;
  error?: string;
  /** The relic's experience — returned ONLY here, only to the holder. */
  xp?: number;
  /** Favor actually charged. */
  favorCharged?: number;
  /** Favor the NEXT reading of this relic (same holder, same window) costs. */
  nextCost?: number;
  /** The Oracle's plain line about where the relic stands. */
  line?: string;
  /** THE REVEAL (forge doc §9): set on the first reading of a
   *  cooked relic — its attributes, now permanently the holder's to
   *  see (the public view shows them from revealedAt on). */
  revealedNow?: boolean;
  attributes?: RelicAttribute[];
}

function holderKeyOf(state: GameState): string {
  return state.gameId ?? "0";
}
/** The favor a reading of this relic costs THIS holder right now:
 *  base × 2 per reading of the same relic inside the window, capped. */
export function relicReadingCost(state: GameState, relicId: string, now: number): number {
  const rec = relicById(state, relicId);
  if (!rec) return RELIC_CONFIG.readingBaseFavor;
  const mine = (rec.readings?.[holderKeyOf(state)] ?? []).filter((r) => now - r.at < RELIC_CONFIG.readingWindowMs);
  return Math.min(RELIC_CONFIG.readingMaxFavor, RELIC_CONFIG.readingBaseFavor * Math.pow(2, mine.length));
}

/**
 * Get a relic READ by an Oracle. Holder-bound: the favor comes off the
 * HOLDER's standing with that Oracle, the answer is spoken to the holder
 * alone, and nothing about the reading transfers with the relic — a new
 * holder pays his own favor for his own reading (his book starts empty).
 * Repeat readings inside the window escalate (relicReadingCost), which is
 * what stops a man tapping her shoulder before every little move.
 */
export function readRelic(state: GameState, relicId: string, oracleId: OracleId, now: number): RelicReadingResult {
  const rec = relicById(state, relicId);
  if (!rec) return { ok: false, error: "No such relic in your Vault." };
  // THE ORACLE'S LAW (forge doc §9 — hard): a RAW relic cannot be
  // read. The Oracle reads names; it has no name. The refusal names
  // what is missing, in plain words, before any favor is weighed.
  if (isRawRelic(rec)) {
    return { ok: false, error: "She cannot read what has no name. Name it first — the Oracle reads names." };
  }
  if (!hasMetOracle(state, oracleId)) return { ok: false, error: "You have not met this Oracle. She does not know you." };
  const cost = relicReadingCost(state, relicId, now);
  if (favorOf(state, oracleId) < cost) {
    return { ok: false, error: `She would read it for ${cost} favor. Your standing holds ${favorOf(state, oracleId)}.` };
  }
  const charged = chargeFavor(state, oracleId, cost);
  const key = holderKeyOf(state);
  if (!rec.readings) rec.readings = {};
  rec.readings[key] = [...(rec.readings[key] ?? []).filter((r) => now - r.at < RELIC_CONFIG.readingWindowMs), { at: now, oracleId }];
  // THE REVEAL (forge doc §9): the first reading of a cooked relic
  // opens its attributes to its holder, permanently; the reading
  // also feeds the name's ripening (a kept name gathers by being read).
  const revealedNow = rec.revealedAt === undefined;
  if (revealedNow) rec.revealedAt = now;
  rec.nameXp = (rec.nameXp ?? 0) + RELIC_CONFIG.ripenPerReading;
  ripenNameAttributes(rec);
  const xp = rec.xp;
  const line = xp <= 0
    ? "It has not spoken yet. Carry it into a fight — a relic's experience is written in tributes, nowhere else."
    : xp < 40
      ? "It has begun to speak. There is more in it than you have heard."
      : xp < 120
        ? "It has a name in the reports now. What it is becoming, it is becoming on purpose — yours."
        : "This one is old in the ways that matter. Feed it or lay it down for an heir; it has earned either.";
  return {
    ok: true,
    xp,
    favorCharged: charged,
    nextCost: relicReadingCost(state, relicId, now),
    line,
    ...(revealedNow
      ? { revealedNow: true, attributes: JSON.parse(JSON.stringify(rec.attributes)) as RelicAttribute[] }
      : {}),
  };
}

// ===========================================================================
// THE FOLD — carried relics → the battle stamp (forge doc §5, vault §10:
// attributes fold ONCE at battle entry; the engine only multiplies).
// ===========================================================================
interface FoldAcc {
  power: number;
  foePower: number;
  self: number;
  foeCas: number;
  conditional?: "losing";
  mendFamily?: "hp" | "shield";
}
const NO_FOLD: FoldAcc = { power: 1, foePower: 1, self: 1, foeCas: 1 };

/** One attribute's fold at the B4 layer. Scope reads as the share of the
 *  force the attribute rides (scopeFactors); on-hit triggers fold at
 *  expected value (proc chance × burst); threshold triggers fold as
 *  conditional-on-losing parts; event/control levers map to the measured
 *  effects this layer honestly has (see the header note). */
export function attributeFold(attr: RelicAttribute): FoldAcc {
  const s = RELIC_CONFIG.scopeFactors[attr.scope.kind] ?? 1;
  const m = attr.magnitude;
  let ev = 1;
  let conditional: "losing" | undefined;
  if (attr.trigger.kind === "onHit") ev = (attr.trigger.pct ?? 10) / 100;
  if (attr.trigger.kind === "threshold") conditional = "losing";
  const out: FoldAcc = { ...NO_FOLD, conditional };
  switch (attr.lever) {
    case "damage": out.power = 1 + (m / 100) * s * ev; break;
    case "damage-boost": out.power = 1 + (m / 100) * s * ev; break;
    case "attrition": out.foeCas = 1 + (m / 100) * s * ev; break;
    case "range": out.power = 1 + (m / 100) * RELIC_CONFIG.rangePowerFactor * s * ev; break;
    case "target-painting": out.foeCas = 1 + (m / 100) * s * ev; break;
    case "defense": out.self = 1 - (m / 100) * s * ev; break;
    case "health":
      out.power = 1 + (m / 100) * RELIC_CONFIG.healthPowerFactor * s * ev;
      out.self = 1 - (m / 100) * RELIC_CONFIG.healthCasFactor * s * ev;
      break;
    case "block": out.self = 1 - (m / 100) * s * ev; break;
    case "regen":
      out.self = 1 - Math.min(RELIC_CONFIG.mendCasCap, m * RELIC_CONFIG.mendCasPerPoint) * s * ev;
      out.mendFamily = "hp";
      break;
    case "aegis-cluster":
      out.self = 1 - Math.min(RELIC_CONFIG.mendCasCap, m * RELIC_CONFIG.mendCasPerPoint) * s * ev;
      out.mendFamily = "shield";
      break;
    case "aegis-surge": out.self = 1 - (m / 100) * s; out.conditional = "losing"; break;
    case "last-stand": out.power = 1 + (m / 100) * s; out.conditional = "losing"; break;
    case "stun-firing": out.foeCas = 1 - RELIC_CONFIG.stunFiringCasCut * s; break;
    case "stun-movement": out.foePower = 1 - RELIC_CONFIG.stunMovementPowerCut * s; break;
    case "displacement":
      out.foeCas = 1 - RELIC_CONFIG.displacementCasPerShare * (m / 100) * s;
      out.foePower = 1 - RELIC_CONFIG.displacementPowerPerShare * (m / 100) * s;
      break;
    default: break; // flank-denial / denials / counter / reincarnation: stamp-level, below
  }
  return out;
}

interface PartWork {
  part: RelicFoldPart;
  rec: RelicRecord;
  attr: RelicAttribute;
}

/** How a relic is spoken of in a fight report. A raw relic has no
 *  name — reports call it what it is, never nothing. */
function foldDisplayName(rec: RelicRecord): string {
  return rec.name || "a raw relic";
}

function partsFor(rec: RelicRecord, foldSeed = ""): PartWork[] {
  const out: PartWork[] = [];
  // A RAW relic carried into a fight speaks with UNFIXED RANDOMNESS
  // (forge doc §9): an ephemeral attribute set dealt from its barrel
  // at its purse, seeded per battle composition and NEVER persisted —
  // the next fight deals it differently, because nothing about it is
  // settled until it is named. A cooked relic folds its own record.
  const attrs = isRawRelic(rec)
    ? drawAttributeSet(
        relicMulberry32(relicHashSeed(`rawfold:${rec.id}:${foldSeed}`)),
        RELIC_CONFIG.purses.find((p) => p.id === rec.purseTier) ?? RELIC_CONFIG.purses[0],
        barrelLeversOf(rec),
      )
    : rec.attributes;
  const displayName = foldDisplayName(rec);
  for (const attr of attrs) {
    const f = attributeFold(attr);
    out.push({
      rec,
      attr,
      part: {
        relicId: rec.id,
        relicName: displayName,
        lever: attr.lever,
        magnitude: attr.magnitude,
        powerMult: f.power,
        foePowerMult: f.foePower,
        selfCasMult: f.self,
        foeCasMult: f.foeCas,
        conditional: f.conditional,
        mendFamily: f.mendFamily,
      },
    });
    // A rider is a small bend of its own, riding the bearer. The
    // rider's PRESENCE is the condition, never the host's kind (owner
    // ruling, Oct 27 03:26: a rider seated anywhere but a counter
    // still FIGHTS — making it silent is a nerf, and the No-Nerf Law
    // forbids it). A counter-born rider folds exactly as it always
    // did — same part, same seat. (The migration strikes riders whose
    // host re-homes off Counter — forge doc §8 — but any rider a
    // record legitimately carries folds.)
    if (attr.rider) {
      const riderAttr: RelicAttribute = {
        lever: attr.rider.lever, scope: { kind: "hero" }, trigger: { kind: "always" },
        magnitude: attr.rider.magnitude, rung: 0, share: 0,
      };
      const rf = attributeFold(riderAttr);
      out.push({
        rec,
        attr: riderAttr,
        part: {
          relicId: rec.id, relicName: displayName, lever: attr.rider.lever, magnitude: riderAttr.magnitude,
          powerMult: rf.power, foePowerMult: rf.foePower, selfCasMult: rf.self, foeCasMult: rf.foeCas,
          mendFamily: rf.mendFamily,
        },
      });
    }
  }
  // THE HIDDEN FOURTH rides when its leaning hero carries the relic:
  // a real part in the fold (its effect is real), flagged hidden so
  // counters never target or speak for it, no tribute line measures
  // it, and no view lists it (forge doc §9).
  const h = rec.hidden;
  if (h && h.lever && h.heroId !== null && h.heroId === rec.rackedHeroId) {
    const seat = senseSeat(RELIC_LEVER_BY_ID[h.lever]);
    const synthetic: RelicAttribute = {
      lever: h.lever, magnitude: h.magnitude, scope: seat.scope, trigger: seat.trigger, rung: 0, share: 0,
    };
    const f = attributeFold(synthetic);
    out.push({
      rec,
      attr: synthetic,
      part: {
        relicId: rec.id,
        relicName: displayName,
        lever: synthetic.lever,
        magnitude: synthetic.magnitude,
        powerMult: f.power,
        foePowerMult: f.foePower,
        selfCasMult: f.self,
        foeCasMult: f.foeCas,
        conditional: f.conditional,
        mendFamily: f.mendFamily,
        hidden: true,
      },
    });
  }
  return out;
}

function stampOf(recs: RelicRecord[], work: PartWork[]): RelicFoldStamp {
  let risenShare = 0;
  let flankDenial = false;
  // Read off the WORK, not the records: a raw relic's ephemeral set
  // and a cooked relic's hidden part ride in the work, and their
  // event levers count exactly like any other's (silently, for the
  // hidden one — a share is a number, not a name).
  for (const w of work) {
    const attr = w.attr;
    if (attr.lever === "reincarnation") {
      risenShare = Math.max(risenShare, (attr.magnitude / 100) * (RELIC_CONFIG.scopeFactors[attr.scope.kind] ?? 1));
    }
    if (attr.lever === "flank-denial") flankDenial = true;
  }
  return {
    relicIds: recs.map((r) => r.id),
    parts: work.map((w) => w.part),
    flankDenial,
    risenShare,
    counterLines: [],
  };
}

/**
 * Build BOTH sides' fold stamps from their carried relics, resolving the
 * cross-side effects here (the only place both lists exist):
 *  • COUNTERS speak in purse order (the heavier relic's unmaking lands
 *    first): magnitude 1 unmakes the foe attribute with the largest purse
 *    share; magnitude 2 unmakes a whole foe relic (its fattest). A counter
 *    with nothing across from it does not speak.
 *  • DENIALS starve the foe's mending: the strongest suppression per
 *    family scales the foe parts' mitigation (typed: Regen-Denial touches
 *    HP mending only, Aegis-Denial shield mending only).
 */
export function buildRelicFoldPair(own: RelicRecord[], foe: RelicRecord[], foldSeed = ""): { own: RelicFoldStamp; foe: RelicFoldStamp } {
  const ownWork = own.flatMap((r) => partsFor(r, foldSeed));
  const foeWork = foe.flatMap((r) => partsFor(r, foldSeed));
  const ownStamp = stampOf(own, ownWork);
  const foeStamp = stampOf(foe, foeWork);

  // ---- counters (purse order across both sides) ----
  const counters: { mine: PartWork[]; theirs: PartWork[]; myStamp: RelicFoldStamp; attr: RelicAttribute; rec: RelicRecord }[] = [];
  // Hidden parts neither wield a counter nor can be unmade by one —
  // either would write the fourth attribute into a report line.
  for (const w of ownWork) if (w.attr.lever === "counter" && !w.part.hidden) counters.push({ mine: ownWork, theirs: foeWork, myStamp: ownStamp, attr: w.attr, rec: w.rec });
  for (const w of foeWork) if (w.attr.lever === "counter" && !w.part.hidden) counters.push({ mine: foeWork, theirs: ownWork, myStamp: foeStamp, attr: w.attr, rec: w.rec });
  counters.sort((a, b) => b.rec.purseRecorded - a.rec.purseRecorded);
  for (const c of counters) {
    const targets = c.theirs.filter((w) => w.attr.lever !== "counter" && !w.part.hidden);
    if (targets.length === 0) continue;
    const rider = c.attr.rider ? `${leverLabel(c.attr.rider.lever)} +${c.attr.rider.magnitude}` : undefined;
    if (c.attr.magnitude >= 2) {
      // Unmake the whole relic: the foe relic with the fattest recorded purse.
      const byRelic = new Map<string, PartWork[]>();
      for (const w of targets) byRelic.set(w.rec.id, [...(byRelic.get(w.rec.id) ?? []), w]);
      let fattest: PartWork[] | null = null;
      for (const group of byRelic.values()) {
        if (!fattest || group[0].rec.purseRecorded > fattest[0].rec.purseRecorded) fattest = group;
      }
      if (!fattest) continue;
      for (const w of fattest) c.theirs.splice(c.theirs.indexOf(w), 1);
      c.myStamp.counterLines.push({ relicId: c.rec.id, relicName: foldDisplayName(c.rec), targetName: foldDisplayName(fattest[0].rec), scope: "relic", unmade: fattest.length, rider });
    } else {
      // Unmake one attribute: the largest purse share across the field.
      const target = targets.reduce((a, b) => (b.attr.share > a.attr.share ? b : a), targets[0]);
      c.theirs.splice(c.theirs.indexOf(target), 1);
      c.myStamp.counterLines.push({ relicId: c.rec.id, relicName: foldDisplayName(c.rec), targetName: foldDisplayName(target.rec), scope: "attribute", targetLever: leverLabel(target.attr.lever), unmade: 1, rider });
    }
  }
  ownStamp.parts = ownWork.map((w) => w.part);
  foeStamp.parts = foeWork.map((w) => w.part);

  // ---- denials (strongest suppression per family, typed) ----
  const deny = (mine: PartWork[], theirs: PartWork[]) => {
    for (const fam of ["hp", "shield"] as const) {
      const lever: RelicLeverId = fam === "hp" ? "regen-denial" : "aegis-denial";
      const deniers = mine.filter((w) => w.attr.lever === lever);
      if (deniers.length === 0) continue;
      const supp = Math.max(...deniers.map((w) => w.attr.magnitude)) / 100;
      for (const w of theirs) {
        if (w.part.mendFamily !== fam) continue;
        if (w.part.preDenialSelfCasMult === undefined) {
          w.part.preDenialSelfCasMult = w.part.selfCasMult;
          w.part.deniedBy = foldDisplayName(deniers[0].rec);
        }
        w.part.selfCasMult = 1 - (1 - w.part.selfCasMult) * (1 - supp);
      }
    }
  };
  deny(ownWork, foeWork);
  deny(foeWork, ownWork);
  ownStamp.parts = ownWork.map((w) => w.part);
  foeStamp.parts = foeWork.map((w) => w.part);
  return { own: ownStamp, foe: foeStamp };
}

/** Plain lever names for report sentences. */
export function leverLabel(lever: string): string {
  switch (lever) {
    case "damage": return "Damage";
    case "damage-boost": return "Damage Boost";
    case "attrition": return "Attrition";
    case "range": return "Range";
    case "target-painting": return "Target-Painting";
    case "defense": return "Defense";
    case "health": return "Health";
    case "block": return "Block";
    case "regen": return "Regen";
    case "aegis-cluster": return "the Aegis Cluster";
    case "flank-denial": return "Flank-Denial";
    case "regen-denial": return "Regen-Denial";
    case "aegis-denial": return "Aegis-Denial";
    case "stun-firing": return "Stun";
    case "stun-movement": return "Stun";
    case "displacement": return "Displacement";
    case "counter": return "Counter";
    case "reincarnation": return "Reincarnation";
    case "aegis-surge": return "Aegis Surge";
    case "last-stand": return "Last Stand";
    default: return lever;
  }
}

// ===========================================================================
// LAZY COMMIT — battles the war layer created without fold knowledge get
// their host-side fold stamped on the first advance (the codebase's lazy
// discipline). A side stamped at createBattle time is never re-stamped.
// ===========================================================================
import { restampRelicFold } from "./war/battle-engine";
import { surpriseMult } from "./war/maneuvers";

/** Stamp any unstamped side of an active battle from THIS state's relics
 *  (the side's committed heroes carry them). Arena bouts are skipped —
 *  the proving ground runs on gear, not relics, in this packet. */
export function stampBattleRelicFolds(state: GameState, battle: Battle): void {
  if (battle.status !== "active" || battle.arena) return;
  const fold = battle.internal.relicFold ?? {};
  const sides = ["attacker", "defender"] as BattleSide[];
  const carriedBySide = sides.map((side) => carriedRelics(state, battle[side].heroSquad.map((h) => h.id)));
  if (carriedBySide[0].length === 0 && carriedBySide[1].length === 0) return;
  const pair = buildRelicFoldPair(carriedBySide[0], carriedBySide[1], battle.id);
  const stamps = [pair.own, pair.foe];
  sides.forEach((side, i) => {
    if (!fold[side] && carriedBySide[i].length > 0) restampRelicFold(battle, side, stamps[i]);
  });
}
export function ensureBattleRelicFolds(state: GameState): void {
  for (const b of state.battles ?? []) {
    // SCAR GUARD + SETTLE ISOLATION (Nov 23 2026): a non-record battle —
    // or an active one whose sides cannot be read — takes no fold stamp
    // and must never abort the advance. Stamping is idempotent (a
    // stamped side is never re-stamped), so a retry is safe.
    if (!b || typeof b !== "object") continue;
    try {
      stampBattleRelicFolds(state, b);
    } catch (err) {
      console.error(`[advance] relic fold stamp failed for battle ${b.id}; left unstamped for the next tick:`, (err as Error)?.message || err);
    }
  }
}

// ===========================================================================
// TRIBUTES + SETTLE — what the relics DID, measured, and the spoils
// ===========================================================================
type Parts = RelicFoldPart[];
function multsOf(parts: Parts, losing: boolean) {
  const out = { power: 1, foePower: 1, self: 1, foeCas: 1 };
  for (const p of parts) {
    if (p.conditional === "losing" && !losing) continue;
    out.power *= p.powerMult;
    out.foePower *= p.foePowerMult;
    out.self *= p.selfCasMult;
    out.foeCas *= p.foeCasMult;
  }
  return out;
}
function risenOf(parts: Parts): number {
  let r = 0;
  for (const p of parts) if (p.lever === "reincarnation") r = Math.max(r, p.magnitude / 100);
  return r;
}
interface FoldPair { attacker: RelicFoldStamp; defender: RelicFoldStamp }
function figuresFor(battle: Battle, fold: FoldPair, undoDenialBy?: string) {
  const base = battle.internal.relicBase ?? {
    power: { attacker: battle.forcePower.attacker, defender: battle.forcePower.defender },
    casualties: { attacker: battle.casualties.attacker, defender: battle.casualties.defender },
  };
  const sides = ["attacker", "defender"] as BattleSide[];
  const power = { attacker: 0, defender: 0 };
  const casualties = { attacker: 0, defender: 0 };
  for (const side of sides) {
    const foe = side === "attacker" ? "defender" : "attacker";
    const own = multsOf(fold[side].parts, base.power[side] < base.power[foe]);
    const foeM = multsOf(fold[foe].parts, base.power[foe] < base.power[side]);
    power[side] = base.power[side] * own.power * foeM.foePower;
  }
  for (const side of sides) {
    const foe = side === "attacker" ? "defender" : "attacker";
    let foeParts = fold[foe].parts;
    if (undoDenialBy) {
      foeParts = foeParts.map((p) => (p.deniedBy === undoDenialBy && p.preDenialSelfCasMult !== undefined ? { ...p, selfCasMult: p.preDenialSelfCasMult } : p));
    }
    const own = multsOf(fold[side].parts, power[side] < power[foe]);
    const foeM = multsOf(foeParts, power[foe] < power[side]);
    const fresh = finalCasualties(battle[side], battle[foe], power[side], power[foe]);
    casualties[side] = Math.max(0, Math.round(fresh * own.self * foeM.foeCas * (1 - risenOf(fold[side].parts))));
  }
  return { power, casualties };
}

const EVENT_LEVERS = new Set(["reincarnation", "aegis-surge", "last-stand"]);
export function tributeXpFor(lever: string): number {
  if (lever === "counter") return RELIC_CONFIG.xpPerTribute.counter;
  if (EVENT_LEVERS.has(lever)) return RELIC_CONFIG.xpPerTribute.event;
  return RELIC_CONFIG.xpPerTribute.standard;
}

/** Compute the tribute lines for a resolved battle from its fold stamps.
 *  Every amount is the engine's own counterfactual: the battle's figures
 *  recomputed with that relic's parts removed (leave-one-out over
 *  finalCasualties), so a tribute is measured, never flavored. */
export function computeBattleTributes(battle: Battle): RelicTributeLine[] {
  const foldIn = battle.internal.relicFold;
  if (!foldIn || (!foldIn.attacker && !foldIn.defender)) return [];
  const empty: RelicFoldStamp = { relicIds: [], parts: [], flankDenial: false, risenShare: 0, counterLines: [] };
  const fold: FoldPair = { attacker: foldIn.attacker ?? empty, defender: foldIn.defender ?? empty };
  const withAll = figuresFor(battle, fold);
  const lines: RelicTributeLine[] = [];
  for (const side of ["attacker", "defender"] as BattleSide[]) {
    const foe = side === "attacker" ? "defender" : "attacker";
    const stamp = fold[side];
    const sideLines: RelicTributeLine[] = [];
    // Group this side's parts by relic + lever (a relic speaks per lever).
    const groups = new Map<string, { relicId: string; relicName: string; lever: string; magnitude: number; parts: Parts }>();
    for (const p of stamp.parts) {
      if (p.hidden) continue; // the hidden fourth is never measured aloud
      const key = `${p.relicId}|${p.lever}`;
      const g = groups.get(key) ?? { relicId: p.relicId, relicName: p.relicName, lever: p.lever, magnitude: p.magnitude, parts: [] };
      g.parts.push(p);
      groups.set(key, g);
    }
    for (const g of groups.values()) {
      const partSet = new Set(g.parts);
      const foldWithout: FoldPair = {
        ...fold,
        [side]: { ...stamp, parts: stamp.parts.filter((p) => !partSet.has(p)) },
      };
      const without = figuresFor(battle, foldWithout);
      const dPower = Math.round(withAll.power[side] - without.power[side]);
      const dCasOwn = without.casualties[side] - withAll.casualties[side]; // prevented for us
      const dCasFoe = withAll.casualties[foe] - without.casualties[foe]; // inflicted on them
      const name = g.relicName;
      const mag = g.magnitude;
      const push = (amount: number, unit: RelicTributeLine["unit"], line: string) => {
        if (amount >= 1) sideLines.push({ side, relicId: g.relicId, relicName: name, lever: g.lever, amount, unit, line });
      };
      switch (g.lever) {
        case "damage": case "damage-boost": case "range": case "last-stand":
          push(dPower, "power", `${name}: ${leverLabel(g.lever)} +${mag}% — ${dPower} of the side's power was the relic's share.`);
          break;
        case "attrition": case "target-painting":
          push(dCasFoe, "casualties_inflicted", `${name}: ${leverLabel(g.lever)} +${mag}% — ${dCasFoe} more of the enemy fell to it.`);
          break;
        case "defense": case "health": case "block": case "aegis-surge":
          push(dCasOwn, "casualties_prevented", `${name}: ${leverLabel(g.lever)} — ${dCasOwn} of the side's dead were refused.`);
          break;
        case "regen":
          push(dCasOwn, "mended", `${name}: Regen closed the wounds of ${dCasOwn} who would have fallen.`);
          break;
        case "aegis-cluster":
          push(dCasOwn, "mended", `${name}: the Aegis Cluster re-knit the line — ${dCasOwn} of the side's dead were refused.`);
          break;
        case "stun-firing":
          push(dCasFoe, "negated", `${name}: the struck squad stood silent through its firing turn — ${dCasFoe} damage-equivalent never landed.`);
          break;
        case "stun-movement": {
          const blunted = Math.round(without.power[foe] - withAll.power[foe]);
          push(blunted, "negated", `${name}: the struck squad lost its movement — ${blunted} of the enemy's power arrived too late to matter.`);
          break;
        }
        case "displacement": {
          const scattered = Math.round(battle[foe].troops * (RELIC_CONFIG.scopeFactors.enemySquad ?? 0.3) * (mag / 100));
          push(scattered, "scattered", `${name}: ${scattered} of the enemy were scattered where they stood — alive, and useless until they found the fight again.`);
          break;
        }
        case "reincarnation":
          push(dCasOwn, "risen", `${name} rang once: of the side's dead, ${dCasOwn} rose at half health.`);
          break;
        case "flank-denial": {
          const entries = (battle.internal.planState?.side === foe ? battle.internal.planState.entries : [])
            .filter((e) => e.entered && e.surpriseUntil);
          if (entries.length > 0) {
            const base = battle.internal.relicBase?.power[foe] ?? battle.forcePower[foe];
            const denied = entries.reduce((sum, e) => sum + Math.round(base * Math.max(0, surpriseMult(e.vector, !!e.screenedAtEntry) - 1)), 0);
            push(denied, "negated", `${name}: the flank stayed shut — a surprise worth ${denied} power never landed.`);
          }
          break;
        }
        case "regen-denial": case "aegis-denial": {
          const undone = figuresFor(battle, fold, name);
          const starved = undone.casualties[foe] - withAll.casualties[foe];
          const fam = g.lever === "regen-denial" ? "wounds" : "shields";
          push(starved, "negated", `${name}: ${leverLabel(g.lever)} starved the enemy's ${fam} — ${starved} more of them fell for it.`);
          break;
        }
        default: break; // counter parts: the counter lines below carry them
      }
    }
    // Counter lines ride the stamp's own record (they landed at the fold).
    for (const c of stamp.counterLines) {
      sideLines.push({
        side,
        relicId: c.relicId,
        relicName: c.relicName,
        lever: "counter",
        amount: c.unmade,
        unit: "negated",
        line: c.scope === "relic"
          ? `${c.relicName} unmade ${c.targetName} — the whole relic, silent for this fight${c.rider ? `; its bearer stood by ${c.rider}` : ""}.`
          : `${c.relicName} unmade ${c.targetName}'s ${c.targetLever ?? "attribute"}${c.rider ? `; its bearer stood by ${c.rider}` : ""}.`,
      });
    }
    sideLines.sort((a, b) => b.amount - a.amount);
    lines.push(...sideLines);
  }
  return lines;
}

/**
 * Settle every resolved, fold-stamped battle in this state exactly once:
 * attach tributes to its ledger report, accrue hidden XP + tribute
 * history to THIS state's relics, and pay the spoils this state earned —
 * relic dust for a won Chorus raid, a rare pull for a won battle on
 * foreign soil. Arena/bloodless battles write tributes but pay nothing
 * (the proving ground's rule). Idempotent via internal.relicSettled.
 */
export function settleRelicBattles(state: GameState, now: number): number {
  const rs = ensureRelics(state);
  if (!Array.isArray(state.battles)) return 0;
  let settled = 0;
  const myId = state.gameId ?? "";
  // THE SPOILS a resolved battle pays this state — Chorus dust for a
  // won Chorus raid, the rare pull for a won battle on foreign soil.
  // Arena/bloodless pay nothing (the proving ground's rule). Shared by
  // the fold settle below and the fold-less spoils pass after it.
  const paySpoils = (b: Battle): void => {
    const paysOut = !b.arena && !b.bloodless;
    if (!paysOut || !myId || !b.result) return;
    const winner = b.result.winnerColonyId;
    // A rally-pooled battle is won by the POOL (`rally:<id>`) — and the
    // pool is commanded by its CALLER, in whose save alone the battle
    // lives (battleEarnFacts' own rule, hero-earn.ts). Before Nov 23
    // 2026 this check knew only the colony's own id, so a pooled win —
    // the only Chorus fight there is — never paid its dust (the
    // chorus-report conviction). The caller is the winner of record.
    let winnerIsMine = winner === myId;
    if (!winnerIsMine && typeof winner === "string" && winner.startsWith("rally:")) {
      const rallies = (state as unknown as { rallies?: Record<string, { battleId?: string; callerId?: string }> }).rallies ?? {};
      const rally = Object.values(rallies).find((r) => r && r.battleId === b.id);
      winnerIsMine = !!rally && rally.callerId === myId;
    }
    if (!winnerIsMine) return;
    // A Chorus STRIKE battle (chorus-strike.ts) — the Chorus force
    // ATTACKED this colony and the colony defended — is NOT priced
    // here: this branch reads the grade off battle.zoneId, which for
    // a strike names the colony's ground, not the strike's origin,
    // so it would pay grade-1 dust whatever force actually came (the
    // §1.12 trap). The strike's own settle pays its dust off the
    // strike record, gated by CHORUS_STRIKE_DUST_ON_DEFENSE_WIN —
    // this path stands down so the win is never paid twice, and
    // never paid by accident.
    if (b.defender.colonyId === myId && b.attacker.colonyId.startsWith(CHORUS_SITE_COLONY_ID_PREFIX)) return;
    const foeId =
      b.attacker.colonyId === myId || b.attacker.colonyId === winner
        ? b.defender.colonyId
        : b.attacker.colonyId;
    if (foeId.startsWith(CHORUS_SITE_COLONY_ID_PREFIX)) {
      const grade = chorusSiteOf(b.zoneId)?.grade ?? 1;
      const dust = dustForChorusGrade(grade);
      if (dust > 0) {
        grantRelicDust(state, dust);
        if (Array.isArray(state.log)) {
          state.log.unshift(`✦ The Chorus wreckage gave up ${dust} ${RELIC_CONFIG.dustName} — the Vault's fuel, earned in the raid.`);
          state.log = state.log.slice(0, 60);
        }
      }
    } else if (winner === myId && foeId && foeId !== myId && !foeId.startsWith("rally:")) {
      // A won battle on foreign soil: the rare find (standing doctrine —
      // relics come from raiding another race's planet). Direct wins
      // only, as it always was — the pooled-winner repair above pays
      // the Chorus dust it names, it does not widen this pull.
      const rng = relicMulberry32(relicHashSeed(`relicpull:${b.id}`));
      if (rng() < RELIC_CONFIG.pullChanceCrossPlanetBattle) {
        grantRelicPull(state, now, { barrelId: "chorus" });
        if (Array.isArray(state.log)) {
          state.log.unshift(`✦ In the foreign wreckage, a RAW relic out of Chorus Salvage — unnamed and sealed. It rides home to the Vault.`);
          state.log = state.log.slice(0, 60);
        }
      }
    }
  };
  for (const b of state.battles) {
    if (!b || b.status !== "resolved" || !b.internal?.relicFold || b.internal.relicSettled) continue;
    if (!b.internal.relicFold.attacker && !b.internal.relicFold.defender) continue;
    b.internal.relicSettled = true;
    settled += 1;
    const lines = computeBattleTributes(b);
    // CURRENT NAMES (owner ruling: players name their relics): the fold
    // stamp froze the name a relic carried into the fight, but the
    // report speaks the name it carries NOW. Any line naming one of
    // this state's relics by a name in its past is refreshed to the
    // current one — the speaking lines by their relicId, counter lines
    // (where the relic stands as another line's target) by prior-name
    // match, guarded so a prior name that another of this state's
    // relics currently answers to is never rewritten in its place.
    for (const rec of rs.relics) {
      for (const old of rec.nameHistory) {
        if (!old || old === rec.name) continue;
        if (rs.relics.some((r) => r.id !== rec.id && r.name === old)) continue;
        for (const l of lines) {
          if (l.relicId === rec.id && l.relicName === old) l.relicName = rec.name;
          if (l.line.includes(old)) l.line = l.line.split(old).join(rec.name);
        }
      }
      // A relic cooked since its battle was stamped: the fold spoke
      // of "a raw relic" (it had no name then); the report, written
      // now, speaks the name it carries now.
      if (rec.keeperName) {
        for (const l of lines) {
          if (l.relicId === rec.id && l.relicName === "a raw relic") {
            l.relicName = rec.name;
            l.line = l.line.split("a raw relic").join(rec.name);
          }
        }
      }
    }
    if (lines.length > 0 && Array.isArray(state.battleReports)) {
      const report = state.battleReports.find((r) => r && r.battleId === b.id);
      if (report) report.tributes = lines;
    }
    const paysOut = !b.arena && !b.bloodless;
    // XP + history for this state's own relics.
    for (const rec of rs.relics) {
      const mine = lines.filter((l) => l.relicId === rec.id);
      if (mine.length === 0) continue;
      const xpBefore = rec.xp;
      for (const l of mine) {
        rec.tributeHistory.push({ battleId: b.id, at: now, line: l.line });
        if (paysOut) rec.xp += tributeXpFor(l.lever);
      }
      if (rec.tributeHistory.length > 100) rec.tributeHistory.splice(0, rec.tributeHistory.length - 100);
      // THE HIDDEN FOURTH grows on the same experience — but only
      // while its leaning hero is the one carrying it (forge doc §9).
      const h = rec.hidden;
      if (paysOut && h && h.lever && h.heroId !== null && h.heroId === rec.rackedHeroId && rec.xp > xpBefore) {
        h.xp += rec.xp - xpBefore;
        const def = RELIC_LEVER_BY_ID[h.lever];
        const step = Math.min(def.rungs.length - 1, Math.floor(h.xp / RELIC_CONFIG.hiddenXpPerRung));
        h.magnitude = def.rungs[step].mag;
      }
    }
    paySpoils(b);
  }
  // SPOILS WITHOUT A FOLD: the settle above only reaches battles a
  // relic rode in — stampBattleRelicFolds stamps nothing when NEITHER
  // side carried one. A Chorus rally is exactly that fight (a scratch
  // garrison, pledged heroes bare-handed), so its dust never paid at
  // all (convicted Nov 23 2026, the chorus-report crew). A resolved
  // battle never gains a fold later — folds stamp only while the
  // battle stands active — so paying its spoils here, under the same
  // exactly-once stamp, can never double-pay; and the count stays
  // out of `settled`, so Vault ripening keeps its old measure.
  for (const b of state.battles) {
    if (!b || b.status !== "resolved" || !b.internal || b.internal.relicSettled) continue;
    const fold = b.internal.relicFold;
    if (fold && (fold.attacker || fold.defender)) continue; // the fold settle owns it
    paySpoils(b);
    b.internal.relicSettled = true;
  }
  // VAULT RIPENING (forge doc §9): battles this account settled are
  // witnessed deeds — every kept (unracked, unincubated) COOKED
  // relic's name gathers a breath of name-experience from them, and
  // banked thresholds deepen the name's own attributes. Fielded
  // relics grow the other way (the hidden fourth, with its carrier).
  if (settled > 0) {
    for (const rec of rs.relics) {
      if (!isCookedRelic(rec) || rec.rackedHeroId !== null || rec.incubated) continue;
      rec.nameXp = (rec.nameXp ?? 0) + RELIC_CONFIG.ripenPerBattle * settled;
      ripenNameAttributes(rec);
    }
  }
  return settled;
}

// ===========================================================================
// THE VAULT — recycling + incubation (design/war-room-vault.md)
// ===========================================================================

/** Recycling yield from the purse (§2): purse points pay back at 10%,
 *  extra attributes carry their making, and a nurtured life pays 1 dust
 *  per full 25 of dust ever fed — the purse bookkeeping (§5) made literal. */
export function recycleYieldFor(rec: RelicRecord): number {
  return Math.max(1, Math.round(rec.purseRecorded / 10) + 4 * Math.max(0, rec.attributes.length - 1) + Math.floor(rec.fedTally / 25));
}

/**
 * Season-end recycling: the relic goes back to dust. NEVER melted by any
 * other verb; only at the season turn (storm/intermission) unless the
 * caller stands at the turn themselves (allowAnyTime — test/seam door).
 * Racked relics must be unracked first; the incubated pick cannot burn.
 */
export function recycleRelic(
  state: GameState,
  relicId: string,
  now: number,
  opts?: { allowAnyTime?: boolean },
): { ok: boolean; yield?: number; error?: string } {
  const rs = ensureRelics(state);
  const rec = rs.relics.find((r) => r.id === relicId);
  if (!rec) return { ok: false, error: "No such relic in the Vault." };
  if (rec.incubated || rs.incubation?.relicId === relicId) return { ok: false, error: "The incubated relic is locked away for the dead week." };
  if (rec.rackedHeroId) return { ok: false, error: "It rides a hero — unrack it first." };
  if (!opts?.allowAnyTime) {
    const phase = currentSeason(now).phase;
    if (phase !== "intermission" && phase !== "storm") {
      return { ok: false, error: "The Vault recycles at season's end, not mid-season." };
    }
  }
  const amount = recycleYieldFor(rec);
  rs.relics = rs.relics.filter((r) => r.id !== relicId);
  rs.dust += amount;
  return { ok: true, yield: amount };
}

/** Growth chance for a dust stake (vault doc §4-ingest: the ingredient is
 *  dust; the chance grows with the stake, never to certainty cheaply). */
export function growthChanceFor(dust: number): number {
  const table = RELIC_CONFIG.growthChanceTable;
  if (dust <= 0) return 0;
  for (let i = 1; i < table.length; i++) {
    if (dust <= table[i][0]) {
      const [d0, c0] = table[i - 1];
      const [d1, c1] = table[i];
      return c0 + ((c1 - c0) * (dust - d0)) / (d1 - d0);
    }
  }
  return 1;
}

/** One nurture throw's season growth (§5 ladder: the first throws carry
 *  the season; later throws trickle; the season's total never exceeds
 *  +10 points — the band, enforced in code). */
export function nurtureGrowthForThrow(throwIndex: number, grownSoFar: number): number {
  const ladder = RELIC_CONFIG.nurtureLadder;
  const raw = throwIndex < ladder.length ? ladder[throwIndex] : RELIC_CONFIG.nurtureTrickle;
  return Math.max(0, Math.min(raw, RELIC_CONFIG.nurtureSeasonCap - grownSoFar));
}

export type IncubationDepositResult = { ok: boolean; error?: string; cost?: number };

/**
 * Deposit the season's ONE incubation pick (vault doc §6): the relic
 * locks away; the jobs are chosen now. Dust (growth stake + nurture
 * throws) is debited at deposit — the ingredients enter the chamber with
 * it. Inheritance names an elder INSTEAD of jobs: the elder is consumed
 * at resolve and the heir drawn fresh. Deposits open in the season's
 * last week (storm) and the dead week (intermission).
 */
export function depositIncubation(state: GameState, relicId: string, jobs: IncubationJobs, now: number): IncubationDepositResult {
  const rs = ensureRelics(state);
  if (rs.incubation && !rs.incubation.resolved) return { ok: false, error: "The incubator already holds this season's one pick." };
  const rec = rs.relics.find((r) => r.id === relicId);
  if (!rec) return { ok: false, error: "No such relic in the Vault." };
  if (rec.incubated) return { ok: false, error: "That relic is already in the incubator." };
  // RAW REFUSAL (forge doc §9): a raw relic has nothing settled in it
  // to reroll, grow, feed, or bequeath — the Vault works on cooked
  // relics. Name it first; cooking is what gives it attributes.
  if (isRawRelic(rec)) return { ok: false, error: "It is raw — nothing has settled in it for the Vault to work on. Name it first; cooking is what gives it attributes." };
  const season = currentSeason(now);
  if (season.phase !== "intermission" && season.phase !== "storm") {
    return { ok: false, error: "Incubation opens at season's end — the storm week and the dead week." };
  }
  const isInheritance = typeof jobs.elderId === "string" && jobs.elderId.length > 0;
  if (isInheritance) {
    // The pick IS the elder: it locks away, and at the reveal it is
    // consumed into the heir drawn fresh in resolveIncubation.
    if (jobs.elderId !== relicId) return { ok: false, error: "Deposit the elder itself — the heir is drawn at the reveal, not chosen." };
    if (jobs.rerollIndex !== undefined || (jobs.growthDust ?? 0) > 0 || (jobs.nurtureThrows ?? 0) > 0) {
      return { ok: false, error: "An inheritance carries no other jobs — the elder IS the ingredient." };
    }
  }
  if (jobs.rerollIndex !== undefined) {
    if (!Number.isInteger(jobs.rerollIndex) || jobs.rerollIndex < 0 || jobs.rerollIndex >= rec.attributes.length) {
      return { ok: false, error: "The reroll names one of the relic's own attributes." };
    }
  }
  const growthDust = Math.max(0, Math.floor(jobs.growthDust ?? 0));
  if (growthDust > 0 && rec.attributes.length >= RELIC_CONFIG.attributeCap) {
    return { ok: false, error: "Six attributes is the cap — it cannot grow another." };
  }
  const throws = Math.max(0, Math.floor(jobs.nurtureThrows ?? 0));
  const cost = growthDust + throws * RELIC_CONFIG.nurtureThrowDust;
  if (cost > rs.dust) return { ok: false, error: `The chamber wants ${cost} ${RELIC_CONFIG.dustName}; the Vault holds ${rs.dust}.` };
  rs.dust -= cost;
  rec.incubated = true;
  rec.rackedHeroId = null;
  rs.incubation = {
    relicId,
    jobs: { ...jobs, growthDust, nurtureThrows: throws },
    depositedAt: now,
    seasonId: season.id,
    dustStaked: cost,
    resolved: false,
  };
  return { ok: true, cost };
}

/** The reveal moment for the standing deposit: 24h before the season the
 *  deposit belongs to starts (the dead week's last day — the
 *  anticipation trigger). Null when nothing incubates. */
export function incubationRevealAt(state: GameState): number | null {
  const rs = state.relics;
  if (!rs?.incubation || rs.incubation.resolved) return null;
  const season = currentSeason(rs.incubation.depositedAt);
  return season.intermissionEndsAt - RELIC_CONFIG.readingWindowMs;
}

/** Deepen one attribute by growth points (§5): percentages gain points;
 *  everything else multiplies — and never downward (no-nerf in code). */
function deepenAttribute(attr: RelicAttribute, points: number): void {
  if (points <= 0) return;
  const def = RELIC_LEVER_BY_ID[attr.lever];
  if (def.family !== "counter" && def.unit === "pct") {
    attr.magnitude = Math.round((attr.magnitude + points) * 100) / 100;
  } else {
    attr.magnitude = Math.round(attr.magnitude * (1 + points / 100) * 100) / 100;
  }
  attr.grown = (attr.grown ?? 0) + Math.round(points * 100) / 100;
}

/** What a draw actually paid for an attribute (rung price + proc steps)
 *  — the no-nerf floor a reroll must meet. */
function attributePaidCost(attr: RelicAttribute): number {
  const def = RELIC_LEVER_BY_ID[attr.lever];
  let paid = rungCost(def, attr.rung);
  if (attr.trigger.kind === "onHit") {
    const pct = attr.trigger.pct ?? 0;
    paid += pct >= 30 ? 15 : pct >= 20 ? 10 : 0;
  }
  return paid;
}

/**
 * Resolve the standing incubation — the season clock calls this; it is a
 * no-op until the reveal mark (24h before the new season), then applies
 * every deposited job exactly once and writes the reveal the player
 * reads. NO-NERF, enforced in code: a reroll's replacement is bought
 * with the SAME share the spent attribute carried (never less), growth
 * only ever adds, nurture only deepens, and the attribute cap holds.
 */
export function resolveIncubation(state: GameState, now: number): IncubationReveal | null {
  const rs = ensureRelics(state);
  const dep = rs.incubation;
  if (!dep || dep.resolved) return null;
  const revealAt = incubationRevealAt(state);
  if (revealAt === null || now < revealAt) return null;
  const rng = relicMulberry32(relicHashSeed(`incub:${dep.seasonId}:${dep.relicId}`));
  const lines: string[] = [];
  let outId = dep.relicId;
  let outName = "";

  if (dep.jobs.elderId) {
    // ---- INHERITANCE: the elder is consumed; the heir is born carrying it.
    const elder = rs.relics.find((r) => r.id === dep.jobs.elderId);
    const heirSeed = drawRelic(rng, { barrelId: elder?.barrelId });
    const birthPurse = heirSeed.attributes.reduce((s, a) => s + a.share, 0) || 1;
    rs.pullSeq += 1;
    const heir: RelicRecord = {
      id: `relic-${rs.pullSeq}`,
      name: heirSeed.name,
      nameHistory: [],
      barrelId: heirSeed.barrelId,
      purseTier: heirSeed.purseTier,
      purse: heirSeed.purse,
      purseRecorded: heirSeed.purse + (elder?.purseRecorded ?? 0),
      attributes: heirSeed.attributes,
      fedTally: elder?.fedTally ?? 0,
      xp: elder?.xp ?? 0,
      tributeHistory: elder
        ? [{ battleId: "", at: now, line: `Born of ${elder.name} — its years, its feed, and its unwritten experience pass into this one.` }]
        : [],
      rackedHeroId: null,
      bornAt: now,
      heirOf: elder?.name,
    };
    if (elder) {
      // The bequest deepens (vault §7): seasons of the elder's feed at
      // the same per-season accounting, distributed by the heir's own
      // purse shares — and LIKE FEEDS LIKE: the heir's attributes on the
      // elder's stacked lever grow by resonance.
      const seasonsFed = elder.fedTally / RELIC_CONFIG.seasonEquivalentDust;
      const bequest = seasonsFed * RELIC_CONFIG.nurtureSeasonCap;
      const fatLever = [...elder.attributes].sort((a, b) => b.share - a.share)[0]?.lever;
      for (const attr of heir.attributes) {
        let share = (bequest * attr.share) / birthPurse;
        if (attr.lever === fatLever) share *= RELIC_CONFIG.resonanceMult;
        deepenAttribute(attr, share);
      }
      lines.push(`${elder.name} is spent into a raw relic, unnamed in the Vault — everything it was fed rides in the heir's recorded purse, and its attributes wake only when an owner cooks the heir with a name of their own.`);
      if (fatLever && heir.attributes.some((a) => a.lever === fatLever)) {
        lines.push(`Like feeds like: the heir's ${leverLabel(fatLever)} swells with the elder's memory of it.`);
      }
      rs.relics = rs.relics.filter((r) => r.id !== elder.id);
    }
    rs.relics.push(heir);
    outId = heir.id;
    outName = heir.name;
  } else {
    const rec = rs.relics.find((r) => r.id === dep.relicId);
    if (!rec) {
      dep.resolved = true;
      rs.incubation = null;
      return null;
    }
    // ---- REROLL (no-nerf: the replacement is bought with the spent share).
    if (dep.jobs.rerollIndex !== undefined) {
      const spent = rec.attributes[dep.jobs.rerollIndex];
      if (spent) {
        const others = rec.attributes.filter((_, i) => i !== dep.jobs.rerollIndex).map((a) => a.lever);
        const fresh = drawAttribute(rng, spent.share, { excludeLevers: others, pctCeilingRung: 4, leverPool: barrelLeversOf(rec) });
        fresh.share = spent.share;
        // Dust left unspent by a cheaper draw is poured back in as depth.
        const leftover = spent.share - attributePaidCost(fresh);
        if (leftover > 0) deepenAttribute(fresh, (leftover / spent.share) * 5);
        rec.attributes[dep.jobs.rerollIndex] = fresh;
        lines.push(`The ${leverLabel(spent.lever)} was unmade; in its place, ${leverLabel(fresh.lever)} — bought at the same share, never less.`);
      }
    }
    // ---- GROWTH (only adds; the cap holds). The stake was fed either way.
    const growthDust = dep.jobs.growthDust ?? 0;
    if (growthDust > 0) {
      rec.fedTally += growthDust;
      const chance = growthChanceFor(growthDust);
      // THE BARREL RAIL at the Vault (forge doc §9): a relic grows
      // inside its own barrel's inheritance — a barrel fully held has
      // nothing left to wake.
      const poolHasRoom = barrelLeversOf(rec).some(
        (id) => !rec.attributes.some((a) => a.lever === id),
      );
      if (rec.attributes.length < RELIC_CONFIG.attributeCap && poolHasRoom && rng() < chance) {
        const fresh = drawAttribute(rng, RELIC_CONFIG.grownAttributeShare, {
          excludeLevers: rec.attributes.map((a) => a.lever),
          pctCeilingRung: 4,
          leverPool: barrelLeversOf(rec),
        });
        fresh.share = RELIC_CONFIG.grownAttributeShare;
        fresh.source = "grown";
        rec.attributes.push(fresh);
        rec.purseRecorded += RELIC_CONFIG.grownAttributeShare;
        // The name NEVER moves here (forge doc §9): a cooked relic
        // keeps its keeper's name whatever grows; a raw relic cannot
        // be incubated at all (depositIncubation refuses it).
        lines.push(`It GREW: ${leverLabel(fresh.lever)} joins ${rec.name} — drawn from its own barrel, as all its growth is.`);
      } else {
        lines.push(`The growth dust settled, and nothing woke. The relic keeps what it was — the dust is spent either way.`);
      }
    }
    // ---- NURTURE (the §5 ladder; the season's total never exceeds +10).
    // The throws are dealt by purse share, plainly — since the redo no
    // name tilts the dealing (forge doc §8).
    const throws = dep.jobs.nurtureThrows ?? 0;
    if (throws > 0) {
      const dealWeight = (a: RelicAttribute) => a.share;
      const totalWeight = rec.attributes.reduce((s, a) => s + dealWeight(a), 0) || 1;
      let grown = 0;
      for (let i = 0; i < throws; i++) {
        const g = nurtureGrowthForThrow(i, grown);
        grown += g;
        for (const attr of rec.attributes) deepenAttribute(attr, (g * dealWeight(attr)) / totalWeight);
      }
      rec.fedTally += throws * RELIC_CONFIG.nurtureThrowDust;
      lines.push(`Fed through the dead week, it drank deep: +${Math.round(grown * 100) / 100} this season, dealt across its attributes by their shares.`);
    }
    rec.incubated = false;
    outName = rec.name;
  }

  dep.resolved = true;
  rs.incubation = null;
  const reveal: IncubationReveal = { seasonId: dep.seasonId, relicId: outId, name: outName, lines, revealedAt: now };
  rs.lastReveal = reveal;
  return reveal;
}
