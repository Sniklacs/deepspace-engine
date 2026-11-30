// FORWARD BASES — the window (Hans, Oct 26 2026). The field logistics
// heart, run from one floating window over the beachhead (the Window
// Law pattern of this stage: open it, read it, minimize it to a bar,
// close it gone; every target ≥44px — the Button Law).
//
// What lives here:
//   • RAISE — pick a border spot on the map (the parent view reports
//     the tap), read the kit ledger BEFORE the tap that spends
//     (NEED / HAVE / AFTER / SHORT — the Ledger Rule), plant.
//   • THE DEPOT — what the ships have landed, what is staged, what is
//     queued on the muster clock (progress bars — the Progress Law).
//   • THE SHIP — assign a Fat Cat or a Hauler to the base's own road,
//     set its load and trip mode, launch it on the poured supply-runs
//     machine. The quote (load + run cost + home after) shows before
//     anything flies, and a refused launch says why.
//   • BUILD — troops built AT the base, paid from the DEPOT, staged
//     on this world when the muster clock completes.
//   • ABANDON — two taps, with the loss stated before the first one.
//
// All verbs are server actions (game/api.ts forwardBase*Fn); every
// number the player sees is recomputed server-side. This window only
// proposes.
import { useState } from "react";
import type { GameState } from "../game/types";
import type { GameResult } from "../game/api";
import {
  forwardBaseAbandonFn,
  forwardBaseBuildFn,
  forwardBaseLaunchFn,
  forwardBasePlantFn,
  forwardBaseShipFn,
} from "../game/api";
import {
  FORWARD_BASE_CONFIG,
  effectiveRouteM,
  placementRefusal,
  quoteBuild,
  quotePlant,
  quoteSiteLaunch,
  queuedCount,
  stagedCount,
  type ForwardBaseSite,
} from "../game/forward-base";
import { HAULER_SPECS, shipRoutePosition01, type SupplyShipClass } from "../game/supply-runs";
import { TROOP_TYPES, type TroopType } from "../game/war/troops";
import { useT } from "./i18n/I18n";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

const BTN =
  "min-h-[44px] rounded-md border border-white/20 bg-white/10 px-3 text-sm font-medium text-text-1 disabled:cursor-not-allowed disabled:opacity-40";
const BTN_AMBER =
  "min-h-[44px] rounded-md border border-amber-300/40 bg-amber-500/25 px-3 text-sm font-semibold text-amber-100 disabled:cursor-not-allowed disabled:opacity-40";
const CHIP =
  "min-h-[44px] rounded-md border px-2.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40";

export default function ForwardBasePanel({
  state,
  now,
  token,
  onAction,
  beachheadId,
  clockFactor,
  sites,
  selectedId,
  onSelect,
  placing,
  onPlacing,
  spot,
  onSpot,
  onGoGround,
  onClose,
}: {
  state: GameState;
  now: number;
  token?: string;
  onAction?: Act;
  beachheadId: string;
  /** 1 on the player's own world; the hostile factor on a foreign one. */
  clockFactor: number;
  sites: ForwardBaseSite[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  placing: boolean;
  onPlacing: (on: boolean) => void;
  spot: { x: number; y: number } | null;
  onSpot: (s: { x: number; y: number } | null) => void;
  onGoGround: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const [min, setMin] = useState(false);
  const [buildType, setBuildType] = useState<TroopType>("bulwark");
  const [buildCount, setBuildCount] = useState(3);
  const [abandonArmed, setAbandonArmed] = useState(false);
  const canAct = !!token && !!onAction;
  const homeSupplies = Math.floor(state.resources?.supplies ?? 0);
  const selected = sites.find((s) => s.id === selectedId) ?? null;

  const act = (fn: () => Promise<GameResult>, label: string) => {
    if (onAction) onAction(fn, label);
  };

  // ---- placement ledger -------------------------------------------------
  const spotRefusal = spot ? placementRefusal(sites, beachheadId, spot.x, spot.y) : null;
  const plantQuote = quotePlant(homeSupplies);

  // ---- selected-site derived ---------------------------------------------
  const ship = selected?.ship ?? null;
  const launchQuote = selected ? quoteSiteLaunch(homeSupplies, selected) : null;
  const buildQuote = selected ? quoteBuild(selected, buildType, buildCount) : null;
  const phasePct = ship ? Math.round(shipRoutePosition01(ship) * 100) : 0;

  return (
    <div
      className="absolute left-2 top-1/2 z-[60] flex max-h-[86%] w-[min(94vw,380px)] -translate-y-1/2 flex-col rounded-lg border border-white/15 bg-[#0a0e14]/90 shadow-xl backdrop-blur-sm"
      data-testid="fb-window"
    >
      <div className="flex items-center justify-between border-b border-white/10 pl-2.5">
        <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-text-1">
          🏕️ {t("forwardBase.title", "Forward bases")}
          {sites.length > 0 ? ` · ${sites.length}` : ""}
        </span>
        <span className="flex flex-none">
          <button
            type="button"
            onClick={() => setMin((m) => !m)}
            aria-label={min ? t("beachhead.winRestore", "Restore window") : t("beachhead.winMin", "Minimize window")}
            className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
          >
            {min ? "▢" : "—"}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("forwardBase.close", "Close")}
            className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
          >
            ✕
          </button>
        </span>
      </div>

      {!min && (
        <div className="min-h-0 overflow-y-auto p-3">
          {/* ===================== PLACING ===================== */}
          {placing ? (
            <div data-testid="fb-placing">
              <p className="text-sm text-text-2">
                {t("forwardBase.placingHint", "Tap a spot along the border of the field. The base stands on the edge, where the border runs.")}
              </p>
              {!spot && (
                <p className="mt-1 text-xs text-text-3">
                  {t("forwardBase.placingSlim", "This window stays slim while you aim — minimize it if the spot you want sits behind it.")}
                </p>
              )}
              {spot && (
                <div className="mt-3 rounded-md border border-line bg-surf-3/60 p-2.5">
                  {spotRefusal ? (
                    <p className="text-sm font-medium text-red-200" data-testid="fb-spot-refusal">
                      {t(`forwardBase.refusal.${spotRefusal}`, "That spot won't hold a base.")}
                    </p>
                  ) : (
                    <>
                      <p className="text-sm text-text-1">
                        {t("forwardBase.roadLine", "The road to this base: {n} m", {
                          n: effectiveRouteM(spot, clockFactor),
                        })}
                      </p>
                      <p className="mt-1 text-sm text-text-2">
                        {t("forwardBase.kitLine", "Beachhead kit: {n} supplies", { n: plantQuote.kit })}
                        <br />
                        {t("forwardBase.haveLine", "You have: {n}", { n: homeSupplies })}
                        <br />
                        {plantQuote.canAfford
                          ? t("forwardBase.afterLine", "Left after: {n}", { n: plantQuote.homeAfter })
                          : t("forwardBase.shortLine", "Short: {n}", { n: plantQuote.kit - homeSupplies })}
                      </p>
                      <button
                        type="button"
                        data-testid="fb-confirm-plant"
                        disabled={!canAct || !plantQuote.canAfford}
                        className={`${BTN_AMBER} mt-2 w-full`}
                        onClick={() =>
                          act(
                            () => forwardBasePlantFn({ data: { token: token!, beachheadId, x: spot.x, y: spot.y } }),
                            t("forwardBase.raise", "Raise a forward base"),
                          )
                        }
                      >
                        {t("forwardBase.confirmPlant", "Plant it here")}
                      </button>
                    </>
                  )}
                </div>
              )}
              <button
                type="button"
                className={`${BTN} mt-3 w-full`}
                onClick={() => {
                  onPlacing(false);
                  onSpot(null);
                }}
              >
                {t("forwardBase.cancel", "Cancel")}
              </button>
            </div>
          ) : !selected ? (
            /* ===================== LIST ===================== */
            <div>
              {sites.length === 0 ? (
                <p className="text-sm text-text-2">
                  {t("forwardBase.listEmpty", "No forward bases yet. Raise one on the border — supplies land there, and troops build there.")}
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {sites.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        data-testid={`fb-site-row-${s.id}`}
                        className="min-h-[48px] w-full rounded-md border border-line bg-surf-3/60 px-3 text-left"
                        onClick={() => onSelect(s.id)}
                      >
                        <span className="block text-sm font-semibold text-text-1">{s.name}</span>
                        <span className="block text-xs text-text-3">
                          {t("forwardBase.depot", "Depot: {n} / {cap}", { n: Math.floor(s.depot), cap: FORWARD_BASE_CONFIG.depotCap })}
                          {" · "}
                          {t("forwardBase.staged", "Staged at the base: {n} troops", { n: stagedCount(s) })}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                data-testid="fb-raise"
                disabled={!canAct}
                className={`${BTN_AMBER} mt-3 w-full`}
                onClick={() => onPlacing(true)}
              >
                ➕ {t("forwardBase.raise", "Raise a forward base")}
              </button>
            </div>
          ) : (
            /* ===================== SITE DETAIL ===================== */
            <div data-testid="fb-detail">
              <button type="button" className="text-xs font-medium text-text-3 underline" onClick={() => onSelect(null)}>
                ← {t("forwardBase.back", "All bases")}
              </button>
              <h4 className="mt-1 text-base font-semibold text-text-1">{selected.name}</h4>
              <p className="mt-0.5 text-xs text-text-3">
                {t("forwardBase.doorLine", "One door — in and out the same door, like the command center.")}
                <br />
                {t("forwardBase.heldLine", "Held ground: {n} m around the base", { n: FORWARD_BASE_CONFIG.heldRadiusM })}
                <br />
                {t("forwardBase.roadLine", "The road to this base: {n} m", { n: effectiveRouteM(selected, clockFactor) })}
                <br />
                {clockFactor > 1
                  ? t("forwardBase.clockHostile", "Hostile world — the long clock. The line still runs.")
                  : t("forwardBase.clockFriendly", "Your own world — the short clock.")}
              </p>

              {/* ---- depot + staging ---- */}
              <div className="mt-3 rounded-md border border-line bg-surf-3/60 p-2.5">
                <p className="text-sm font-medium text-text-1" data-testid="fb-depot">
                  {t("forwardBase.depot", "Depot: {n} / {cap}", { n: Math.floor(selected.depot), cap: FORWARD_BASE_CONFIG.depotCap })}
                </p>
                <p className="text-xs text-text-3">
                  {t("forwardBase.deliveries", "Deliveries landed: {n}", { n: selected.deliveries })}
                  {" · "}
                  {t("forwardBase.capLine", "Staging ground: {n} / {cap}", {
                    n: stagedCount(selected) + queuedCount(selected),
                    cap: FORWARD_BASE_CONFIG.stagingCap,
                  })}
                </p>
                <p className="mt-1 text-sm text-text-1" data-testid="fb-staged-total">
                  {t("forwardBase.staged", "Staged at the base: {n} troops", { n: stagedCount(selected) })}
                </p>
                <p className="text-xs text-text-2">
                  {TROOP_TYPES.filter((ty) => selected.staged[ty] > 0).map((ty) => (
                    <span key={ty} className="me-2">
                      {t("forwardBase.stagedByType", "{type} ×{n}", { type: ty, n: selected.staged[ty] })}
                    </span>
                  ))}
                </p>
                {selected.unfed && (
                  <p className="mt-1 text-xs font-medium text-red-200">
                    {t("forwardBase.unfed", "Unfed — the depot is empty and these troops eat nothing. Fly supplies in.")}
                  </p>
                )}
                {selected.buildQueue.map((o, i) => {
                  const pct = Math.max(0, Math.min(100, Math.round(((now - o.startedAt) / Math.max(1, o.readyAt - o.startedAt)) * 100)));
                  return (
                    <div key={i} className="mt-2">
                      <p className="text-xs text-text-2">
                        {t("forwardBase.queueLine", "{type} ×{n} — {pct}% built", { type: o.type, n: o.count, pct })}
                      </p>
                      <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-white/10">
                        <div className="h-full bg-amber-400/80" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* ---- the ship ---- */}
              <div className="mt-3 rounded-md border border-line bg-surf-3/60 p-2.5">
                <p className="text-sm font-semibold text-text-1">🚀 {t("forwardBase.shipTitle", "Supply ship")}</p>
                {!ship ? (
                  <>
                    <p className="mt-1 text-xs text-text-3">{t("forwardBase.noShip", "No ship works this base's road yet.")}</p>
                    <div className="mt-2 flex gap-2">
                      {(Object.keys(HAULER_SPECS) as SupplyShipClass[]).map((cls) => (
                        <button
                          key={cls}
                          type="button"
                          data-testid={`fb-assign-${cls}`}
                          disabled={!canAct}
                          className={`${BTN} flex-1`}
                          onClick={() =>
                            act(
                              () => forwardBaseShipFn({ data: { token: token!, siteId: selected.id, shipClass: cls } }),
                              t("forwardBase.shipTitle", "Supply ship"),
                            )
                          }
                        >
                          {cls === "fatcat"
                            ? t("forwardBase.assignFatcat", "Assign a Fat Cat — carries {n}", { n: HAULER_SPECS[cls].capacity })
                            : t("forwardBase.assignHauler", "Assign a Hauler — carries {n}", { n: HAULER_SPECS[cls].capacity })}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-1 text-sm text-text-1" data-testid="fb-ship-phase">
                      {ship.supplyClass === "fatcat" ? "Fat Cat" : "Hauler"} ·{" "}
                      {ship.phase === "enroute"
                        ? t("forwardBase.phase.enroute", "On the road — {pct}% there", { pct: phasePct })
                        : t(`forwardBase.phase.${ship.phase}`, ship.phase)}
                      {ship.phase === "returning" ? ` · ${phasePct}%` : ""}
                    </p>
                    <p className="text-xs text-text-3">
                      {t("forwardBase.capacityLine", "Hold capacity: {n}", { n: HAULER_SPECS[ship.supplyClass].capacity })}
                      {" · "}
                      {t("supply.cargo", "In hold: {n}", { n: ship.cargo })}
                    </p>
                    <p className="mt-2 text-xs font-medium uppercase tracking-wide text-text-3">
                      {t("forwardBase.loadLine", "Load: {n} supplies", { n: ship.loadAmount })}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {[50, 100, 200, HAULER_SPECS[ship.supplyClass].capacity].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          data-testid={`fb-load-${amt}`}
                          disabled={!canAct || ship.phase !== "idle"}
                          className={CHIP}
                          style={
                            ship.loadAmount === amt
                              ? { borderColor: "rgba(252,211,77,0.6)", background: "rgba(245,158,11,0.25)", color: "#fde68a" }
                              : { borderColor: "rgba(255,255,255,0.2)", color: "#e4e4e7" }
                          }
                          onClick={() =>
                            act(
                              () => forwardBaseShipFn({ data: { token: token!, siteId: selected.id, loadAmount: amt } }),
                              t("forwardBase.loadLine", "Load: {n} supplies", { n: amt }),
                            )
                          }
                        >
                          {amt}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        data-testid="fb-mode-one"
                        disabled={!canAct}
                        className={CHIP}
                        style={
                          !ship.autoFrontLine && ship.tripMode === "one"
                            ? { borderColor: "rgba(252,211,77,0.6)", background: "rgba(245,158,11,0.25)", color: "#fde68a" }
                            : { borderColor: "rgba(255,255,255,0.2)", color: "#e4e4e7" }
                        }
                        onClick={() =>
                          act(
                            () => forwardBaseShipFn({ data: { token: token!, siteId: selected.id, tripMode: "one", autoFrontLine: false } }),
                            t("forwardBase.modeOne", "One trip"),
                          )
                        }
                      >
                        {t("forwardBase.modeOne", "One trip")}
                      </button>
                      <button
                        type="button"
                        data-testid="fb-mode-recurring"
                        disabled={!canAct}
                        className={CHIP}
                        style={
                          !ship.autoFrontLine && ship.tripMode === "recurring"
                            ? { borderColor: "rgba(252,211,77,0.6)", background: "rgba(245,158,11,0.25)", color: "#fde68a" }
                            : { borderColor: "rgba(255,255,255,0.2)", color: "#e4e4e7" }
                        }
                        onClick={() =>
                          act(
                            () => forwardBaseShipFn({ data: { token: token!, siteId: selected.id, tripMode: "recurring", autoFrontLine: false } }),
                            t("forwardBase.modeRecurring", "Recurring trips"),
                          )
                        }
                      >
                        {t("forwardBase.modeRecurring", "Recurring trips")}
                      </button>
                      <button
                        type="button"
                        data-testid="fb-mode-auto"
                        disabled={!canAct}
                        className={CHIP}
                        style={
                          ship.autoFrontLine
                            ? { borderColor: "rgba(252,211,77,0.6)", background: "rgba(245,158,11,0.25)", color: "#fde68a" }
                            : { borderColor: "rgba(255,255,255,0.2)", color: "#e4e4e7" }
                        }
                        onClick={() =>
                          act(
                            () => forwardBaseShipFn({ data: { token: token!, siteId: selected.id, autoFrontLine: !ship.autoFrontLine } }),
                            t("forwardBase.modeAuto", "Auto to the front line"),
                          )
                        }
                      >
                        {t("forwardBase.modeAuto", "Auto to the front line")}
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-text-3">
                      {t("forwardBase.modeAutoHint", "Keeps running until the battle is done or you switch it off.")}
                    </p>
                    {launchQuote && (
                      <p className="mt-2 text-xs text-text-2">
                        {t("forwardBase.runCostLine", "Run cost: {cost} — home stock after: {after}", {
                          cost: launchQuote.runCost,
                          after: Math.max(0, launchQuote.homeAfter),
                        })}
                      </p>
                    )}
                    <button
                      type="button"
                      data-testid="fb-launch"
                      disabled={!canAct || !launchQuote || !!launchQuote.blocker}
                      className={`${BTN_AMBER} mt-2 w-full`}
                      onClick={() =>
                        act(
                          () => forwardBaseLaunchFn({ data: { token: token!, siteId: selected.id } }),
                          t("forwardBase.launch", "Launch the run"),
                        )
                      }
                    >
                      🚀 {t("forwardBase.launch", "Launch the run")}
                    </button>
                    {launchQuote?.blocker && ship.phase === "idle" && (
                      <p className="mt-1 text-xs font-medium text-red-200">
                        {t(`supply.blocked.${launchQuote.blocker}`, "That run cannot launch yet.")}
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* ---- build troops ---- */}
              <div className="mt-3 rounded-md border border-line bg-surf-3/60 p-2.5">
                <p className="text-sm font-semibold text-text-1">⚔️ {t("forwardBase.buildTitle", "Build troops at the base")}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TROOP_TYPES.map((ty) => (
                    <button
                      key={ty}
                      type="button"
                      data-testid={`fb-type-${ty}`}
                      className={CHIP}
                      style={
                        buildType === ty
                          ? { borderColor: "rgba(252,211,77,0.6)", background: "rgba(245,158,11,0.25)", color: "#fde68a" }
                          : { borderColor: "rgba(255,255,255,0.2)", color: "#e4e4e7" }
                      }
                      onClick={() => setBuildType(ty)}
                    >
                      {ty}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[1, 3, 5, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      data-testid={`fb-count-${n}`}
                      className={CHIP}
                      style={
                        buildCount === n
                          ? { borderColor: "rgba(252,211,77,0.6)", background: "rgba(245,158,11,0.25)", color: "#fde68a" }
                          : { borderColor: "rgba(255,255,255,0.2)", color: "#e4e4e7" }
                      }
                      onClick={() => setBuildCount(n)}
                    >
                      ×{n}
                    </button>
                  ))}
                </div>
                {buildQuote && (
                  <p className="mt-2 text-xs text-text-2">
                    {t("forwardBase.buildCostLine", "Cost: {n} from the depot", { n: buildQuote.cost })}
                    <br />
                    {t("forwardBase.depotHasLine", "Depot has: {n}", { n: Math.floor(selected.depot) })}
                    <br />
                    {t("forwardBase.buildClockLine", "On the muster clock: {n} seconds a troop", { n: 30 })}
                    {!buildQuote.canAfford && (
                      <>
                        <br />
                        <span className="font-medium text-red-200">
                          {t("forwardBase.depotShortLine", "Short: {n} — fly supplies in first", {
                            n: buildQuote.cost - Math.floor(selected.depot),
                          })}
                        </span>
                      </>
                    )}
                  </p>
                )}
                <button
                  type="button"
                  data-testid="fb-build-btn"
                  disabled={!canAct || !buildQuote || !buildQuote.canAfford || !buildQuote.capOk}
                  className={`${BTN_AMBER} mt-2 w-full`}
                  onClick={() =>
                    act(
                      () => forwardBaseBuildFn({ data: { token: token!, siteId: selected.id, type: buildType, count: buildCount } }),
                      t("forwardBase.buildTitle", "Build troops at the base"),
                    )
                  }
                >
                  {t("forwardBase.buildButton", "Build")} ×{buildCount}
                </button>
              </div>

              <button type="button" data-testid="fb-go-ground" className={`${BTN} mt-3 w-full`} onClick={onGoGround}>
                🥾 {t("forwardBase.goGround", "Go to the ground")}
              </button>

              {/* ---- abandon ---- */}
              {!abandonArmed ? (
                <button
                  type="button"
                  className="mt-2 min-h-[44px] w-full rounded-md border border-red-300/30 bg-red-500/10 px-3 text-sm font-medium text-red-200"
                  onClick={() => setAbandonArmed(true)}
                >
                  {t("forwardBase.abandon", "Abandon this base")}
                </button>
              ) : (
                <div className="mt-2 rounded-md border border-red-300/40 bg-red-950/50 p-2.5">
                  <p className="text-xs text-red-100">{t("forwardBase.abandonWarn", "The footprint clears. The depot and every staged troop are left behind. This cannot be undone.")}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      data-testid="fb-abandon-confirm"
                      disabled={!canAct}
                      className="min-h-[44px] flex-1 rounded-md border border-red-300/50 bg-red-500/30 px-3 text-sm font-semibold text-red-50 disabled:opacity-40"
                      onClick={() =>
                        act(
                          () => forwardBaseAbandonFn({ data: { token: token!, siteId: selected.id } }),
                          t("forwardBase.abandon", "Abandon this base"),
                        )
                      }
                    >
                      {t("forwardBase.abandonConfirm", "Strike the base")}
                    </button>
                    <button type="button" className={`${BTN} flex-1`} onClick={() => setAbandonArmed(false)}>
                      {t("forwardBase.cancel", "Cancel")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
