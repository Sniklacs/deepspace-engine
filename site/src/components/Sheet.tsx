// Sheet — rung-1 §B primitive.
//
// Bottom-sheet on mobile (<640px) / centered modal ≥640px (CSS in app.css).
// 85% max height, 300ms ease-out motion, drag handle (swipe-down closes on
// the handle), focus trap, Esc close, body scroll lock, aria dialog role.
// Reduced motion is respected globally (app.css A.5 zeroes animation/transition
// durations) — this component adds no separate motion path.
//
// MOVABLE + SHRINKABLE (owner 2026-10-24, the WINDOW LAW extended to
// sheets): the handle strip — and the SheetHeader, when the sheet has
// one — drags the whole sheet by pointer, clamped so the grab region
// can never leave the screen (game/windows/sheet-mobility); a hard
// downward fling still closes, as the swipe always did. The strip's
// − button parks the sheet as a title bar (title + restore + close);
// the position and the parked state are remembered per sheet for the
// session. Exit Law untouched: the ✕, the backdrop tap and Esc close
// exactly as before.
import { createContext, useContext, useEffect, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "./icons";
// The lookup every player-facing label goes through. It MUST be imported: it is
// not a global, and `vite build` does not resolve identifiers (see
// scripts/typecheck-guard.ts — the /play P0 of 2026-09-26 was exactly this).
import { useT } from "./i18n/I18n";
import { useSheetMobility, type SheetMobilityUi } from "./use-sheet-mobility";
import type { PanelRect } from "../game/windows/sheet-mobility";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** The grab region the clamp protects: handle strip + a SheetHeader. */
const SHEET_GRAB_H = 104;

type SheetDragHandlers = ReturnType<SheetMobilityUi["dragProps"]>;

/** Drag handlers for the open sheet, shared with its SheetHeader. */
const SheetDragContext = createContext<SheetDragHandlers | null>(null);

export function Sheet({
  open,
  onClose,
  labelledBy,
  title,
  panelClass,
  mobilityKey,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** id of the element that names this dialog (a11y: aria-labelledby). */
  labelledBy: string;
  /** Accessible name fallback when labelledBy is absent. */
  title: string;
  /**
   * Extra class on the panel itself — used by the chat sheet to clamp its height
   * to the VISUAL viewport while a keyboard is up (chat-mail-spec §3.2). Optional
   * and additive: every other sheet renders exactly as it did.
   */
  panelClass?: string;
  /**
   * Stable identity for the movable-windows memory (position + parked
   * state). Defaults to `labelledBy`, which every sheet already has.
   */
  mobilityKey?: string;
  children: ReactNode;
}) {
  const t = useT();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const mobility = useSheetMobility(mobilityKey ?? labelledBy, {
    grabH: SHEET_GRAB_H,
    onFlingClose: onClose,
  });
  const getPanelRect = (): PanelRect | null => {
    const r = panelRef.current?.getBoundingClientRect();
    return r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
  };
  const dragHandlers = mobility.dragProps(getPanelRect);
  const minimized = mobility.minimized;

  // The latest onClose, for the key handler below. Every consumer passes
  // an inline closure (a NEW identity on every parent render) — the focus
  // effect must never depend on it (see the conviction note there).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Esc close + body scroll lock + focus restore.
  //
  // FOCUS CONVICTION (owner field report, Oct 27 2026 07:13 EDT — the
  // relic naming popup inside the Forge sheet: "the fucking keyboard
  // keeps closing" mid-type on Android until he gave up): this effect
  // used to depend on [open, onClose]. onClose is an inline closure at
  // every call site, so EVERY parent re-render (the play screen's 4 s
  // state refresh, its 1 s tick, any state change) tore the effect
  // down and re-ran it: the cleanup restored focus to the pre-sheet
  // element and the re-run's 30 ms timer seized focus for the sheet's
  // FIRST focusable element. A man typing in any input inside any sheet
  // had focus ripped out of his input on every re-render — and on
  // Android, an input blur IS the keyboard closing. The effect now runs
  // ONCE per open: focus moves in once (and only if focus is not
  // already inside the panel), the trap lives on the ref, and focus is
  // restored once, when the sheet actually closes.
  useEffect(() => {
    if (!open) return;
    const prevActive = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === first || active === panel || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey, true);
    // Move focus into the sheet after mount (title-adjacent close button is
    // the natural first stop; the panel itself is the fallback) — ONCE,
    // and never over a focus the user has already placed inside the
    // panel (he may be typing before this timer lands).
    const timer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const active = document.activeElement as HTMLElement | null;
      if (active && panel.contains(active)) return;
      const first = panel.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? panel)?.focus();
    }, 30);

    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      prevActive?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onClose rides
    // the ref above BY DESIGN: depending on it re-arms the focus theft
    // convicted in the note at this effect's head.
  }, [open ]);

  // Parking the sheet unmounts its body controls; keep focus (and the
  // trap) on the panel itself rather than dropping it to the page.
  useEffect(() => {
    if (open && minimized) panelRef.current?.focus();
  }, [open, minimized]);

  if (!open) return null;

  const panelStyle = {
    "--sheet-dx": `${mobility.dx}px`,
    "--sheet-dy": `${mobility.dy}px`,
  } as CSSProperties;

  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        // Only the backdrop itself closes; clicks inside the panel never do.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        data-minimized={minimized || undefined}
        className={panelClass ? `sheet-panel outline-none ${panelClass}` : "sheet-panel outline-none"}
        style={panelStyle}
      >
        <SheetDragContext.Provider value={dragHandlers}>
          <div className="sheet-handle" {...dragHandlers}>
            <div className="sheet-handle-side" aria-hidden="true" />
            <div className="sheet-handle-grab" aria-hidden="true">
              <div className="sheet-handle-bar" />
            </div>
            <button
              type="button"
              onClick={() => mobility.setMinimized(!minimized)}
              aria-label={minimized ? t("sheet.restore") : t("sheet.minimize")}
              data-testid={minimized ? "sheet-restore" : "sheet-minimize"}
              className="sheet-min-btn"
            >
              {minimized ? (
                <span aria-hidden="true" className="text-[15px] leading-none">▢</span>
              ) : (
                <Icon name="minus" size={16} aria-hidden="true" />
              )}
            </button>
          </div>
          {minimized ? (
            <div className="flex min-h-[48px] flex-none items-center gap-3 border-t border-line px-4 py-1" {...dragHandlers}>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text-1">{title}</span>
              <button
                onClick={onClose}
                aria-label={t("sheet.close")}
                data-testid="sheet-minbar-close"
                className="flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-line text-text-2 hover:bg-surf-4 hover:text-text-1"
              >
                <Icon name="x" size={16} />
              </button>
            </div>
          ) : (
            children
          )}
        </SheetDragContext.Provider>
      </div>
    </div>
  );
}

/** The standard sheet header row (title + close button, 44px hit target). */
export function SheetHeader({
  id,
  title,
  subtitle,
  onClose,
}: {
  id: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
}) {
  const t = useT();
  // Inside a Sheet, the header is a second grab surface for moving the
  // sheet (its buttons keep their own taps — the drag starts off-button).
  const drag = useContext(SheetDragContext);
  return (
    <div
      className={`flex flex-none items-start justify-between gap-3 border-b border-line px-4 py-3 md:px-5${drag ? " cursor-grab touch-none active:cursor-grabbing" : ""}`}
      {...(drag ?? {})}
    >
      <div className="min-w-0">
        <h2 id={id} className="text-base font-semibold text-text-1">
          {title}
        </h2>
        {subtitle ? <p className="mt-0.5 text-xs text-text-3">{subtitle}</p> : null}
      </div>
      <button
        onClick={onClose}
        aria-label={t("sheet.close")}
        className="flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-line text-text-2 hover:bg-surf-4 hover:text-text-1"
      >
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}
