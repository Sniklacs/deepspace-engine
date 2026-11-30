// rewards.test.ts — THE REWARDS PROGRAM (owner ruling Nov 5 2026).
// The proofs: the verb accrues, the daily check-in pays exactly once
// per UTC day, claims move the whole balance once and refuse cleanly
// at zero, the scaler reads the market's price level, every scaled
// award lands inside its (floating) band — and there is NO fixed cap
// anywhere (the owner struck it, addendum 4).
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import {
  ACHIEVEMENT_STAR_EMBERS,
  REWARD_BANDS,
  REWARD_CHECKIN_EMBERS,
  REWARD_SCALE_MAX,
  REWARD_SCALE_MIN,
  accrueDailyCheckin,
  aspirationalPriceOf,
  awardForStars,
  awardReward,
  awardScaledReward,
  claimRewards,
  rewardScaleForMarket,
  rewardScaleForSupply,
  tradeSupplyOf,
} from "./rewards";
import type { GameState } from "./types";

const T0 = 1_900_000_000_000; // a UTC midnight boundary region (2030-03-17)
const DAY = 86_400_000;

function makePlayer(): GameState {
  return newGame("Reward Tester", "draconians", T0);
}

describe("awardReward — the one verb", () => {
  test("accrues onto the unclaimed balance and logs the reason", () => {
    const st = makePlayer();
    expect(awardReward(st, 30, "exploration", T0)).toBe(30);
    expect(awardReward(st, 12, "research", T0)).toBe(12);
    expect(st.unclaimedRewards).toBe(42);
    expect(st.rewardLog?.map((e) => e.reason)).toEqual(["exploration", "research"]);
  });

  test("refuses non-positive amounts — and carries NO ceiling (cap struck, addendum 4)", () => {
    const st = makePlayer();
    expect(awardReward(st, 0, "x", T0)).toBe(0);
    expect(awardReward(st, -5, "x", T0)).toBe(0);
    // The verb itself never truncates: magnitude governance lives in
    // awardScaledReward's band clamp, nowhere else.
    expect(awardReward(st, 999_999, "x", T0)).toBe(999_999);
    expect(st.unclaimedRewards).toBe(999_999);
  });
});

describe("the scaler — the Dent Rule (addendum 3)", () => {
  const shelf = (prices: number[]) => ({
    listings: prices.map((priceEmbers) => ({ priceEmbers })),
    proceeds: {} as Record<string, number>,
  });

  test("the price level is the 90th percentile of open listing prices", () => {
    expect(aspirationalPriceOf(shelf([]))).toBe(0);
    expect(aspirationalPriceOf(shelf([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]))).toBe(90);
    // one vanity listing cannot set the level on its own
    expect(aspirationalPriceOf(shelf([100, 100, 100, 100, 100, 100, 100, 100, 100, 3_000_000]))).toBe(100);
  });

  test("a young economy scales ≈1; a millions economy scales with its prices", () => {
    // the seed board's own price shape reads 28 at P90 → scale 28/25
    const seedPrices = [4, 5, 6, 8, 8, 8, 8, 9, 9, 10, 10, 10, 11, 12, 12, 14, 14, 15, 18, 20, 24, 28, 28, 35, 45];
    expect(rewardScaleForMarket(shelf(seedPrices))).toBe(28 / 25);
    // every listing at 3,000,000 → the level is 3M → scale 120,000
    expect(rewardScaleForMarket(shelf(Array(10).fill(3_000_000)))).toBe(120_000);
  });

  test("a shelf too thin to read falls back to the supply signal", () => {
    expect(rewardScaleForSupply(0)).toBe(REWARD_SCALE_MIN);
    expect(rewardScaleForSupply(1_000)).toBe(1);
    expect(rewardScaleForSupply(2_000)).toBe(2);
    expect(rewardScaleForSupply(10_000_000)).toBe(2.5); // the fallback's own ceiling
    const supply = tradeSupplyOf({ listings: [{ priceEmbers: 10 }, { priceEmbers: 25 }], proceeds: { a: 5, b: 0 } });
    expect(supply).toBe(40);
    // 2 listings < the 5-listing minimum → supply speaks: 40 → floor
    expect(rewardScaleForMarket({ listings: [{ priceEmbers: 10 }, { priceEmbers: 25 }], proceeds: { a: 5 } })).toBe(REWARD_SCALE_MIN);
  });

  test("the DENT is scale-invariant: the same fraction of the chase at any price level", () => {
    const st = makePlayer();
    // ordinary exploration base 25 = 1.0 × the young reference price
    expect(awardScaledReward(st, 25, "exploration", 1, "ordinary", T0)).toBe(25);
    // at the millions scale the same milestone pays 1.0 × the 3M level
    expect(awardScaledReward(st, 25, "exploration", 120_000, "ordinary", T0)).toBe(3_000_000);
  });

  test("the bands float with the scale — and NO fixed cap sits above them (addendum 4)", () => {
    const st = makePlayer();
    // ordinary base 10 at the floor scale: 5 — inside [2×0.5, 200×0.5]
    expect(awardScaledReward(st, 10, "checkin", REWARD_SCALE_MIN, "ordinary", T0)).toBe(5);
    // a tiny base scaled down clamps UP to the band floor — which
    // itself floats: at scale 0.5 the ordinary floor is 2 × 0.5 = 1
    expect(awardScaledReward(st, 2, "x", REWARD_SCALE_MIN, "ordinary", T0)).toBe(REWARD_BANDS.ordinary.min * REWARD_SCALE_MIN);
    // ordinary's ceiling is 200 × scale, not the young 200
    expect(awardScaledReward(st, 200, "x", 120_000, "ordinary", T0)).toBe(200 * 120_000);
    // THE STRIKE, proven: a single award of 1.2 BILLION is payable at
    // the millions scale — under the struck cap it could never pass
    // 10,000. The major band's top fraction (10,000 × scale) is the
    // only governor, and it is a fraction, not a ceiling.
    expect(awardScaledReward(st, 10_000, "x", 120_000, "major", T0)).toBe(10_000 * 120_000);
    // at scale 1 the same milestone pays the illustration number
    expect(awardScaledReward(st, 10_000, "x", 1, "major", T0)).toBe(10_000);
    // the scale's own sanity ceiling exists and is named (an
    // ENGINEERING bound on the factor, not a reward cap)
    expect(REWARD_SCALE_MAX).toBe(1_000_000);
  });
});

describe("daily check-in — the floor of the system", () => {
  test("accrues once per UTC day, then again the next day", () => {
    const st = makePlayer();
    expect(accrueDailyCheckin(st, T0)).toBe(true);
    expect(st.unclaimedRewards).toBe(REWARD_CHECKIN_EMBERS);
    expect(accrueDailyCheckin(st, T0 + 3_600_000)).toBe(false); // same day, an hour on
    expect(st.unclaimedRewards).toBe(REWARD_CHECKIN_EMBERS);
    expect(accrueDailyCheckin(st, T0 + DAY)).toBe(true); // next UTC day
    expect(st.unclaimedRewards).toBe(REWARD_CHECKIN_EMBERS * 2);
  });

  test("the check-in pays through the scaler when a scale is given", () => {
    const st = makePlayer();
    expect(accrueDailyCheckin(st, T0, 2)).toBe(true);
    expect(st.unclaimedRewards).toBe(REWARD_CHECKIN_EMBERS * 2);
  });
});

describe("claim — at the counter, once, in full", () => {
  test("moves the whole balance into Ember stores and zeroes it", () => {
    const st = makePlayer();
    const before = st.resources.embers;
    awardReward(st, 77, "exploration", T0);
    expect(claimRewards(st)).toEqual({ claimed: 77 });
    expect(st.unclaimedRewards).toBe(0);
    expect(st.resources.embers).toBe(before + 77);
  });

  test("a second claim and a claim at zero both move nothing", () => {
    const st = makePlayer();
    expect(claimRewards(st)).toEqual({ claimed: 0 });
    awardReward(st, 10, "checkin", T0);
    claimRewards(st);
    const embers = st.resources.embers;
    expect(claimRewards(st)).toEqual({ claimed: 0 });
    expect(st.resources.embers).toBe(embers);
  });
});

describe("the star ladder — the owner's top rungs", () => {
  test("5 stars pays the top rung; the ladder matches his numbers", () => {
    expect(ACHIEVEMENT_STAR_EMBERS[2]).toBe(1_000);
    expect(ACHIEVEMENT_STAR_EMBERS[3]).toBe(3_000);
    expect(ACHIEVEMENT_STAR_EMBERS[4]).toBe(7_000);
    expect(ACHIEVEMENT_STAR_EMBERS[5]).toBe(10_000);
    const st = makePlayer();
    expect(awardForStars(st, 5, T0)).toBe(10_000);
    expect(st.unclaimedRewards).toBe(10_000);
  });
});
