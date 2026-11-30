// RESEARCH TREE + LEADERS data.
//
// Two-track model (owner decision 2026-09-01):
//   Embers & Chipsets = AI fragments (the TOOL track) → study → Deploy.
//   Codices           = human knowledge (the KNOWLEDGE track) → RESEARCH TREE.
// Research costs Codices (earned, never looted) + real time, run by appointed
// Leaders whose specialty boosts the matching domain line.
//
// CODEX REBALANCE (owner strike 2026-11-25): every codicesCost in this file
// was HALVED, rounding UP (ceil(cost/2)) — nothing became free. Research
// total 1,111 → 568. The expedition faucet doubled the same strike.
import type { DomainId, Leader, Specialty } from "./types";
import type { T } from "./i18n/types";
import { keyifySegment } from "./i18n/keyify";
import { freshLeaderXpState } from "./leader-xp";

export interface Tech {
  id: string;
  domain: DomainId;
  index: number; // 0..3 within its domain (prev must be researched first)
  name: string;
  icon: string;
  description: string;
  effect: string; // concrete, visible effect this tech unlocks
  codicesCost: number;
  durationMs: number; // base real-time duration (research attr / specialty scale it)
}

// Specialty → the domain line it boosts. A Leader's specialty is her only boost.
export const SPECIALTY_DOMAIN: Record<Specialty, DomainId> = {
  tactician: "weaponry",
  horticulturist: "agriculture",
  economist: "economy",
  engineer: "industry",
  logistician: "logistics",
};

export const SPECIALTY_LABEL: Record<Specialty, string> = {
  tactician: "Tactician",
  horticulturist: "Horticulturist",
  economist: "Economist",
  engineer: "Engineer",
  logistician: "Logistician",
};

export const DOMAIN_SPECIALTY: Record<DomainId, Specialty> = {
  weaponry: "tactician",
  agriculture: "horticulturist",
  economy: "economist",
  industry: "engineer",
  logistics: "logistician",
};

// ---- the 5-domain × 4-tech tree (≈20 nodes) ----
export const TECH_TREE: Tech[] = [
  // Weaponry — arms & anti-Chorus. Reduces wildcard / corruption / chorus.
  { id: "w1", domain: "weaponry", index: 0, name: "Chorus-Sig Jammers", icon: "📡", description: "Static-lines tuned to the hive's call.", effect: "Surprise wildcard encounters −25%", codicesCost: 2, durationMs: 40_000 },
  { id: "w2", domain: "weaponry", index: 1, name: "Traction Cannons", icon: "💥", description: "Shells that dig taint out of the ground.", effect: "Corruption gain on raids −25%", codicesCost: 4, durationMs: 70_000 },
  { id: "w3", domain: "weaponry", index: 2, name: "Ordnance Works", icon: "🏭", description: "A foundry that turns salvage into arms.", effect: "Weaponry Deploy cost −30%", codicesCost: 8, durationMs: 120_000 },
  { id: "w4", domain: "weaponry", index: 3, name: "Siege Shore Batteries", icon: "🧨", description: "Coastal guns that keep the hive back.", effect: "Chorus attention gain −25%", codicesCost: 13, durationMs: 180_000 },

  // Agriculture — food & life. Boosts supplies.
  { id: "a1", domain: "agriculture", index: 0, name: "Hydroponics Grid", icon: "💧", description: "Water-fed towers that never stop growing.", effect: "+2 supplies/min", codicesCost: 2, durationMs: 40_000 },
  { id: "a2", domain: "agriculture", index: 1, name: "Seed Vaults", icon: "🌱", description: "Locked stores of the old world's crops.", effect: "+60% supplies recovered from explorations", codicesCost: 4, durationMs: 70_000 },
  { id: "a3", domain: "agriculture", index: 2, name: "Triage Gardens", icon: "🩹", description: "Healing grounds that mend the wounded.", effect: "Scientist loss on raids −40%", codicesCost: 8, durationMs: 120_000 },
  { id: "a4", domain: "agriculture", index: 3, name: "Terraced Farms", icon: "🌾", description: "Ridged fields carved into the slopes.", effect: "+2 supplies/min", codicesCost: 13, durationMs: 180_000 },

  // Economy — trade & currency. Boosts exchange / yield.
  { id: "e1", domain: "economy", index: 0, name: "Trade Ledgers", icon: "📒", description: "Honest books for an honest exchange.", effect: "Embers→supplies trade 2× better", codicesCost: 2, durationMs: 40_000 },
  { id: "e2", domain: "economy", index: 1, name: "Salvage Contracts", icon: "📜", description: "Buyers bid on what you drag home.", effect: "+8% ember yield", codicesCost: 4, durationMs: 70_000 },
  { id: "e3", domain: "economy", index: 2, name: "Price Index", icon: "🏷️", description: "The Cradle stops overpaying.", effect: "Exploration cost −10%", codicesCost: 8, durationMs: 120_000 },
  { id: "e4", domain: "economy", index: 3, name: "Market Hall", icon: "🏛️", description: "A covered square where goods move.", effect: "+1 supplies/min", codicesCost: 13, durationMs: 180_000 },

  // Industry — workshops & fabrication. Cuts crafting cost / needs.
  { id: "i1", domain: "industry", index: 0, name: "Auto-Forge", icon: "🔥", description: "A furnace that works the night shift.", effect: "Workshop crafting cost −15%", codicesCost: 2, durationMs: 40_000 },
  { id: "i2", domain: "industry", index: 1, name: "Machine Shop", icon: "🔧", description: "Jigs and lathes that teach hands to fix.", effect: "Skilled-mechanics need −50%", codicesCost: 4, durationMs: 70_000 },
  { id: "i3", domain: "industry", index: 2, name: "Battery Fabrication", icon: "🔋", description: "Stamp fresh packs instead of scavenging.", effect: "Battery need −50%", codicesCost: 8, durationMs: 120_000 },
  { id: "i4", domain: "industry", index: 3, name: "Foundry Lines", icon: "⚙️", description: "A real production line at last.", effect: "Exploration duration −10%", codicesCost: 13, durationMs: 180_000 },

  // Logistics — range / vehicles / people. Extends fuel & bays.
  { id: "l1", domain: "logistics", index: 0, name: "Long-Haul Chassis", icon: "🛻", description: "Rigs built for the far road.", effect: "Vehicle fuel (gas) need −50%", codicesCost: 2, durationMs: 40_000 },
  { id: "l2", domain: "logistics", index: 1, name: "Silent Drives", icon: "🤫", description: "Engines that run without a sound.", effect: "Quiet battery need −40%", codicesCost: 4, durationMs: 70_000 },
  { id: "l3", domain: "logistics", index: 2, name: "Fleet Yards", icon: "🏗️", description: "Bays for more vehicles — and more riders.", effect: "+1 Leader slot", codicesCost: 8, durationMs: 120_000 },
  { id: "l4", domain: "logistics", index: 3, name: "Relay Network", icon: "📶", description: "Repeaters that keep convoys in touch.", effect: "+1 field slot · +1 scientist capacity", codicesCost: 13, durationMs: 180_000 },
];

export function getTech(id: string): Tech {
  return TECH_TREE.find((t) => t.id === id)!;
}

export function techsByDomain(domain: DomainId): Tech[] {
  return TECH_TREE.filter((t) => t.domain === domain).sort((a, b) => a.index - b.index);
}

export const CODX_PER_INDEX = [2, 4, 8, 13];

// ---- the hidden revelation chain (Unbound track; owner 2026-09-04) ----
// Standalone jobs (own ids, own costs, NO 6th domain, NO deployedDomains key).
// Cryptic names only — never "Unbound"/"Akashic" in plaintext. Descriptions and
// effects render ONLY after the node is visible; until then nothing exists.
export interface RevelationNode {
  id: string;
  codicesCost: number;
  durationMs: number;
  glyph: string;
  name: string;
  description: string;
  effect: string;
}
export const REVELATION_TREE: RevelationNode[] = [
  { id: "rv1", codicesCost: 15, durationMs: 300_000, glyph: "🌀", name: "The Unwritten Page", description: "A page that was written before the machines learned to write. It reads you back.", effect: "The Chorus notices the pure" },
  { id: "rv2", codicesCost: 23, durationMs: 600_000, glyph: "🕯️", name: "The Quiet Ledger", description: "The ledger balances without an engine to keep it.", effect: "Corruption drains slowly even in the field" },
  { id: "rv3", codicesCost: 30, durationMs: 900_000, glyph: "🌒", name: "The Witness Without a Machine", description: "A glimpse only. The path does not show itself twice.", effect: "Opens the Unbound glimpse decision" },
];

export function getRevelation(id: string): RevelationNode {
  return REVELATION_TREE.find((t) => t.id === id)!;
}

// ---- the Armory research line (weapons-system §6, V6) ----
// Standalone nodes (own ids, no domain, no deployedDomains key) on the same
// tech shape as the tree: hub "Armory" first, then the five per-family
// unlocks and Plasma Refinement (each requires the hub). Family forges show
// locked in the Armory tab until their research completes. Costs/durations
// are §7 defaults in the beta range (hub cheap; family unlocks like a w3/i3
// tier-3 node; refinement between).
export interface ArmoryTech {
  id: string;
  icon: string;
  name: string;
  description: string;
  effect: string;
  codicesCost: number;
  durationMs: number;
}
export const ARMORY_TREE: ArmoryTech[] = [
  { id: "armory_hub", icon: "🏛️", name: "Armory", description: "The Cradle's war-foundry: forges, rigs, and the mustered strength of the colony.", effect: "Opens the Armory — build or upgrade weapon families", codicesCost: 3, durationMs: 60_000 },
  { id: "armory_frontline", icon: "⚔️", name: "Frontline Forges", description: "Close-combat arms and guard-line weapons that hold the line.", effect: "Unlocks the Frontline family (The Unwritten Blade)", codicesCost: 6, durationMs: 120_000 },
  { id: "armory_assault", icon: "🔫", name: "Carbine Lines", description: "Mid-range plasma rifles that march with every column.", effect: "Unlocks the Assault family (The Attendance)", codicesCost: 6, durationMs: 120_000 },
  { id: "armory_precision", icon: "🎯", name: "Rail Sightworks", description: "Long-range marksmanship — the aimed word at any distance.", effect: "Unlocks the Precision family (Revelation Lens)", codicesCost: 6, durationMs: 120_000 },
  { id: "armory_siege", icon: "💥", name: "Siege Yard", description: "Extreme-range bombardment engines; the loudest curriculum.", effect: "Unlocks the Siege family (The Last Bell)", codicesCost: 6, durationMs: 120_000 },
  { id: "armory_engine", icon: "🛡️", name: "War-Frame Shed", description: "Walkers, shield-rigs and escort frames that draw the line real.", effect: "Unlocks the Engine family (Chalk-Mark Warden)", codicesCost: 6, durationMs: 120_000 },
  { id: "plasma_refinement", icon: "🔮", name: "Plasma Refinement", description: "The lab learns to condense embers into high-energy plasma.", effect: "Refine 25 embers → 1 plasma in the Lab", codicesCost: 5, durationMs: 90_000 },
];

export function getArmoryTech(id: string): ArmoryTech {
  return ARMORY_TREE.find((t) => t.id === id)!;
}

// ---- the Muster tier line (troop tiers T1–T4, owner 2026-10-05) ----
// Standalone nodes on the ArmoryTech shape: sequential chain, each unlocks
// mustering that troop tier. T1 needs no research — it's the muster floor.
// The seed grants these to QA accounts; everyone else researches them in
// the Lab like the Armory line.
export interface MusterTech {
  id: string;
  icon: string;
  name: string;
  description: string;
  effect: string;
  codicesCost: number;
  durationMs: number;
  /** The troop tier this node unlocks. */
  unlocksTier: 2 | 3 | 4;
}
export const MUSTER_TIER_TREE: MusterTech[] = [
  { id: "muster_1", icon: "🎖️", name: "Advanced Drills", description: "Drill sergeants who forge recruits into professionals.", effect: "Unlocks Tier 2 troops", codicesCost: 4, durationMs: 90_000, unlocksTier: 2 },
  { id: "muster_2", icon: "🏅", name: "Veteran Cadres", description: "Cadres of blooded soldiers who teach the hard lessons.", effect: "Unlocks Tier 3 troops", codicesCost: 8, durationMs: 180_000, unlocksTier: 3 },
  { id: "muster_3", icon: "👑", name: "Elite Phalanx", description: "The finest soldiers your colony can produce. Legends start here.", effect: "Unlocks Tier 4 troops", codicesCost: 13, durationMs: 300_000, unlocksTier: 4 },
];

export function getMusterTech(id: string): MusterTech {
  return MUSTER_TIER_TREE.find((t) => t.id === id)!;
}
export function isMusterTech(techId: string): boolean {
  return MUSTER_TIER_TREE.some((t) => t.id === techId);
}

// ---- the Defense Systems line (Ground-Truth Wave 2, Hans Oct 26 2026) ----
// "Defense Systems" is a research line as a whole: five sequential levels,
// each raising the colony's turret cap (L1 = 2, then 3, 5, 7 — MAX 7 ever)
// and unlocking turret TYPES per level, L1 = Chaingun … L5 = Trebuchet.
// The cap/unlock NUMBERS live in defense-systems.ts (THE SHARED CONTRACT)
// and are read through its helpers at build time, so a re-dealt contract
// re-deals this line with no edit here. Standalone nodes on the Muster
// shape (own ids, no domain, no deployedDomains key); completions land in
// techsResearched like every other line.
//
// THE STATE the packs crew and the ground deploy gate read:
//   defenseSystemsLevel(state.techsResearched) — the colony's Defense
//   Systems level (0..5). There is no second counter: techsResearched IS
//   the state, and this helper is its one reader.
//
// COST/DURATION LADDER — DRAFT (coordinator's pencil for Hans's red pen):
// the tree's own ladder runs 4/8/15/25 Codices at 40s/70s/120s/180s; this
// line extends it one rung — L5 at 40 Codices / 300s (the Muster line's
// top-rung duration). No specialty domain exists for this line (same
// carve-out as Armory/Muster): only the Leader's research attribute
// shortens the work.
import { turretCapForLevel, turretKindsForLevel } from "./defense-systems";

export interface DefenseTech {
  id: string;
  icon: string;
  name: string;
  description: string;
  effect: string;
  codicesCost: number;
  durationMs: number;
  /** The Defense Systems level this node raises the colony to (1..5). */
  unlocksLevel: number;
}

/** Turret kinds unlocked AT a level (not cumulative) — read off the
 *  contract helpers so a re-dealt table shows through unchanged. */
export function defenseKindsUnlockedAt(level: number): string[] {
  const before = new Set(turretKindsForLevel(level - 1));
  return turretKindsForLevel(level).filter((k) => !before.has(k));
}

const DEFENSE_LADDER: ReadonlyArray<{ codicesCost: number; durationMs: number }> = [
  { codicesCost: 2, durationMs: 40_000 },
  { codicesCost: 4, durationMs: 70_000 },
  { codicesCost: 8, durationMs: 120_000 },
  { codicesCost: 13, durationMs: 180_000 },
  { codicesCost: 20, durationMs: 300_000 },
];

const DEFENSE_NAMES: ReadonlyArray<{ name: string; description: string }> = [
  { name: "Defense Systems I — First Guns", description: "Bolt the first guns down: a cap, a mount, and a line that can bite back." },
  { name: "Defense Systems II — Salvo & Sight", description: "The line learns to throw weight and to see: salvo racks, spotter posts, and the feed that keeps them awake." },
  { name: "Defense Systems III — Energy Line", description: "Energy weapons and sky watch join the line; the blanket-removers take their mounts." },
  { name: "Defense Systems IV — The Full Array", description: "Siege, shared aim, early warning, and the protection-eater: the array stands whole at its hardest cap." },
  { name: "Defense Systems V — Trebuchet", description: "The longest arm on the roster: a volley engine that arcs shells over the whole field." },
];

export const DEFENSE_SYSTEMS_TREE: DefenseTech[] = DEFENSE_LADDER.map((rung, i) => {
  const level = i + 1;
  const cap = turretCapForLevel(level);
  const kinds = defenseKindsUnlockedAt(level);
  return {
    id: `defense_${level}`,
    icon: "🛡️",
    name: DEFENSE_NAMES[i].name,
    description: DEFENSE_NAMES[i].description,
    effect: `Defense Systems level ${level} · field up to ${cap} turret${cap === 1 ? "" : "s"} · unlocks: ${kinds.join(", ")}`,
    codicesCost: rung.codicesCost,
    durationMs: rung.durationMs,
    unlocksLevel: level,
  };
});

export function getDefenseTech(id: string): DefenseTech {
  return DEFENSE_SYSTEMS_TREE.find((t) => t.id === id)!;
}
export function isDefenseTech(techId: string): boolean {
  return DEFENSE_SYSTEMS_TREE.some((t) => t.id === techId);
}

/** THE Defense Systems state reader: the colony's level (0..5), derived
 *  from the researched set — the highest sequential prefix of the line.
 *  The packs/deploy gate reads level → cap/kinds via defense-systems.ts
 *  helpers (turretCapForLevel / turretKindsForLevel). */
export function defenseSystemsLevel(techsResearched: readonly string[]): number {
  let level = 0;
  for (const node of DEFENSE_SYSTEMS_TREE) {
    if (!techsResearched.includes(node.id)) break;
    level = node.unlocksLevel;
  }
  return level;
}

// ---- the Bunker Works line (section bunker capacity, Hans Nov 26 2026) ----
// Hans: "Bunkers are a defense" — the section's bunker allowance starts
// at TEN and grows by research: FIVE steps, divided equally up the tree,
// +2 bunkers each, max TWENTY per section. A standalone sequential line
// on the Defense shape (own ids, no domain, no specialty — only the
// Leader's research attribute shortens the work); completions land in
// techsResearched like every other line.
//
// THE STATE the beachhead reads:
//   sectionBunkerAllowanceFor(state.techsResearched) — the section's
//   effective allowance (base 10 + 2 per completed step). The flat
//   BEACHHEAD_CONFIG.sectionBunkerAllowance on the resupply branch is
//   the BASE; at merge its reads re-point here (see QUEUES-CHECKPOINT).
//
// COST/DURATION — PENCIL: the Defense ladder verbatim (4/8/15/25/40
// Codices at 40s/70s/120s/180s/300s). Hans's pen settles them.
export interface BunkerTech {
  id: string;
  icon: string;
  name: string;
  description: string;
  effect: string;
  codicesCost: number;
  durationMs: number;
  /** The capacity step this node grants (1..5); each grants +2. */
  unlocksStep: number;
}

/** Every section's founding bunker allowance, before research. */
export const BUNKER_BASE_ALLOWANCE = 10;
/** Bunkers each Bunker Works step adds to a section's allowance. */
export const BUNKER_STEP_BONUS = 2;
/** The line's length — five steps, +2 each, 10 → 20. */
export const BUNKER_MAX_STEPS = 5;

const BUNKER_LADDER: ReadonlyArray<{ codicesCost: number; durationMs: number }> = [
  { codicesCost: 4, durationMs: 40_000 },
  { codicesCost: 8, durationMs: 70_000 },
  { codicesCost: 15, durationMs: 120_000 },
  { codicesCost: 25, durationMs: 180_000 },
  { codicesCost: 40, durationMs: 300_000 },
];

const BUNKER_NAMES: ReadonlyArray<{ name: string; description: string }> = [
  { name: "Bunker Works I — Staked Ground", description: "Surveyors learn the section's true edges: ground that was waste becomes ground that can hold a bunker." },
  { name: "Bunker Works II — Surveyed Lines", description: "Every approach paced and sighted: two more strongpoints fit the section without crowding its guns." },
  { name: "Bunker Works III — Deep Foundations", description: "Footings sunk to bedrock on broken country: slopes and rubble that refused a bunker now take one." },
  { name: "Bunker Works IV — The Held Mile", description: "The section run as one fortress: supply paths and fire lanes laid so two more bunkers strengthen the whole." },
  { name: "Bunker Works V — The Full Section", description: "The last ground given over: the section stands at its full twenty, every yard of it working." },
];

export const BUNKER_TREE: BunkerTech[] = BUNKER_LADDER.map((rung, i) => {
  const step = i + 1;
  const allowance = BUNKER_BASE_ALLOWANCE + BUNKER_STEP_BONUS * step;
  return {
    id: `bunker_${step}`,
    icon: "🏰",
    name: BUNKER_NAMES[i].name,
    description: BUNKER_NAMES[i].description,
    effect: `Section bunker allowance ${allowance} (was ${allowance - BUNKER_STEP_BONUS})`,
    codicesCost: rung.codicesCost,
    durationMs: rung.durationMs,
    unlocksStep: step,
  };
});

export function getBunkerTech(id: string): BunkerTech {
  return BUNKER_TREE.find((t) => t.id === id)!;
}
export function isBunkerTech(techId: string): boolean {
  return BUNKER_TREE.some((t) => t.id === techId);
}

/** Bunker Works steps completed (0..5) — the highest sequential prefix
 *  of the line; techsResearched IS the state. */
export function bunkerStepsCompleted(techsResearched: readonly string[]): number {
  let steps = 0;
  for (const node of BUNKER_TREE) {
    if (!techsResearched.includes(node.id)) break;
    steps = node.unlocksStep;
  }
  return steps;
}

/** THE allowance seam: extra bunkers per section earned by research —
 *  2 × completed Bunker Works steps (0..10). */
export function bunkerAllowanceBonus(techsResearched: readonly string[]): number {
  return BUNKER_STEP_BONUS * bunkerStepsCompleted(techsResearched);
}

/** A section's effective bunker allowance: the founding 10 plus the
 *  researched bonus. The one number beachhead placement reads. */
export function sectionBunkerAllowanceFor(techsResearched: readonly string[]): number {
  return BUNKER_BASE_ALLOWANCE + bunkerAllowanceBonus(techsResearched);
}

// ---- the Extraction line (Site Build, Hans Nov 6 2026) ----
// Hans's doctrine: extraction research makes the site extractor better in
// THREE named ways — it runs MORE EFFICIENT (more hours per battery pack),
// it extracts MORE QUICKLY (pull rate), and it carries a BIGGER LOAD
// (hopper capacity). A standalone line on the Defense shape: sequential
// nodes, own ids, completions land in techsResearched. The NUMBERS each
// level buys live in site-extractors.ts (EXTRACTION_GAINS, read through
// extractionGains(level)) so the tick and the Lab's NOW → NEXT read one
// table. COST/DURATION — PENCIL on the Defense ladder's shape (4/8/15/25
// Codices at 40s/70s/120s/180s); Hans's pen settles them.
export interface ExtractionTech {
  id: string;
  icon: string;
  name: string;
  description: string;
  effect: string;
  codicesCost: number;
  durationMs: number;
  /** The Extraction level this node raises the colony to (1..4). */
  unlocksLevel: number;
}

export const EXTRACTION_MAX_LEVEL = 4;

const EXTRACTION_LADDER: ReadonlyArray<{ codicesCost: number; durationMs: number }> = [
  { codicesCost: 2, durationMs: 40_000 },
  { codicesCost: 4, durationMs: 70_000 },
  { codicesCost: 8, durationMs: 120_000 },
  { codicesCost: 13, durationMs: 180_000 },
];

const EXTRACTION_NAMES: ReadonlyArray<{ name: string; description: string; effect: string }> = [
  { name: "Extraction I — Extractor Tuning", description: "Seat the cells true and time the stroke: the same packs carry the machine further.", effect: "Extractors run 2.5 hours per battery pack (was 2)" },
  { name: "Extraction II — Deep Bore Rigs", description: "Heavier rams and hotter bits: the ground gives up its wealth faster.", effect: "Extractors pull 35% faster" },
  { name: "Extraction III — Expanded Hoppers", description: "Bigger hoppers, stronger frames: a machine holds more of the dig before it must be emptied.", effect: "Extractor hoppers hold 60% more" },
  { name: "Extraction IV — Extractor Mastery", description: "Every gain, compounded: tuned cells, deep bores, and hoppers built like holds.", effect: "3 hours per pack · pull 60% faster · hoppers hold 120% more" },
];

export const EXTRACTION_TREE: ExtractionTech[] = EXTRACTION_LADDER.map((rung, i) => ({
  id: `extraction_${i + 1}`,
  icon: "⛏️",
  name: EXTRACTION_NAMES[i].name,
  description: EXTRACTION_NAMES[i].description,
  effect: EXTRACTION_NAMES[i].effect,
  codicesCost: rung.codicesCost,
  durationMs: rung.durationMs,
  unlocksLevel: i + 1,
}));

export function getExtractionTech(id: string): ExtractionTech {
  return EXTRACTION_TREE.find((t) => t.id === id)!;
}
export function isExtractionTech(techId: string): boolean {
  return EXTRACTION_TREE.some((t) => t.id === techId);
}

/** THE Extraction state reader: the colony's level (0..4), the highest
 *  sequential prefix of the line — techsResearched IS the state. */
export function extractionLevel(techsResearched: readonly string[]): number {
  let level = 0;
  for (const node of EXTRACTION_TREE) {
    if (!techsResearched.includes(node.id)) break;
    level = node.unlocksLevel;
  }
  return level;
}


// ---- the Spy line (Spy Research, Hans Nov 8 2026) ----
// The owner ordered the spy craft's research tree in NOW, a season ahead
// of the systems it serves: "part of the SPY RESEARCH I know we're going
// to introduce in version 2. But we can put the spy research in there,
// and people can be researching it even though they're not there — but
// they will be next season." Research persists across seasons (the
// rollover wipe never reaches techsResearched), so a season spent
// studying the quiet craft banks: when Version 2 wakes the spy systems,
// the researched colonies wake already studied.
//
// SHAPE: a standalone sequential line on the Extraction/Defense shape —
// own ids, no domain, no specialty (only the Leader's research attribute
// shortens the work), completions land in techsResearched.
//
// THE LINE, in order:
//   spy_1..spy_3 — HACKING, the root line, LIVE today: combo-lock
//     cracking for field crates (the gains live in hacking.ts, read
//     through hackingLevel() below — techsResearched IS the state).
//   spy_4..spy_6 — the wider spy craft, BANKED for Version 2: their
//     effects wake with the V2 spy systems. Their effect copy says so
//     plainly — researchable now, no fake effect today, no dead button
//     that lies. The owner grades this branch set.
// COST/DURATION — PENCIL on the house ladder (4/8/15/25 Codices at
// 40s/70s/120s/180s), extended two rungs for the deep craft (40/60
// Codices at 300s/600s, the Muster/Revelation depth). Hans's pen settles.
export interface SpyTech {
  id: string;
  icon: string;
  name: string;
  description: string;
  effect: string;
  codicesCost: number;
  durationMs: number;
  /** Hacking tier this node grants (1..3 for spy_1..spy_3; 0 = a banked
   *  Version 2 line — it deepens the craft without raising the live
   *  hacking tier). */
  hackingTier: number;
  /** True when the node's in-world effect belongs to Version 2: the
   *  research banks today and wakes next season. The Lab renders the
   *  tag; the effect copy carries the same honesty. */
  bankedForV2: boolean;
}

export const SPY_TREE: SpyTech[] = [
  { id: "spy_1", icon: "🔓", name: "Hacking I — Quiet Hands", description: "Fingers before force: your people learn the combo lock's grammar — pins, wheels, and patience.", effect: "Crack Tier 1 combo locks on field crates", codicesCost: 2, durationMs: 40_000, hackingTier: 1, bankedForV2: false },
  { id: "spy_2", icon: "🗝️", name: "Hacking II — Lockcraft", description: "Harder wheels, doubled pins: the craft deepens, and easy locks fall faster under practiced hands.", effect: "Crack Tier 2 combo locks · Tier 1 cracks faster", codicesCost: 4, durationMs: 70_000, hackingTier: 2, bankedForV2: false },
  { id: "spy_3", icon: "👻", name: "Hacking III — Ghost Fingers", description: "The best locks on the Shatterlands, opened without a mark: the crack leaves no sign it ever happened.", effect: "Crack Tier 3 combo locks · all cracks faster", codicesCost: 8, durationMs: 120_000, hackingTier: 3, bankedForV2: false },
  { id: "spy_4", icon: "📡", name: "Counter-Signals", description: "Static shaped like a lie: the enemy's probes and scans come home with the story you wrote for them.", effect: "Banks for Version 2 — when the spy systems wake, your probes and scans will lie for you", codicesCost: 13, durationMs: 180_000, hackingTier: 0, bankedForV2: true },
  { id: "spy_5", icon: "🎭", name: "False Colors", description: "A flag is a story other people's instruments believe: names, marks, and allegiances worn like coats.", effect: "Banks for Version 2 — when the spy systems wake, your colors will read as you choose", codicesCost: 20, durationMs: 300_000, hackingTier: 0, bankedForV2: true },
  { id: "spy_6", icon: "🕸️", name: "The Quiet Network", description: "Dead-drops, cut-outs, and patience measured in seasons: a web no single arrest can unravel.", effect: "Banks for Version 2 — when the spy systems wake, your network stands already woven", codicesCost: 30, durationMs: 600_000, hackingTier: 0, bankedForV2: true },
];

export function getSpyTech(id: string): SpyTech {
  return SPY_TREE.find((t) => t.id === id)!;
}
export function isSpyTech(techId: string): boolean {
  return SPY_TREE.some((t) => t.id === techId);
}

// ── Space Training — the TEASER line (owner 2026-11-08) ─────────────────────
// "We want teasers — we want people to ask questions about what's coming
// next." The line trains a colony for the war among the rocks: graviton
// boots, weightless drift, vacuum acclimation, asteroid fieldcraft, deep
// rock mining, asteroid warfare. NOTHING on this line has an in-world
// effect today — every step is researchable NOW, banks in the same
// season-persistent store as every other tree, and wakes in SEASON 4 when
// the war reaches the asteroids. The copy says so plainly; a teaser
// promises a war that IS coming, it never fakes a present effect.
// The first two names are the owner's own, verbatim.

export interface SpaceTech {
  id: string;
  icon: string;
  name: string;
  description: string;
  effect: string;
  codicesCost: number;
  durationMs: number;
  /** The season this step's effect wakes in. Every step: 4. */
  wakesSeason: number;
}

/** The season the whole Space Training line wakes in. */
export const SPACE_TRAINING_WAKES_SEASON = 4;

export const SPACE_TRAINING_TREE: SpaceTech[] = [
  {
    id: "space_1",
    icon: "🥾",
    name: "Graviton Boot Training",
    description:
      "Boots that grip hull and rock by graviton field. Crews drill in them until standing on a spinning stone feels like standing on a floor.",
    effect: `Banks for Season ${SPACE_TRAINING_WAKES_SEASON} — when the war reaches the rocks, trained crews move on hulls and asteroids like ground troops.`,
    codicesCost: 2,
    durationMs: 40_000,
    wakesSeason: SPACE_TRAINING_WAKES_SEASON,
  },
  {
    id: "space_2",
    icon: "🪶",
    name: "Floating Like a Feather",
    description:
      "Weightless drift, taught slow: how to fall forever and miss. A feather does not fight the fall — it rides it.",
    effect: `Banks for Season ${SPACE_TRAINING_WAKES_SEASON} — drift-trained crews cross open vacuum between rocks without burning their nerve or their fuel.`,
    codicesCost: 4,
    durationMs: 70_000,
    wakesSeason: SPACE_TRAINING_WAKES_SEASON,
  },
  {
    id: "space_3",
    icon: "🌌",
    name: "Vacuum Acclimation",
    description:
      "Suit discipline, seal checks, and breathing in the black until the void stops being an emergency and starts being a workplace.",
    effect: `Banks for Season ${SPACE_TRAINING_WAKES_SEASON} — acclimated crews work long shifts outside the hull when the asteroid fields open.`,
    codicesCost: 8,
    durationMs: 120_000,
    wakesSeason: SPACE_TRAINING_WAKES_SEASON,
  },
  {
    id: "space_4",
    icon: "☄️",
    name: "Asteroid Fieldcraft",
    description:
      "Reading a rock field the way ground troops read terrain: spin, shadow, drift lanes, and where a stone can hide a gun.",
    effect: `Banks for Season ${SPACE_TRAINING_WAKES_SEASON} — fieldcraft crews navigate and hold ground among the rocks when the fields open.`,
    codicesCost: 13,
    durationMs: 180_000,
    wakesSeason: SPACE_TRAINING_WAKES_SEASON,
  },
  {
    id: "space_5",
    icon: "⛏️",
    name: "Deep Rock Mining",
    description:
      "Cutting ore out of cold stone in vacuum — anchors, tethers, and patience. The rocks are rich; they are also patient killers.",
    effect: `Banks for Season ${SPACE_TRAINING_WAKES_SEASON} — mining crews work the deep rocks for ore when the fields open.`,
    codicesCost: 20,
    durationMs: 300_000,
    wakesSeason: SPACE_TRAINING_WAKES_SEASON,
  },
  {
    id: "space_6",
    icon: "⚔️",
    name: "Asteroid Warfare",
    description:
      "The destination of the whole line: fighting ship-to-rock and rock-to-rock, where cover moves, ground spins, and the sky is full of stone.",
    effect: `Banks for Season ${SPACE_TRAINING_WAKES_SEASON} — the war among the rocks. Crews who finished this line are ready the day it opens.`,
    codicesCost: 30,
    durationMs: 600_000,
    wakesSeason: SPACE_TRAINING_WAKES_SEASON,
  },
];

export function getSpaceTech(id: string): SpaceTech {
  return SPACE_TRAINING_TREE.find((t) => t.id === id)!;
}
export function isSpaceTech(techId: string): boolean {
  return SPACE_TRAINING_TREE.some((t) => t.id === techId);
}

/** Steps of the Space Training line banked so far (sequential prefix). */
export function spaceTrainingLevel(techsResearched: string[]): number {
  let n = 0;
  for (const t of SPACE_TRAINING_TREE) {
    if (!techsResearched.includes(t.id)) break;
    n += 1;
  }
  return n;
}

/** THE Hacking state reader: the colony's hacking tier (0..3) — the
 *  highest sequential prefix of the hacking root line (spy_1..spy_3).
 *  techsResearched IS the state; crates/hacking read the tier here. */
export function hackingLevel(techsResearched: readonly string[]): number {
  let level = 0;
  for (const node of SPY_TREE) {
    if (node.hackingTier === 0) break;
    if (!techsResearched.includes(node.id)) break;
    level = node.hackingTier;
  }
  return level;
}

export const HACKING_MAX_LEVEL = 3;

// ---- the Orbital line (Space Chapter, Hans Nov 8 2026) ----
// The mining proficiency line: the space chapter's own research. The
// Extraction line's shape exactly (sequential nodes, own ids,
// completions in techsResearched), because the belt work IS
// extraction under another sky. The NUMBERS live in space-belts.ts
// (ORBITAL_GAINS, read through orbitalGains(level)) so the cutting
// judge and the Lab's NOW → NEXT read one table. COST/DURATION —
// PENCIL on the Extraction ladder's shape; Hans's pen settles them.
export interface OrbitalTech {
  id: string;
  icon: string;
  name: string;
  description: string;
  effect: string;
  codicesCost: number;
  durationMs: number;
  /** The Orbital level this node raises the colony to (1..4). */
  unlocksLevel: number;
}

export const ORBITAL_MAX_LEVEL = 4;

const ORBITAL_LADDER: ReadonlyArray<{ codicesCost: number; durationMs: number }> = [
  { codicesCost: 2, durationMs: 40_000 },
  { codicesCost: 4, durationMs: 70_000 },
  { codicesCost: 8, durationMs: 120_000 },
  { codicesCost: 13, durationMs: 180_000 },
];

const ORBITAL_NAMES: ReadonlyArray<{ name: string; description: string; effect: string }> = [
  { name: "Orbital I — Station Keeping", description: "Hold a hull dead-still over a turning rock: the first skill of the belt trade, learned cold.", effect: "Belt cutters pull 35% faster" },
  { name: "Orbital II — Deep Cut Rigs", description: "Heavier beams and patient feed rates: the rock gives up its wealth faster.", effect: "Belt cutters pull 80% faster" },
  { name: "Orbital III — Hold Bracing", description: "Brace the belly for dense loads: a working hull carries its dig packed true.", effect: "Holds carry 40% more on belt runs" },
  { name: "Orbital IV — Belt Mastery", description: "Every gain, compounded: still hands, deep cuts, and holds packed like vaults.", effect: "Pull twice as fast · holds carry 40% more" },
];

export const ORBITAL_TREE: OrbitalTech[] = ORBITAL_LADDER.map((rung, i) => ({
  id: `orbital_${i + 1}`,
  icon: "🛰️",
  name: ORBITAL_NAMES[i].name,
  description: ORBITAL_NAMES[i].description,
  effect: ORBITAL_NAMES[i].effect,
  codicesCost: rung.codicesCost,
  durationMs: rung.durationMs,
  unlocksLevel: i + 1,
}));

export function getOrbitalTech(id: string): OrbitalTech {
  return ORBITAL_TREE.find((t) => t.id === id)!;
}
export function isOrbitalTech(techId: string): boolean {
  return ORBITAL_TREE.some((t) => t.id === techId);
}

/** THE Orbital state reader: the colony's level (0..4), the highest
 *  sequential prefix of the line — techsResearched IS the state. */
export function orbitalLevel(techsResearched: readonly string[]): number {
  let level = 0;
  for (const node of ORBITAL_TREE) {
    if (!techsResearched.includes(node.id)) break;
    level = node.unlocksLevel;
  }
  return level;
}

// ---- leaders (named colonists — earned, not gacha, never purchasable) ----
// Starter roster covers 3 of the 5 specialty lines (limited slots → a tradeoff
// about who to develop). More leaders join through deeds/rescue, not purchase.

export function starterLeaders(now: number): Leader[] {
  return [
    lead("vaera", "Vaera Sun", "economist", { research: 4, economy: 5, combat: 2, engineering: 2 }, now),
    lead("oric", "Oric Vey", "tactician", { research: 3, economy: 1, combat: 5, engineering: 2 }, now),
    lead("senna", "Senna Kade", "engineer", { research: 3, economy: 2, combat: 2, engineering: 5 }, now),
  ];
}

/** The leader a colony RESCUES by completing the deep clean-return deed. */
export function rescueLeader(now: number): Leader {
  return lead("aran", "Aran Holt", "logistician", { research: 3, economy: 2, combat: 3, engineering: 4 }, now);
}

// ---- the Gravimetric line (Wormhole build, Hans Nov 21 2026) ----
// The owner's training gate on the sector scan, ruled Nov 21 2026:
//   Level 1 — the sector scan OPENS. Below 1 there is no scan at
//             all (the door stands; tapping it speaks the gate and
//             offers the road to the Lab — the Button Law).
//   Every level — a little more scan DISTANCE. The reach table is
//             single-sourced in ground/sector-scan.ts
//             (SCAN_RANGE_TABLE) so the scan and the Lab's
//             NOW → NEXT read one table.
//   Level 3 — wormhole-class contacts can be read AT ALL, and only
//             with a level 3 engineer riding the scanning ship
//             (the crew gate, mech-skills' line). Below either
//             leg, a wormhole never appears on any scan, no matter
//             how close — "that's just part of it."
//   Levels 4–5 — more distance, to the full reads the scan
//             shipped with (the whole belt; a section and a half).
// A standalone line on the Extraction shape: sequential nodes, own
// ids, completions land in techsResearched. COST/DURATION — PENCIL
// on the house ladder (4/8/15/25 Codices at 40s/70s/120s/180s) with
// the deep rung at the Spy line's depth (40 Codices at 300s).
// Hans's pen settles them.
export interface GravimetricTech {
  id: string;
  icon: string;
  name: string;
  description: string;
  effect: string;
  codicesCost: number;
  durationMs: number;
  /** The Gravimetric level this node raises the colony to (1..5). */
  unlocksLevel: number;
}

export const GRAVIMETRIC_MAX_LEVEL = 5;

/** The wormhole read's research leg (owner, Nov 21 2026): at this
 *  Gravimetric level — with the engineer leg beside it — the scan
 *  can read a wormhole at all. */
export const GRAVIMETRIC_WORMHOLE_LEVEL = 3;

const GRAVIMETRIC_LADDER: ReadonlyArray<{ codicesCost: number; durationMs: number }> = [
  { codicesCost: 2, durationMs: 40_000 },
  { codicesCost: 4, durationMs: 70_000 },
  { codicesCost: 8, durationMs: 120_000 },
  { codicesCost: 13, durationMs: 180_000 },
  { codicesCost: 20, durationMs: 300_000 },
];

const GRAVIMETRIC_NAMES: ReadonlyArray<{ name: string; description: string; effect: string }> = [
  { name: "Gravimetrics I — The Gradiometer", description: "Build the instrument that reads how gravity changes from point to point — the only ears that can hear a mass that isn't there.", effect: "The sector scan opens" },
  { name: "Gravimetrics II — Longer Ears", description: "A wider baseline and a quieter bench: the same anomalies, read from further off.", effect: "Scan reach grows" },
  { name: "Gravimetrics III — The Negative Read", description: "Learn to read the signature that pushes instead of pulling. Some things in the dark are doors.", effect: "Wormholes read on the scan — with a level 3 engineer riding the ship" },
  { name: "Gravimetrics IV — Deep Field", description: "Array the gradiometers along the hull and let them argue: the noise falls away, the reach stands.", effect: "Scan reach grows" },
  { name: "Gravimetrics V — Gravimetric Mastery", description: "Every gain, compounded: the whole field on one read, near and far in the same breath.", effect: "Full reach — the whole belt, a section and a half of country" },
];

export const GRAVIMETRIC_TREE: GravimetricTech[] = GRAVIMETRIC_LADDER.map((rung, i) => ({
  id: `gravimetric_${i + 1}`,
  icon: "🌀",
  name: GRAVIMETRIC_NAMES[i].name,
  description: GRAVIMETRIC_NAMES[i].description,
  effect: GRAVIMETRIC_NAMES[i].effect,
  codicesCost: rung.codicesCost,
  durationMs: rung.durationMs,
  unlocksLevel: i + 1,
}));

export function getGravimetricTech(id: string): GravimetricTech {
  return GRAVIMETRIC_TREE.find((t) => t.id === id)!;
}
export function isGravimetricTech(techId: string): boolean {
  return GRAVIMETRIC_TREE.some((t) => t.id === techId);
}

/** THE Gravimetric state reader: the colony's level (0..5), the
 *  highest sequential prefix of the line — techsResearched IS the
 *  state. Level 0 = no scan; 1 = the scan opens; 3 = wormholes
 *  can be read (with the engineer leg). */
export function gravimetricLevel(techsResearched: readonly string[]): number {
  let level = 0;
  for (const node of GRAVIMETRIC_TREE) {
    if (!techsResearched.includes(node.id)) break;
    level = node.unlocksLevel;
  }
  return level;
}

// ---- i18n render helpers (cfg.research.*) -----------------------------------
// slot-label.ts convention: the English literal stays in the table above; the
// key resolves at RENDER time. techText covers TECH_TREE, REVELATION_TREE and
// ARMORY_TREE (their ids are disjoint, so one helper serves all three).
export type TechTextField = "name" | "description" | "effect";

export function techText(t: T, id: string, field: TechTextField, fallback: string): string {
  return t(`cfg.research.${keyifySegment(id)}.${field}`, fallback);
}

export function specialtyLabel(t: T, specialty: Specialty, fallback: string): string {
  return t(`cfg.research.specialty.${keyifySegment(specialty)}.label`, fallback);
}

/** Leader display names (built by lead() with id "ld-<short>"; the key uses
 *  the short id, e.g. cfg.research.leader.vaera.name). */
export function leaderName(t: T, leader: { id: string; name: string }): string {
  const short = leader.id.startsWith("ld-") ? leader.id.slice(3) : leader.id;
  return t(`cfg.research.leader.${keyifySegment(short)}.name`, leader.name);
}

function lead(
  id: string,
  name: string,
  specialty: Specialty,
  attributes: Leader["attributes"],
  now: number,
): Leader {
  const xp = freshLeaderXpState(now);
  return {
    id: `ld-${id}`,
    name,
    specialty,
    attributes,
    joinedAt: now,
    assignment: null, // techId currently researching, or null when free
    history: [],
    status: "active",
    breakthroughs: 0,
    codicesEarned: 0,
    xp: xp.xp,
    unspentPoints: 0,
    xpPointsGranted: 0,
    specialization: null,
    day: xp.day,
    dayXp: xp.dayXp,
  };
}
