// WarBoard — THE BATTLE PAGE'S HEAD (owner, Nov 26 2026: the
// battle page IS the war board). ONE GLANCE, SEE IT ALL: every
// rally and fight going on (matchup, per-side percentages, the
// balance bar), every reinforcement call, the reinforcements
// already posted, what's happened lately, and the door to the
// arena — each posting a door, one tap to its detail below. The
// derivation is game/war/war-board.ts (pure, pinned); this is
// only its paint. The glance answers "how's my war going" by
// itself; the detail stays one tap below, unchanged.

import { useT } from "./i18n/I18n";
import type { WarBoardPostings } from "../game/war/war-board";

export interface WarBoardProps {
  postings: WarBoardPostings;
  now: number;
  onSelect: (battleId: string) => void;
  /** A recent fight's door is its after-action report (the
   *  detail list below holds only live battles). Absent = the
   *  recent rows stand as reads, never dead buttons. */
  onSelectRecent?: (battleId: string) => void;
  /** The arena door — handed in by the host (the play route's
   *  tab switch). Absent = no door painted, never a dead button. */
  onOpenArena?: () => void;
}

const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;

function balanceClass(balance01: number): string {
  if (balance01 > 0.52) return "bg-emerald-400";
  if (balance01 < 0.48) return "bg-red-500";
  return "bg-amber-400";
}

export function WarBoard({ postings, now, onSelect, onSelectRecent, onOpenArena }: WarBoardProps) {
  const t = useT();
  const { fights, calls, reinforcements, recent } = postings;
  const quiet = fights.length === 0 && calls.length === 0 && reinforcements.length === 0 && recent.length === 0;
  return (
    <section data-testid="war-board" className="space-y-3 rounded-xl border border-line bg-surf-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold uppercase tracking-wider text-text-1">
          {t("warboard.title", "War board")}
        </h3>
        {onOpenArena && (
          <button
            type="button"
            data-testid="war-board-arena-door"
            onClick={onOpenArena}
            className="rounded-lg border border-amber-400/40 bg-black/40 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-200 hover:bg-black/60"
          >
            {t("warboard.arenaDoor", "🏟 To the arena")}
          </button>
        )}
      </div>

      {quiet && (
        <p className="text-xs text-text-3">{t("warboard.quiet", "No fights on your fronts.")}</p>
      )}

      {fights.length > 0 && (
        <div className="space-y-2" data-testid="war-board-fights">
          {fights.map((f) => (
            <button
              key={f.battleId}
              type="button"
              data-testid="war-board-fight"
              onClick={() => onSelect(f.battleId)}
              className="block w-full rounded-lg border border-line bg-surf-3/60 p-3 text-start hover:bg-surf-4"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-text-1">
                  {f.kind === "rally" ? t("warboard.rally", "🚩 Rally") : t("warboard.fight", "⚔ Fight")} · {f.zoneName}
                </span>
                {f.aidAwaiting > 0 && (
                  <span className="rounded bg-red-950/70 px-1.5 py-0.5 text-[11px] font-bold text-red-200">
                    {t("warboard.aidAwaiting", "📣 {n} calling for aid", { n: f.aidAwaiting })}
                  </span>
                )}
              </span>
              <span className="mt-0.5 block text-[13px] text-text-2">
                {t("warboard.matchup", "{attacker} vs {defender}", { attacker: f.attackerName, defender: f.defenderName })}
              </span>
              <span className="mt-1 block text-[12px] font-medium text-text-2">
                {f.attackerName} {pct(f.attackerHealth01)} · {f.defenderName} {pct(f.defenderHealth01)}
              </span>
              {/* THE BALANCE BAR: my share of the standing health.
                  Past center is winning, short of it is losing —
                  read at a glance, no detail needed. */}
              <span className="relative mt-1.5 block h-2.5 overflow-hidden rounded bg-white/10">
                <span
                  data-balance-fill
                  className={`block h-full ${balanceClass(f.balance01)}`}
                  style={{ width: pct(f.balance01) }}
                />
                <span className="absolute left-1/2 top-0 h-full w-px bg-white/50" />
              </span>
              <span className="mt-1 block text-[11px] font-semibold text-text-3">
                {f.balance01 > 0.52
                  ? t("warboard.winning", "Winning")
                  : f.balance01 < 0.48
                    ? t("warboard.losing", "Losing")
                    : t("warboard.even", "Even")}
                {f.myHeroNames.length > 0 &&
                  ` · ${t("warboard.heroesLine", "Your heroes: {names}", { names: f.myHeroNames.join(", ") })}`}
              </span>
            </button>
          ))}
        </div>
      )}

      {calls.length > 0 && (
        <div className="space-y-1.5" data-testid="war-board-calls">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-3">
            {t("warboard.callsTitle", "Reinforcement calls")}
          </p>
          {calls.map((c) => (
            <button
              key={`${c.battleId}-${c.callerSide}`}
              type="button"
              data-testid="war-board-call"
              onClick={() => onSelect(c.battleId)}
              className="block w-full rounded-lg border border-red-300/30 bg-red-950/30 p-2.5 text-start hover:bg-red-950/50"
            >
              <span className="text-[13px] text-text-1">
                {t("warboard.callLine", "📣 {caller} calls for aid — {zone}", { caller: c.callerName, zone: c.zoneName })}
                {c.mine && ` · ${t("warboard.yourCall", "your call")}`}
              </span>
            </button>
          ))}
        </div>
      )}

      {reinforcements.length > 0 && (
        <div className="space-y-1.5" data-testid="war-board-reinforcements">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-3">
            {t("warboard.reinforcementsTitle", "Reinforcements")}
          </p>
          {reinforcements.map((r) => (
            <button
              key={`${r.battleId}-${r.responderName}-${r.arrivalAt}`}
              type="button"
              data-testid="war-board-reinforcement"
              onClick={() => onSelect(r.battleId)}
              className="block w-full rounded-lg border border-line bg-surf-3/60 p-2.5 text-start hover:bg-surf-4"
            >
              <span className="text-[13px] text-text-1">
                {t("warboard.reinforcementLine", "🛡 {responder} — {troops} troops to {zone}", {
                  responder: r.responderName,
                  troops: r.troops,
                  zone: r.zoneName,
                })}
                {" · "}
                {r.status === "arrived"
                  ? t("warboard.arrived", "arrived")
                  : t("warboard.enRoute", "lands in {min} min", { min: Math.max(0, Math.round((r.arrivalAt - now) / 60000)) })}
              </span>
            </button>
          ))}
        </div>
      )}

      {recent.length > 0 && (
        <div className="space-y-1.5" data-testid="war-board-recent">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-3">
            {t("warboard.recentTitle", "Lately")}
          </p>
          {recent.map((r) => {
            const row = (
              <span className="flex items-center justify-between gap-2 text-[13px] text-text-2">
                <span>
                  {t("warboard.matchup", "{attacker} vs {defender}", { attacker: r.attackerName, defender: r.defenderName })} · {r.zoneName}
                </span>
                <span
                  className={`font-bold ${r.outcome === "won" ? "text-emerald-300" : r.outcome === "lost" ? "text-red-300" : "text-amber-200"}`}
                >
                  {r.outcome === "won"
                    ? t("warboard.won", "Won")
                    : r.outcome === "lost"
                      ? t("warboard.lost", "Lost")
                      : t("warboard.standoff", "Standoff")}
                </span>
              </span>
            );
            return onSelectRecent ? (
              <button
                key={r.battleId}
                type="button"
                data-testid="war-board-recent-row"
                onClick={() => onSelectRecent(r.battleId)}
                className="block w-full rounded-lg border border-line bg-surf-3/40 p-2.5 text-start hover:bg-surf-4"
              >
                {row}
              </button>
            ) : (
              <div key={r.battleId} data-testid="war-board-recent-row" className="rounded-lg border border-line bg-surf-3/40 p-2.5">
                {row}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
