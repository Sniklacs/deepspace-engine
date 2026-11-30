// STUCK TIMER AT 0 SECONDS — the legacy-shape gates (Nov 23 2026).
//
// Hans, on a REAL long-lived account (not the stocked test account), saw
// a Cradle overview row standing at 0 seconds, never settling. The
// diagnostic battery behind this file (run on wave-line 8d424ed and on
// the advance-isolation branch) convicted three gates that the
// advance-isolation sweep did NOT cover — its probe hunted throws on
// scarred records; these are the shapes it walked past:
//
//  1. UNREADABLE CLOCKS (silent skip): a study / research job /
//     expedition whose startedAt or durationMs is missing or non-finite
//     (a legacy record from an older build) can never come due — NaN
//     comparisons are false forever — so its resolver skips it on every
//     pass and the row parks for good. Discipline: an unreadable clock
//     is DUE; the record settles through its own resolver, exactly once.
//  2. NON-OBJECT EXPEDITION ENTRIES (throw, one walk deeper than the
//     sweep reached): advance-isolation guarded riteSignals and the
//     resolve loop's head, but the resolver's own removal filter (and
//     publicState behind it) still derefed the entry and died.
//     Discipline: strike non-object entries once, at the top of
//     advance, before any walk can meet them — announced in the log.
//  3. DRIFTED DEPLOY CONTAINERS (throw): a deployablePrograms stored as
//     a map instead of a list made resolveProgramDeploy's push throw,
//     killing the whole advance and parking the domain row. Discipline:
//     repair the containers, keep every readable entry, land the deploy.
//
// The throw family the sweep DID cover (null study/job/leader entries,
// unknown techId, leader without history) is pinned in
// advance-isolation.test.ts and deliberately not duplicated here.
// Run: bun test site/src/game/stuck-timer.test.ts
import { describe, expect, test } from "bun:test";
import { advance, newGame } from "./engine";
import { publicState } from "./api";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const LATER = NOW + 40 * 24 * 3600_000;

function stocked(race = "watchers"): GameState {
  const s = newGame("Stuck Timer", race as never, NOW);
  s.resources.supplies = 1_000_000;
  s.resources.embers = 100_000;
  s.resources.gas = 100_000;
  s.resources.battery = 100_000;
  s.codices = 500;
  s.insight = 100_000;
  advance(s, NOW + 60_000);
  return JSON.parse(JSON.stringify(s)) as GameState;
}

const A = (s: GameState) => s as unknown as Record<string, any>;

const dueStudy = (id: string, extra: Record<string, unknown> = {}): Record<string, any> => ({ id, kind: "ember", startedAt: NOW, durationMs: 1000, status: "studying", ...extra });
const dueJob = (id: string, techId: string, leaderId: string, extra: Record<string, unknown> = {}): Record<string, any> => ({ id, techId, leaderId, startedAt: NOW, durationMs: 1000, status: "researching", ...extra });
const dueExp = (id: string, zoneId: string, extra: Record<string, unknown> = {}): Record<string, any> => ({ id, zoneId, label: "Battery Run", assignedScientists: 1, suppliesCost: 10, startedAt: NOW, durationMs: 1000, status: "out", ...extra });

describe("unreadable clocks are due — studies", () => {
  test("control: a healthy due study settles", () => {
    const s = stocked();
    A(s).studies.push(dueStudy("s1"));
    advance(s, LATER);
    expect(A(s).studies.find((x: any) => x.id === "s1")?.status).toBe("complete");
  });

  test("a study with no durationMs settles, exactly once", () => {
    const s = stocked();
    const rec = dueStudy("s1");
    delete rec.durationMs;
    A(s).studies.push(rec);
    advance(s, LATER);
    expect(A(s).studies.find((x: any) => x.id === "s1")?.status).toBe("complete");
    const insightAfterFirst = s.insight;
    expect(insightAfterFirst).toBeGreaterThan(100_000);
    advance(s, LATER + 60_000);
    expect(s.insight).toBe(insightAfterFirst); // never pays twice
  });

  test("a study with no startedAt settles", () => {
    const s = stocked();
    const rec = dueStudy("s1");
    delete rec.startedAt;
    A(s).studies.push(rec);
    advance(s, LATER);
    expect(A(s).studies.find((x: any) => x.id === "s1")?.status).toBe("complete");
  });

  test("a study with a null durationMs (the JSON-persisted shape) settles", () => {
    const s = stocked();
    A(s).studies.push(dueStudy("s1", { durationMs: null }));
    advance(s, LATER);
    expect(A(s).studies.find((x: any) => x.id === "s1")?.status).toBe("complete");
  });

  test("a healthy NOT-due study does not settle early", () => {
    const s = stocked();
    A(s).studies.push(dueStudy("s1", { startedAt: LATER, durationMs: 3_600_000 }));
    advance(s, LATER + 60_000);
    expect(A(s).studies.find((x: any) => x.id === "s1")?.status).toBe("studying");
  });
});

describe("unreadable clocks are due — research", () => {
  test("control: a healthy due job settles and lands its tech", () => {
    const s = stocked();
    A(s).researchJobs.push(dueJob("j1", "w1", s.leaders[0].id));
    advance(s, LATER);
    expect(A(s).researchJobs.find((x: any) => x.id === "j1")?.status).toBe("complete");
    expect(s.techsResearched.filter((t) => t === "w1").length).toBe(1);
  });

  test("a job with no durationMs settles and lands its tech, exactly once", () => {
    const s = stocked();
    const rec = dueJob("j1", "w1", s.leaders[0].id);
    delete rec.durationMs;
    A(s).researchJobs.push(rec);
    advance(s, LATER);
    advance(s, LATER + 60_000);
    expect(A(s).researchJobs.find((x: any) => x.id === "j1")?.status).toBe("complete");
    expect(s.techsResearched.filter((t) => t === "w1").length).toBe(1);
  });

  test("a job with no startedAt settles", () => {
    const s = stocked();
    const rec = dueJob("j1", "w1", s.leaders[0].id);
    delete rec.startedAt;
    A(s).researchJobs.push(rec);
    advance(s, LATER);
    expect(A(s).researchJobs.find((x: any) => x.id === "j1")?.status).toBe("complete");
  });

  test("a healthy NOT-due job does not settle early", () => {
    const s = stocked();
    A(s).researchJobs.push(dueJob("j1", "w1", s.leaders[0].id, { startedAt: LATER, durationMs: 3_600_000 }));
    advance(s, LATER + 60_000);
    expect(A(s).researchJobs.find((x: any) => x.id === "j1")?.status).toBe("researching");
  });
});

describe("unreadable clocks are due — expeditions", () => {
  test("a run with no durationMs comes home, exactly once", () => {
    const s = stocked();
    const rec = dueExp("e1", "outer-ruins");
    delete rec.durationMs;
    A(s).expeditions.push(rec);
    const before = s.completedExpeditions;
    advance(s, LATER);
    expect(A(s).expeditions.some((x: any) => x && x.id === "e1" && x.status === "out")).toBe(false);
    expect(s.completedExpeditions).toBe(before + 1);
    advance(s, LATER + 60_000);
    expect(s.completedExpeditions).toBe(before + 1); // never counts twice
  });

  test("a run with no startedAt comes home", () => {
    const s = stocked();
    const rec = dueExp("e1", "outer-ruins");
    delete rec.startedAt;
    A(s).expeditions.push(rec);
    advance(s, LATER);
    expect(A(s).expeditions.some((x: any) => x && x.id === "e1" && x.status === "out")).toBe(false);
  });
});

describe("expedition hygiene — non-object entries are struck once", () => {
  test("a null entry beside a healthy due run: advance survives, the run settles, the read is clean", () => {
    const s = stocked();
    A(s).expeditions.unshift(null);
    A(s).expeditions.push(dueExp("e1", "outer-ruins"));
    advance(s, LATER);
    advance(s, LATER + 60_000);
    expect(A(s).expeditions.every((x: any) => !!x && typeof x === "object")).toBe(true);
    expect(A(s).expeditions.some((x: any) => x.id === "e1" && x.status === "out")).toBe(false);
    expect(() => publicState(JSON.parse(JSON.stringify(s)) as GameState)).not.toThrow();
  });

  test("a lone null entry is struck and the state loads clean twice", () => {
    const s = stocked();
    A(s).expeditions.unshift(null);
    advance(s, LATER);
    expect(A(s).expeditions.length).toBe(0);
    const rt = JSON.parse(JSON.stringify(s)) as GameState;
    expect(() => advance(rt, LATER + 60_000)).not.toThrow();
    expect(() => publicState(rt)).not.toThrow();
  });
});

describe("domain deploys — drifted containers are repaired, the deploy lands", () => {
  test("control: a healthy due deploy lands", () => {
    const s = stocked();
    A(s).programDeploy = { domain: "industry", startedAt: NOW, durationMs: 1000 };
    advance(s, LATER);
    expect(A(s).programDeploy).toBeNull();
    expect(A(s).deployedDomains.industry).toBe(1);
    expect(A(s).deployablePrograms).toContain("industry");
  });

  test("deployablePrograms stored as a map: the deploy lands, exactly once", () => {
    const s = stocked();
    A(s).deployablePrograms = {};
    A(s).programDeploy = { domain: "industry", startedAt: NOW, durationMs: 1000 };
    advance(s, LATER);
    expect(A(s).programDeploy).toBeNull();
    expect(A(s).deployedDomains.industry).toBe(1);
    expect(A(s).deployablePrograms).toContain("industry");
    advance(s, LATER + 60_000);
    expect(A(s).deployedDomains.industry).toBe(1); // never lands twice
  });

  test("a map-shaped deployablePrograms keeps its readable entries", () => {
    const s = stocked();
    A(s).deployablePrograms = { a: "economy" };
    A(s).programDeploy = { domain: "industry", startedAt: NOW, durationMs: 1000 };
    advance(s, LATER);
    expect(A(s).deployablePrograms).toContain("economy");
    expect(A(s).deployablePrograms).toContain("industry");
  });

  test("deployedDomains in a drifted shape: the deploy still lands", () => {
    const s = stocked();
    A(s).deployedDomains = "junk";
    A(s).programDeploy = { domain: "industry", startedAt: NOW, durationMs: 1000 };
    advance(s, LATER);
    expect(A(s).programDeploy).toBeNull();
    expect(A(s).deployedDomains.industry).toBe(1);
  });
});

describe("the whole board at once", () => {
  test("every convicted shape in one save: advance completes and every row settles", () => {
    const s = stocked();
    const st = dueStudy("s1");
    delete st.durationMs;
    A(s).studies.push(st);
    const jb = dueJob("j1", "w1", s.leaders[0].id);
    delete jb.startedAt;
    A(s).researchJobs.push(jb);
    const ex = dueExp("e1", "outer-ruins");
    delete ex.durationMs;
    A(s).expeditions.unshift(null);
    A(s).expeditions.push(ex);
    A(s).deployablePrograms = {};
    A(s).programDeploy = { domain: "industry", startedAt: NOW, durationMs: 1000 };
    advance(s, LATER);
    advance(s, LATER + 60_000);
    expect(A(s).studies.find((x: any) => x.id === "s1")?.status).toBe("complete");
    expect(A(s).researchJobs.find((x: any) => x.id === "j1")?.status).toBe("complete");
    expect(A(s).expeditions.some((x: any) => x && x.id === "e1" && x.status === "out")).toBe(false);
    expect(A(s).programDeploy).toBeNull();
    expect(() => publicState(JSON.parse(JSON.stringify(s)) as GameState)).not.toThrow();
  });
});
