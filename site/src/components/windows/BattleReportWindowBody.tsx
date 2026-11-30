// BATTLE REPORT WINDOW — the after-action report as a real window
// (defect fix, Nov 19 2026; Window Law).
//
// The report used to be a fixed sheet inside the battle scene: it did
// not drag, its content did not scroll as one body, and its right edge
// slid under the side rail — the owner's photographs show the Actions
// column half-buried under the rail's buttons. Now it is a window in
// the same family as the Battles window: the WindowFrame drags,
// resizes, minimizes to a button and closes; the body scrolls; and it
// renders through the WindowHost, above the scene and its rail.
//
// The content is the sheet's own, view for view — actions (retry,
// re-challenge, report, save/watch replay, save formation), the
// report (per-squad casualties, confirmed kills, key moments, the
// order timeline), and the save form — with the same testids. The
// scene's verbs and mirrors reach the body through the report
// registry (game/war/battle-report-host.ts): squads/kills/orders are
// read from the scene UI store like every battle window; the verdict,
// key moments and the action closures ride the record. EXIT BATTLE
// stands in every view (the Exit Law), exactly as the sheet carried
// it.
import { useState, useSyncExternalStore } from "react";
import type { WindowInstance } from "../../game/windows/window-store";
import {
  battleReportRecord,
  battleReportsVersion,
  subscribeBattleReports,
} from "../../game/war/battle-report-host";
import {
  orderReceipt,
  sceneUIServerSnapshot,
  sceneUISnapshot,
  subscribeSceneUI,
} from "../../game/war/battle-scene-ui-store";
import { defaultBattleName } from "../../game/war/battle-replays";

/** The sheet's own stamp: T+02:34. */
function fmtClock(tS: number): string {
  const m = Math.floor(Math.max(0, tS) / 60);
  const s = Math.floor(Math.max(0, tS) % 60);
  return `T+${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const TILE =
  "rounded-lg border border-white/15 bg-black/60 px-2 py-2.5 text-[11px] font-bold text-zinc-200 active:scale-[0.97]";

export function BattleReportWindowBody({ win }: { win: WindowInstance }) {
  useSyncExternalStore(subscribeBattleReports, battleReportsVersion, battleReportsVersion);
  const ui = useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  const rec = battleReportRecord(win.props.battleId);
  const [view, setView] = useState<"actions" | "report" | "save">("actions");
  const [saveName, setSaveName] = useState("");
  const [saveWithReplay, setSaveWithReplay] = useState(true);
  const [saveDest, setSaveDest] = useState<"personal" | "doctrine">("personal");
  const [savedDest, setSavedDest] = useState<"personal" | "doctrine" | null>(null);

  if (!rec) {
    return (
      <div className="p-3 text-[12px] leading-snug text-zinc-300" data-testid="battle-report-gone">
        This battle&rsquo;s report is gone — the battle has left the field. Close the window; the
        war keeps the result.
      </div>
    );
  }

  const replayId = rec.replayId();
  const replaySaved = rec.replaySaved();
  const moments = rec.keyMoments();

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3" data-testid="battle-result-sheet">
      <p
        className="text-center text-sm font-extrabold tracking-wide"
        style={{ color: rec.verdict === "attacker" ? "#34d399" : "#f87171" }}
      >
        {rec.verdict === "attacker"
          ? `${rec.attackerName.toUpperCase()} HOLDS THE FIELD`
          : "THE DEFENSE HELD — RAID FAILED"}
      </p>

      {view === "actions" && (
        <div className="mt-3 grid grid-cols-3 gap-1.5" data-testid="battle-actions">
          <button type="button" onClick={rec.actions.retry} data-testid="battle-retry" className={TILE}>
            🔁<br />Retry
          </button>
          <button
            type="button"
            onClick={rec.actions.rechallenge}
            data-testid="battle-rechallenge"
            aria-label="Re-challenge — same forces, new field"
            className={TILE}
          >
            ⚔️<br />Re-challenge
          </button>
          <button type="button" onClick={() => setView("report")} data-testid="battle-report" className={TILE}>
            📋<br />Report
          </button>
          {!replaySaved ? (
            <button
              type="button"
              onClick={rec.actions.saveReplay}
              data-testid="battle-save-replay"
              disabled={!replayId}
              className={`${TILE} disabled:opacity-40`}
            >
              💾<br />Save replay
            </button>
          ) : (
            <span className="rounded-lg border border-emerald-400/30 bg-emerald-950/40 px-2 py-2.5 text-center text-[11px] font-bold text-emerald-200">
              ✓<br />{rec.pvp ? "Auto-saved" : "Saved"}
            </span>
          )}
          <button
            type="button"
            onClick={rec.actions.watchReplay}
            data-testid="battle-watch-replay"
            disabled={!replayId}
            className={`${TILE} disabled:opacity-40`}
          >
            🎬<br />Watch replay
          </button>
          {rec.canSaveFormation && savedDest === null ? (
            <button
              type="button"
              onClick={() => {
                setSaveName((cur) => cur || defaultBattleName(rec.sceneName));
                setView("save");
              }}
              data-testid="battle-save-formation"
              className="rounded-lg border border-amber-300/40 bg-amber-950/50 px-2 py-2.5 text-[11px] font-bold text-amber-200 active:scale-[0.97]"
            >
              📚<br />Save formation
            </button>
          ) : savedDest !== null ? (
            <span className="rounded-lg border border-emerald-400/30 bg-emerald-950/40 px-2 py-2.5 text-center text-[11px] font-bold text-emerald-200">
              ✓<br />Saved
            </span>
          ) : (
            <span className="rounded-lg border border-white/10 bg-black/40 px-2 py-2.5 text-center text-[11px] text-zinc-500">
              📚<br />Save N/A
            </span>
          )}
        </div>
      )}

      {view === "report" && (
        <div className="mt-3" data-testid="battle-report-view">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
              After-action report
            </p>
            <button
              type="button"
              onClick={() => setView("actions")}
              className="text-[11px] font-semibold text-zinc-400 underline"
            >
              ← Actions
            </button>
          </div>
          {/* per-squad casualties — the numbers Hans watched tick up */}
          <div className="space-y-1">
            {[...ui.squads]
              .sort((a, b) => b.total - b.alive - (a.total - a.alive))
              .map((s) => {
                const dead = Math.max(0, s.total - s.alive);
                const frac = s.total > 0 ? dead / s.total : 0;
                return (
                  <div key={s.id} className="flex items-center gap-2 text-[11px]">
                    <span className="w-20 flex-none truncate font-semibold text-zinc-200">{s.name}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-red-500/80"
                        style={{ width: `${Math.round(frac * 100)}%` }}
                      />
                    </div>
                    <span className="w-16 flex-none text-right tabular-nums text-zinc-400">
                      <span className="text-emerald-300">{s.alive}</span>/{s.total}
                      {dead > 0 && <span className="ml-1 font-bold text-red-400">−{dead}</span>}
                    </span>
                  </div>
                );
              })}
          </div>
          <p className="mt-2 text-[11px] text-zinc-400">
            Confirmed down: <span className="font-bold text-amber-300">{ui.kills.attacker}✕</span> theirs ·{" "}
            <span className="font-bold text-red-400">{ui.kills.defender}✕</span> yours ·{" "}
            {fmtClock(rec.durationS())} of battle.
          </p>
          {/* key moments */}
          {moments.length > 0 && (
            <div className="mt-2">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                Key moments
              </p>
              <ul className="space-y-0.5">
                {moments.map((c) => (
                  <li key={c.id} className="text-[11px] text-zinc-300">
                    <span className="tabular-nums text-zinc-500">{fmtClock(c.atS)}</span> — {c.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* order timeline */}
          {ui.orderLog.length > 0 && (
            <div className="mt-2">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                Orders
              </p>
              <ul className="space-y-0.5">
                {ui.orderLog.slice(0, 12).map((o) => (
                  <li key={o.id} className="text-[11px] text-zinc-400">
                    {orderReceipt(o).text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {view === "save" && savedDest === null && (
        <div className="mt-3" data-testid="battle-save-view">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
              Save formation
            </p>
            <button
              type="button"
              onClick={() => setView("actions")}
              className="text-[11px] font-semibold text-zinc-400 underline"
            >
              ← Actions
            </button>
          </div>
          <p className="mb-2 text-[11px] text-zinc-400">
            Captures this battle&rsquo;s squads, composition, and starting positions — every saved
            formation needs a name so it&rsquo;s findable later.
          </p>
          <label
            htmlFor="battle-save-name"
            className="mb-1 block text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400"
          >
            Formation name
          </label>
          <input
            id="battle-save-name"
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder={defaultBattleName(rec.sceneName)}
            maxLength={40}
            data-testid="battle-save-name"
            className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-zinc-600"
          />
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12px] text-zinc-200">
            <input
              type="checkbox"
              checked={saveWithReplay}
              onChange={(e) => setSaveWithReplay(e.target.checked)}
              data-testid="battle-save-with-replay"
              className="h-4 w-4 accent-amber-500"
            />
            🎬 Save replay with this formation
          </label>
          {rec.canSaveDoctrine && (
            <div className="mt-2 flex gap-1.5" data-testid="battle-save-dest">
              <button
                type="button"
                onClick={() => setSaveDest("personal")}
                aria-pressed={saveDest === "personal"}
                className={`flex-1 rounded-lg border px-2 py-2 text-[11px] font-bold ${
                  saveDest === "personal"
                    ? "border-amber-300/50 bg-amber-950/50 text-amber-200"
                    : "border-white/15 bg-black/50 text-zinc-400"
                }`}
              >
                📚 My war room
              </button>
              <button
                type="button"
                onClick={() => setSaveDest("doctrine")}
                aria-pressed={saveDest === "doctrine"}
                className={`flex-1 rounded-lg border px-2 py-2 text-[11px] font-bold ${
                  saveDest === "doctrine"
                    ? "border-amber-300/50 bg-amber-950/50 text-amber-200"
                    : "border-white/15 bg-black/50 text-zinc-400"
                }`}
              >
                📜 Alliance doctrine
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              rec.actions.saveFormation({ name: saveName, withReplay: saveWithReplay, dest: saveDest });
              setSavedDest(saveDest);
            }}
            disabled={!saveName.trim()}
            data-testid="battle-save-confirm"
            className="mt-2 w-full rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-40"
          >
            {saveDest === "doctrine" ? "📜 Save as doctrine" : "📚 Save formation"}
          </button>
          {!saveName.trim() && (
            <p className="mt-1 text-center text-[11px] text-zinc-500">
              Name it — no unnamed formations.
            </p>
          )}
        </div>
      )}
      {savedDest !== null && (
        <p className="mt-3 text-center text-xs font-semibold text-emerald-300" data-testid="warroom-saved-flag">
          ✓ {savedDest === "doctrine" ? "Saved to the alliance doctrine library." : "Saved in the war room — locked down and ready to deploy."}
        </p>
      )}

      {/* THE EXIT (Exit Law, owner 2026-10-13): the report carries its
          own door in EVERY view — Retry and Re-challenge may never be
          the only ways out of a finished battle. */}
      <button
        type="button"
        onClick={rec.actions.exit}
        data-testid="battle-result-exit"
        aria-label="Exit the battle"
        className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-lg border border-white/25 bg-white/10 px-4 text-[12px] font-extrabold uppercase tracking-wider text-white active:scale-[0.98]"
      >
        🚪 Exit battle
      </button>
    </div>
  );
}
