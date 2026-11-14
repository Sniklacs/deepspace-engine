// BattlesWindowBody — THE BATTLES WINDOW (owner 2026-11-11/12).
//
// Battles left the bottom nav for a floating button on every surface;
// this window is what the button opens: EVERY battle the player has
// going, each row joinable — tapping one walks the existing battle-
// entry path (game/battle-entry.ts: the Battles tab selects it and
// raises its fullscreen scene). Battles keep fighting on AUTO while
// the commander is elsewhere; this window is how he jumps between
// them (exit-anytime / many-battles doctrine).
//
// The list derives through game/battles-window.ts — the Battles tab's
// own rule over the same state — so the window can never disagree
// with the tab. The guided/training battle stands as its own honest
// row while it is open (it is the one battle a new commander has
// going), and the guided-battle offer rides here too, now that the
// nav slot that used to advertise it is gone.
//
// Without a shell ctx (the pre-account door's host) there is no
// account state to list: the body renders the guided row alone —
// in the door, that battle is the only one there is.
import type { WindowCtx } from "./WindowHost";
import { useT } from "../i18n/I18n";
import { Icon } from "../icons";
import { battlesWindowRows } from "../../game/battles-window";
import { fmtClock } from "../../game/battle-decisions";
import { closeWindow } from "../../game/windows/window-store";
import { startTutorialAct, useTutorial } from "../../game/tutorial/ui-store";
import { isActComplete } from "../../game/tutorial/framework";
import { BATTLE_ACT } from "../../game/tutorial/acts";
import { sound } from "../../game/sound";

const CHIP_META: Record<string, { label: string; cls: string }> = {
  stalemate: { label: "Stalemate", cls: "bg-sky-400/15 text-sky-200 border-sky-400/30" },
  pressing: { label: "Pressing", cls: "bg-ember/15 text-ember-soft border-ember/30" },
  "rout-risk": { label: "Rout risk", cls: "bg-danger/15 text-danger-soft border-danger/30" },
};
const CHIP_KEY: Record<string, string> = {
  stalemate: "battles.chipStalemate",
  pressing: "battles.chipPressing",
  "rout-risk": "battles.chipRoutRisk",
};

export function BattlesWindowBody({ windowId, ctx }: { windowId: string; ctx: WindowCtx | null }) {
  const t = useT();
  const tut = useTutorial();
  const rows = ctx ? battlesWindowRows(ctx.state, ctx.now) : [];
  const guidedLive = tut.battleOpen;
  const showOffer =
    !guidedLive && !tut.progress.offerDismissed && !isActComplete(tut.progress, BATTLE_ACT);
  const empty = rows.length === 0 && !guidedLive && !showOffer;

  const join = (battleId: string) => {
    sound.click();
    // The window's work is done the moment he picks his battle: fold
    // it away and walk the entry door. The battle entity is never
    // touched — it fought on AUTO before he arrived and does still.
    closeWindow(windowId);
    ctx?.onEnterBattle?.(battleId);
  };

  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3" data-testid="battles-window-body">
      {guidedLive && (
        <button
          type="button"
          data-testid="battles-window-guided"
          onClick={() => {
            sound.click();
            // The guided battle already stands fullscreen behind this
            // window — returning to it is simply putting the window away.
            closeWindow(windowId);
          }}
          className="w-full rounded-lg border border-amber-300/50 bg-amber-400/10 p-3 text-start transition-colors hover:bg-amber-400/20"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold text-amber-100">
              🎓 {t("battlesWin.guidedRow", "Guided battle")}
            </span>
            <span className="report-blink h-2 w-2 shrink-0 rounded-full bg-ember" aria-hidden="true" />
          </span>
          <span className="mt-1 block text-xs text-amber-200/80">
            {t("battlesWin.guidedNote", "The training fight — it stands open now. Tap to return to it.")}
          </span>
        </button>
      )}
      {showOffer && (
        <button
          type="button"
          data-testid="battles-window-offer"
          onClick={() => {
            sound.click();
            closeWindow(windowId);
            startTutorialAct("battle");
          }}
          className="w-full rounded-lg border border-amber-300/40 bg-[#0d1420]/90 p-3 text-start transition-colors hover:bg-[#0d1420]"
        >
          <span className="text-sm font-bold text-text-1">{t("tut.offer.title", "🎓 New to command?")}</span>
          <span className="mt-1 block text-xs leading-snug text-text-3">
            {t(
              "tut.offer.body",
              "Take the guided first battle — a forgiving training fight on the real engine that teaches the five squads, the entries, cover, targeting, and walking away. The commander who learns here doesn't learn it bleeding.",
            )}
          </span>
          <span className="mt-2 block text-xs font-bold uppercase tracking-wider text-amber-200">
            {t("tut.offer.start", "Start the guided battle")}
          </span>
        </button>
      )}
      {rows.map((r) => {
        const chip = CHIP_META[r.chip] ?? CHIP_META.stalemate;
        return (
          <button
            key={r.id}
            type="button"
            data-testid={`battles-window-row-${r.id}`}
            onClick={() => join(r.id)}
            className="w-full rounded-lg border border-line bg-surf-2/60 p-3 text-start transition-colors hover:bg-surf-4"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-text-1">{r.zone}</span>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${chip.cls}`}>
                {t(CHIP_KEY[r.chip] ?? "battles.chipStalemate", chip.label)}
              </span>
            </span>
            <span className="mt-1 block text-xs text-text-2">
              {r.attackerName} <span className="text-text-3">{t("battles.vs", "vs")}</span> {r.defenderName}
            </span>
            <span className="mt-1 flex items-center justify-between gap-2 text-xs text-text-3">
              <span>
                {t("battles.battleStats", "{a}/{d} troops · {elapsed} elapsed · {left} left", {
                  a: r.attackerTroops,
                  d: r.defenderTroops,
                  elapsed: fmtClock(r.elapsedMs),
                  left: fmtClock(r.remainingMs),
                })}
              </span>
              <span className="shrink-0 font-bold uppercase tracking-wider text-ember-soft">
                {t("battlesWin.join", "Join battle")}
              </span>
            </span>
          </button>
        );
      })}
      {empty && (
        <div className="p-3 text-center" data-testid="battles-window-empty">
          <Icon name="sword" size={24} className="mx-auto text-ember-soft" />
          <p className="mt-2 text-sm font-medium text-text-1">
            {t("battles.nothingFighting", "Nothing is fighting on your fronts.")}
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-text-3">
            {t(
              "battles.fightOpensNote",
              "When a march meets a defending force the fight opens here; it runs whether or not you are watching, and it leaves a report either way.",
            )}
          </p>
        </div>
      )}
    </div>
  );
}
