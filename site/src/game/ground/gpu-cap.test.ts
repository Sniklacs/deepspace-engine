import { describe, expect, test } from "bun:test";
import {
  GPU_CAP_LADDER,
  GPU_FPS_FLOOR,
  gpuAutoCapNext,
} from "./gpu-cap";

describe("gpuAutoCapNext — the freeze-guard ladder", () => {
  test("the top rung is Hans's ruling cap, 1.4M", () => {
    expect(GPU_CAP_LADDER[0]).toBe(1_400_000);
  });

  test("steps down one rung at a time from the top", () => {
    expect(gpuAutoCapNext(1_400_000)).toBe(1_000_000);
    expect(gpuAutoCapNext(1_000_000)).toBe(700_000);
    expect(gpuAutoCapNext(700_000)).toBe(500_000);
    expect(gpuAutoCapNext(500_000)).toBe(350_000);
  });

  test("the floor rung is the end of the stairs", () => {
    expect(gpuAutoCapNext(350_000)).toBeNull();
    expect(gpuAutoCapNext(300_000)).toBeNull();
    expect(gpuAutoCapNext(1)).toBeNull();
  });

  test("an off-ladder cap steps to the first rung below it", () => {
    expect(gpuAutoCapNext(900_000)).toBe(700_000);
    expect(gpuAutoCapNext(1_399_999)).toBe(1_000_000);
  });

  test("the ladder is strictly descending", () => {
    for (let i = 1; i < GPU_CAP_LADDER.length; i++) {
      expect(GPU_CAP_LADDER[i]).toBeLessThan(GPU_CAP_LADDER[i - 1]);
    }
  });

  test("the fps floor is a playable rate, not a slideshow", () => {
    expect(GPU_FPS_FLOOR >= 15 && GPU_FPS_FLOOR <= 30).toBe(true);
  });
});
