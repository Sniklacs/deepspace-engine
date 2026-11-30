// sheet-mobility.test.ts — MOVABLE WINDOWS for sheets & pop-ups
// (owner 2026-10-24). These pin the promises that make a dragged sheet
// safe on a damaged phone: the grab strip can never leave the screen,
// the panel can never be dragged off and lost, position + minimized
// state are remembered per sheet for the session, and the old
// swipe-down-to-close survives as a downward fling past the clamp.
import { describe, expect, test, beforeEach } from "bun:test";
import {
  beginSheetDrag,
  clampSheetOffset,
  endSheetDrag,
  getSheetMobility,
  moveSheetDrag,
  resetSheetMobility,
  setSheetMinimized,
  setSheetOffset,
  SHEET_DOWN_MAX_PX,
  SHEET_FLING_CLOSE_PX,
  SHEET_KEEP_PX,
  SHEET_KEEP_X_PX,
  type PanelRect,
} from "./sheet-mobility";

// A phone viewport and a tall bottom sheet at home (top at 15% height).
const VP_W = 390;
const VP_H = 844;
const HOME: PanelRect = { left: 0, top: 127, width: 390, height: 717 };
const GRAB_H = 104;

beforeEach(() => {
  resetSheetMobility();
});

describe("clampSheetOffset", () => {
  test("a small move passes through untouched", () => {
    expect(clampSheetOffset({ dx: 10, dy: -40 }, HOME, VP_W, VP_H, GRAB_H)).toEqual({ dx: 10, dy: -40 });
  });

  test("dragging UP stops with SHEET_KEEP_PX of the grab strip still on screen", () => {
    const off = clampSheetOffset({ dx: 0, dy: -5000 }, HOME, VP_W, VP_H, GRAB_H);
    // panel top lands at -(grabH - KEEP): the strip's bottom KEEP px show.
    expect(HOME.top + off.dy).toBe(-(GRAB_H - SHEET_KEEP_PX));
  });

  test("dragging DOWN stops at home + SHEET_DOWN_MAX_PX", () => {
    const off = clampSheetOffset({ dx: 0, dy: 5000 }, HOME, VP_W, VP_H, GRAB_H);
    expect(off.dy).toBe(SHEET_DOWN_MAX_PX);
  });

  test("the downward cap never lets the grab strip sink past the viewport floor either", () => {
    // A short sheet near the bottom of a short viewport: whichever cap
    // is tighter wins — the strip keeps SHEET_KEEP_PX visible.
    const short: PanelRect = { left: 0, top: 700, width: 390, height: 100 };
    const off = clampSheetOffset({ dx: 0, dy: 5000 }, short, VP_W, VP_H, GRAB_H);
    expect(short.top + off.dy <= VP_H - SHEET_KEEP_PX).toBe(true);
  });

  test("dragging SIDEWAYS keeps SHEET_KEEP_X_PX of the panel on screen", () => {
    const left = clampSheetOffset({ dx: -5000, dy: 0 }, HOME, VP_W, VP_H, GRAB_H);
    expect(HOME.left + left.dx).toBe(-(HOME.width - SHEET_KEEP_X_PX));
    const right = clampSheetOffset({ dx: 5000, dy: 0 }, HOME, VP_W, VP_H, GRAB_H);
    expect(HOME.left + right.dx).toBe(VP_W - SHEET_KEEP_X_PX);
  });

  test("a grab strip shorter than the keep still cannot leave by the top", () => {
    const off = clampSheetOffset({ dx: 0, dy: -5000 }, HOME, VP_W, VP_H, 20);
    expect(HOME.top + off.dy).toBe(0);
  });
});

describe("sheet mobility store", () => {
  test("defaults: home position, not minimized", () => {
    expect(getSheetMobility("material-sheet")).toEqual({ dx: 0, dy: 0, minimized: false });
  });

  test("offset and minimized are remembered per key", () => {
    setSheetOffset("a", { dx: 12, dy: -90 });
    setSheetMinimized("a", true);
    setSheetOffset("b", { dx: -30, dy: 0 });
    expect(getSheetMobility("a")).toEqual({ dx: 12, dy: -90, minimized: true });
    expect(getSheetMobility("b")).toEqual({ dx: -30, dy: 0, minimized: false });
    expect(getSheetMobility("c")).toEqual({ dx: 0, dy: 0, minimized: false });
  });

  test("reset forgets one key, or all of them", () => {
    setSheetOffset("a", { dx: 5, dy: 5 });
    setSheetOffset("b", { dx: 6, dy: 6 });
    resetSheetMobility("a");
    expect(getSheetMobility("a")).toEqual({ dx: 0, dy: 0, minimized: false });
    expect(getSheetMobility("b")).toEqual({ dx: 6, dy: 6, minimized: false });
    resetSheetMobility();
    expect(getSheetMobility("b")).toEqual({ dx: 0, dy: 0, minimized: false });
  });
});

describe("drag sessions", () => {
  const rectNow = (off: { dx: number; dy: number }): PanelRect => ({
    left: HOME.left + off.dx,
    top: HOME.top + off.dy,
    width: HOME.width,
    height: HOME.height,
  });

  test("a drag applies the pointer delta, clamped", () => {
    const drag = beginSheetDrag(1, 100, 300, { dx: 0, dy: 0 }, rectNow({ dx: 0, dy: 0 }), GRAB_H);
    const off = moveSheetDrag(drag, 100, 200, VP_W, VP_H); // pulled up 100
    expect(off).toEqual({ dx: 0, dy: -100 });
    expect(endSheetDrag(drag).flingClose).toBe(false);
  });

  test("a drag resumes from the remembered offset, not from home", () => {
    const drag = beginSheetDrag(1, 100, 300, { dx: 0, dy: -60 }, rectNow({ dx: 0, dy: -60 }), GRAB_H);
    const off = moveSheetDrag(drag, 100, 260, VP_W, VP_H); // 40 more up
    expect(off.dy).toBe(-100);
  });

  test("a tap is not a drag and never fling-closes", () => {
    const drag = beginSheetDrag(1, 100, 300, { dx: 0, dy: 0 }, rectNow({ dx: 0, dy: 0 }), GRAB_H);
    moveSheetDrag(drag, 101, 302, VP_W, VP_H);
    expect(drag.moved).toBe(false);
    expect(endSheetDrag(drag).flingClose).toBe(false);
  });

  test("pulling down to the cap rests there; beyond the fling margin closes", () => {
    const drag = beginSheetDrag(1, 100, 300, { dx: 0, dy: 0 }, rectNow({ dx: 0, dy: 0 }), GRAB_H);
    // exactly at the cap: rests, no overshoot
    let off = moveSheetDrag(drag, 100, 300 + SHEET_DOWN_MAX_PX, VP_W, VP_H);
    expect(off.dy).toBe(SHEET_DOWN_MAX_PX);
    expect(drag.overDown).toBe(0);
    expect(endSheetDrag(drag).flingClose).toBe(false);
    // cap + fling margin + a hair: the release is a swipe-close
    off = moveSheetDrag(drag, 100, 300 + SHEET_DOWN_MAX_PX + SHEET_FLING_CLOSE_PX + 10, VP_W, VP_H);
    expect(off.dy).toBe(SHEET_DOWN_MAX_PX);
    expect(drag.overDown).toBe(SHEET_FLING_CLOSE_PX + 10);
    expect(endSheetDrag(drag).flingClose).toBe(true);
  });
});
