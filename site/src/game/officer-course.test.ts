// officer-course.test.ts — THE COURSE-KEEPER'S PINS (Nov 22 2026).
//
// The officer's queue is only as good as its paths: the chain to a
// goal must walk the game's REAL prerequisite graph (no skipped
// gates), the ledger must derive its statuses from the colony's
// truth, and the engine's driver must work the queue in order —
// starting the next step when a step lands, waiting honestly when
// the bench or the codices say no.

import { describe, expect, test } from "bun:test";
import {
  clearOfficerCourse,
  courseLedger,
  courseNextStep,
  dropOfficerCourseStep,
  researchChainTo,
  setOfficerCourse,
  techPrereq,
} from "./officer-course";
import { driveOfficerCourse, newGame } from "./engine";
import type { GameState } from "./types";

function colony(patch: Partial<GameState> = {}): GameState {
  const s = newGame("Course Test", "watchers", 1_000);
  Object.assign(s, patch);
  return s;
}

describe("the prerequisite graph is the game's own", () => {
  test("domain lines run by index", () => {
    expect(techPrereq("w1")).toBeNull();
    expect(techPrereq("w2")).toBe("w1");
    expect(techPrereq("w4")).toBe("w3");
    expect(techPrereq("a3")).toBe("a2");
  });

  test("the Armory families hang off the hub", () => {
    expect(techPrereq("armory_hub")).toBeNull();
    expect(techPrereq("armory_assault")).toBe("armory_hub");
    expect(techPrereq("plasma_refinement")).toBe("armory_hub");
  });

  test("ladders run in order", () => {
    expect(techPrereq("gravimetric_1")).toBeNull();
    expect(techPrereq("gravimetric_3")).toBe("gravimetric_2");
  });

  test("the chain to a goal holds every gate, minus what is held", () => {
    const s = colony({ techsResearched: ["w1"] });
    expect(researchChainTo(s, "w3")).toEqual(["w2", "w3"]);
    expect(researchChainTo(s, "w1")).toEqual([]); // already held
    expect(researchChainTo(colony(), "gravimetric_3")).toEqual([
      "gravimetric_1",
      "gravimetric_2",
      "gravimetric_3",
    ]);
    expect(researchChainTo(colony(), "armory_siege")).toEqual(["armory_hub", "armory_siege"]);
  });
});

describe("the ledger derives from the colony's truth", () => {
  test("statuses read DONE / RUNNING / NEXT / WAITING", () => {
    const s = colony({ techsResearched: ["w1"] });
    setOfficerCourse(s, "w4", 2_000);
    s.researchJobs = [
      { id: "j1", techId: "w2", leaderId: "x", startedAt: 1, durationMs: 1_000, status: "researching" },
    ];
    const ledger = courseLedger(s);
    expect(ledger.map((r) => `${r.techId}:${r.status}`)).toEqual([
      "w2:running",
      "w3:next",
      "w4:waiting",
    ]);
    expect(courseNextStep(s)).toBe("w3");
  });

  test("drop a step; dropping the goal ends the course; clear empties it", () => {
    const s = colony();
    setOfficerCourse(s, "w3", 2_000);
    dropOfficerCourseStep(s, "w2");
    expect(s.officerCourse?.steps).toEqual(["w1", "w3"]);
    dropOfficerCourseStep(s, "w3");
    expect(s.officerCourse).toBeNull();
    setOfficerCourse(s, "w2", 3_000);
    clearOfficerCourse(s);
    expect(s.officerCourse).toBeNull();
  });
});

describe("the driver works the queue in order", () => {
  test("an idle bench starts the next step with a free leader", () => {
    const s = colony({ codices: 100 });
    setOfficerCourse(s, "w2", 2_000);
    driveOfficerCourse(s, 5_000);
    expect(s.researchJobs.some((j) => j.techId === "w1" && j.status === "researching")).toBe(true);
    expect(s.officerCourse?.waitingReason).toBeUndefined();
  });

  test("a busy bench waits — the course does not double-book", () => {
    const s = colony({ codices: 100 });
    setOfficerCourse(s, "w2", 2_000);
    s.researchJobs = [
      { id: "jx", techId: "a1", leaderId: "busy", startedAt: 1, durationMs: 999_999, status: "researching" },
    ];
    driveOfficerCourse(s, 5_000);
    expect(s.researchJobs.filter((j) => j.status === "researching").length).toBe(1);
  });

  test("short codices: the engine's own refusal becomes the waiting reason", () => {
    const s = colony({ codices: 0 });
    setOfficerCourse(s, "w1", 2_000);
    driveOfficerCourse(s, 5_000);
    expect(s.researchJobs.length).toBe(0);
    expect(s.officerCourse?.waitingReason ?? "").toContain("Codices");
  });
});
