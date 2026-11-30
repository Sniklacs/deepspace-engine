// ============================================================================
// TUTORIAL REBUILD PINS (owner 2026-11-11: "Show, don't wall").
//
//  · NO WALLS: every chunk of speech the card can render — every act,
//    every step, every lesson purpose — fits the hard cap; battle acts
//    carry authored chunks that rejoin to their canonical body.
//  · THE BUTTON PAGES, THE HAND DOES: demo steps advance only via the
//    performance (completeDemoStep); events never advance them, and a
//    demonstration order (kind "demo") is invisible to the observer and
//    can never wake the guided drill.
//  · COMMS IS REAL: the comms lesson's do-step is the parser's own typed
//    order event, and the whole lesson drives to completion on honest
//    simulated seam traffic. The sayable chunks are the COMMS_VOCAB
//    list itself — the owner's breakdown folds in by editing that list.
// ============================================================================

import { describe, expect, test } from "bun:test";
import {
  SPEECH_CHUNK_MAX_WORDS,
  applyTutEvent,
  completeConfigureStep,
  completeDemoStep,
  confirmTutStep,
  currentStep,
  lessonPurposeChunks,
  newRun,
  speechWordCount,
  splitSpeech,
  stepSpeechChunks,
  type TutEvent,
} from "./framework";
import { BATTLE_ACT, BATTLE_MASTERY_ACT, COMMS_UNSAYABLE, COMMS_VOCAB, TUT_ACTS } from "./acts";
import { eventsFromSceneSnapshots } from "./battle-observer";
import { isWakeOrder, sceneUISnapshot, type SceneUIState } from "../war/battle-scene-ui-store";

describe("chunked speech — no act can wall-text again", () => {
  test("every rendered chunk in EVERY act fits the cap", () => {
    for (const act of TUT_ACTS) {
      for (const lesson of act.lessons) {
        for (const chunk of lessonPurposeChunks(lesson)) {
          expect(speechWordCount(chunk) <= SPEECH_CHUNK_MAX_WORDS).toBe(true);
        }
        for (const step of lesson.steps) {
          const chunks = stepSpeechChunks(step);
          expect(chunks.length).toBeGreaterThan(0);
          for (const chunk of chunks) {
            expect(speechWordCount(chunk) <= SPEECH_CHUNK_MAX_WORDS).toBe(true);
          }
        }
      }
    }
  });

  test("battle acts carry authored chunks that rejoin to the canonical body", () => {
    for (const act of [BATTLE_ACT, BATTLE_MASTERY_ACT]) {
      for (const lesson of act.lessons) {
        for (const step of lesson.steps) {
          if (step.id === "five-voices" || step.chunks) {
            expect(step.chunks!.join(" ")).toBe(step.body.replace(/\s+/g, " ").trim());
          }
        }
      }
    }
    // the wall that started it all: five-voices now pages in five chunks
    const five = BATTLE_MASTERY_ACT.lessons
      .flatMap((l) => l.steps)
      .find((s) => s.id === "five-voices")!;
    expect(stepSpeechChunks(five).length >= 4).toBe(true);
  });

  test("splitSpeech is deterministic, capped, and lossless", () => {
    const wall =
      "One very long sentence, with clauses in it; and more clauses after that — plus a tail that keeps going and going until it passes the cap by a wide margin indeed. A second sentence follows it here.";
    const a = splitSpeech(wall);
    const b = splitSpeech(wall);
    expect(a).toEqual(b);
    expect(a.join(" ")).toBe(wall);
    for (const chunk of a) expect(speechWordCount(chunk) <= SPEECH_CHUNK_MAX_WORDS).toBe(true);
    expect(splitSpeech("")).toEqual([]);
    expect(splitSpeech("Short.")).toEqual(["Short."]);
  });
});

describe("demonstration steps — the performance advances, nothing else does", () => {
  test("a demo step refuses confirm AND events; completeDemoStep advances it", () => {
    let run = newRun("battle");
    run = confirmTutStep(run, TUT_ACTS); // five-jobs (read)
    const demoStep = currentStep(TUT_ACTS, run);
    expect(demoStep?.id).toBe("demo-squads");
    expect(demoStep?.done.kind).toBe("demo");
    // the button refuses
    expect(confirmTutStep(run, TUT_ACTS)).toBe(run);
    // a real window event — the very event the NEXT step wants — must not
    // leak backwards into the demo step
    expect(applyTutEvent(run, TUT_ACTS, { name: "window", orderKind: "battle-squads" })).toBe(run);
    // the performance completes it
    const after = completeDemoStep(run, TUT_ACTS);
    expect([after.lesson, after.step]).toEqual([0, 2]);
    // and completeDemoStep refuses a non-demo step
    expect(completeDemoStep(after, TUT_ACTS)).toBe(after);
  });

  test("every demo step stands immediately before its matching player step", () => {
    const pairs: [string, string][] = [
      ["demo-squads", "open-squads"],
      ["demo-move", "move-main"],
      ["demo-forces", "focus-one"],
      ["demo-open-comms", "open-comms-yours"],
      ["demo-controls", "summon-your-desk"],
    ];
    const allSteps = [...BATTLE_ACT.lessons, ...BATTLE_MASTERY_ACT.lessons].flatMap((l) => l.steps);
    for (const [demoId, playerId] of pairs) {
      const di = allSteps.findIndex((s) => s.id === demoId);
      const pi = allSteps.findIndex((s) => s.id === playerId);
      expect(di >= 0).toBe(true);
      expect(pi).toBe(di + 1);
    }
  });
});

describe("the demo seam — a demonstration is not an order", () => {
  test("the observer reports NOTHING for a kind-'demo' log entry", () => {
    const prev: SceneUIState = sceneUISnapshot();
    const next: SceneUIState = {
      ...prev,
      squads: [{ id: "A0", name: "Squad 1", alive: 14, total: 14 }],
      orderLog: [
        { id: 42, squadName: "Squad 1", dest: "north", verdict: "accepted", kind: "demo" },
      ],
    };
    expect(eventsFromSceneSnapshots(prev, next)).toEqual([]);
  });

  test("a demo verdict never wakes the guided drill", () => {
    expect(isWakeOrder({ verdict: "accepted", kind: "demo" })).toBe(false);
    expect(isWakeOrder({ verdict: "accepted", kind: "order" })).toBe(true);
    expect(isWakeOrder({ verdict: "accepted", kind: "comms" })).toBe(false);
  });

  test("opening the comms panel is observed as comms-open", () => {
    const prev: SceneUIState = { ...sceneUISnapshot(), commsStashed: true };
    const next: SceneUIState = { ...prev, commsStashed: false };
    expect(eventsFromSceneSnapshots(prev, next)).toEqual([{ name: "comms-open" }]);
  });
});

describe("the comms lesson — built from the parser's truth", () => {
  test("the sayable chunks ARE the COMMS_VOCAB list, one chunk per family", () => {
    const lesson = BATTLE_ACT.lessons.find((l) => l.id === "comms")!;
    const sayable = lesson.steps.find((s) => s.id === "the-sayable")!;
    expect(sayable.chunks).toHaveLength(COMMS_VOCAB.length);
    COMMS_VOCAB.forEach((family, i) => {
      expect(sayable.chunks![i]).toContain(family.label);
      for (const ex of family.examples) expect(sayable.chunks![i]).toContain(ex);
    });
    const unsayable = lesson.steps.find((s) => s.id === "the-unsayable")!;
    expect(unsayable.chunks).toEqual([...COMMS_UNSAYABLE]);
  });

  test("the lesson stands between commitment and the free field", () => {
    const ids = BATTLE_ACT.lessons.map((l) => l.id);
    expect(ids.indexOf("comms")).toBe(ids.indexOf("commitment") + 1);
    expect(ids.indexOf("free-rein")).toBe(ids.indexOf("comms") + 1);
  });

  test("the do-step is a real typed order (kind 'order'), and the lesson completes end to end", () => {
    const commsIdx = BATTLE_ACT.lessons.findIndex((l) => l.id === "comms");
    let run = newRun("battle");
    run = { ...run, lesson: commsIdx, step: 0 };
    const stepIds: string[] = [];
    for (let guard = 0; guard < 20 && run.lesson === commsIdx; guard++) {
      const s = currentStep(TUT_ACTS, run)!;
      stepIds.push(s.id);
      if (s.done.kind === "read") run = confirmTutStep(run, TUT_ACTS);
      else if (s.done.kind === "demo") run = completeDemoStep(run, TUT_ACTS);
      else if (s.done.kind === "event" && s.done.event === "comms-open") {
        run = applyTutEvent(run, TUT_ACTS, { name: "comms-open" });
      } else if (s.done.kind === "configure") {
        // the gate (owner 2026-11-11): the player enrolls a command in
        // his own voice and its Test-it match lands — the host folds it
        run = completeConfigureStep(run, TUT_ACTS);
      } else if (s.done.kind === "event" && s.done.event === "order") {
        // the honest traffic a typed "Squad 1 hold" produces: the scene
        // log files it kind "order", the observer names it so. A step
        // that waits for one specific order (the spoken charge) is fed
        // that order's own logged destination, as the observer carries it.
        const ev: TutEvent = { name: "order", orderKind: "order", vector: "MAIN" };
        if (s.done.dest !== undefined) ev.dest = s.done.dest;
        run = applyTutEvent(run, TUT_ACTS, ev);
      } else throw new Error(`unhandled step ${s.id}`);
    }
    expect(stepIds).toEqual([
      "what-comms-is",
      "audio-wakes",
      "demo-open-comms",
      "open-comms-yours",
      "tutor-order",
      "the-sayable",
      "the-unsayable",
      "the-channel",
      "your-own-words",
      "demo-commands-config",
      "configure-your-voice",
      "your-first-order",
      "speak-charge",
    ]);
    expect(run.lesson).toBe(commsIdx + 1);
  });
});
