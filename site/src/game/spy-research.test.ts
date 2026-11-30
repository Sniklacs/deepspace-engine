// SPY RESEARCH + SPACE TRAINING — the pins (owner 2026-11-08).
// Two standalone lines on the house shape: sequential, Codices-gated,
// resolving into techsResearched — and therefore season-persistent by
// construction (rolloverSeason never touches that store; the pins
// below prove it for both lines, in-flight jobs included).
// The spy line's root is LIVE (Hacking tiers gate crate locks); its
// upper branches bank for Version 2. The space line is a pure teaser:
// every step banks for Season 4 and fakes no present effect.
import { describe, expect, test } from "bun:test";
import { advance, beginResearch, newGame } from "./engine";
import { rolloverSeason } from "./seasons";
import type { GameState } from "./types";
import {
  HACKING_MAX_LEVEL,
  SPACE_TRAINING_TREE,
  SPACE_TRAINING_WAKES_SEASON,
  SPY_TREE,
  hackingLevel,
  spaceTrainingLevel,
} from "./research";
import {
  canAttemptHack,
  crackMs,
  crackSuccessChance,
  hackingGainsAt,
} from "./hacking";

const T0 = 1_700_000_000_000;
const TEN_MIN = 10 * 60_000;

function freshState(): GameState {
  const s = newGame("TestCommander", "draconians", T0);
  s.codices = 500;
  return s;
}
function freeLeader(s: GameState) {
  const l = s.leaders.find((x) => x.status === "active" && !x.assignment);
  if (!l) throw new Error("fixture: no free active leader");
  return l;
}
function study(s: GameState, techId: string) {
  const r = beginResearch(s, techId, freeLeader(s).id, T0);
  expect(r.ok).toBe(true);
  advance(s, T0 + TEN_MIN);
  expect(s.techsResearched.includes(techId)).toBe(true);
}

describe("the spy tree's shape", () => {
  test("six nodes, sequential, hacking tiers 1–3 live then banked branches", () => {
    expect(SPY_TREE.map((t) => t.id)).toEqual(["spy_1", "spy_2", "spy_3", "spy_4", "spy_5", "spy_6"]);
    expect(SPY_TREE.slice(0, 3).map((t) => t.hackingTier)).toEqual([1, 2, 3]);
    expect(SPY_TREE.slice(0, 3).every((t) => !t.bankedForV2)).toBe(true);
    expect(SPY_TREE.slice(3).every((t) => t.bankedForV2 && t.hackingTier === 0)).toBe(true);
    expect(HACKING_MAX_LEVEL).toBe(3);
  });
  test("hackingLevel reads the sequential prefix only", () => {
    expect(hackingLevel([])).toBe(0);
    expect(hackingLevel(["spy_1"])).toBe(1);
    expect(hackingLevel(["spy_2"])).toBe(0);
    expect(hackingLevel(["spy_1", "spy_2", "spy_3", "spy_4"])).toBe(3);
  });
});

describe("the hacking gains table (crates' one curve)", () => {
  test("attempt gates: unresearched cannot, under-tier cannot", () => {
    expect(canAttemptHack(0, 1)).toBe(false);
    expect(canAttemptHack(1, 1)).toBe(true);
    expect(canAttemptHack(1, 2)).toBe(false);
    expect(canAttemptHack(3, 3)).toBe(true);
  });
  test("time and chance follow the stated pencils", () => {
    expect(crackMs(1, 1)).toBe(30_000); // the lock's own base, even match
    expect(crackMs(2, 1)).toBe(24_000); // 20% cut per level of margin
    expect(crackMs(3, 1)).toBe(18_000);
    expect(crackMs(1, 3)).toBe(120_000);
    expect(crackSuccessChance(1, 1)).toBe(0.6);
    expect(crackSuccessChance(2, 1)).toBe(1);
    expect(crackSuccessChance(0, 1)).toBe(0);
  });
  test("gains read honest at every tier", () => {
    expect(hackingGainsAt(0)).toEqual({ strongestLock: 0, tier1CrackSeconds: null, evenMatchFailPct: 100 });
    expect(hackingGainsAt(1).strongestLock).toBe(1);
    expect(hackingGainsAt(1).evenMatchFailPct).toBe(40);
    expect(hackingGainsAt(3).strongestLock).toBe(3);
  });
});

describe("the spy line through the Lab verbs", () => {
  test("out of order refuses; in order deducts, resolves, raises hacking", () => {
    const s = freshState();
    const early = beginResearch(s, "spy_2", freeLeader(s).id, T0);
    expect(early.ok).toBe(false);
    expect((early.error ?? '').includes("Hacking I")).toBe(true);
    const before = s.codices;
    study(s, "spy_1");
    expect(s.codices).toBe(before - SPY_TREE[0].codicesCost);
    expect(hackingLevel(s.techsResearched)).toBe(1);
  });
  test("a banked branch researches and lands — and raises no hacking tier", () => {
    const s = freshState();
    study(s, "spy_1");
    study(s, "spy_2");
    study(s, "spy_3");
    expect(hackingLevel(s.techsResearched)).toBe(3);
    const blocked = beginResearch(s, "spy_5", freeLeader(s).id, T0);
    expect(blocked.ok).toBe(false); // spy_4 first
    study(s, "spy_4");
    expect(hackingLevel(s.techsResearched)).toBe(3);
  });
});

describe("the space training line (the teaser)", () => {
  test("the owner's names stand verbatim at the head of the line", () => {
    expect(SPACE_TRAINING_TREE[0].name).toBe("Graviton Boot Training");
    expect(SPACE_TRAINING_TREE[1].name).toBe("Floating Like a Feather");
    expect(SPACE_TRAINING_TREE.map((t) => t.id)).toEqual([
      "space_1", "space_2", "space_3", "space_4", "space_5", "space_6",
    ]);
  });
  test("every step wakes in Season 4 and says so in its effect copy", () => {
    expect(SPACE_TRAINING_WAKES_SEASON).toBe(4);
    for (const t of SPACE_TRAINING_TREE) {
      expect(t.wakesSeason).toBe(4);
      expect(t.effect.includes("Season 4")).toBe(true);
    }
  });
  test("researchable now, in order, through the same verbs", () => {
    const s = freshState();
    const early = beginResearch(s, "space_2", freeLeader(s).id, T0);
    expect(early.ok).toBe(false);
    expect((early.error ?? '').includes("Graviton Boot Training")).toBe(true);
    study(s, "space_1");
    expect(spaceTrainingLevel(s.techsResearched)).toBe(1);
    study(s, "space_2");
    expect(spaceTrainingLevel(s.techsResearched)).toBe(2);
  });
});

describe("season persistence — research banks across the rollover", () => {
  test("completed spy + space steps survive; in-flight jobs survive", () => {
    const s = freshState();
    study(s, "spy_1");
    study(s, "space_1");
    const job = beginResearch(s, "spy_2", freeLeader(s).id, T0);
    expect(job.ok).toBe(true);
    rolloverSeason(s, "season-2", T0 + TEN_MIN);
    expect(s.techsResearched.includes("spy_1")).toBe(true);
    expect(s.techsResearched.includes("space_1")).toBe(true);
    expect(hackingLevel(s.techsResearched)).toBe(1);
    expect(spaceTrainingLevel(s.techsResearched)).toBe(1);
    expect(s.researchJobs.some((j) => j.techId === "spy_2" && j.status === "researching")).toBe(true);
  });
  test("the bank survives a save round-trip", () => {
    const s = freshState();
    study(s, "spy_1");
    const back = JSON.parse(JSON.stringify(s)) as GameState;
    expect(back.techsResearched.includes("spy_1")).toBe(true);
    expect(hackingLevel(back.techsResearched)).toBe(1);
  });
});
