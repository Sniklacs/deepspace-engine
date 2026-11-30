// queues.test.ts — THE PLAYER'S QUEUES (Hans, Nov 26 2026): the
// rolling 24-hour clock, the hold law (an item that can't run holds
// and says why — never silently skipped or dropped), the drivers
// working the lines inside advance(), and the Bunker Works research
// line (10 → 20 allowance, +2 a step).
// Run: bun test site/src/game/queues.test.ts
import { describe, expect, test } from "bun:test";
import { advance, beginResearch, newGame } from "./engine";
import {
  QUEUE_WINDOW_MS,
  clearResearchQueue,
  dropResearchQueueItem,
  ensureQueues,
  explorationQueueLedger,
  queueExploration,
  queueResearch,
  queueRoomMs,
  queueTroops,
  researchBaseDurationMs,
  researchQueueLedger,
  sanitizeQueues,
  troopQueueLedger,
  troopQueueWorkMs,
} from "./queues";
import {
  BUNKER_TREE,
  bunkerAllowanceBonus,
  bunkerStepsCompleted,
  sectionBunkerAllowanceFor,
} from "./research";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const HOUR = 3_600_000;

function stocked(): GameState {
  const s = newGame("Queue Test", "watchers", NOW);
  s.resources.supplies = 1_000_000;
  s.resources.embers = 100_000;
  s.resources.gas = 100_000;
  s.resources.battery = 100_000;
  s.resources.hazmat = 10_000;
  s.resources.shots = 10_000;
  s.resources.alloys = 10_000;
  s.resources.medkit = 100;
  s.resources.mechkit = 100;
  s.resources.armorkit = 100;
  s.codices = 500;
  advance(s, NOW + 1_000);
  return s;
}

describe("the sanitizer", () => {
  test("a scarred record reads clean and never throws", () => {
    const clean = sanitizeQueues({
      troops: [{ id: "x", type: "dragon", tier: 9, count: -3 }, { id: "ok", type: "warden", tier: 1, count: 5, queuedAt: 1 }, "junk", null],
      research: { items: ["w1", 42, "w2"], waitingReason: "held" },
      exploration: { items: [{ id: "e1", zoneId: "outer-ruins", scientists: 2, queuedAt: 1 }, { nope: true }] },
    });
    expect(clean.troops.length).toBe(1);
    expect(clean.troops[0].type).toBe("warden");
    expect(clean.research.items).toEqual(["w1", "w2"]);
    expect(clean.exploration.items.length).toBe(1);
    expect(sanitizeQueues(null).troops).toEqual([]);
    expect(sanitizeQueues("garbage").research.items).toEqual([]);
  });

  test("advance survives a scarred queues record", () => {
    const s = stocked();
    (s as unknown as Record<string, unknown>).queues = { troops: "nope", research: [1, 2], exploration: 7 };
    advance(s, NOW + 60_000);
    expect(ensureQueues(s).troops).toEqual([]);
  });
});

describe("the 24-hour clock", () => {
  test("the window is exactly 24 rolling hours", () => {
    expect(QUEUE_WINDOW_MS).toBe(24 * HOUR);
    expect(queueRoomMs(0)).toBe(24 * HOUR);
    expect(queueRoomMs(QUEUE_WINDOW_MS)).toBe(0);
  });

  test("research: a 24h satellite climb fills the clock; one more step refuses in NEED/HAVE words", () => {
    const s = stocked();
    expect(researchBaseDurationMs("sat-forge-valleys-s3")).toBe(24 * HOUR);
    expect(queueResearch(s, "sat-forge-valleys-s3", NOW).ok).toBe(true);
    const refused = queueResearch(s, "w1", NOW);
    expect(refused.ok).toBe(false);
    expect(refused.error).toContain("NEED");
    expect(refused.error).toContain("HAVE");
    // Dropping frees the room again.
    expect(dropResearchQueueItem(s, "sat-forge-valleys-s3").ok).toBe(true);
    expect(queueResearch(s, "w1", NOW).ok).toBe(true);
    clearResearchQueue(s);
    expect(ensureQueues(s).research.items).toEqual([]);
  });

  test("troops: the line refuses past 24h of muster work", () => {
    const s = stocked();
    // 2,000 Tier-1 troops = 2000 × 30s = 16h40m — fits.
    expect(queueTroops(s, { type: "warden", count: 2000, tier: 1 }, NOW).ok).toBe(true);
    // Another 2,000 would take the line past 24h — refused.
    const refused = queueTroops(s, { type: "bulwark", count: 2000, tier: 1 }, NOW);
    expect(refused.ok).toBe(false);
    expect(refused.error).toContain("24-hour clock");
    expect(troopQueueWorkMs(s, NOW)).toBe(2000 * 30_000);
  });

  test("exploration: six 4-hour runs fill the clock, the seventh refuses", () => {
    const s = stocked();
    // starfall-core is the deepest zone — the 4h ceiling band.
    for (let i = 0; i < 6; i++) {
      expect(queueExploration(s, { zoneId: "starfall-core", scientists: 1 }, NOW).ok).toBe(true);
    }
    const refused = queueExploration(s, { zoneId: "starfall-core", scientists: 1 }, NOW);
    expect(refused.ok).toBe(false);
    expect(explorationQueueLedger(s, NOW).items.length).toBe(6);
  });
});

describe("the research queue driver", () => {
  test("works the stack in order, offline, through advance alone", () => {
    const s = stocked();
    expect(queueResearch(s, "w1", NOW).ok).toBe(true);
    expect(queueResearch(s, "w2", NOW).ok).toBe(true);
    advance(s, NOW + 2_000);
    // w1 is on the bench; w2 still waits its turn.
    expect(s.researchJobs.some((j) => j.techId === "w1" && j.status === "researching")).toBe(true);
    expect(ensureQueues(s).research.items).toEqual(["w2"]);
    // Past w1's duration: it lands, and w2 starts in the same advance.
    advance(s, NOW + 10 * 60_000);
    expect(s.techsResearched).toContain("w1");
    expect(s.researchJobs.some((j) => j.techId === "w2" && j.status === "researching")).toBe(true);
    advance(s, NOW + 30 * 60_000);
    expect(s.techsResearched).toContain("w2");
    expect(ensureQueues(s).research.items).toEqual([]);
  });

  test("holds the line and says why when codices run short — never drops the step", () => {
    const s = stocked();
    s.codices = 0;
    expect(queueResearch(s, "w1", NOW).ok).toBe(true);
    advance(s, NOW + 2_000);
    const q = ensureQueues(s);
    expect(q.research.items).toEqual(["w1"]); // still there
    expect(q.research.waitingReason).toContain("Codices"); // the verb's own words
    expect(s.researchJobs.length).toBe(0);
    // Earn the codices and the line moves on its own.
    s.codices = 10;
    advance(s, NOW + 4_000);
    expect(s.researchJobs.some((j) => j.techId === "w1" && j.status === "researching")).toBe(true);
    expect(ensureQueues(s).research.waitingReason).toBeUndefined();
  });

  test("a step researched by hand prunes as DONE and the stack walks on", () => {
    const s = stocked();
    queueResearch(s, "w1", NOW);
    queueResearch(s, "a1", NOW);
    // The player researches w1 by hand instead.
    const leader = s.leaders.find((l) => l.status === "active")!;
    expect(beginResearch(s, "w1", leader.id, NOW + 1_000).ok).toBe(true);
    advance(s, NOW + 10 * 60_000); // w1 lands; the queue prunes it and starts a1
    expect(s.techsResearched).toContain("w1");
    expect(ensureQueues(s).research.items).toEqual([]);
    expect(s.researchJobs.some((j) => j.techId === "a1" && j.status === "researching")).toBe(true);
  });

  test("refuses duplicates, the researched, and the unknown", () => {
    const s = stocked();
    expect(queueResearch(s, "w1", NOW).ok).toBe(true);
    expect(queueResearch(s, "w1", NOW).ok).toBe(false);
    expect(queueResearch(s, "nope-99", NOW).ok).toBe(false);
    s.techsResearched.push("a1");
    expect(queueResearch(s, "a1", NOW).ok).toBe(false);
  });
});

describe("the troop build queue driver", () => {
  test("starts waiting orders per type in parallel, charges at start, walks the line", () => {
    const s = stocked();
    const suppliesBefore = s.resources.supplies;
    queueTroops(s, { type: "warden", count: 10, tier: 1 }, NOW);
    queueTroops(s, { type: "bulwark", count: 5, tier: 1 }, NOW);
    queueTroops(s, { type: "warden", count: 4, tier: 1 }, NOW); // second warden line waits
    advance(s, NOW + 2_000);
    const home = s.troops!.home;
    // Both types started at once (parallel lines); the second warden order waits.
    expect(home.musterQueue.length).toBe(2);
    expect(ensureQueues(s).troops.length).toBe(1);
    expect(s.resources.supplies).toBeLessThan(suppliesBefore); // charged at start
    // The first warden order lands (10 × 30s = 5 min); the second starts.
    advance(s, NOW + 6 * 60_000);
    expect(home.roster.cohorts.some((c) => c.type === "warden" && c.count >= 10)).toBe(true);
    expect(home.musterQueue.some((o) => o.type === "warden" && o.count === 4)).toBe(true);
    expect(ensureQueues(s).troops.length).toBe(0);
  });

  test("holds a type it cannot afford, in NEED/HAVE words, while other types still start", () => {
    const s = stocked();
    queueTroops(s, { type: "warden", count: 10, tier: 1 }, NOW);
    queueTroops(s, { type: "bulwark", count: 5, tier: 1 }, NOW);
    s.resources.supplies = 30; // warden ×10 costs 40 — holds; bulwark ×5 costs 20 — starts
    advance(s, NOW + 2_000);
    const q = ensureQueues(s);
    expect(q.troopsWaitingReason).toContain("NEED 40 supplies");
    expect(q.troopsWaitingReason).toContain("HAVE 30");
    expect(q.troops.length).toBe(1);
    expect(q.troops[0].type).toBe("warden");
    expect(s.troops!.home.musterQueue.some((o) => o.type === "bulwark")).toBe(true);
  });

  test("the ledger reads the line back", () => {
    const s = stocked();
    queueTroops(s, { type: "longeye", count: 30, tier: 1 }, NOW);
    const ledger = troopQueueLedger(s, NOW);
    expect(ledger.items.length).toBe(1);
    expect(ledger.items[0].label).toBe("Longeye");
    expect(ledger.workSpan).toBe("15m");
  });
});

describe("the exploration queue driver", () => {
  test("launches the head when the field is free, and the next when the team comes home", () => {
    const s = stocked();
    expect(queueExploration(s, { zoneId: "outer-ruins", scientists: 1 }, NOW).ok).toBe(true);
    expect(queueExploration(s, { zoneId: "outer-ruins", scientists: 1 }, NOW).ok).toBe(true);
    advance(s, NOW + 2_000);
    expect(s.expeditions.filter((e) => e.status === "out").length).toBe(1);
    expect(ensureQueues(s).exploration.items.length).toBe(1); // second still lined up
    // The backyard band is 12 minutes; well past it, run one is home
    // and run two is out.
    advance(s, NOW + 30 * 60_000);
    expect(ensureQueues(s).exploration.items.length).toBe(0);
    expect(s.expeditions.filter((e) => e.status === "out").length).toBe(1);
    expect(ensureQueues(s).exploration.activeExpeditionId).toBe(s.expeditions.find((e) => e.status === "out")!.id);
  });

  test("holds the head with the launch verb's own refusal when the run cannot go", () => {
    const s = stocked();
    s.resources.supplies = 0; // no run can be paid for
    queueExploration(s, { zoneId: "outer-ruins", scientists: 1 }, NOW);
    advance(s, NOW + 2_000);
    const q = ensureQueues(s);
    expect(q.exploration.items.length).toBe(1); // held, not dropped
    expect(q.exploration.waitingReason).toBeTruthy();
    expect(s.expeditions.filter((e) => e.status === "out").length).toBe(0);
  });
});

describe("the Bunker Works line", () => {
  test("five steps, +2 each: allowance 10 → 20, read off techsResearched", () => {
    expect(BUNKER_TREE.length).toBe(5);
    expect(sectionBunkerAllowanceFor([])).toBe(10);
    expect(sectionBunkerAllowanceFor(["bunker_1"])).toBe(12);
    expect(sectionBunkerAllowanceFor(["bunker_1", "bunker_2", "bunker_3", "bunker_4", "bunker_5"])).toBe(20);
    expect(bunkerAllowanceBonus(["bunker_1", "bunker_2"])).toBe(4);
    // A gap levels nothing past the break (sequential prefix).
    expect(bunkerStepsCompleted(["bunker_2"])).toBe(0);
    expect(bunkerStepsCompleted(["bunker_1", "bunker_3"])).toBe(1);
  });

  test("researches in order through the bench, and rides the research queue", () => {
    const s = stocked();
    const leader = s.leaders.find((l) => l.status === "active")!;
    // Out of order refuses, in the line's own words.
    const early = beginResearch(s, "bunker_2", leader.id, NOW + 1_000);
    expect(early.ok).toBe(false);
    expect(early.error).toContain("first");
    // The whole line stacks on the queue and works itself.
    for (const node of BUNKER_TREE) expect(queueResearch(s, node.id, NOW).ok).toBe(true);
    let t = NOW + 2_000;
    for (let i = 0; i < 5; i++) {
      advance(s, t);
      t += 10 * 60_000; // every rung is ≤ 300s at base, leader pace only shortens
      advance(s, t);
    }
    expect(s.techsResearched).toContain("bunker_5");
    expect(sectionBunkerAllowanceFor(s.techsResearched)).toBe(20);
    expect(researchQueueLedger(s, t).items.length).toBe(0);
  });
});
