// BATTLE REWARDS — the victory post-pass pins (REWARD PRESENCE,
// Nov 14 2026). A won field battle pays REWARD_BATTLE_EMBERS and a
// won arena bout pays REWARD_ARENA_EMBERS into unclaimedRewards,
// exactly once per battle id however many times the pass replays;
// duels pay neither (their escrow pot is the prize); losses and
// strangers' battles pay nothing. The waiting-count pins ride along:
// awardReward counts accruals, claimRewards zeroes the count.
import { describe, expect, test } from "bun:test";
import type { GameState, Leader } from "./types";
import type { Battle, BattleHeroSnapshot, CommittedForce } from "./war/war-types";
import { processBattleRewards } from "./battle-rewards";
import {
  awardReward,
  claimRewards,
  waitingRewardCount,
  REWARD_ARENA_EMBERS,
  REWARD_BATTLE_EMBERS,
} from "./rewards";

const NOW = 1_800_000_000_000;

function leader(id: string): Leader {
  return { id, name: id, status: "active", level: 1 } as unknown as Leader;
}

function mockState(over: Partial<GameState> = {}): GameState {
  return {
    gameId: "game-1",
    race: "watchers",
    playerName: "Test Colony",
    leaders: [leader("leader-1")],
    log: [],
    battles: [],
    resources: { embers: 0 },
    revelationCounters: { codicesEarnedByDeeds: 0 },
    ...over,
  } as unknown as GameState;
}

function snap(id: string, level: number): BattleHeroSnapshot {
  return {
    id,
    name: id,
    role: "tank",
    level,
    attributes: { power: 1, guard: 1, craft: 1, presence: 1 },
    specialization: null,
    skills: [],
  };
}

function force(side: "attacker" | "defender", colonyId: string, over: Partial<CommittedForce> = {}): CommittedForce {
  return { side, colonyId, colonyName: colonyId, heroSquad: [], weapons: [], troops: 10, fobStage: 0, ...over };
}

/** A resolved field battle: my colony attacks a Chorus site and wins. */
function fieldBattle(over: Partial<Battle> = {}): Battle {
  return {
    id: "battle-1",
    zoneId: "zone-1",
    zoneName: "Zone",
    attacker: force("attacker", "game-1"),
    defender: force("defender", "chorus-site-zone-1", { fobStage: 2 }),
    forcePower: { attacker: 100, defender: 100 },
    durationMs: 60_000,
    startedAt: NOW - 60_000,
    status: "resolved",
    result: { outcome: "attacker_victory", endedAt: NOW },
    casualties: { attacker: 0, defender: 0 },
    windows: [],
    decisions: [],
    aidCalls: [],
    bloodless: true,
    internal: { committedAt: NOW - 60_000 },
    ...over,
  };
}

describe("battle victory rewards", () => {
  test("a won field battle pays 30 into unclaimedRewards, reason 'battle'", () => {
    const st = mockState({ battles: [fieldBattle()] });
    const s = processBattleRewards(st, NOW);
    expect(s.battlesPaid).toBe(1);
    expect(s.embers).toBe(REWARD_BATTLE_EMBERS);
    expect(st.unclaimedRewards).toBe(REWARD_BATTLE_EMBERS);
    expect(st.rewardLog?.at(-1)?.reason).toBe("battle");
    expect(waitingRewardCount(st)).toBe(1);
  });

  test("exactly once: replaying the pass pays nothing more", () => {
    const st = mockState({ battles: [fieldBattle()] });
    processBattleRewards(st, NOW);
    const s2 = processBattleRewards(st, NOW + 60_000);
    expect(s2.battlesPaid).toBe(0);
    expect(st.unclaimedRewards).toBe(REWARD_BATTLE_EMBERS);
  });

  test("a won defense pays the defender", () => {
    const st = mockState({
      battles: [
        fieldBattle({
          id: "battle-def",
          attacker: force("attacker", "enemy-9", { heroSquad: [snap("foe-a", 2)] }),
          defender: force("defender", "game-1"),
          result: { outcome: "defender_victory", endedAt: NOW },
        }),
      ],
    });
    const s = processBattleRewards(st, NOW);
    expect(s.embers).toBe(REWARD_BATTLE_EMBERS);
    expect(st.unclaimedRewards).toBe(REWARD_BATTLE_EMBERS);
  });

  test("a lost battle pays nothing but is stamped", () => {
    const st = mockState({
      battles: [fieldBattle({ result: { outcome: "defender_victory", endedAt: NOW } })],
    });
    const s = processBattleRewards(st, NOW);
    expect(s.battlesPaid).toBe(0);
    expect(st.unclaimedRewards ?? 0).toBe(0);
    expect(st.battleRewardsPaid?.["battle-1"]).toBe(true);
  });

  test("a stranger's battle pays nothing", () => {
    const st = mockState({
      battles: [
        fieldBattle({
          attacker: force("attacker", "other-1"),
          defender: force("defender", "other-2"),
        }),
      ],
    });
    const s = processBattleRewards(st, NOW);
    expect(s.battlesPaid).toBe(0);
    expect(st.unclaimedRewards ?? 0).toBe(0);
  });

  test("an unresolved battle is neither paid nor stamped — it can pay when it resolves", () => {
    const b = fieldBattle({ status: "active", result: undefined });
    const st = mockState({ battles: [b] });
    const s = processBattleRewards(st, NOW);
    expect(s.battlesPaid).toBe(0);
    expect(st.battleRewardsPaid?.["battle-1"]).toBeUndefined();
    b.status = "resolved";
    b.result = { outcome: "attacker_victory", endedAt: NOW };
    const s2 = processBattleRewards(st, NOW + 1);
    expect(s2.embers).toBe(REWARD_BATTLE_EMBERS);
  });
});

describe("arena victory rewards", () => {
  const arenaMark = { challengeId: "ch-1", season: "s1", stakes: true };

  test("a won arena bout pays 50, reason 'arena'", () => {
    const st = mockState({
      battles: [
        fieldBattle({
          id: "arena-1",
          zoneId: "arena-pit",
          arena: arenaMark,
          defender: force("defender", "enemy-9"),
        }),
      ],
    });
    const s = processBattleRewards(st, NOW);
    expect(s.embers).toBe(REWARD_ARENA_EMBERS);
    expect(st.rewardLog?.at(-1)?.reason).toBe("arena");
  });

  test("a won practice bout (no stakes) still pays — the arena flag decides", () => {
    const st = mockState({
      battles: [
        fieldBattle({
          id: "arena-2",
          zoneId: "arena-pit",
          arena: { challengeId: "ch-2", season: "s1", stakes: false },
          defender: force("defender", "enemy-9"),
        }),
      ],
    });
    expect(processBattleRewards(st, NOW).embers).toBe(REWARD_ARENA_EMBERS);
  });

  test("a won duel pays neither reward — the escrow pot is its prize", () => {
    const st = mockState({
      battles: [
        fieldBattle({
          id: "duel-1",
          zoneId: "duel-circle",
          arena: arenaMark,
          defender: force("defender", "enemy-9"),
        }),
      ],
    });
    const s = processBattleRewards(st, NOW);
    expect(s.battlesPaid).toBe(0);
    expect(st.unclaimedRewards ?? 0).toBe(0);
    expect(st.battleRewardsPaid?.["duel-1"]).toBe(true);
  });
});

describe("the waiting count", () => {
  test("awardReward counts accruals; claimRewards zeroes the count and pays out", () => {
    const st = mockState();
    awardReward(st, 10, "checkin", NOW);
    awardReward(st, 25, "exploration", NOW);
    expect(waitingRewardCount(st)).toBe(2);
    expect(st.unclaimedRewards).toBe(35);
    const { claimed } = claimRewards(st);
    expect(claimed).toBe(35);
    expect(st.resources.embers).toBe(35);
    expect(waitingRewardCount(st)).toBe(0);
  });

  test("legacy balance without a count field reads as one waiting reward, exact after the next accrual", () => {
    const st = mockState({ unclaimedRewards: 500 });
    expect(waitingRewardCount(st)).toBe(1);
    awardReward(st, 10, "checkin", NOW);
    expect(waitingRewardCount(st)).toBe(2);
    expect(st.unclaimedRewards).toBe(510);
  });

  test("an empty state reads zero waiting", () => {
    expect(waitingRewardCount(mockState())).toBe(0);
  });
});
