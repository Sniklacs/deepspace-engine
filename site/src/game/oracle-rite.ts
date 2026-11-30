// THE DAILY RITE — the Oracle's Gifts & the Daily Word
// (design/oracle-gifts-daily.md, owner design 2026-10-06; companion to
// design/oracles-purity-layer.md).
//
// Until this module, the Daily Word was a REHEARSAL: a read-only ritual
// spoken over the planet each morning from outside the game. This module
// is the rite itself, inside the engine, generated from the colony's own
// real state at the UTC day turn:
//
//   · §3 THE DAILY WORD — at server reset (00:00 UTC) her Oracle speaks:
//     sometimes a blessing, sometimes just words, sometimes she says
//     nothing at all and only smiles. Delivered by mailbox (announcement
//     + mailbox, "checked on login") and read in the Oracle Hall.
//   · §1 WHO SHE IS — the grandmother of the planet: a FREE SPIRIT. The
//     WHEN is hers; the WHAT follows the planet (§2 if-then logic):
//     war on the wind → her shield; her people raiding hard → spoils and
//     a named hot site; an alliance's day → laurels, by name; nothing
//     patterned → whatever she feels like.
//   · §4 THE INTEL BRIEFING — the word carries her early warning: the
//     hot site is REAL (her drop blessing rests on that ground today),
//     beachhead warnings read the colony's own fronts and battles.
//   · §5 THE UNBOUND — the ascended receive the word from EVERY Oracle
//     who knows them: six grandmothers, six blessings. (The ascension
//     state is read from oracle-ascension.ts's block, never written.)
//
// DETERMINISM: the engine's house discipline — ZERO Math.random in the
// rite's choices. The day, the colony, and the Oracle seed a hash; the
// same morning always speaks the same word. (Blessing EFFECTS that ride
// existing resolution rolls — drops, yields — multiply the engine's own
// rolls; the rite never rolls its own dice.)
//
// EARN-ONLY: the rite grants grace, never favor. Favor still flows only
// through oracles.ts. Nothing here is purchasable, and no store path
// touches the rite (the gifts doc §9: gifts are her grace, not a purchase).
//
// PENCILS: the gifts doc §10 leaves every magnitude and duration to the
// owner ("Exact blessing magnitudes and durations: owner to decide").
// Every number below is marked PROVISIONAL TUNING (owner's pen) and lives
// in the one RITE_TUNING table. Durations: the word is spoken at the day
// turn and her blessing holds for that UTC day — the smallest honest
// reading of "the daily word" (§3).

import type { GameState, RaceId } from "./types";
import { ORACLES, ORACLE_BY_ID, oracleForRace, oracleLevel, type OracleId } from "./oracles";
import { utcDayKey } from "./monetization";
import { sendMail } from "./mailbox";
import { ZONES } from "./zones";

// ---------------------------------------------------------------------------
// The blessings catalog — design/oracle-blessings.json is the source of
// truth for the repertoire; the ids/kinds/names here mirror it 1:1 (a test
// pins the mirror). "Grandmother can do whatever she wants with her kids:
// add a blessing here and it's in the repertoire."
// ---------------------------------------------------------------------------

export type RiteBlessingKind =
  | "harvest"
  | "training"
  | "raid"
  | "combat-defense"
  | "combat-offense"
  | "chorus-debuff"
  | "alliance"
  | "mood"
  | "civil-war";

export interface RiteBlessingDef {
  id: string;
  name: string;
  kind: RiteBlessingKind;
  description: string;
}

export const RITE_BLESSINGS: RiteBlessingDef[] = [
  { id: "bountiful-harvest", name: "Bountiful Harvest", kind: "harvest", description: "Resource harvest amounts increased across her planet." },
  { id: "swift-muster", name: "Swift Muster", kind: "training", description: "Troop training/muster times shortened." },
  { id: "chorus-spoils", name: "Chorus Spoils", kind: "raid", description: "Better drops from Chorus raids; rare drops (chipsets, artifacts) more frequent." },
  { id: "grandmothers-shield", name: "Grandmother's Shield", kind: "combat-defense", description: "Her people take less damage — strength, health, cover effectiveness up." },
  { id: "grandmothers-wrath", name: "Grandmother's Wrath", kind: "combat-offense", description: "Her people hit harder — damage and kill rate up." },
  { id: "softened-chorus", name: "Softened Chorus", kind: "chorus-debuff", description: "The Chorus weakens — their lines a little softer, their aim a little worse." },
  { id: "alliance-laurels", name: "Alliance Laurels", kind: "alliance", description: "Public honor by name in the daily word, plus a blessing that fits the growth." },
  { id: "grandmothers-smile", name: "Grandmother's Smile", kind: "mood", description: "She says nothing and only smiles. May carry a small hidden bonus — or nothing at all." },
  { id: "grandmothers-rebuke", name: "Grandmother's Rebuke", kind: "civil-war", description: "She does not like civil war. When her citizens fight each other, she scolds them publicly." },
];

export const RITE_BLESSING_BY_ID: Record<string, RiteBlessingDef> = Object.fromEntries(
  RITE_BLESSINGS.map((b) => [b.id, b]),
);

// ---------------------------------------------------------------------------
// PROVISIONAL TUNING — every magnitude is the owner's pen (gifts doc §10).
// ---------------------------------------------------------------------------

export const RITE_TUNING = {
  /** Bountiful Harvest: expedition ember yield multiplier. */
  harvestYieldMult: 1.25,
  /** Chorus Spoils: chipset/drop chance multiplier. */
  raidDropMult: 1.5,
  /** The named hot site: drop chance multiplier on that ground today. */
  hotSiteDropMult: 1.5,
  /** The named hot site: ember yield multiplier on that ground today. */
  hotSiteYieldMult: 1.25,
  /** Swift Muster: muster time multiplier at the Cradle muster door. */
  trainingTimeMult: 0.75,
  /** Grandmother's Shield: added protection in expedition wildcards. */
  shieldProtectionBonus: 0.15,
  /** Grandmother's Wrath: combat effectiveness multiplier. */
  wrathCombatMult: 1.15,
  /** Softened Chorus: wildcard catastrophe/mauling chance multiplier. */
  softenedWildcardMult: 0.85,
  /** Alliance Laurels: the materials blessing (donated supplies). */
  laurelsSupplies: 40,
  /** Grandmother's Smile: when the smile carries something, this many
   *  embers. Half of smile days carry nothing at all (§3/§10 pencil). */
  smileEmbers: 5,
  /** Pattern gate: battles resolved inside this window count as "raids
   *  spiking" at this many or more. */
  raidSpikeWindowMs: 24 * 60 * 60 * 1000,
  raidSpikeCount: 3,
} as const;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export type RiteMood = "smiling" | "smug" | "silent";

export interface OracleWord {
  oracleId: OracleId;
  /** Her mood today: smiling (a blessing), smug (she names names), or
   *  silent (she only smiles). The planet learns to read them (§3). */
  mood: RiteMood;
  /** Her spoken words — a riddle, or a favor line at high standing.
   *  She answers in riddles; the word is no exception (§2 purity doc). */
  line: string;
  /** The blessing she lays on her people today, when she lays one. */
  blessingId?: string;
  /** The intel briefing (§4): display-ready lines, each one true of the
   *  colony's own world today. */
  intel: string[];
}

export interface OracleRiteState {
  /** UTC day key this word was spoken for. */
  dayKey: string;
  /** One word for the unascended; the Unbound hear every grandmother (§5). */
  words: OracleWord[];
  /** The site she names hot today — her drop/yield blessing rests there. */
  hotSiteZoneId?: string;
  generatedAt: number;
}

type WithRite = GameState & { oracleRite?: OracleRiteState };

export function freshOracleRite(): OracleRiteState {
  return { dayKey: "", words: [], generatedAt: 0 };
}

/** Additive backfill — old saves gain the rite without losing anything. */
export function ensureOracleRite(state: GameState): void {
  const s = state as WithRite;
  if (!s.oracleRite) {
    s.oracleRite = freshOracleRite();
    return;
  }
  if (typeof s.oracleRite.dayKey !== "string") s.oracleRite.dayKey = "";
  if (!Array.isArray(s.oracleRite.words)) s.oracleRite.words = [];
  if (typeof s.oracleRite.generatedAt !== "number") s.oracleRite.generatedAt = 0;
}

function riteOf(state: GameState): OracleRiteState {
  ensureOracleRite(state);
  return (state as WithRite).oracleRite!;
}

/** Today's word, or null before the first day turn speaks it. Read-only. */
export function todaysRite(state: GameState, now: number): OracleRiteState | null {
  const r = (state as WithRite).oracleRite;
  if (!r || r.dayKey !== utcDayKey(now) || r.words.length === 0) return null;
  return r;
}

// ---------------------------------------------------------------------------
// Deterministic seeding — the same morning speaks the same word.
// ---------------------------------------------------------------------------

function hashSeed(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function pick<T>(pool: readonly T[], seed: number): T {
  return pool[seed % pool.length];
}

// ---------------------------------------------------------------------------
// Planet signals — read from the colony's own real state, nothing invented.
// ---------------------------------------------------------------------------

export interface RiteSignals {
  /** A battle is live right now (the beachhead is filling up). */
  warActive: boolean;
  /** Battles resolved inside the spike window (her people are fighting). */
  recentBattles: number;
  /** Expeditions completed inside the spike window (raiding hard). */
  recentRuns: number;
  /** The colony's war band, when it stands in one. */
  allianceName?: string;
}

export function riteSignals(state: GameState, now: number): RiteSignals {
  const since = now - RITE_TUNING.raidSpikeWindowMs;
  const battles = state.battles ?? [];
  // SCAR GUARDS (Nov 23 2026): these signal scans run inside advance();
  // a non-record entry counts as no signal, never as a throw.
  const warActive = battles.some((b) => !!b && typeof b === "object" && b.status === "active");
  const recentBattles = battles.filter(
    (b) => !!b && typeof b === "object" && b.status === "resolved" && b.result !== null && b.result.resolvedAt >= since,
  ).length;
  const runs = state.expeditions ?? [];
  const recentRuns = runs.filter(
    (e) => !!e && typeof e === "object" && e.status === "complete" && typeof e.completedAt === "number" && e.completedAt >= since,
  ).length;
  // The war band this colony stands in, if any. Read-only mirror of
  // war/alliances.ts allianceOf(state, colonyId) — the canonical writer
  // lives there; the colony id follows the same fallback chain as
  // market.ts colonyIdOf (colonyId, then gameId, then the legacy literal).
  let allianceName: string | undefined;
  const colonyId = (state as GameState & { colonyId?: string }).colonyId ?? state.gameId ?? "colony";
  const store = (state as GameState & { alliances?: Record<string, { name?: string; members?: { colonyId: string }[] }> }).alliances;
  if (store) {
    for (const a of Object.values(store)) {
      // SCAR GUARD (Nov 23 2026): members that are not an array (or hold
      // non-record entries) name no band — the bare `a?.members?.some`
      // threw on a string members and on a null member entry.
      if (a && Array.isArray(a.members) && a.members.some((m) => !!m && typeof m === "object" && m.colonyId === colonyId)) {
        allianceName = typeof a.name === "string" ? a.name : undefined;
        break;
      }
    }
  }
  return { warActive, recentBattles, recentRuns, allianceName };
}

// ---------------------------------------------------------------------------
// The word's generation — if-then first (§2), free spirit after (§1).
// ---------------------------------------------------------------------------

/** The hot site of the day: a deep scientific site (chipsets live there),
 *  chosen deterministically — and mechanically hot while she names it. */
export function hotSiteFor(dayKey: string, colonyKey: string): string | undefined {
  const deep = ZONES.filter((z) => (z.chipsetChance ?? 0) > 0);
  if (deep.length === 0) return undefined;
  return pick(deep, hashSeed(`hot:${dayKey}:${colonyKey}`)).id;
}

function zoneName(zoneId: string): string {
  return ZONES.find((z) => z.id === zoneId)?.name ?? zoneId;
}

function herLine(state: GameState, oracleId: OracleId, seed: number): string {
  const def = ORACLE_BY_ID[oracleId];
  const fav = (state as GameState & { oracles?: { oracles: Record<string, { favor: number }> } }).oracles?.oracles?.[oracleId];
  const lvl = oracleLevel(fav?.favor ?? 0);
  // At high standing she speaks warmly; otherwise the word is a riddle —
  // "what Oracle doesn't answer that way?" (purity doc §2).
  const pool = lvl >= 3 ? def.favorLines : def.riddles;
  return pick(pool, seed);
}

function generateWord(
  state: GameState,
  oracleId: OracleId,
  dayKey: string,
  colonyKey: string,
  signals: RiteSignals,
  hotSiteZoneId: string | undefined,
): OracleWord {
  const def = ORACLE_BY_ID[oracleId];
  const seed = hashSeed(`rite:${dayKey}:${colonyKey}:${oracleId}`);
  const intel: string[] = [];

  // §4 — the briefing rides every word: the hot site is named daily.
  if (hotSiteZoneId) {
    intel.push(`Run ${zoneName(hotSiteZoneId)} today — the drops are kind on that ground. She is watching it.`);
  }
  if (signals.warActive) {
    intel.push("War is on the wind — a battle is live on your ground today. Hold what is yours.");
  } else if (signals.recentBattles >= RITE_TUNING.raidSpikeCount) {
    intel.push("Raids are on the rise today — the fighting has been heavy, and she has counted every one.");
  }

  // §2 — the if-then table, in the book's own order.
  if (signals.warActive || signals.recentBattles >= RITE_TUNING.raidSpikeCount) {
    // IF war is populating / her people are being raided THEN her shield.
    return { oracleId, mood: "smiling", line: herLine(state, oracleId, seed), blessingId: "grandmothers-shield", intel };
  }
  if (signals.recentRuns >= RITE_TUNING.raidSpikeCount) {
    // IF her people raid the Chorus hard THEN spoils, aimed at the hot site.
    return { oracleId, mood: "smiling", line: herLine(state, oracleId, seed), blessingId: "chorus-spoils", intel };
  }
  if (signals.allianceName && seed % 3 === 0) {
    // §6 — she notes the alliances and brags on them, by name. (Which
    // alliance grew MOST is a server-wide measure this colony's state
    // cannot see; v1 honors the colony's own band on its laurel days —
    // flagged for the owner, see the build report.)
    intel.push(`She names ${signals.allianceName} in the word today — grandmother is bragging on her own.`);
    return { oracleId, mood: "smug", line: herLine(state, oracleId, seed), blessingId: "alliance-laurels", intel };
  }

  // §1 — nothing patterned: free-spirit spoiling. Her choice, seeded.
  const choice = seed % 6;
  if (choice === 0) return { oracleId, mood: "smiling", line: herLine(state, oracleId, seed), blessingId: "bountiful-harvest", intel };
  if (choice === 1) return { oracleId, mood: "smiling", line: herLine(state, oracleId, seed), blessingId: "swift-muster", intel };
  if (choice === 2) return { oracleId, mood: "smiling", line: herLine(state, oracleId, seed), blessingId: "grandmothers-wrath", intel };
  if (choice === 3) return { oracleId, mood: "smiling", line: herLine(state, oracleId, seed), blessingId: "softened-chorus", intel };
  if (choice === 4) {
    // §3 — sometimes she says nothing at all and only smiles.
    return { oracleId, mood: "silent", line: `${def.name} says nothing today. She only smiles.`, blessingId: "grandmothers-smile", intel };
  }
  // Sometimes just words — a riddle and nothing more.
  return { oracleId, mood: "silent", line: herLine(state, oracleId, seed), intel };
}

/** Who hears the word: the colony's own grandmother — and, for the
 *  Unbound, every grandmother (§5). Dawn speaks once she is met. */
function speakersFor(state: GameState): OracleId[] {
  const race = state.race as RaceId | null;
  if (!race) return [];
  const own = oracleForRace(race);
  const asc = (state as GameState & { ascension?: { elevated?: boolean } }).ascension;
  if (!asc?.elevated) return [own];
  const six = ORACLES.filter((o) => o.race !== "unbound").map((o) => o.id);
  const heard: OracleId[] = six.includes(own) ? [...six] : [own, ...six];
  const dawn = (state as GameState & { oracles?: { oracles: Record<string, { met: boolean }> } }).oracles?.oracles?.unbound;
  if (dawn?.met) heard.push("unbound");
  return heard;
}

// ---------------------------------------------------------------------------
// Reconcile — the day turn speaks the word (advance-loop, idempotent).
// ---------------------------------------------------------------------------

export interface RiteReconcileResult {
  spoke: boolean;
  words: OracleWord[];
}

/**
 * Roll the rite at the UTC day turn — the same lazy, offline-safe,
 * idempotent pattern as reconcileDaily. Generates the word from the
 * colony's real state, lays the day's blessings, delivers small material
 * grace (laurels' supplies, the smile's embers) and mails the word.
 * No-ops within the same day and for un-founded (race-null) colonies.
 */
export function reconcileOracleRite(state: GameState, now: number): RiteReconcileResult {
  const rite = riteOf(state);
  const dayKey = utcDayKey(now);
  if (rite.dayKey === dayKey) return { spoke: false, words: rite.words };
  const speakers = speakersFor(state);
  if (speakers.length === 0) return { spoke: false, words: [] };

  const colonyKey = state.gameId ?? "unfounded";
  const signals = riteSignals(state, now);
  const hotSiteZoneId = hotSiteFor(dayKey, colonyKey);
  const words = speakers.map((id) => generateWord(state, id, dayKey, colonyKey, signals, hotSiteZoneId));

  rite.dayKey = dayKey;
  rite.words = words;
  rite.hotSiteZoneId = hotSiteZoneId;
  rite.generatedAt = now;

  // Material grace that arrives WITH the word (pencils, RITE_TUNING):
  // laurels donate materials; a smile SOMETIMES carries a little ember.
  for (const w of words) {
    if (w.blessingId === "alliance-laurels") {
      state.resources.supplies += RITE_TUNING.laurelsSupplies;
    }
    if (w.blessingId === "grandmothers-smile") {
      const seed = hashSeed(`smile:${dayKey}:${colonyKey}:${w.oracleId}`);
      if (seed % 2 === 0) state.resources.embers += RITE_TUNING.smileEmbers;
    }
  }

  // §3 — delivered via announcement + mailbox, checked on login.
  for (const w of words) {
    const def = ORACLE_BY_ID[w.oracleId];
    const blessing = w.blessingId ? RITE_BLESSING_BY_ID[w.blessingId] : undefined;
    const lines = [
      w.line,
      ...w.intel,
      blessing ? `Her blessing today: ${blessing.name} — ${blessing.description}` : "No blessing today — only her words.",
    ];
    sendMail(state, {
      from: "system",
      fromName: def.name,
      subject: `The Daily Word — ${def.name} ${def.epithet}`,
      body: lines.join("\n"),
      category: "announcement",
      sentAt: now,
    });
  }
  return { spoke: true, words };
}

// ---------------------------------------------------------------------------
// Blessing effects — the real hooks the resolution paths read.
// All read today's rite only; yesterday's grace never lingers.
// ---------------------------------------------------------------------------

/** The blessing kinds resting on this colony today (empty most days for
 *  any given kind — she is a free spirit, not a vending machine). */
export function activeRiteBlessingKinds(state: GameState, now: number): Set<RiteBlessingKind> {
  const rite = todaysRite(state, now);
  const kinds = new Set<RiteBlessingKind>();
  if (!rite) return kinds;
  for (const w of rite.words) {
    if (!w.blessingId) continue;
    const def = RITE_BLESSING_BY_ID[w.blessingId];
    if (def) kinds.add(def.kind);
  }
  return kinds;
}

export function riteHasBlessing(state: GameState, now: number, kind: RiteBlessingKind): boolean {
  return activeRiteBlessingKinds(state, now).has(kind);
}

/** Ember-yield multiplier for a run resolving today: Bountiful Harvest,
 *  and her blessing on the ground she named hot. */
export function riteYieldMult(state: GameState, now: number, zoneId: string): number {
  let mult = 1;
  if (riteHasBlessing(state, now, "harvest")) mult *= RITE_TUNING.harvestYieldMult;
  const rite = todaysRite(state, now);
  if (rite?.hotSiteZoneId === zoneId) mult *= RITE_TUNING.hotSiteYieldMult;
  return mult;
}

/** Drop-chance multiplier for a run resolving today: Chorus Spoils, and
 *  her blessing on the ground she named hot. */
export function riteDropMult(state: GameState, now: number, zoneId: string): number {
  let mult = 1;
  if (riteHasBlessing(state, now, "raid")) mult *= RITE_TUNING.raidDropMult;
  const rite = todaysRite(state, now);
  if (rite?.hotSiteZoneId === zoneId) mult *= RITE_TUNING.hotSiteDropMult;
  return mult;
}

/** Muster-time multiplier (Swift Muster) for the Cradle muster door. */
export function riteTrainingMult(state: GameState, now: number): number {
  return riteHasBlessing(state, now, "training") ? RITE_TUNING.trainingTimeMult : 1;
}

/** Expedition-combat effects of today's word (the wildcard seam):
 *  her Shield adds protection, her Wrath sharpens the guards, a
 *  Softened Chorus dulls the surprise itself. */
export function riteCombatEffects(state: GameState, now: number): {
  protectionBonus: number;
  combatMult: number;
  wildcardMult: number;
} {
  const kinds = activeRiteBlessingKinds(state, now);
  return {
    protectionBonus: kinds.has("combat-defense") ? RITE_TUNING.shieldProtectionBonus : 0,
    combatMult: kinds.has("combat-offense") ? RITE_TUNING.wrathCombatMult : 1,
    wildcardMult: kinds.has("chorus-debuff") ? RITE_TUNING.softenedWildcardMult : 1,
  };
}
