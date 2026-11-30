// sheet-mobility.ts — MOVABLE WINDOWS for sheets & pop-ups
// (owner 2026-10-24, an extension of the WINDOW LAW):
//
//   "everything that comes up in the window has to be movable and
//    shrinkable — I had an issue with one of them, the explanation in
//    the inventory: those pop-ups go to the bottom of my phone and my
//    phone is messed up and I can't read the bottom, so I want to be
//    able to move that window… make it movable windows so that people
//    can actually enjoy the game when they got [a damaged] phone."
//
// The EVE-style window-store windows already float (window-store.ts).
// This module is the same promise for the OTHER family — the bottom
// sheets and pop-up panels (Sheet, MaterialSheet, and kin) that were
// pinned to the bottom edge of the phone:
//
//   • MOVE — drag by the header/grab strip (pointer events, touch-first).
//     The offset is clamped so the grab strip can never leave the
//     screen: a grabbable part always remains reachable, the window
//     can never be dragged off and lost.
//   • REMEMBER — the offset (and minimized state) is held per sheet key
//     in this module, so it survives the sheet closing and reopening
//     within the session. (Session scope, deliberately: a fresh visit
//     starts sheets at their home position.)
//   • SHRINK — minimized is a per-key flag the sheet chrome renders as
//     a collapsed bar; the machinery here just holds the state.
//
// This module owns chrome state ONLY, in the window-store pattern
// (plain subscribe/getSnapshot for useSyncExternalStore). The pure
// clamp math is exported for tests.

export interface SheetOffset {
  dx: number;
  dy: number;
}

/** The panel's on-screen rectangle BEFORE this sheet's offset is applied. */
export interface PanelRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * How much of the grab strip must stay inside the viewport, in px. The
 * strip is the lifeline: whatever else slides off-screen, this much of
 * the surface the player grabs is always there to grab back.
 */
export const SHEET_KEEP_PX = 48;

/** How much of the panel must stay inside the viewport horizontally. */
export const SHEET_KEEP_X_PX = 64;

/**
 * Dragging DOWN past the clamped resting place by more than this turns
 * the release into a fling-close — the sheets' old swipe-down-to-close
 * gesture survives inside the move gesture.
 */
export const SHEET_FLING_CLOSE_PX = 80;

/**
 * How far a sheet's top may travel BELOW its home position, in px.
 * Sinking further has no reading value (the home position is already
 * the low one); past this the pull becomes overshoot toward the
 * fling-close instead of travel.
 */
export const SHEET_DOWN_MAX_PX = 160;

function clampNum(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Clamp a wanted offset (px from the panel's home position) so the
 * panel stays reachable:
 *   • vertically, the grab strip (the panel's top `grabH` px) keeps at
 *     least SHEET_KEEP_PX inside the viewport — at the top edge AND at
 *     the bottom edge — and the top never travels more than `downMax`
 *     below its home position;
 *   • horizontally, at least SHEET_KEEP_X_PX of the panel stays inside.
 * `rect` is the panel's rect WITHOUT the offset applied (its home
 * position, offset by the offset already in effect — callers pass the
 * measured rect minus the current offset).
 */
export function clampSheetOffset(
  want: SheetOffset,
  rect: PanelRect,
  vpW: number,
  vpH: number,
  grabH: number,
  downMax: number = SHEET_DOWN_MAX_PX,
): SheetOffset {
  const grab = Math.max(grabH, SHEET_KEEP_PX);
  const left = rect.left + want.dx;
  const top = rect.top + want.dy;
  const clampedLeft = clampNum(left, -(rect.width - SHEET_KEEP_X_PX), vpW - SHEET_KEEP_X_PX);
  const clampedTop = clampNum(top, -(grab - SHEET_KEEP_PX), Math.min(vpH - SHEET_KEEP_PX, rect.top + downMax));
  return {
    dx: Math.round(clampedLeft - rect.left),
    dy: Math.round(clampedTop - rect.top),
  };
}

// ---- the session store -------------------------------------------------

export interface SheetMobility {
  dx: number;
  dy: number;
  minimized: boolean;
}

export const SHEET_MOBILITY_DEFAULT: SheetMobility = { dx: 0, dy: 0, minimized: false };

let records: ReadonlyMap<string, SheetMobility> = new Map();
const listeners = new Set<() => void>();

function emitSheetMobility(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

export function subscribeSheetMobility(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The whole record map — a stable snapshot between changes. */
export function sheetMobilitySnapshot(): ReadonlyMap<string, SheetMobility> {
  return records;
}

const SERVER_RECORDS: ReadonlyMap<string, SheetMobility> = new Map();
export function sheetMobilityServerSnapshot(): ReadonlyMap<string, SheetMobility> {
  return SERVER_RECORDS;
}

/** One sheet's chrome state (the shared default when untouched). */
export function getSheetMobility(key: string): SheetMobility {
  return records.get(key) ?? SHEET_MOBILITY_DEFAULT;
}

function writeSheetMobility(key: string, next: SheetMobility): void {
  const prev = getSheetMobility(key);
  if (prev.dx === next.dx && prev.dy === next.dy && prev.minimized === next.minimized) return;
  const copy = new Map(records);
  copy.set(key, next);
  records = copy;
  emitSheetMobility();
}

/** Move a sheet (its offset from home). Clamping is the caller's job —
 *  the drag session below applies clampSheetOffset before writing. */
export function setSheetOffset(key: string, offset: SheetOffset): void {
  const prev = getSheetMobility(key);
  writeSheetMobility(key, { ...prev, dx: offset.dx, dy: offset.dy });
}

/** Park or restore a sheet's collapsed bar. */
export function setSheetMinimized(key: string, minimized: boolean): void {
  const prev = getSheetMobility(key);
  writeSheetMobility(key, { ...prev, minimized });
}

/** Forget one sheet's placement (back to home, un-minimized). */
export function resetSheetMobility(key?: string): void {
  if (key === undefined) {
    if (records.size === 0) return;
    records = new Map();
  } else {
    if (!records.has(key)) return;
    const copy = new Map(records);
    copy.delete(key);
    records = copy;
  }
  emitSheetMobility();
}

// ---- drag sessions (framework-free pointer math) -----------------------

export interface SheetDrag {
  pointerId: number;
  startX: number;
  startY: number;
  /** the offset in effect when the drag began */
  base: SheetOffset;
  /** the panel's home rect (measured rect minus the base offset) */
  origin: PanelRect;
  /** height of this surface's grab strip, for the clamp */
  grabH: number;
  /** how far below home the top may travel, for the clamp */
  downMax: number;
  /** true once the pointer moved far enough to count as a drag */
  moved: boolean;
  /** latest clamped offset */
  offset: SheetOffset;
  /**
   * How far (px) the latest raw downward pull overshoots the clamped
   * resting place. On release, > SHEET_FLING_CLOSE_PX is a fling-close.
   */
  overDown: number;
}

/**
 * Begin a drag. `rectNow` is the panel's measured rect WITH the current
 * offset applied (getBoundingClientRect during a transform) — the
 * origin is derived from it.
 */
export function beginSheetDrag(
  pointerId: number,
  clientX: number,
  clientY: number,
  current: SheetOffset,
  rectNow: PanelRect,
  grabH: number,
  downMax: number = SHEET_DOWN_MAX_PX,
): SheetDrag {
  return {
    pointerId,
    startX: clientX,
    startY: clientY,
    base: { ...current },
    origin: {
      left: rectNow.left - current.dx,
      top: rectNow.top - current.dy,
      width: rectNow.width,
      height: rectNow.height,
    },
    grabH,
    downMax,
    moved: false,
    offset: { ...current },
    overDown: 0,
  };
}

/** Advance a drag; returns the clamped offset to apply live. */
export function moveSheetDrag(
  drag: SheetDrag,
  clientX: number,
  clientY: number,
  vpW: number,
  vpH: number,
): SheetOffset {
  const raw: SheetOffset = {
    dx: drag.base.dx + (clientX - drag.startX),
    dy: drag.base.dy + (clientY - drag.startY),
  };
  if (Math.abs(clientX - drag.startX) + Math.abs(clientY - drag.startY) > 4) {
    drag.moved = true;
  }
  const clamped = clampSheetOffset(raw, drag.origin, vpW, vpH, drag.grabH, drag.downMax);
  drag.offset = clamped;
  drag.overDown = raw.dy - clamped.dy;
  return clamped;
}

/** End a drag: whether the release is a downward fling-close. */
export function endSheetDrag(drag: SheetDrag): { flingClose: boolean } {
  return { flingClose: drag.moved && drag.overDown > SHEET_FLING_CLOSE_PX };
}
