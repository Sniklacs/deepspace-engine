// Tests for BATTLE / LOSS COMPENSATION (war/compensation.ts) — the
// three doors (owner Nov 26 2026): mismatch (one-sided wipe, anywhere),
// war theater (cross-server + beachhead, both sides), colony defense
// (defender wiped with everything at risk). The ARENA is shut out
// entirely (owner Nov 26 2026, ~15:02 EST) — stakes bouts included.
// Plus the anti-farm
// arithmetic, the daily caps, the claim door, and idempotency.
// Run: bun test src/game/war/compensation.test.ts
import { describe, expect, test } from "bun:test";
import {
  COMPENSATION_DAILY_CODICES_CAP,
  COMPENSATION_DAILY_SUPPLIES_CAP,
  claimCompensation,
  compensationAwardFor,
  defenseRead,
  ensureCompensation,
  grantCompensation,
  judgeBeachheadAssaultCompensation,
  judgeRaidAttackerCompensation,
  judgeRaidDefenderCompensation,
  mismatchRead,
  settleBattleCompensation,
} from "./compensation";
import { createBattle } from "./battle-engine";
import { stampRosterSegment } from "./roster-commit";
import { TROOPS_CONFIG, addCohort, emptyTroopHome } from "./troops";
import type { Battle, CommittedForce } from "./war-types";
import type { GameState } from "../types";
import { WORLD_CONFIG_PUBLIC } from "../world-config";

const T0 = 1_700_000_000_000;

function fakeState(): GameState {
  return {
    gameId: "my-colony",
    playerName: "Mine",
    resources: { supplies: 0, codices: 0 },
    troops: { home: emptyTroopHome(0), bands: [], history: [] },
    forwardBases: {},
    battles: [],
    mailbox: [],
    log: [],
  } as unknown as GameState;
}

function force(side: "attacker" | "defender", colonyId: string, troops: number): CommittedForce {
  return { side, colonyId, colonyName: `${colonyId} colony`, heroSquad: [], weapons: [], troops, fobStage: 0 };
}

interface BattleSpec {
  mySide: "attacker" | "defender";
  myTroops: number;
  foeTroops: number;
  /** Fight-start powers stamped on the record (the judge's read). */
  startPower: { attacker: number; defender: number };
  startTroops: { attacker: number; defender: number };
  casualties: { attacker: number; defender: number };
  outcome: "attacker_victory" | "defender_victory" | "standoff";
  mySegmentHome?: { kind: "home" } | { kind: "base"; serverId: string };
  bloodless?: boolean;
  rallyId?: string;
  /** An ARENA stakes bout: both sides opted into real troop loss, so
   *  createBattle stamps the arena marker and bloodless stays false —
   *  the exact shape that used to leak through door 1. */
  arenaStakes?: boolean;
}

/** A resolved battle in my save, my colony holding one initial
 *  segment on my side. Powers/troops at fight start are stamped
 *  directly on the record — exactly the fields the judge reads. */
function resolvedBattle(st: GameState, spec: BattleSpec): Battle {
  const foeSide = spec.mySide === "attacker" ? "defender" : "attacker";
  const battle = createBattle(
    {
      zoneId: "test-zone",
      zoneName: "Test Zone",
      attacker: force("attacker", spec.mySide === "attacker" ? "my-colony" : "foe-colony", spec.mySide === "attacker" ? spec.myTroops : spec.foeTroops),
      defender: force("defender", spec.mySide === "defender" ? "my-colony" : "foe-colony", spec.mySide === "defender" ? spec.myTroops : spec.foeTroops),
      ...(spec.arenaStakes
        ? {
            arena: { challengeId: "ch-1", season: "s1", hostColonyId: "foe-colony", guestColonyId: "my-colony" },
            stakes: { attacker: true, defender: true },
          }
        : {}),
    },
    T0,
  );
  battle.internal.startPower = { ...spec.startPower };
  battle.internal.startTroops = { ...spec.startTroops };
  if (spec.rallyId) battle.internal.rallyId = spec.rallyId;
  if (spec.bloodless) battle.bloodless = true;
  stampRosterSegment(battle, spec.mySide, {
    id: "rc-mine",
    kind: "initial",
    home: spec.mySegmentHome ?? { kind: "home" },
    weight: spec.myTroops,
    tollsPaid: 0,
    committedAt: T0,
  });
  void foeSide;
  battle.casualties = { ...spec.casualties };
  battle.status = "resolved";
  battle.result = {
    outcome: spec.outcome,
    endedAt: T0 + 60_000,
    endedBy: "schedule",
  } as Battle["result"];
  st.battles.push(battle);
  return battle;
}

function packages(st: GameState) {
  return ensureCompensation(st).packages;
}

describe("the pure judges", () => {
  test("mismatchRead: ratio and wipe floor both gate", () => {
    expect(mismatchRead(1000, 400, 80, 100)).toBe(true); // 2.5×, 80% lost
    expect(mismatchRead(700, 400, 80, 100)).toBe(false); // 1.75× — fair enough
    expect(mismatchRead(1000, 400, 30, 100)).toBe(false); // crushed but only scratched
    expect(mismatchRead(1000, 400, 0, 100)).toBe(false);
  });
  test("defenseRead: everything at risk and wiped", () => {
    expect(defenseRead(100, 110, 90)).toBe(true);
    expect(defenseRead(100, 1000, 90)).toBe(false); // a detachment, not everything
    expect(defenseRead(100, 110, 20)).toBe(false); // at risk but merely scratched
  });
});

describe("door 1 — mismatch (battle records)", () => {
  test("a one-sided 1v1 wipe pays the weak side, once, claimable", () => {
    const st = fakeState();
    const battle = resolvedBattle(st, {
      mySide: "defender",
      myTroops: 100,
      foeTroops: 300,
      startPower: { attacker: 1000, defender: 400 },
      startTroops: { attacker: 300, defender: 100 },
      casualties: { attacker: 10, defender: 80 },
      outcome: "attacker_victory",
      // Defending a forward base on my own world — not a home-colony
      // defense, so door 3 stays shut and door 1 answers.
      mySegmentHome: { kind: "base", serverId: WORLD_CONFIG_PUBLIC.worldId },
    });
    expect(settleBattleCompensation(st, battle, T0 + 120_000)).toBe(1);
    const pkgs = packages(st);
    expect(pkgs.length).toBe(1);
    expect(pkgs[0].door).toBe("mismatch");
    expect(pkgs[0].losses).toBe(80);
    expect(pkgs[0].supplies).toBe(80); // 80 lost × 4 supplies × 0.25
    expect(pkgs[0].codices).toBe(8);
    expect(battle.compensation?.length).toBe(1);
    expect(battle.compensation?.[0].door).toBe("mismatch");
    // The letter stands in the mail with the claim door on it.
    const letter = (st.mailbox ?? []).find((m) => m.compensationPackageId === pkgs[0].id);
    expect(letter).toBeTruthy();
    expect(letter?.subject).toContain("Test Zone");
    // Idempotent: a second settle pays nothing more.
    expect(settleBattleCompensation(st, battle, T0 + 180_000)).toBe(0);
    expect(packages(st).length).toBe(1);
    // The claim credits the real balances, once.
    const claim = claimCompensation(st, pkgs[0].id, T0 + 240_000);
    expect(claim.ok).toBe(true);
    expect(st.resources.supplies).toBe(80);
    expect(st.resources.codices).toBe(8);
    expect(claimCompensation(st, pkgs[0].id, T0 + 300_000).ok).toBe(false);
    expect(st.resources.supplies).toBe(80);
  });

  test("a fair fight lost pays zero — even with heavy losses", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "bulwark", 500, 0); // plenty stood elsewhere — door 3 shut
    const battle = resolvedBattle(st, {
      mySide: "defender",
      myTroops: 100,
      foeTroops: 110,
      startPower: { attacker: 450, defender: 400 },
      startTroops: { attacker: 110, defender: 100 },
      casualties: { attacker: 60, defender: 90 },
      outcome: "attacker_victory",
    });
    expect(settleBattleCompensation(st, battle, T0)).toBe(0);
    expect(packages(st).length).toBe(0);
    expect(st.mailbox?.length ?? 0).toBe(0);
  });

  test("a one-sided fight the loser merely scratched pays zero", () => {
    const st = fakeState();
    const battle = resolvedBattle(st, {
      mySide: "defender",
      myTroops: 100,
      foeTroops: 300,
      startPower: { attacker: 1200, defender: 400 },
      startTroops: { attacker: 300, defender: 100 },
      casualties: { attacker: 5, defender: 30 },
      outcome: "attacker_victory",
    });
    expect(settleBattleCompensation(st, battle, T0)).toBe(0);
    expect(packages(st).length).toBe(0);
  });

  test("the strong side is never paid under door 1", () => {
    const st = fakeState();
    const battle = resolvedBattle(st, {
      mySide: "attacker", // I am the crusher, and I won
      myTroops: 300,
      foeTroops: 100,
      startPower: { attacker: 1000, defender: 400 },
      startTroops: { attacker: 300, defender: 100 },
      casualties: { attacker: 25, defender: 95 },
      outcome: "attacker_victory",
    });
    expect(settleBattleCompensation(st, battle, T0)).toBe(0);
    expect(packages(st).length).toBe(0);
  });

  test("bloodless battles pay nothing — no real losses were billed", () => {
    const st = fakeState();
    const battle = resolvedBattle(st, {
      mySide: "defender",
      myTroops: 100,
      foeTroops: 300,
      startPower: { attacker: 1000, defender: 400 },
      startTroops: { attacker: 300, defender: 100 },
      casualties: { attacker: 10, defender: 95 },
      outcome: "attacker_victory",
      bloodless: true,
    });
    expect(settleBattleCompensation(st, battle, T0)).toBe(0);
    expect(packages(st).length).toBe(0);
  });

  test("a same-server rally lost fair and square pays zero", () => {
    const st = fakeState();
    st.rallies = {
      r1: { id: "r1", muster: { kind: "standard" } },
    } as unknown as GameState["rallies"];
    const battle = resolvedBattle(st, {
      mySide: "attacker",
      myTroops: 200,
      foeTroops: 210,
      startPower: { attacker: 800, defender: 840 },
      startTroops: { attacker: 200, defender: 210 },
      casualties: { attacker: 150, defender: 100 },
      outcome: "defender_victory",
      rallyId: "r1",
    });
    expect(settleBattleCompensation(st, battle, T0)).toBe(0);
    expect(packages(st).length).toBe(0);
  });
});

describe("the arena shut-out (owner Nov 26 2026, ~15:02 EST)", () => {
  // The same one-sided wipe as the door-1 paying test — forward-base
  // segment (door 3 shut), 2.5× mismatch, 80% lost (door 1 wide open).
  const wipeSpec = {
    mySide: "defender" as const,
    myTroops: 100,
    foeTroops: 300,
    startPower: { attacker: 1000, defender: 400 },
    startTroops: { attacker: 300, defender: 100 },
    casualties: { attacker: 10, defender: 80 },
    outcome: "attacker_victory" as const,
    mySegmentHome: { kind: "base", serverId: WORLD_CONFIG_PUBLIC.worldId } as const,
  };

  test("a one-sided ARENA STAKES bout pays ZERO — compensation never pays there", () => {
    const st = fakeState();
    const battle = resolvedBattle(st, { ...wipeSpec, arenaStakes: true });
    // The leak's exact conditions: arena-marked, mutual stakes, so real
    // losses WERE billed (bloodless false) and door 1 would have paid.
    expect(battle.arena).toBeTruthy();
    expect(battle.bloodless).toBe(false);
    expect(settleBattleCompensation(st, battle, T0)).toBe(0);
    expect(packages(st).length).toBe(0);
    expect(battle.compensation ?? []).toHaveLength(0);
    expect(st.mailbox?.length ?? 0).toBe(0);
  });

  test("the same one-sided wipe OUTSIDE the arena still pays under door 1", () => {
    const st = fakeState();
    const battle = resolvedBattle(st, { ...wipeSpec });
    expect(battle.arena).toBeUndefined();
    expect(settleBattleCompensation(st, battle, T0)).toBe(1);
    expect(packages(st)[0].door).toBe("mismatch");
    expect(packages(st)[0].losses).toBe(80);
  });
});

describe("door 2 — war theater (battle records)", () => {
  test("a beachhead rally pays the loser in a FAIR fight", () => {
    const st = fakeState();
    st.rallies = {
      r1: { id: "r1", muster: { kind: "beachhead" } },
    } as unknown as GameState["rallies"];
    const battle = resolvedBattle(st, {
      mySide: "attacker",
      myTroops: 100,
      foeTroops: 105,
      startPower: { attacker: 420, defender: 430 },
      startTroops: { attacker: 100, defender: 105 },
      casualties: { attacker: 20, defender: 15 },
      outcome: "defender_victory",
      rallyId: "r1",
    });
    expect(settleBattleCompensation(st, battle, T0)).toBe(1);
    expect(packages(st)[0].door).toBe("war");
    expect(packages(st)[0].losses).toBe(20);
  });

  test("a cross-server fight pays BOTH sides — the winner's losses too", () => {
    const st = fakeState();
    const battle = resolvedBattle(st, {
      mySide: "attacker", // I won, abroad, and still bled
      myTroops: 100,
      foeTroops: 90,
      startPower: { attacker: 430, defender: 410 },
      startTroops: { attacker: 100, defender: 90 },
      casualties: { attacker: 20, defender: 60 },
      outcome: "attacker_victory",
      mySegmentHome: { kind: "base", serverId: "some-other-world" },
    });
    expect(settleBattleCompensation(st, battle, T0)).toBe(1);
    expect(packages(st)[0].door).toBe("war");
    expect(packages(st)[0].losses).toBe(20);
  });
});

describe("door 3 — colony defense (battle records)", () => {
  test("wiped at home with everything at risk pays under the defense door", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "bulwark", 10, 0); // what is left standing
    const battle = resolvedBattle(st, {
      mySide: "defender",
      myTroops: 100,
      foeTroops: 105,
      startPower: { attacker: 440, defender: 400 }, // a fair fight — door 1 shut
      startTroops: { attacker: 105, defender: 100 },
      casualties: { attacker: 40, defender: 90 },
      outcome: "attacker_victory",
    });
    expect(settleBattleCompensation(st, battle, T0)).toBe(1);
    expect(packages(st)[0].door).toBe("defense");
    expect(packages(st)[0].losses).toBe(90);
  });

  test("a wiped DETACHMENT pays zero — most of the force stood elsewhere", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "bulwark", 500, 0);
    const battle = resolvedBattle(st, {
      mySide: "defender",
      myTroops: 100,
      foeTroops: 105,
      startPower: { attacker: 440, defender: 400 },
      startTroops: { attacker: 105, defender: 100 },
      casualties: { attacker: 40, defender: 90 },
      outcome: "attacker_victory",
    });
    expect(settleBattleCompensation(st, battle, T0)).toBe(0);
    expect(packages(st).length).toBe(0);
  });
});

describe("raid judges (tactical battles)", () => {
  test("door 1: a weak raid attacker wiped by a strong defender is paid", () => {
    const st = fakeState();
    const pkg = judgeRaidAttackerCompensation(st, {
      raidId: "raid-1",
      targetLabel: "Foe's colony",
      attackerCommitted: 50,
      defenderCommitted: 200,
      attackerLosses: 40,
      attackerWon: false,
      now: T0,
    });
    expect(pkg?.door).toBe("mismatch");
    expect(pkg?.supplies).toBe(40);
  });

  test("an offensive raid's attacker loss with NO mismatch pays zero", () => {
    const st = fakeState();
    const pkg = judgeRaidAttackerCompensation(st, {
      raidId: "raid-2",
      targetLabel: "Foe's colony",
      attackerCommitted: 100,
      defenderCommitted: 120, // a fair defense
      attackerLosses: 90,
      attackerWon: false,
      now: T0,
    });
    expect(pkg).toBeNull();
    expect(packages(st).length).toBe(0);
  });

  test("a WINNING raid attacker is not paid under door 1", () => {
    const st = fakeState();
    expect(
      judgeRaidAttackerCompensation(st, {
        raidId: "raid-3",
        targetLabel: "Foe's colony",
        attackerCommitted: 50,
        defenderCommitted: 200,
        attackerLosses: 40,
        attackerWon: true,
        now: T0,
      }),
    ).toBeNull();
  });

  test("door 3: a colony defender wiped with everything at risk is paid", () => {
    const st = fakeState();
    const pkg = judgeRaidDefenderCompensation(st, {
      raidId: "raid-4",
      attackerLabel: "Raider",
      defenderCommitted: 100,
      defenderLossesApplied: 90,
      totalStrength: 110,
      attackerWon: true,
      now: T0,
    });
    expect(pkg?.door).toBe("defense");
    expect(pkg?.losses).toBe(90);
  });

  test("door 3 shut (detachment), door 1 open: a crushed defender is paid as mismatch", () => {
    const st = fakeState();
    const pkg = judgeRaidDefenderCompensation(st, {
      raidId: "raid-5",
      attackerLabel: "Raider",
      attackerCommitted: 500,
      defenderCommitted: 100,
      defenderLossesApplied: 80,
      totalStrength: 1000,
      attackerWon: true,
      now: T0,
    });
    expect(pkg?.door).toBe("mismatch");
  });

  test("a colony defender scratched but not wiped pays zero under door 3", () => {
    const st = fakeState();
    const pkg = judgeRaidDefenderCompensation(st, {
      raidId: "raid-6",
      attackerLabel: "Raider",
      defenderCommitted: 100,
      defenderLossesApplied: 20, // a scratch
      totalStrength: 110,
      attackerWon: true,
      now: T0,
    });
    expect(pkg).toBeNull();
    expect(packages(st).length).toBe(0);
  });
});

describe("beachhead judge", () => {
  test("the assault actor's real losses are answered under the war door", () => {
    const st = fakeState();
    const pkg = judgeBeachheadAssaultCompensation(st, {
      fightId: "bh-bh-1-b2-123",
      bunkerLabel: "Ember Reach — bunker b2",
      actorLosses: 30,
      now: T0,
    });
    expect(pkg?.door).toBe("war");
    expect(pkg?.supplies).toBe(30);
    expect(pkg?.codices).toBe(3);
  });

  test("a scratch sends no letter", () => {
    const st = fakeState();
    expect(
      judgeBeachheadAssaultCompensation(st, {
        fightId: "bh-bh-1-b2-124",
        bunkerLabel: "Ember Reach — bunker b2",
        actorLosses: 3,
        now: T0,
      }),
    ).toBeNull();
  });
});

describe("the award, the caps, and the anti-farm arithmetic", () => {
  test("compensation is strictly less than replacement cost", () => {
    const losses = 100;
    const award = compensationAwardFor(losses);
    const replacement = losses * TROOPS_CONFIG.musterCostPerWeight;
    expect(award.supplies).toBe(100);
    expect(award.supplies).toBeLessThan(replacement); // throwing a fight loses supplies, always
    expect(award.codices).toBe(10);
  });

  test("the daily caps bound a day of thrown fights", () => {
    const st = fakeState();
    for (let i = 0; i < 30; i++) {
      grantCompensation(st, {
        fightId: `fight-${i}`,
        fightLabel: "Test Zone",
        door: "mismatch",
        colonyId: "my-colony",
        colonyName: "Mine",
        losses: 100,
        now: T0 + i * 1000,
      });
    }
    const book = ensureCompensation(st);
    expect(book.daily.supplies).toBeLessThanOrEqual(COMPENSATION_DAILY_SUPPLIES_CAP);
    expect(book.daily.codices).toBeLessThanOrEqual(COMPENSATION_DAILY_CODICES_CAP);
    expect(book.daily.supplies).toBe(COMPENSATION_DAILY_SUPPLIES_CAP);
    expect(book.daily.codices).toBe(COMPENSATION_DAILY_CODICES_CAP);
  });

  test("a fight never pays the same colony twice", () => {
    const st = fakeState();
    const args = {
      fightId: "fight-x",
      fightLabel: "Test Zone",
      door: "war" as const,
      colonyId: "my-colony",
      colonyName: "Mine",
      losses: 50,
      now: T0,
    };
    expect(grantCompensation(st, args)).toBeTruthy();
    expect(grantCompensation(st, args)).toBeNull();
    expect(packages(st).length).toBe(1);
  });
});

describe("the createBattle stamp", () => {
  test("a fresh battle carries its fight-start strengths", () => {
    const battle = createBattle(
      {
        zoneId: "z",
        zoneName: "Z",
        attacker: force("attacker", "a-colony", 120),
        defender: force("defender", "d-colony", 90),
      },
      T0,
    );
    expect(battle.internal.startTroops).toEqual({ attacker: 120, defender: 90 });
    expect(battle.internal.startPower).toEqual({
      attacker: battle.forcePower.attacker,
      defender: battle.forcePower.defender,
    });
  });
});
