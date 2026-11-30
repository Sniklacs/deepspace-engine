// ProbeReportsShelf — THE PROBE REPORT ARCHIVE'S SHELF (owner, Nov
// 13 2026). Every report a probe ever brought home is FILED here —
// grouped by planet, newest first, each one re-openable any time to
// the full report (every charted site, not the sheet's first six)
// with its three doors standing on it (ReportDoors). The filing
// itself happens at collect time in worldmap.collectProbe; this is
// only the reading side, and it lives in the world desk beside the
// Probe Station — the desk is where the world's paperwork already
// stands, reached by the desk's own door, closed by its own exit.
import { useState } from "react";
import type { GameState } from "../game/types";
import { archivedReportsByWorld } from "../game/report-archive";
import { planetDefById } from "../game/system-view";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import { useLang, useT } from "./i18n/I18n";
import ReportDoors from "./ReportDoors";
import { sound } from "../game/sound";
import { Bdi } from "./ui/Bdi";

export default function ProbeReportsShelf({
  state,
  onFlyThere,
  onRaidReport,
  onRallyReport,
}: {
  state: GameState;
  onFlyThere?: (serverId: string) => void;
  /** The raid door: focus the raid desk on the report's world. */
  onRaidReport?: (serverId: string) => void;
  /** The rally door: the muster board, preset to the report's world. */
  onRallyReport?: (serverId: string) => void;
}) {
  const t = useT();
  const lang = useLang();
  const [openId, setOpenId] = useState<string | null>(null);
  const groups = archivedReportsByWorld(state.worldMap);
  const homeWorldId = WORLD_CONFIG_PUBLIC.worldId;
  const worldName = (serverId: string) =>
    planetDefById(serverId, homeWorldId)?.name ?? serverId;
  const filedLine = (at: number) =>
    t("reports.filedOn", "Filed {date}", {
      date: new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(new Date(at)),
    });
  const countsLine = (r: { playerCount: number; colonyCount: number; abandonedCount: number }) =>
    t("rviews.reportLine", "{players} players, {colonies} colonies ({abandoned} abandoned)", {
      players: r.playerCount,
      colonies: r.colonyCount,
      abandoned: r.abandonedCount,
    });

  return (
    <section
      data-testid="probe-reports-shelf"
      className="rounded-xl border border-white/10 bg-black/30 p-3"
    >
      <h3 className="text-[12px] font-semibold text-gray-200">
        🗄 {t("reports.shelfTitle", "Probe reports — the archive")}
      </h3>
      {groups.length === 0 ? (
        <p className="mt-1 text-[11px] text-gray-400">
          {t(
            "reports.shelfEmpty",
            "No reports filed yet. Probe a world from its planet sheet and collect the report — it files here by planet and date, and every filed report carries its doors.",
          )}
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          {groups.map((g) => (
            <div key={g.serverId}>
              <p className="text-[11px] font-semibold text-cyan-200">
                <Bdi>{worldName(g.serverId)}</Bdi>
              </p>
              <ul className="mt-1 space-y-1.5">
                {g.reports.map((r) => {
                  const open = openId === r.id;
                  return (
                    <li
                      key={r.id}
                      className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5"
                    >
                      <button
                        type="button"
                        data-testid="archive-report-row"
                        data-report-id={r.id}
                        aria-expanded={open}
                        onClick={() => {
                          sound.click();
                          setOpenId(open ? null : r.id);
                        }}
                        className="block w-full text-left"
                      >
                        <span className="block text-[11px] text-gray-200">{countsLine(r)}</span>
                        <span className="block text-[10px] text-gray-500">{filedLine(r.receivedAt)}</span>
                      </button>
                      {open && (
                        <div data-testid="archive-report-view" className="mt-2 border-t border-white/10 pt-2">
                          <p className="text-[11px] font-semibold text-gray-100">
                            {t("reports.reportTitle", "{world} — probe report", {
                              world: worldName(r.serverId),
                            })}
                          </p>
                          <p className="mt-0.5 text-[11px] text-cyan-100">{countsLine(r)}</p>
                          <p className="text-[10px] text-gray-500">{filedLine(r.receivedAt)}</p>
                          {r.sites && r.sites.length > 0 && (
                            <div className="mt-1.5">
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                                {t("planetsheet.sitesTitle", "Sites a visitor can enter")}
                              </p>
                              <ul
                                data-testid="archive-charted-sites"
                                className="mt-0.5 max-h-44 space-y-0.5 overflow-y-auto pr-1 text-[11px] text-gray-200"
                              >
                                {r.sites.map((s) => (
                                  <li key={s.zoneId}>
                                    {t("planetsheet.siteLine", "{name} — Tier {tier}", {
                                      name: s.name,
                                      tier: s.tier,
                                    })}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          <ReportDoors
                            state={state}
                            report={r}
                            worldName={worldName(r.serverId)}
                            onFlyThere={onFlyThere}
                            onRaidReport={onRaidReport}
                            onRallyReport={onRallyReport}
                            idPrefix="archive"
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
