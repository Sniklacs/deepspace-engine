// THE APPOINTMENT — the player appoints the Adjutant to his post, and
// learns the game's appointment verb by using it on him (owner
// directive, Nov 1 2026). This is NOT a scripted beat: the primary
// button calls the REAL escort assignment (assignFieldHeroFn →
// game/escort.ts assignFieldHero — the same write the Heroes Hall's
// appoint desk and the Exploration room's pop-up make), and "Later"
// writes the REAL server-side deferral for the Helm, the record that
// already means "asked and answered — never nag again". If the server
// refuses, the card stays and the refusal is flashed by the caller,
// like every gated button in the house.
//
// PLACEMENT: he is the tutorial, so his card waits its turn like every
// first-entry surface — it stands only when the Cradle's own
// walkthrough is done (placeWalked), no lesson or walkthrough card is
// on screen, and the Helm question is genuinely open (he holds no post
// and the Helm's deferral is unwritten). One card, one question, then
// quiet forever: appointed, he holds the Helm; deferred, the Hall's
// appoint desk stays the standing door.
//
// YIELD (Nov 2 2026, the floats-never-cover-controls law): mounted at
// the shell root, this card also rendered over the wide view, the
// ground view, the bunker picture and battle scenes — bottom-left at
// z-120, exactly on the ground stick's home, the bunker card's action
// row and the Defenses stack. While any control-owning surface is
// registered (game/windows/float-yield.ts) the card folds to a badge
// chip at top-center and never covers a control; what it says and
// when it is offered are unchanged.
import { useState } from "react";
import type { GameState } from "../../game/types";
import { ADJUTANT_FIELD, adjutantPortrait, playerAdjutant } from "../../game/adjutant";
import { assignedEscortId, fieldAssignmentDeferred } from "../../game/escort";
import { placeWalked } from "../../game/tutorial/framework";
import { useTutorial } from "../../game/tutorial/ui-store";
import { useControlSurfaceActive } from "../../game/windows/float-yield";

export default function AdjutantAppointment({
  state,
  onAssign,
  onDefer,
}: {
  state: GameState;
  /** The real assign write (the caller routes it through the shell's
   *  act() plumbing to assignFieldHeroFn). */
  onAssign: () => void;
  /** The real deferral write (deferFieldAssignmentFn for the Helm). */
  onDefer: () => void;
}) {
  const { progress, walk, run, settingsBeatOpen } = useTutorial();
  // Local dismiss: the Exit Law is instant — the card leaves on the tap
  // while the server's deferral round-trips behind it (the Exploration
  // pop-up's own pattern).
  const [dismissed, setDismissed] = useState(false);
  // FLOAT YIELD (owner law, Nov 2 2026): while a control-owning
  // surface is up (the wide view and everything inside it — the
  // ground stick's home, the bunker card's action row, the Defenses
  // stack — or a battle scene's rail), this card must NOT stand at
  // its bottom-left anchor: it sat on all three, and a control the
  // player can't reach is a freeze. It yields to a chip (below) and
  // stands full-size again in the shell, where its corner is free.
  const surfaceActive = useControlSurfaceActive();

  // PER-RACE (Nov 12 2026): this colony's adjutant — the race's own
  // hero, resolved from the granted record in state.
  const adjutant = playerAdjutant(state);
  const granted = (state.earnedHeroes ?? []).some((h) => h.id === adjutant.def.id);
  const holdsPost = assignedEscortId(state, ADJUTANT_FIELD) === adjutant.def.id;
  const deferred = fieldAssignmentDeferred(state, ADJUTANT_FIELD);
  const due =
    granted &&
    !holdsPost &&
    !deferred &&
    !dismissed &&
    walk === null &&
    run === null &&
    // THE SETTINGS BEAT (Nov 8 2026) rides this same corner: whoever
    // stands first holds it. The beat's own gate yields to this card
    // while the appointment is due (play.tsx passes the measure in);
    // this clause is the other direction — a beat already standing
    // when the appointment falls due is answered first, and the
    // appointment waits, unconsumed, exactly as it waits out a walk.
    !settingsBeatOpen &&
    placeWalked(progress, "cradle");
  if (!due) return null;

  if (surfaceActive) {
    // THE CHIP — the Window Law's folded form, worn as a badge: top
    // center under the ribbon (the FirstRunNudge anchor, the one band
    // no surface puts a control in), pointer-events-none so it can
    // never eat a tap — on the ground that band is aim/camera touch
    // space and display banners only. The appointment itself waits,
    // unchanged, for the shell (or the Hall's appoint desk, the
    // standing door named in this file's header).
    return (
      <div
        className="pointer-events-none fixed left-1/2 top-[calc(var(--spacing-ribbon,0px)+8px)] z-40 -translate-x-1/2"
        data-testid="adjutant-appointment-chip"
      >
        <div className="flex items-center gap-2 rounded-full border border-amber-200/40 bg-[#0d1420]/90 py-1.5 pl-1.5 pr-3 shadow-lg">
          <img
            src={adjutantPortrait(adjutant)}
            alt=""
            className="h-6 w-6 rounded-full border border-amber-200/50 object-cover object-top"
          />
          <span className="whitespace-nowrap text-[11px] font-semibold text-amber-100">
            {adjutant.def.name} · Adjutant — one duty remains
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed bottom-[calc(var(--spacing-nav,64px)+var(--dock-h,0px)+env(safe-area-inset-bottom)+12px)] left-3 z-[120] w-[min(92vw,380px)]"
      data-testid="adjutant-appointment-float"
    >
      <section
        data-testid="adjutant-appointment"
        aria-label="Appoint your adjutant"
        className="rounded-xl border border-amber-200/40 bg-[#0d1420]/95 p-3.5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img
              src={adjutantPortrait(adjutant)}
              alt=""
              className="h-10 w-10 rounded-full border border-amber-200/50 object-cover object-top"
            />
            <div className="leading-tight">
              <p className="text-sm font-bold text-text-1">{adjutant.def.name}</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-200/80">
                Adjutant · one duty remains
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="adjutant-appoint-later-x"
            onClick={() => {
              setDismissed(true);
              onDefer();
            }}
            aria-label="Appoint him later"
            className="-mr-1.5 -mt-1.5 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-text-3 hover:bg-white/5 hover:text-text-1"
          >
            ✕
          </button>
        </div>
        <p className="mt-2 text-sm leading-snug text-text-1" aria-live="polite">
          One duty remains from the drill, Commander: post me. Every hero in this house holds a
          field — mine is the Helm, at your side. Appoint me, and you'll know how every
          appointment after this one works.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="adjutant-appoint"
            onClick={onAssign}
            className="min-h-[44px] flex-1 rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 text-sm font-bold text-amber-100 hover:bg-amber-400/25"
          >
            Appoint {adjutant.def.name} to the Helm
          </button>
          <button
            type="button"
            data-testid="adjutant-appoint-later"
            onClick={() => {
              setDismissed(true);
              onDefer();
            }}
            className="min-h-[44px] rounded-lg border border-line bg-surf-4 px-3 text-xs font-semibold text-text-2 hover:bg-surf-3 hover:text-text-1"
          >
            Later
          </button>
        </div>
      </section>
    </div>
  );
}
