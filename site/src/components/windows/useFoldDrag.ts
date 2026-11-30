// useFoldDrag — the title-bar float drag for folding panels
// (game/windows/folding-panel-store.ts). The same gesture the EVE
// windows (WindowFrame) and the comms console bar (BattleCommsPanel)
// already speak: grab the header, the panel follows your hand; drop
// it, it stays — clamped so a grip's width and the header band always
// stay on the field (Wizard law: a window is never lost).
//
// Chrome buttons are never a drag handle (the house pattern: a target
// inside a <button> starts no drag). Mid-drag moves are memory-only;
// the position persists on the drop.
//
// INVARIANT: panelRef must be the very element the stored position is
// applied to as left/top — positions live in that element's
// offsetParent space, so measuring any other element (a child, a
// wrapper) silently shifts every drop by the difference.
import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { clampFoldDrag, foldPanel, moveFoldPanel, type FoldPanelKey } from "../../game/windows/folding-panel-store";

export function useFoldDrag(
  panelKey: FoldPanelKey | string,
  panelRef: RefObject<HTMLElement | null>,
) {
  const dragRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    rect: DOMRect;
    parentLeft: number;
    parentTop: number;
    parentW: number;
    parentH: number;
  } | null>(null);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const el = panelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const parent = el.offsetParent as HTMLElement | null;
    // Fixed panels have no offsetParent — their parent is the viewport.
    const parentRect = parent
      ? parent.getBoundingClientRect()
      : ({ left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } as DOMRect);
    dragRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      parentLeft: parentRect.left,
      parentTop: parentRect.top,
      parentW: parentRect.width,
      parentH: parentRect.height,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const curLeft = d.rect.left - d.parentLeft;
    const curTop = d.rect.top - d.parentTop;
    const clamped = clampFoldDrag(
      curLeft + (e.clientX - d.startX),
      curTop + (e.clientY - d.startY),
      d.rect.width,
      d.parentW,
      d.parentH,
    );
    moveFoldPanel(panelKey, clamped.x, clamped.y, false);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    const pos = foldPanel(panelKey).pos;
    if (pos) moveFoldPanel(panelKey, pos.x, pos.y, true);
  };

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
}
