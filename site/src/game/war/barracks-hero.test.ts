// THE BARRACKS HERO (owner revision Oct 22 2026) — replaces the
// thrown-out instructor tests: training experience accruing on the
// three real seams (musters completed, formations made, Arena
// practice recorded), the Dream gate's hero half, and clean removal.
//
// MERGE RECONCILIATION (Oct 22 2026): the Barracks is a FIELD in the
// one assignment system (escort.ts) — these tests pin that too: the
// holder is the "barracks" escort assignment, one hero holds one
// field across ALL posts, pre-merge records migrate their holder
// into the assignment, and the training record stays the hero's own.
import { describe, expect, test } from "bun:test";
import {
  BARRACKS_CLIMB_BONUS,
  BARRACKS_DREAM_XP,
  BARRACKS_XP_PER_FORMATION,
  BARRACKS_XP_PER_PRACTICE,
  BARRACKS_XP_PER_TROOP,
  accrueBarracksTraining,
  barracksClimbMultiplier,
  barracksDreamReady,
  barracksHolderId,
  barracksRecord,
  barracksXpFor,
  currentTrainXp,
  legacyBarracksHolder,
  sanitizeBarracksHero,
  trainXpOf,
} from "./barracks-hero";
import {
  advance,
  assignBarracksHero as assignBarracksHeroEngine,
  barracksDreamGateOk,
  barracksHeroCandidates,
  barracksTrainXp,
  createFormation,
  ensureBarracksHero,
  newGame,
  recordBarracksPractice,
  saveFormationPlan,
} from "../engine";
import { assignFieldHero, assignedEscortId } from "../escort";
import { newHeroUnit } from "../hero-xp";
import { HERO_BY_ID } from "../heroes-data";
import type { GameState } from "../types";

const T0 = 1_700_000_000_000;

/** A minimal state carrying only the two slices the Barracks module
 *  reads (the escort assignment + the training record). */
function bareState(): GameState {
  return { escortAssignments: {}, barracksHero: { trainXp: {} } } as unknown as GameState;
}

function post(st: GameState, heroId: string | null): void {
  st.escortAssignments = { ...(st.escortAssignments ?? {}), barracks: heroId };
}

describe("the post — the Barracks is a field in the one assignment system", () => {
  test("the holder is the escort assignment for 'barracks', sticky until changed", () => {
    const st = bareState();
    expect(barracksHolderId(st)).toBeNull();
    post(st, "vera");
    expect(barracksHolderId(st)).toBe("vera");
    post(st, "gadreel");
    expect(barracksHolderId(st)).toBe("gadreel");
    post(st, null);
    expect(barracksHolderId(st)).toBeNull();
  });

  test("sanitize keeps the training record and drops the pre-merge slot", () => {
    const rec = sanitizeBarracksHero({ heroId: "vera", trainXp: { vera: 42.9, ghost: -3, nope: "x" } });
    expect(rec.trainXp).toEqual({ vera: 42 });
    expect(sanitizeBarracksHero(undefined)).toEqual({ trainXp: {} });
    expect(legacyBarracksHolder({ heroId: "vera" })).toBe("vera");
    expect(legacyBarracksHolder({ heroId: 9 })).toBeNull();
    expect(legacyBarracksHolder({ trainXp: {} })).toBeNull();
  });

  test("migration: a pre-merge record's holder folds into the assignment on first touch", () => {
    const st = bareState();
    (st as { barracksHero?: unknown }).barracksHero = { heroId: "vera", trainXp: { vera: 12 } };
    ensureBarracksHero(st);
    expect(assignedEscortId(st, "barracks")).toBe("vera");
    expect(barracksRecord(st).trainXp).toEqual({ vera: 12 });
    // The unified record wins: an existing assignment is never
    // overwritten by a stale legacy slot.
    const st2 = bareState();
    st2.escortAssignments = { barracks: "gadreel" };
    (st2 as { barracksHero?: unknown }).barracksHero = { heroId: "vera", trainXp: {} };
    ensureBarracksHero(st2);
    expect(assignedEscortId(st2, "barracks")).toBe("gadreel");
  });

  test("candidates are the escort roster: prologue + earned, the live record winning a collision", () => {
    const st = {
      prologue: { heroes: [{ id: "a", name: "A" }, { id: "b", name: "B" }] },
      earnedHeroes: [{ id: "b", name: "B-earned" }, { id: "c", name: "C" }],
    } as unknown as GameState;
    const c = barracksHeroCandidates(st);
    expect(c.map((h) => h.id)).toEqual(["a", "b", "c"]);
    expect(c[1].name).toBe("B-earned"); // escort doctrine: the live record wins
  });
});

describe("training experience — locked in, his own, only on duty", () => {
  test("rates: per troop mustered, per formation, per practice run", () => {
    expect(barracksXpFor("muster", 7)).toBe(7 * BARRACKS_XP_PER_TROOP);
    expect(barracksXpFor("formation")).toBe(BARRACKS_XP_PER_FORMATION);
    expect(barracksXpFor("practice")).toBe(BARRACKS_XP_PER_PRACTICE);
    expect(barracksXpFor("muster", 0)).toBe(0);
  });

  test("accrual lands on the CURRENT holder only; a rotated-out hero keeps his record", () => {
    const st = bareState();
    // No holder: the work seasons nobody.
    expect(accrueBarracksTraining(st, "practice").gained).toBe(0);
    post(st, "vera");
    accrueBarracksTraining(st, "muster", 10);
    accrueBarracksTraining(st, "formation");
    expect(trainXpOf(barracksRecord(st), "vera")).toBe(10 * BARRACKS_XP_PER_TROOP + BARRACKS_XP_PER_FORMATION);
    // Rotate: vera's seasoning stands (locked in); gadreel starts at 0
    // and gains his own; vera gains nothing while off the post.
    post(st, "gadreel");
    accrueBarracksTraining(st, "practice");
    expect(trainXpOf(barracksRecord(st), "gadreel")).toBe(BARRACKS_XP_PER_PRACTICE);
    expect(trainXpOf(barracksRecord(st), "vera")).toBe(10 * BARRACKS_XP_PER_TROOP + BARRACKS_XP_PER_FORMATION);
    expect(currentTrainXp(st)).toBe(BARRACKS_XP_PER_PRACTICE);
  });

  test("the Dream bar crossing fires exactly once, at the crossing", () => {
    const st = bareState();
    post(st, "vera");
    const need = Math.ceil(BARRACKS_DREAM_XP / BARRACKS_XP_PER_PRACTICE);
    for (let i = 0; i < need - 1; i++) {
      expect(accrueBarracksTraining(st, "practice").crossedDreamBar).toBe(false);
    }
    expect(barracksDreamReady(st)).toBe(false);
    const crossing = accrueBarracksTraining(st, "practice");
    expect(crossing.crossedDreamBar).toBe(true);
    expect(crossing.total >= BARRACKS_DREAM_XP).toBe(true);
    expect(barracksDreamReady(st)).toBe(true);
    expect(accrueBarracksTraining(st, "practice").crossedDreamBar).toBe(false);
  });

  test("the gate needs BOTH a holder and the bar — experience alone, unposted, is not enough", () => {
    const st = bareState();
    post(st, "vera");
    accrueBarracksTraining(st, "muster", BARRACKS_DREAM_XP + 50);
    expect(barracksDreamReady(st)).toBe(true);
    post(st, null); // she stands down — her XP is hers, the gate closes
    expect(trainXpOf(barracksRecord(st), "vera")).toBe(BARRACKS_DREAM_XP + 50);
    expect(barracksDreamReady(st)).toBe(false);
  });

  test("the climb seam, re-pointed: a posted hero quickens the climb — provisional ×(1+bonus)", () => {
    const st = bareState();
    expect(barracksClimbMultiplier(st)).toBe(1);
    post(st, "vera");
    expect(barracksClimbMultiplier(st)).toBe(1 + BARRACKS_CLIMB_BONUS);
  });
});

// ---------------------------------------------------------------------------
// ENGINE SEAMS — the same three kinds of work, driven through the real
// engine doors the game itself uses.
// ---------------------------------------------------------------------------

function stateWithHero(now: number): { st: GameState; heroId: string } {
  const st = newGame("TestCommander", "draconians", now);
  advance(st, now);
  const hero = newHeroUnit(HERO_BY_ID["azazel-3"]!, "hero_first_breach", now);
  st.earnedHeroes = [hero];
  return { st, heroId: hero.id };
}

describe("engine — assignment", () => {
  test("only the player's own heroes can hold the Barracks; clearing leaves no dangling gate", () => {
    const { st, heroId } = stateWithHero(T0);
    expect(assignBarracksHeroEngine(st, "not-a-hero").ok).toBe(false);
    expect(assignBarracksHeroEngine(st, heroId).ok).toBe(true);
    expect(assignedEscortId(st, "barracks")).toBe(heroId);
    advance(st, T0 + 1000); // the post survives the advance clock — sticky
    expect(assignedEscortId(st, "barracks")).toBe(heroId);
    expect(assignBarracksHeroEngine(st, null).ok).toBe(true);
    expect(assignedEscortId(st, "barracks")).toBeNull();
    expect(barracksDreamGateOk(st)).toBe(false);
    expect(barracksTrainXp(st)).toBe(0);
  });

  test("ONE system: posting the Barracks hero to another field clears the Barracks, and back", () => {
    const { st, heroId } = stateWithHero(T0);
    expect(assignBarracksHeroEngine(st, heroId).ok).toBe(true);
    expect(assignFieldHero(st, "helm", heroId).ok).toBe(true);
    expect(assignedEscortId(st, "helm")).toBe(heroId);
    expect(assignedEscortId(st, "barracks")).toBeNull(); // one hero, one field
    expect(assignBarracksHeroEngine(st, heroId).ok).toBe(true);
    expect(assignedEscortId(st, "barracks")).toBe(heroId);
    expect(assignedEscortId(st, "helm")).toBeNull();
  });
});

describe("engine — the three accrual seams", () => {
  test("muster seam: troops whose orders complete in the tick season him, per troop", () => {
    const { st, heroId } = stateWithHero(T0);
    assignBarracksHeroEngine(st, heroId);
    const home = st.troops!.home;
    home.musterQueue.push({
      id: "m-test-1",
      type: "bulwark",
      tier: 1,
      count: 7,
      startedAt: T0,
      completesAt: T0 + 1000,
    });
    advance(st, T0 + 2000);
    expect(barracksTrainXp(st)).toBe(7 * BARRACKS_XP_PER_TROOP);
    // A second advance completes nothing new — no double-counting.
    advance(st, T0 + 3000);
    expect(barracksTrainXp(st)).toBe(7 * BARRACKS_XP_PER_TROOP);
  });

  test("muster seam with the post empty seasons nobody", () => {
    const { st } = stateWithHero(T0);
    const home = st.troops!.home;
    home.musterQueue.push({
      id: "m-test-2",
      type: "reaver",
      tier: 1,
      count: 5,
      startedAt: T0,
      completesAt: T0 + 1000,
    });
    advance(st, T0 + 2000);
    expect(barracksTrainXp(st)).toBe(0);
    expect(st.barracksHero?.trainXp).toEqual({});
  });

  test("formation seam: mustering a formation and saving its plan each season him", () => {
    const { st, heroId } = stateWithHero(T0);
    assignBarracksHeroEngine(st, heroId);
    const leader = st.leaders.find((l) => l.status === "active" && !l.assignment);
    if (!leader) throw new Error("no free leader");
    const made = createFormation(st, "Test Wedge", "raid", leader.id, T0 + 10);
    expect(made.ok).toBe(true);
    expect(barracksTrainXp(st)).toBe(BARRACKS_XP_PER_FORMATION);
    const saved = saveFormationPlan(st, made.formationId!, { groups: [], updatedAt: T0 + 20 }, T0 + 20);
    expect(saved.ok).toBe(true);
    expect(barracksTrainXp(st)).toBe(2 * BARRACKS_XP_PER_FORMATION);
  });

  test("practice seam: each recorded Arena run seasons him; the bar crossing is announced once", () => {
    const { st, heroId } = stateWithHero(T0);
    assignBarracksHeroEngine(st, heroId);
    const r = recordBarracksPractice(st);
    expect(r.ok).toBe(true);
    expect(r.gained).toBe(BARRACKS_XP_PER_PRACTICE);
    const need = Math.ceil(BARRACKS_DREAM_XP / BARRACKS_XP_PER_PRACTICE);
    for (let i = 1; i < need + 3; i++) recordBarracksPractice(st);
    expect(barracksTrainXp(st)).toBe((need + 3) * BARRACKS_XP_PER_PRACTICE);
    expect(barracksDreamGateOk(st)).toBe(true);
    const announcements = (st.log ?? []).filter((l) => typeof l === "string" && l.includes("can now put Dream Squads together"));
    expect(announcements).toHaveLength(1);
  });

  test("practice with the post empty records the run and seasons nobody", () => {
    const { st } = stateWithHero(T0);
    const r = recordBarracksPractice(st);
    expect(r.ok).toBe(true);
    expect(r.gained).toBe(0);
    expect(barracksTrainXp(st)).toBe(0);
  });
});
