import { describe, expect, test } from "bun:test";
import {
  OVERLAND_BACK_M,
  OVERLAND_HEIGHT_M,
  OVERLAND_PITCH_BASE,
  OVERLAND_PITCH_MAX,
  OVERLAND_PITCH_MIN,
  overlandCamera,
  type Pose,
} from "./ground-model";

// THE OVERLAND STAND (owner, Nov 26 2026): the survey vantage is a
// pure camera over the hero's own stand — these pins hold its shape:
// risen, pulled back along his facing, pitched down over his land,
// his yaw untouched, his look pitch sweeping only the survey band.

const pose = (over: Partial<Pose> = {}): Pose => ({ x: 10, z: 20, yaw: 0, pitch: 0, ...over });

describe("overlandCamera — the survey vantage", () => {
  test("stands at the overland height, hero-relative", () => {
    const cam = overlandCamera(pose());
    expect(cam.height).toBe(OVERLAND_HEIGHT_M);
  });

  test("pulls back along his facing (yaw 0 faces +z, so the stand sits at -z of him)", () => {
    const cam = overlandCamera(pose());
    expect(cam.x).toBe(10);
    expect(cam.z).toBe(20 - OVERLAND_BACK_M);
  });

  test("the back-pull follows his yaw (yaw π faces -z, the stand sits at +z of him)", () => {
    const cam = overlandCamera(pose({ yaw: Math.PI }));
    expect(cam.x).toBeCloseTo(10, 9);
    expect(cam.z).toBeCloseTo(20 + OVERLAND_BACK_M, 9);
  });

  test("his yaw IS the survey — it passes through untouched", () => {
    expect(overlandCamera(pose({ yaw: 2.3 })).yaw).toBe(2.3);
    expect(overlandCamera(pose({ yaw: -1.1 })).yaw).toBe(-1.1);
  });

  test("a level look reads the band's heart", () => {
    expect(overlandCamera(pose({ pitch: 0 })).pitch).toBe(OVERLAND_PITCH_BASE);
  });

  test("the read never leaves the survey band, however hard he looks", () => {
    for (const p of [-9, -1.4, -0.3, 0.3, 1.4, 9]) {
      const pitch = overlandCamera(pose({ pitch: p })).pitch;
      expect(pitch >= OVERLAND_PITCH_MIN).toBe(true);
      expect(pitch <= OVERLAND_PITCH_MAX).toBe(true);
    }
  });

  test("looking up shallows the read to the band's top; looking down steepens it to the floor", () => {
    expect(overlandCamera(pose({ pitch: 9 })).pitch).toBe(OVERLAND_PITCH_MAX);
    expect(overlandCamera(pose({ pitch: -9 })).pitch).toBe(OVERLAND_PITCH_MIN);
  });

  test("the band only ever reads DOWN — an overland stand never reads sky", () => {
    expect(OVERLAND_PITCH_MAX).toBeLessThan(0);
    expect(OVERLAND_PITCH_MIN).toBeLessThan(OVERLAND_PITCH_BASE);
    expect(OVERLAND_PITCH_BASE).toBeLessThan(OVERLAND_PITCH_MAX);
  });
});
