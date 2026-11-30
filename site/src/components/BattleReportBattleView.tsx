// BattleReportBattleView — THE BATTLE AS THE DESIGN READS IT, opened
// from its report (owner, Nov 29 2026: the battlefield report is
// linked to the upgraded new battle design, so the report can be
// READ that way — and the view carries a Back button back along the
// path it came from).
//
// The view stacks IN PLACE above the surface that opened it — the
// BattleSceneFullscreen pattern — and the surface underneath never
// unmounts: its open report, its scroll, its seat stand untouched,
// so Back lands the player exactly where he came from, on the same
// report (the Wire law). The origin rides in as data and names the
// Back button (game/battle-report-link.ts).
//
// THE READ, truest first — never a fake replay:
//   · a captured keyframe replay stands → the design's own replay
//     player (BattleReplayViewer) plays the fight as it was fought;
//   · else the battle's record stands → the plan-driven field view
//     (BattleReplay) renders the fight from the battle's own record;
//   · else the filed ledger alone → the sides laid out as the design
//     presents a fight, with the decisions trail.
// And through every read, the ledger's RELIC TRIBUTES stand beside
// the fight, grouped by side — the report's lines reading against
// the battle as fought. (Before this view, no surface rendered the
// tributes at all.)
import { useMemo, useState } from "react";
import type { GameState } from "../game/types";
import {
  backKeyForOrigin,
  resolveBattleRead,
  tributesBySide,
  type BattleReportOrigin,
} from "../game/battle-report-link";
import type { BattleReport, BattleSide } from "../game/war/war-types";
import BattleReplay from "./BattleReplay";
import { BattleReplayViewer } from "./BattleScene/BattleReplayViewer";
import { useT } from "./i18n/I18n";
import { Bdi } from "./ui/Bdi";
import { sound } from "../game/sound";

/** The sheet's own stamp: T+02:34 (BattleReportWindowBody's precedent). */
function fmtClock(ms: number): string {
  const totalS = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalS / 60);
  const s = totalS % 60;
  return `T+${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function SideBlock({ report, side }: { report: BattleReport; side: BattleSide }) {
  const t = useT();
  const s = report[side];
  return (
    <div className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
      <p className={`truncate text-[13px] font-bold ${side === "attacker" ? "text-orange-200" : "text-sky-200"}`}>
        <Bdi>{s.colonyName}</Bdi>
      </p>
      <p className="mt-0.5 text-[11px] leading-snug text-gray-300">
        {t("brbattle.sideLine", "{heroes} · {troops} troops", {
          heroes: s.heroNames.join(", ") || t("battles.noSquad", "no squad"),
          troops: s.troops,
        })}
      </p>
      <p className="text-[11px] leading-snug text-gray-400">
        {t("brbattle.sideFacts", "Power {power} · casualties {casualties}", {
          power: s.power,
          casualties: s.casualties,
        })}
      </p>
    </div>
  );
}

export default function BattleReportBattleView({
  state,
  origin,
  onBack,
}: {
  state: GameState;
  origin: BattleReportOrigin;
  /** Back — walk the exact path home to the report that opened this. */
  onBack: () => void;
}) {
  const t = useT();
  const read = useMemo(() => resolveBattleRead(state, origin.battleId), [state, origin.battleId]);
  const [watchingCapture, setWatchingCapture] = useState(false);

  const back = () => {
    sound.click();
    onBack();
  };

  const ledger = read?.ledger ?? null;
  const battle = read?.battle ?? null;
  const capture = read?.capture ?? null;

  const zoneName =
    ledger?.zoneName || battle?.zoneName || capture?.name || ledger?.zoneId || battle?.zoneId || "";
  const attackerName = ledger?.attacker.colonyName || battle?.attacker.colonyName || capture?.attackerName || "?";
  const defenderName = ledger?.defender.colonyName || battle?.defender.colonyName || capture?.defenderName || "?";

  const outcomeLine = (() => {
    const outcome = ledger?.outcome ?? battle?.result?.outcome;
    if (outcome === "attacker_victory") return t("battles.reportAttackerWins", "{name} wins", { name: attackerName });
    if (outcome === "defender_victory") return t("battles.reportDefenderHolds", "{name} holds", { name: defenderName });
    if (outcome === "standoff") return t("battles.reportStandoff", "Standoff — both sides break off");
    if (capture?.victor === "attacker") return t("battles.reportAttackerWins", "{name} wins", { name: attackerName });
    if (capture?.victor === "defender") return t("battles.reportDefenderHolds", "{name} holds", { name: defenderName });
    return null;
  })();

  const tributes = tributesBySide(ledger);
  const hasTributes = tributes.attacker.length > 0 || tributes.defender.length > 0;

  return (
    <div
      data-testid="brbattle-view"
      className="fixed inset-0 z-[80] overflow-y-auto bg-[#07070c]"
      role="dialog"
      aria-modal="true"
      aria-label={zoneName}
    >
      <div className="mx-auto max-w-4xl space-y-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            data-testid="brbattle-back"
            onClick={back}
            className="shrink-0 rounded-lg border border-white/20 bg-white/[0.06] px-3 py-2 text-xs font-bold text-gray-100 transition hover:bg-white/[0.12] active:scale-95"
          >
            {t(backKeyForOrigin(origin), origin.surface === "battles-log" ? "← Back to the battle log" : "← Back to the report")}
          </button>
          <div className="min-w-0 text-end">
            <h2 className="truncate text-base font-bold text-gray-50">
              {t("aar.battleTitle", "Battle — {zone}", { zone: zoneName })}
            </h2>
            <p className="truncate text-xs text-gray-300">
              {t("aar.battleSidesLine", "{attacker} vs {defender}", { attacker: attackerName, defender: defenderName })}
              {outcomeLine ? <span className="text-gray-100"> · {outcomeLine}</span> : null}
            </p>
          </div>
        </div>

        {!read ? (
          <p data-testid="brbattle-gone" className="text-[13px] leading-snug text-gray-300">
            {t("brbattle.gone", "This battle's record is gone — the war keeps the result, and its report stands where you left it.")}
          </p>
        ) : (
          <>
            {/* THE FIGHT — the truest read that stands. */}
            {capture ? (
              <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                <p className="text-[12px] leading-snug text-gray-300">
                  {t(
                    "brbattle.captureNote",
                    "The scene captured this fight as it was fought — the replay is the battle itself, not a retelling.",
                  )}
                </p>
                <button
                  type="button"
                  data-testid="brbattle-watch-capture"
                  onClick={() => {
                    sound.click();
                    setWatchingCapture(true);
                  }}
                  className="mt-2 rounded-lg border border-red-300/50 bg-red-400/15 px-4 py-2 text-sm font-bold text-red-100 transition hover:bg-red-400/25 active:scale-95"
                >
                  ▶ {t("brbattle.watchCapture", "Watch the captured replay")}
                </button>
              </div>
            ) : battle ? (
              <div data-testid="brbattle-field">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  {t("brbattle.fieldRead", "The field, from the battle's own record")}
                </p>
                <BattleReplay battle={battle} />
              </div>
            ) : null}

            {/* THE FILED RECORD — sides as the design presents a fight,
                the decisions trail, and the tributes against it. */}
            {ledger && (
              <div className="space-y-3" data-testid="brbattle-ledger">
                <div className="flex flex-wrap gap-2">
                  <SideBlock report={ledger} side="attacker" />
                  <SideBlock report={ledger} side="defender" />
                </div>

                {ledger.decisions.length > 0 && (
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                      {t("brbattle.decisionsTitle", "Decisions, in the order they were given")}
                    </h3>
                    <ul className="mt-1 space-y-0.5">
                      {ledger.decisions.map((d, i) => (
                        <li key={i} className="text-[12px] leading-snug text-gray-300">
                          <span className="text-gray-500">{fmtClock(d.issuedAt - ledger.startedAt)}</span>{" "}
                          <Bdi>{d.side === "attacker" ? attackerName : defenderName}</Bdi> — {d.action}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {hasTributes && (
                  <div data-testid="brbattle-tributes">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                      {t("brbattle.tributesTitle", "Relic tributes — what the relics did in this fight")}
                    </h3>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {(["attacker", "defender"] as const).map((side) =>
                        tributes[side].length > 0 ? (
                          <div key={side} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                            <p className={`truncate text-[12px] font-bold ${side === "attacker" ? "text-orange-200" : "text-sky-200"}`}>
                              <Bdi>{side === "attacker" ? attackerName : defenderName}</Bdi>
                            </p>
                            <ul className="mt-1 space-y-1.5">
                              {tributes[side].map((line, i) => (
                                <li key={`${line.relicId}-${i}`} className="text-[12px] leading-snug text-gray-200">
                                  <span className="font-semibold text-amber-100">
                                    <Bdi>{line.relicName}</Bdi>
                                  </span>{" "}
                                  — {line.line}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null,
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {watchingCapture && capture && (
        <BattleReplayViewer
          replay={capture}
          title={capture.name}
          onClose={() => setWatchingCapture(false)}
        />
      )}
    </div>
  );
}
