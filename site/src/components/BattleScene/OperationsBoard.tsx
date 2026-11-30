// OPERATIONS BOARD — the War Room's FRONT BOARD (owner, Nov 13 2026
// 22:31 + 22:41). "First line always YOU" — where the commander
// stands, with a door home. Then every live thing, each row a door:
//   · CROSSINGS in flight, live countdowns — the row's tap opens
//     the crossing's MANIFEST (the CrossingStack: the transit line's
//     own rows + card, the one read, reused whole — never a second
//     rendering of what a crossing is).
//   · BOOTS ABROAD — raid parties touched down and fighting, and
//     gleaning crews working a husk: the row is the door to the
//     party (the crossing-return signal, the same door the Battles
//     window's rows walk: the world desk answers on the party's own
//     panel).
//   · BATTLES RUNNING on his fronts: tapping OPENS the fight — the
//     host's battle door (requestBattleEntry + the Battles tab),
//     the Battles window's Join exactly.
// Then the count line: "Operations running: n" — the board COUNTS,
// never caps (no operations cap exists anywhere in the game; the
// engine runs as many as the player fields).
//
// The Battles window is this board's anywhere face — both read the
// same derivations (game/ops-board.ts composes game/crossings.ts +
// game/battles-window.ts), so the two doors can never disagree.
//
// A page front, not a modal (the Window Law): it stands as the War
// Room's first tab, raises nothing, and every door either routes
// through the standing signals or the host's own callbacks.
import { useEffect, useState } from "react";
import type { GameState } from "../../game/types";
import { opsBoard } from "../../game/ops-board";
import { presenceStandLine } from "../../game/presence";
import { requestCrossingReturn } from "../../game/crossing-return";
import { fmtClock } from "../../game/battle-decisions";
import { fmtEtaMs } from "../../game/system-view";
import { sound } from "../../game/sound";
import { useT } from "../i18n/I18n";
import { CrossingStack } from "../TransitLine";
import GoThereDoor, { type GoThereDest } from "../GoThereDoor";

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

export interface OperationsBoardProps {
  state: GameState;
  /** The battle door (the Battles window's Join): the host closes
   *  the room and walks the battle-entry path. Absent = battle rows
   *  render as read-only truth (a host without the door). */
  onEnterBattle?: (battleId: string) => void;
  /** The YOU line's door home — the host walks it (the Cradle). */
  onGoHome?: () => void;
  /** Fires after a crossing manifest's go-door routes, so a host
   *  standing over the shell can fold itself (the CrossingStack
   *  contract — the ArrivalPage precedent). */
  onNavigate?: () => void;
  /** GO THERE (owner, Nov 14 2026): the third door on a boots-
   *  abroad row — the man himself crosses to the party. Absent =
   *  the door explains itself (the Button Law), never vanishes. */
  onGoThere?: (dest: GoThereDest) => void;
}

export function OperationsBoard({ state, onEnterBattle, onGoHome, onNavigate, onGoThere }: OperationsBoardProps) {
  const t = useT();
  // A 1 s local tick — DISPLAY only: the crossings' and battles'
  // truth is the server's stamps in state; this just re-reads them
  // so the countdowns move (the Battles-window pattern).
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const board = opsBoard(state, Date.now());
  const you = board.you;
  const youLine =
    you.kind === "crossing"
      ? t("opsboard.youCrossing", "You — crossing to {world}", { world: you.toWorldName })
      : you.kind === "stand"
        ? (presenceStandLine(you.view, t) ?? t("opsboard.youField", "You — in the field"))
        : t("opsboard.youHome", "You — home at {colony} · {world}", { colony: you.colonyName, world: you.worldName });

  return (
    <div className="space-y-3" data-testid="warroom-ops">
      {/* YOU — always the first line, with the door home. */}
      <div
        className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/40 bg-amber-400/10 p-3"
        data-testid="warroom-ops-you"
      >
        <p className="min-w-0 truncate text-sm font-semibold text-amber-100">
          {you.kind === "crossing" ? "🚀 " : you.kind === "stand" ? "🧍 " : "🏠 "}
          {youLine}
        </p>
        <button
          type="button"
          data-testid="warroom-ops-home"
          onClick={() => {
            sound.click();
            onGoHome?.();
          }}
          className="shrink-0 rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-100 transition hover:bg-amber-400/25 active:scale-95"
        >
          {t("opsboard.homeDoor", "Home")} ›
        </button>
      </div>

      <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400" data-testid="warroom-ops-count">
        {t("opsboard.count", "Operations running: {n}", { n: board.count })}
      </p>

      {board.crossings.length > 0 && (
        <div className="space-y-1.5" data-testid="warroom-ops-crossings">
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-400">
            {t("opsboard.crossingsHead", "Crossings")}
          </h3>
          {/* The transit line's own stack: tap a row → its manifest;
              the manifest's door routes to the owning surface. */}
          <CrossingStack
            state={state}
            cardBelow
            idPrefix="opsboard"
            rootClassName="flex flex-col items-stretch gap-1.5"
            onNavigate={onNavigate}
          />
        </div>
      )}

      {board.fights.length > 0 && (
        <div className="space-y-1.5" data-testid="warroom-ops-fights">
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-400">
            {t("opsboard.bootsHead", "Boots abroad")}
          </h3>
          {board.fights.map((f) => (
            <div
              key={f.key}
              className={
                "rounded-lg border p-3 transition-colors " +
                (f.phase === "work"
                  ? "border-sky-400/30 bg-sky-950/20"
                  : "border-red-400/40 bg-red-950/25")
              }
            >
              <button
                type="button"
                data-testid={`warroom-ops-fight-${f.raidId}`}
                onClick={() => {
                  sound.click();
                  if (f.raidId) requestCrossingReturn({ kind: "raid", raidId: f.raidId });
                  onNavigate?.();
                }}
                className="block w-full text-start"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-zinc-100">
                    {f.kind === "glean" ? "🧹 " : "⚔ "}
                    {f.kind === "glean"
                      ? f.targetLabel
                        ? t("ops.gleanWorking", "Gleaning at {target} — the crew is working the husk · {eta} left", { target: f.targetLabel, eta: fmtEtaMs(f.msLeft) })
                        : t("ops.gleanWorkingAnon", "Gleaning — the crew is working the husk · {eta} left", { eta: fmtEtaMs(f.msLeft) })
                      : f.targetLabel
                        ? t("ops.raidFightTarget", "Raid on {target} — the fight is ON at {world}", { target: f.targetLabel, world: f.targetWorldName })
                        : t("ops.raidFight", "Raid — the fight is ON at {world}", { world: f.targetWorldName })}
                  </span>
                  {f.phase === "fight" && (
                    <span className="report-blink h-2 w-2 shrink-0 rounded-full bg-ember" aria-hidden="true" />
                  )}
                </span>
                <span className="mt-1 block text-right text-xs font-bold uppercase tracking-wider text-ember-soft">
                  {f.kind === "glean" ? t("ops.goToParty", "Go to the party") : t("ops.joinFight", "Join the fight")}
                </span>
              </button>
              {/* GO THERE (owner, Nov 14 2026): the third door —
                  the man himself crosses to this party and stands
                  on the target colony's own section. */}
              {f.raidId && (
                <div className="mt-2">
                  <GoThereDoor
                    state={state}
                    dest={{ raidId: f.raidId }}
                    idPrefix={`opsboard-fight-${f.raidId}`}
                    onGoThere={onGoThere}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {board.battles.length > 0 && (
        <div className="space-y-1.5" data-testid="warroom-ops-battles">
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-400">
            {t("opsboard.battlesHead", "Battles running")}
          </h3>
          {board.battles.map((r) => {
            const chip = CHIP_META[r.chip] ?? CHIP_META.stalemate;
            return (
              <button
                key={r.id}
                type="button"
                data-testid={`warroom-ops-battle-${r.id}`}
                onClick={() => {
                  sound.click();
                  onEnterBattle?.(r.id);
                }}
                className="w-full rounded-lg border border-white/10 bg-zinc-900/60 p-3 text-start transition-colors hover:bg-zinc-800/70"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-zinc-100">{r.zone}</span>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${chip.cls}`}>
                    {t(CHIP_KEY[r.chip] ?? "battles.chipStalemate", chip.label)}
                  </span>
                </span>
                <span className="mt-1 block text-xs text-zinc-400">
                  {r.attackerName} <span className="text-zinc-500">{t("battles.vs", "vs")}</span> {r.defenderName}
                </span>
                <span className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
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
        </div>
      )}

      {board.count === 0 && (
        <div className="rounded-xl border border-dashed border-zinc-700 p-4 text-center" data-testid="warroom-ops-empty">
          <p className="text-xs font-medium text-zinc-300">{t("opsboard.none", "No operations running.")}</p>
          <p className="mx-auto mt-1 max-w-md text-[11px] text-zinc-500">
            {t("opsboard.noneNote", "Crossings, raids, rallies and battles stand here while they run — as many as you can field.")}
          </p>
        </div>
      )}
    </div>
  );
}
