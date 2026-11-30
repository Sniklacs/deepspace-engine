// LAB BATCH BURN (owner Nov 19 2026 — "Batch it — one study can burn up
// to 100 Embers"). One Ember study may burn any batch from the Lab tier's
// base burn up to 100. The study record carries its own burn, so:
//   · the charge at start is the batch, exactly;
//   · the duration is the base duration stretched by batch ÷ base —
//     the per-Ember rate never moves;
//   · the yield at completion reads the STUDY's burn, not the tier's;
//   · a reload mid-batch loses nothing;
//   · a pre-batch save (no burn on the record) completes at its tier
//     burn, exactly as it always did.
// Chipset studies are untouched: no batch, no burn, nothing deducted.
//
// The absolute numbers below are Draconians arithmetic (studySpeed 1.0,
// no insight bonuses): base burn 2 at Lab T1, base duration 40_000 ms,
// base yield 18 insight — so one Ember in a study is worth 9 insight
// and 20_000 ms, at every tier.
// Run: bun test site/src/game/lab-batch.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  advance,
  beginStudy,
  newGame,
  studyDurationForBurn,
  studyDurationMs,
  studyEmberCost,
  studyInsightGranted,
  STUDY_BATCH_MAX,
} from "./engine";
import { studyLedger } from "./client-utils";
import { ensureBuildingTiers } from "./building-tiers";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;

function fixture(mutate?: (s: GameState) => void): GameState {
  const s = newGame("Lab Batch Test", "draconians", NOW);
  // Settle the founding tick BEFORE stocking the purse: a fresh colony's
  // first advance rolls the daily list and lands a small founding ember
  // grant (+5 for Draconians — pre-existing engine behavior, field-logged
  // Nov 19 2026). Settling first keeps every balance below the study's
  // own arithmetic and nothing else's.
  advance(s, NOW);
  s.resources.embers = 200;
  s.scientists = 3;
  if (mutate) mutate(s);
  return s;
}

function setLabTier(s: GameState, tier: number) {
  ensureBuildingTiers(s).tiers.lab = tier;
}

describe("the base study is unchanged", () => {
  test("no batch passed: burns the tier's number, today's duration, today's yield", () => {
    const s = fixture();
    const res = beginStudy(s, "ember", NOW);
    expect(res.ok).toBe(true);
    expect(s.resources.embers).toBe(198);
    const job = s.studies.find((j) => j.status === "studying")!;
    expect(job.burn).toBe(2);
    expect(job.durationMs).toBe(40_000);
    const before = s.insight;
    advance(s, NOW + 40_000);
    expect(job.status).toBe("complete");
    expect(s.insight - before).toBe(18);
  });

  test("duration at the base burn is exactly studyDurationMs at every tier", () => {
    const s = fixture();
    for (const tier of [1, 2, 3, 4, 5]) {
      setLabTier(s, tier);
      expect(studyDurationForBurn(s, studyEmberCost(s))).toBe(studyDurationMs(s, "ember"));
    }
  });
});

describe("the batch math — duration and yield scale with the burn", () => {
  test("a 100-burn at T1: 100 charged, 50× the time, 50× the yield", () => {
    const s = fixture();
    const res = beginStudy(s, "ember", NOW, 100);
    expect(res.ok).toBe(true);
    expect(s.resources.embers).toBe(100);
    const job = s.studies.find((j) => j.status === "studying")!;
    expect(job.burn).toBe(100);
    expect(job.durationMs).toBe(2_000_000);
    // one tick early: still on the bench, nothing paid
    const before = s.insight;
    advance(s, NOW + 1_999_999);
    expect(job.status).toBe("studying");
    expect(s.insight).toBe(before);
    advance(s, NOW + 2_000_000);
    expect(job.status).toBe("complete");
    expect(s.insight - before).toBe(900);
  });

  test("at T3 (base 6) a 60-burn runs 10 base durations and pays 60 Embers' worth", () => {
    const s = fixture((x) => setLabTier(x, 3));
    expect(studyEmberCost(s)).toBe(6);
    expect(studyDurationForBurn(s, 60)).toBe(400_000);
    const res = beginStudy(s, "ember", NOW, 60);
    expect(res.ok).toBe(true);
    const job = s.studies.find((j) => j.status === "studying")!;
    expect(job.durationMs).toBe(400_000);
    const before = s.insight;
    advance(s, NOW + 400_000);
    expect(s.insight - before).toBe(540);
  });

  test("the yield reads the STUDY's burn — a tier rise mid-flight changes nothing", () => {
    const s = fixture();
    beginStudy(s, "ember", NOW, 100);
    setLabTier(s, 5); // tier burn is now 14; the study's burn is still 100
    const before = s.insight;
    advance(s, NOW + 2_000_000);
    expect(s.insight - before).toBe(900);
    expect(studyInsightGranted(s, "ember")).toBe(126); // the tier's own price, untouched for its readers
  });

  test("the ledger prices the batch the picker shows", () => {
    const s = fixture((x) => { x.resources.embers = 150; });
    const l = studyLedger(s, "ember", 100);
    expect(l.cost).toBe(100);
    expect(l.after).toBe(50);
    expect(l.affordable).toBe(true);
    expect(studyLedger(s, "ember", 151).affordable).toBe(false);
    expect(studyLedger(s, "ember").cost).toBe(2); // no batch: the tier's burn, as before
  });
});

describe("the fences — refused batches change nothing", () => {
  test("over the cap: 101 refused even with the Embers in hand", () => {
    const s = fixture((x) => { x.resources.embers = 500; });
    const res = beginStudy(s, "ember", NOW, STUDY_BATCH_MAX + 1);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("at most 100");
    expect(s.resources.embers).toBe(500);
    expect(s.studies.filter((j) => j.status === "studying").length).toBe(0);
  });

  test("under the base: a batch below the tier's burn is refused", () => {
    const s = fixture((x) => setLabTier(x, 3));
    const res = beginStudy(s, "ember", NOW, 4);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("at least 6");
    expect(s.studies.filter((j) => j.status === "studying").length).toBe(0);
  });

  test("a fractional batch is refused", () => {
    const s = fixture();
    const res = beginStudy(s, "ember", NOW, 2.5);
    expect(res.ok).toBe(false);
    expect(s.resources.embers).toBe(200);
  });

  test("over held: the reason names the batch and the holding", () => {
    const s = fixture((x) => { x.resources.embers = 50; });
    const res = beginStudy(s, "ember", NOW, 100);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("Need 100 Embers");
    expect(res.error).toContain("hold 50");
    expect(s.resources.embers).toBe(50);
    expect(s.studies.filter((j) => j.status === "studying").length).toBe(0);
  });

  test("exactly 100 held, exactly 100 burned: allowed, hand left empty", () => {
    const s = fixture((x) => { x.resources.embers = 100; });
    const res = beginStudy(s, "ember", NOW, 100);
    expect(res.ok).toBe(true);
    expect(s.resources.embers).toBe(0);
  });
});

describe("one bench, one batch", () => {
  test("a batch occupies a single scientist — a second study still fits beside it", () => {
    const s = fixture((x) => { x.scientists = 2; });
    expect(beginStudy(s, "ember", NOW, 100).ok).toBe(true);
    expect(beginStudy(s, "ember", NOW).ok).toBe(true);
    expect(beginStudy(s, "ember", NOW).ok).toBe(false); // both benches busy now
  });

  test("with one scientist a batch fills the house", () => {
    const s = fixture((x) => { x.scientists = 1; });
    expect(beginStudy(s, "ember", NOW, 100).ok).toBe(true);
    expect(beginStudy(s, "ember", NOW, 2).ok).toBe(false);
  });
});

describe("persistence — the batch survives the save", () => {
  test("a JSON round-trip mid-batch keeps burn, duration and the full yield", () => {
    const s = fixture((x) => { x.resources.embers = 150; });
    beginStudy(s, "ember", NOW, 100);
    const reloaded = JSON.parse(JSON.stringify(s)) as GameState;
    const job = reloaded.studies.find((j) => j.status === "studying")!;
    expect(job.burn).toBe(100);
    expect(job.durationMs).toBe(2_000_000);
    const before = reloaded.insight;
    advance(reloaded, NOW + 2_000_000);
    expect(job.status).toBe("complete");
    expect(reloaded.insight - before).toBe(900);
  });

  test("a pre-batch save (no burn on the record) completes at its tier burn", () => {
    const s = fixture();
    s.studies.push({ id: "std-legacy", kind: "ember", startedAt: NOW, durationMs: 40_000, status: "studying" });
    const before = s.insight;
    advance(s, NOW + 40_000);
    expect(s.insight - before).toBe(18); // T1 tier burn 2 — the study it always was
  });

  test("a legacy study under a risen tier completes at THAT tier's burn", () => {
    const s = fixture((x) => setLabTier(x, 3));
    s.studies.push({ id: "std-legacy", kind: "ember", startedAt: NOW, durationMs: 40_000, status: "studying" });
    const before = s.insight;
    advance(s, NOW + 40_000);
    expect(s.insight - before).toBe(54); // tier burn 6 → 18 × 3
  });
});

describe("chipset studies are untouched", () => {
  test("a batch passed for a chipset is ignored — no burn recorded, nothing deducted", () => {
    const s = fixture((x) => { x.resources.chipsets = 1; });
    const res = beginStudy(s, "chipset", NOW, 100);
    expect(res.ok).toBe(true);
    const job = s.studies.find((j) => j.status === "studying")!;
    expect(job.kind).toBe("chipset");
    expect(job.burn).toBeUndefined();
    expect(job.durationMs).toBe(studyDurationMs(s, "chipset"));
    expect(s.resources.embers).toBe(200);
    expect(s.resources.chipsets).toBe(1);
  });
});

describe("the Lab surface carries the batch (source lock)", () => {
  const play = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../routes/play.tsx"), "utf-8");

  test("the picker, the ledger lines and the batch begin are on the Ember card", () => {
    expect(play.includes("play.lab.batchTitle")).toBe(true);
    expect(play.includes("play.lab.batchBase")).toBe(true);
    expect(play.includes("play.lab.batchMax")).toBe(true);
    expect(play.includes('onStudy("ember", batch)')).toBe(true);
    expect(play.includes("engineHelpers.studySecsForBurn(state, batch)")).toBe(true);
    expect(play.includes("engineHelpers.studyYieldForBurn(state, batch)")).toBe(true);
  });

  test("the bench row names the batch it is burning", () => {
    expect(play.includes("play.lab.studyingEmbersBatch")).toBe(true);
    expect(play.includes("job.burn")).toBe(true);
  });
});
