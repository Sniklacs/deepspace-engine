// TROOP XP (war/troop-xp.ts) — the ladder's accrual, proven the way
// the owner ordered (Oct 21 2026): "the attributes must be VERIFIED
// as actually taking hold in the fight math, not just written on the
// ladder." The combat tests below compose the EXACT pure functions
// BattleScene calls at its choke points — rankAttackMul on the firing
// amount, dreamLedgerAmount into the damage ledger, rankDefenseDivisor
// in dmgTakenMul, rankHealthScale in the flush divisor, rankSpeedMul
// on the movement step, rankShieldMul in the Warden umbrella — with
// the scene's own constants, and assert OUTCOMES move: hits-to-kill,
// distance covered, shield strength. The scene component itself is
// canvas/React and carries no headless harness (the same split the
// Dream Squad packet used); the live surface is driven in the
// flow-check probe instead.
import { describe, expect, test } from "bun:test";
import {
  TROOP_XP_PER_BATTLE,
  TROOP_XP_THRESHOLDS,
  accrueBattleXpToRoster,
  aegisAbsorb,
  aegisEntryPool,
  aegisReverbFactor,
  battleXpPerSurvivor,
  cohortRank,
  cohortXp,
  drawRanked,
  eliteOrAboveCount,
  musterAttackMul,
  musterDefenseDivisor,
  rankAttackMul,
  rankDefenseDivisor,
  rankGroupsFor,
  rankHealthScale,
  rankLevelForXp,
  rankPoolFor,
  rankShieldMul,
  rankSpeedMul,
  resolveRankedPicks,
  rosterRankSpread,
  xpToNextRank,
} from "./troop-xp";
import { ELITE_RANK, RANK_MAX, VETERAN_RANK, halosAt, isWarmongerRank, rankFactor, rankName } from "./troop-ranks";
import { dreamDefenseDivisor, dreamHealthScale, dreamLedgerAmount } from "./dream-squad";
import { TROOPS_CONFIG, TROOP_TYPES, addCohort, emptyRoster, tierPowerMult, type TroopRoster } from "./troops";
import { resolveRosterCasualties, commitRosterWeight, stampRosterCommit } from "./roster-commit";
import { createBattle } from "./battle-engine";
import { buildSquadBookScene, forceReverb, picksReverb } from "./deploy-loadout";
import { troopReverb } from "../formations";
import { emptySquadBook, dreamGateForSquadLive, setSquadPicksInBook } from "./squads";
import { BARRACKS_DREAM_XP } from "./barracks-hero";
import type { Battle, CommittedForce } from "./war-types";
import type { GameState } from "../types";
import { emptyTroopHome } from "./troops";

// ---------------------------------------------------------------------------
// The ladder's shape
// ---------------------------------------------------------------------------

describe("thresholds and levels", () => {
  test("every soldier starts a Runt; thresholds are monotone over 12 rungs", () => {
    expect(TROOP_XP_THRESHOLDS).toHaveLength(12);
    expect(rankLevelForXp(0)).toBe(0);
    for (let l = 1; l < 12; l++) {
      expect(TROOP_XP_THRESHOLDS[l]).toBeGreaterThan(TROOP_XP_THRESHOLDS[l - 1]);
      expect(rankLevelForXp(TROOP_XP_THRESHOLDS[l])).toBe(l);
      expect(rankLevelForXp(TROOP_XP_THRESHOLDS[l] - 1)).toBe(l - 1);
    }
    expect(rankLevelForXp(999_999)).toBe(RANK_MAX);
    expect(xpToNextRank(0)).toBe(TROOP_XP_THRESHOLDS[1]);
    expect(xpToNextRank(999_999)).toBe(0);
  });

  test("the early rungs are quick and the approach to Elite is the slow part (owner's pacing shape)", () => {
    const deltas = TROOP_XP_THRESHOLDS.slice(1).map((v, i) => v - TROOP_XP_THRESHOLDS[i]);
    for (let i = 1; i < deltas.length; i++) expect(deltas[i]).toBeGreaterThan(deltas[i - 1]);
    // Reaching Cadet costs less than a tenth of reaching Elite.
    expect(TROOP_XP_THRESHOLDS[1] * 10).toBeLessThan(TROOP_XP_THRESHOLDS[ELITE_RANK]);
    // The named rungs sit where the owner put them.
    expect(rankName(0)).toBe("Runt");
    expect(rankName(VETERAN_RANK)).toBe("Veteran");
    expect(rankName(ELITE_RANK)).toBe("Elite");
    // The rung above Elite: owner-named Oct 22 2026 — the Warmonger.
    expect(rankName(RANK_MAX)).toBe("Warmonger");
  });

  test("halos and the canonical factor: none below Elite, +20% per Halo above", () => {
    expect(halosAt(0)).toBe(0);
    expect(halosAt(VETERAN_RANK)).toBe(0);
    expect(halosAt(ELITE_RANK)).toBe(1);
    expect(halosAt(RANK_MAX)).toBe(2);
    expect(rankFactor(0)).toBe(1);
    expect(rankFactor(VETERAN_RANK)).toBe(1);
    expect(rankFactor(ELITE_RANK)).toBeCloseTo(1.2);
    expect(rankFactor(RANK_MAX)).toBeCloseTo(1.4);
  });
});

// ---------------------------------------------------------------------------
// THE OWNER'S PROOF — rank moves combat outcomes at the sim's choke points
// ---------------------------------------------------------------------------

// The scene's own constants (BattleScene.tsx): attrition scale on the
// damage ledger, base exchange damage range, Warden shield numbers.
const SCENE_ATTRITION_SCALE = 0.6;
const SCENE_BASE_HIT = 0.03;
const SHIELD_PER_WARDEN = 0.3;
const SHIELD_MAX = 0.75;

/**
 * One hit, composed EXACTLY as BattleScene composes it: the firing call
 * site scales by dmgTakenMul (whose rank part is 1/rankDefenseDivisor),
 * dealDamage multiplies the shooter's rankAttackMul and runs the amount
 * through dreamLedgerAmount; flushDamage divides by rankHealthScale.
 * Returns the hp01 the target loses.
 */
function hpLossPerHit(srcRank: number, tgtRank: number, srcDream = false): number {
  const amt = (SCENE_BASE_HIT / rankDefenseDivisor(tgtRank)) * 1; // dmgTakenMul's rank part
  const ledger = dreamLedgerAmount(amt * rankAttackMul(srcRank), SCENE_ATTRITION_SCALE, srcDream);
  return ledger / rankHealthScale(tgtRank);
}

function hitsToKill(srcRank: number, tgtRank: number): number {
  return Math.ceil(1 / hpLossPerHit(srcRank, tgtRank));
}

describe("combat outcomes — the numbers move", () => {
  test("attack: an Elite's hits land 20% harder; the top rung's 40%", () => {
    expect(hpLossPerHit(ELITE_RANK, 0)).toBeCloseTo(hpLossPerHit(0, 0) * 1.2);
    expect(hpLossPerHit(RANK_MAX, 0)).toBeCloseTo(hpLossPerHit(0, 0) * 1.4);
    expect(hpLossPerHit(VETERAN_RANK, 0)).toBeCloseTo(hpLossPerHit(0, 0)); // no Halo, no bonus
  });

  test("defense × health: a Runt needs 1.44× the hits to kill an Elite that an Elite needs vs a Runt", () => {
    const eliteVsRunt = hitsToKill(ELITE_RANK, 0);
    const mirror = hitsToKill(0, 0);
    const runtVsElite = hitsToKill(0, ELITE_RANK);
    expect(eliteVsRunt).toBeLessThan(mirror);
    expect(runtVsElite).toBeGreaterThan(mirror);
    // The exact ratio: defense divisor (1.2) × health scale (1.2).
    expect(hpLossPerHit(ELITE_RANK, 0) / hpLossPerHit(0, ELITE_RANK)).toBeCloseTo(1.2 * 1.44);
    expect(hpLossPerHit(0, 0) / hpLossPerHit(0, ELITE_RANK)).toBeCloseTo(1.44);
  });

  test("a duel at the choke points: the Elite beats the Runt trading blow for blow", () => {
    // Alternate hits, Runt shoots first — the Elite still wins.
    let runtHp = 1;
    let eliteHp = 1;
    let rounds = 0;
    while (runtHp > 0 && eliteHp > 0 && rounds < 10_000) {
      rounds++;
      eliteHp -= hpLossPerHit(0, ELITE_RANK);
      if (eliteHp <= 0) break;
      runtHp -= hpLossPerHit(ELITE_RANK, 0);
    }
    expect(runtHp <= 0).toBe(true);
    expect(eliteHp).toBeGreaterThan(0);
  });

  test("rank and Dream STACK (owner: the Dream bonuses are 'on top of everything')", () => {
    const dreamElite = hpLossPerHit(ELITE_RANK, 0, true);
    // Damage ×1.2 (rank) × ×1.2 (Dream damage) × ×1.4 (Dream attrition)
    expect(dreamElite).toBeCloseTo(hpLossPerHit(0, 0) * 1.2 * 1.2 * 1.4);
  });

  test("speed: +50% TOTAL across the whole climb, accrued by rank — the top rung at exactly ×1.5", () => {
    expect(rankSpeedMul(0)).toBe(1);
    expect(rankSpeedMul(RANK_MAX)).toBeCloseTo(1.5);
    for (let l = 1; l <= RANK_MAX; l++) expect(rankSpeedMul(l)).toBeGreaterThan(rankSpeedMul(l - 1));
    // Distance over the same sim time: the top rung covers 1.5× the ground.
    const steps = 200;
    const baseStep = 0.012 * 10; // the scene's standard-kind step (× sdt folded in)
    const runtDist = steps * baseStep * rankSpeedMul(0);
    const topDist = steps * baseStep * rankSpeedMul(RANK_MAX);
    expect(topDist / runtDist).toBeCloseTo(1.5);
  });

  test("warden role flavor: a Halo Warden radiates +20% shield per Halo", () => {
    const shieldMax = (wardenRanks: number[]) =>
      Math.min(SHIELD_MAX, SHIELD_PER_WARDEN * wardenRanks.reduce((s, r) => s + rankShieldMul(r), 0));
    expect(shieldMax([0])).toBeCloseTo(0.3);
    expect(shieldMax([ELITE_RANK])).toBeCloseTo(0.36); // one Elite Warden: +20% given off
    expect(shieldMax([RANK_MAX])).toBeCloseTo(0.42);
    expect(shieldMax([ELITE_RANK, ELITE_RANK])).toBeCloseTo(0.72);
    expect(shieldMax([ELITE_RANK, ELITE_RANK])).toBeGreaterThan(shieldMax([0, 0]));
  });
});

// ---------------------------------------------------------------------------
// THE WARMONGER BONUS — the Shield of Aegis (owner Oct 22 2026)
// ---------------------------------------------------------------------------

/**
 * One target under repeated identical hits, composed EXACTLY as
 * BattleScene composes them: the firing call site scales by
 * dmgTakenMul (Dream + rank defense divisors), dealDamage runs the
 * amount through dreamLedgerAmount, flushDamage divides by the
 * health scales and burns the AEGIS (aegisAbsorb) before hp01 moves.
 * No Warden umbrella in the frame — the Aegis is measured on its own.
 * The shooter is a plain Runt (rankAttackMul 1, no Dream).
 */
function soak(opts: {
  tgtRank: number;
  tgtDream?: boolean;
  entryHp?: number;
  withAegis?: boolean;
  hits: number;
}): { hp: number; pool: number; dead: boolean } {
  const target = { dream: opts.tgtDream === true };
  const entryHp = opts.entryHp ?? 1;
  let hp = entryHp;
  let pool = opts.withAegis === false ? 0 : aegisEntryPool(opts.tgtRank, entryHp);
  const ledger = dreamLedgerAmount(
    (SCENE_BASE_HIT / rankDefenseDivisor(opts.tgtRank) / dreamDefenseDivisor(target)) * rankAttackMul(0),
    SCENE_ATTRITION_SCALE,
    false,
  );
  const perHitHp = ledger / (dreamHealthScale(target) * rankHealthScale(opts.tgtRank));
  for (let i = 0; i < opts.hits && hp > 0; i++) {
    const burn = aegisAbsorb(pool, perHitHp);
    pool = burn.pool;
    hp -= burn.hpLoss;
  }
  return { hp, pool, dead: hp <= 0 };
}

function hitsToKillAegis(
  tgtRank: number,
  opts: { tgtDream?: boolean; entryHp?: number; withAegis?: boolean } = {},
): number {
  for (let h = 1; h <= 100000; h++) {
    if (soak({ tgtRank, ...opts, hits: h }).dead) return h;
  }
  throw new Error("unkillable target");
}

describe("the Warmonger Bonus — the Shield of Aegis", () => {
  test("the rung carries its name: level 12 reads Warmonger wherever ranks display", () => {
    expect(rankName(RANK_MAX)).toBe("Warmonger");
    expect(isWarmongerRank(RANK_MAX)).toBe(true);
    expect(isWarmongerRank(ELITE_RANK)).toBe(false);
  });

  test("damage order: the Aegis burns first — HP is untouched until the pool is spent", () => {
    const one = soak({ tgtRank: RANK_MAX, hits: 1 });
    expect(one.hp).toBe(1); // not a scratch on the man
    expect(one.pool).toBeLessThan(2); // the shield (2.0 at full entry) took it
    const deep = soak({ tgtRank: RANK_MAX, hits: 100 });
    expect(deep.pool).toBeGreaterThan(1); // a hundred hits in, over half the shield stands…
    expect(deep.hp).toBe(1); // …so HP is still whole
    // The owner's numbers: a 109-hit-point troop carries a 218 Aegis,
    // and hit 218 is the one that spends it — spilling only its remainder.
    const standing = soak({ tgtRank: RANK_MAX, hits: 217 });
    expect(standing.pool).toBeGreaterThan(0);
    expect(standing.hp).toBe(1);
    const crossed = soak({ tgtRank: RANK_MAX, hits: 218 });
    expect(crossed.pool).toBe(0);
    expect(crossed.hp).toBeLessThan(1);
    expect(crossed.hp).toBeGreaterThan(0.99); // a spill, not a wound
  });

  test("effective tripling: the pool is DOUBLE his hit points — 218 shield over 109 HP", () => {
    const bare = hitsToKillAegis(RANK_MAX, { withAegis: false });
    const aegis = hitsToKillAegis(RANK_MAX);
    // The bare number is the ladder's own: identical to hitsToKill above.
    expect(bare).toBe(hitsToKill(0, RANK_MAX));
    expect(bare).toBe(109); // the owner's worked example, in his numbers
    expect(aegis).toBe(327);
    expect(aegis).toBe(bare * 3); // 218 of shield + his own 109 = 3× the bare troop
    expect(aegisEntryPool(RANK_MAX, 1)).toBe(2); // the pool itself is double the bar
  });

  test("Elite has NO Aegis — the bonus is the top rung's alone", () => {
    expect(aegisEntryPool(ELITE_RANK, 1)).toBe(0);
    expect(aegisEntryPool(VETERAN_RANK, 1)).toBe(0);
    expect(aegisEntryPool(0, 1)).toBe(0);
    const one = soak({ tgtRank: ELITE_RANK, hits: 1 });
    expect(one.pool).toBe(0);
    expect(one.hp).toBeLessThan(1); // an Elite bleeds from the first hit
    // The ladder's numbers, unchanged — ±1 hit: at exactly 80 hits the
    // composed loop and the closed-form ceil meet on a float boundary.
    expect(Math.abs(hitsToKillAegis(ELITE_RANK) - hitsToKill(0, ELITE_RANK))).toBeLessThan(2);
  });

  test("a Dream Squad of Warmongers keeps both: Dream factors and the Aegis compose", () => {
    const dreamBare = hitsToKillAegis(RANK_MAX, { tgtDream: true, withAegis: false });
    const dreamAegis = hitsToKillAegis(RANK_MAX, { tgtDream: true });
    expect(dreamAegis).toBe(dreamBare * 3); // the tripling survives the Dream composition
    expect(dreamBare).toBeGreaterThan(hitsToKillAegis(RANK_MAX, { withAegis: false })); // Dream still soaks on top
    const one = soak({ tgtRank: RANK_MAX, tgtDream: true, hits: 1 });
    expect(one.hp).toBe(1);
    expect(one.pool).toBeLessThan(2);
  });

  test("persistence math: the pool is sized to CURRENT health and re-derived at every entry", () => {
    // Half-health entry (yesterday's fight, no R&R): the shield is
    // still DOUBLE what he currently has — a full bar of Aegis (1.0)
    // over his half bar of health.
    expect(aegisEntryPool(RANK_MAX, 0.5)).toBe(1);
    expect(aegisEntryPool(RANK_MAX, 0.5) + 0.5).toBe(3 * 0.5); // triple what he currently has
    // His total soak at half health is 1.5 full health bars…
    const halfTotal = hitsToKillAegis(RANK_MAX, { entryHp: 0.5 });
    const fullBare = hitsToKillAegis(RANK_MAX, { withAegis: false });
    expect(Math.abs(halfTotal - Math.round(1.5 * fullBare))).toBeLessThan(2); // ±1 float boundary
    // …which is triple the half-health troop who somehow had no Aegis
    // (±1 at the boundary: half a bar doesn't divide the hit evenly).
    const halfBare = hitsToKillAegis(RANK_MAX, { entryHp: 0.5, withAegis: false });
    expect(Math.abs(halfTotal - 3 * halfBare)).toBeLessThan(2);
    // R&R back to full: the shield is full-sized again (2.0) — nothing
    // was stored or carried; the derivation reads the entry health alone.
    expect(aegisEntryPool(RANK_MAX, 1)).toBe(2);
    expect(hitsToKillAegis(RANK_MAX, { entryHp: 1 })).toBe(hitsToKillAegis(RANK_MAX) );
  });

  test("reverb counts the pool: a Warmonger's survivability weighs triple", () => {
    expect(aegisReverbFactor(RANK_MAX)).toBe(3);
    expect(aegisReverbFactor(ELITE_RANK)).toBe(1);
    expect(aegisReverbFactor(0)).toBe(1);
    // Read at company scale: forceReverb rounds to whole points and a
    // single reaver weighs 0.4 — at count 10 the rounding would swamp
    // the ratio; at 1000 it is invisible.
    const one = (rank: number) => forceReverb([{ type: "reaver", tier: 1, count: 1000, rank }]);
    // Warmonger vs Elite: rankFactor 1.4 × Aegis 3 (the man 1 + his
    // doubled pool 2), against Elite's 1.2.
    expect(one(RANK_MAX) / one(ELITE_RANK)).toBeCloseTo((1.4 * 3) / 1.2, 2);
  });
});

// ---------------------------------------------------------------------------
// Earning — per-survivor XP and the cohort walk
// ---------------------------------------------------------------------------

describe("battleXpPerSurvivor", () => {
  test("win/standoff/loss factors, the Barracks climb, and the arena drill rate", () => {
    expect(battleXpPerSurvivor("attacker_victory", "attacker")).toBe(TROOP_XP_PER_BATTLE);
    expect(battleXpPerSurvivor("attacker_victory", "defender")).toBe(15); // a loss still teaches
    expect(battleXpPerSurvivor("defender_victory", "defender")).toBe(TROOP_XP_PER_BATTLE);
    expect(battleXpPerSurvivor("standoff", "attacker")).toBe(20);
    expect(battleXpPerSurvivor("attacker_victory", "attacker", { climb: 1.5 })).toBe(38);
    expect(battleXpPerSurvivor("attacker_victory", "attacker", { arena: true })).toBe(13);
    expect(battleXpPerSurvivor(null, "attacker")).toBe(TROOP_XP_PER_BATTLE); // foreign path: neutral
  });
});

function rosterWith(...specs: { type: "reaver" | "bulwark" | "thunder"; count: number; at: number; xp?: number }[]): TroopRoster {
  const r = emptyRoster();
  for (const s of specs) addCohort(r, s.type, s.count, s.at, 0, 1, s.xp ?? 0);
  return r;
}

describe("accrueBattleXpToRoster — the mirrored walk", () => {
  test("a bloodless win seasons the whole committed span; uncommitted cohorts earn nothing", () => {
    const r = rosterWith(
      { type: "reaver", count: 10, at: 100 },
      { type: "bulwark", count: 10, at: 200 },
    );
    r.committedWeight = 10; // one cohort's weight is in the field —
    // the billing's fiction fields the NEWEST cohort (the bulwarks)
    const gains = accrueBattleXpToRoster(r, 10, 0, 25);
    expect(gains).toHaveLength(1);
    expect(gains[0].cohortId).toBe(r.cohorts[1].id);
    expect(gains[0].survivors).toBe(10);
    expect(cohortXp(r.cohorts[1])).toBe(25);
    expect(cohortRank(r.cohorts[1])).toBe(1); // Cadet after one battle
    expect(cohortXp(r.cohorts[0])).toBe(0); // never fought, never earned
  });

  test("casualties take the NEWEST first (the billing's walk) — the dead earn nothing, survivors keep every point", () => {
    const r = rosterWith(
      { type: "reaver", count: 10, at: 100 },
      { type: "reaver", count: 10, at: 200 },
    );
    r.committedWeight = 20;
    const gains = accrueBattleXpToRoster(r, 20, 0.5, 25);
    // 10 weight dies, newest first (troops.ts' casualty order — the
    // invested survive longest): the newer cohort is wiped out in
    // the walk, so only the older cohort has survivors to pay. The
    // integration test below pins this against the real billing.
    expect(gains).toHaveLength(1);
    expect(gains[0].cohortId).toBe(r.cohorts[0].id);
    expect(gains[0].survivors).toBe(10);
    expect(cohortXp(r.cohorts[0])).toBe(25);
    expect(cohortXp(r.cohorts[1])).toBe(0);
  });

  test("weight-2 troops convert honestly (thunder crews)", () => {
    const r = rosterWith({ type: "thunder", count: 5, at: 100 }); // weight 10
    r.committedWeight = 10;
    const gains = accrueBattleXpToRoster(r, 10, 0.4, 25); // 4 weight dies = 2 crew
    expect(gains[0].survivors).toBe(3);
    expect(cohortXp(r.cohorts[0])).toBe(25);
  });

  test("a veteran cohort's standing is never reset by a bloodbath", () => {
    const r = rosterWith({ type: "reaver", count: 10, at: 100, xp: TROOP_XP_THRESHOLDS[VETERAN_RANK] });
    r.committedWeight = 10;
    accrueBattleXpToRoster(r, 10, 0.9, 25); // 9 of 10 die in the walk
    expect(cohortXp(r.cohorts[0])).toBe(TROOP_XP_THRESHOLDS[VETERAN_RANK] + 25);
    expect(cohortRank(r.cohorts[0])).toBe(VETERAN_RANK); // the survivor stands where he stood, plus the day
  });

  test("fresh recruits never inherit: a cohort mustered after the battle stands at zero", () => {
    const r = rosterWith({ type: "reaver", count: 10, at: 100, xp: TROOP_XP_THRESHOLDS[ELITE_RANK] });
    addCohort(r, "reaver", 10, 500); // mustered later — a different cohort
    expect(cohortXp(r.cohorts[1])).toBe(0);
    expect(cohortRank(r.cohorts[1])).toBe(0);
    expect(cohortRank(r.cohorts[0])).toBe(ELITE_RANK);
  });

  test("the climb crosses rungs and reports them (the week-6 shape)", () => {
    const r = rosterWith({ type: "reaver", count: 20, at: 100 });
    r.committedWeight = 20;
    // The design doc's arithmetic: ~13 won battles a week at 25 XP a
    // survivor = 325 XP/week. Four weeks lands at 1300 — Veteran,
    // one rung short; the second battle of week 5 crosses to Elite.
    const per = battleXpPerSurvivor("attacker_victory", "attacker");
    let last = accrueBattleXpToRoster(r, 20, 0, per);
    expect(last[0].rankAfter).toBe(1); // Cadet after the very first battle
    for (let b = 1; b < 52; b++) last = accrueBattleXpToRoster(r, 20, 0, per);
    expect(cohortXp(r.cohorts[0])).toBe(1300);
    expect(cohortRank(r.cohorts[0])).toBe(VETERAN_RANK);
    accrueBattleXpToRoster(r, 20, 0, per);
    last = accrueBattleXpToRoster(r, 20, 0, per);
    expect(last[0].rankBefore).toBe(VETERAN_RANK);
    expect(last[0].rankAfter).toBe(ELITE_RANK);
  });
});

// ---------------------------------------------------------------------------
// Resolution integration — resolveRosterCasualties pays the living
// ---------------------------------------------------------------------------

function fakeState(): GameState {
  return {
    troops: { home: emptyTroopHome(0), bands: [], history: [] },
    forwardBases: {},
    battles: [],
    seasonId: "s1",
  } as unknown as GameState;
}

function force(side: "attacker" | "defender", troops: number): CommittedForce {
  return { side, colonyId: `${side}-colony`, colonyName: `${side} colony`, heroSquad: [], weapons: [], troops, fobStage: 0 };
}

describe("resolveRosterCasualties accrual", () => {
  function resolvedDefenderBattle(st: GameState, stampedCasualties: number): Battle {
    addCohort(st.troops!.home.roster, "bulwark", 200, 0);
    addCohort(st.troops!.home.roster, "reaver", 100, 1);
    const committed = commitRosterWeight(st, { kind: "home" }, 300);
    const b = createBattle(
      { zoneId: "test-zone", zoneName: "Test Zone", attacker: force("attacker", 600), defender: force("defender", 300) },
      1_000_000,
    );
    stampRosterCommit(b, "defender", { home: { kind: "home" }, weight: committed });
    b.casualties.defender = stampedCasualties;
    b.result = { outcome: "attacker_victory", endedAt: 2_000_000 }; // stamped at resolution
    b.status = "resolved";
    st.battles!.push(b);
    return b;
  }

  test("survivors of a real battle earn; the billing and the XP agree on who lived", () => {
    const st = fakeState();
    const b = resolvedDefenderBattle(st, 150); // half the simulated force dies
    expect(b.result?.outcome).toBe("attacker_victory");
    expect(resolveRosterCasualties(st)).toBe(1);
    // The billing's walk is NEWEST-first: the reaver cohort (mustered
    // at t1) is wiped out entirely, then 50 bulwarks fall — 150 dead.
    // Accrual mirrors it: only bulwark survivors earn (a loss, ×0.6).
    const cohorts = st.troops!.home.roster.cohorts;
    expect(cohorts).toHaveLength(1); // the reaver cohort is gone with its men
    const [bulwark] = cohorts;
    expect(bulwark.type).toBe("bulwark");
    expect(bulwark.count).toBe(150);
    expect(cohortXp(bulwark)).toBe(15);
    // Idempotent: a second pass pays nobody twice.
    expect(resolveRosterCasualties(st)).toBe(0);
    expect(cohortXp(bulwark)).toBe(15);
  });

  test("a zero-casualty battle still seasons its survivors", () => {
    const st = fakeState();
    resolvedDefenderBattle(st, 0);
    expect(resolveRosterCasualties(st)).toBe(1);
    const [bulwark, reaver] = st.troops!.home.roster.cohorts;
    expect(bulwark.count).toBe(200);
    expect(cohortXp(bulwark)).toBe(15); // defender in a lost battle: 25 × 0.6
    expect(cohortXp(reaver)).toBe(15);
  });

  test("arena bloodless bouts pay the drill rate and nobody dies", () => {
    const st = fakeState();
    const b = resolvedDefenderBattle(st, 150);
    b.bloodless = true;
    (b as { arena?: boolean }).arena = true;
    resolveRosterCasualties(st);
    expect(b.internal.rosterResolved).toBe(true);
    const [bulwark, reaver] = st.troops!.home.roster.cohorts;
    expect(bulwark.count).toBe(200); // every troop walks home
    expect(cohortXp(bulwark)).toBe(8); // 25 × 0.6 (loss) × 0.5 (drill), rounded
    expect(cohortXp(reaver)).toBe(8);
    expect(st.troops!.home.roster.committedWeight).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Reading ranks back — spreads, the resolver, the Dream end-to-end
// ---------------------------------------------------------------------------

describe("rank resolution and spreads", () => {
  test("spreads count the garrison honestly, rung by rung", () => {
    const r = rosterWith(
      { type: "reaver", count: 6, at: 100, xp: TROOP_XP_THRESHOLDS[ELITE_RANK] },
      { type: "reaver", count: 4, at: 200 },
      { type: "bulwark", count: 3, at: 300, xp: TROOP_XP_THRESHOLDS[VETERAN_RANK] },
    );
    const spread = rosterRankSpread(r);
    expect(spread[0]).toBe(4);
    expect(spread[VETERAN_RANK]).toBe(3);
    expect(spread[ELITE_RANK]).toBe(6);
    expect(eliteOrAboveCount(r)).toBe(6);
    expect(eliteOrAboveCount(r, "reaver", 1)).toBe(6);
    expect(rankGroupsFor(r, "reaver", 1)).toEqual([
      { rank: ELITE_RANK, count: 6 },
      { rank: 0, count: 4 },
    ]);
  });

  test("the resolver fields the best first — and a soldier rides only one bus", () => {
    const r = rosterWith(
      { type: "reaver", count: 10, at: 100 }, // the older cohort is the greener one
      { type: "reaver", count: 4, at: 200, xp: TROOP_XP_THRESHOLDS[ELITE_RANK] },
    );
    const pool = rankPoolFor(r);
    // entryHp01 (war/wounds.ts): a roster with no wounded fields
    // every group at full entry health.
    expect(drawRanked(pool, "reaver", 1, 6)).toEqual([
      { type: "reaver", tier: 1, rank: ELITE_RANK, count: 4, entryHp01: 1 },
      { type: "reaver", tier: 1, rank: 0, count: 2, entryHp01: 1 },
    ]);
    // The pool is spent: the next squad gets only what is left.
    expect(drawRanked(pool, "reaver", 1, 20)).toEqual([{ type: "reaver", tier: 1, rank: 0, count: 8, entryHp01: 1 }]);
    expect(resolveRankedPicks(r, [{ type: "reaver", tier: 1, count: 4 }])).toEqual([
      { type: "reaver", tier: 1, rank: ELITE_RANK, count: 4, entryHp01: 1 },
    ]);
  });
});

describe("Dream Squad, end to end on earned ranks", () => {
  /** The unified post: gadreel holds the Barracks assignment with a
   *  full Dream bar of locked-in training experience. */
  function barracksReady(): GameState {
    return {
      escortAssignments: { barracks: "gadreel" },
      barracksHero: { trainXp: { gadreel: BARRACKS_DREAM_XP } },
    } as unknown as GameState;
  }

  function barracksEmpty(): GameState {
    return { escortAssignments: {}, barracksHero: { trainXp: {} } } as unknown as GameState;
  }

  function bookWithMain(count: number) {
    const set = setSquadPicksInBook(
      emptySquadBook(),
      "MAIN",
      [{ type: "reaver", tier: 1, count }],
      rosterWith({ type: "reaver", count: 100, at: 0 }),
    );
    if (!set.ok) throw new Error(set.error);
    return set.book;
  }

  test("an all-Elite assignment fields as a Dream Squad — flag and ranks on the units", () => {
    const roster = rosterWith({ type: "reaver", count: 10, at: 100, xp: TROOP_XP_THRESHOLDS[ELITE_RANK] });
    const book = bookWithMain(10);
    const gate = dreamGateForSquadLive(book, "MAIN", barracksReady(), roster);
    expect(gate.dream).toBe(true);
    expect(gate.belowElite).toBe(0);
    const scene = buildSquadBookScene(book, roster, { attackerName: "Hans", nowMs: 5000 }, barracksReady());
    const mine = scene.units.filter((u) => u.side === "attacker");
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((u) => u.rank === ELITE_RANK)).toBe(true);
    expect(mine.every((u) => u.dream === true)).toBe(true);
  });

  test("ONE Runt in the assignment kills the whole bonus (the owner's words)", () => {
    const roster = rosterWith(
      { type: "reaver", count: 9, at: 100, xp: TROOP_XP_THRESHOLDS[ELITE_RANK] },
      { type: "reaver", count: 5, at: 200 }, // green replacements
    );
    const book = bookWithMain(10); // asks for 10: 9 Elite + 1 Runt ride
    const gate = dreamGateForSquadLive(book, "MAIN", barracksReady(), roster);
    expect(gate.dream).toBe(false);
    expect(gate.belowElite).toBe(1);
    const scene = buildSquadBookScene(book, roster, { attackerName: "Hans", nowMs: 5000 }, barracksReady());
    const mine = scene.units.filter((u) => u.side === "attacker");
    expect(mine.some((u) => u.rank === 0)).toBe(true);
    expect(mine.every((u) => u.dream !== true)).toBe(true);
  });

  test("ranks alone are not enough — the Barracks hero gate still binds", () => {
    const roster = rosterWith({ type: "reaver", count: 10, at: 100, xp: TROOP_XP_THRESHOLDS[ELITE_RANK] });
    const book = bookWithMain(10);
    const gate = dreamGateForSquadLive(book, "MAIN", barracksEmpty(), roster);
    expect(gate.ranksDream).toBe(true);
    expect(gate.dream).toBe(false);
  });

  test("Halos feed reverb: an Elite force out-reverbs the same force of Runts", () => {
    const base = picksReverb([{ type: "reaver", tier: 1, count: 10 }]);
    expect(base).toBe(Math.round(10 * troopReverb("reaver", 1)));
    const elite = picksReverb([{ type: "reaver", tier: 1, count: 10, rank: ELITE_RANK }]);
    expect(elite).toBe(Math.round(10 * troopReverb("reaver", 1) * 1.2));
    expect(elite).toBeGreaterThan(base);
  });
});

// ---------------------------------------------------------------------------
// MUSTER-TIER COMPOSITION — the carve moves with the tier stones
// (owner, Nov 30 2026: he tapped the T2 stone on the Warden's muster
// page and Attack/Guard/Health/Speed all still read ×1.00). The
// helpers below are the EXACT composition the fight runs — damage
// dealt × tierPowerMult(shooter), damage taken ÷ tierPowerMult
// (target), each stacked on the rank factor — and the ones the
// Barracks carve now reads (wiring pinned in
// components/rooms/barracks-muster-tier.test.ts).
// ---------------------------------------------------------------------------

describe("muster-tier composition — the carve moves with the tier stones", () => {
  test("at Runt, each selected tier shows exactly the config's tier power on Attack and Guard; T1 stays ×1.00", () => {
    for (const tier of [1, 2, 3, 4] as const) {
      expect(musterAttackMul(0, tier)).toBe(TROOPS_CONFIG.tierPowerMult[tier]);
      expect(musterDefenseDivisor(0, tier)).toBe(TROOPS_CONFIG.tierPowerMult[tier]);
    }
    expect([1, 2, 3, 4].map((t) => musterAttackMul(0, t))).toEqual([1, 1.5, 2.2, 3.2]);
    expect([1, 2, 3, 4].map((t) => musterDefenseDivisor(0, t))).toEqual([1, 1.5, 2.2, 3.2]);
    expect(musterAttackMul(0, 1)).toBe(1);
    expect(musterDefenseDivisor(0, 1)).toBe(1);
  });

  test("every troop kind's page reads the same composition at every tier (the carve block is per-kind; the factors are kind-blind)", () => {
    for (const kind of TROOP_TYPES) {
      // The block renders once per kind from shared code; supply
      // weight is the kind's own number, the rank×tier factors are
      // not — what the Warden's page shows at T3, every kind's shows.
      expect(TROOPS_CONFIG.supplyWeight[kind]).toBeGreaterThan(0);
      for (const tier of [1, 2, 3, 4] as const) {
        expect(musterAttackMul(0, tier)).toBe(tierPowerMult(tier));
        expect(musterDefenseDivisor(0, tier)).toBe(tierPowerMult(tier));
      }
    }
    expect(TROOP_TYPES).toHaveLength(5);
  });

  test("rank and tier stack multiplicatively, exactly as the firing lines compose them", () => {
    for (const rank of [0, 3, ELITE_RANK, RANK_MAX]) {
      for (const tier of [1, 2, 3, 4] as const) {
        expect(musterAttackMul(rank, tier)).toBe(rankAttackMul(rank) * tierPowerMult(tier));
        expect(musterDefenseDivisor(rank, tier)).toBe(rankDefenseDivisor(rank) * tierPowerMult(tier));
      }
    }
  });

  test("the duel moves: a T2 Runt kills a T1 Runt in 2/3 the hits and stands 1.5× the hits back", () => {
    // Hits-to-kill ∝ target's guard divisor ÷ shooter's attack factor.
    const t1vsT1 = musterDefenseDivisor(0, 1) / musterAttackMul(0, 1);
    const t2Dealt = musterDefenseDivisor(0, 1) / musterAttackMul(0, 2);
    const t2Taken = musterDefenseDivisor(0, 2) / musterAttackMul(0, 1);
    expect(t1vsT1).toBe(1);
    expect(t2Dealt).toBeCloseTo(2 / 3);
    expect(t2Taken).toBe(1.5);
  });
});
