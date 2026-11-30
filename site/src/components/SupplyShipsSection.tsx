// SupplyShipsSection — FORMATION HALL · SUPPLY SHIPS (Ground-Truth Wave 2,
// Workstream 3; Hans, Oct 26 2026: "get the supply runs moving, don't
// worry about interceptors yet, just get the jump ships enabled for
// supplies; we're going to have to reload those jump ships").
//
// Jump ships on supply duty, flying PHYSICAL runs (game/supply-runs.ts):
// load at the depot, travel, unload at the front line, return empty,
// reload. Trip modes: ONE manual trip, RECURRING trips, and
// AUTO-TO-FRONT-LINE (runs until the battle is done or switched off).
// The Ledger Rule holds everywhere: load, per-run cost, and remaining
// home stock are shown BEFORE anything launches, and a launch that
// cannot be paid for refuses VISIBLY, never silently.
//
// NOTE (honest seam): the run engine is client-side state here — home
// stock seeds from the player's real supplies and deliveries land in
// THIS SECTION's own front stockpile (SupplyLedgerState.frontStockpile,
// created in the ref below). It is the same type the ground fight's
// turret gate (fightTurretFire) consumes, but NOT yet a shared instance:
// no live fight attaches one today. Sharing one ledger instance between
// this section and a live fight, and persisting runs server-side, are
// follow-ons, not claimed here.

import { useEffect, useMemo, useRef, useState } from "react";
import type { GameState } from "../game/types";
import { useT } from "./i18n/I18n";
import { allianceOf } from "../game/war/alliances";
import { ensureShipyard } from "../game/shipyard";
import type { ShipClass } from "../game/worldmap";
import {
  createSupplyLedger,
  createSupplyShip,
  haulerSpec,
  launchRun,
  quoteLaunch,
  setAutoFrontLine,
  setLoadAmount,
  setTripMode,
  shipRoutePosition01,
  stepSupplyShip,
  supplyClassForShip,
  type SupplyLedgerState,
  type SupplyShipState,
} from "../game/supply-runs";

interface Props {
  state: GameState;
}

interface FleetShip {
  id: string;
  name: string;
  shipClass: ShipClass;
  status: string;
}

function fleetShips(state: GameState): FleetShip[] {
  const out: FleetShip[] = [];
  for (const s of state.worldMap?.shipyard?.ships ?? []) {
    out.push({ id: s.id, name: s.name, shipClass: s.class, status: s.status });
  }
  const alliance = allianceOf(state, state.gameId ?? "");
  if (alliance) {
    for (const s of ensureShipyard(alliance).ships ?? []) {
      out.push({ id: s.id, name: s.name, shipClass: s.class, status: s.status });
    }
  }
  return out.filter((s) => s.status === "ready");
}

export default function SupplyShipsSection({ state }: Props) {
  const t = useT();
  const fleet = useMemo(() => fleetShips(state), [state.worldMap, state.gameId, state.alliances]);
  const [open, setOpen] = useState(true);
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);

  const ledgerRef = useRef<SupplyLedgerState | null>(null);
  if (!ledgerRef.current) {
    ledgerRef.current = createSupplyLedger(Math.floor(state.resources?.supplies ?? 0), 0);
  }
  const ledger = ledgerRef.current;

  const shipsRef = useRef<Map<string, SupplyShipState>>(new Map());
  for (const s of fleet) {
    if (!shipsRef.current.has(s.id)) {
      shipsRef.current.set(s.id, createSupplyShip(s.id, supplyClassForShip(s.shipClass)));
    }
  }
  const ships = shipsRef.current;

  const [refusals, setRefusals] = useState<Record<string, string>>({});

  // The run clock: while any ship is off the depot, step the fleet.
  const anyFlying = [...ships.values()].some((s) => s.phase !== "idle");
  useEffect(() => {
    if (!anyFlying) return;
    const id = setInterval(() => {
      for (const s of ships.values()) stepSupplyShip(ledger, s, 0.5);
      bump();
    }, 500);
    return () => clearInterval(id);
  }, [anyFlying, ledger, ships]);

  if (!open) {
    return (
      <div className="mb-3 panel p-3 flex items-center justify-between" data-testid="supply-ships-closed">
        <span className="font-semibold">{t("supply.title", "Supply Ships")}</span>
        <button type="button" className="btn shrink-0" data-testid="supply-ships-open" onClick={() => setOpen(true)}>
          {t("supply.open", "Open Supply Ships")}
        </button>
      </div>
    );
  }

  return (
    <section className="mb-3 panel p-4" data-testid="supply-ships-section">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h3 className="font-semibold">{t("supply.title", "Supply Ships")}</h3>
        <button type="button" className="btn shrink-0" data-testid="supply-ships-close" onClick={() => setOpen(false)}>
          {t("supply.close", "Close")}
        </button>
      </div>
      <p className="mb-3 text-sm text-text-2">{t("supply.sub", "Jump ships on supply duty — load at the depot, fly to the front line, unload, come home empty, reload. Every run costs supplies to fly.")}</p>
      <p className="mb-3 text-sm">
        {t("supply.homeStock", "Home stock: {n}").replace("{n}", String(Math.floor(ledger.homeSupplies)))}
        {" · "}
        {t("supply.frontStock", "Front stockpile: {n}").replace("{n}", String(Math.floor(ledger.frontStockpile)))}
      </p>

      {fleet.length === 0 && (
        <p className="text-sm text-text-2">{t("supply.noShips", "No ready ships — build a Fat Cat or another jump ship at the ship yard first.")}</p>
      )}

      <div className="flex flex-col gap-3">
        {fleet.map((f) => {
          const ship = ships.get(f.id)!;
          const spec = haulerSpec(ship.supplyClass);
          const quote = quoteLaunch(ledger, ship);
          const pos = Math.round(shipRoutePosition01(ship) * 100);
          return (
            <div key={f.id} className="rounded-lg border border-white/10 p-3" data-testid={`supply-ship-${f.id}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{f.name}</span>
                <span className="text-sm text-text-2">
                  {t(`supply.class.${ship.supplyClass}`, ship.supplyClass === "fatcat" ? "Fat Cat — heavy hauler" : "Hauler — standard")}
                  {" · "}
                  {t("supply.capacity", "Carries {cap} supplies a load").replace("{cap}", String(spec.capacity))}
                </span>
              </div>
              <p className="mt-1 text-sm">
                {t(`supply.phase.${ship.phase}`, ship.phase)}
                {ship.phase === "idle" && ship.needsReload ? ` — ${t("supply.needsReload", "Empty — needs reload")}` : ""}
                {ship.phase === "enroute" || ship.phase === "returning" ? ` · ${pos}%` : ""}
                {" · "}
                {t("supply.cargo", "In hold: {n}").replace("{n}", String(ship.cargo))}
                {" · "}
                {t("supply.trips", "Trips done: {n}").replace("{n}", String(ship.tripsCompleted))}
              </p>

              {/* LEDGER — load, cost, and what remains, BEFORE launch. */}
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <label className="flex flex-col text-sm">
                  {t("supply.load", "Load (supplies)")}
                  <input
                    type="number"
                    min={0}
                    max={spec.capacity}
                    value={ship.loadAmount || ""}
                    placeholder="0"
                    disabled={ship.phase !== "idle"}
                    onChange={(e) => { setLoadAmount(ship, Number(e.target.value)); bump(); }}
                    className="mt-1 w-28 rounded bg-white/5 px-2 py-1"
                  />
                </label>
                <span className="text-sm">{t("supply.runCost", "Run cost: {n}").replace("{n}", String(spec.runCostSupplies))}</span>
                <span className="text-sm">{t("supply.homeAfter", "Home after launch: {n}").replace("{n}", String(Math.floor(quote.homeAfter)))}</span>
                <button
                  type="button"
                  className="btn-primary shrink-0"
                  disabled={ship.phase !== "idle"}
                  onClick={() => {
                    const r = launchRun(ledger, ship);
                    if (!r.ok) {
                      setRefusals((m) => ({ ...m, [f.id]: r.reason === "no-load"
                        ? t("supply.blocked.no-load", "Load something first.")
                        : t("supply.blocked.cannot-afford", "Not enough home stock for this load + run cost.") }));
                    } else {
                      setRefusals((m) => ({ ...m, [f.id]: "" }));
                    }
                    bump();
                  }}
                >
                  {t("supply.launch", "Launch run")}
                </button>
              </div>
              {refusals[f.id] && <p className="mt-1 text-sm text-red-300" role="alert">{refusals[f.id]}</p>}
              {ship.stoppedReason && (
                <p className="mt-1 text-sm text-amber-300">
                  {t(`supply.stopped.${ship.stoppedReason}`, "Stopped.")}
                </p>
              )}

              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <div className="flex overflow-hidden rounded border border-white/15" role="group" aria-label={t("supply.trip.one", "One trip")}>
                  <button type="button" className={ship.tripMode === "one" && !ship.autoFrontLine ? "btn-primary px-2 py-1" : "px-2 py-1"}
                    onClick={() => { setTripMode(ship, "one"); bump(); }}>
                    {t("supply.trip.one", "One trip")}
                  </button>
                  <button type="button" className={ship.tripMode === "recurring" && !ship.autoFrontLine ? "btn-primary px-2 py-1" : "px-2 py-1"}
                    onClick={() => { setTripMode(ship, "recurring"); bump(); }}>
                    {t("supply.trip.recurring", "Recurring trips")}
                  </button>
                </div>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={ship.autoFrontLine}
                    onChange={(e) => { setAutoFrontLine(ship, e.target.checked); bump(); }} />
                  {t("supply.autoFront", "Auto-ship to the front line")}
                </label>
                <span className="text-text-2">{t("supply.autoFrontHint", "Keeps running until the battle is done or you switch it off.")}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
