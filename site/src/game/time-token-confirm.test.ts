// SPEED-UP SPEND WARNING tests (owner Oct 24 2026: "the speed-ups [must]
// have a warning button — that you're going to spend this many").
//
// Two halves:
//   · the LEDGER the confirmation quotes — previewTimeTokenCut must agree
//     EXACTLY with what applyTimeToken will do, and previewing (the cancel
//     path: look, decide no) must spend and move nothing;
//   · the WIRING — source locks on CradleOverview: a chip tap opens the
//     confirmation, and the spend door (onSpeedup) is reachable from exactly
//     one place, the confirmation's own Confirm.
//
// Run: bun test site/src/game/time-token-confirm.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyTimeToken, previewTimeTokenCut, heldTimeTokens } from "./time-tokens";
import type { GameState } from "./types";

const NOW = 1_700_000_000_000;

function stateWithJob(opts: { durationMs: number; timeTokenMs?: number; held?: Record<string, number> }): GameState {
  return {
    version: 1,
    createdAt: NOW,
    lastTick: NOW,
    researchJobs: [
      {
        id: "job-1",
        techId: "w1",
        leaderId: "leader-1",
        status: "researching",
        startedAt: NOW,
        durationMs: opts.durationMs,
        timeTokenMs: opts.timeTokenMs ?? 0,
      },
    ],
    timeTokens: { "1m": 0, "5m": 2, ...(opts.held ?? {}) },
  } as unknown as GameState;
}

describe("the confirmation's ledger (preview == the server's own math)", () => {
  test("a full token's worth is previewed when there is room", () => {
    const st = stateWithJob({ durationMs: 3_600_000 });
    const left = 3_600_000;
    expect(previewTimeTokenCut(3_600_000, 0, left, "5m")).toBe(300_000);
    const res = applyTimeToken(st, "5m", "req-full", { kind: "research", id: "job-1" }, NOW);
    expect(res.ok).toBe(true);
    expect(res.compressedMs).toBe(300_000);
    expect(heldTimeTokens(st, "5m")).toBe(1);
  });

  test("near the floor the preview shrinks to the headroom — and the spend matches it", () => {
    // base 10 min → ceiling = 10m × (1 − 0.286) = 428,400ms;
    // already compressed 400,000 → headroom 28,400 < a 5m token.
    const st = stateWithJob({ durationMs: 600_000, timeTokenMs: 400_000 });
    const left = 600_000 - 400_000;
    const preview = previewTimeTokenCut(600_000, 400_000, left, "5m");
    expect(preview).toBe(28_400);
    const res = applyTimeToken(st, "5m", "req-partial", { kind: "research", id: "job-1" }, NOW);
    expect(res.ok).toBe(true);
    expect(res.compressedMs).toBe(preview);
  });

  test("at the floor the preview is zero and the server refuses — nothing to confirm", () => {
    const st = stateWithJob({ durationMs: 600_000, timeTokenMs: 428_400 });
    expect(previewTimeTokenCut(600_000, 428_400, 171_600, "5m")).toBe(0);
    const res = applyTimeToken(st, "5m", "req-floor", { kind: "research", id: "job-1" }, NOW);
    expect(res.ok).toBe(false);
    expect(heldTimeTokens(st, "5m")).toBe(2); // refused spends nothing
  });

  test("CANCEL spends nothing: previewing is pure", () => {
    const st = stateWithJob({ durationMs: 3_600_000 });
    const before = JSON.stringify(st);
    previewTimeTokenCut(3_600_000, 0, 3_600_000, "5m");
    previewTimeTokenCut(3_600_000, 0, 3_600_000, "1m");
    expect(JSON.stringify(st)).toBe(before);
    expect(heldTimeTokens(st, "5m")).toBe(2);
  });
});

describe("the wiring (source locks on CradleOverview)", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const overview = readFileSync(join(here, "../components/CradleOverview.tsx"), "utf-8");

  test("a chip tap opens the confirmation — it does not spend", () => {
    // TOKEN LOCK composition (owner Oct 24 2026): the lock check stands
    // first in the same handler — a locked tap gets the one-line notice,
    // an unlocked tap opens the confirmation. Neither spends.
    expect(overview.includes("if (tokensLocked) setLockedNotice(true);")).toBe(true);
    expect(overview.includes("else setConfirmSize(s);")).toBe(true);
    expect(overview.includes("onSpeedup(speedup.kind, speedup.id, s)")).toBe(false);
  });

  test("the spend door fires from exactly one place: the confirmation's Confirm", () => {
    const calls = overview.split("onSpeedup(speedup.kind, speedup.id, confirmSize)").length - 1;
    expect(calls).toBe(1);
    expect(overview.includes('data-testid="speedup-confirm"')).toBe(true);
  });

  test("the confirmation's buttons meet the 44px floor", () => {
    const modal = overview.slice(overview.indexOf("function SpeedupConfirm"));
    expect(modal.includes("min-h-11")).toBe(true);
    expect(modal.split("min-h-11").length - 1 > 2).toBe(true); // ✕, Spend, Cancel
  });

  test("every speedup row family carries the ledger's holdings", () => {
    // research, armory and domain rows all pass heldCounts — no surface where
    // a token can be spent without the confirmation knowing the balance.
    expect(overview.split("heldCounts={timeTokens}").length - 1).toBe(3);
  });
});
