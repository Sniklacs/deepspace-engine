// BattleSquadsBody — the "battle-squads" EVE window (owner 2026-10-11).
//
// Hans: the squad buttons live in a movable, resizable, minimizable,
// opacity-adjustable EVE window — not fixed chrome on the battle view.
// The window carries the vertical squad list (1·2·3, Reserve, Rear) with
// live casualties plus the selected squad's stance toggles, so the whole
// command surface travels with the window. Shares the scene UI store with
// the canvas, so taps here and taps on the map never disagree.
//
// THE ADJUTANT SECTION (moved here Nov 2 2026): appointing who stands at
// the commander's side lived on the cockpit's bottom instrument deck.
// The owner struck the bottom bar ("the buttons on the bottom are just
// redundant — we already have them over on the side"), and the parity
// inventory found the appointment UNIQUE to that deck in-battle — so it
// moved here, to the top of the rail's Squads window, roster with
// roster. Same store writes (setAdjutantId), same heroes, same rule:
// any hero aboard can be appointed; the appointed one stands the watch.

import { useSyncExternalStore } from "react";
import {
  subscribeSceneUI,
  sceneUISnapshot,
  sceneUIServerSnapshot,
  adjutantOf,
  setAdjutantId,
} from "../../game/war/battle-scene-ui-store";
import { battleSfx } from "../../game/war/battle-sfx";
import { SquadList, SelectedSquadPanel } from "../BattleScene/SquadControls";

function AdjutantSection() {
  const ui = useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  const adjutant = adjutantOf(ui);
  return (
    <section
      aria-label="Adjutant"
      data-testid="battle-squads-adjutant"
      className="border-b border-white/10 pb-1.5"
    >
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
        Adjutant
      </p>
      <p className="text-[11px] text-zinc-300">
        {adjutant ? (
          <>
            {adjutant.name} stands at your side
            {adjutant.role && <span className="text-zinc-500"> · {adjutant.role}</span>}
          </>
        ) : (
          "No adjutant appointed — the squad leads stand the watch."
        )}
      </p>
      {ui.crew.length === 0 ? (
        <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">
          No heroes aboard — a hero who rides with you can be appointed here.
        </p>
      ) : (
        <div className="mt-1.5 flex flex-col gap-1">
          {ui.crew.map((c) => {
            const active = adjutant?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={active}
                onClick={() => {
                  battleSfx.uiClick();
                  setAdjutantId(c.id);
                }}
                aria-pressed={active}
                data-testid={`squads-adjutant-pick-${c.id}`}
                className={`flex min-h-[26px] w-full items-center justify-between rounded border px-1.5 text-[11px] font-semibold transition active:scale-[0.98] ${
                  active
                    ? "border-cyan-300/50 bg-cyan-950/50 text-cyan-100"
                    : "border-white/15 bg-black/40 text-zinc-200 hover:bg-black/70"
                }`}
              >
                <span className="truncate">
                  {c.name}
                  {c.role && <span className="text-zinc-500"> · {c.role}</span>}
                </span>
                {active && <span aria-hidden="true">●</span>}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function BattleSquadsBody() {
  return (
    <div
      className="flex flex-col gap-1 overflow-y-auto p-1.5"
      data-testid="battle-squads-body"
    >
      <AdjutantSection />
      <SelectedSquadPanel />
      <div className="flex flex-col items-stretch gap-1" data-testid="battle-squads-list">
        <SquadList />
      </div>
    </div>
  );
}
