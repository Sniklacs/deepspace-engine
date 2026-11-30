// float-yield — FLOATS NEVER COVER CONTROLS (owner law, Nov 2 2026).
// The registry pins: a surface's registration makes floats yield, the
// release restores them, nested surfaces refcount (the ground view
// lives INSIDE the wide view — the float must stay yielded until the
// LAST control surface leaves), and a double release never corrupts
// the count. The registration seams themselves are source-pinned (the
// house style: walkthroughs.test.ts, exit-law.test.ts) so a refactor
// that drops a registration fails here, not on the player's stick.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  controlSurfaceActiveSnapshot,
  registerControlSurface,
  resetControlSurfaces,
  subscribeControlSurfaces,
} from "./float-yield";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const has = (src: string, needle: string) => src.includes(needle);

describe("the control-surface registry", () => {
  test("no surface registered: floats may stand", () => {
    resetControlSurfaces();
    expect(controlSurfaceActiveSnapshot()).toBe(false);
  });

  test("one registration: floats yield; its release restores them", () => {
    resetControlSurfaces();
    const release = registerControlSurface("ground");
    expect(controlSurfaceActiveSnapshot()).toBe(true);
    release();
    expect(controlSurfaceActiveSnapshot()).toBe(false);
  });

  test("nested surfaces refcount — the float stays yielded until the last one leaves", () => {
    resetControlSurfaces();
    const wide = registerControlSurface("beachhead-page");
    const ground = registerControlSurface("ground");
    wide();
    expect(controlSurfaceActiveSnapshot()).toBe(true);
    ground();
    expect(controlSurfaceActiveSnapshot()).toBe(false);
  });

  test("the same surface mounted twice needs both releases", () => {
    resetControlSurfaces();
    const a = registerControlSurface("battle");
    const b = registerControlSurface("battle");
    a();
    expect(controlSurfaceActiveSnapshot()).toBe(true);
    b();
    expect(controlSurfaceActiveSnapshot()).toBe(false);
  });

  test("a double release is a no-op, never a negative count", () => {
    resetControlSurfaces();
    const release = registerControlSurface("ground");
    release();
    release();
    expect(controlSurfaceActiveSnapshot()).toBe(false);
    const again = registerControlSurface("ground");
    expect(controlSurfaceActiveSnapshot()).toBe(true);
    again();
    expect(controlSurfaceActiveSnapshot()).toBe(false);
  });

  test("subscribers hear the flip both ways", () => {
    resetControlSurfaces();
    let heard = 0;
    const off = subscribeControlSurfaces(() => {
      heard++;
    });
    const release = registerControlSurface("ground");
    expect(heard).toBe(1);
    release();
    expect(heard).toBe(2);
    off();
  });
});

describe("the registration seams (source pins)", () => {
  test("the wide view registers its page stage (ground + bunker + Defenses live inside it)", () => {
    const src = read("../../components/BeachheadView.tsx");
    expect(has(src, 'useRegisterControlSurface(variant === "page" ? "beachhead-page" : null)')).toBe(true);
  });

  test("the ground view registers itself", () => {
    const src = read("../../components/GroundView.tsx");
    expect(has(src, 'useRegisterControlSurface("ground")')).toBe(true);
  });

  test("the battle scene registers itself", () => {
    const src = read("../../components/BattleScene/BattleScene.tsx");
    expect(has(src, 'useRegisterControlSurface("battle")')).toBe(true);
  });

  test("the debrief's standing door waits while a control surface is up", () => {
    const src = read("../../components/DebriefWindow.tsx");
    expect(has(src, "useControlSurfaceActive()")).toBe(true);
    // The overlay queue (Nov 8 2026, cfed369) added the standing-walk
    // yield to the same gate — the door now waits for a control
    // surface OR a first-visit card; the surface term stands as built.
    expect(has(src, "|| surfaceActive || walk) return null;")).toBe(true);
  });
});
