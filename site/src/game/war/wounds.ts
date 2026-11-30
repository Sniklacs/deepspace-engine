// war/wounds.ts — THE WOUNDED (owner 2026-10-22, the Samitra Sanctuary
// packet). Troops used to come home from battle whole. The owner's
// hospital needs somebody to heal, so now they don't:
//
//   After a resolved battle, a share of a cohort's SURVIVORS come home
//   WOUNDED. Wounded are survivors, not extra losses — the casualty
//   billing is computed exactly as before and is never touched here;
//   the wounded are marked out of the men who lived.
//
// THE DERIVATION (two phases, mirroring the XP accrual's discipline in
// troop-xp.ts — the wound walk must read the same roster the billing
// walk reads, so it is PLANNED before the billing and APPLIED after).
// The war layer attributes a battle two ways, and the wounded compose
// with BOTH, exactly as shipped:
//
//   DEATHS — replayed from the billing itself (troops.ts
//     resolveBattleCasualties / applyCommittedCasualties): the kill
//     weight walks the cohorts NEWEST-first, whole troops, weight
//     rounded up per cohort. A man the billing killed is never marked
//     wounded — the plan replays the walk instead of guessing.
//   FOUGHT — the ladder's own survivor attribution (troop-xp.ts
//     accrueBattleXpToRoster): the committed span walks OLDEST-first.
//     survivors(cohort) = fought − died (floored at 0).
//
//   Per cohort, then:
//     woundedFought  = the cohort's already-wounded among the fought
//                      (proportional share — members are fungible)
//     woundedDeaths  = the wounded share of this cohort's dead
//     newlyWounded   = round(wholeSurvivors × fraction × SHARE_MULT)
//   A bloodless battle (fraction 0) wounds nobody. SHARE_MULT = 1:
//   the share of whole survivors who come home wounded equals the
//   battle's casualty fraction — a battle that killed half the men
//   who fought wounds half of the whole men who lived through it.
//   PROVISIONAL TUNING — the owner's pen may move it.
//
//   applyWoundsPlan(roster, plan)
//     Runs AFTER the billing shrank the cohorts: per cohort,
//     wounded = clamp(wounded − woundedDeaths + newlyWounded, 0, count).
//     The clamp is the invariant's guard: the wounded can never
//     outnumber the living.
//
// ENTRY HEALTH: a wounded member enters his next battle at
// WOUNDED_ENTRY_HEALTH01 = 0.5 — the same halved entry the owner's
// worked Aegis example uses (a Warmonger at half health carries an
// Aegis pool of 1.0 = 2 × 0.5, troop-xp.ts aegisEntryPool). The scene
// plumbing reads it through troop-xp.ts rankPoolFor/drawRanked and
// deploy-loadout.ts picks. Unadmitted wounded STAY wounded — they can
// fight at their entry health; nobody is forced into the Sanctuary.
//
// The Sanctuary (war/sanctuary.ts) is what heals them: admission moves
// wounded members out of the cohort into a healing job; completion
// returns them whole.
import { supplyWeight, type TroopCohort, type TroopRoster } from "./troops";

/** PROVISIONAL TUNING — the wounded derivation's one block. */
export const WOUNDED_CONFIG = {
  /** Health a wounded troop enters his next battle with (0..1). */
  entryHealth01: 0.5,
  /** Multiplier on the casualty fraction for the newly-wounded share. */
  shareMult: 1,
} as const;

/** The health a wounded troop walks into battle with. */
export const WOUNDED_ENTRY_HEALTH01 = WOUNDED_CONFIG.entryHealth01;

/** Wounded members of one cohort (absent = 0), clamped to the living. */
export function cohortWounded(c: TroopCohort): number {
  return Math.max(0, Math.min(Math.trunc(c.wounded ?? 0) || 0, c.count));
}

/** Total wounded across a roster. */
export function rosterWounded(r: TroopRoster): number {
  return r.cohorts.reduce((n, c) => n + cohortWounded(c), 0);
}

export interface WoundPlanEntry {
  cohortId: string;
  /** Already-wounded members of this cohort the billing killed. */
  woundedDeaths: number;
  /** Whole survivors of this cohort who come home wounded. */
  newlyWounded: number;
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

/**
 * Plan the wounded for one casualty resolution, BEFORE the billing
 * runs. `spanWeight`/`fraction` are the resolution's own numbers — the
 * same pair the XP accrual and the billing consume. `opts.weightToKill`
 * overrides the kill weight for callers whose billing takes an explicit
 * weight (the foreign-billing path, alliances.ts) instead of a
 * fraction of the span.
 */
export function planWoundsForRoster(
  roster: TroopRoster,
  spanWeight: number,
  fraction: number,
  opts?: { weightToKill?: number },
): WoundPlanEntry[] {
  const f = clamp01(fraction);
  if (spanWeight <= 0) return [];
  if (f <= 0 && !(opts?.weightToKill && opts.weightToKill > 0)) return [];
  // DEATHS — replay the billing walk exactly (newest-first, whole
  // troops, weight rounded up per cohort).
  const weightToKill =
    opts?.weightToKill != null
      ? Math.round(Math.min(roster.committedWeight, Math.max(0, opts.weightToKill)))
      : Math.round(Math.min(roster.committedWeight, spanWeight) * f);
  const diedBy = new Map<string, number>();
  if (weightToKill > 0) {
    let weightLeft = weightToKill;
    const newestFirst = [...roster.cohorts]
      .filter((c) => c.count > 0)
      .sort((a, b) => b.musteredAt - a.musteredAt);
    for (const c of newestFirst) {
      if (weightLeft <= 0) break;
      const w = supplyWeight(c.type);
      const take = Math.min(c.count, Math.ceil(weightLeft / w));
      if (take > 0) diedBy.set(c.id, take);
      weightLeft -= take * w;
    }
  }
  // FOUGHT — the ladder's survivor attribution walk (oldest-first span).
  const foughtBy = new Map<string, number>();
  let spanLeft = Math.max(0, Math.trunc(spanWeight) || 0);
  const oldestFirst = [...roster.cohorts]
    .filter((c) => c.count > 0)
    .sort((a, b) => a.musteredAt - b.musteredAt);
  for (const c of oldestFirst) {
    if (spanLeft <= 0) break;
    const w = supplyWeight(c.type);
    const fought = Math.min(c.count, Math.ceil(spanLeft / w));
    spanLeft -= fought * w;
    if (fought > 0) foughtBy.set(c.id, fought);
  }
  // COMPOSE per cohort: the already-wounded die in proportion to the
  // dead (among the fought when the cohort fought; across the cohort
  // when the billing reached it outside the span), and whole survivors
  // of the fought come home newly wounded at the casualty fraction.
  const plan: WoundPlanEntry[] = [];
  for (const c of roster.cohorts) {
    if (c.count <= 0) continue;
    const fought = foughtBy.get(c.id) ?? 0;
    const died = diedBy.get(c.id) ?? 0;
    const woundedNow = cohortWounded(c);
    if (fought <= 0 && died <= 0 && woundedNow <= 0) continue;
    const woundedFought =
      fought > 0 ? Math.min(woundedNow, Math.round((woundedNow * fought) / c.count)) : 0;
    let woundedDeaths = 0;
    if (woundedNow > 0 && died > 0) {
      woundedDeaths =
        fought > 0
          ? Math.min(woundedFought, Math.round((woundedFought * Math.min(fought, died)) / fought))
          : Math.min(woundedNow, Math.round((woundedNow * died) / c.count));
    }
    let newlyWounded = 0;
    if (fought > 0) {
      const survivors = fought - Math.min(fought, died);
      const wholeSurvivors = Math.max(0, survivors - (woundedFought - woundedDeaths));
      newlyWounded = Math.round(wholeSurvivors * f * WOUNDED_CONFIG.shareMult);
    }
    if (woundedDeaths > 0 || newlyWounded > 0) {
      plan.push({ cohortId: c.id, woundedDeaths, newlyWounded });
    }
  }
  return plan;
}

/**
 * Apply a wound plan AFTER the casualty billing shrank the cohorts.
 * Cohorts the billing removed entirely are skipped — their wounded
 * died with them. The clamp keeps the invariant wounded <= count.
 */
export function applyWoundsPlan(roster: TroopRoster, plan: WoundPlanEntry[]): void {
  for (const e of plan) {
    const c = roster.cohorts.find((x) => x.id === e.cohortId);
    if (!c || c.count <= 0) continue;
    const now = cohortWounded(c);
    const next = Math.max(0, Math.min(c.count, now - e.woundedDeaths + e.newlyWounded));
    if (next > 0) c.wounded = next;
    else delete c.wounded;
  }
  // Invariant sweep: whatever the billing did — including cohorts the
  // plan never touched — the wounded never outnumber the living.
  for (const c of roster.cohorts) {
    if (c.wounded != null && c.wounded > c.count) {
      if (c.count > 0) c.wounded = c.count;
      else delete c.wounded;
    }
  }
}
