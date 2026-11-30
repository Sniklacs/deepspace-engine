// ============================================================================
// REWARD PRESENCE — the announcement decision for rewards (owner
// Nov 13 23:09, re-ordered Nov 14 04:20: "every time an accomplishment
// happens, there's gotta be like a big old fucking ding ding ding
// ding ding… that shows they can go and get their embers").
//
// The moment a reward waits unclaimed at the Trading Post, the
// player hears AND sees it — the Dual-Channel Law (game/announce.ts),
// each channel complete alone:
//   • SOUND — one warm ding (game/sound.ts ding(), the arrival voice)
//     per state diff in which the waiting count RISES. The collapse
//     rule is structural: a diff is one batch, so five rewards
//     landing together earn one ding and the count, never a
//     machine-gun. A muted player hears nothing — and loses nothing
//     else, because…
//   • SIGHT — the Trading Post's nav door stands lit with the
//     waiting count (game/nav-badges.ts) until the claim clears it.
//     The flag waits; it does not nag.
//
// WATCHING SUPPRESSES (the announce law): a player standing at the
// counter watching rewards land doesn't need the sound — the count
// in front of them is the announcement. A claim (the count falling)
// never dings. Session first-sight never dings either: play.tsx only
// consults this decision on in-session state diffs, so a returning
// player's standing balance is announced by the lit flag alone.
//
// This module is the pure decision; routes/play.tsx carries it out
// inside applyState, the one choke point every server state lands
// through.
// ============================================================================

/** Should this waiting-count transition earn the ding? Pure: the
 *  caller supplies the previous and next WAITING COUNTS (rewards,
 *  not Embers — game/rewards.ts waitingRewardCount) and whether the
 *  player is watching the Trading Post counter right now. */
export function rewardDingDue(prevWaiting: number, nextWaiting: number, watchingCounter: boolean): boolean {
  if (watchingCounter) return false;
  return nextWaiting > prevWaiting;
}
