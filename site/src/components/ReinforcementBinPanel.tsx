// THE REINFORCEMENT BIN — the bin's home in the Barracks (owner
// Nov 26 2026). The held pool stands here: squads staged from the
// standing five (their Barracks compositions), each one real locked
// bodies out of the garrison; the standing orders — supply my
// battles, and where finished troops go (garrison / bin / muster
// waypoint). The judge itself is server-side in the battle advance
// (war/reinforcement-bin.ts); this panel is only the doors.
//
// Laws held (the SquadsPanel family): every action is a ≥44px
// button; gates explain themselves in one line, never as dead
// buttons; an unwired handler renders no button at all.
import { useMemo } from "react";
import type { GameState } from "../game/types";
import type { ManeuverVector } from "../game/war/war-types";
import {
  binHeldWeight,
  sanitizeReinforcementBin,
  type BinDestination,
} from "../game/war/reinforcement-bin";
import { sanitizeSquadBook, squadDisplayName, squadOf } from "../game/war/squads";
import { SQUAD_VECTORS } from "../game/war/squads";
import { label } from "../game/war/troops";
import type { DeploymentPick } from "../game/war/deploy-loadout";
import { DOOR_Z } from "../game/ground/ground-model";
import { useT } from "./i18n/I18n";

interface ReinforcementBinPanelProps {
  state: GameState;
  now: number;
  /** Stage a standing squad's composition into the bin. */
  onStageSquad?: (vector: ManeuverVector) => void;
  /** Pull a staged squad back to the garrison. */
  onPullSquad?: (squadId: string) => void;
  /** The standing supply order (battles I don't set read this). */
  onSetSupplyDefault?: (enabled: boolean) => void;
  /** Where finished troops go when a muster order completes. */
  onSetDestination?: (destination: BinDestination) => void;
  /** Mark/clear the muster waypoint on my section. */
  onSetWaypoint?: (point: { x: number; z: number } | null) => void;
  /** Move the waypoint's gathered troops into the bin. */
  onGatherToBin?: () => void;
}

function picksLine(picks: readonly DeploymentPick[]): string {
  return picks.map((p) => `${p.count} ${label(p.type)} T${p.tier}`).join(" · ");
}

const DESTINATIONS: BinDestination[] = ["garrison", "bin", "waypoint"];

export default function ReinforcementBinPanel({
  state,
  onStageSquad,
  onPullSquad,
  onSetSupplyDefault,
  onSetDestination,
  onSetWaypoint,
  onGatherToBin,
}: ReinforcementBinPanelProps) {
  const t = useT();
  const bin = useMemo(() => sanitizeReinforcementBin(state.reinforcementBin), [state.reinforcementBin]);
  const book = useMemo(() => sanitizeSquadBook(state.squads), [state.squads]);
  const gatheredCount = bin.gathered.reduce((n, p) => n + p.count, 0);
  const destLabel = (d: BinDestination) =>
    d === "garrison" ? t("bin.destGarrison", "The garrison") : d === "bin" ? t("bin.destBin", "The reinforcement bin") : t("bin.destWaypoint", "The muster waypoint");

  return (
    <section aria-label={t("bin.title", "Reinforcement Bin")} className="mt-6 rounded-xl border border-line bg-surf-1 p-4">
      <h3 className="text-lg font-bold text-amber-100">🧺 {t("bin.title", "Reinforcement Bin")}</h3>
      <p className="mt-1 text-sm text-text-2">
        {t("bin.sub", "Squads held ready. When one of yours falls in a supplied battle, the next marches in on its own — even while you're away.")}
      </p>
      <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-text-3">
        {t("bin.heldLine", "{squads} in the bin · {weight} weight held", { squads: bin.squads.length, weight: binHeldWeight(bin) })}
      </p>

      {/* The held pool, in ship order. */}
      {bin.squads.length === 0 ? (
        <p className="mt-3 text-sm text-text-2">{t("bin.empty", "The bin stands empty — stage a squad and it waits here, ready to march.")}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {bin.squads.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
              <div>
                <p className="text-sm font-semibold text-text-1">{s.name}</p>
                <p className="text-xs text-text-2">{picksLine(s.picks)}</p>
              </div>
              {onPullSquad && (
                <button
                  className="min-h-[44px] rounded border border-line px-3 py-2 text-xs font-semibold text-text-2"
                  onClick={() => onPullSquad(s.id)}
                >
                  {t("bin.pull", "Pull back")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Stage a standing squad (its Barracks composition). */}
      {onStageSquad && (
        <ul className="mt-3 space-y-2">
          {SQUAD_VECTORS.map((vector) => {
            const squad = squadOf(book, vector);
            const assigned = (squad.picks ?? []).reduce((n, p) => n + p.count, 0);
            return (
              <li key={vector} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                <div>
                  <p className="text-sm font-semibold text-text-1">{squadDisplayName(squad)}</p>
                  <p className="text-xs text-text-2">
                    {assigned > 0 ? picksLine(squad.picks) : t("bin.noPicks", "No troops assigned yet.")}
                  </p>
                </div>
                {assigned > 0 && (
                  <button
                    className="min-h-[44px] rounded bg-acc px-3 py-2 text-xs font-semibold text-white"
                    onClick={() => onStageSquad(vector)}
                  >
                    {t("bin.stage", "Stage in the bin")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* The standing orders. */}
      <div className="mt-4 space-y-3 border-t border-line pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-text-1">{t("bin.supplyDefault", "Supply my battles from the bin")}</p>
            <p className="text-xs text-text-2">{t("bin.supplyDefaultSub", "The standing order — a battle you don't set reads this.")}</p>
          </div>
          {onSetSupplyDefault && (
            <button
              className={`min-h-[44px] rounded px-3 py-2 text-xs font-semibold ${bin.supplyByDefault ? "bg-acc text-white" : "border border-line text-text-2"}`}
              onClick={() => onSetSupplyDefault(!bin.supplyByDefault)}
              aria-pressed={bin.supplyByDefault}
            >
              {bin.supplyByDefault ? t("bin.battleOn", "Supplying") : t("bin.battleOff", "Held back")}
            </button>
          )}
        </div>

        <div>
          <p className="text-sm font-semibold text-text-1">{t("bin.destination", "When troops finish mustering, send them to")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {DESTINATIONS.map((d) => (
              <button
                key={d}
                disabled={!onSetDestination}
                className={`min-h-[44px] rounded px-3 py-2 text-xs font-semibold ${bin.defaultDestination === d ? "bg-acc text-white" : "border border-line text-text-2"}`}
                onClick={() => onSetDestination?.(d)}
                aria-pressed={bin.defaultDestination === d}
              >
                {destLabel(d)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-text-1">{t("bin.waypoint", "Muster waypoint")}</p>
            <p className="text-xs text-text-2">
              {bin.waypoint
                ? t("bin.waypointAt", "Marked at {x}, {z} on your section.", { x: bin.waypoint.x, z: bin.waypoint.z })
                : t("bin.waypointNone", "No waypoint marked — finished troops muster home.")}
            </p>
            {gatheredCount > 0 && (
              <p className="text-xs text-text-2">{t("bin.gathered", "{n} troops gathered at the waypoint", { n: gatheredCount })}</p>
            )}
          </div>
          <div className="flex gap-2">
            {onSetWaypoint && !bin.waypoint && (
              <button
                className="min-h-[44px] rounded bg-acc px-3 py-2 text-xs font-semibold text-white"
                onClick={() => onSetWaypoint({ x: 0, z: DOOR_Z })}
              >
                {t("bin.waypointSet", "Mark at the Cradle gate")}
              </button>
            )}
            {onSetWaypoint && bin.waypoint && (
              <button
                className="min-h-[44px] rounded border border-line px-3 py-2 text-xs font-semibold text-text-2"
                onClick={() => onSetWaypoint(null)}
              >
                {t("bin.waypointClear", "Clear")}
              </button>
            )}
            {onGatherToBin && gatheredCount > 0 && (
              <button
                className="min-h-[44px] rounded bg-acc px-3 py-2 text-xs font-semibold text-white"
                onClick={() => onGatherToBin()}
              >
                {t("bin.moveGathered", "Move into the bin")}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
