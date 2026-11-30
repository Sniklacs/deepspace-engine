// defense-systems.test.ts — the Defense Systems research line (Wave 2,
// Hans Oct 26 2026): five levels, turret cap 2/3/5/7/7 (MAX 7 ever),
// turret types unlocking per level off the shared contract
// (defense-systems.ts). Kind→level pins are limited to the two anchors
// the ruling names: rocket-turret → L2, trebuchet → L5; everything else
// is asserted through the contract helpers so a re-dealt table holds.
import { describe, expect, test } from "bun:test";
import { advance, beginResearch, defenseTechAvailable, newGame } from "./engine";
import {
  DEFENSE_SYSTEMS_TREE,
  defenseKindsUnlockedAt,
  defenseSystemsLevel,
  getDefenseTech,
  isDefenseTech,
} from "./research";
import {
  TURRET_FIELD_MAX,
  turretCapForLevel,
  turretKindUnlocked,
  turretKindsForLevel,
  unlockLevelForKind,
} from "./defense-systems";
import type { GameState } from "./types";

function makeState(now: number): GameState {
  const st = newGame("TestCommander", "draconians", now);
  advance(st, now);
  st.codices = 500;
  return st;
}

function freeLeaderId(st: GameState): string {
  const l = st.leaders.find((x) => x.status === "active" && !x.assignment);
  if (!l) throw new Error("no free leader");
  return l.id;
}

describe("defense systems — the line", () => {
  test("five sequential nodes, defense_1 … defense_5, unlocking levels 1..5", () => {
    expect(DEFENSE_SYSTEMS_TREE.map((n) => n.id)).toEqual([
      "defense_1", "defense_2", "defense_3", "defense_4", "defense_5",
    ]);
    expect(DEFENSE_SYSTEMS_TREE.map((n) => n.unlocksLevel)).toEqual([1, 2, 3, 4, 5]);
    for (const n of DEFENSE_SYSTEMS_TREE) {
      expect(isDefenseTech(n.id)).toBe(true);
      expect(getDefenseTech(n.id)).toBe(n);
    }
    expect(isDefenseTech("muster_1")).toBe(false);
  });

  test("cost/duration ladder (DRAFT): extends the tree's 4/8/15/25 pattern", () => {
    expect(DEFENSE_SYSTEMS_TREE.map((n) => n.codicesCost)).toEqual([4, 8, 15, 25, 40]);
    expect(DEFENSE_SYSTEMS_TREE.map((n) => n.durationMs)).toEqual([
      40_000, 70_000, 120_000, 180_000, 300_000,
    ]);
  });
});

describe("defense systems — level progression → cap (the contract)", () => {
  test("cap reads 0/2/3/5/7/7 across levels 0..5, never past the field max", () => {
    expect([0, 1, 2, 3, 4, 5].map((l) => turretCapForLevel(l))).toEqual([0, 2, 3, 5, 7, 7]);
    expect(turretCapForLevel(99)).toBe(TURRET_FIELD_MAX);
    expect(TURRET_FIELD_MAX).toBe(7);
  });

  test("defenseSystemsLevel tracks the researched prefix of the line", () => {
    expect(defenseSystemsLevel([])).toBe(0);
    const researched: string[] = [];
    const caps: number[] = [];
    for (const node of DEFENSE_SYSTEMS_TREE) {
      researched.push(node.id);
      caps.push(turretCapForLevel(defenseSystemsLevel(researched)));
    }
    expect(caps).toEqual([2, 3, 5, 7, 7]);
    expect(defenseSystemsLevel(researched)).toBe(5);
    // A gap in the prefix does not count: levels unlock in order.
    expect(defenseSystemsLevel(["defense_2"])).toBe(0);
    expect(defenseSystemsLevel(["defense_1", "defense_3"])).toBe(1);
  });
});

describe("defense systems — kind unlock gating per level", () => {
  test("anchors: rocket-turret unlocks at L2, trebuchet at L5, chaingun at L1", () => {
    expect(unlockLevelForKind("chaingun")).toBe(1);
    expect(unlockLevelForKind("rocket-turret")).toBe(2);
    expect(unlockLevelForKind("trebuchet")).toBe(5);
  });

  test("the Small Radar stands at L1 beside the Chaingun; the tower stays at L4 (Hans, Nov 26 2026)", () => {
    expect(unlockLevelForKind("small-radar")).toBe(1);
    expect(turretKindUnlocked("small-radar", 1)).toBe(true);
    expect(unlockLevelForKind("radar-tower")).toBe(4);
    expect(turretKindUnlocked("radar-tower", 3)).toBe(false);
    expect(turretKindUnlocked("radar-tower", 4)).toBe(true);
  });

  test("gating is cumulative and closed below the unlock level", () => {
    for (let level = 0; level <= 5; level++) {
      const kinds = turretKindsForLevel(level);
      // Every kind listed for the level reads unlocked; the next level's
      // fresh kinds do not.
      for (const k of kinds) expect(turretKindUnlocked(k, level)).toBe(true);
      for (const k of defenseKindsUnlockedAt(level + 1)) {
        expect(turretKindUnlocked(k, level)).toBe(false);
      }
      // Cumulative: this level's set contains the previous level's.
      for (const k of turretKindsForLevel(level - 1)) expect(kinds.includes(k)).toBe(true);
    }
    expect(turretKindsForLevel(0)).toEqual([]);
    expect(turretKindUnlocked("trebuchet", 4)).toBe(false);
    expect(turretKindUnlocked("trebuchet", 5)).toBe(true);
    expect(turretKindUnlocked("rocket-turret", 1)).toBe(false);
    expect(turretKindUnlocked("rocket-turret", 2)).toBe(true);
  });

  test("every level unlocks at least one kind, and the line's effect text names them", () => {
    for (const node of DEFENSE_SYSTEMS_TREE) {
      const kinds = defenseKindsUnlockedAt(node.unlocksLevel);
      expect(kinds.length).toBeGreaterThan(0);
      for (const k of kinds) expect(node.effect.includes(k)).toBe(true);
      expect(node.effect.includes(`field up to ${turretCapForLevel(node.unlocksLevel)}`)).toBe(true);
    }
  });
});

describe("defense systems — begin and resolve through beginResearch", () => {
  test("availability is strictly sequential", () => {
    const now = Date.now();
    const st = makeState(now);
    expect(defenseTechAvailable(st, "defense_1")).toBe(true);
    expect(defenseTechAvailable(st, "defense_2")).toBe(false);
    st.techsResearched.push("defense_1");
    expect(defenseTechAvailable(st, "defense_2")).toBe(true);
    expect(defenseTechAvailable(st, "defense_1")).toBe(false); // done
  });

  test("beginResearch dispatches defense_1: costs codices, appoints the leader", () => {
    const now = Date.now();
    const st = makeState(now);
    const leaderId = freeLeaderId(st);
    const before = st.codices;
    const res = beginResearch(st, "defense_1", leaderId, now);
    expect(res.ok).toBe(true);
    expect(st.codices).toBe(before - getDefenseTech("defense_1").codicesCost);
    expect(st.researchJobs.some((j) => j.techId === "defense_1" && j.status === "researching")).toBe(true);
    expect(st.leaders.find((l) => l.id === leaderId)!.assignment).toBe("defense_1");
  });

  test("beginResearch refuses defense_2 before defense_1 is done", () => {
    const now = Date.now();
    const st = makeState(now);
    const res = beginResearch(st, "defense_2", freeLeaderId(st), now);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/first/i);
  });

  test("completing the line raises the level rung by rung to 5 (cap 7)", () => {
    const now = Date.now();
    const st = makeState(now);
    for (const node of DEFENSE_SYSTEMS_TREE) {
      const leaderId = freeLeaderId(st);
      const res = beginResearch(st, node.id, leaderId, now);
      expect(res.ok).toBe(true);
      const job = st.researchJobs.find((j) => j.techId === node.id && j.status === "researching")!;
      advance(st, job.startedAt + job.durationMs + 1000);
      expect(st.techsResearched.includes(node.id)).toBe(true);
      expect(defenseSystemsLevel(st.techsResearched)).toBe(node.unlocksLevel);
      expect(st.leaders.find((l) => l.id === leaderId)!.assignment).toBe(null);
    }
    expect(turretCapForLevel(defenseSystemsLevel(st.techsResearched))).toBe(7);
    expect(turretKindUnlocked("trebuchet", defenseSystemsLevel(st.techsResearched))).toBe(true);
  });
});
