// victor-fight.test.ts — the landing fight judge: an unopposed
// landing is a taking without a battle; a stood garrison makes it a
// fight priced by roster power; the verdict is deterministic on the
// standing fight's own facts; losses come off the newest cohorts
// first and a winner never loses his last head.
import { describe, expect, test } from "bun:test";
import { applyHeadLosses, judgeVictorFight } from "./victor-fight";
import type { TroopCohort } from "./war/troops";

function cohort(type: TroopCohort["type"], count: number, seq = 1, tier: TroopCohort["tier"] = 1): TroopCohort {
  return { id: `c-${type}-${seq}`, type, tier, count, veterans: 0, musteredAt: seq * 1000 };
}
const heads = (cs: readonly TroopCohort[]) => cs.reduce((n, c) => n + c.count, 0);

describe("judgeVictorFight", () => {
  test("unopposed: no garrison — won, no losses, party stands whole", () => {
    const party = [cohort("reaver", 30)];
    const out = judgeVictorFight({ rockId: "r", attackerId: "a", holderClaimedAt: 0, attackerParty: party, garrison: [] });
    expect(out.phase).toBe("won");
    expect(out.unopposed).toBe(true);
    expect(out.attackerLosses).toBe(0);
    expect(heads(out.attackerSurvivors)).toBe(30);
  });

  test("deterministic: the same standing fight reads the same verdict", () => {
    const args = {
      rockId: "belt-x-0-v1",
      attackerId: "col-a",
      holderClaimedAt: 4242,
      attackerParty: [cohort("reaver", 60), cohort("bulwark", 20, 2)],
      garrison: [cohort("reaver", 55), cohort("warden", 15, 3)],
    };
    const one = judgeVictorFight(args);
    const two = judgeVictorFight(args);
    expect(one).toEqual(two);
  });

  test("overwhelming power wins; the garrison is mauled, the winner keeps a head", () => {
    const out = judgeVictorFight({
      rockId: "r",
      attackerId: "a",
      holderClaimedAt: 9,
      attackerParty: [cohort("bulwark", 400, 1, 3)],
      garrison: [cohort("reaver", 10)],
    });
    expect(out.phase).toBe("won");
    expect(out.defenderLosses).toBeGreaterThan(4);
    expect(heads(out.attackerSurvivors)).toBeGreaterThan(0);
    expect(out.attackerLosses + heads(out.attackerSurvivors)).toBe(400);
    expect(out.defenderLosses + heads(out.defenderSurvivors)).toBe(10);
  });

  test("a hopeless landing falls; the garrison keeps the rock", () => {
    const out = judgeVictorFight({
      rockId: "r",
      attackerId: "a",
      holderClaimedAt: 9,
      attackerParty: [cohort("reaver", 5)],
      garrison: [cohort("bulwark", 300, 1, 3), cohort("warden", 100, 2, 2)],
    });
    expect(out.phase).toBe("fallen");
    expect(heads(out.defenderSurvivors)).toBeGreaterThan(0);
    expect(out.attackerLosses + heads(out.attackerSurvivors)).toBe(5);
  });
});

describe("applyHeadLosses", () => {
  test("losses come off the newest cohorts first; splits keep proportion", () => {
    const cs = [cohort("reaver", 10, 1), cohort("reaver", 10, 2), cohort("warden", 4, 3)];
    const out = applyHeadLosses(cs, 12);
    // newest first: the warden cohort (4) and 8 of the second reaver cohort fall
    expect(heads(out)).toBe(12);
    expect(out.find((c) => c.id === "c-warden-3")).toBeUndefined();
    expect(out.find((c) => c.id === "c-reaver-2")?.count).toBe(2);
    expect(out.find((c) => c.id === "c-reaver-1")?.count).toBe(10);
    // the input is not mutated
    expect(heads(cs)).toBe(24);
  });

  test("losing everything returns nobody", () => {
    expect(applyHeadLosses([cohort("reaver", 3)], 99)).toEqual([]);
    expect(applyHeadLosses([cohort("reaver", 3)], 0)).toHaveLength(1);
  });
});
