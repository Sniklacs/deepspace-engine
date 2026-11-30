import { describe, expect, test } from "bun:test";
import {
  CLOUD_PASS_S,
  continueDescent,
  DESCENT_MIN_S,
  DOOR_SCALE_FOOT,
  DOOR_SCALE_SHIP,
  doorScaleFor,
  FOOT_MODE,
  LOW_ORBIT_SCALE,
  startDescent,
  stepDescent,
  type DescentDestination,
  type DescentState,
} from "./descent";
import type { CameraPose } from "./camera-flights";

const DEST: DescentDestination = {
  id: "battle-7",
  kind: "battle",
  lat: 12,
  lon: 40,
  mode: FOOT_MODE,
};
const DEST_POSE = { spin: 320, tilt: 12 }; // focusViewTarget(12, 40)
const ORBIT: CameraPose = { spin: 24, tilt: 14, scale: 1 };

/** Step a descent at 60 Hz until it rests (or maxSteps); returns the log. */
function runToRest(state: DescentState, maxSteps = 60 * 30): { state: DescentState; stages: string[] } {
  const stages: string[] = [state.stage];
  let s = state;
  for (let i = 0; i < maxSteps; i++) {
    const step = stepDescent(s, 1 / 60);
    s = step.state;
    if (step.stageChanged) stages.push(s.stage);
    if (step.atLowOrbit || step.atDoor) break;
  }
  return { state: s, stages };
}

describe("startDescent — stage entry", () => {
  test("from orbit the fall starts at cruise, centered on the destination", () => {
    const s = startDescent(ORBIT, DEST_POSE, DEST);
    expect(s.stage).toBe("cruise");
    expect(s.to.spin).toBe(DEST_POSE.spin);
    expect(s.to.scale).toBe(6); // rises only to the descent gate — no deeper
    expect(s.destination).toBe(DEST);
  });

  test("starting at or below low orbit skips cruise — a settle, never a teleport", () => {
    const deep: CameraPose = { spin: 300, tilt: 5, scale: 12 };
    const s = startDescent(deep, DEST_POSE, DEST);
    expect(s.stage).toBe("descent");
    expect(s.to.scale).toBe(LOW_ORBIT_SCALE);
    expect(s.from).toEqual(deep);
  });
});

describe("the staged fall — order, pacing, rest", () => {
  test("cruise → descent → low-orbit, and there it RESTS", () => {
    const { state, stages } = runToRest(startDescent(ORBIT, DEST_POSE, DEST));
    expect(stages).toEqual(["cruise", "descent", "low-orbit"]);
    expect(state.stage).toBe("low-orbit");
    // The vantage holds its pose forever — dwell is a state, not a pass-through.
    let s = state;
    for (let i = 0; i < 600; i++) {
      const step = stepDescent(s, 1 / 60);
      s = step.state;
      expect(step.pose.scale).toBe(LOW_ORBIT_SCALE);
      expect(step.pose.spin).toBe(DEST_POSE.spin);
      expect(step.atLowOrbit).toBe(true);
    }
  });

  test("two speeds: the descent leg is deliberately slower than the cruise over its ground", () => {
    const s = startDescent(ORBIT, DEST_POSE, DEST);
    const cruise = s.durationS;
    const { state } = runToRest({ ...s, stage: "cruise", elapsedS: s.durationS });
    // runToRest already walked to low-orbit; re-derive the descent duration
    // from a fresh fall: step once past cruise and read the new stage.
    let cur = startDescent(ORBIT, DEST_POSE, DEST);
    let descentDuration = 0;
    for (let i = 0; i < 600; i++) {
      const step = stepDescent(cur, 1 / 60);
      cur = step.state;
      if (step.stageChanged && cur.stage === "descent") {
        descentDuration = cur.durationS;
        break;
      }
    }
    expect(descentDuration).toBeGreaterThanOrEqual(DESCENT_MIN_S);
    // The descent covers ~0.58 octaves (6→9); the cruise covers a 296°
    // swing + 2.6 octaves — yet the descent still takes comparable-or-longer
    // time per its ground: its per-octave pace is the slow one.
    const cruiseOctaves = Math.log2(6 / 1);
    const descentOctaves = Math.log2(9 / 6);
    expect(descentDuration / descentOctaves).toBeGreaterThan(cruise / cruiseOctaves);
    expect(state.stage).toBe("low-orbit");
  });

  test("the fall is unbroken: scale never jumps and never reverses mid-fall", () => {
    let s = startDescent(ORBIT, DEST_POSE, DEST);
    let lastScale = ORBIT.scale;
    for (let i = 0; i < 60 * 20; i++) {
      const step = stepDescent(s, 1 / 60);
      s = step.state;
      expect(step.pose.scale).toBeGreaterThanOrEqual(lastScale - 1e-9);
      expect(Math.abs(step.pose.scale - lastScale)).toBeLessThan(1.5);
      lastScale = step.pose.scale;
      if (step.atLowOrbit) break;
    }
    expect(lastScale).toBeCloseTo(LOW_ORBIT_SCALE, 9);
  });
});

describe("continueDescent — the player's choice, and the door", () => {
  test("only low-orbit can continue; the cloud-pass ends AT the door", () => {
    const cruising = startDescent(ORBIT, DEST_POSE, DEST);
    expect(continueDescent(cruising)).toBe(cruising); // no-op mid-cruise

    const { state: atVantage } = runToRest(cruising);
    const pass = continueDescent(atVantage);
    expect(pass.stage).toBe("cloud-pass");
    expect(pass.durationS).toBe(CLOUD_PASS_S);
    expect(pass.to.scale).toBe(DOOR_SCALE_FOOT);

    const { state: atDoor, stages } = runToRest(pass);
    expect(stages).toEqual(["cloud-pass", "door"]);
    expect(atDoor.stage).toBe("door");
    // The door pose: over the target, at the ground framing.
    const step = stepDescent(atDoor, 1 / 60);
    expect(step.atDoor).toBe(true);
    expect(step.pose).toEqual({ spin: DEST_POSE.spin, tilt: DEST_POSE.tilt, scale: DOOR_SCALE_FOOT });
  });

  test("in a ship the door framing is wider — and the mode rides the state", () => {
    const shipDest: DescentDestination = {
      id: "site-3",
      kind: "site",
      lat: 12,
      lon: 40,
      mode: { kind: "ship", shipId: "ship-9" },
    };
    expect(doorScaleFor(shipDest.mode)).toBe(DOOR_SCALE_SHIP);
    expect(doorScaleFor(FOOT_MODE)).toBe(DOOR_SCALE_FOOT);
    const { state: atVantage } = runToRest(startDescent(ORBIT, DEST_POSE, shipDest));
    const pass = continueDescent(atVantage);
    expect(pass.to.scale).toBe(DOOR_SCALE_SHIP);
    expect(pass.destination.mode).toEqual({ kind: "ship", shipId: "ship-9" });
    expect(pass.destination.id).toBe("site-3");
  });
});
