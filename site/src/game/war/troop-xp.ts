// TROOP XP — the ladder's accrual (design/troop-experience.md, owner
// Oct 21–22 2026). The rank AXIS lives in troop-ranks.ts; this module
// is the earning: thresholds, per-rank stat factors, battle accrual,
// and the resolver that turns roster cohorts into ranked members for
// picks, scenes, and the Dream Squad gate.
//
// THE PERSISTENCE MODEL (chosen for the cohort reality): XP lives on
// the COHORT (TroopCohort.xp) as the experience of EACH member —
// uniform across the cohort, because a cohort musters together,
// fights together, and ages together (troops.ts' own fiction). Every
// member's level = rankLevelForXp(cohort xp). The model guarantees
// the owner's two hard rules by construction:
//   • Casualties shrink a cohort's COUNT only; xp is never touched,
//     so the survivors' earned standing can never be RESET by losses.
//   • A fresh cohort (muster completion, mercenary hire) starts at
//     xp 0, and no code path merges cohorts — so a recruit can never
//     INHERIT Elite standing, and veterans are never diluted.
// Mustered troops who never fight stay Runts forever: there is NO
// idle/time-based accrual anywhere in this module. XP comes only
// from battles a cohort's members actually fought and survived.
//
// ATTRIBUTION: the war layer commits forces by supply-WEIGHT and
// bills casualties NEWEST-cohort-first (resolveBattleCasualties /
// applyCommittedCasualties walk the roster in that order — the
// newest cohorts are the field force; the invested survive longest).
// Accrual mirrors that exact walk: the committed force is the first
// `committedWeight` of the roster, newest first; the dead are the
// first `weightToKill` of that same force; everyone between fought
// and lived, and earns. Same fiction, same order, deterministic.
//
// ALL RATES ARE PROVISIONAL TUNING for the owner's pen — named
// constants, one place. Pacing target (owner Oct 22 2026): a focused
// player has a real chance at an Elite Dream Squad by WEEK 6 — the
// arithmetic is worked in design/troop-experience.md.

import {
  ELITE_RANK,
  RANK_LEVEL_COUNT,
  RANK_MAX,
  WARMONGER_RANK,
  clampRankLevel,
  halosAt,
  isWarmongerRank,
  rankFactor,
  type TroopRankLevel,
} from "./troop-ranks";
import {
  supplyWeight,
  type TroopCohort,
  type TroopRoster,
  type TroopTier,
  type TroopType,
} from "./troops";
import type { BattleOutcome, BattleSide } from "./war-types";
import type { DeploymentPick } from "./deploy-loadout";
import { WOUNDED_ENTRY_HEALTH01, cohortWounded } from "./wounds";

// ---------------------------------------------------------------------------
// THE CLIMB — thresholds
// ---------------------------------------------------------------------------

/**
 * PROVISIONAL TUNING — cumulative per-member XP required to REACH
 * each level (index = level; level 0 is where every soldier starts).
 * Shape per the owner: "the first levels go pretty quick… the
 * approach to Elite goes substantially slower but stays doable."
 * Deltas: 25 · 35 · 50 · 70 · 95 · 125 · 160 · 200 · 250 · 320 · 420.
 */
export const TROOP_XP_THRESHOLDS: readonly number[] = [
  0, 25, 60, 110, 180, 275, 400, 560, 760, 1010, 1330, 1750,
];

/** The ladder level a per-member XP total stands on. Pure. */
export function rankLevelForXp(xp: number): TroopRankLevel {
  const x = Math.max(0, Math.floor(xp) || 0);
  let level = 0;
  for (let l = 1; l < TROOP_XP_THRESHOLDS.length; l++) {
    if (x >= TROOP_XP_THRESHOLDS[l]) level = l;
    else break;
  }
  return clampRankLevel(level);
}

/** A cohort's per-member XP (legacy cohorts without a record = 0). */
export function cohortXp(c: TroopCohort): number {
  const xp = (c as { xp?: number }).xp;
  return typeof xp === "number" && isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
}

/** The ladder level every member of this cohort stands on. */
export function cohortRank(c: TroopCohort): TroopRankLevel {
  return rankLevelForXp(cohortXp(c));
}

/** XP still needed for the NEXT rung (0 at the top of the ladder). */
export function xpToNextRank(xp: number): number {
  const level = rankLevelForXp(xp);
  if (level >= RANK_MAX) return 0;
  return Math.max(0, TROOP_XP_THRESHOLDS[level + 1] - Math.max(0, Math.floor(xp) || 0));
}

// ---------------------------------------------------------------------------
// PER-RANK STAT FACTORS — the numbers the fight reads (design §2).
// BattleScene composes these at the same choke points as the Dream
// Squad factors (damage ledger, damage-taken, hp divisor, movement
// step, warden shield) — troop-xp.test.ts proves outcomes move.
// ---------------------------------------------------------------------------

/** Normalize a unit/record rank (SceneUnit.rank may be absent). */
export function levelOf(rank: number | null | undefined): TroopRankLevel {
  return clampRankLevel(typeof rank === "number" ? rank : 0);
}

/** Attack factor for a shooter of this rank: ×(1 + 20% per Halo). */
export function rankAttackMul(rank: number | null | undefined): number {
  return rankFactor(levelOf(rank));
}

/** Defense divisor for a target of this rank: incoming damage ÷ this
 *  (the same divisor shape as tier ratios and the Dream defense). */
export function rankDefenseDivisor(rank: number | null | undefined): number {
  return rankFactor(levelOf(rank));
}

/** Effective health scale for a unit of this rank: applied hull
 *  damage is divided by this in the normalized-hp scene. */
export function rankHealthScale(rank: number | null | undefined): number {
  return rankFactor(levelOf(rank));
}

/**
 * PROVISIONAL TUNING — the ladder's total lifetime speed gain:
 * +50% across the WHOLE climb (owner's hard cap), accrued BY RANK
 * (owner correction Oct 21 2026): each rung carries an equal
 * multiplicative share, so the top rung moves at exactly ×1.5.
 */
export const TROOP_SPEED_TOTAL_GAIN = 1.5;

/** Movement-step factor for a unit of this rank. ×1 at Runt,
 *  exactly ×1.5 at the top rung, monotone between. */
export function rankSpeedMul(rank: number | null | undefined): number {
  const level = levelOf(rank);
  if (level <= 0) return 1;
  return Math.pow(TROOP_SPEED_TOTAL_GAIN, level / RANK_MAX);
}

/**
 * Role flavor (design §2): a Halo on a LOGISTICS unit — the Warden —
 * radiates shield: each covering Warden's shield contribution scales
 * by its rank factor (+20% per Halo given off).
 */
export function rankShieldMul(rank: number | null | undefined): number {
  return rankFactor(levelOf(rank));
}

export { halosAt, rankFactor };

// ---------------------------------------------------------------------------
// THE WARMONGER BONUS — the SHIELD OF AEGIS (owner Oct 22 2026)
// ---------------------------------------------------------------------------

/**
 * The ladder's LAST bonus, and the top rung's alone ("their last
 * bonus… called warmonger bonus because he is warmonger"): a
 * Warmonger carries his OWN shield — the Shield of Aegis. The
 * ruling, in the owner's shape — corrected by him in numbers the
 * same sitting (Oct 22 2026): the pool is DOUBLE the hit points he
 * walks in with, not equal to them. His example: a troop with 109
 * hit points carries an Aegis of 218; it takes 218 hits to spend
 * the shield out; only then does his own 109 start bleeding.
 *   • The pool is 2 × his CURRENT health at battle entry, after
 *     rank factors — total soak 3× the bare troop. The half-health
 *     case scales the same way: at 50% entry the pool is a full
 *     bar (2 × 0.5 = 1.0), 3× his current health in total.
 *   • It stacks on top of those hit points and TAKES DAMAGE FIRST:
 *     incoming fire burns the Aegis before it touches the troop.
 *   • It is RE-DERIVED at every battle entry and carries NOTHING
 *     between battles: a Warmonger who ended his last fight at
 *     half health fields a shield sized to that half next time —
 *     double whatever he currently has — and rest back to full
 *     (the recovery path) makes the shield full-sized again.
 *     Inside a battle there is NO regeneration: what burns stays
 *     burned until the next entry.
 *
 * UNITS: the pool is kept in the scene's normalized-hp units, where
 * a unit's whole health bar is its entry hp01. Hull damage is
 * divided by the health scales (rank × Dream) on its way in, and
 * the Aegis absorbs in these same units at the flush choke point —
 * so a pool of 2 × entry hp01 is worth exactly twice his (factored)
 * hit points under every composition, and the tripling is exact.
 * The Warden umbrella still absorbs ahead of it in the flush: the
 * umbrella is an OUTSIDE projection that regenerates while its
 * Wardens live, and letting it eat first costs the Warmonger
 * nothing. The Aegis is the last thing standing between fire and
 * the Warmonger's own HP — and it always burns before that HP does.
 */

/** The Aegis a unit carries into a battle: TWICE its entry health,
 *  for a Warmonger; nothing for any other rank (Elite included).
 *  Pure — derived fresh at every entry, never stored between battles. */
export function aegisEntryPool(rank: number | null | undefined, entryHp01: number): number {
  if (!isWarmongerRank(levelOf(rank))) return 0;
  const hp = typeof entryHp01 === "number" && isFinite(entryHp01) ? entryHp01 : 0;
  return Math.max(0, hp) * 2;
}

/**
 * Burn one hit through the Aegis. `hpDamage` is hull damage in
 * normalized-hp units (already divided by the health scales, exactly
 * as flushDamage computes it); the pool absorbs first and only the
 * spill reaches HP. Pure — BattleScene composes exactly this.
 */
export function aegisAbsorb(pool: number, hpDamage: number): { pool: number; hpLoss: number } {
  const p = Math.max(0, pool || 0);
  const d = Math.max(0, hpDamage || 0);
  const absorbed = Math.min(p, d);
  return { pool: p - absorbed, hpLoss: d - absorbed };
}

/**
 * Reverb factor for the Aegis: reverb reads a force's survivability
 * through health, and the Aegis is a shield pool TWICE the man's own
 * hit points — so a Warmonger's total soak is 3× the bare troop, and
 * reverb counts that total at face: the factor is 1 (the man) + 2
 * (his Aegis) = ×3 at the top rung, ×1 everywhere else. Composed in
 * forceReverb (deploy-loadout.ts) on top of rankFactor.
 */
export function aegisReverbFactor(rank: number | null | undefined): number {
  return isWarmongerRank(levelOf(rank)) ? 3 : 1;
}

export { WARMONGER_RANK, isWarmongerRank };

// ---------------------------------------------------------------------------
// EARNING — per-battle XP
// ---------------------------------------------------------------------------

/**
 * PROVISIONAL TUNING — XP each SURVIVING member of a committed force
 * earns from one resolved battle. The dead earn nothing (their XP
 * dies with them — the cohort record only ever counts the living
 * count against it). See the week-6 arithmetic in the design doc.
 */
export const TROOP_XP_PER_BATTLE = 25;
/** PROVISIONAL TUNING — outcome factors: a loss still teaches, less. */
export const TROOP_XP_WIN_FACTOR = 1;
export const TROOP_XP_STANDOFF_FACTOR = 0.8;
export const TROOP_XP_LOSS_FACTOR = 0.6;
/**
 * PROVISIONAL TUNING — bloodless Arena bouts are drill, not war:
 * the troops walk home whole and learn at half rate. (The Barracks
 * hero's own practice seasoning is separate — barracks-hero.ts.)
 */
export const TROOP_XP_ARENA_FACTOR = 0.5;

/**
 * XP per surviving member for one battle, fully factored: base ×
 * outcome × Barracks climb multiplier × arena drill factor. `side`
 * reads the outcome from that side's seat; a null outcome (the
 * foreign-billing path carries none) pays the neutral base rate.
 */
export function battleXpPerSurvivor(
  outcome: BattleOutcome | null | undefined,
  side: BattleSide,
  opts: { climb?: number; arena?: boolean } = {},
): number {
  let factor = TROOP_XP_WIN_FACTOR;
  if (outcome === "standoff") factor = TROOP_XP_STANDOFF_FACTOR;
  else if (outcome != null) {
    const won =
      (side === "attacker" && outcome === "attacker_victory") ||
      (side === "defender" && outcome === "defender_victory");
    factor = won ? TROOP_XP_WIN_FACTOR : TROOP_XP_LOSS_FACTOR;
  }
  const climb = typeof opts.climb === "number" && opts.climb > 0 ? opts.climb : 1;
  const arena = opts.arena ? TROOP_XP_ARENA_FACTOR : 1;
  return Math.max(0, Math.round(TROOP_XP_PER_BATTLE * factor * climb * arena));
}

export interface CohortXpGain {
  cohortId: string;
  type: TroopType;
  /** Members of this cohort who fought and lived. */
  survivors: number;
  /** XP each survivor gained. */
  xpEach: number;
  rankBefore: TroopRankLevel;
  rankAfter: TroopRankLevel;
}

/**
 * Accrue one battle's XP onto a roster. MUST be called with the
 * roster in its PRE-CASUALTY state and the same (committedWeight,
 * casualtyFraction) the casualty billing is about to use — the walk
 * mirrors resolveBattleCasualties exactly (newest cohorts first,
 * whole troops, weight→troops rounded up per cohort), so the members
 * counted as survivors here are precisely the members the billing
 * is about to leave alive. Mutates cohort xp only — never counts.
 */
export function accrueBattleXpToRoster(
  roster: TroopRoster,
  committedWeight: number,
  casualtyFraction: number,
  xpPerSurvivor: number,
): CohortXpGain[] {
  const gains: CohortXpGain[] = [];
  const per = Math.max(0, Math.floor(xpPerSurvivor) || 0);
  const span = Math.max(0, Math.trunc(committedWeight) || 0);
  if (per <= 0 || span <= 0) return gains;
  const f = Math.min(1, Math.max(0, casualtyFraction));
  // The exact weight the billing is about to kill (troops.ts).
  const killWeightTotal = Math.round(Math.min(roster.committedWeight, span) * f);
  const ordered = [...roster.cohorts]
    .filter((c) => c.count > 0)
    .sort((a, b) => b.musteredAt - a.musteredAt);
  let spanLeft = span;
  let killLeft = killWeightTotal;
  for (const c of ordered) {
    if (spanLeft <= 0) break;
    const w = supplyWeight(c.type);
    const fought = Math.min(c.count, Math.ceil(spanLeft / w));
    spanLeft -= fought * w;
    let died = 0;
    if (killLeft > 0) {
      died = Math.min(fought, Math.ceil(killLeft / w));
      killLeft -= died * w;
    }
    const survivors = fought - died;
    if (survivors <= 0) continue;
    const rankBefore = cohortRank(c);
    c.xp = cohortXp(c) + per;
    gains.push({
      cohortId: c.id,
      type: c.type,
      survivors,
      xpEach: per,
      rankBefore,
      rankAfter: cohortRank(c),
    });
  }
  return gains;
}

/**
 * GROUND-FIGHT ACCRUAL (owner Nov 26 2026 — the First Fight ladder,
 * game/ground/ground-ladder.ts): the troops standing on the ground
 * with the hero earn from the ladder fight they survived. The ground
 * party is a session force — its dead are never billed to the roster
 * (standing ground truth), so there is no casualty walk to mirror:
 * `survivorsByKind` is the living headcount per kind at the victory,
 * credited to that kind's cohorts NEWEST FIRST (this module's own
 * field-force order — the newest cohorts are the field force), and
 * every cohort that supplied at least one survivor is stamped
 * uniformly, exactly as the war accrual stamps it. Mutates cohort xp
 * only — never counts. The caller ledgers the stamped cohorts
 * (the ladder's own bank) from the returned gains.
 */
export function accrueGroundFightXpToRoster(
  roster: TroopRoster,
  survivorsByKind: Partial<Record<TroopType, number>>,
  xpEach: number,
): CohortXpGain[] {
  const gains: CohortXpGain[] = [];
  const per = Math.max(0, Math.floor(xpEach) || 0);
  if (per <= 0) return gains;
  for (const kind of Object.keys(survivorsByKind) as TroopType[]) {
    let left = Math.max(0, Math.trunc(survivorsByKind[kind] ?? 0) || 0);
    if (left <= 0) continue;
    const ordered = [...roster.cohorts]
      .filter((c) => c.count > 0 && c.type === kind)
      .sort((a, b) => b.musteredAt - a.musteredAt);
    for (const c of ordered) {
      if (left <= 0) break;
      const fought = Math.min(c.count, left);
      left -= fought;
      if (fought <= 0) continue;
      const rankBefore = cohortRank(c);
      c.xp = cohortXp(c) + per;
      gains.push({
        cohortId: c.id,
        type: c.type,
        survivors: fought,
        xpEach: per,
        rankBefore,
        rankAfter: cohortRank(c),
      });
    }
  }
  return gains;
}

// ---------------------------------------------------------------------------
// READING RANKS BACK — spreads and the deploy resolver
// ---------------------------------------------------------------------------

/** Headcount per ladder level across a roster (index = level). */
export function rosterRankSpread(roster: TroopRoster): number[] {
  const out = new Array<number>(RANK_LEVEL_COUNT).fill(0);
  for (const c of roster.cohorts) {
    if (c.count > 0) out[cohortRank(c)] += c.count;
  }
  return out;
}

/** Ranked groups held for one type×tier, best first. */
export function rankGroupsFor(
  roster: TroopRoster,
  type: TroopType,
  tier: TroopTier,
): { rank: TroopRankLevel; count: number }[] {
  const byRank = new Map<number, number>();
  for (const c of roster.cohorts) {
    if (c.type !== type || (c.tier ?? 1) !== tier || c.count <= 0) continue;
    const r = cohortRank(c);
    byRank.set(r, (byRank.get(r) ?? 0) + c.count);
  }
  return [...byRank.entries()]
    .map(([rank, count]) => ({ rank, count }))
    .sort((a, b) => b.rank - a.rank);
}

/** Members at Elite or above — in a roster, or one type×tier of it. */
export function eliteOrAboveCount(roster: TroopRoster, type?: TroopType, tier?: TroopTier): number {
  let n = 0;
  for (const c of roster.cohorts) {
    if (c.count <= 0) continue;
    if (type !== undefined && c.type !== type) continue;
    if (tier !== undefined && (c.tier ?? 1) !== tier) continue;
    if (cohortRank(c) >= ELITE_RANK) n += c.count;
  }
  return n;
}

export interface RankedPickGroup {
  type: TroopType;
  tier: TroopTier;
  rank: TroopRankLevel;
  count: number;
  /** Entry health for this drawn group (war/wounds.ts): 1 for whole
   *  troops, WOUNDED_ENTRY_HEALTH01 for wounded ones. */
  entryHp01: number;
}

/**
 * A drawable pool of ranked members over a roster, keyed type:tier.
 * Drawing is BEST FIRST — a commander fields his most seasoned
 * soldiers when he assigns a count (the deliberate way a Dream Squad
 * gets built); ties break to the OLDEST cohort (the invested ride
 * first, matching the casualty fiction). One pool serves a whole
 * book, so a soldier can only be drawn once across all squads.
 * The wounded (war/wounds.ts) ride at the BACK of their cohort's
 * draw — whole soldiers deploy first, the wounded fill the
 * remainder. Deterministic, documented.
 */
export function rankPoolFor(
  roster: TroopRoster,
): Map<string, { rank: TroopRankLevel; count: number; wounded?: number }[]> {
  const pool = new Map<string, { rank: TroopRankLevel; count: number; wounded: number }[]>();
  const cohorts = [...roster.cohorts]
    .filter((c) => c.count > 0)
    .sort((a, b) => cohortRank(b) - cohortRank(a) || a.musteredAt - b.musteredAt);
  for (const c of cohorts) {
    const k = `${c.type}:${c.tier ?? 1}`;
    const list = pool.get(k) ?? [];
    const rank = cohortRank(c);
    const wounded = Math.max(0, Math.min(cohortWounded(c), c.count));
    const tail = list[list.length - 1];
    if (tail && tail.rank === rank) {
      tail.count += c.count;
      tail.wounded = (tail.wounded ?? 0) + wounded;
    } else list.push({ rank, count: c.count, wounded });
    pool.set(k, list);
  }
  return pool;
}

/** Draw `count` members of type×tier from a pool (best first).
 *  Returns the ranked groups drawn; the pool shrinks by the draw.
 *  Asking for more than the pool holds draws what exists — callers
 *  clamp picks to the roster first (the playbook already does).
 *  A drawn group with wounded members SPLITS: the whole members
 *  ride entryHp01 1 and the wounded ride WOUNDED_ENTRY_HEALTH01,
 *  as separate group entries (the scene stamps them per unit). */
export function drawRanked(
  pool: Map<string, { rank: TroopRankLevel; count: number; wounded?: number }[]>,
  type: TroopType,
  tier: TroopTier,
  count: number,
): RankedPickGroup[] {
  const out: RankedPickGroup[] = [];
  let left = Math.max(0, Math.trunc(count) || 0);
  if (left <= 0) return out;
  const list = pool.get(`${type}:${tier}`) ?? [];
  for (const g of list) {
    if (left <= 0) break;
    const take = Math.min(g.count, left);
    if (take <= 0) continue;
    // Whole members first — the wounded only ride when the draw
    // reaches past every whole member of the group.
    const woundedHeld = Math.max(0, Math.min(g.wounded ?? 0, g.count));
    const wholeTake = Math.min(take, g.count - woundedHeld);
    const woundedTake = take - wholeTake;
    g.count -= take;
    g.wounded = woundedHeld - woundedTake;
    left -= take;
    if (wholeTake > 0) out.push({ type, tier, rank: g.rank, count: wholeTake, entryHp01: 1 });
    if (woundedTake > 0)
      out.push({ type, tier, rank: g.rank, count: woundedTake, entryHp01: WOUNDED_ENTRY_HEALTH01 });
  }
  return out;
}

/** Resolve a pick list into ranked groups against a fresh pool —
 *  the one-call form of rankPoolFor + drawRanked, in pick order. */
export function resolveRankedPicks(roster: TroopRoster, picks: readonly DeploymentPick[]): RankedPickGroup[] {
  const pool = rankPoolFor(roster);
  const out: RankedPickGroup[] = [];
  for (const p of picks) out.push(...drawRanked(pool, p.type, p.tier, p.count));
  return out;
}
