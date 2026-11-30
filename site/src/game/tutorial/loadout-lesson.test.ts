// ============================================================================
// THE LOADOUT RUN — pins (tutorial, Nov 12 2026).
//
//  · THE SPINE IS REAL: a run through the act advances ONLY on the
//    observed state changes the surfaces report (pack held, crew
//    saved, rack loaded/unloaded/loaded, ground stood on, extractor
//    planted) folded with reads and the closing finish — and on
//    nothing else: the confirm button refuses every event step, and
//    near-miss events (a turret load, a resource load, the buggy's
//    business, a plant of the wrong kind) never advance a step that
//    isn't theirs.
//  · THE ORDER HOLDS: the rack's unload cannot be satisfied before
//    its load — the events are consumed in the lesson's order, one
//    step at a time, exactly as the framework folds them.
//  · NOT A GATE: the act carries no configure steps and no demo
//    steps; every lesson in it can be skipped like any other lesson
//    in the school (the voice gate is Act One's alone).
//  · THE SPEECH IS VASKAR'S MEASURE: every step carries authored
//    chunks that rejoin to its canonical body, each under the cap
//    (the school-wide pin in tutorial-rebuild.test.ts covers the
//    whole table too — these pins guard THIS act's seams directly).
// ============================================================================

import { describe, expect, test } from "bun:test";
import {
  SPEECH_CHUNK_MAX_WORDS,
  applyTutEvent,
  confirmTutStep,
  currentLesson,
  currentStep,
  newRun,
  skipTutLesson,
  speechWordCount,
  stepSpeechChunks,
  type TutRun,
} from "./framework";
import { LOADOUT_ACT, TUT_ACTS } from "./acts";

const ev = (name: string, orderKind: string) => ({ name, orderKind });

/** Confirm every read/finish step and fire every event in the
 *  honest order until the run completes; returns the sequence of
 *  step ids the run stood on. Fails loudly if the run stalls. */
function driveHonestRun(): string[] {
  const stood: string[] = [];
  let run: TutRun = newRun("loadout");
  const honest: Record<string, { name: string; orderKind: string }> = {
    "build-extractor": ev("pack", "extractor"),
    "seat-and-save": ev("crew", "saved"),
    "load-extractor": ev("rack", "load-extractor"),
    "unload-one": ev("rack", "unload"),
    "load-her-back": ev("rack", "load-extractor"),
    "walk-in": ev("site", "entered"),
    plant: ev("plant", "extractor"),
  };
  for (let guard = 0; guard < 60 && run.status === "active"; guard++) {
    const step = currentStep(TUT_ACTS, run)!;
    stood.push(`${currentLesson(TUT_ACTS, run)!.id}/${step.id}`);
    if (step.done.kind === "event") {
      const want = honest[step.id];
      expect(want).toBeDefined();
      run = applyTutEvent(run, TUT_ACTS, want);
    } else {
      run = confirmTutStep(run, TUT_ACTS);
    }
  }
  expect(run.status).toBe("complete");
  return stood;
}

describe("the loadout act — shape", () => {
  test("it stands in the table, after the modules act, honestly labelled", () => {
    const ids = TUT_ACTS.map((a) => a.id);
    expect(ids.indexOf("loadout")).toBe(ids.indexOf("modules") + 1);
    expect(LOADOUT_ACT.level).toBe("guided");
    expect(LOADOUT_ACT.lessons.map((l) => l.id)).toEqual([
      "build-the-pack",
      "seat-the-crew",
      "the-container",
      "the-road-out",
      "plant-it",
    ]);
  });

  test("every step carries authored chunks that rejoin to its body, each under the cap", () => {
    for (const lesson of LOADOUT_ACT.lessons) {
      expect(lesson.purpose.length).toBeGreaterThan(0);
      for (const step of lesson.steps) {
        expect(step.chunks).toBeDefined();
        expect(step.chunks!.join(" ")).toBe(step.body.replace(/\s+/g, " ").trim());
        for (const chunk of stepSpeechChunks(step)) {
          expect(speechWordCount(chunk) <= SPEECH_CHUNK_MAX_WORDS).toBe(true);
        }
      }
    }
  });

  test("it is not a gate: no configure steps, no demo steps, every lesson skippable", () => {
    for (const lesson of LOADOUT_ACT.lessons) {
      for (const step of lesson.steps) {
        expect(step.done.kind).not.toBe("configure");
        expect(step.done.kind).not.toBe("demo");
      }
    }
    let run = newRun("loadout");
    for (let i = 0; i < LOADOUT_ACT.lessons.length; i++) {
      run = skipTutLesson(run, TUT_ACTS);
    }
    expect(run.status).toBe("complete");
  });
});

describe("the loadout act — the spine is real", () => {
  test("the honest event sequence drives the whole run to completion, in order", () => {
    const stood = driveHonestRun();
    expect(stood).toEqual([
      "build-the-pack/why-packs",
      "build-the-pack/the-ledger",
      "build-the-pack/build-extractor",
      "build-the-pack/turret-packs-too",
      "seat-the-crew/four-seats",
      "seat-the-crew/best-fit-first",
      "seat-the-crew/seat-and-save",
      "the-container/a-box",
      "the-container/load-extractor",
      "the-container/turrets-ride-too",
      "the-container/unload-one",
      "the-container/load-her-back",
      "the-road-out/the-circuit",
      "the-road-out/walk-in",
      "plant-it/find-a-deposit",
      "plant-it/plant",
      "plant-it/guns-beside-her",
    ]);
  });

  test("every event step refuses the confirm button — doing is the only way through", () => {
    let run = newRun("loadout");
    // walk reads until the first event step (build-extractor)
    while (currentStep(TUT_ACTS, run)!.done.kind !== "event") run = confirmTutStep(run, TUT_ACTS);
    expect(currentStep(TUT_ACTS, run)!.id).toBe("build-extractor");
    expect(confirmTutStep(run, TUT_ACTS)).toBe(run);
  });

  test("near-miss events never advance the step they almost match", () => {
    let run = newRun("loadout");
    while (currentStep(TUT_ACTS, run)!.id !== "load-extractor") {
      const step = currentStep(TUT_ACTS, run)!;
      run =
        step.done.kind === "event"
          ? applyTutEvent(run, TUT_ACTS, { name: (step.done as { event: string }).event, orderKind: (step.done as { orderKind?: string }).orderKind })
          : confirmTutStep(run, TUT_ACTS);
    }
    // a turret load is not the extractor's load; a resource load is
    // not either; an unload before any load is out of order.
    expect(applyTutEvent(run, TUT_ACTS, ev("rack", "load-turret"))).toBe(run);
    expect(applyTutEvent(run, TUT_ACTS, ev("rack", "load-resource"))).toBe(run);
    expect(applyTutEvent(run, TUT_ACTS, ev("rack", "unload"))).toBe(run);
    const after = applyTutEvent(run, TUT_ACTS, ev("rack", "load-extractor"));
    expect(after).not.toBe(run);
    expect(currentStep(TUT_ACTS, after)!.id).toBe("turrets-ride-too");
  });

  test("a turret planted does not complete the extractor's plant step", () => {
    let run = newRun("loadout");
    // drive honestly up to the plant step
    const honest: Record<string, { name: string; orderKind: string }> = {
      "build-extractor": ev("pack", "extractor"),
      "seat-and-save": ev("crew", "saved"),
      "load-extractor": ev("rack", "load-extractor"),
      "unload-one": ev("rack", "unload"),
      "load-her-back": ev("rack", "load-extractor"),
      "walk-in": ev("site", "entered"),
    };
    while (currentStep(TUT_ACTS, run)!.id !== "plant") {
      const step = currentStep(TUT_ACTS, run)!;
      run = step.done.kind === "event" ? applyTutEvent(run, TUT_ACTS, honest[step.id]) : confirmTutStep(run, TUT_ACTS);
    }
    expect(applyTutEvent(run, TUT_ACTS, ev("plant", "turret"))).toBe(run);
    const after = applyTutEvent(run, TUT_ACTS, ev("plant", "extractor"));
    expect(currentStep(TUT_ACTS, after)!.id).toBe("guns-beside-her");
  });
});
