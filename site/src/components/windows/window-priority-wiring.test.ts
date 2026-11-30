// window-priority-wiring.test.ts — source pins for the WINDOW
// PRIORITY build (owner 2026-11-13: open windows "taking primary" —
// the player had to close a window before he could act).
//
// The behavior is proven by the driven check
// (flow-check/window-priority-drive.mjs: real rects, elementFromPoint,
// fold-on-tab-change, mid-battle windows). These pins hold the
// build's shape against quiet regressions:
//  1. play.tsx notes the shell surface (tab + ground) into the
//     window store — the fold's trigger.
//  2. The frame's default spawn is the scene-primary dock (CSS): no
//     near-full-screen phone default survives in the base rule.
//  3. The Cradle registers its float-yield surface while the Return
//     pill stands, so the Settings beat can't cover the road home.
//  4. The Battles FAB lifts on the world tab (its reserved slot
//     above the globe's zoom stack).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const has = (src: string, needle: string) => src.includes(needle);

describe("the surface ledger is noted by the one host (play.tsx)", () => {
  const play = read("../../routes/play.tsx");

  test("play.tsx derives the surface from tab + ground mode and notes it", () => {
    expect(has(play, 'from "../game/windows/window-store"')).toBe(true);
    expect(has(play, "noteShellSurface(shellSurface)")).toBe(true);
    expect(has(play, '`${tab}|${groundMode ? "ground" : "shell"}`')).toBe(true);
    expect(has(play, "subscribeGroundMode")).toBe(true);
  });
});

describe("the frame's default spawn leaves the scene alive (app.css)", () => {
  const css = read("../../styles/app.css");
  const base = css.slice(css.indexOf(".win-frame {"), css.indexOf(".win-titlebar {"));

  test("the phone default docks bottom-right at a capped width and height", () => {
    expect(has(base, "width: min(22rem, calc(100vw - 1rem))")).toBe(true);
    expect(has(base, "max-height: min(62dvh")).toBe(true);
    expect(has(base, "var(--win-top-reserve, 0px)")).toBe(true);
  });

  test("while a ground stands, frames lift above the ground's control band", () => {
    expect(has(css, '.app-shell[data-ground-mode="on"] .win-frame')).toBe(true);
    expect(has(css, "bottom: calc(env(safe-area-inset-bottom) + 11rem)")).toBe(true);
    expect(has(css, "max-height: calc(100dvh - env(safe-area-inset-bottom) - 12rem)")).toBe(true);
    // The Nov 6 flat dock (bottom: 0.5rem in ground mode) stood
    // frames across the stick's home — it must never come back.
    expect(has(css, '.app-shell[data-ground-mode="on"] .win-frame { bottom: 0.5rem; }')).toBe(false);
  });

  test("the ruled fixed heights keep their own caps (squads, vehicle-fit)", () => {
    expect(has(css, '.win-frame[data-kind="battle-squads"]')).toBe(true);
    expect(has(css, "max-height: 64vh")).toBe(true);
    expect(has(css, "max-height: 72vh")).toBe(true);
  });

  test("the wide default is narrower than the old 42rem and height-capped", () => {
    expect(has(base, "width: min(34rem, calc(100vw - 3rem))")).toBe(true);
    expect(has(base, "max-height: 72dvh")).toBe(true);
  });
});

describe("the Return pill is never covered by a standing float", () => {
  const cradle = read("../screens/CradleScreen.tsx");

  test("the Cradle registers the float-yield surface while a foreign stand's pill stands", () => {
    expect(has(cradle, "useRegisterControlSurface")).toBe(true);
    expect(has(cradle, 'doorSlotStands && foreignStand ? "cradle-return" : null')).toBe(true);
  });
});

describe("the Battles FAB keeps off the globe's zoom stack", () => {
  const shell = read("../shell/AppShell.tsx");

  test("on the world tab the FAB's band lifts by the stack's height", () => {
    expect(has(shell, 'tab === "world" ? " + 264px" : ""')).toBe(true);
    // The compact standard's pinned stack term rides unchanged
    // (compact-buttons.test.ts owns it) — the lift is an additive
    // term, never a rewrite of the stack's own pricing.
    expect(has(shell, "76px + (var(--fab-size, 2.75rem) * 2)")).toBe(true);
  });
});
