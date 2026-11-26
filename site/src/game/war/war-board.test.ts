import { describe, expect, test } from "bun:test";
import { sideHealth01, warBoardPostings } from "./war-board";
import type { Battle } from "./war-types";

const NOW = 1_000_000_000_000;

function force(colonyId: string, colonyName: string, troops: number, heroNames: string[] = []) {
  return {
    side: "attacker" as const,
    colonyId,
    colonyName,
    heroSquad: heroNames.map((name, i) => ({
      id: `${colonyId}-h${i}`,
      name,
      role: "damage" as const,
      level: 3,
      attributes: { power: 1, guard: 1, craft: 1, presence: 1 },
      specialization: null,
    })),
    weapons: [],
    troops,
    fobStage: 1 as const,
  };
}

function battle(partial: Partial<Battle> & { id: string }): Battle {
  const base: Battle = {
    id: partial.id,
    zoneId: "z1",
    zoneName: "Ember Flats",
    attacker: force("me", "My Colony", 100, ["Azazel"]),
    defender: force("foe", "The Chorus", 100),
    forcePower: { attacker: 100, defender: 100 },
    durationMs: 3_600_000,
    startedAt: NOW - 3_600_000, // fully elapsed: live toll = final toll
    status: "active",
    result: null,
    casualties: { attacker: 25, defender: 60 },
    windows: [],
    decisions: [],
    aidCalls: [],
    bloodless: true,
    internal: { committedAt: NOW - 3_600_000 },
  };
  return { ...base, ...partial };
}

describe("war board — one glance", () => {
  test("a fight posting carries the matchup, both percentages, and the balance", () => {
    const p = warBoardPostings([battle({ id: "b1" })], "me", NOW);
    expect(p.fights.length).toBe(1);
    const f = p.fights[0];
    expect(f.attackerName).toBe("My Colony");
    expect(f.defenderName).toBe("The Chorus");
    expect(f.mySide).toBe("attacker");
    // Elapsed battle: live toll = final toll (25 of 100 mine, 60 of 100 theirs).
    expect(Math.round(f.attackerHealth01 * 100)).toBe(75);
    expect(Math.round(f.defenderHealth01 * 100)).toBe(40);
    expect(f.balance01 > 0.5).toBe(true); // winning reads above even
    expect(f.myHeroNames).toEqual(["Azazel"]);
    expect(f.kind).toBe("fight");
  });

  test("a rally battle posts as a rally; defending flips the balance read", () => {
    const rally = battle({ id: "b2", allianceId: "a1" });
    const p = warBoardPostings([rally], "me", NOW);
    expect(p.fights[0].kind).toBe("rally");
    const defending = battle({
      id: "b3",
      attacker: force("foe", "The Chorus", 100),
      defender: force("me", "My Colony", 100),
      casualties: { attacker: 60, defender: 25 },
    });
    defending.attacker.side = "attacker";
    defending.defender.side = "defender";
    const q = warBoardPostings([defending], "me", NOW);
    expect(q.fights[0].mySide).toBe("defender");
    expect(q.fights[0].myHealth01).toBeCloseTo(0.75, 5);
    expect(q.fights[0].balance01 > 0.5).toBe(true);
  });

  test("aid calls post as calls while awaiting, and as reinforcements once locked", () => {
    const b = battle({
      id: "b4",
      aidCalls: [
        {
          id: "aid-b4-defender", callerSide: "defender", callerName: "The Chorus",
          issuedAt: NOW - 1000, arrivalAt: NOW + 5000, status: "awaiting",
          responder: null, heroes: [], weapons: [], troops: 0, fobStage: 1 as const,
        },
        {
          id: "aid-b4-attacker", callerSide: "attacker", callerName: "My Colony",
          issuedAt: NOW - 2000, arrivalAt: NOW + 3000, status: "locked",
          responder: { colonyId: "ally", colonyName: "Ally Colony" }, heroes: [], weapons: [], troops: 40, fobStage: 1 as const,
        },
      ],
    });
    const p = warBoardPostings([b], "me", NOW);
    expect(p.fights[0].aidAwaiting).toBe(1);
    expect(p.calls.length).toBe(1);
    expect(p.calls[0].callerName).toBe("The Chorus");
    expect(p.calls[0].mine).toBe(false);
    expect(p.reinforcements.length).toBe(1);
    expect(p.reinforcements[0].responderName).toBe("Ally Colony");
    expect(p.reinforcements[0].troops).toBe(40);
    expect(p.reinforcements[0].status).toBe("locked");
  });

  test("recent fights post newest first with the viewer's verdict, capped", () => {
    const mk = (id: string, endedAt: number, outcome: "attacker_victory" | "defender_victory" | "standoff") =>
      battle({ id, status: "resolved", result: { outcome, endedAt } });
    const p = warBoardPostings(
      [mk("r1", NOW - 3000, "attacker_victory"), mk("r2", NOW - 1000, "defender_victory"), mk("r3", NOW - 2000, "standoff")],
      "me",
      NOW,
    );
    expect(p.recent.map((r) => r.battleId)).toEqual(["r2", "r3", "r1"]);
    expect(p.recent.map((r) => r.outcome)).toEqual(["lost", "standoff", "won"]);
    expect(p.fights.length).toBe(0);
  });

  test("a side that committed no troops reads whole — nothing to lose", () => {
    const ghost = battle({ id: "b5", defender: force("chorus", "The Chorus", 0) });
    expect(sideHealth01(ghost, "defender", NOW)).toBe(1);
  });
});
