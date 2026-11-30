import { describe, expect, test } from "bun:test";
import {
  STEP_CADENCE_MAX,
  STEP_FILES,
  StepGate,
  stepCadence,
} from "./step-voice";

// THE GAIT LAW (owner, Nov 9 2026): steps judged from real speed —
// a normal walking gait at walk pace, faster in burst, silent still.

describe("stepCadence", () => {
  test("a full walk reads a normal walking gait", () => {
    // WALK_SPEED is 3.4 m/s in ground-model — a brisk real walk is
    // ~1.8 steps a second.
    expect(stepCadence(3.4)).toBeCloseTo(1.78, 1);
  });
  test("burst reads a sprint, capped", () => {
    expect(stepCadence(10)).toBe(STEP_CADENCE_MAX);
    expect(stepCadence(40)).toBe(STEP_CADENCE_MAX);
  });
  test("the run sits between walk and burst", () => {
    expect(stepCadence(7)).toBeGreaterThan(stepCadence(3.4));
    expect(stepCadence(7)).toBeLessThan(STEP_CADENCE_MAX);
  });
  test("garbage speeds read as stillness, never NaN", () => {
    expect(stepCadence(Number.NaN)).toBe(stepCadence(0));
  });
});

describe("StepGate", () => {
  const frames = (gate: StepGate, seconds: number, speed: number, dt = 1 / 60): (0 | 1)[] => {
    const out: (0 | 1)[] = [];
    for (let t = 0; t < seconds; t += dt) {
      const f = gate.advance(dt, speed);
      if (f !== null) out.push(f);
    }
    return out;
  };

  test("still feet are silent", () => {
    expect(frames(new StepGate(), 3, 0)).toEqual([]);
    expect(frames(new StepGate(), 3, 0.2)).toEqual([]);
  });

  test("a walking minute lands about a walking count, feet alternating", () => {
    const steps = frames(new StepGate(), 10, 3.4);
    expect(steps.length >= 16).toBe(true);
    expect(steps.length <= 20).toBe(true);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).not.toBe(steps[i - 1]);
  });

  test("burst lands more steps than the walk over the same time", () => {
    const walk = frames(new StepGate(), 10, 3.4).length;
    const burst = frames(new StepGate(), 10, 10).length;
    expect(burst).toBeGreaterThan(walk);
  });

  test("stopping and starting again restarts the gait cleanly", () => {
    const gate = new StepGate();
    frames(gate, 2, 3.4);
    expect(frames(gate, 2, 0)).toEqual([]);
    const again = frames(gate, 2, 3.4);
    expect(again.length >= 3).toBe(true);
  });

  test("two step files stand — one per foot", () => {
    expect(STEP_FILES).toEqual(["voice-step-a.m4a", "voice-step-b.m4a"]);
  });
});
