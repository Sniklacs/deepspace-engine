// battle-selection-carry.test.ts — selection carries across battle
// surfaces (owner 2026-10-13, second battle-command sweep).
//
// Hans, live: "the selectables are in these controls, they don't carry
// over to the squads per se." He was right about the surfaces: the squad
// rows in the Controls window toggled the shared selection, but the
// quick-pick (the visible answer + the orders) rendered ONLY in the
// Squads window — which window exclusivity had parked in the tray. And
// at phone size the foregrounded window physically covered the HUD
// launcher strip, so the two windows couldn't even reach each other.
//
// These pins follow the exit-law.test.ts precedent (source pins for UI
// wiring that a pure-logic suite can't mount):
//  1. BattleControlsBody renders the SAME SquadQuickPick for the
//     selected squad — wherever you pick the squad, its orders show.
//  2. NO BOTTOM SWITCH CHIPS (owner, Nov 3 2026): WindowHost renders
//     NO window-switch-* chips. Parked windows fold to small buttons
//     in the stack — since Nov 12 2026 (MINUS-TO-BUTTON) that includes
//     battle kinds too, superseding the Nov 3 "rail is the only face"
//     rule; the rail tabs remain a second face for the same instances.
//     The floating LEGEND chip is off the scene; its key lives in the
//     Battle controls window. Behavior is proven by the driven check
//     (flow-check/battle-pills-check.mjs), not by these pins alone.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const has = (src: string, needle: string) => src.includes(needle);

describe("selection carries — the quick-pick lives in the Controls window too", () => {
  const src = read("BattleControlsBody.tsx");

  test("imports and renders SquadQuickPick for the selected squad", () => {
    expect(has(src, 'import { SquadQuickPick } from "../BattleScene/SquadQuickPick"')).toBe(true);
    expect(has(src, 'data-testid="controls-quickpick"')).toBe(true);
    expect(has(src, "<SquadQuickPick squad={sel} />")).toBe(true);
  });

  test("the quick-pick is driven by the shared selection, not local state", () => {
    expect(has(src, "ui.squads.find((s) => s.id === ui.selectedSquadId)")).toBe(true);
  });
});

describe("no window-switch chips — parked windows fold to buttons (WindowHost)", () => {
  const src = read("WindowHost.tsx");

  test("no window-switch chips render, for any kind", () => {
    expect(has(src, "window-switch-")).toBe(false);
    expect(has(src, "BATTLE_SWITCH_META")).toBe(false);
  });

  test("minus-to-button (Nov 12 2026): EVERY minimized window parks as a folded button, battle kinds included", () => {
    expect(has(src, "const trayMinimized = minimized;")).toBe(true);
    expect(has(src, "{trayMinimized.map((win) => (")).toBe(true);
  });

  test("minimized windows restore from their folded buttons", () => {
    expect(has(src, 'data-testid={`window-tray-${win.id}`}')).toBe(true);
    expect(has(src, "onClick={() => restoreWindow(win.id)}")).toBe(true);
  });

  test("a folded button flashes only on a real urgency signal", () => {
    expect(has(src, "const foldedUrgent = (win: WindowInstance): boolean => {")).toBe(true);
    expect(has(src, "win.kind === \"battles\") return liveFights(ctx.state) > 0;")).toBe(true);
  });
});

describe("the legend key lives in the Battle controls window, not on the scene", () => {
  const controls = read("BattleControlsBody.tsx");
  const legend = read("../BattleScene/BattleLegend.tsx");
  const scene = read("../BattleScene/BattleScene.tsx");

  test("BattleLegend exports the panel, not a floating chip", () => {
    expect(has(legend, "export function BattleLegendPanel()")).toBe(true);
    expect(has(legend, 'data-testid="battle-legend-panel"')).toBe(true);
    expect(has(legend, 'data-testid="battle-legend"')).toBe(false);
  });

  test("the Controls window renders the legend panel in a Legend section", () => {
    expect(has(controls, 'import { BattleLegendPanel } from "../BattleScene/BattleLegend"')).toBe(true);
    expect(has(controls, "<BattleLegendPanel />")).toBe(true);
    expect(has(controls, 'aria-label="Legend"')).toBe(true);
  });

  test("the scene renders no legend chip in either variant", () => {
    expect(has(scene, "<BattleLegend")).toBe(false);
    expect(has(scene, "BattleLegend")).toBe(false);
  });
});
