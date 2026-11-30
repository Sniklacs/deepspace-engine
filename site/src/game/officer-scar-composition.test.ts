// OFFICER × SCAR COMPOSITION (Nov 23 2026, patch assembly).
//
// The help-guide merge put driveOfficerCourse INSIDE advance(). Its
// walks (researchJobs.some, leaders.filter, courseNextStep's filter)
// and the director's readers derefed entries directly — on a drifted
// save carrying non-object entries (the shapes advance-isolation and
// stuck-timer convicted), a colony with a course laid in would have
// frozen in advance() all over again. The driver now skips non-object
// entries like every guarded loop, and a throw from the bench's own
// verbs is caught at the driver boundary: the course waits, with the
// reason on its ledger, and the advance completes.
// Run: bun test site/src/game/officer-scar-composition.test.ts
import { describe, expect, test } from "bun:test";
import { advance, newGame } from "./engine";
import { setOfficerCourse } from "./officer-course";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const LATER = NOW + 40 * 24 * 3600_000;

function scarredCourseColony(): GameState {
  const s = newGame("Scar Course", "watchers" as never, NOW);
  s.resources.supplies = 1_000_000;
  s.resources.embers = 100_000;
  s.codices = 500;
  advance(s, NOW);
  const course = setOfficerCourse(s, "w1", NOW);
  if (!course) throw new Error("course did not lay in on a healthy colony");
  const scar = s as unknown as Record<string, unknown>;
  scar.researchJobs = [null, ...(s.researchJobs as unknown[])];
  scar.leaders = [null, ...(s.leaders as unknown[])];
  scar.studies = [null, ...(s.studies as unknown[])];
  scar.expeditions = [null, ...(s.expeditions as unknown[])];
  return JSON.parse(JSON.stringify(s)) as GameState;
}

describe("officer course × scarred saves", () => {
  test("advance completes twice with a course laid in and non-object entries in every timer array", () => {
    const s = scarredCourseColony();
    advance(s, LATER);
    advance(s, LATER + 40 * 24 * 3600_000);
    // the course record survives; if its step could not start on the
    // scarred bench, the wait is written on the ledger, not thrown.
    expect(s.officerCourse != null).toBe(true);
  });
});
