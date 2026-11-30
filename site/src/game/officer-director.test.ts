// officer-director.test.ts — THE OFFICER'S JUDGMENT, PINNED
// (Nov 22 2026). His suggestions are paths grounded in what the
// player actually holds: a suggestion that names a resource he
// doesn't have, or skips a gate, is a defect — these pins hold the
// director to the colony's real state, and the reports to the real
// transitions between two reads of it.

import { describe, expect, test } from "bun:test";
import { completionReports, officerSuggestion, provenDestinations, reportDestination } from "./officer-director";
import { setOfficerCourse } from "./officer-course";
import { newGame } from "./engine";
import type { GameState } from "./types";

function colony(patch: Partial<GameState> = {}): GameState {
  const s = newGame("Director Test", "watchers", 1_000);
  Object.assign(s, patch);
  return s;
}

describe("one suggestion, grounded, through the gates", () => {
  test("an idle bench with codices draws the research path — head step first, goal named", () => {
    const s = colony({ codices: 50 });
    const sug = officerSuggestion(s);
    expect(sug != null).toBe(true);
    expect(sug?.goDest).toBe("lab");
    expect(!!sug?.courseGoalTechId).toBe(true);
    // The path is real: the why-chain starts at an unresearched head.
    expect(sug?.why ?? "").not.toContain("undefined");
  });

  test("short on codices, the suggestion names the gate instead of faking the step", () => {
    const s = colony({ codices: 0 });
    const sug = officerSuggestion(s);
    expect(sug?.key).toContain("research-gated");
    expect(sug?.courseGoalTechId).toBeUndefined();
    expect(sug?.line).toContain("codices");
  });

  test("a running bench draws no research suggestion", () => {
    const s = colony({
      codices: 50,
      researchJobs: [
        { id: "j", techId: "w1", leaderId: "x", startedAt: 1, durationMs: 999_999, status: "researching" },
      ],
    });
    const sug = officerSuggestion(s);
    expect(sug === null || !sug.key.startsWith("research")).toBe(true);
  });

  test("a laid-in course outranks fresh advice — while it runs, he is quiet", () => {
    const s = colony({ codices: 100 });
    setOfficerCourse(s, "w2", 1_500);
    s.researchJobs = [
      { id: "j", techId: "w1", leaderId: "x", startedAt: 1, durationMs: 999_999, status: "researching" },
    ];
    expect(officerSuggestion(s)).toBeNull();
  });

  test("a stalled course speaks its waiting reason, once-keyed", () => {
    const s = colony({ codices: 0 });
    setOfficerCourse(s, "w1", 1_500);
    s.officerCourse!.waitingReason = "W1 needs 4 Codices.";
    const sug = officerSuggestion(s);
    expect(sug?.key).toContain("course-stalled");
    expect(sug?.goDest).toBe("course");
  });
});

describe("completion reports read real transitions", () => {
  test("a research job landing reports its name", () => {
    const prev = colony({
      researchJobs: [
        { id: "j", techId: "w1", leaderId: "x", startedAt: 1, durationMs: 10, status: "researching" },
      ],
    });
    const next = colony({
      techsResearched: ["w1"],
      researchJobs: [
        { id: "j", techId: "w1", leaderId: "x", startedAt: 1, durationMs: 10, status: "complete" },
      ],
    });
    const reports = completionReports(prev, next);
    expect(reports.some((r) => r.lineKey === "officer.report.researchDone" && r.line.includes("Chorus-Sig Jammers"))).toBe(true);
  });

  test("a course step landing names the next step and the goal", () => {
    const prev = colony({ codices: 100, techsResearched: [] });
    setOfficerCourse(prev, "w2", 900);
    expect(prev.officerCourse?.steps).toEqual(["w1", "w2"]);
    prev.researchJobs = [
      { id: "j", techId: "w1", leaderId: "x", startedAt: 1, durationMs: 10, status: "researching" },
    ];
    const next = colony({ codices: 96, techsResearched: ["w1"] });
    next.officerCourse = prev.officerCourse; // the same record, carried across the read
    next.researchJobs = [
      { id: "j", techId: "w1", leaderId: "x", startedAt: 1, durationMs: 10, status: "complete" },
      { id: "j2", techId: "w2", leaderId: "x", startedAt: 2, durationMs: 10, status: "researching" },
    ];
    const reports = completionReports(prev, next);
    expect(reports.some((r) => r.lineKey === "officer.report.courseStep")).toBe(true);
  });

  test("no transition, no report", () => {
    const s = colony();
    expect(completionReports(s, s)).toEqual([]);
  });
});

describe("the fade — state proves what the player did solo", () => {
  test("a fresh colony proves nothing", () => {
    expect(provenDestinations(colony())).toEqual([]);
  });

  test("grant ids alone prove nothing — they were never bench work", () => {
    const s = colony({ techsResearched: ["t1_unlock", "t2_unlock", "scout_probe"] });
    expect(provenDestinations(s)).toEqual([]);
  });

  test("landed research proves the Lab; a completed study does too", () => {
    expect(provenDestinations(colony({ techsResearched: ["w1"] }))).toContain("lab");
    const s = colony();
    s.studies = [{ id: "st", kind: "ember", startedAt: 1, durationMs: 10, status: "complete" }];
    expect(provenDestinations(s)).toContain("lab");
  });

  test("a completed expedition or a worked site proves Exploration", () => {
    const s = colony({
      expeditions: [
        { id: "e1", zoneId: "z", label: "run", assignedScientists: 1, suppliesCost: 5, startedAt: 1, durationMs: 10, status: "complete" },
      ],
    });
    expect(provenDestinations(s)).toContain("expeditions");
    const w = colony();
    w.siteWorks = { "site-1": {} } as unknown as GameState["siteWorks"];
    expect(provenDestinations(w)).toContain("expeditions");
  });

  test("a pack on the bench or a forge build standing proves Production", () => {
    const s = colony();
    s.turretPacks = { packs: {}, building: [{ kind: "chaingun", readyAt: 9_999 }], fielded: [] };
    expect(provenDestinations(s)).toContain("production");
    const f = colony();
    f.armoryBuilds = { someFamily: { familyId: "someFamily" } } as unknown as GameState["armoryBuilds"];
    expect(provenDestinations(f)).toContain("production");
  });

  test("report keys map to the destination they prove — and only those", () => {
    expect(reportDestination("officer.report.researchDone")).toBe("lab");
    expect(reportDestination("officer.report.courseStep")).toBe("lab");
    expect(reportDestination("officer.report.studyDoneEmber")).toBe("lab");
    expect(reportDestination("officer.report.buildDone")).toBe("production");
    expect(reportDestination("officer.report.expeditionHome")).toBe("expeditions");
    expect(reportDestination("officer.report.tierDone")).toBeNull();
    expect(reportDestination("officer.report.carrierArrived")).toBeNull();
  });
});

describe("completion reports — the expedition leg", () => {
  test("an expedition coming home reports", () => {
    const prev = colony({
      expeditions: [
        { id: "e1", zoneId: "z", label: "Ashen Wastes run", assignedScientists: 2, suppliesCost: 5, startedAt: 1, durationMs: 10, status: "out" },
      ],
    });
    const next = colony({
      expeditions: [
        { id: "e1", zoneId: "z", label: "Ashen Wastes run", assignedScientists: 2, suppliesCost: 5, startedAt: 1, durationMs: 10, status: "complete" },
      ],
    });
    expect(completionReports(prev, next).some((r) => r.lineKey === "officer.report.expeditionHome")).toBe(true);
  });
});

describe("the bench — an idle system is a suggestion waiting (Hans, Nov 22 ~11:45)", () => {
  const RESEARCHING = [
    { id: "j", techId: "w1", leaderId: "x", startedAt: 1, durationMs: 999_999, status: "researching" },
  ] as GameState["researchJobs"];

  test("bench idle, extractor affordable, a site standing: build the pack", () => {
    const s = colony({ researchJobs: RESEARCHING });
    s.resources.supplies = 500;
    s.resources.warplate = 10;
    s.siteWorks = { "site-1": {} } as unknown as GameState["siteWorks"];
    const sug = officerSuggestion(s);
    expect(sug?.key).toBe("extractor:build");
    expect(sug?.goDest).toBe("production");
  });

  test("short on warplate with embers in hand: the Post is the better road, and he says why", () => {
    const s = colony({ researchJobs: RESEARCHING });
    s.resources.supplies = 500;
    s.resources.warplate = 0; // the pack NEEDs 3
    s.resources.embers = 100; // the shelf price of 3 warplate is ~3 embers
    const sug = officerSuggestion(s);
    expect(sug?.key).toBe("short:buy:warplate");
    expect(sug?.goDest).toBe("market");
    expect(sug?.line).toContain("NEED 3 warplate, HAVE 0, SHORT 3");
    expect(sug?.line).toContain("buying beats digging");
  });

  test("short on warplate with empty ember stores: he sends you to the ground that yields it", () => {
    const s = colony({ researchJobs: RESEARCHING });
    s.resources.supplies = 500;
    s.resources.warplate = 0;
    s.resources.embers = 0;
    const sug = officerSuggestion(s);
    expect(sug?.key).toBe("short:gather:warplate");
    expect(sug?.goDest).toBe("expeditions");
    expect(sug?.line).toContain("SHORT 3");
    expect(sug?.line).toContain("forge sites");
  });

  test("bench idle and a fieldable pack unheld: he names the build", () => {
    const s = colony({ researchJobs: RESEARCHING, techsResearched: ["defense_1"] });
    s.resources.supplies = 1_000; // the chaingun pack costs 40 supplies
    s.resources.warplate = 10; // the extractor is covered too — but no site stands, so the turret rung leads
    const sug = officerSuggestion(s);
    expect(sug?.key).toBe("pack:build:chaingun");
    expect(sug?.goDest).toBe("production");
  });

  test("a pack already on the bench: no build suggestion — the bench is not idle", () => {
    const s = colony({ researchJobs: RESEARCHING, techsResearched: ["defense_1"] });
    s.resources.supplies = 1_000;
    s.turretPacks = { packs: {}, building: [{ kind: "chaingun", readyAt: 9_999 }], fielded: [] };
    const sug = officerSuggestion(s);
    expect(sug === null || (!sug.key.startsWith("pack:build") && !sug.key.startsWith("short:"))).toBe(true);
  });
});
