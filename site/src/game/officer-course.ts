// officer-course.ts — THE OFFICER'S COURSE (owner, Nov 22 2026).
//
// Hans: "He might have a research queue that he can set up and say
// okay, research [this] to get to that — here's what it is — that way
// you don't have to keep track of it. This is an in-game assistant,
// and in games this big you need one."
//
// A course is a working queue over the game's REAL prerequisite
// graph: the player picks a goal tech (or accepts the officer's
// suggested path), the officer lays in the chain — every unresearched
// prerequisite in order, then the goal — and the engine works it in
// order (the driver lives in engine.ts beside the research resolver:
// when a step lands and the bench is free, the next step starts).
//
// The record is server-true GameState (state.officerCourse): it
// survives reload like every real record. DONE / RUNNING are DERIVED
// from techsResearched / researchJobs — the record itself only holds
// the chain, the goal, and the driver's last waiting reason, so the
// ledger can never drift from the colony's truth.
//
// The officer never adds to a course silently: a course exists only
// because the player picked the goal or said yes to his suggestion.
// Dropping a step and clearing the course are the player's verbs.
//
// SEAM (named, not built): the course-keeper's shape is general —
// steps are ids into a prerequisite graph — but research is the first
// rider. Production builds ride the same law when the production
// wave lands; their graph registers here the same way.

import {
  ARMORY_TREE,
  BUNKER_TREE,
  DEFENSE_SYSTEMS_TREE,
  EXTRACTION_TREE,
  GRAVIMETRIC_TREE,
  MUSTER_TIER_TREE,
  ORBITAL_TREE,
  SPACE_TRAINING_TREE,
  SPY_TREE,
  TECH_TREE,
} from "./research";
import type { GameState } from "./types";

/** One laid-in course. Steps are tech ids, in working order. */
export interface OfficerCourse {
  /** The tech the course is FOR — named at the top of the ledger. */
  goalTechId: string;
  /** Prerequisite chain + the goal, in order. Steps the player drops
   *  are removed; researched steps stay listed (they read DONE). */
  steps: string[];
  laidAt: number;
  /** The driver's last word on why the next step is not running
   *  (the engine's own refusal, verbatim) — the ledger's WAITING
   *  line. Absent while a step runs or the course is complete. */
  waitingReason?: string;
}

/** Every research line the officer can chart, as ordered id lists.
 *  TECH_TREE is per-domain (index order); ARMORY is hub-then-siblings
 *  and handled specially below; the ladders are plain sequences. */
const LADDERS: ReadonlyArray<ReadonlyArray<{ id: string }>> = [
  MUSTER_TIER_TREE,
  DEFENSE_SYSTEMS_TREE,
  BUNKER_TREE,
  EXTRACTION_TREE,
  SPY_TREE,
  SPACE_TRAINING_TREE,
  ORBITAL_TREE,
  GRAVIMETRIC_TREE,
];

/** The prerequisite of a tech, per the game's real graph. Null when
 *  the tech stands at the head of its line (or is unknown). */
export function techPrereq(techId: string): string | null {
  const tech = TECH_TREE.find((t) => t.id === techId);
  if (tech) {
    if (tech.index === 0) return null;
    return TECH_TREE.find((t) => t.domain === tech.domain && t.index === tech.index - 1)?.id ?? null;
  }
  if (ARMORY_TREE.some((t) => t.id === techId)) {
    return techId === "armory_hub" ? null : "armory_hub";
  }
  for (const ladder of LADDERS) {
    const idx = ladder.findIndex((t) => t.id === techId);
    if (idx > 0) return ladder[idx - 1].id;
    if (idx === 0) return null;
  }
  return null;
}

/** A display name for any research id the officer can chart (plus
 *  the main tree). Falls back to the id itself — a name is dressing;
 *  the chain is the truth. */
export function techDisplayName(techId: string): string {
  for (const tree of [TECH_TREE, ARMORY_TREE, ...LADDERS]) {
    const hit = tree.find((t) => t.id === techId) as { name?: string } | undefined;
    if (hit?.name) return hit.name;
  }
  return techId;
}

/** The codices cost of a tech, where the graph knows it. */
export function techCodicesCost(techId: string): number | null {
  for (const tree of [TECH_TREE, ARMORY_TREE, ...LADDERS]) {
    const hit = tree.find((t) => t.id === techId) as { codicesCost?: number } | undefined;
    if (hit) return hit.codicesCost ?? null;
  }
  return null;
}

/**
 * The chain to a goal: every prerequisite in working order, then the
 * goal — minus what the colony already holds. Empty when the goal is
 * already researched (or unknown to the graph). This is the PATH the
 * officer lays in; the engine's own begin-verbs remain the truth —
 * if a step's real gate differs, the driver records the refusal as
 * the waiting reason instead of pretending.
 */
export function researchChainTo(state: GameState, goalTechId: string): string[] {
  if (state.techsResearched.includes(goalTechId)) return [];
  const chain: string[] = [];
  const seen = new Set<string>();
  let cursor: string | null = goalTechId;
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    chain.unshift(cursor);
    cursor = techPrereq(cursor);
  }
  // Unknown goal (not in any tree the officer charts): the chain is
  // the goal alone — beginResearch will refuse it honestly if wrong.
  return chain.filter((id) => !state.techsResearched.includes(id));
}

/** Lay in a course to a goal tech. Replaces any current course —
 *  laying a course is the player's pick, spoken aloud. Returns the
 *  course, or null when there is nothing to chart. */
export function setOfficerCourse(state: GameState, goalTechId: string, now: number): OfficerCourse | null {
  const steps = researchChainTo(state, goalTechId);
  if (steps.length === 0) return null;
  const course: OfficerCourse = { goalTechId, steps, laidAt: now };
  state.officerCourse = course;
  return course;
}

/** Drop one step from the course (the player's verb). Dropping the
 *  goal ends the course. */
export function dropOfficerCourseStep(state: GameState, techId: string): void {
  const course = state.officerCourse;
  if (!course) return;
  if (techId === course.goalTechId) {
    state.officerCourse = null;
    return;
  }
  course.steps = course.steps.filter((id) => id !== techId);
  if (course.steps.length === 0) state.officerCourse = null;
}

/** Clear the whole course (the player's verb). */
export function clearOfficerCourse(state: GameState): void {
  state.officerCourse = null;
}

export type CourseStepStatus = "done" | "running" | "next" | "waiting";

/** The ledger: each step with its derived status, in order. The
 *  first unresearched, not-running step is NEXT; the rest WAITING. */
export function courseLedger(
  state: GameState,
): Array<{ techId: string; status: CourseStepStatus }> {
  const course = state.officerCourse;
  if (!course) return [];
  const running = new Set(
    state.researchJobs.filter((j) => !!j && typeof j === "object" && j.status === "researching").map((j) => j.techId),
  );
  let nextClaimed = false;
  return course.steps.map((techId) => {
    if (state.techsResearched.includes(techId)) return { techId, status: "done" as const };
    if (running.has(techId)) return { techId, status: "running" as const };
    if (!nextClaimed) {
      nextClaimed = true;
      return { techId, status: "next" as const };
    }
    return { techId, status: "waiting" as const };
  });
}

/** The step the driver should start next (first pending), or null. */
export function courseNextStep(state: GameState): string | null {
  const ledger = courseLedger(state);
  return ledger.find((s) => s.status === "next")?.techId ?? null;
}

/** True when every step of the active course is researched. */
export function courseComplete(state: GameState): boolean {
  const course = state.officerCourse;
  if (!course) return false;
  return course.steps.every((id) => state.techsResearched.includes(id));
}
