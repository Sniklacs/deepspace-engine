// Folding-panel store — the Window Law state for the lesson card and
// the comms stack (owner, Nov 2 2026). Pins: the three modes, the
// badge answered by opening, positions that survive a remount's first
// touch, and the drag clamp that keeps a panel from ever being lost.
import { describe, expect, test } from "bun:test";
import {
  clampFoldDrag,
  foldPanel,
  moveFoldPanel,
  resetFoldPanel,
  setFoldBadge,
  setFoldMode,
} from "./folding-panel-store";

describe("folding panels", () => {
  test("starts open, docked, unbadged", () => {
    resetFoldPanel("lesson");
    const p = foldPanel("lesson");
    expect(p.mode).toBe("open");
    expect(p.pos).toBeNull();
    expect(p.badge).toBe(false);
  });

  test("folds to min and closed, and reopens", () => {
    resetFoldPanel("comms");
    setFoldMode("comms", "min");
    expect(foldPanel("comms").mode).toBe("min");
    setFoldMode("comms", "closed");
    expect(foldPanel("comms").mode).toBe("closed");
    setFoldMode("comms", "open");
    expect(foldPanel("comms").mode).toBe("open");
  });

  test("opening answers the badge; folding keeps it", () => {
    resetFoldPanel("lesson");
    setFoldMode("lesson", "closed");
    setFoldBadge("lesson", true);
    expect(foldPanel("lesson").badge).toBe(true);
    setFoldMode("lesson", "min");
    expect(foldPanel("lesson").badge).toBe(true);
    setFoldMode("lesson", "open");
    expect(foldPanel("lesson").badge).toBe(false);
  });

  test("remembers a dropped position", () => {
    resetFoldPanel("lesson");
    moveFoldPanel("lesson", 120, 240, true);
    expect(foldPanel("lesson").pos).toEqual({ x: 120, y: 240 });
    moveFoldPanel("lesson", 121, 241, false);
    expect(foldPanel("lesson").pos).toEqual({ x: 121, y: 241 });
  });

  test("panels are independent", () => {
    resetFoldPanel("lesson");
    resetFoldPanel("comms");
    setFoldMode("lesson", "closed");
    expect(foldPanel("comms").mode).toBe("open");
  });
});

describe("clampFoldDrag — never lost off-screen", () => {
  test("passes through an in-bounds drop untouched", () => {
    expect(clampFoldDrag(100, 100, 200, 390, 844)).toEqual({ x: 100, y: 100 });
  });

  test("keeps a grip's width inside on the left; the right edge — and its controls — never leave", () => {
    // Panel 380 wide in a 390 field: left edge may hide all but 64px,
    // but rightward travel stops with the right edge flush (390-380).
    expect(clampFoldDrag(-999, 10, 380, 390, 844).x).toBe(-316);
    expect(clampFoldDrag(999, 10, 380, 390, 844).x).toBe(10);
  });

  test("an over-wide panel slides between its two flush ends", () => {
    // Panel 430 wide in a 390 field: from right-flush (-40) to
    // left-flush (0) — both ends reachable, neither lost.
    expect(clampFoldDrag(-999, 10, 430, 390, 844).x).toBe(-40);
    expect(clampFoldDrag(999, 10, 430, 390, 844).x).toBe(0);
    expect(clampFoldDrag(-20, 10, 430, 390, 844).x).toBe(-20);
  });

  test("keeps the header band reachable at the bottom and top", () => {
    expect(clampFoldDrag(10, -50, 380, 390, 844).y).toBe(0);
    expect(clampFoldDrag(10, 9999, 380, 390, 844).y).toBe(804);
  });
});
