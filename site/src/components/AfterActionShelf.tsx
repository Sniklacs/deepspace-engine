// AfterActionShelf — THE AFTER-ACTION ARCHIVE'S SHELF (owner,
// Nov 14 2026 ~00:06: every operation files a report, kept by
// world, re-openable any time, "and the report is the door").
//
// The probe archive's sibling, on its exact grain: grouped by
// planet, newest first, each report re-openable to its full facts
// (game/after-action.ts stores facts; this shelf words them, so a
// report reads in the reader's language), and every report carries
// its doors — GO THERE back to the target colony's own section,
// Fly, Raid, Rally — the ReportDoors precedent. The filing itself
// happens in engine.advance (processAfterActionReports); this is
// only the reading side, standing in the World desk beside the
// probe shelf, where the world's paperwork already lives.
import { useState } from "react";
import type { GameState } from "../game/types";
import {
  afterActionReportsByWorld,
  type AfterActionReport,
} from "../game/after-action";
import { soloFlightOf } from "../game/solo-flight";
import { reportRaidTargets, reportRallyRead } from "../game/report-doors";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import { useLang, useT } from "./i18n/I18n";
import type { BattleReportOrigin } from "../game/battle-report-link";
import BattleReportDoor from "./BattleReportDoor";
import BattleReportBattleView from "./BattleReportBattleView";
import GoThereDoor from "./GoThereDoor";
import { sound } from "../game/sound";
import { Bdi } from "./ui/Bdi";

const KIND_ICON: Record<AfterActionReport["kind"], string> = {
  raid: "⚔",
  glean: "🧹",
  rally: "📯",
  battle: "🗡",
};

export default function AfterActionShelf({
  state,
  onFlyThere,
  onRaidReport,
  onRallyReport,
  onGoThereColony,
}: {
  state: GameState;
  onFlyThere?: (serverId: string) => void;
  /** The raid door: focus the raid desk on the report's world. */
  onRaidReport?: (serverId: string) => void;
  /** The rally door: the muster board, preset to the report's world. */
  onRallyReport?: (serverId: string) => void;
  /** The GO THERE door: fly the man himself to the report's
   *  target colony's own section. */
  onGoThereColony?: (worldId: string, colonyId: string) => void;
}) {
  const t = useT();
  const lang = useLang();
  const [openId, setOpenId] = useState<string | null>(null);
  const [gate, setGate] = useState<string | null>(null);
  /** The battle view's origin, when a battle report's door is open.
   *  The view stacks above the shelf; Back clears this and the shelf
   *  stands exactly as it was — same report open, same place. */
  const [battleOrigin, setBattleOrigin] = useState<BattleReportOrigin | null>(null);
  const groups = afterActionReportsByWorld(state);
  const homeWorldId = WORLD_CONFIG_PUBLIC.worldId;
  const filedLine = (at: number) =>
    t("reports.filedOn", "Filed {date}", {
      date: new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(new Date(at)),
    });

  const title = (r: AfterActionReport): string => {
    switch (r.kind) {
      case "raid":
        return r.targetLabel
          ? t("aar.raidTitle", "Raid on {target}", { target: r.targetLabel })
          : t("aar.raidTitleAnon", "Raid — {world}", { world: r.worldName });
      case "glean":
        return r.targetLabel
          ? t("aar.gleanTitle", "Gleaning at {target}", { target: r.targetLabel })
          : t("aar.gleanTitleAnon", "Gleaning — {world}", { world: r.worldName });
      case "rally":
        return t("aar.rallyTitle", "Rally — {name}", { name: r.rallyName ?? r.targetLabel ?? r.worldName });
      case "battle":
        return t("aar.battleTitle", "Battle — {zone}", { zone: r.zoneName ?? r.worldName });
    }
  };

  const outcomeLine = (r: AfterActionReport): string => {
    switch (r.outcome) {
      case "won":
        return t("aar.outcomeWon", "Won");
      case "lost":
        return t("aar.outcomeLost", "Lost");
      case "stood-down":
        return t("aar.outcomeStoodDown", "Stood down — no fight");
      case "worked":
        return t("aar.outcomeWorked", "Worked the husk");
      case "picked-clean":
        return t("aar.outcomePickedClean", "Picked clean before you");
      case "closed":
        return r.endReason === "leader"
          ? t("aar.endLeader", "Closed by the alliance leader")
          : r.endReason === "auto"
            ? t("aar.endAuto", "Stood down on its own")
            : r.endReason === "disbanded"
              ? t("aar.endDisbanded", "Disbanded by its commander")
              : t("aar.endClosed", "Closed");
      case "resolved":
        return r.won ? t("aar.outcomeWon", "Won") : t("aar.outcomeLost", "Lost");
      case "standoff":
        return t("aar.outcomeStandoff", "Standoff — both sides broke off");
    }
  };

  const factLines = (r: AfterActionReport): string[] => {
    const lines: string[] = [];
    if (r.kind === "raid" || r.kind === "glean") {
      if (r.members && r.members.length > 0) {
        lines.push(t("aar.membersLine", "Party: {names}", { names: r.members.join(", ") }));
      }
      if (r.shipCount != null) {
        lines.push(t("aar.shipsLine", "{n} ships flew", { n: r.shipCount }));
      }
      if (r.kind === "raid") {
        lines.push(
          t("aar.lossesLine", "Losses — yours {mine} · theirs {theirs}", {
            mine: r.attackerLosses ?? 0,
            theirs: r.defenderLosses ?? 0,
          }),
        );
        if (r.loot && r.loot.total > 0) {
          lines.push(t("aar.lootLine", "Loot home: {total} units", { total: r.loot.total }));
        }
      }
      if (r.kind === "glean" && r.glean) {
        lines.push(
          t("aar.gleanTookLine", "Took {taken} of the {observed} your last look promised", {
            taken: r.glean.takenTotal,
            observed: r.glean.observedTotal,
          }),
        );
        if (r.glean.shortfall && !r.glean.pickedClean) {
          lines.push(t("aar.gleanShortfall", "Less than promised — someone worked this husk before you."));
        }
        if (r.glean.leftBehind > 0) {
          lines.push(t("aar.gleanLeftBehind", "{n} units wouldn't fit in the hold and stayed.", { n: r.glean.leftBehind }));
        }
      }
    }
    if (r.kind === "rally") {
      if (r.targetLabel) lines.push(t("aar.rallyJumpLine", "Jumped to {label}", { label: r.targetLabel }));
      if (r.lootSupplies != null && r.lootSupplies > 0) {
        lines.push(t("aar.lootLine", "Loot home: {total} units", { total: r.lootSupplies }));
      }
      if (r.myLosses != null && r.myLosses > 0) {
        lines.push(t("aar.myLossesLine", "Your losses: {n}", { n: r.myLosses }));
      }
    }
    if (r.kind === "battle") {
      lines.push(
        t("aar.battleSidesLine", "{attacker} vs {defender}", {
          attacker: r.attackerName ?? "?",
          defender: r.defenderName ?? "?",
        }),
      );
      lines.push(
        r.mySide === "attacker"
          ? t("aar.youAttacked", "You attacked — {verdict}", { verdict: outcomeLine(r) })
          : t("aar.youDefended", "You defended — {verdict}", { verdict: outcomeLine(r) }),
      );
      lines.push(
        t("aar.lossesLine", "Losses — yours {mine} · theirs {theirs}", {
          mine: r.myCasualties ?? 0,
          theirs: r.foeCasualties ?? 0,
        }),
      );
      // Chorus facts (Nov 23 2026): the grade the garrison stood at,
      // the loot share that came home, the dust the wreckage paid.
      if (r.chorusGrade != null) {
        lines.push(t("aar.chorusGradeLine", "Chorus grade {grade}", { grade: r.chorusGrade }));
      }
      if (r.lootSupplies != null && r.lootSupplies > 0) {
        lines.push(t("aar.lootLine", "Loot home: {total} units", { total: r.lootSupplies }));
      }
      if (r.relicDust != null && r.relicDust > 0) {
        lines.push(t("aar.relicDustLine", "Relic dust: {n}", { n: r.relicDust }));
      }
      if (r.arena) lines.push(t("aar.arenaLine", "An arena bout."));
    }
    return lines;
  };

  const tapFly = (worldId: string) => {
    sound.click();
    if (!onFlyThere) return setGate(t("reports.unwired", "This door isn't wired on this surface yet."));
    if (soloFlightOf(state)) {
      return setGate(t("gothere.gateCrossing", "A crossing is already under way — this door opens again when you land."));
    }
    setGate(null);
    onFlyThere(worldId);
  };
  const tapRaid = (r: AfterActionReport) => {
    sound.click();
    if (!onRaidReport) return setGate(t("reports.unwired", "This door isn't wired on this surface yet."));
    if (reportRaidTargets(state, r.worldId).length === 0) {
      return setGate(
        t("aar.raidGateNone", "None of {world}'s colonies can be raided from your map right now.", { world: r.worldName }),
      );
    }
    setGate(null);
    onRaidReport(r.worldId);
  };
  const tapRally = (r: AfterActionReport) => {
    sound.click();
    if (!reportRallyRead(state, r.worldId).hasAlliance) {
      return setGate(
        t("reports.rallyGateNoAlliance", "Rallies are alliance business — join or found an alliance first, then this door opens the muster board."),
      );
    }
    if (!onRallyReport) return setGate(t("reports.unwired", "This door isn't wired on this surface yet."));
    setGate(null);
    onRallyReport(r.worldId);
  };

  return (
    <section data-testid="after-action-shelf" className="rounded-xl border border-white/10 bg-black/30 p-3">
      <h3 className="text-[12px] font-semibold text-gray-200">
        📋 {t("aar.shelfTitle", "After-action reports — the archive")}
      </h3>
      {groups.length === 0 ? (
        <p className="mt-1 text-[11px] text-gray-400">
          {t(
            "aar.shelfEmpty",
            "No reports filed yet. When one of your operations resolves — a raid comes home, a rally's field phase ends, a battle settles — its report files here by planet and date, with its doors standing on it.",
          )}
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          {groups.map((g) => (
            <div key={g.worldId}>
              <p className="text-[11px] font-semibold text-cyan-200">
                <Bdi>{g.worldName}</Bdi>
              </p>
              <ul className="mt-1 space-y-1.5">
                {g.reports.map((r) => {
                  const open = openId === r.id;
                  const foreign = r.worldId !== homeWorldId;
                  return (
                    <li key={r.id} className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
                      <button
                        type="button"
                        data-testid={`aar-open-${r.id}`}
                        onClick={() => {
                          sound.click();
                          setOpenId(open ? null : r.id);
                        }}
                        className="flex w-full items-center gap-2 text-start"
                      >
                        <span aria-hidden="true">{KIND_ICON[r.kind]}</span>
                        <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-gray-100">
                          {title(r)} · <span className="text-gray-300">{outcomeLine(r)}</span>
                        </span>
                        <span className="shrink-0 text-[10px] text-gray-400">{filedLine(r.filedAt)}</span>
                        <span aria-hidden="true" className="shrink-0 text-gray-400">{open ? "▾" : "▸"}</span>
                      </button>
                      {open && (
                        <div className="mt-1.5" data-testid={`aar-body-${r.id}`}>
                          {factLines(r).map((line, i) => (
                            <p key={i} className="text-[11px] leading-snug text-gray-300">
                              {line}
                            </p>
                          ))}
                          {r.kind === "battle" && (
                            <div className="mt-2">
                              <BattleReportDoor
                                state={state}
                                battleId={r.opId}
                                origin={{ surface: "shelf", reportId: r.id }}
                                onOpen={setBattleOrigin}
                                idPrefix={`aar-${r.id}`}
                              />
                            </div>
                          )}
                          {foreign && (
                            <div className="mt-2 flex flex-wrap items-start gap-2">
                              {r.targetColonyId && (
                                <GoThereDoor
                                  state={state}
                                  dest={{ colony: { worldId: r.worldId, colonyId: r.targetColonyId } }}
                                  idPrefix={`aar-${r.id}`}
                                  onGoThere={
                                    onGoThereColony
                                      ? () => onGoThereColony(r.worldId, r.targetColonyId!)
                                      : undefined
                                  }
                                />
                              )}
                              <button
                                type="button"
                                data-testid={`aar-${r.id}-fly-door`}
                                onClick={() => tapFly(r.worldId)}
                                className="rounded-lg border border-sky-300/50 bg-sky-400/15 px-3 py-1.5 text-xs font-bold text-sky-100 transition hover:bg-sky-400/25 active:scale-95"
                              >
                                ✈ {t("planetsheet.flyThere", "Fly to {world}", { world: r.worldName })}
                              </button>
                              <button
                                type="button"
                                data-testid={`aar-${r.id}-raid-door`}
                                onClick={() => tapRaid(r)}
                                className="rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-100 transition hover:bg-amber-400/25 active:scale-95"
                              >
                                ⚔ {t("reports.raidDoor", "Raid from this report")}
                              </button>
                              <button
                                type="button"
                                data-testid={`aar-${r.id}-rally-door`}
                                onClick={() => tapRally(r)}
                                className="rounded-lg border border-violet-300/50 bg-violet-400/15 px-3 py-1.5 text-xs font-bold text-violet-100 transition hover:bg-violet-400/25 active:scale-95"
                              >
                                🛡 {t("reports.rallyDoor", "Rally to this world")}
                              </button>
                            </div>
                          )}
                          {gate && (
                            <p data-testid={`aar-${r.id}-door-gate`} className="mt-1.5 text-[11px] text-amber-200/90">
                              {gate}
                            </p>
                          )}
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
      {battleOrigin && (
        <BattleReportBattleView state={state} origin={battleOrigin} onBack={() => setBattleOrigin(null)} />
      )}
    </section>
  );
}
