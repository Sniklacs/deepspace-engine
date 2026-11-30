// RalliesWindowBody — THE RALLIES WINDOW (owner 2026-11-20 22:57:
// a window where a player sees "rallies being called, rallies going
// on, things like that").
//
// Every rally standing in the player's world rides ONE list here —
// muster rallies and war rallies together, read through
// game/rallies-window.ts from the same state.rallies the boards
// read, so the window can never disagree with them. Many rallies
// run at once; the list holds them all. When none stand, the window
// says so in plain words — no rallies being called, none going on —
// and invites starting one.
//
// Rows are doors, each to the surface that already owns the work:
// a MUSTER rally's row opens its per-rally detail window (kind
// "rally" — roster, join, check-in, disband), a WAR rally's row
// walks the rally-board door to the Alliance page where its board
// stands (pledge / plan / launch). The Start door walks the same
// board door — creation lives there (location confirmed before
// anything starts), and this window invents no second form.
import { useEffect, useState } from "react";
import type { WindowCtx } from "./WindowHost";
import { useT } from "../i18n/I18n";
import { Icon } from "../icons";
import { ralliesWindowRows, type RalliesWindowRow } from "../../game/rallies-window";
import { rallyNoticesOf, rallyNoticeText } from "../../game/war/rally-muster";
import { allianceOf } from "../../game/war/alliances";
import { requestRallyBoard } from "../../game/rally-entry";
import { closeWindow, openWindow } from "../../game/windows/window-store";
import { sound } from "../../game/sound";

function clockLabel(ms: number): string {
  if (ms <= 0) return "0:00";
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

const CHIP_CLS: Record<string, string> = {
  calling: "border-amber-500/50 text-amber-300",
  transit: "border-sky-500/50 text-sky-300",
  field: "border-emerald-500/50 text-emerald-300",
  fighting: "border-ember/60 text-ember-soft",
};

export function RalliesWindowBody({ windowId, ctx }: { windowId: string; ctx: WindowCtx }) {
  const t = useT();
  const state = ctx.state;
  const me = state.gameId ?? "";
  // The 1 s tick is display-only (the Battles window pattern) so the
  // muster clocks and crossing countdowns move while the window stands.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const rows = ralliesWindowRows(state, Date.now());
  const notices = rallyNoticesOf(state);
  const [dismissed, setDismissed] = useState<ReadonlySet<number>>(new Set());
  const myAlliance = allianceOf(state, me);
  // BUTTON LAW: the Start door never disappears and never stands
  // dead. With no alliance it stays tappable, and the tap speaks the
  // gate in one plain line with a GO button beside it that walks
  // straight to where alliances are founded and joined.
  const [gateShown, setGateShown] = useState(false);

  const goBoard = () => {
    sound.click();
    closeWindow(windowId);
    requestRallyBoard();
  };
  const start = () => {
    if (!myAlliance) {
      sound.click();
      setGateShown(true);
      return;
    }
    goBoard();
  };
  const openRow = (row: RalliesWindowRow) => {
    sound.click();
    if (row.kind === "muster") {
      openWindow("rally", { key: row.id, props: { rallyId: row.id }, titleFallback: row.name });
    } else {
      closeWindow(windowId);
      requestRallyBoard();
    }
  };

  const chipOf = (row: RalliesWindowRow): { key: string; label: string; cls: string } =>
    row.fighting
      ? { key: "fighting", label: t("ralliesWin.stateFighting", "Fighting"), cls: CHIP_CLS.fighting }
      : row.stateKind === "calling"
        ? { key: "calling", label: t("ralliesWin.stateCalling", "Being called"), cls: CHIP_CLS.calling }
        : row.stateKind === "transit"
          ? { key: "transit", label: t("ralliesWin.stateCrossing", "Crossing"), cls: CHIP_CLS.transit }
          : { key: "field", label: t("ralliesWin.stateField", "In the field"), cls: CHIP_CLS.field };

  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3" data-testid="rallies-window-body">
      <p className="text-xs text-text-3">{t("ralliesWin.lead", "Rallies being called and rallies going on, all in one place.")}</p>

      {notices.map((n, i) =>
        dismissed.has(i) ? null : (
          <div
            key={i}
            className="flex items-start justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-xs text-amber-200"
            data-testid="rallies-window-notice"
          >
            <span>📯 {rallyNoticeText(n)}</span>
            <button type="button" className="text-amber-300" aria-label="Dismiss" onClick={() => setDismissed(new Set(dismissed).add(i))}>
              ✕
            </button>
          </div>
        ),
      )}

      <button
        type="button"
        data-testid="rallies-window-start"
        onClick={start}
        className="w-full rounded-lg border border-acc bg-acc/15 px-3 py-2 text-sm font-semibold text-acc transition-colors hover:bg-acc/25 active:scale-[0.99]"
      >
        📯 {t("ralliesWin.start", "Start a rally")}
      </button>
      {gateShown && !myAlliance && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2" data-testid="rallies-window-gate">
          <p className="text-xs text-amber-200">{t("ralliesWin.gateNoAlliance", "Rallies are called inside an alliance — you are not in one yet.")}</p>
          <button
            type="button"
            data-testid="rallies-window-gate-go"
            onClick={goBoard}
            className="mt-1.5 rounded bg-acc px-3 py-1.5 text-xs font-semibold text-white"
          >
            {t("ralliesWin.goAlliance", "Go to the Alliance hall")}
          </button>
        </div>
      )}

      {rows.map((row) => {
        const chip = chipOf(row);
        return (
          <button
            key={row.id}
            type="button"
            data-testid={`rallies-window-row-${row.id}`}
            onClick={() => openRow(row)}
            className="w-full rounded-lg border border-line bg-surf-2/60 p-3 text-start transition-colors hover:bg-surf-4 active:scale-[0.99]"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-text-1">📯 {row.name}</span>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${chip.cls}`}>
                {chip.label}
              </span>
            </span>
            <span className="mt-1 block text-xs text-text-2">
              {t("ralliesWin.caller", "Caller")}: <span className="text-text-1">{row.callerName}</span>
              {row.mine && <span className="text-text-3"> · {t("ralliesWin.you", "you")}</span>}
            </span>
            <span className="block text-xs text-text-2">
              {t("ralliesWin.where", "Where")}:{" "}
              <span className="text-text-1">
                {row.worldName ? `${row.worldName} · ` : ""}
                {row.whereLabel}
              </span>
            </span>
            {row.musterLabel && (
              <span className="block text-xs text-text-2">
                {t("rally.musterAt", "Muster")}: <span className="text-text-1">{row.musterLabel}</span>
              </span>
            )}
            <span className="block text-xs text-text-2">
              {row.seats != null
                ? t("ralliesWin.joinedSeats", "{n}/{seats} joined · {troops} troops", {
                    n: row.joinedCount,
                    seats: row.seats,
                    troops: row.joinedTroops.toLocaleString(),
                  })
                : t("ralliesWin.joinedLine", "{n} joined · {troops} troops", {
                    n: row.joinedCount,
                    troops: row.joinedTroops.toLocaleString(),
                  })}
              {row.joined && <span className="text-emerald-300"> · {t("ralliesWin.youreIn", "you're in")}</span>}
            </span>
            <span className="mt-1 flex items-center justify-between gap-2 text-xs">
              <span className="text-text-3">
                {row.stateKind === "calling" && <>⏱ {t("ralliesWin.zeroIn", "Zero in {clock}", { clock: clockLabel(row.msLeft) })}</>}
                {row.stateKind === "transit" && <>🚀 {t("ralliesWin.landsIn", "Lands in {clock}", { clock: clockLabel(row.msLeft) })}</>}
              </span>
              <span className="shrink-0 font-bold uppercase tracking-wider text-ember-soft">
                {row.kind === "muster" ? t("ralliesWin.openRally", "Open rally") : t("ralliesWin.openBoard", "Open the board")}
              </span>
            </span>
          </button>
        );
      })}

      {rows.length === 0 && (
        <div className="p-3 text-center" data-testid="rallies-window-empty">
          <Icon name="march" size={24} className="mx-auto text-ember-soft" />
          <p className="mt-2 text-sm font-medium text-text-1">{t("ralliesWin.noneCalled", "No rallies are being called.")}</p>
          <p className="mt-1 text-sm font-medium text-text-1">{t("ralliesWin.noneGoing", "No rallies are going on.")}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-text-3">{t("ralliesWin.invite", "Go ahead and start one.")}</p>
        </div>
      )}
    </div>
  );
}
