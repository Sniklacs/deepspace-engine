// ============================================================================
// BATTLE REWARDS — the victory half of the rewards program (REWARD
// PRESENCE, Nov 14 2026; owner Nov 13 23:09: "every time an
// accomplishment happens… that shows they can go and get their
// embers").
//
// THE CONVICTION. rewards.ts priced battle victory (30) and arena
// wins (50) from Nov 5 2026 but marked both SEAM — "no single server
// point where 'this player won a battle' lands on the winner's own
// state". The hero-earn engine (game/hero-earn.ts) proved the point
// exists: resolved Battle records DO land on the player's own
// state.battles (the war resolvers and the cross-save fx settle
// them there), and processHeroEarn post-passes them in
// engine.advance with an exactly-once stamp per battle id. This
// module is the twin post-pass for money: same scan, same stamp
// discipline, paying through the ONE rewards verb
// (awardScaledReward → unclaimedRewards, claimed ONLY at the
// Trading Post — the standing law, unchanged).
//
// WHAT PAYS. A resolved battle THIS colony won (battleEarnFacts is
// the one derivation of "won" — the same read hero XP uses):
//   • a field battle (no arena mark) → REWARD_BATTLE_EMBERS, "battle"
//   • an arena bout (battle.arena, written by resolveArenaBattles)
//     → REWARD_ARENA_EMBERS, "arena"
//   • a DUEL-circle bout pays NEITHER: duels resolve through
//     resolveDuelBattles and already pay their escrow pot — the pot
//     is the duel's prize, and double-paying it from the rewards
//     counter would mint Embers against a staked purse.
// Losses and standoffs pay nothing — these are VICTORY rewards.
//
// EXACTLY-ONCE. GameState.battleRewardsPaid stamps every resolved
// battle the scan has seen — stamped BEFORE the facts are read, win
// or lose, mine or a stranger's record riding this state — so any
// number of advances, reloads, or replays can never pay a battle
// twice, and the scan stays a stamp-check per battle forever.
// ============================================================================

import type { GameState } from "./types";
import { battleEarnFacts } from "./hero-earn";
import { awardScaledReward, REWARD_ARENA_EMBERS, REWARD_BATTLE_EMBERS } from "./rewards";
import { DUEL_CONFIG } from "./war/duels";

export interface BattleRewardSummary {
  /** Battles that paid a victory reward in this pass. */
  battlesPaid: number;
  /** Embers accrued in this pass. */
  embers: number;
}

/** Get-or-create the stamp book (additive backfill — a legacy save
 *  gains the empty book and its standing resolved battles pay their
 *  winners on first touch, the day-one behavior the milestone sweep
 *  already established for veterans' books). */
export function ensureBattleRewards(st: GameState): Record<string, true> {
  const cur = st.battleRewardsPaid;
  if (!cur || typeof cur !== "object") st.battleRewardsPaid = {};
  return st.battleRewardsPaid as Record<string, true>;
}

/** THE TICK — called from engine.advance() right after
 *  processHeroEarn, with every battle resolver already done. Lazy
 *  and idempotent like every other resolver. */
export function processBattleRewards(st: GameState, now: number = Date.now()): BattleRewardSummary {
  const paid = ensureBattleRewards(st);
  const summary: BattleRewardSummary = { battlesPaid: 0, embers: 0 };
  const battles = Array.isArray(st.battles) ? st.battles : [];
  for (const b of battles) {
    if (!b || b.status !== "resolved" || !b.result) continue;
    if (paid[b.id]) continue;
    paid[b.id] = true;
    // SETTLE ISOLATION (Nov 23 2026): a battle whose facts cannot be
    // reckoned (scarred sides) pays nothing and must never abort the
    // advance. The paid stamp above is already latched — exactly the
    // pre-existing "scanned" mark — so it can never pay twice.
    try {
    const facts = battleEarnFacts(st, b);
    if (!facts || !facts.won) continue;
    if (b.arena) {
      if (b.zoneId === DUEL_CONFIG.zoneId) continue;
      const amount = awardScaledReward(st, REWARD_ARENA_EMBERS, "arena", 1, "ordinary", now);
      if (amount > 0) {
        summary.battlesPaid += 1;
        summary.embers += amount;
      }
    } else {
      const amount = awardScaledReward(st, REWARD_BATTLE_EMBERS, "battle", 1, "ordinary", now);
      if (amount > 0) {
        summary.battlesPaid += 1;
        summary.embers += amount;
      }
    }
    } catch (err) {
      console.error(`[advance] battle reward failed for battle ${b.id}; stamped scanned, no pay:`, (err as Error)?.message || err);
    }
  }
  return summary;
}
