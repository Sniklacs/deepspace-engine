// sanctuary.test.ts — THE SAMITRA SANCTUARY (owner Oct 22 2026):
// the hospital's rules, pinned. Capacity is a ledgered roof; healing
// is priced in supplies at admission and timed by rank (Runts fast,
// Warmongers longest); the keeper's experience bends the house; the
// house's own four-line research tree runs on real timers; and a
// completed stay returns the men WHOLE — to their cohort, or to a
// re-formed cohort when the original died out from under them.
//
// MERGE FOLD-IN (Oct 22 2026): the keeper post is the ONE assignment
// system's "sanctuary" field (game/escort.ts) — these tests post the
// keeper through escortAssignments, the only holder there is, and
// read the house through its state-shaped helpers.
import { describe, expect, test } from "bun:test";
import {
  SANCTUARY_CONFIG,
  SANCTUARY_MAX_LEVEL,
  admitPatients,
  bendLevel,
  currentKeeperXp,
  emptySanctuary,
  healCostPerTroop,
  healTimeMs,
  keeperXpOf,
  legacySanctuaryKeeper,
  nextResearchStep,
  patientsIn,
  resolveSanctuary,
  sanctuaryCapacity,
  sanctuaryRecord,
  sanitizeSanctuary,
  startSanctuaryResearch,
  type SanctuaryState,
} from "./sanctuary";
import { addCohort, emptyRoster, rosterCount, type TroopRoster } from "./troops";
import { TROOP_XP_THRESHOLDS } from "./troop-xp";
import { ELITE_RANK, WARMONGER_RANK } from "./troop-ranks";
import type { GameState } from "../types";
import * as engine from "../engine";

/** A minimal state carrying the house: the record + the ONE
 *  assignment system's keeper post. */
function houseState(keeperId: string | null = null): GameState {
  return {
    sanctuary: emptySanctuary(),
    escortAssignments: keeperId ? { sanctuary: keeperId } : {},
  } as unknown as GameState;
}

/** The state's house record (sanitized read). */
function rec(st: GameState): SanctuaryState {
  return sanctuaryRecord(st);
}

/** Write a worked-on record back (record-level verbs mutate a copy). */
function put(st: GameState, s: SanctuaryState): void {
  (st as { sanctuary?: SanctuaryState }).sanctuary = s;
}

function postKeeper(st: GameState, heroId: string | null): void {
  st.escortAssignments = { ...(st.escortAssignments ?? {}), sanctuary: heroId };
}

function woundedRoster(n = 10, wounded = 6, xp = 0): { roster: TroopRoster; cohortId: string } {
  const roster = emptyRoster();
  const c = addCohort(roster, "reaver", n, 1000, 0, 1, xp, wounded);
  return { roster, cohortId: c.id };
}

describe("state shape & migration", () => {
  test("sanitize: garbage reads as an empty house; a stored house round-trips", () => {
    expect(sanitizeSanctuary(null)).toEqual(emptySanctuary());
    expect(sanitizeSanctuary("junk")).toEqual(emptySanctuary());
    const s = emptySanctuary();
    s.keeperXp = { h1: 42 };
    s.research.speed = 3;
    s.healedTotal = 9;
    expect(sanitizeSanctuary(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  test("a pre-merge record's own slot is legacy: sanitize drops it, the reader keeps it for the fold", () => {
    const raw = { ...emptySanctuary(), heroId: "h1", keeperXp: { h1: 5 } };
    expect(legacySanctuaryKeeper(raw)).toBe("h1");
    expect(legacySanctuaryKeeper(emptySanctuary())).toBeNull();
    const clean = sanitizeSanctuary(JSON.parse(JSON.stringify(raw)));
    expect((clean as unknown as { heroId?: unknown }).heroId).toBeUndefined();
    expect(clean.keeperXp).toEqual({ h1: 5 }); // his seasoning survives the fold
  });
});

describe("capacity — the ledgered roof", () => {
  test("base 20; More Beds adds 10 a level; the keeper's bends add 2 each", () => {
    const st = houseState();
    expect(sanctuaryCapacity(st)).toBe(20);
    const s = rec(st);
    s.research.capacity = 3;
    put(st, s);
    expect(sanctuaryCapacity(st)).toBe(50);
    // Keeper bend: craft level 1 + 250 XP (2 bends) → bend 3 → +6.
    const s2 = rec(st);
    s2.research.keeper = 1;
    s2.keeperXp = { h1: 250 };
    put(st, s2);
    postKeeper(st, "h1");
    expect(bendLevel(st)).toBe(3);
    expect(sanctuaryCapacity(st)).toBe(56);
    // The same record with the post EMPTY bends nothing: 50 + craft 1 × 2.
    postKeeper(st, null);
    expect(bendLevel(st)).toBe(1);
    expect(sanctuaryCapacity(st)).toBe(52);
  });

  test("nobody is admitted past the roof — and a refusal spends nothing", () => {
    const st = houseState();
    const { roster, cohortId } = woundedRoster(40, 40);
    const stock = { supplies: 100000 };
    const first = admitPatients(st, roster, stock, cohortId, 20, 1000);
    expect(first.ok).toBe(true);
    expect(patientsIn(rec(st))).toBe(20);
    const suppliesAfter = stock.supplies;
    const second = admitPatients(st, roster, stock, cohortId, 1, 2000);
    expect(second.ok).toBe(false);
    expect((second.error ?? "").includes("full")).toBe(true);
    expect(stock.supplies).toBe(suppliesAfter);
    expect(patientsIn(rec(st))).toBe(20);
  });
});

describe("healing time & cost — rank rules both", () => {
  test("Runts mend fastest, Warmongers stay longest (the owner's table)", () => {
    const st = houseState();
    expect(healTimeMs(st, 0)).toBe(10 * 60_000); // 10 minutes
    expect(healTimeMs(st, WARMONGER_RANK)).toBe(65 * 60_000); // 65 minutes
    expect(healTimeMs(st, ELITE_RANK)).toBe(60 * 60_000);
    // Monotone in rank: every rung stays longer than the one below.
    for (let r = 1; r <= WARMONGER_RANK; r++) {
      expect(healTimeMs(st, r) > healTimeMs(st, r - 1)).toBe(true);
    }
  });

  test("cost climbs with rank; Lean Stores bends it down", () => {
    const st = houseState();
    expect(healCostPerTroop(st, 0)).toBe(10);
    expect(healCostPerTroop(st, WARMONGER_RANK)).toBe(54);
    const s = rec(st);
    s.research.cost = 2; // ×0.81
    put(st, s);
    expect(healCostPerTroop(st, 0)).toBe(9); // ceil(10 × 0.81)
    expect(healCostPerTroop(st, WARMONGER_RANK)).toBe(44); // ceil(54 × 0.81)
  });

  test("Swift Hands and the keeper's bends shorten the stay", () => {
    const st = houseState();
    const s = rec(st);
    s.research.speed = 5; // ×0.9^5
    put(st, s);
    expect(healTimeMs(st, 0)).toBe(Math.round(600_000 * Math.pow(0.9, 5)));
    const st2 = houseState("h1");
    const s2 = rec(st2);
    s2.keeperXp = { h1: 200 }; // 2 bends → ×0.95^2
    put(st2, s2);
    expect(healTimeMs(st2, 0)).toBe(Math.round(600_000 * Math.pow(0.95, 2)));
  });
});

describe("admission — the Ledger charge", () => {
  test("the men move out of the cohort, the price lands once, the job is honest", () => {
    const st = houseState();
    const { roster, cohortId } = woundedRoster(10, 6);
    const stock = { supplies: 1000 };
    const r = admitPatients(st, roster, stock, cohortId, 4, 5000);
    expect(r.ok).toBe(true);
    expect(r.costSupplies).toBe(40); // 4 × 10 (rank 0)
    expect(stock.supplies).toBe(960);
    const cohort = roster.cohorts.find((c) => c.id === cohortId)!;
    expect(cohort.count).toBe(6);
    expect(cohort.wounded).toBe(2);
    expect(r.job!.count).toBe(4);
    expect(r.job!.completesAt - r.job!.startedAt).toBe(healTimeMs(st, 0));
    expect(patientsIn(rec(st))).toBe(4);
  });

  test("refusals: no wounded, too many asked, too few supplies — nothing moves, nothing spends", () => {
    const st = houseState();
    const { roster, cohortId } = woundedRoster(10, 3);
    const stock = { supplies: 25 };
    expect(admitPatients(st, roster, stock, cohortId, 4, 0).ok).toBe(false); // only 3 wounded
    expect(admitPatients(st, roster, stock, cohortId, 3, 0).ok).toBe(false); // 3 × 10 = 30 > 25
    expect(stock.supplies).toBe(25);
    expect(roster.cohorts[0].count).toBe(10);
    expect(roster.cohorts[0].wounded).toBe(3);
    const whole = emptyRoster();
    addCohort(whole, "warden", 5, 1);
    expect((admitPatients(st, whole, stock, whole.cohorts[0].id, 1, 0).error ?? "").includes("Nobody")).toBe(true);
  });
});

describe("completion — the men walk out whole", () => {
  test("a finished stay returns the men to their cohort, unwounded", () => {
    const st = houseState();
    const { roster, cohortId } = woundedRoster(10, 6);
    const stock = { supplies: 1000 };
    const r = admitPatients(st, roster, stock, cohortId, 4, 0);
    expect(r.ok).toBe(true);
    const early = resolveSanctuary(st, roster, r.job!.completesAt - 1);
    expect(early.healed.length).toBe(0);
    expect(roster.cohorts[0].count).toBe(6);
    const done = resolveSanctuary(st, roster, r.job!.completesAt);
    expect(done.healed.length).toBe(1);
    const cohort = roster.cohorts.find((c) => c.id === cohortId)!;
    expect(cohort.count).toBe(10);
    expect(cohort.wounded).toBe(2); // only the 2 never admitted are still hurt
    expect(patientsIn(rec(st))).toBe(0);
    expect(rec(st).healedTotal).toBe(4); // the house's lifetime tally moved
    // Idempotent: a second pass heals nobody twice.
    expect(resolveSanctuary(st, roster, r.job!.completesAt + 9999).healed.length).toBe(0);
    expect(rosterCount(roster)).toBe(10);
  });

  test("if the cohort died out from under them, it is re-formed with its identity — whole", () => {
    const st = houseState();
    const xp = TROOP_XP_THRESHOLDS[ELITE_RANK];
    const { roster, cohortId } = woundedRoster(4, 4, xp);
    const stock = { supplies: 1000 };
    const r = admitPatients(st, roster, stock, cohortId, 4, 0);
    expect(r.ok).toBe(true);
    expect(roster.cohorts.find((c) => c.id === cohortId)!.count).toBe(0);
    roster.cohorts = roster.cohorts.filter((c) => c.count > 0); // the billing's filter
    expect(roster.cohorts.length).toBe(0);
    const done = resolveSanctuary(st, roster, r.job!.completesAt);
    expect(done.healed.length).toBe(1);
    const reborn = roster.cohorts.find((c) => c.id === cohortId)!;
    expect(reborn.count).toBe(4);
    expect(reborn.xp).toBe(xp); // their earned standing came home with them
    expect(reborn.wounded ?? 0).toBe(0);
  });

  test("the keeper earns from the healed — only while he holds the post", () => {
    const st = houseState("h1");
    const { roster, cohortId } = woundedRoster(10, 5);
    const stock = { supplies: 1000 };
    const r = admitPatients(st, roster, stock, cohortId, 5, 0);
    const done = resolveSanctuary(st, roster, r.job!.completesAt);
    expect(done.keeperGained).toBe(5);
    expect(keeperXpOf(rec(st), "h1")).toBe(5);
    expect(currentKeeperXp(st)).toBe(5);
    // Rotate him out (the assignment moves): the next healing
    // seasons the NEW keeper, not him.
    postKeeper(st, "h2");
    expect(currentKeeperXp(st)).toBe(0);
    expect(keeperXpOf(rec(st), "h1")).toBe(5);
    // Clearing the post: healing still completes, nobody seasons.
    postKeeper(st, null);
    const r2 = admitPatients(st, roster, stock, cohortId, 0, 0); // no-op guard (0 refused)
    expect(r2.ok).toBe(false);
    expect(keeperXpOf(rec(st), "h1")).toBe(5);
  });
});

describe("the house's own research tree", () => {
  test("four lines, one study at a time, the Lab's price curve, a top to every line", () => {
    const st = houseState();
    const s = rec(st);
    expect(nextResearchStep(s, "speed")).toEqual({ toLevel: 1, codicesCost: 4, durationMs: 40_000 });
    const started = startSanctuaryResearch(s, "speed", 1000);
    expect(started.ok).toBe(true);
    expect(startSanctuaryResearch(s, "cost", 1000).ok).toBe(false); // one at a time
    put(st, s);
    const res = resolveSanctuary(st, emptyRoster(), 1000 + 40_000);
    expect(res.researchDone).toBe("speed");
    expect(rec(st).research.speed).toBe(1);
    expect(nextResearchStep(rec(st), "speed")).toEqual({ toLevel: 2, codicesCost: 8, durationMs: 70_000 });
    const s2 = rec(st);
    s2.research.capacity = SANCTUARY_MAX_LEVEL;
    expect(nextResearchStep(s2, "capacity")).toBeNull();
    expect(startSanctuaryResearch(s2, "capacity", 0).ok).toBe(false);
    expect(startSanctuaryResearch(s2, "nonsense", 0).ok).toBe(false);
    // Every level's price/duration comes off the one curve.
    expect(SANCTUARY_CONFIG.researchCodices.length).toBe(SANCTUARY_MAX_LEVEL);
  });
});

describe("engine end-to-end", () => {
  test("admit through the engine door; advance walks them home whole; research runs on Codices", () => {
    const now = 1_700_000_000_000;
    const st = engine.newGame("Sanctuary Crew", "grays", now);
    engine.advance(st, now);
    // Script a wounded cohort into the garrison (the battle that
    // wounded them is pinned at the resolution level in wounds.test.ts).
    const roster = st.troops!.home.roster;
    const c = addCohort(roster, "bulwark", 8, now, 0, 1, 0, 5);
    const suppliesBefore = st.resources.supplies;
    const admitted = engine.admitSanctuaryPatients(st, c.id, 5, now);
    expect(admitted.ok).toBe(true);
    expect(admitted.costSupplies).toBe(50);
    expect(st.resources.supplies).toBe(suppliesBefore - 50);
    expect(c.count).toBe(3);
    // The stay runs 10 minutes (Runts) — advance past it.
    engine.advance(st, now + 10 * 60_000 + 1);
    expect(c.count).toBe(8);
    expect(c.wounded ?? 0).toBe(0);
    expect(patientsIn(engine.ensureSanctuary(st))).toBe(0);
    // Research through the engine: no Codices, no study.
    expect(engine.startSanctuaryResearch(st, "capacity", now).ok).toBe(false);
    st.codices = 4;
    const study = engine.startSanctuaryResearch(st, "capacity", now + 700_000);
    expect(study.ok).toBe(true);
    expect(st.codices).toBe(0);
    engine.advance(st, now + 700_000 + 40_000 + 1);
    expect(engine.ensureSanctuary(st).research.capacity).toBe(1);
    expect(sanctuaryCapacity(st)).toBe(30);
    // The keeper post through the engine: only his own heroes, and
    // the holder lands in the ONE assignment system.
    expect(engine.assignSanctuaryKeeper(st, "not-a-hero").ok).toBe(false);
    st.earnedHeroes = [{ id: "h-keeper", name: "Keeper Mend" } as NonNullable<typeof st.earnedHeroes>[number]];
    expect(engine.assignSanctuaryKeeper(st, "h-keeper").ok).toBe(true);
    expect(st.escortAssignments?.sanctuary).toBe("h-keeper");
    expect(engine.sanctuaryKeeperXp(st)).toBe(0);
  });

  test("a pre-merge save's keeper folds into the assignment on first touch — seasoning intact", () => {
    const now = 1_700_000_000_000;
    const st = engine.newGame("Legacy Keeper", "grays", now);
    st.earnedHeroes = [{ id: "h-keeper", name: "Keeper Mend" } as NonNullable<typeof st.earnedHeroes>[number]];
    // The old record shape: the keeper in his own slot.
    (st as { sanctuary?: unknown }).sanctuary = { heroId: "h-keeper", keeperXp: { "h-keeper": 130 } };
    engine.ensureSanctuary(st);
    expect(st.escortAssignments?.sanctuary).toBe("h-keeper");
    expect(engine.sanctuaryKeeperXp(st)).toBe(130);
    // The unified record wins: a later assignment is never overwritten by the legacy slot.
    expect(engine.assignSanctuaryKeeper(st, null).ok).toBe(true);
    engine.ensureSanctuary(st);
    expect(st.escortAssignments?.sanctuary).toBeNull();
  });
});
