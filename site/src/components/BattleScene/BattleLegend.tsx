// BATTLE LEGEND — the battle icon key (owner 2026-10-05).
//
// Hans: "name the damn icons." The key maps icon → unit name for the
// five troop types, plus the friend/foe side colors and the tier note.
//
// It used to float on the battle scene as a collapsible chip at
// bottom-left. Owner, Nov 3 2026: "get rid of the extra buttons down
// there on the bottom, just the ones on the rail." The chip is gone
// from the scene; the key itself now lives as a section inside the
// Battle controls window (the rail's ⚙ home) — nothing stranded.

import { TROOP_KINDS, UNIT_KIND_LABEL } from "../../game/war/battle-scene-model";

const ART = "/art/battle/units";

/** The icon key, rendered as an always-readable panel section. Its home
 *  is the Battle controls window (BattleControlsBody's Legend section). */
export function BattleLegendPanel() {
  return (
    <div
      className="rounded-xl border border-white/15 bg-black/40 p-2.5"
      data-testid="battle-legend-panel"
    >
      <div className="flex flex-col gap-1">
        {TROOP_KINDS.map((kind) => (
          <div key={kind} className="flex items-center gap-2">
            <img
              src={`${ART}/${kind}.webp`}
              alt=""
              className="h-5 w-5 shrink-0 object-contain"
              loading="lazy"
            />
            <span className="text-[11px] font-medium text-zinc-200">{UNIT_KIND_LABEL[kind]}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 border-t border-white/10 pt-1.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: "#34d399", boxShadow: "0 0 6px #34d399" }} />
          <span className="text-[10px] text-zinc-300">Friendly</span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: "#ef4444", boxShadow: "0 0 6px #ef4444" }} />
          <span className="text-[10px] text-zinc-300">Enemy</span>
        </div>
      </div>
      <div className="mt-2 border-t border-white/10 pt-1.5">
        <p className="text-[10px] leading-relaxed text-zinc-400">
          Unit tags read <span className="font-semibold text-zinc-200">TYPE · T1–T4</span> — the tier mark is force quality at a glance.
        </p>
      </div>
    </div>
  );
}
