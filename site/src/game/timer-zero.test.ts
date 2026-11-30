// TIMER-ZERO — the clock-skew gate (Nov 23 2026).
//
// Hans, live on the Nephilim world (build 1d41ded, PC app): countdowns
// on explorations and research — "or any of it" — all read 0 seconds,
// standing there while the rest of the game renders and plays.
//
// The shape convicted here: `advance()` carried a clock-skew gate —
// when the save's `lastTick` stands AHEAD of the server's `now` (a tick
// written by any clock ahead of the serving instance's: another world
// server, a skewed write, a restored save), advance snapped the tick,
// ran the once-only migrations, and RETURNED — before every timer
// resolver in the body. Studies, research, expeditions, deploys, ship
// and weapon builds, raids, sanctuary stays, tier builds: nothing
// settled, ever, while the rest of the advance (the ensures and
// reconciles above the gate) ran fine, so the colony looked alive and
// every countdown that came due parked at exactly 0.
//
// The amplifier: a plain state READ never persists the gate's snap
// (getState advances a fresh copy of the persisted save and throws the
// result away), so the poisoned tick met every read fresh and the
// board could never heal itself.
//
// Healthy creation was never the bug (the all-race battery is clean:
// jobs are born with real durations and count down) — the timers were
// DUE and unsettled, and the client math (startedAt + durationMs − now,
// clamped at 0) honestly rendered the freeze as "0 seconds".
//
// The discipline pinned here: settlement is bookkeeping, not accrual.
// A skewed tick clamps the ACCRUAL span (passive income, decay) to
// zero — it never gates resolution. Due timers settle on the skewed
// advance, exactly once; mid-flight timers keep counting; no passive
// income is paid for time that, on this clock, never passed.
// Run: bun test site/src/game/timer-zero.test.ts
import { describe, expect, test } from "bun:test";
import { advance, newGame } from "./engine";
import { researchProgress } from "./client-utils";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const HOUR = 3600_000;
const DUE = NOW + 2 * HOUR; // the 1h timers below are 1h past due here
const SKEW = NOW + 7 * 24 * HOUR; // lastTick a week ahead of the server

function seeded(lastTick: number, durationMs = HOUR): GameState {
  const s = newGame("Timer Zero", "nephilim" as never, NOW);
  s.resources.supplies = 1_000_000;
  s.resources.embers = 100_000;
  advance(s, NOW + 60_000);
  const A = s as unknown as Record<string, any>;
  const leaderId = (s.leaders[0] as any).id;
  A.expeditions.push({ id: "tz-exp", zoneId: "backyard", label: "Timer Run", assignedScientists: 1, suppliesCost: 10, startedAt: NOW, durationMs, status: "out" });
  A.researchJobs.push({ id: "tz-job", techId: "w1", leaderId, startedAt: NOW, durationMs, status: "researching" });
  A.studies.push({ id: "tz-study", kind: "chipset", startedAt: NOW, durationMs, status: "studying" });
  s.programDeploy = { domain: "industry", startedAt: NOW, durationMs } as GameState["programDeploy"];
  s.lastTick = lastTick;
  return JSON.parse(JSON.stringify(s)) as GameState;
}

const A = (s: GameState) => s as unknown as Record<string, any>;

describe("clock-skew gate — due timers settle on a skewed advance", () => {
  test("control: an honest tick settles every family", () => {
    const s = seeded(NOW);
    advance(s, DUE);
    expect(A(s).expeditions.some((x: any) => x.id === "tz-exp" && x.status === "out")).toBe(false);
    expect(A(s).researchJobs.find((x: any) => x.id === "tz-job")?.status).not.toBe("researching");
    expect(s.techsResearched).toContain("w1");
    expect(A(s).studies.find((x: any) => x.id === "tz-study")?.status).toBe("complete");
    expect(s.programDeploy).toBeNull();
    expect(s.deployedDomains.industry).toBe(1);
  });

  test("skewed tick: the same advance settles every family (the repro)", () => {
    const s = seeded(SKEW);
    advance(s, DUE);
    expect(A(s).expeditions.some((x: any) => x.id === "tz-exp" && x.status === "out")).toBe(false);
    expect(A(s).researchJobs.find((x: any) => x.id === "tz-job")?.status).not.toBe("researching");
    expect(s.techsResearched).toContain("w1");
    expect(A(s).studies.find((x: any) => x.id === "tz-study")?.status).toBe("complete");
    expect(s.programDeploy).toBeNull();
    expect(s.deployedDomains.industry).toBe(1);
  });

  test("skewed tick: settlement is exactly once across a second advance", () => {
    const s = seeded(SKEW);
    advance(s, DUE);
    const insight = s.insight;
    const supplies = s.resources.supplies;
    advance(s, DUE + 60_000);
    expect(s.techsResearched.filter((t) => t === "w1").length).toBe(1);
    expect(s.deployedDomains.industry).toBe(1);
    expect(s.insight).toBe(insight); // the study never pays twice
    expect(s.resources.supplies >= supplies).toBe(true); // accrual only, no re-pay (house matcher form — the guard's Matchers surface carries no toBeGreaterThanOrEqual)
  });

  test("skewed tick: a mid-flight timer keeps counting (client reads > 0)", () => {
    const s = seeded(SKEW, 3 * HOUR); // 3h timers, probed 2h in — not due
    advance(s, DUE);
    const job = A(s).researchJobs.find((x: any) => x.id === "tz-job");
    expect(job?.status).toBe("researching");
    expect(researchProgress(job, DUE).remainingMs).toBe(HOUR);
    const exp = A(s).expeditions.find((x: any) => x.id === "tz-exp");
    expect(exp?.status).toBe("out");
    expect(Math.max(0, exp.startedAt + exp.durationMs - DUE)).toBe(HOUR);
  });

  test("skewed tick: no passive income is paid for time that never passed", () => {
    const s = seeded(SKEW, 3 * HOUR); // nothing due at DUE
    const before = s.resources.supplies;
    advance(s, DUE);
    expect(s.resources.supplies).toBe(before);
  });

  test("skewed tick: the tick itself is re-snapped to the serving clock", () => {
    const s = seeded(SKEW, 3 * HOUR);
    advance(s, DUE);
    expect(s.lastTick).toBe(DUE);
  });
});
