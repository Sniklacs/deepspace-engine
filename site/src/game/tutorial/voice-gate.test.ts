// voice-gate.test.ts — THE TUTORIAL VOICE GATE (owner 2026-11-11):
// the comms lesson's configuration exercise is the ONE place Skip does
// not forgive — the battle act cannot be finished past comms until the
// player has enrolled a command in his own voice and tested it
// (voiceConfigured). Everything else about the tutorial's
// skip-forgiveness stays untouched.
// Run: bun test site/src/game/tutorial/voice-gate.test.ts

import { describe, expect, test } from "bun:test";
import {
  completeConfigureStep,
  currentStep,
  decodeProgress,
  encodeProgress,
  freshProgress,
  markVoiceConfigured,
  newRun,
  voiceGateBlocksSkip,
  voiceGateResumePoint,
  type TutProgress,
} from "./framework";
import { BATTLE_ACT, TUT_ACTS } from "./acts";

const commsIdx = BATTLE_ACT.lessons.findIndex((l) => l.id === "comms");
const comms = BATTLE_ACT.lessons[commsIdx]!;
const cfgIdx = comms.steps.findIndex((s) => s.done.kind === "configure");

describe("the comms lesson carries the gate", () => {
  test("the configure exercise stands after the channel read, before the live order", () => {
    const ids = comms.steps.map((s) => s.id);
    expect(cfgIdx).toBeGreaterThan(ids.indexOf("the-channel"));
    expect(cfgIdx).toBeLessThan(ids.indexOf("your-first-order"));
    expect(comms.steps[cfgIdx]!.id).toBe("configure-your-voice");
    expect(comms.steps[cfgIdx - 1]!.done).toEqual({ kind: "demo", demo: "commands-config" });
    expect(comms.steps[ids.indexOf("your-first-order")]!.done.kind).toBe("event");
  });
});

describe("voiceConfigured", () => {
  test("fresh progress carries it false; the flag round-trips through decode", () => {
    expect(freshProgress().voiceConfigured).toBe(false);
    const marked = markVoiceConfigured(freshProgress());
    expect(marked.voiceConfigured).toBe(true);
    expect(decodeProgress(encodeProgress(marked)).voiceConfigured).toBe(true);
    expect(decodeProgress("{}").voiceConfigured).toBe(false);
    expect(decodeProgress("garbage").voiceConfigured).toBe(false);
  });
});

describe("the gate blocks skipping the comms lesson — and only there", () => {
  test("standing on comms without the flag — blocked", () => {
    const run = newRun(BATTLE_ACT.id, commsIdx, 0);
    expect(voiceGateBlocksSkip(freshProgress(), TUT_ACTS, run)).toBe(true);
  });

  test("with the flag standing — free", () => {
    const p: TutProgress = markVoiceConfigured(freshProgress());
    expect(voiceGateBlocksSkip(p, TUT_ACTS, newRun(BATTLE_ACT.id, commsIdx, 0))).toBe(false);
  });

  test("other lessons and other acts — never blocked", () => {
    const p = freshProgress();
    expect(voiceGateBlocksSkip(p, TUT_ACTS, newRun(BATTLE_ACT.id, 0, 0))).toBe(false);
    expect(voiceGateBlocksSkip(p, TUT_ACTS, newRun(BATTLE_ACT.id, commsIdx + 1, 0))).toBe(false);
    const other = TUT_ACTS.find((a) => a.id !== BATTLE_ACT.id)!;
    expect(voiceGateBlocksSkip(p, TUT_ACTS, newRun(other.id, 0, 0))).toBe(false);
  });

  test("the resume point is the comms lesson's configure step itself", () => {
    const pt = voiceGateResumePoint(BATTLE_ACT);
    expect(pt).not.toBeNull();
    expect(pt!.lesson).toBe(commsIdx);
    expect(pt!.step).toBe(cfgIdx);
  });
});

describe("completeConfigureStep", () => {
  test("advances ONLY a configure step", () => {
    const run = newRun(BATTLE_ACT.id, commsIdx, cfgIdx);
    expect(currentStep(TUT_ACTS, run)?.id).toBe("configure-your-voice");
    const next = completeConfigureStep(run, TUT_ACTS);
    expect(next.step).toBe(cfgIdx + 1);
    expect(currentStep(TUT_ACTS, next)?.id).toBe("your-first-order");
    // A read step refuses to move through this door.
    const read = newRun(BATTLE_ACT.id, commsIdx, 0);
    expect(completeConfigureStep(read, TUT_ACTS)).toBe(read);
  });
});
