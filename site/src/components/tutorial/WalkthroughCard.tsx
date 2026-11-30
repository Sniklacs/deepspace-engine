// WALKTHROUGH CARD — a place introducing itself (owner, Oct 17 2026):
// a click-through sequence of pop-up cards, purpose first ("what this
// place is for"), then what the main things in it do, Next / Back / Done.
// It rides as a card in the school's chalk voice — the same grammar as
// the lesson card: no scrim, no focus trap, the place stays visible
// behind it while it talks.
//
// THE EXIT LAW APPLIES: the ✕ is on every card, always ≥44px, and leaving
// counts as seen — the place never introduces itself twice unasked. The
// last card offers the place's FULL LESSONS, deep-linking into its act on
// the Learn home.
//
// NEVER OVER THE ROOM'S OWN HAND (store diagnostic, Nov 8 2026 — the
// overlay fix): the expanded card used to paint across the bottom of
// the screen and sit ON the room's primary action — the storefront's
// card covered the store's own first Buy button, and a press there did
// nothing at all (Click Law). Now the card MEASURES before it stands:
// if its expanded rect would overlap any element the surface marks as
// its primary action ([data-primary-action] — the Ledger's Buy
// buttons, the depot stall's Enter), it presents DOCKED instead: a
// slim chip in the same corner (the lesson dock's grammar) that the
// player taps to read, folds back with the − button, or dismisses
// with the ✕ (leaving counts as seen, as always). A deliberate tap on
// the chip is the player's own act — once he has chosen open or
// docked, the card keeps his choice for the rest of the walk and the
// measuring stops second-guessing him.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "../i18n/I18n";
import { adjutantPortrait } from "../../game/adjutant";
import { usePlayerAdjutant } from "../usePlayerAdjutant";
import { placeById, walkCardCount } from "../../game/tutorial/walkthroughs";
import {
  useTutorial,
  walkBack,
  walkExit,
  walkFullLessons,
  walkNext,
} from "../../game/tutorial/ui-store";

const BTN =
  "min-h-[44px] rounded-lg border border-line bg-surf-4 px-3 text-xs font-semibold text-text-2 hover:bg-surf-3 hover:text-text-1 disabled:opacity-40";
const BTN_PRIMARY =
  "min-h-[44px] flex-1 rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 text-sm font-bold text-amber-100 hover:bg-amber-400/25";

/** Would the card's rect cover any of the surface's marked primary
 *  actions? A 4px grace keeps edges that merely kiss from counting. */
function overlapsPrimaryAction(cardEl: HTMLElement): boolean {
  const card = cardEl.getBoundingClientRect();
  const actions = document.querySelectorAll<HTMLElement>("[data-primary-action]");
  for (const el of actions) {
    if (cardEl.contains(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.bottom <= 0 || r.top >= window.innerHeight) continue;
    if (card.left < r.right - 4 && card.right > r.left + 4 && card.top < r.bottom - 4 && card.bottom > r.top + 4) {
      return true;
    }
  }
  return false;
}

export default function WalkthroughCard() {
  const t = useT();
  const adjutant = usePlayerAdjutant();
  const { walk } = useTutorial();
  const cardRef = useRef<HTMLElement | null>(null);
  // Docked = the slim chip. `choice` is the player's own word on the
  // matter (opened the chip / folded the card): once set, measuring
  // no longer overrides it for this walk.
  const [docked, setDocked] = useState(false);
  const [choice, setChoice] = useState<"open" | "docked" | null>(null);

  // Measure before standing: on mount, on every card step, on resize,
  // once more after a beat (a sheet opening under the card — the
  // Ledger — settles its rows a moment after the walk starts), and on
  // SCROLL: this card is fixed while the room's actions move beneath
  // it — a sheet's rows settling into place, the stall's Enter button
  // scrolled up the page — so an action can arrive under the card long
  // after the mount measurement read clear air (finisher drive, Nov 8
  // 2026: the store's featured Buy and the stall's Enter both proved
  // it). Capture phase: the sheet and the page scroll in different
  // containers, and the card must hear both.
  useLayoutEffect(() => {
    if (choice !== null || docked) return;
    const el = cardRef.current;
    if (el && overlapsPrimaryAction(el)) setDocked(true);
  });
  useEffect(() => {
    if (choice !== null) return;
    const recheck = () => {
      if (docked) return;
      const el = cardRef.current;
      if (el && overlapsPrimaryAction(el)) setDocked(true);
    };
    const id = window.setTimeout(recheck, 400);
    window.addEventListener("resize", recheck);
    window.addEventListener("scroll", recheck, true);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("resize", recheck);
      window.removeEventListener("scroll", recheck, true);
    };
  }, [choice, docked, walk?.card]);

  if (!walk) return null;
  const place = placeById(walk.placeId);
  if (!place) return null;
  const tt = (key: string, fallback: string) => t(`walk.${key}`, fallback);
  const total = walkCardCount(place);
  const isLast = walk.card + 1 >= total;
  const feature = walk.card === 0 ? null : place.cards[walk.card - 1];

  if (docked) {
    return (
      <section
        ref={cardRef}
        data-testid="walkthrough-card"
        data-walk-place={place.id}
        data-walk-card={walk.card}
        data-walk-docked="true"
        aria-label={tt("ui.walkthrough", "Place walkthrough")}
        className="flex items-center gap-1 rounded-xl border border-amber-200/40 bg-[#0d1420]/95 py-1 pl-3.5 pr-1.5 shadow-2xl"
      >
        <button
          type="button"
          data-testid="walk-open"
          onClick={() => {
            setChoice("open");
            setDocked(false);
          }}
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span aria-hidden="true">🖍️</span>
          <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-text-1">
            {walk.replay ? tt("ui.walkAgain", "Walkthrough") : tt("ui.firstVisit", "First visit")} ·{" "}
            {tt(`place.${place.id}.name`, place.name)} · {walk.card + 1}/{total}
          </span>
          <span className="flex-none text-[12px] font-bold text-amber-200">{tt("ui.read", "Read")}</span>
        </button>
        <button
          type="button"
          data-testid="walk-exit"
          onClick={walkExit}
          aria-label={tt("ui.leaveWalkthrough", "Leave the walkthrough")}
          className="flex min-h-[44px] min-w-[44px] flex-none items-center justify-center rounded-lg text-text-3 hover:bg-white/5 hover:text-text-1"
        >
          ✕
        </button>
      </section>
    );
  }

  return (
    <section
      ref={cardRef}
      data-testid="walkthrough-card"
      data-walk-place={place.id}
      data-walk-card={walk.card}
      aria-label={tt("ui.walkthrough", "Place walkthrough")}
      className="rounded-xl border border-amber-200/40 bg-[#0d1420]/95 p-3.5 shadow-2xl"
    >
      {/* THE ADJUTANT WALKS THE CRADLE (owner, Nov 1 2026): the home
          place's first visit is guided by a person — the card's words
          are unchanged, but they are HIS words now, face and name on
          them. Replays and every other place keep the anonymous card. */}
      {place.id === "cradle" && !walk.replay && (
        <div className="mb-2 flex items-center gap-2.5" data-testid="walkthrough-adjutant-speaker">
          <img
            src={adjutantPortrait(adjutant)}
            alt=""
            className="h-10 w-10 rounded-full border border-amber-200/50 object-cover object-top"
          />
          <div className="leading-tight">
            <p className="text-sm font-bold text-text-1">{adjutant.def.name}</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-200/80">
              Adjutant · walking with you
            </p>
          </div>
        </div>
      )}
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-widest text-amber-200/80">
          🖍️ {walk.replay ? tt("ui.walkAgain", "Walkthrough") : tt("ui.firstVisit", "First visit")} ·{" "}
          {tt(`place.${place.id}.name`, place.name)} · {walk.card + 1}/{total}
        </p>
        <span className="-mr-1.5 -mt-1.5 flex flex-none items-start">
          <button
            type="button"
            data-testid="walk-dock"
            onClick={() => {
              setChoice("docked");
              setDocked(true);
            }}
            aria-label={tt("ui.dock", "Dock the card")}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-text-3 hover:bg-white/5 hover:text-text-1"
          >
            −
          </button>
          <button
            type="button"
            data-testid="walk-exit"
            onClick={walkExit}
            aria-label={tt("ui.leaveWalkthrough", "Leave the walkthrough")}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-text-3 hover:bg-white/5 hover:text-text-1"
          >
            ✕
          </button>
        </span>
      </div>
      {walk.card === 0 ? (
        <>
          <h3 className="mt-1 text-base font-bold text-text-1">{tt(`place.${place.id}.name`, place.name)}</h3>
          <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-amber-200/70">
            {tt("ui.whatFor", "What this place is for")}
          </p>
          <p className="mt-1 text-sm leading-snug text-text-1" aria-live="polite">
            {tt(`place.${place.id}.purpose`, place.purpose)}
          </p>
        </>
      ) : (
        <>
          <h3 className="mt-1 text-base font-bold text-text-1">
            {tt(`place.${place.id}.${feature!.id}.title`, feature!.title)}
          </h3>
          <p className="mt-1.5 text-sm leading-snug text-text-1" aria-live="polite">
            {tt(`place.${place.id}.${feature!.id}`, feature!.body)}
          </p>
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="walk-back"
          onClick={walkBack}
          disabled={walk.card === 0}
          className={BTN}
        >
          {tt("ui.back", "← Back")}
        </button>
        <button type="button" data-testid="walk-next" onClick={walkNext} className={BTN_PRIMARY}>
          {isLast ? tt("ui.done", "Done") : tt("ui.next", "Next →")}
        </button>
        {isLast && (
          <button type="button" data-testid="walk-full-lessons" onClick={walkFullLessons} className={BTN}>
            {place.actId ? tt("ui.fullLessons", "Full lessons →") : tt("ui.allLessons", "All the lessons →")}
          </button>
        )}
      </div>
    </section>
  );
}
