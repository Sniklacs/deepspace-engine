// use-sheet-mobility — the React binding for game/windows/sheet-mobility
// (MOVABLE WINDOWS, owner 2026-10-24). A sheet or pop-up calls this with
// its stable key and gets back:
//   • dx/dy — the remembered offset to apply as a transform;
//   • minimized + setMinimized — the shrink-to-a-bar state;
//   • dragProps(getRect) — pointer handlers for its grab strip/header.
//     Attach them to the header area; taps on real buttons inside the
//     area keep their own job (a drag only starts off-button), and a
//     downward fling past the clamp still closes (onFlingClose), the
//     sheets' old swipe-down gesture carried into the move gesture.
import { useRef, useSyncExternalStore } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  beginSheetDrag,
  endSheetDrag,
  getSheetMobility,
  moveSheetDrag,
  setSheetMinimized,
  setSheetOffset,
  sheetMobilityServerSnapshot,
  sheetMobilitySnapshot,
  subscribeSheetMobility,
  SHEET_MOBILITY_DEFAULT,
  type PanelRect,
  type SheetDrag,
} from "../game/windows/sheet-mobility";

export interface SheetMobilityUi {
  dx: number;
  dy: number;
  minimized: boolean;
  setMinimized: (minimized: boolean) => void;
  /** Pointer handlers for one grab surface. `getRect` measures the panel. */
  dragProps: (getRect: () => PanelRect | null) => {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void;
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void;
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => void;
  };
}

export function useSheetMobility(
  key: string,
  opts: {
    /** height of this surface's grab strip — the clamp's lifeline */
    grabH: number;
    /** called when a drag ends as a downward fling (swipe-close) */
    onFlingClose?: () => void;
  },
): SheetMobilityUi {
  const { grabH, onFlingClose } = opts;
  // Subscribe to the whole map, read this key's record — the record's
  // identity is stable between changes, so this stays render-cheap.
  useSyncExternalStore(subscribeSheetMobility, sheetMobilitySnapshot, sheetMobilityServerSnapshot);
  const rec = getSheetMobility(key) ?? SHEET_MOBILITY_DEFAULT;
  const sessionRef = useRef<SheetDrag | null>(null);
  const keyRef = useRef(key);
  keyRef.current = key;
  const flingRef = useRef(onFlingClose);
  flingRef.current = onFlingClose;

  const dragProps: SheetMobilityUi["dragProps"] = (getRect) => ({
    onPointerDown: (e) => {
      // Mouse: the primary button only. Touch/pen report button 0.
      if (e.pointerType === "mouse" && e.button !== 0) return;
      // Chrome controls inside the grab area keep their own taps.
      if ((e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
      const rect = getRect();
      if (!rect) return;
      const cur = getSheetMobility(keyRef.current);
      sessionRef.current = beginSheetDrag(
        e.pointerId,
        e.clientX,
        e.clientY,
        { dx: cur.dx, dy: cur.dy },
        rect,
        grabH,
      );
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety; window-level moves still track */
      }
    },
    onPointerMove: (e) => {
      const drag = sessionRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const vpW = typeof window !== "undefined" ? window.innerWidth : 1280;
      const vpH = typeof window !== "undefined" ? window.innerHeight : 800;
      const off = moveSheetDrag(drag, e.clientX, e.clientY, vpW, vpH);
      setSheetOffset(keyRef.current, off);
    },
    onPointerUp: (e) => {
      const drag = sessionRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      sessionRef.current = null;
      if (endSheetDrag(drag).flingClose) flingRef.current?.();
    },
    onPointerCancel: (e) => {
      const drag = sessionRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      sessionRef.current = null;
    },
  });

  return {
    dx: rec.dx,
    dy: rec.dy,
    minimized: rec.minimized,
    setMinimized: (minimized: boolean) => setSheetMinimized(keyRef.current, minimized),
    dragProps,
  };
}
