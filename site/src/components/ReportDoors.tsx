// ReportDoors — THE DOORS EVERY PROBE REPORT CARRIES (owner, Nov
// 13 2026: "the report is the door, not just reading material").
//
// One component, three doors, rendered by the live report in the
// planet sheet AND by every archived copy on the shelf, so a report
// means the same thing everywhere it stands:
//   ✈ Fly to — the solo crossing to the report's world, the same
//     verb the sheet's FLY THERE calls (soloFlightFn behind play's
//     onFlyThere); its refusals ride that same error channel.
//   ⚔ Raid — hands the report's world to the raid desk, which
//     focuses that world's colonies; the player picks the target on
//     its card (a report counts colonies, it does not name them —
//     fog law — so the door presets the WORLD, never a fake target).
//   🛡 Rally — the rally preset store carries the world to the
//     muster board, whose cross-planet form opens on it.
// The Button Law rules here: a gated door STAYS VISIBLE and its tap
// explains the gate in one plain line (the hint under the row) —
// mid-crossing, no raidable colonies, no alliance. The judgements
// are game/report-doors.ts's pure reads, the same rules the verbs
// enforce. PlanetSheet passes includeFly={false}: its report's Fly
// door is the FLY THERE section standing right below, same verb.
import { useState } from "react";
import type { GameState } from "../game/types";
import type { ScoutReport } from "../game/worldmap";
import { reportFlyGate, reportRaidTargets, reportRallyRead } from "../game/report-doors";
import { useT } from "./i18n/I18n";
import { sound } from "../game/sound";

type GateLine = {
  key: string;
  fallback: string;
  params?: Record<string, string | number>;
} | null;

export default function ReportDoors({
  state,
  report,
  worldName,
  includeFly = true,
  onFlyThere,
  onRaidReport,
  onRallyReport,
  idPrefix,
}: {
  state: GameState;
  report: ScoutReport;
  /** The report world's display name (a proper name — never translated). */
  worldName: string;
  includeFly?: boolean;
  onFlyThere?: (serverId: string) => void;
  onRaidReport?: (serverId: string) => void;
  onRallyReport?: (serverId: string) => void;
  /** testid stem: "planet" in the sheet, "archive" on the shelf. */
  idPrefix: string;
}) {
  const t = useT();
  const [gate, setGate] = useState<GateLine>(null);
  const serverId = report.serverId;

  const tapFly = () => {
    sound.click();
    if (!onFlyThere) {
      return setGate({ key: "reports.unwired", fallback: "This door isn't wired on this surface yet." });
    }
    if (reportFlyGate(state) === "crossing") {
      return setGate({
        key: "reports.flyGateCrossing",
        fallback: "A crossing is already under way — this door opens again when you land.",
      });
    }
    setGate(null);
    onFlyThere(serverId);
  };
  const tapRaid = () => {
    sound.click();
    if (!onRaidReport) {
      return setGate({ key: "reports.unwired", fallback: "This door isn't wired on this surface yet." });
    }
    if (reportRaidTargets(state, serverId).length === 0) {
      return setGate(
        report.colonyCount > 0
          ? {
              key: "reports.raidGateNoneRaidable",
              fallback:
                "None of {world}'s colonies can be raided from your map — husks are gleaned, pacts are honored, and the rest must be scouted in person first.",
              params: { world: worldName },
            }
          : {
              key: "reports.raidGateNoColonies",
              fallback: "The probe found no colonies on {world} — there is nothing there to raid.",
              params: { world: worldName },
            },
      );
    }
    setGate(null);
    onRaidReport(serverId);
  };
  const tapRally = () => {
    sound.click();
    if (!reportRallyRead(state, serverId).hasAlliance) {
      return setGate({
        key: "reports.rallyGateNoAlliance",
        fallback:
          "Rallies are alliance business — join or found an alliance first, then this door opens the muster board.",
      });
    }
    if (!onRallyReport) {
      return setGate({ key: "reports.unwired", fallback: "This door isn't wired on this surface yet." });
    }
    setGate(null);
    onRallyReport(serverId);
  };

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        {includeFly && (
          <button
            type="button"
            data-testid={`${idPrefix}-fly-door`}
            onClick={tapFly}
            className="rounded-lg border border-sky-300/50 bg-sky-400/15 px-3 py-1.5 text-xs font-bold text-sky-100 transition hover:bg-sky-400/25 active:scale-95"
          >
            ✈ {t("planetsheet.flyThere", "Fly to {world}", { world: worldName })}
          </button>
        )}
        <button
          type="button"
          data-testid={`${idPrefix}-raid-door`}
          onClick={tapRaid}
          className="rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-100 transition hover:bg-amber-400/25 active:scale-95"
        >
          ⚔ {t("reports.raidDoor", "Raid from this report")}
        </button>
        <button
          type="button"
          data-testid={`${idPrefix}-rally-door`}
          onClick={tapRally}
          className="rounded-lg border border-violet-300/50 bg-violet-400/15 px-3 py-1.5 text-xs font-bold text-violet-100 transition hover:bg-violet-400/25 active:scale-95"
        >
          🛡 {t("reports.rallyDoor", "Rally to this world")}
        </button>
      </div>
      {gate && (
        <p data-testid={`${idPrefix}-door-gate`} className="mt-1.5 text-[11px] text-amber-200/90">
          {t(gate.key, gate.fallback, gate.params ?? {})}
        </p>
      )}
    </div>
  );
}
