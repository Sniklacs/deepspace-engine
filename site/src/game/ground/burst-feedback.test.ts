// burst-feedback.test.ts — the burst's voice, pinned as edges:
// every cue is edge-triggered (a state held for a hundred frames
// speaks once), the low warning fires once per descent and re-arms
// on the climb, and a dry tank is never misreported as an ease-off.
import { describe, expect, test } from "bun:test";
import {
  BURST_FEEDBACK_IDLE,
  BURST_LOW_FRACTION,
  audibleCues,
  burstLowActive,
  stepBurstFeedback,
  type BurstBodySample,
  type BurstCue,
  type BurstFeedbackState,
} from "./burst-feedback";
import { STAMINA_ENGAGE_FLOOR, stepBody, type BodyState } from "./ground-model";

/** Feed a sequence of body samples through the detector; collect every cue. */
function run(samples: BurstBodySample[]): BurstCue[] {
  let state: BurstFeedbackState = BURST_FEEDBACK_IDLE;
  const out: BurstCue[] = [];
  for (const s of samples) {
    const r = stepBurstFeedback(state, s);
    state = r.state;
    out.push(...r.cues);
  }
  return out;
}

describe("burst feedback — the edge detector (owner's ruling, Oct 27 2026; thresholds PENCIL)", () => {
  test("a body with no pool has no voice", () => {
    expect(run([{ bursting: true }, { bursting: false }])).toEqual([]);
    expect(burstLowActive({})).toBe(false);
  });

  test("engage speaks once, on the edge — holding the burn is silent", () => {
    const cues = run([
      { bursting: false, stamina: 1 },
      { bursting: true, stamina: 0.95 },
      { bursting: true, stamina: 0.9 },
      { bursting: true, stamina: 0.85 },
    ]);
    expect(cues).toEqual(["engage"]);
  });

  test("the low warning fires once per descent into the last stretch", () => {
    const cues = run([
      { bursting: true, stamina: 0.6 },
      { bursting: true, stamina: BURST_LOW_FRACTION + 0.05 },
      { bursting: true, stamina: BURST_LOW_FRACTION - 0.05 },
      { bursting: true, stamina: 0.1 },
      { bursting: true, stamina: 0.02 },
    ]);
    expect(cues).toEqual(["engage", "low"]);
  });

  test("the warning re-arms on the climb: a second descent warns again", () => {
    const cues = run([
      { bursting: true, stamina: 0.6 },
      { bursting: true, stamina: 0.2 }, // first descent → low
      { bursting: true, stamina: 0.55 }, // latched and standing: the pool refills past the line
      { bursting: true, stamina: 0.2 }, // second descent → low again
    ]);
    expect(cues).toEqual(["engage", "low", "low"]);
  });

  test("no low warning outside a burn — the cue is for the man spending the tank", () => {
    const cues = run([
      { bursting: false, stamina: 0.9 },
      { bursting: false, stamina: 0.2 },
      { bursting: false, stamina: 0.05 },
    ]);
    expect(cues).toEqual([]);
  });

  test("an engage at the very floor owes both words in one breath: engage, then low", () => {
    const cues = run([
      { bursting: false, stamina: STAMINA_ENGAGE_FLOOR },
      { bursting: true, stamina: STAMINA_ENGAGE_FLOOR },
    ]);
    expect(cues).toEqual(["engage", "low"]);
  });

  test("the endings have different words: eased off is disengage, run dry is dry", () => {
    expect(
      run([
        { bursting: true, stamina: 0.6 },
        { bursting: false, stamina: 0.55 },
      ]),
    ).toEqual(["engage", "disengage"]);
    expect(
      run([
        { bursting: true, stamina: 0.1 },
        { bursting: false, stamina: 0 },
      ]),
    ).toEqual(["engage", "low", "dry"]);
  });

  test("the low STATE is a pool state: it reads low off the burn too, and clears past the line", () => {
    expect(burstLowActive({ stamina: BURST_LOW_FRACTION })).toBe(true);
    expect(burstLowActive({ stamina: 0 })).toBe(true);
    expect(burstLowActive({ stamina: BURST_LOW_FRACTION + 0.01 })).toBe(false);
    expect(burstLowActive({ stamina: 1 })).toBe(false);
  });

  test("the Settings gate silences the audible cues and nothing else", () => {
    const cues: BurstCue[] = ["engage", "low"];
    expect(audibleCues(cues, true)).toEqual(["engage", "low"]);
    expect(audibleCues(cues, false)).toEqual([]);
    // the gate returns a copy — the detector's own list is untouched
    expect(cues).toEqual(["engage", "low"]);
  });

  test("end to end over the real model: a full burn speaks engage → low → dry, in order", () => {
    // Drive an actual hero dry on the latch and listen to the whole burn.
    let body: BodyState = { x: 0, z: 0, vx: 0, vz: 0, stamina: 1 };
    let state: BurstFeedbackState = BURST_FEEDBACK_IDLE;
    const heard: BurstCue[] = [];
    for (let i = 0; i < 60 * 20 && (body.stamina ?? 0) > 0; i++) {
      body = stepBody(body, { fwd: 1, strafe: 0, burst: true }, 0, 1 / 60, []);
      const r = stepBurstFeedback(state, body);
      state = r.state;
      heard.push(...r.cues);
    }
    // one more sample settles the ending (the dry edge lands on the
    // step the model reports the latch dead)
    body = stepBody(body, { fwd: 1, strafe: 0, burst: true }, 0, 1 / 60, []);
    const last = stepBurstFeedback(state, body);
    heard.push(...last.cues);
    expect(heard).toEqual(["engage", "low", "dry"]);
  });
});
