// belt-ledger.test.ts — the belt's world file: claims persist with
// their garrisons, lives merge monotonic, and the client read obeys
// satellite honesty (holder + date for everyone; a garrison's
// composition only for its holder — presence yes, headcount never).
import { describe, expect, test } from "bun:test";
import {
  VICTOR_EXTRACTOR_HOPPER_UNITS,
  VICTOR_EXTRACTOR_PULL_PER_HOUR,
  VICTOR_EXTRACTORS_PER_ROCK,
  applyClaimFight,
  beltReadFor,
  claimOf,
  collectVictorExtractor,
  emptyWorldBelts,
  mergeRockLives,
  normalizeWorldBelts,
  plantVictorExtractor,
  releaseClaim,
  settleVictorExtractors,
  unclaimedClaim,
  uprootVictorExtractor,
} from "./belt-ledger";
import { emptyHold, spaceBelt, stepVictorMining, type VictorClaim } from "./space-belts";
import type { TroopCohort } from "./war/troops";

function cohort(type: TroopCohort["type"], count: number, seq = 1): TroopCohort {
  return { id: `c-${type}-${seq}`, type, tier: 1, count, veterans: 0, musteredAt: seq * 1000 };
}

describe("normalize + defaults", () => {
  test("an untouched rock reads unclaimed, never an error", () => {
    const f = emptyWorldBelts();
    expect(claimOf(f, "belt-x-0-v0")).toEqual(unclaimedClaim("belt-x-0-v0"));
  });

  test("corrupt records sanitize to absence", () => {
    const f = normalizeWorldBelts({
      version: 1,
      claims: {
        // holderless but carrying cohorts — corrupt, reads as unclaimed + empty
        "r-1": { rockId: "r-1", holderId: null, claimedAt: 5, garrison: [cohort("reaver", 10)] } as never,
        "r-2": { rockId: "r-2", holderId: "col-a", claimedAt: 7, garrison: [cohort("reaver", 0), cohort("warden", 3)] } as never,
      },
      rockLives: { "r-1": { workedUnits: -4 }, "r-2": { workedUnits: 12.9 } },
    });
    expect(f.claims["r-1"].garrison).toEqual([]);
    expect(f.claims["r-2"].garrison).toHaveLength(1);
    expect(f.claims["r-2"].garrison[0].count).toBe(3);
    expect(f.rockLives["r-1"].workedUnits).toBe(0);
    expect(f.rockLives["r-2"].workedUnits).toBe(12);
  });
});

describe("lives merge", () => {
  test("workedUnits only ever rises", () => {
    const f = emptyWorldBelts();
    expect(mergeRockLives(f, { "r-1": 50 })).toBe(1);
    expect(mergeRockLives(f, { "r-1": 30 })).toBe(0);
    expect(f.rockLives["r-1"].workedUnits).toBe(50);
    expect(mergeRockLives(f, { "r-1": 80, "r-2": 5 })).toBe(2);
    expect(f.rockLives["r-1"].workedUnits).toBe(80);
  });
});

describe("claim fights + release", () => {
  const party = [cohort("reaver", 40), cohort("warden", 10, 2)];

  test("a won fight moves the claim and stands the survivors as the garrison", () => {
    const f = emptyWorldBelts();
    const standing = applyClaimFight(f, "r-1", "col-a", { phase: "won", attackerSurvivors: party, defenderSurvivors: [] }, 1234);
    expect(standing.holderId).toBe("col-a");
    expect(standing.claimedAt).toBe(1234);
    expect(standing.garrison).toEqual(party);
    expect(claimOf(f, "r-1").holderId).toBe("col-a");
  });

  test("a lost fight keeps the holder and the garrison's survivors", () => {
    const f = emptyWorldBelts();
    applyClaimFight(f, "r-1", "col-a", { phase: "won", attackerSurvivors: party, defenderSurvivors: [] }, 100);
    const defSurvivors = [cohort("reaver", 12)];
    const standing = applyClaimFight(f, "r-1", "col-b", { phase: "fallen", attackerSurvivors: [], defenderSurvivors: defSurvivors }, 200);
    expect(standing.holderId).toBe("col-a");
    expect(standing.claimedAt).toBe(100);
    expect(standing.garrison).toEqual(defSurvivors);
  });

  test("release returns the garrison and unclaims the rock — holder only", () => {
    const f = emptyWorldBelts();
    applyClaimFight(f, "r-1", "col-a", { phase: "won", attackerSurvivors: party, defenderSurvivors: [] }, 100);
    expect(releaseClaim(f, "r-1", "col-b")).toBeNull();
    expect(releaseClaim(f, "r-1", "col-a")).toEqual(party);
    expect(claimOf(f, "r-1")).toEqual(unclaimedClaim("r-1"));
  });
});

describe("the honest read", () => {
  test("your garrison rides your read; a stranger's never does", () => {
    const f = emptyWorldBelts();
    applyClaimFight(f, "r-1", "col-a", { phase: "won", attackerSurvivors: [cohort("reaver", 40)], defenderSurvivors: [] }, 100);
    const mine = beltReadFor(f, "col-a").claims.find((c) => c.rockId === "r-1");
    const theirs = beltReadFor(f, "col-b").claims.find((c) => c.rockId === "r-1");
    expect(mine?.yours).toBe(true);
    expect(mine?.garrison).toHaveLength(1);
    expect(theirs?.yours).toBe(false);
    expect(theirs?.holderId).toBe("col-a");
    expect(theirs?.claimedAt).toBe(100);
    expect(theirs?.garrison).toBeUndefined();
  });
});

describe("victor cutting (stepVictorMining)", () => {
  const belt = spaceBelt("watchers-beta", 0);
  const rock = belt.rocks.find((r) => r.kind === "victor")!;

  test("the holder cuts; a stranger is refused not-holder; unclaimed is open", () => {
    const claim: VictorClaim = { rockId: rock.id, holderId: "col-a", claimedAt: 1 };
    const life = { workedUnits: 0 };
    const hold = emptyHold();
    const cut = stepVictorMining(belt, rock, life, hold, "frigate", rock.x, rock.z, 1, 1_000, 0, claim, "col-a");
    expect(cut.cut).toBeGreaterThan(0);
    const refused = stepVictorMining(belt, rock, { workedUnits: 0 }, emptyHold(), "frigate", rock.x, rock.z, 1, 1_000, 0, claim, "col-b");
    expect(refused).toEqual({ cut: 0, reason: "not-holder" });
    const open = stepVictorMining(belt, rock, { workedUnits: 0 }, emptyHold(), "frigate", rock.x, rock.z, 1, 1_000, 0, { rockId: rock.id, holderId: null, claimedAt: 0 }, "col-b");
    expect(open.cut).toBeGreaterThan(0);
  });

  test("a mining rock through the victor door is no-rock", () => {
    const mining = belt.rocks.find((r) => r.kind === "mining")!;
    const res = stepVictorMining(belt, mining, { workedUnits: 0 }, emptyHold(), "frigate", mining.x, mining.z, 1, 1_000, 0, { rockId: mining.id, holderId: null, claimedAt: 0 }, "col-a");
    expect(res).toEqual({ cut: 0, reason: "no-rock" });
  });
});

describe("claim extractors (wave 3 — the long door)", () => {
  const WORLD = "grays-world";
  const T0 = 1_700_000_000_000;
  const HOUR = 3600_000;
  const belt = spaceBelt(WORLD, 0);
  const rock = belt.rocks.find((r) => r.kind === "victor")!;

  function heldFile() {
    const f = emptyWorldBelts();
    f.claims[rock.id] = { rockId: rock.id, holderId: "col-a", claimedAt: T0, garrison: [] };
    return f;
  }

  test("only the claim's holder plants", () => {
    const f = heldFile();
    expect(plantVictorExtractor(f, WORLD, rock.id, "col-b", T0).ok).toBe(false);
    expect(plantVictorExtractor(f, WORLD, rock.id, "col-a", T0).ok).toBe(true);
    const unclaimed = emptyWorldBelts();
    expect(plantVictorExtractor(unclaimed, WORLD, rock.id, "col-a", T0).ok).toBe(false);
  });

  test("the rock's machine cap holds", () => {
    const f = heldFile();
    for (let i = 0; i < VICTOR_EXTRACTORS_PER_ROCK; i++) {
      expect(plantVictorExtractor(f, WORLD, rock.id, "col-a", T0).ok).toBe(true);
    }
    expect(plantVictorExtractor(f, WORLD, rock.id, "col-a", T0).ok).toBe(false);
  });

  test("the tick draws the rock's own life into the hopper, at the pencil pace", () => {
    const f = heldFile();
    const planted = plantVictorExtractor(f, WORLD, rock.id, "col-a", T0);
    expect(planted.ok).toBe(true);
    const drawn = settleVictorExtractors(f, WORLD, T0 + 10 * HOUR);
    expect(drawn).toBeCloseTo(10 * VICTOR_EXTRACTOR_PULL_PER_HOUR, 6);
    expect(f.extractors[rock.id][0].hopperUnits).toBeCloseTo(250, 6);
    expect(f.rockLives[rock.id].workedUnits).toBeCloseTo(250, 6);
  });

  test("the hopper caps, and a spent rock draws nothing", () => {
    const f = heldFile();
    plantVictorExtractor(f, WORLD, rock.id, "col-a", T0);
    settleVictorExtractors(f, WORLD, T0 + 100 * HOUR);
    expect(f.extractors[rock.id][0].hopperUnits).toBe(VICTOR_EXTRACTOR_HOPPER_UNITS);
    const spent = heldFile();
    spent.rockLives[rock.id] = { workedUnits: rock.yieldTotal };
    plantVictorExtractor(spent, WORLD, rock.id, "col-a", T0);
    expect(settleVictorExtractors(spent, WORLD, T0 + 10 * HOUR)).toBe(0);
  });

  test("collect pays whole units in the rock's kind; uproot returns machine + hopper", () => {
    const f = heldFile();
    const planted = plantVictorExtractor(f, WORLD, rock.id, "col-a", T0);
    const id = planted.extractor!.id;
    const got = collectVictorExtractor(f, WORLD, id, "col-a", T0 + 10 * HOUR);
    expect(got.ok).toBe(true);
    expect(got.units).toBe(250);
    expect(got.kind).toBe(rock.yieldKind);
    expect(collectVictorExtractor(f, WORLD, id, "col-a", T0 + 10 * HOUR).ok).toBe(false);
    expect(collectVictorExtractor(f, WORLD, id, "col-b", T0 + 20 * HOUR).ok).toBe(false);
    const up = uprootVictorExtractor(f, WORLD, id, "col-a", T0 + 20 * HOUR);
    expect(up.ok).toBe(true);
    expect(up.units).toBe(250);
    expect(f.extractors[rock.id]).toBeUndefined();
  });

  test("the read carries only the caller's own machines", () => {
    const f = heldFile();
    plantVictorExtractor(f, WORLD, rock.id, "col-a", T0);
    expect(beltReadFor(f, "col-a").extractors).toHaveLength(1);
    expect(beltReadFor(f, "col-b").extractors).toHaveLength(0);
  });
});
