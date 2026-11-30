// LessonCardDock — the lesson card's window treatment (Window Law,
// owner Nov 2 2026). The card itself (TutorialCard) teaches; this dock
// owns where it STANDS:
//
//   • OPEN — the full card, at its docked corner or where the player
//     dragged it (the card's chrome row is the drag handle; the
//     position is the folding store's, remembered like a window's).
//   • MIN — folded to a chip in place: his face + the lesson count.
//   • CLOSED — put away to its home corner as a chip. The lessons
//     CONTINUE underneath (a step the player performs still counts —
//     the school observes the game, not the card); when a new lesson
//     or step arrives while folded, the chip carries a badge dot.
//     Nothing ever forces the card back over the game.
//
// A NEW ACT always starts standing open — a fresh lesson is never
// served folded from a previous act's putting-away.
import { useEffect, useRef, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { adjutantPortrait } from "../../game/adjutant";
import { usePlayerAdjutant } from "../usePlayerAdjutant";
import { useT } from "../i18n/I18n";
import { actById } from "../../game/tutorial/framework";
import { useLocalizedActs } from "./useLocalizedActs";
import { useTutorial } from "../../game/tutorial/ui-store";
import {
  foldPanel,
  foldServerSnapshot,
  foldSnapshot,
  setFoldBadge,
  setFoldMode,
  subscribeFolds,
} from "../../game/windows/folding-panel-store";
import { useFoldDrag } from "../windows/useFoldDrag";

const PANEL_KEY = "lesson";

const DOCK: Record<"battle" | "shell", string> = {
  battle: "fixed bottom-3 left-3 z-[130]",
  shell:
    "fixed bottom-[calc(var(--spacing-nav,64px)+var(--dock-h,0px)+env(safe-area-inset-bottom)+12px)] left-3 z-[120]",
};
const CARD_W: Record<"battle" | "shell", string> = {
  // BATTLE — THE STRIP (owner ruling, 2026-11-11: "I don't want his
  // whole box covering the screen"): the card is a bottom strip, full
  // phone width minus the side rail's strip (the rail tabs stay
  // tappable beside it, never behind it). There is NO max-height scroll
  // any more — the speech is paged in short chunks by the card's big
  // red Continue, so the strip's height is its content: fold bar,
  // speaker, one chunk, progress, the button. On the 390×844 proving
  // size that stands ≈30% of the viewport and the field above it stays
  // visible; the guided-battle drive measures it.
  battle: "w-[calc(100vw-4.5rem)] rounded-2xl",
  shell: "w-[min(92vw,380px)]",
};

export default function LessonCardDock({
  variant,
  testid,
  children,
}: {
  variant: "battle" | "shell";
  testid: string;
  children: ReactNode;
}) {
  useSyncExternalStore(subscribeFolds, foldSnapshot, foldServerSnapshot);
  const panel = foldPanel(PANEL_KEY);
  const adjutant = usePlayerAdjutant();
  const t = useT();
  const acts = useLocalizedActs();
  const rootRef = useRef<HTMLDivElement | null>(null);
  // The drag lives HERE, on the element the position styles apply to
  // (the dock itself) — the card's chrome bar is the grab handle, and
  // pointer events from it bubble up. (First cut measured the inner
  // section instead: its offsetParent is this dock, so every drag
  // computed dock-relative coordinates and the drop landed at the
  // viewport's top-left. The styled element and the measured element
  // must be the same element.)
  const drag = useFoldDrag(PANEL_KEY, rootRef);
  const gatedDrag = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (!(e.target as HTMLElement).closest('[data-testid="tutorial-fold-bar"]')) return;
      drag.onPointerDown(e);
    },
    onPointerMove: drag.onPointerMove,
    onPointerUp: drag.onPointerUp,
    onPointerCancel: drag.onPointerCancel,
  };
  const { run } = useTutorial();
  const act = run ? actById(acts, run.actId) : null;
  const stepKey = run ? `${run.actId}|${run.lesson}|${run.step}|${run.status}` : null;

  // Badge bookkeeping: a step seen open is answered; a step that lands
  // while folded marks the chip. A new act reopens the card (above).
  const seenRef = useRef<string | null>(null);
  const actRef = useRef<string | null>(null);
  useEffect(() => {
    if (!run) {
      actRef.current = null;
      seenRef.current = null;
      return;
    }
    if (actRef.current !== run.actId) {
      actRef.current = run.actId;
      seenRef.current = stepKey;
      if (panel.mode !== "open") setFoldMode(PANEL_KEY, "open");
      if (panel.badge) setFoldBadge(PANEL_KEY, false);
      return;
    }
    if (panel.mode === "open") {
      seenRef.current = stepKey;
      if (panel.badge) setFoldBadge(PANEL_KEY, false);
    } else if (stepKey && seenRef.current && stepKey !== seenRef.current) {
      if (!panel.badge) setFoldBadge(PANEL_KEY, true);
    }
  }, [run, stepKey, panel.mode, panel.badge]);

  const dock = DOCK[variant];

  if (panel.mode !== "open") {
    // MIN keeps the panel's dragged spot; CLOSED goes home to the dock.
    const usePos = panel.mode === "min" && panel.pos;
    const isBattleAct = run?.actId === "battle" || run?.actId === "battle-mastery";
    const lessonLabel = run
      ? run.status === "complete"
        ? t("tut.ui.chipActComplete", "Act complete")
        : t("tut.ui.chipLessonOf", "Lesson {n}/{total}", {
            n: Math.min(run.lesson + 1, act?.lessons.length ?? 1),
            total: act?.lessons.length ?? "?",
          })
      : t("tut.ui.lessons", "Lessons");
    return (
      <div
        className={`${dock} ${usePos ? "" : ""}`}
        style={usePos ? { left: panel.pos!.x, top: panel.pos!.y, bottom: "auto" } : undefined}
        data-testid={testid}
        data-fold={panel.mode}
      >
        <button
          type="button"
          onClick={() => setFoldMode(PANEL_KEY, "open")}
          data-testid="lesson-card-chip"
          aria-label={t("tut.ui.chipAria", "Lessons folded away. {label}. Tap to bring the lesson card back.", { label: lessonLabel })}
          className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-full border border-amber-200/40 bg-[#0d1420]/95 py-1.5 pl-1.5 pr-3.5 shadow-2xl backdrop-blur transition active:scale-[0.97]"
        >
          {isBattleAct ? (
            <img
              src={adjutantPortrait(adjutant)}
              alt=""
              className="h-9 w-9 rounded-full border border-amber-200/50 object-cover object-top"
            />
          ) : (
            <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/50 text-[15px]">
              📘
            </span>
          )}
          <span className="text-left leading-tight">
            <span className="block text-[12px] font-bold text-text-1">
              {isBattleAct ? adjutant.def.name : (act?.title ?? t("tut.ui.lessons", "Lessons"))}
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200/80">
              {lessonLabel}
            </span>
          </span>
          {panel.badge && (
            <span
              data-testid="lesson-chip-badge"
              aria-label={t("tut.ui.chipBadge", "A new lesson step is waiting")}
              className="ml-0.5 h-2.5 w-2.5 flex-none animate-pulse rounded-full bg-amber-400"
            />
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={`${dock} ${CARD_W[variant]}`}
      style={panel.pos ? { left: panel.pos.x, top: panel.pos.y, bottom: "auto" } : undefined}
      data-testid={testid}
      data-fold="open"
      {...gatedDrag}
    >
      {children}
    </div>
  );
}
