// REWARD PRESENCE — the ding decision + the badge pins (Nov 14
// 2026). The ding itself is WebAudio (inaudible in the harness), so
// the proof is the wiring: this pure decision is what play.tsx's
// applyState consults on every state diff, and the nav badge is the
// visual channel it pairs with.
import { describe, expect, test } from "bun:test";
import type { GameState } from "./types";
import { rewardDingDue } from "./reward-presence";
import { navBadges } from "./nav-badges";
import { claimRewards } from "./rewards";
import { newGame } from "./engine";

describe("rewardDingDue — one rise, one ding", () => {
  test("a rising waiting count dings", () => {
    expect(rewardDingDue(0, 1, false)).toBe(true);
    expect(rewardDingDue(2, 5, false)).toBe(true); // a batch rise is still ONE ding
  });

  test("no rise, no ding — steady state and re-renders stay silent", () => {
    expect(rewardDingDue(0, 0, false)).toBe(false);
    expect(rewardDingDue(3, 3, false)).toBe(false);
  });

  test("a claim (the count falling) never dings", () => {
    expect(rewardDingDue(4, 0, false)).toBe(false);
    expect(rewardDingDue(4, 1, false)).toBe(false);
  });

  test("watching the counter suppresses the sound — the count in front of you is the announcement", () => {
    expect(rewardDingDue(0, 3, true)).toBe(false);
  });
});

describe("the Trading Post badge — lit with the waiting count", () => {
  const fresh = (): GameState => newGame("Badge Tester", "watchers", 1_800_000_000_000);

  test("no badge while nothing waits", () => {
    expect(navBadges(fresh(), "colony").market).toBeUndefined();
  });

  test("lit + count while rewards wait; clears when claimed", () => {
    const st = fresh();
    st.unclaimedRewards = 35;
    st.unclaimedRewardCount = 2;
    const badge = navBadges(st, "colony").market;
    expect(badge?.lit).toBe(true);
    expect(badge?.count).toBe(2);
    expect(badge?.label).toContain("2 rewards waiting");
    claimRewards(st);
    expect(navBadges(st, "colony").market).toBeUndefined();
  });

  test("a legacy balance (no count field) still lights the door", () => {
    const st = fresh();
    st.unclaimedRewards = 500;
    delete st.unclaimedRewardCount;
    const badge = navBadges(st, "colony").market;
    expect(badge?.lit).toBe(true);
    expect(badge?.count).toBe(1);
  });
});
