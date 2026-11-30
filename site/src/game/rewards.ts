// REWARDS — the marketplace is the rewards program (owner ruling
// Nov 5 2026: "Go to the trade marketplace and get your embers for
// completing something… let's start rewarding for every time something
// is done, even as little as checking in for the day"). The owner
// prefers MILESTONES as the word for what earns (Nov 5, addendum 3:
// "Milestones, better word") — player-facing copy and new names use
// it; the reason ids already logged stay stable.
//
// THE SHAPE. Reaching milestones accrues EMBERS into a per-player
// unclaimed balance (GameState.unclaimedRewards). The balance is
// claimed ONLY at the Trading Post — the claim moves the whole
// balance into the player's Ember stores and zeroes it. Nothing else
// pays out: the market counter is where rewards are collected, on
// purpose, so collecting a reward walks a player past the shelf.
//
// THE VERB. Every source pays through ONE small verb —
// awardReward(st, embers, reason) — so future completions (devotion
// tasks, story beats, battles) plug into the same pipe instead of
// inventing their own. Reasons are short stable ids ("checkin"), kept
// in a capped on-state log (rewardLog) so a balance always has a
// paper trail.
//
// THE FLOOR SOURCE: the DAILY CHECK-IN — the smallest completion
// there is. The first play activity of a new UTC day (server time
// is UTC — Oct 5 2026 law) accrues it, exactly once per day, stamped
// on the player's own state (lastCheckinDay) so any number of sweeps
// can replay safely. Exploration, research, the milestone ladders,
// the firsts, and (Nov 14 2026) battle + arena victories pay through
// the same verb — see THE SOURCES below for each one's wiring.
//
// MAGNITUDES ARE PENCILS. REWARD_CHECKIN_EMBERS is a placeholder the
// owner will rule; it lives here, named, never buried in logic.

import type { GameState } from "./types";
import { utcDayKey } from "./monetization";

/** PENCIL — placeholder magnitude, the owner's pen rules rewards.
 *  Modest against the founding grant (a new colony starts with 8
 *  Embers): a day's check-in is a nudge, not an income. */
export const REWARD_CHECKIN_EMBERS = 10;

// ======================================================================
// MAGNITUDE BANDS (owner bands, Nov 5 2026): ordinary rewards run
// 2–200 Embers; major rewards jump into the thousands. THE DENT
// RULE (addendum 3, same night) makes these the SCALE-1 INSTANCE —
// the young economy's numbers: the effective band bounds are these
// numbers multiplied by the economy scale (see THE SCALER below),
// so a reward always makes the same proportional dent in what
// players are chasing, whatever the price level. THERE IS NO FIXED
// CAP (addendum 4, owner ruling, same night: "The 10,000 cap was an
// example in a way — really didn't want to be there. I wanted to
// float."): magnitude is governed ONLY by the float and the dent
// fractions — the top of the major band (10,000 at scale 1) is a
// FRACTION of the price level, not a ceiling, and no absolute
// ceiling constant exists anywhere in this system. Every source
// below names its base inside its band, and awardScaledReward
// clamps into the scaled band — no source can pay outside its band
// by accident.
// ======================================================================
export const REWARD_BANDS = {
  ordinary: { min: 2, max: 200 },
  major: { min: 200, max: 10_000 },
} as const;
export type RewardBand = keyof typeof REWARD_BANDS;

// ======================================================================
// THE SOURCES (owner list, Nov 5 2026 — "reward all of these").
// Bases are PENCILS inside the owner's bands. WIRED marks the sources
// whose completion event exists as a clean exactly-once point in this
// tree and pays live today; SEAM marks a definition whose completion
// event does not exist yet as a single hook — the constant is ready,
// the event is a follow-on, and no fake event was invented for it.
// ======================================================================
/** WIRED — engine.ts advance loop, per expedition resolved. The
 *  owner's own correction names this one: "Mining — or I should say
 *  exploration rewards." */
export const REWARD_EXPLORATION_EMBERS = 25;
/** WIRED — engine.ts advance loop, per research project resolved. */
export const REWARD_RESEARCH_EMBERS = 40;
/** WIRED (Nov 14 2026, reward-presence) — the hero-earn post-pass
 *  proved the landing point: resolved Battle records sit on the
 *  winner's OWN state.battles, and game/battle-rewards.ts scans them
 *  in engine.advance with an exactly-once stamp per battle id,
 *  paying every won non-arena battle through here. */
export const REWARD_BATTLE_EMBERS = 30;
/** WIRED (Nov 14 2026, reward-presence) — same post-pass: a won
 *  arena bout (battle.arena, written by resolveArenaBattles) pays
 *  here. Duel-circle bouts are excluded by zone — duels resolve
 *  through resolveDuelBattles and already pay their escrow pot. */
export const REWARD_ARENA_EMBERS = 50;
/** SEAM — CONVICTED Nov 14 2026 (reward-presence): no "game
 *  completed" event exists in this tree (seasons turn, but nothing
 *  records a player's first completion of the game — no field, no
 *  writer). The price stands with nothing behind it until a real
 *  completion event lands; then it wires in one line, the way
 *  battle/arena did. Major band: the star ladder's first rung. */
export const REWARD_FIRST_COMPLETION_EMBERS = 1_000;
/** SEAM — CONVICTED Nov 14 2026 (reward-presence): competitions.ts's
 *  Book/ladder are static founding-state constants (THE_BOOK and
 *  PERSONAL_LADDER are empty and have NO writer anywhere); no live
 *  placement is ever finalized onto a player's state. Pays the day
 *  the competitions engine writes its first GameRecord. Major band:
 *  the star ladder's first rung. */
export const REWARD_TOP10_EMBERS = 1_000;
/** Star-achievement ladder (owner example, Nov 5 2026: "1,000 →
 *  3,000 → 7,000 → 10,000 across the top rungs"). The top rungs are
 *  his numbers verbatim; the 1-star rung is an ordinary-band pencil.
 *  SEAM as a source: no star-rated achievement event exists yet —
 *  awardForStars is ready the day one does. */
export const ACHIEVEMENT_STAR_EMBERS: Readonly<Record<number, number>> = {
  1: 100,
  2: 1_000,
  3: 3_000,
  4: 7_000,
  5: 10_000,
};

// ======================================================================
// THE SCALER — THE DENT RULE (owner, Nov 5 2026, addendum 3): "when
// it takes 3 million embers to purchase something, the rewards
// should be worth something that puts a real dent in that 3 million
// to keep you chasing those rewards." A reward's size is judged
// against the PRICE LEVEL of what players are chasing — a meaningful
// FRACTION of the aspirational price, not an absolute number. So:
//
//   priceLevel = the aspirational price read off the market's own
//                live listings: the 90th-percentile open listing
//                price in the market file. A percentile, not the
//                max, so one vanity listing can't set the economy's
//                level; the top of the shelf is what players chase.
//   scale      = clamp(priceLevel / REFERENCE_PRICE, MIN, MAX)
//
// REFERENCE_PRICE is the young economy's aspirational price (the
// seed board's high end — a Codex at 45, a Relic Core at 35 — reads
// ≈28 at the 90th percentile, so a fresh server scales ≈1). In an
// economy whose chase goods run to 3,000,000, the scale is ~120,000
// and a major milestone pays a proportionally huge number — the same
// DENT, held constant across the economy's life. The band bounds
// multiply by the same scale, and there is NO cap above them (the
// owner struck it, addendum 4 — see the bands note). The scale's
// own clamp is a sanity bound only:
// MIN keeps a crashed market from paying dust; MAX (1,000,000) stops
// arithmetic absurdity long past any real price level.
//
// FALLBACK: a shelf too thin to read (fewer than
// REWARD_MIN_LISTINGS_FOR_PRICE listings) falls back to the SUPPLY
// signal — Embers committed in trade (open prices + unclaimed
// proceeds) against REWARD_SCALE_REFERENCE_SUPPLY, clamped to
// [0.5, 2.5] — the addendum-2 formula, kept for exactly this case.
// SEAM: per-kind demand (what people are paying per unit of a
// specific good) still has no normalized index in this tree; the
// price LEVEL is the signal, per-kind demand is a tuning follow-on.
// ======================================================================
/** PENCIL — the young economy's aspirational price: at this price
 *  level, rewards pay their face (scale-1) amounts. */
export const REWARD_ASPIRATIONAL_REFERENCE_PRICE = 25;
/** The percentile of open listing prices that reads the level. */
export const REWARD_PRICE_PERCENTILE = 90;
/** Below this many open listings the shelf is too thin to read a
 *  price level from, and the supply fallback speaks instead. */
export const REWARD_MIN_LISTINGS_FOR_PRICE = 5;
export const REWARD_SCALE_MIN = 0.5;
/** Sanity ceiling on the scale itself — beyond any real economy. */
export const REWARD_SCALE_MAX = 1_000_000;
/** PENCIL — fallback only: the trade-supply level at which rewards
 *  pay face value when no price level can be read. */
export const REWARD_SCALE_REFERENCE_SUPPLY = 1_000;
export const REWARD_SUPPLY_SCALE_MAX = 2.5;

/** The aspirational price level of a market-shaped document: the
 *  REWARD_PRICE_PERCENTILE-th percentile of open listing prices, or
 *  0 when there are no listings to read. */
export function aspirationalPriceOf(file: {
  listings: readonly { priceEmbers: number }[];
}): number {
  const prices = file.listings
    .map((l) => Math.max(0, Math.floor(l.priceEmbers || 0)))
    .filter((p) => p > 0)
    .sort((a, b) => a - b);
  if (!prices.length) return 0;
  const idx = Math.min(prices.length - 1, Math.ceil((REWARD_PRICE_PERCENTILE / 100) * prices.length) - 1);
  return prices[Math.max(0, idx)];
}

/** Embers committed in trade in a market-shaped document (the
 *  supply fallback's input). */
export function tradeSupplyOf(file: {
  listings: readonly { priceEmbers: number }[];
  proceeds: Readonly<Record<string, number>>;
}): number {
  let supply = 0;
  for (const l of file.listings) supply += Math.max(0, Math.floor(l.priceEmbers || 0));
  for (const v of Object.values(file.proceeds)) supply += Math.max(0, Math.floor(v || 0));
  return supply;
}

/** The supply fallback's scale (thin-shelf case only). */
export function rewardScaleForSupply(supplyEmbers: number): number {
  const s = Math.max(0, Math.floor(supplyEmbers || 0));
  if (s <= 0) return REWARD_SCALE_MIN;
  const raw = s / REWARD_SCALE_REFERENCE_SUPPLY;
  return Math.min(REWARD_SUPPLY_SCALE_MAX, Math.max(REWARD_SCALE_MIN, raw));
}

/** THE reward scale for a market document — the Dent Rule. Pure +
 *  named so the owner can tune it from this one place. */
export function rewardScaleForMarket(file: {
  listings: readonly { priceEmbers: number }[];
  proceeds: Readonly<Record<string, number>>;
}): number {
  if (file.listings.length >= REWARD_MIN_LISTINGS_FOR_PRICE) {
    const level = aspirationalPriceOf(file);
    if (level > 0) {
      const raw = level / REWARD_ASPIRATIONAL_REFERENCE_PRICE;
      return Math.min(REWARD_SCALE_MAX, Math.max(REWARD_SCALE_MIN, raw));
    }
  }
  return rewardScaleForSupply(tradeSupplyOf(file));
}

/** Clamp an amount into its band AT THE GIVEN SCALE — the bounds
 *  float with the economy, and they are the ONLY governor (the
 *  owner struck the fixed cap, addendum 4). */
export function clampRewardAmount(amount: number, band: RewardBand, scale: number = 1): number {
  const s = isFinite(scale) && scale > 0 ? scale : 1;
  const b = REWARD_BANDS[band];
  const a = Math.floor(amount);
  if (!isFinite(a) || a <= 0) return 0;
  return Math.max(b.min * s, Math.min(b.max * s, a));
}

/** One accrual on the player's paper trail. */
export interface RewardEntry {
  reason: string;
  embers: number;
  at: number;
}

const REWARD_LOG_CAP = 32;

/** THE VERB — accrue `embers` of reward for `reason` onto the
 *  player's unclaimed balance. Every milestone source pays through
 *  here. There is NO ceiling here by owner ruling (addendum 4):
 *  magnitude is governed upstream by awardScaledReward's band
 *  clamp — the dent fractions — and this verb trusts it. The only
 *  refusals are non-positive or non-finite amounts (a source bug
 *  must never mint or burn rewards), and the only bound is an
 *  ENGINEERING bound: the balance is kept a safe integer, never a
 *  magnitude rule. Returns the amount actually accrued. */
export function awardReward(st: GameState, embers: number, reason: string, now: number = Date.now()): number {
  const amount = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(embers));
  if (!isFinite(amount) || amount <= 0) return 0;
  const priorBalance = Math.max(0, Math.floor(st.unclaimedRewards ?? 0));
  st.unclaimedRewards = priorBalance + amount;
  // The waiting COUNT rides the same verb (REWARD PRESENCE, Nov 14
  // 2026): every accrual is one more reward waiting at the counter.
  // A legacy balance with no count field reads as one waiting reward
  // (waitingRewardCount's fallback) until this accrual makes the
  // count exact from here on.
  st.unclaimedRewardCount =
    (typeof st.unclaimedRewardCount === "number" && isFinite(st.unclaimedRewardCount)
      ? Math.max(0, Math.floor(st.unclaimedRewardCount))
      : priorBalance > 0
        ? 1
        : 0) + 1;
  const log = (st.rewardLog ??= []);
  log.push({ reason, embers: amount, at: now });
  if (log.length > REWARD_LOG_CAP) log.splice(0, log.length - REWARD_LOG_CAP);
  return amount;
}

/** How many rewards are WAITING at the Trading Post counter — the
 *  nav badge's count (game/nav-badges.ts). Exact on any state the
 *  verb has touched since Nov 14 2026; a legacy unclaimed balance
 *  with no count field reads as 1 (at least one reward waits — the
 *  count becomes exact at its next accrual or claim). */
export function waitingRewardCount(st: GameState): number {
  if (typeof st.unclaimedRewardCount === "number" && isFinite(st.unclaimedRewardCount)) {
    return Math.max(0, Math.floor(st.unclaimedRewardCount));
  }
  return Math.max(0, Math.floor(st.unclaimedRewards ?? 0)) > 0 ? 1 : 0;
}

/** Pay a source's base amount through the scaler + its band, via
 *  the one verb. `scale` comes from rewardScaleForMarket where the
 *  caller holds a market reading (state load, market touches);
 *  engine-internal resolutions pass the neutral 1 — a named seam,
 *  tuned later. Base and band bounds ride the same scale, so the
 *  reward's DENT is scale-invariant. Returns the
 *  amount actually accrued. */
export function awardScaledReward(
  st: GameState,
  baseEmbers: number,
  reason: string,
  scale: number,
  band: RewardBand,
  now: number = Date.now(),
): number {
  const s = isFinite(scale) && scale > 0 ? scale : 1;
  const amount = clampRewardAmount(Math.round(baseEmbers * s), band, s);
  if (amount <= 0) return 0;
  return awardReward(st, amount, reason, now);
}

/** Pay a star-achievement reward from the owner's ladder. Ready for
 *  the first star-rated achievement event; unused until one exists. */
export function awardForStars(st: GameState, stars: number, now: number = Date.now()): number {
  const base = ACHIEVEMENT_STAR_EMBERS[Math.max(1, Math.min(5, Math.floor(stars || 0)))];
  if (!base) return 0;
  return awardScaledReward(st, base, "achievement", 1, base >= 200 ? "major" : "ordinary", now);
}

/** The daily check-in sweep: if the player's last check-in day is not
 *  today (UTC), stamp today and accrue the check-in reward. Runs on
 *  state load and on every market touch; the day stamp makes it
 *  exactly-once per day under any number of calls. Returns true when
 *  this call accrued (the caller persists the state). */
export function accrueDailyCheckin(st: GameState, now: number, scale: number = 1): boolean {
  const today = utcDayKey(now);
  if (st.lastCheckinDay === today) return false;
  const prevDay = st.lastCheckinDay;
  st.lastCheckinDay = today;
  // The day's own bookkeeping, stamped at the same exactly-once point
  // (MILESTONE LADDERS, Nov 6 2026): lifetime days accrue; the streak
  // continues only when the previous accrual was yesterday (UTC).
  st.totalCheckinDays = Math.max(0, Math.floor(st.totalCheckinDays ?? 0)) + 1;
  st.checkinStreakDays = prevDay === utcDayKey(now - 86_400_000)
    ? Math.max(0, Math.floor(st.checkinStreakDays ?? 0)) + 1
    : 1;
  awardScaledReward(st, REWARD_CHECKIN_EMBERS, "checkin", scale, "ordinary", now);
  return true;
}

/** Claim the whole unclaimed balance into Ember stores. Returns the
 *  amount claimed (0 when nothing waits — the caller answers with a
 *  plain refusal line; a zero claim moves nothing and never throws,
 *  so a double claim is a graceful no-op behind that line). */
export function claimRewards(st: GameState): { claimed: number } {
  const amount = Math.max(0, Math.floor(st.unclaimedRewards ?? 0));
  if (amount <= 0) return { claimed: 0 };
  st.unclaimedRewards = 0;
  st.unclaimedRewardCount = 0;
  st.resources.embers = Math.max(0, Math.floor(st.resources.embers ?? 0)) + amount;
  return { claimed: amount };
}
