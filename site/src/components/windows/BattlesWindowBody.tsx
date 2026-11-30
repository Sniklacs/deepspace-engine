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
// OPERATIONS ride at the top (owner Nov 13 2026 23:38: this window
// "should be our operations"): operationRows in the same module —
// raids/rallies in transit with target world + countdown, and a
// touched-down raid as a fight whose row is the JOIN door.
//
// Without a shell ctx (the pre-account door's host) there is no
// account state to list: the body renders the guided row alone —
// in the door, that battle is the only one there is.
import { useEffect, useState } from "react";
import type { WindowCtx } from "./WindowHost";
import { useT } from "../i18n/I18n";
import { Icon } from "../icons";
import { battlesWindowRows, operationRows, type OperationRow } from "../../game/battles-window";
import { fmtClock } from "../../game/battle-decisions";
import { fmtEtaMs } from "../../game/system-view";
import { requestCrossingReturn } from "../../game/crossing-return";
import { requestRallyBoard } from "../../game/rally-entry";
import { soloFlightFn } from "../../game/api";
import GoThereDoor, { goThereFnArgs } from "../GoThereDoor";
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
  // OPERATIONS (owner Nov 13 2026 23:38: the Battles window "should
  // be our operations"): raids and rallies in transit list here with
  // the target world named and the countdown running, and a raid
  // that has touched down lists as a fight with a JOIN door. The 1 s
  // tick is display-only (the TransitLine pattern) so the countdowns
  // move while the window stands.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const ops = ctx ? operationRows(ctx.state, Date.now()) : [];
  const guidedLive = tut.battleOpen;
  const showOffer =
    !guidedLive && !tut.progress.offerDismissed && !isActComplete(tut.progress, BATTLE_ACT);
  const empty = rows.length === 0 && ops.length === 0 && !guidedLive && !showOffer;

  const join = (battleId: string) => {
    sound.click();
    // The window's work is done the moment he picks his battle: fold
    // it away and walk the entry door. The battle entity is never
    // touched — it fought on AUTO before he arrived and does still.
    closeWindow(windowId);
    ctx?.onEnterBattle?.(battleId);
  };

  // An operation row's door is the crossing-return signal — the same
  // door the transit line's tap walks: a raid (flying or fighting)
  // routes to its desk panel, a rally to its muster board.
  const goOperation = (op: OperationRow) => {
    sound.click();
    closeWindow(windowId);
    if ((op.kind === "raid" || op.kind === "glean") && op.raidId) requestCrossingReturn({ kind: "raid", raidId: op.raidId });
    else requestRallyBoard();
  };

  const opLine = (op: OperationRow): string => {
    const eta = fmtEtaMs(op.msLeft);
    if (op.phase === "fight") {
      return op.targetLabel
        ? t("ops.raidFightTarget", "Raid on {target} — the fight is ON at {world}", { target: op.targetLabel, world: op.targetWorldName })
        : t("ops.raidFight", "Raid — the fight is ON at {world}", { world: op.targetWorldName });
    }
    if (op.phase === "work") {
      return op.targetLabel
        ? t("ops.gleanWorking", "Gleaning at {target} — the crew is working the husk · {eta} left", { target: op.targetLabel, eta })
        : t("ops.gleanWorkingAnon", "Gleaning — the crew is working the husk · {eta} left", { eta });
    }
    if (op.kind === "glean") {
      return op.targetLabel
        ? t("transit.gleanOutTarget", "Gleaning run to {target} — flying to {world} · {eta} left", { target: op.targetLabel, world: op.targetWorldName, eta })
        : t("transit.gleanOut", "Gleaning run flying to {world} · {eta} left", { world: op.targetWorldName, eta });
    }
    if (op.kind === "raid") {
      return op.targetLabel
        ? t("transit.raidOutTarget", "Raid on {target} — flying to {world} · {eta} left", { target: op.targetLabel, world: op.targetWorldName, eta })
        : t("transit.raidOut", "Raid flying to {world} · {eta} left", { world: op.targetWorldName, eta });
    }
    return op.leg === "in"
      ? t("transit.rallyIn", "Rally crossing to {world} — coming in · {eta} left", { world: op.targetWorldName, eta })
      : t("transit.rallyOut", "Rally crossing to {world} — out of the atmosphere · {eta} left", { world: op.targetWorldName, eta });
  };

  const opDoor = (op: OperationRow): string =>
    op.phase === "fight"
      ? t("ops.joinFight", "Join the fight")
      : op.kind === "raid" || op.kind === "glean"
        ? t("ops.goToParty", "Go to the party")
        : t("ops.goToRally", "Go to the rally");

  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3" data-testid="battles-window-body">
      {ops.length > 0 && (
        <div className="space-y-2" data-testid="battles-window-ops">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-3">
            {t("battlesWin.operations", "Operations")}
          </p>
          {ops.map((op) => {
            // GO THERE (owner, Nov 14 2026): the third door — on
            // fight/work rows only; a transit row's party is still
            // crossing, and the manifest/desk doors own it (the
            // crossing stack's standing routing).
            const goThereDest = op.phase === "fight" || op.phase === "work"
              ? op.raidId
                ? ({ raidId: op.raidId } as const)
                : op.rallyId
                  ? ({ rallyId: op.rallyId } as const)
                  : null
              : null;
            return (
            <div
              key={op.key}
              className={
                "rounded-lg border p-3 transition-colors " +
                (op.phase === "fight"
                  ? "border-red-400/40 bg-red-950/25"
                  : "border-sky-400/30 bg-sky-950/20")
              }
            >
              <button
                type="button"
                data-testid={`battles-window-op-${op.key}`}
                onClick={() => goOperation(op)}
                className="block w-full text-start"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-text-1">
                    {op.kind === "raid" ? "⚔ " : op.kind === "glean" ? "🧹 " : "🛡 "}
                    {opLine(op)}
                  </span>
                  {op.phase === "fight" && (
                    <span className="report-blink h-2 w-2 shrink-0 rounded-full bg-ember" aria-hidden="true" />
                  )}
                </span>
                <span className="mt-1 block text-right text-xs font-bold uppercase tracking-wider text-ember-soft">
                  {opDoor(op)}
                </span>
              </button>
              {goThereDest && (
                <div className="mt-1.5">
                  <GoThereDoor
                    state={ctx!.state}
                    dest={goThereDest}
                    idPrefix={`battles-window-${op.key}`}
                    onGoThere={
                      ctx?.token && ctx?.onAction
                        ? (dest) => {
                            closeWindow(windowId);
                            ctx.onAction!(() => soloFlightFn({ data: { token: ctx.token!, ...goThereFnArgs(dest) } }), "go there");
                          }
                        : undefined
                    }
                  />
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}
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
