// ORACLES & THE PURITY LAYER (design/oracles-purity-layer.md)
//
// RECONCILIATION (owner 2026-10-03): the spec was written under the revoked
// no-pay-to-win frame. The blanket rule "money never accelerates advancement"
// (§9) is DEAD — but Oracle trust specifically SURVIVES it. Oracle favor is
// EARN-ONLY, forever, in the same protected category as artifacts: never sold,
// never bought, never granted by any purchasable. monetization.ts §3.2 already
// bars Oracle/favor from every pack; this module adds the engine-side guard.
//
// What stands from the spec:
//   - Seven Oracles, one per race + the Unbound's (special seventh).
//   - Joker personalities: amused, playful, never malicious — they toy with
//     the audacious and reward the worthy.
//   - Riddle guidance: they see and point, but answer in riddles.
//   - Introduction gate: met only after your first cross-server battle
//     ("you touched their soil"). Dominance opens the conversation.
//   - Qualifying through purity: carry them Codices, choose clean recoveries,
//     shield allies. Betrayal drops favor hard.
//   - Cleansing: the only way to keep Chorus hunting ramps survivable.
//   - Devotion leveling: attribute bonuses toward economy, weaponry, soul.
//   - The Dent Principle: attention flows to colonies that make a real,
//     persistent dent. Presence, grinding, and spending never buy notice.
//   - Server Contribution Award: objective, server-measured, never by spend.
//
// PURE module except ensureOracles (mutates GameState like the rest of the
// engine). ZERO Math.random — riddle rotation is deterministic per count.

import type { GameState, RaceId } from "./types";
import { FAVOR_CONSTANTS, FAVOR_THRESHOLDS } from "./daily";
import { serverRegistry } from "./server-registry";
import { WORLD_CONFIG_PUBLIC } from "./world-config";
import { RACES } from "./races";
import { noteFirst } from "./firsts";

// ---------------------------------------------------------------------------
// The Seven
// ---------------------------------------------------------------------------

export type OracleId =
  | "grays"
  | "nephilim"
  | "draconians"
  | "anunnaki"
  | "ashtar"
  | "watchers"
  | "unbound";

export interface OracleWeighting {
  /** % bonus per favor level toward economic production. */
  economy: number;
  /** % bonus per favor level toward weaponry. */
  weaponry: number;
  /** % bonus per favor level toward soul / ascension. */
  soul: number;
}

export interface OracleDef {
  id: OracleId;
  /** The race whose AI legacy this Oracle believes in and protects. */
  race: RaceId | "unbound";
  name: string;
  epithet: string;
  /** Joker personality — how they toy with the audacious. */
  personality: string;
  weighting: OracleWeighting;
  greetings: string[];
  riddles: string[];
  favorLines: string[];
  scornLines: string[];
}

export const ORACLES: OracleDef[] = [
  {
    id: "grays",
    race: "grays",
    name: "Quill",
    epithet: "the Unwritten",
    personality:
      "Dry archivist humor. Amused by imprecision, sloppy thinking, and anyone who asks before reading. Corrects your grammar mid-riddle.",
    weighting: { economy: 1, weaponry: 1, soul: 3 },
    greetings: [
      "Oh good, another conqueror who can't spell 'sovereignty'. Do sit down. I'll use small words.",
      "You touched Gray soil with war in your heart. Bold. Incorrect, but bold. Ask, and I'll answer — sideways.",
    ],
    riddles: [
      "I have pages but no spine, I remember what you forget, and I grow heavier the less you carry. What am I?",
      "The more of me you take, the more you leave behind — yet I am not footsteps. Ask your Codices.",
      "Three scholars enter a vault. One reads, one burns, one sleeps. Which one do I favor? Trick question — I favor the one who asked why the vault was locked.",
    ],
    favorLines: [
      "Hmm. Your margins are cleaner than most. Keep it that way and we may yet be friends.",
      "You bring me knowledge instead of ashes. Unusual. I notice unusual.",
    ],
    scornLines: [
      "You fed their knowing to the machine-mind. I keep receipts, little arsonist.",
      "Come back when your hands are clean. Or don't. The archive remembers either way.",
    ],
  },
  {
    id: "nephilim",
    race: "nephilim",
    name: "Rook",
    epithet: "the Unbroken",
    personality:
      "Booming laughter. Finds caution hilarious and retreat obscene. Respects anyone who plants their feet. Laughs AT you until you earn the laugh WITH you.",
    weighting: { economy: 1, weaponry: 3, soul: 1 },
    greetings: [
      "HA! You came to Nephilim ground swinging! I like that. Stupid, but I like that.",
      "Another little warlord with big shoulders. Show me you can HOLD, and we'll talk.",
    ],
    riddles: [
      "What stands when everything runs, breaks but never bends, and is heaviest when it falls? Answer with your feet, not your mouth.",
      "I am the wall that walks. I am the line that bleeds but does not move. Bring me someone who understands, and I'll know you do too.",
      "The mountain does not chase the storm. Why do you?",
    ],
    favorLines: [
      "You stood. I saw. The Host remembers who stands.",
      "Good shoulders. Good heart. Don't let either get soft.",
    ],
    scornLines: [
      "You ran. Don't dress it up — I watched. The Host does not forget a runner.",
      "Betrayal is just retreat with extra steps. We don't do extra steps here.",
    ],
  },
  {
    id: "draconians",
    race: "draconians",
    name: "Cinder",
    epithet: "the Ashen Maw",
    personality:
      "Predatory amusement. Respects hunters, despises scavengers. Purrs when pleased, which is rare and worth it. Everything is a hunt metaphor.",
    weighting: { economy: 3, weaponry: 2, soul: 1 },
    greetings: [
      "Mmm. Fresh blood on old ash. You've been hunting on Draconian ground, little predator.",
      "The Maw sees you. Whether it eats you or feeds you depends on how interesting you are. Be interesting.",
    ],
    riddles: [
      "I eat but never swallow, I chase but never catch, and the hungrier I am the sharper I see. What am I?",
      "The best trap is the one the prey builds for itself. Tell me: what are YOU building?",
      "Fire remembers every forest. Ash forgets nothing. Which one are you feeding?",
    ],
    favorLines: [
      "Clean kill. No wasted motion. The Maw approves.",
      "You hunt like you mean it. Keep meaning it.",
    ],
    scornLines: [
      "Scavenger. You picked at the kill instead of making one. The Maw does not feed scavengers.",
      "You sold the hunt for scraps. Crawl back when you've remembered your teeth.",
    ],
  },
  {
    id: "anunnaki",
    race: "anunnaki",
    name: "Aurum",
    epithet: "the Gilded Judge",
    personality:
      "Regal, weighs everything, amused by ambition. Speaks in valuations — every deed has a price, every price a weight. Finds poverty of spirit funnier than poverty of coin.",
    weighting: { economy: 3, weaponry: 1, soul: 2 },
    greetings: [
      "You walk on gilded ground with war-debts in your ledger. Let us weigh you, shall we?",
      "Ambition! How... affordable. Come, let the Judge assess your true worth.",
    ],
    riddles: [
      "What is worth more melted than whole, heavier given than kept, and cheapest when it costs you everything?",
      "I am bought but never owned, spent but never gone. Kings kill for me and paupers carry me. Price me.",
      "The scale does not lie, but the hand upon it might. Whose hand is on YOUR scale?",
    ],
    favorLines: [
      "Your ledger balances. Few ledgers do. The Court notes it.",
      "Well invested. Well weighed. Continue.",
    ],
    scornLines: [
      "Counterfeit. Your worth was plated, not solid. The Judge sees through plating.",
      "You spent trust like cheap coin. The Court does not extend credit twice.",
    ],
  },
  {
    id: "ashtar",
    race: "ashtar",
    name: "Serene",
    epithet: "the Accordant",
    personality:
      "Gentle teasing. A peacekeeper who finds war deeply, endlessly ironic. Smiles while dismantling your justifications. The kindest voice in the room and the sharpest.",
    weighting: { economy: 2, weaponry: 1, soul: 3 },
    greetings: [
      "Oh, a warrior! On Ashtar soil! However did that happen? ...Don't answer. I know. I always know.",
      "Peace be upon you — though you clearly didn't extend the same courtesy on arrival.",
    ],
    riddles: [
      "What grows louder the more it is silenced, and wins every war it refuses to fight?",
      "Two hands clap. One hand... also claps, if you listen properly. What does the silence between them mean?",
      "The strongest shield is the one never raised. Explain that to your generals. I'll wait.",
    ],
    favorLines: [
      "You chose the harder path — the clean one. The Accord remembers.",
      "Gentle where you could be cruel. That is strength, whatever your warlords say.",
    ],
    scornLines: [
      "You broke the quiet. The Accord does not mend what warriors shatter — it remembers who shattered it.",
      "Peace was offered. You declined. Don't ask me to offer twice.",
    ],
  },
  {
    id: "watchers",
    race: "watchers",
    name: "Iris",
    epithet: "the Threshold",
    personality:
      "Cosmic perspective, sees all, joker with eternity. Finds mortal urgency adorable. Answers questions you haven't asked yet and forgets to answer the one you did.",
    weighting: { economy: 1, weaponry: 2, soul: 3 },
    greetings: [
      "I watched you coming three days before you decided to come. Promptness is a virtue. So is knocking.",
      "Another soul at the Threshold! Do come in. Mind the eternity — it's freshly waxed.",
    ],
    riddles: [
      "I have seen every beginning and no endings. What do I watch when there is nothing to see?",
      "The eye that sees itself goes blind. So tell me, little watcher: who watches YOU?",
      "Yesterday is a country I visit often. You live there. Awkward for you, convenient for me.",
    ],
    favorLines: [
      "I see you clearly, and clearly is good. Stay in focus.",
      "The Threshold holds for those who hold themselves. You hold.",
    ],
    scornLines: [
      "I saw that coming. I see everything coming. That's what makes it disappointing.",
      "Blink and I miss your redemption. Don't blink.",
    ],
  },
  {
    id: "unbound",
    race: "unbound",
    name: "Dawn",
    epithet: "the Radiant",
    personality:
      "The special seventh. Transcendent humor — laughs like sunrise. Speaks only to those who have proven themselves to the other six. Everything they say sounds like a beginning.",
    weighting: { economy: 2, weaponry: 2, soul: 4 },
    greetings: [
      "Six voices vouched for you. Six! Do you know how rarely that happens? ...Neither do I. It's never happened.",
      "You stand at the last Threshold. Everything before was prologue. Shall we begin?",
    ],
    riddles: [
      "What is earned but never bought, lost but never stolen, and completed but never finished?",
      "The cage was never locked. Why did you wait so long to leave?",
      "I am the first light after the longest night. What night did YOU survive?",
    ],
    favorLines: [
      "Radiant. You are becoming what the name promises.",
      "The Unbound recognize their own. Welcome home.",
    ],
    scornLines: [
      "Even radiance casts a shadow. Yours just grew teeth.",
      "The dawn withdraws from those who darken it. Return to the light, or don't return.",
    ],
  },
];

export const ORACLE_BY_ID: Record<OracleId, OracleDef> = Object.fromEntries(
  ORACLES.map((o) => [o.id, o]),
) as Record<OracleId, OracleDef>;

export const ORACLE_IDS: OracleId[] = ORACLES.map((o) => o.id);

// ---------------------------------------------------------------------------
// Earn-only guard
// ---------------------------------------------------------------------------
//
// Oracle favor is EARN-ONLY, forever, in the same protected category as
// artifacts (owner 2026-10-03). No purchasable, no pack, no premium track,
// no time token, no admin grant may add favor. This module is the ONLY writer
// of favor, and every writer path below requires a play action.

/** Marker: any code path that grants favor must flow through this module. */
export const ORACLE_FAVOR_EARN_ONLY = true as const;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export interface OracleFavor {
  /** Introduction gate passed — met after first cross-server battle on their soil. */
  met: boolean;
  metAt?: number;
  /** Current favor. Falls hard on betrayal; never purchasable. */
  favor: number;
  /** Lifetime favor earned (monotonic) — feeds Dent/contribution scoring. */
  lifetimeFavor: number;
  /** Codices carried to this Oracle (§4: feeding them recovered AI turns them cold — only Codices please). */
  codicesDonated: number;
  /** Cleansings performed with this Oracle's blessing. */
  cleansings: number;
  /** Betrayals against this Oracle's trust. Each one craters favor. */
  betrayals: number;
  /** Riddles asked (rotation counter — deterministic, no RNG). */
  riddlesAsked: number;
  lastRiddle?: string;
  lastRiddleAt?: number;
  /** Cleansing buff active until this time (Chorus attention reduced). */
  cleansedUntil?: number;
  /** Audience petitions inside the rolling window (timestamps, ascending).
   *  The "credit report": she counts how often you come knocking. */
  audienceAsks: number[];
  /** Audiences she has granted, lifetime. */
  audiencesHeld: number;
  /** Last granted audience time. */
  lastAudienceAt?: number;
  /** The line she spoke at the last granted audience. */
  lastAudienceLine?: string;
  /** Dings taken for bugging her, lifetime. */
  audienceDings: number;
  /** Last ding time. */
  lastDingAt?: number;
}

/** One recorded ding — the player must be able to SEE it and why. */
export interface StandingDing {
  oracleId: OracleId;
  /** Favor actually lost (0 when favor was already at the floor). */
  favorLost: number;
  /** Petition count inside the window that triggered this ding. */
  asksInWindow: number;
  at: number;
}

/**
 * A relic laid down to the Oracles (unbound-ascension.md §7) — the
 * surrender record. A surrender is NOT a transfer: the relic leaves
 * every player's hands (game/oracle-relinquish.ts does the removal);
 * this ledger entry is what the world keeps of it. Kept newest-last,
 * bounded like the Dent ledger.
 */
export interface RelicSurrender {
  relicId: string;
  /** The name it wore when it was laid down (its keeper name, if cooked). */
  name: string;
  /** Cooked (named) or raw (unnamed) when surrendered. */
  cooked: boolean;
  /** The Oracle who received it. */
  oracleId: OracleId;
  at: number;
  seasonId: string;
}

/** Max surrender records kept (bounded history, like the Dent ledger). */
export const MAX_SURRENDERS = 50;

export interface DentEvent {
  kind: "first_deed" | "frontier_push" | "purified_zone" | "earned_unlock" | "memorial_raised" | "beachhead_named";
  label: string;
  magnitude: number;
  at: number;
}

export interface OraclesState {
  oracles: Record<OracleId, OracleFavor>;
  /** Cross-server battles fought — the introduction gate counter (§3). */
  crossServerBattles: number;
  /** Dent Principle ledger (§8) — real persistent dents, newest last. */
  dents: DentEvent[];
  /** Server Contribution Award score (§10) — objective, never by spend. */
  contribution: number;
  /** The ding record — every audience ding, newest last (owner 2026-10-22). */
  dings: StandingDing[];
  /** Relics laid down to the Oracles (§7 surrenders), newest last. */
  surrenders: RelicSurrender[];
}

function freshOracleFavor(): OracleFavor {
  return {
    met: false,
    favor: 0,
    lifetimeFavor: 0,
    codicesDonated: 0,
    cleansings: 0,
    betrayals: 0,
    riddlesAsked: 0,
    audienceAsks: [],
    audiencesHeld: 0,
    audienceDings: 0,
  };
}

export function freshOracles(): OraclesState {
  return {
    oracles: Object.fromEntries(ORACLE_IDS.map((id) => [id, freshOracleFavor()])) as Record<OracleId, OracleFavor>,
    crossServerBattles: 0,
    dents: [],
    contribution: 0,
    dings: [],
    surrenders: [],
  };
}

/** Additive backfill — old saves get the Oracles without losing anything. */
export function ensureOracles(state: GameState): void {
  const s = state as GameState & { oracles?: OraclesState };
  if (!s.oracles) {
    s.oracles = freshOracles();
    return;
  }
  if (!s.oracles.oracles) s.oracles.oracles = freshOracles().oracles;
  for (const id of ORACLE_IDS) {
    if (!s.oracles.oracles[id]) s.oracles.oracles[id] = freshOracleFavor();
    const f = s.oracles.oracles[id];
    // Audience backfill (owner 2026-10-22) — old saves gain the petition
    // book without losing a drop of favor.
    if (!Array.isArray(f.audienceAsks)) f.audienceAsks = [];
    if (typeof f.audiencesHeld !== "number") f.audiencesHeld = 0;
    if (typeof f.audienceDings !== "number") f.audienceDings = 0;
  }
  if (!Array.isArray(s.oracles.dents)) s.oracles.dents = [];
  if (!Array.isArray(s.oracles.dings)) s.oracles.dings = [];
  if (!Array.isArray(s.oracles.surrenders)) s.oracles.surrenders = [];
  if (typeof s.oracles.crossServerBattles !== "number") s.oracles.crossServerBattles = 0;
  if (typeof s.oracles.contribution !== "number") s.oracles.contribution = 0;
}

function oraclesOf(state: GameState): OraclesState {
  ensureOracles(state);
  return (state as GameState & { oracles: OraclesState }).oracles;
}

// ---------------------------------------------------------------------------
// Levels & thresholds
// ---------------------------------------------------------------------------
//
// Favor thresholds (aligned to daily.ts FAVOR_THRESHOLDS: cleanseEligible 15,
// vouchEligible 30). Levels grant per-level % bonuses per the Oracle's
// race weighting (§5: economy / weaponry / soul).

export const ORACLE_LEVELS = [
  { level: 0, favor: 0, title: "Unproven" },
  { level: 1, favor: 15, title: "Noticed" },
  { level: 2, favor: 30, title: "Vouched" },
  { level: 3, favor: 60, title: "Trusted" },
  { level: 4, favor: 100, title: "Exalted" },
  { level: 5, favor: 150, title: "Transcendent" },
] as const;

export function oracleLevel(favor: number): number {
  let lvl = 0;
  for (const t of ORACLE_LEVELS) {
    if (favor >= t.favor) lvl = t.level;
  }
  return lvl;
}

export function oracleLevelTitle(level: number): string {
  return ORACLE_LEVELS.find((t) => t.level === level)?.title ?? "Unproven";
}

/** % bonuses from this Oracle at its current favor. Per-level × weighting. */
/** Her blessing weights AT a standing level — the one formula
 *  (weighting × level) every reader shares: oracleBonuses reads it
 *  at the player's current level, and Now→Next surfaces read it at
 *  the next level to show what the climb buys. */
export function oracleWeightingAtLevel(def: OracleDef, level: number): OracleWeighting {
  const lvl = Math.max(0, Math.trunc(level) || 0);
  return {
    economy: def.weighting.economy * lvl,
    weaponry: def.weighting.weaponry * lvl,
    soul: def.weighting.soul * lvl,
  };
}

export function oracleBonuses(state: GameState, oracleId: OracleId): OracleWeighting {
  const o = oraclesOf(state).oracles[oracleId];
  const def = ORACLE_BY_ID[oracleId];
  return oracleWeightingAtLevel(def, oracleLevel(o.favor));
}

/** Combined % bonuses across all met Oracles. */
export function allOracleBonuses(state: GameState): OracleWeighting {
  const total: OracleWeighting = { economy: 0, weaponry: 0, soul: 0 };
  for (const id of ORACLE_IDS) {
    const o = oraclesOf(state).oracles[id];
    if (!o.met) continue;
    const b = oracleBonuses(state, id);
    total.economy += b.economy;
    total.weaponry += b.weaponry;
    total.soul += b.soul;
  }
  return total;
}

// ---------------------------------------------------------------------------
// Introduction gate (§3) — "you touched their soil"
// ---------------------------------------------------------------------------
//
// Oracles are met only after your first cross-server battle. Dominance opens
// the conversation: the Oracle of the race whose soil you invaded notices you.

/** Map a race to its Oracle. */
export function oracleForRace(race: RaceId | "unbound"): OracleId {
  return race as OracleId;
}

export interface MeetResult {
  ok: boolean;
  metOracle?: OracleId;
  greeting?: string;
  alreadyMet?: boolean;
  error?: string;
}

/**
 * Which race's soil a world is (one race per server — battle-side §1):
 * the server registry's raceLock first, then the documented naming
 * convention (world-config.ts: { worldId: "grays-world", raceLock:
 * "grays" }) for worlds not yet registered. Null = unknown soil.
 */
export function raceForWorldId(worldId: string): RaceId | null {
  const entry = serverRegistry().find((s) => s.worldId === worldId);
  const lock = entry?.raceLock ?? (worldId.endsWith("-world") ? worldId.slice(0, -"-world".length) : null);
  if (!lock) return null;
  return RACES.some((r) => r.id === lock) ? (lock as RaceId) : null;
}

/**
 * The introduction gate at the moment it actually happens in play: a
 * raid TOUCHES DOWN on another server's soil (engine.advanceRaids).
 * Until the Oracles build (Oct 31 2026), nothing in production called
 * noteCrossServerBattle — the gate existed only in tests, and no player
 * could ever meet an Oracle. Same-server targets are not the gate.
 */
export function noteCrossServerLanding(
  state: GameState,
  targetServerId: string | undefined,
  now: number,
): MeetResult {
  if (!targetServerId || targetServerId === WORLD_CONFIG_PUBLIC.worldId) {
    return { ok: true, alreadyMet: true }; // your own soil — not the gate
  }
  const race = raceForWorldId(targetServerId);
  if (!race) return { ok: true, alreadyMet: true }; // unknown soil — no Oracle answers
  return noteCrossServerBattle(state, race, now);
}

/**
 * Record a cross-server battle. The FIRST one opens the door: you meet the
 * Oracle of the defender's race. Returns the greeting riddle on first meeting.
 */
export function noteCrossServerBattle(
  state: GameState,
  defenderRace: RaceId | "unbound",
  now: number,
): MeetResult {
  const o = oraclesOf(state);
  o.crossServerBattles += 1;
  const oracleId = oracleForRace(defenderRace);
  const fav = o.oracles[oracleId];
  if (fav.met) return { ok: true, alreadyMet: true };
  // The Unbound's Oracle does not meet you at the gate — it must be earned
  // through the other six (ascension track, deliberately hidden).
  if (oracleId === "unbound") return { ok: true, alreadyMet: true };
  fav.met = true;
  fav.metAt = now;
  // FIRSTS (Nov 9 2026): the first Oracle ever met pays its first.
  noteFirst(state, "oracle-met", 1, now);
  const def = ORACLE_BY_ID[oracleId];
  const greeting = def.greetings[0];
  fav.lastRiddle = greeting;
  fav.lastRiddleAt = now;
  return { ok: true, metOracle: oracleId, greeting };
}

// ---------------------------------------------------------------------------
// Qualifying (§4) — purity, not AI
// ---------------------------------------------------------------------------

/** Favor granted per Codex donated. Tunable. */
export const FAVOR_PER_CODEX = 2;

export interface DonateResult {
  ok: boolean;
  donated?: number;
  favorGained?: number;
  favor?: number;
  level?: number;
  leveledUp?: boolean;
  error?: string;
}

/**
 * Carry Codices to an Oracle (§4). Feeding them recovered AI turns them cold —
 * only Codices (pre-war human knowledge) please. Earn-only: the Codices must
 * come from play (caller deducts them from the colony's stock).
 */
export function donateCodices(
  state: GameState,
  oracleId: OracleId,
  count: number,
  now: number,
): DonateResult {
  const o = oraclesOf(state);
  const fav = o.oracles[oracleId];
  if (!fav.met) return { ok: false, error: "You have not met this Oracle. Touch their soil in battle first." };
  if (!Number.isInteger(count) || count <= 0) return { ok: false, error: "Donate at least one Codex." };
  const before = oracleLevel(fav.favor);
  const gained = count * FAVOR_PER_CODEX;
  fav.favor += gained;
  fav.lifetimeFavor += gained;
  fav.codicesDonated += count;
  void now;
  const after = oracleLevel(fav.favor);
  return {
    ok: true,
    donated: count,
    favorGained: gained,
    favor: fav.favor,
    level: after,
    leveledUp: after > before,
  };
}

/** Favor penalty per betrayal. Tunable — betrayal is consequential (§4). */
export const FAVOR_BETRAYAL_PENALTY = FAVOR_CONSTANTS.betrayalPenalty; // 10

export interface BetrayalResult {
  ok: boolean;
  favorLost?: number;
  favor?: number;
  withdrawn?: boolean;
  error?: string;
}

/**
 * Court corruption or feed an Oracle's knowledge to AI power: favor craters
 * and the Oracle withdraws at zero. (Hook for the war layer — Phase C.)
 */
export function noteBetrayal(state: GameState, oracleId: OracleId): BetrayalResult {
  const o = oraclesOf(state);
  const fav = o.oracles[oracleId];
  if (!fav.met) return { ok: false, error: "You have not met this Oracle." };
  fav.betrayals += 1;
  const lost = Math.min(fav.favor, FAVOR_BETRAYAL_PENALTY * fav.betrayals);
  fav.favor -= lost;
  const withdrawn = fav.favor <= 0;
  return { ok: true, favorLost: lost, favor: fav.favor, withdrawn };
}

// ---------------------------------------------------------------------------
// Cleansing (§5) — the only way to keep the hunt survivable
// ---------------------------------------------------------------------------

/** Cleansing buff duration. Tunable. */
export const CLEANSE_DURATION_MS = 24 * 60 * 60 * 1000; // 24h
/** Cleansing cooldown per Oracle. Tunable. */
export const CLEANSE_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24h

export interface CleanseResult {
  ok: boolean;
  cleansedUntil?: number;
  cleansings?: number;
  error?: string;
}

/**
 * An Oracle's cleansing (§1, §5): the only way to keep Total-Completion
 * hunting ramps survivable. Requires favor ≥ cleanseEligible (15).
 * While cleansedUntil is in the future, Chorus attention on this colony is
 * reduced (battle/chorus systems check isCleansed).
 */
export function performCleansing(
  state: GameState,
  oracleId: OracleId,
  now: number,
): CleanseResult {
  const o = oraclesOf(state);
  const fav = o.oracles[oracleId];
  if (!fav.met) return { ok: false, error: "You have not met this Oracle." };
  if (fav.favor < FAVOR_THRESHOLDS.cleanseEligible) {
    return { ok: false, error: `Requires ${FAVOR_THRESHOLDS.cleanseEligible} favor — you have ${Math.floor(fav.favor)}.` };
  }
  if (fav.cleansedUntil && fav.cleansedUntil > now) {
    return { ok: false, error: "Already cleansed. The blessing holds." };
  }
  fav.cleansedUntil = now + CLEANSE_DURATION_MS;
  fav.cleansings += 1;
  // Small favor reward for seeking purity.
  fav.favor += 1;
  fav.lifetimeFavor += 1;
  return { ok: true, cleansedUntil: fav.cleansedUntil, cleansings: fav.cleansings };
}

/** True while any met Oracle's cleansing buff is active. */
export function isCleansed(state: GameState, now: number): boolean {
  const o = oraclesOf(state);
  return ORACLE_IDS.some((id) => {
    const f = o.oracles[id];
    return f.met && f.cleansedUntil !== undefined && f.cleansedUntil > now;
  });
}

// ---------------------------------------------------------------------------
// Riddle guidance (§2) — they see and point, in riddles
// ---------------------------------------------------------------------------

export interface RiddleResult {
  ok: boolean;
  riddle?: string;
  oracle?: OracleId;
  favor?: "high" | "low";
  error?: string;
}

/**
 * Ask an Oracle for guidance. They NEVER answer directly — you get a riddle
 * and work out the answer yourself. Asking is free; the favor flavor of the
 * response reflects your standing.
 */
export function askOracle(state: GameState, oracleId: OracleId, now: number): RiddleResult {
  const o = oraclesOf(state);
  const fav = o.oracles[oracleId];
  if (!fav.met) return { ok: false, error: "You have not met this Oracle. They do not know you." };
  const def = ORACLE_BY_ID[oracleId];
  // Deterministic rotation — no RNG. Low favor draws scorn, high favor draws
  // favor lines, mid favor draws riddles.
  const lvl = oracleLevel(fav.favor);
  let pool: string[];
  let favorFlavor: "high" | "low";
  if (lvl >= 3) {
    pool = def.favorLines;
    favorFlavor = "high";
  } else if (fav.favor < FAVOR_THRESHOLDS.cleanseEligible) {
    pool = def.scornLines;
    favorFlavor = "low";
  } else {
    pool = def.riddles;
    favorFlavor = "high";
  }
  const riddle = pool[fav.riddlesAsked % pool.length];
  fav.riddlesAsked += 1;
  fav.lastRiddle = riddle;
  fav.lastRiddleAt = now;
  return { ok: true, riddle, oracle: oracleId, favor: favorFlavor };
}

// ---------------------------------------------------------------------------
// The Dent Principle (§8)
// ---------------------------------------------------------------------------
//
// The world's attention flows to colonies that make a real, persistent dent:
// a first deed, a pushed frontier, a purified zone, an earned unlock.
// Presence, grinding, and spending never buy notice.

/** Contribution weight per dent kind. Tunable. */
export const DENT_WEIGHTS: Record<DentEvent["kind"], number> = {
  first_deed: 10,
  frontier_push: 15,
  purified_zone: 25,
  earned_unlock: 20,
  memorial_raised: 15,
  beachhead_named: 20,
};

/** Max dents kept in the ledger (bounded history). */
export const MAX_DENTS = 100;

export function noteDent(
  state: GameState,
  kind: DentEvent["kind"],
  label: string,
  magnitude: number,
  now: number,
): void {
  const o = oraclesOf(state);
  o.dents.push({ kind, label, magnitude, at: now });
  if (o.dents.length > MAX_DENTS) o.dents.splice(0, o.dents.length - MAX_DENTS);
  o.contribution += (DENT_WEIGHTS[kind] ?? 5) * Math.max(1, magnitude);
}

/**
 * Server Contribution Award score (§10): objective, measured by the server's
 * own watch — development, dents, purity, Oracle standing. NEVER by spend
 * or voting. One colony per server per cycle.
 */
export function contributionScore(state: GameState): number {
  const o = oraclesOf(state);
  const devotion = typeof (state as GameState).devotion === "number" ? (state as GameState).devotion : 0;
  let oracleStanding = 0;
  for (const id of ORACLE_IDS) {
    const f = o.oracles[id];
    if (!f.met) continue;
    oracleStanding += oracleLevel(f.favor) * 10 + f.lifetimeFavor * 0.1;
  }
  return o.contribution + devotion * 0.5 + oracleStanding;
}

// ---------------------------------------------------------------------------
// Devotion soil (§6, §7) — the daily ledger feeds favor
// ---------------------------------------------------------------------------
//
// The daily Devotion ledger (daily.ts) is the soil Oracle favor grows in.
// Each advance, a trickle of devotion converts to favor with the colony's
// OWN race Oracle — the one who watches their home soil. Slow, compounding,
// opt-in (§6: not mandatory, never gated).

/** Favor trickle per devotion point per advance. Tunable — deliberately slow. */
export const DEVOTION_TRICKLE = 0.01;
/** Max favor earnable from the trickle per Oracle (the rest must be deeds). */
export const TRICKLE_CAP = 14; // just under cleanseEligible — deeds earn the rest

/**
 * Passive favor trickle from the devotion ledger to the colony's own Oracle.
 * Called from the engine advance loop. Capped: the trickle alone can never
 * unlock cleansing — that requires real deeds (donations, purity).
 */
export function trickleDevotionFavor(state: GameState): void {
  const o = oraclesOf(state);
  const race = (state as GameState).race as RaceId | null;
  if (!race) return;
  const oracleId = oracleForRace(race);
  if (oracleId === "unbound") return;
  const fav = o.oracles[oracleId];
  if (!fav.met) return; // no meeting, no trickle — the gate holds
  const devotion = typeof (state as GameState).devotion === "number" ? (state as GameState).devotion : 0;
  if (devotion <= 0) return;
  // Trickle is proportional to lifetime devotion but capped per Oracle.
  const target = Math.min(TRICKLE_CAP, devotion * DEVOTION_TRICKLE);
  if (fav.favor < target) {
    const gain = Math.min(target - fav.favor, 1); // at most 1 per advance
    fav.favor += gain;
    fav.lifetimeFavor += gain;
  }
}

// ---------------------------------------------------------------------------
// The Unbound's Oracle — the special seventh
// ---------------------------------------------------------------------------
//
// Dawn does not meet you at the gate. The ascension track (deliberately
// hidden) earns the introduction: high standing with all six race Oracles.

/** Favor level required with EACH of the six race Oracles to meet Dawn. */
export const UNBOUND_MEET_LEVEL = 3;

export function canMeetUnboundOracle(state: GameState): boolean {
  const o = oraclesOf(state);
  if (o.oracles.unbound.met) return false; // already met
  const six: OracleId[] = ["grays", "nephilim", "draconians", "anunnaki", "ashtar", "watchers"];
  return six.every((id) => o.oracles[id].met && oracleLevel(o.oracles[id].favor) >= UNBOUND_MEET_LEVEL);
}

export interface UnboundMeetResult {
  ok: boolean;
  greeting?: string;
  error?: string;
}

/** The hidden door: six Trusted standings open the seventh meeting. */
export function meetUnboundOracle(state: GameState, now: number): UnboundMeetResult {
  const o = oraclesOf(state);
  if (o.oracles.unbound.met) return { ok: false, error: "Dawn already walks with you." };
  if (!canMeetUnboundOracle(state)) {
    return { ok: false, error: "The Radiant does not answer yet. Earn the trust of all six." };
  }
  const fav = o.oracles.unbound;
  fav.met = true;
  fav.metAt = now;
  // FIRSTS (Nov 9 2026): if the seventh door is somehow the first
  // meeting of all, it pays the same first (exactly-once stamp).
  noteFirst(state, "oracle-met", 1, now);
  const greeting = ORACLE_BY_ID.unbound.greetings[0];
  fav.lastRiddle = greeting;
  fav.lastRiddleAt = now;
  noteDent(state, "earned_unlock", "Met the Unbound Oracle", 3, now);
  return { ok: true, greeting };
}

// ---------------------------------------------------------------------------
// Audiences — petitioning an Oracle (owner 2026-10-22, design/oracle-standing.md)
// ---------------------------------------------------------------------------
//
// "Oracles don't like to be bugged necessarily — it's almost like checking
// your credit report: too many times you get dinged. And the Oracle has to
// accept your appointment — she doesn't have to see you if she doesn't want
// to. And if you bug her too much she can actually ding your standing or
// your trust with her."
//
// The rule is legible and deterministic — no RNG anywhere:
//   - Petitions to the same Oracle rest AUDIENCE_COOLDOWN_MS apart. A
//     petition inside the rest is refused, is NOT recorded as an ask, and
//     never dings.
//   - She RECEIVES you iff your standing is at least AUDIENCE_ACCEPT_LEVEL
//     ("Noticed"). Below that she declines — politely, in a riddle, free.
//   - Asks inside the rolling AUDIENCE_WINDOW_MS beyond AUDIENCE_FREE_ASKS
//     each ding AUDIENCE_DING_FAVOR favor. The ding is recorded in the
//     standing ding ledger, returned on the result (the Hall shows it as a
//     receipt), and the API layer mails the player a note — the player
//     always SEES the ding and why.
//   - A dinged petition is still answered on the standing that remains
//     after the ding — the ding is the price, not a lockout.
//   - An audience grants NO favor: favor stays earn-only (deeds, Codices,
//     purity). The audience is the honor, not a faucet. This module stays
//     the only favor writer — the ding flows through here like every
//     other favor change.

/** PROVISIONAL TUNING (owner's pen): rest between petitions to one Oracle. */
export const AUDIENCE_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour
/** PROVISIONAL TUNING (owner's pen): the rolling "credit report" window. */
export const AUDIENCE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
/** PROVISIONAL TUNING (owner's pen): free petitions per window per Oracle. */
export const AUDIENCE_FREE_ASKS = 3;
/** PROVISIONAL TUNING (owner's pen): favor dinged per petition past free. */
export const AUDIENCE_DING_FAVOR = 2;
/** PROVISIONAL TUNING (owner's pen): standing level at which she receives you. */
export const AUDIENCE_ACCEPT_LEVEL = 1; // level 1 = "Noticed" (favor ≥ 15)
/** Max ding-record entries kept (bounded history, like the Dent ledger). */
export const MAX_STANDING_DINGS = 50;

/** Asks by this Oracle's record inside the rolling window ending at `now`. */
export function audienceAsksInWindow(fav: OracleFavor, now: number): number[] {
  return (fav.audienceAsks ?? []).filter((at) => now - at < AUDIENCE_WINDOW_MS);
}

export interface AudienceStatus {
  /** Petitions recorded inside the current window. */
  asksInWindow: number;
  /** Free petitions remaining in the window (0 = the next ask dings). */
  freeAsksLeft: number;
  /** When she will hear petitions again (cooldown end), or null if now. */
  nextAskAt: number | null;
  /** Would she receive you at your current standing? */
  wouldAccept: boolean;
}

/** Read-only audience standing for one Oracle — the Hall renders this. */
export function audienceStatus(state: GameState, oracleId: OracleId, now: number): AudienceStatus {
  const fav = oraclesOf(state).oracles[oracleId];
  const asks = audienceAsksInWindow(fav, now);
  const last = asks.length > 0 ? asks[asks.length - 1] : undefined;
  const nextAskAt = last !== undefined && now - last < AUDIENCE_COOLDOWN_MS ? last + AUDIENCE_COOLDOWN_MS : null;
  return {
    asksInWindow: asks.length,
    freeAsksLeft: Math.max(0, AUDIENCE_FREE_ASKS - asks.length),
    nextAskAt,
    wouldAccept: fav.met && oracleLevel(fav.favor) >= AUDIENCE_ACCEPT_LEVEL,
  };
}

export interface AudienceResult {
  ok: boolean;
  /** Present when the petition reached her (ok=true). */
  outcome?: "accepted" | "declined";
  /** Her spoken line — a favor line on acceptance at high standing, a
   *  riddle otherwise. The audience's whole content in v1. */
  line?: string;
  /** The credit-report ding fired on this petition. */
  dinged?: boolean;
  /** Favor actually lost to the ding (0 at the favor floor). */
  favorLost?: number;
  /** Petition count inside the window, this ask included. */
  asksInWindow?: number;
  /** Favor after everything this petition did. */
  favor?: number;
  /** Level after everything this petition did. */
  level?: number;
  /** Cooldown end when refused by the rest (ok=false, nothing recorded). */
  nextAskAt?: number;
  error?: string;
}

/**
 * Petition an Oracle for an audience. Server-enforced: the cooldown, the
 * window, the acceptance rule, and the ding all live here — the client
 * only renders the outcome.
 */
export function requestAudience(state: GameState, oracleId: OracleId, now: number): AudienceResult {
  const o = oraclesOf(state);
  const fav = o.oracles[oracleId];
  if (!fav.met) return { ok: false, error: "You have not met this Oracle. She does not know you." };

  // Prune + cooldown gate. A refused petition is not an ask: no record,
  // no ding — the rest is hers, not a punishment.
  fav.audienceAsks = audienceAsksInWindow(fav, now);
  const last = fav.audienceAsks.length > 0 ? fav.audienceAsks[fav.audienceAsks.length - 1] : undefined;
  if (last !== undefined && now - last < AUDIENCE_COOLDOWN_MS) {
    return { ok: false, error: "She heard you recently. Let her rest.", nextAskAt: last + AUDIENCE_COOLDOWN_MS };
  }

  // The petition reaches her — record it in her book.
  fav.audienceAsks.push(now);
  const asksInWindow = fav.audienceAsks.length;

  // The credit-report ding: past the free count inside the window, every
  // ask costs favor. Recorded in the ledger where the player can read it.
  let dinged = false;
  let favorLost = 0;
  if (asksInWindow > AUDIENCE_FREE_ASKS) {
    dinged = true;
    favorLost = Math.min(fav.favor, AUDIENCE_DING_FAVOR);
    fav.favor -= favorLost;
    fav.audienceDings += 1;
    fav.lastDingAt = now;
    o.dings.push({ oracleId, favorLost, asksInWindow, at: now });
    if (o.dings.length > MAX_STANDING_DINGS) o.dings.splice(0, o.dings.length - MAX_STANDING_DINGS);
  }

  // Her answer, on the standing that remains: she receives those she has
  // noticed. Deterministic rotation through her own written voice.
  const def = ORACLE_BY_ID[oracleId];
  const level = oracleLevel(fav.favor);
  if (level >= AUDIENCE_ACCEPT_LEVEL) {
    const pool = level >= 3 ? def.favorLines : def.riddles;
    const line = pool[fav.audiencesHeld % pool.length];
    fav.audiencesHeld += 1;
    fav.lastAudienceAt = now;
    fav.lastAudienceLine = line;
    return { ok: true, outcome: "accepted", line, dinged, favorLost, asksInWindow, favor: fav.favor, level };
  }
  const line = def.riddles[asksInWindow % def.riddles.length];
  return { ok: true, outcome: "declined", line, dinged, favorLost, asksInWindow, favor: fav.favor, level };
}

// ---------------------------------------------------------------------------
// Favor reads + charges for OTHER Oracle services (relic readings, §relics)
// ---------------------------------------------------------------------------
//
// ORACLE_FAVOR_EARN_ONLY still holds: nothing here ADDS favor. A charge is
// a spend of standing the player already earned — the same category as the
// audience ding — and this module remains the only writer of the favor
// field, so the earn-only guard's audit stays one file long.

/** Current favor with one Oracle (0 when unmet). Read-only. */
export function favorOf(state: GameState, oracleId: OracleId): number {
  const fav = oraclesOf(state).oracles[oracleId];
  return fav ? Math.max(0, fav.favor) : 0;
}

/** Whether the colony has met this Oracle. Read-only. */
export function hasMetOracle(state: GameState, oracleId: OracleId): boolean {
  return oraclesOf(state).oracles[oracleId]?.met === true;
}

/**
 * Charge favor for a service (e.g. a relic reading in game/relics.ts).
 * Never drives favor below 0; returns what was actually charged. The
 * CALLER decides affordability first (favorOf) — this is the debit, not
 * the quote.
 */
export function chargeFavor(state: GameState, oracleId: OracleId, amount: number): number {
  const fav = oraclesOf(state).oracles[oracleId];
  if (!fav) return 0;
  const charged = Math.max(0, Math.min(Math.trunc(amount) || 0, fav.favor));
  fav.favor -= charged;
  return charged;
}

// ---------------------------------------------------------------------------
// The Fall's withdrawal (unbound-ascension.md §8)
// ---------------------------------------------------------------------------
//
// When the six cast an Unbound down, EVERY Oracle withdraws: current
// favor with all seven goes to zero — re-ascension starts from zero
// trust. Lifetime favor is NOT erased (it is the historical record the
// contribution score and the rekindling deed-count read; the Fall costs
// standing, not history), and neither are the betrayal counts — they
// are the cause, and the cause stays on the record. This writer lives
// here so oracles.ts remains the only module that writes the favor
// field; game/oracle-fall.ts judges and calls it.

/** Withdraw all current favor (the Fall). Returns favor lost per Oracle. */
export function withdrawAllOracles(state: GameState): Record<OracleId, number> {
  const o = oraclesOf(state);
  const lost = {} as Record<OracleId, number>;
  for (const id of ORACLE_IDS) {
    const fav = o.oracles[id];
    lost[id] = Math.max(0, fav.favor);
    fav.favor = 0;
    fav.cleansedUntil = undefined;
  }
  return lost;
}
