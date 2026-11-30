// LAB PROGRESS BARS (owner, 2026-10-17: "I still need progress bars in the
// lab please").
//
// The audit behind this file: the 2026-10-16 Lab build shipped a real bar
// for RESEARCH jobs only (ResearchProgress, Research tab). In the Deploy
// view — the Lab's landing view — an ember/chipset study carried a h-1.5
// hairline with a countdown and no percent, a scout probe in flight
// carried countdown TEXT only, and a program deploy (hours long, on
// state.programDeploy) rendered NOTHING in the Lab at all: its only bar
// lived on the Cradle overview. These tests pin the fix: one shared bar
// (components/ProgressBar.tsx, h-2.5, role=progressbar), fills computed
// from the records' own timestamps by the ONE computations in
// client-utils, percent + time left beside every bar, and no bar anywhere
// when nothing is running.
// Run: bun test site/src/game/lab-progress.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beginStudy, newGame } from "./engine";
import { deployProgress, researchProgress } from "./client-utils";
import { engineHelpers } from "./client-utils";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), "utf-8");

function fixture(mutate?: (s: GameState) => void): GameState {
  const s = newGame("Lab Progress Test", "watchers", NOW);
  if (mutate) mutate(s);
  return s;
}

describe("deploy progress — the computation the Lab's deploy bar draws", () => {
  const job = { startedAt: 1_000, durationMs: 10_000 };

  test("start, middle, end — percent floors and remaining clamps at zero", () => {
    expect(deployProgress(job, 1_000)).toEqual({ pct: 0, remainingMs: 10_000 });
    expect(deployProgress(job, 6_000)).toEqual({ pct: 50, remainingMs: 5_000 });
    expect(deployProgress(job, 11_000)).toEqual({ pct: 100, remainingMs: 0 });
    expect(deployProgress(job, 99_000)).toEqual({ pct: 100, remainingMs: 0 });
  });

  test("time tokens pull the finish forward — the engine's effective finish", () => {
    // 2s of tokens on a 10s job: it lands at 9s, so at 5s four seconds
    // remain and the bar reads 60% of the full duration (the Cradle
    // TimerRow's arithmetic — Lab and Cradle must never disagree).
    const tokened = { startedAt: 1_000, durationMs: 10_000, timeTokenMs: 2_000 };
    expect(deployProgress(tokened, 5_000)).toEqual({ pct: 60, remainingMs: 4_000 });
    expect(deployProgress(tokened, 9_000)).toEqual({ pct: 100, remainingMs: 0 });
  });

  test("a clock reading before the start never shows negative progress", () => {
    expect(deployProgress(job, 500).pct).toBe(0);
  });

  test("a zero-duration deploy reads complete, never NaN", () => {
    const p = deployProgress({ startedAt: 1_000, durationMs: 0 }, 1_000);
    expect(p.pct).toBe(100);
    expect(Number.isFinite(p.pct)).toBe(true);
  });

  test("an engine fixture: a running programDeploy fills from its own record", () => {
    const s = fixture((st) => {
      st.programDeploy = { domain: "agriculture", startedAt: NOW, durationMs: 4 * 3_600_000 };
    });
    const p = engineHelpers.deployProgress(s.programDeploy!, NOW + 3_600_000);
    expect(p).toEqual({ pct: 25, remainingMs: 3 * 3_600_000 });
  });
});

describe("study + probe fills — the same ONE computation, fixture timestamps", () => {
  test("a study begun in the engine fills to the minute at half-time", () => {
    const s = fixture((st) => {
      st.resources.embers = 10;
    });
    const res = beginStudy(s, "ember", NOW);
    expect(res.ok).toBe(true);
    const job = engineHelpers.studying(res.state)[0];
    expect(job != null).toBe(true);
    const mid = researchProgress(job, NOW + job.durationMs / 2);
    expect(mid.pct).toBe(50);
    expect(mid.remainingMs).toBe(job.durationMs / 2);
    expect(researchProgress(job, NOW + job.durationMs).pct).toBe(100);
  });

  test("a probe in flight fills from launchedAt → returnsAt", () => {
    const launchedAt = NOW;
    const returnsAt = NOW + 30_000; // SCOUT_DURATION_MS
    const p = researchProgress({ startedAt: launchedAt, durationMs: returnsAt - launchedAt }, NOW + 15_000);
    expect(p).toEqual({ pct: 50, remainingMs: 15_000 });
  });
});

describe("nothing running — no bar (the gates the surfaces read)", () => {
  test("a fresh colony has no deploy and no study in flight", () => {
    const s = fixture();
    expect(s.programDeploy ?? null).toBeNull();
    expect(engineHelpers.studying(s)).toEqual([]);
  });
});

describe("the surfaces — one shared bar, everywhere the Lab runs a timer", () => {
  const bar = read("../components/ProgressBar.tsx");
  const play = read("../routes/play.tsx");
  const views = read("../components/ResearchViews.tsx");

  test("the shared bar is the h-2.5 track with an honest, clamped fill", () => {
    expect(bar.includes("h-2.5")).toBe(true);
    expect(bar.includes('role="progressbar"')).toBe(true);
    expect(bar.includes("Math.min(100, Math.max(0, pct))")).toBe(true);
    expect(bar.includes("h-1.5 rounded")).toBe(false);
  });

  test("the Lab's deploy section renders the deploy bar, gated on the job", () => {
    expect(play.includes('data-testid="lab-deploy-progress"')).toBe(true);
    expect(play.includes("{state.programDeploy && (")).toBe(true);
    // the running domain's own card carries it too, and its button says so
    expect(play.includes("deployingHere && (")).toBe(true);
    expect(play.includes('t("formations.deploying", "Deploying…")')).toBe(true);
    // while one program runs, no Deploy button eats a tap the engine refuses
    // — the button is disabled on deployBusy alone. A merely unaffordable
    // deploy is tappable since Oct 20 2026 (THE BUTTON IS ALWAYS THERE):
    // it explains the shortfall in one line instead of sitting dead.
    expect(play.includes("disabled={deployBusy}")).toBe(true);
  });

  test("the study rows draw the shared bar with a percent — the hairline is gone", () => {
    expect(play.includes('data-testid="lab-study-progress"')).toBe(true);
    expect(play.includes("function StudyProgress(")).toBe(true);
    expect(play.includes('<div className="mt-1 h-1.5 rounded bg-white/10"><div className="h-1.5 rounded bg-ember"')).toBe(false);
  });

  test("research keeps its bar, now on the shared track", () => {
    expect(views.includes('data-testid="research-progress"')).toBe(true);
    expect(views.includes("<ProgressBar pct={pct} barClass={barClass} />")).toBe(true);
  });

  test("a probe in flight draws a bar, not just a countdown", () => {
    expect(views.includes('data-testid="probe-progress"')).toBe(true);
    expect(views.includes("function ProbeProgress(")).toBe(true);
    expect(views.includes("{!ready && <ProbeProgress launchedAt={p.launchedAt} returnsAt={p.returnsAt} now={now} />}" )).toBe(true);
  });

  test("every timed Lab block ticks on the shared 1-second clock", () => {
    expect(bar.includes("export function useSecondTick(")).toBe(true);
    expect(play.includes("useSecondTick(now)")).toBe(true);
    expect(views.includes("useSecondTick(now)")).toBe(true);
  });
});
