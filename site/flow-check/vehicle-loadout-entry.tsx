// VEHICLE LOADOUT CAPTURE HARNESS (dev-only drive target).
// Mounts the REAL shipping surfaces against a REAL fresh colony
// (engine.newGame) whose stores are seeded for the fitting story:
//   · the radial wheel (tap a machine → the round wheel)
//   · the fitting window through the real WindowHost + window-store
//   · the Loadout page (LoadoutTab) with its machine desk
// Every verb runs the REAL model (game/vehicle-loadouts) against a
// cloned state — the same code the server fns call. The server is
// the only thing faked, and it is faked at the transport seam the
// components already abstract (the onVehicleFit callback).
import "../src/styles/app.css";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { newGame } from "../src/game/engine";
import { escortCandidates } from "../src/game/escort";
import {
  applyVehicleFit,
  keeperAttend,
  type FitContext,
  type VehicleFitChange,
  type VehicleId,
} from "../src/game/vehicle-loadouts";
import { VehicleRadialWheel } from "../src/components/VehicleRadialWheel";
import { WindowHost, type WindowCtx } from "../src/components/windows/WindowHost";
import LoadoutTab from "../src/components/LoadoutTab";
import { I18nProvider } from "../src/components/i18n/I18n";
import type { GameState } from "../src/game/types";

function seedState(): GameState {
  const s = newGame("Loadout Proof", "watchers", 1762000000000);
  s.resources.hazmat = 4;
  s.resources.mechkit = 2;
  s.resources.skmech = 1;
  s.resources.armorkit = 3;
  const packs = (s.turretPacks ??= { packs: {}, building: [], fielded: [] });
  packs.packs["thunder-turret"] = 1;
  packs.packs["trebuchet"] = 1;
  packs.packs["plasma-lance"] = 1;
  // The roster the fitting window seats from: standing heroes plus
  // the colony's Leaders (a fresh colony's people ARE its leaders).
  const heroes = escortCandidates(s).map((c) => ({ id: c.id, name: c.name, kind: "hero" as const }));
  const leaders = (s.leaders ?? []).map((l) => ({ id: l.id, name: l.name, kind: "leader" as const }));
  const people = [...heroes, ...leaders];
  if (people[1]) s.pilotSkills = { [people[1].id]: { xp: 450 } };
  if (people[0]) s.mechSkills = { [people[0].id]: { xp: 200 } };
  (window as unknown as { __roster: unknown }).__roster = people;
  return s;
}

function App() {
  const [state, setState] = useState<GameState>(seedState);
  const [wheel, setWheel] = useState<VehicleId | null>(null);

  const fit = (vehicle: VehicleId, change: VehicleFitChange, ctx: FitContext) => {
    const w = window as unknown as { __lastFit: unknown; __fitSeq: number };
    w.__fitSeq = (w.__fitSeq ?? 0) + 1;
    setState((prev) => {
      const next = structuredClone(prev);
      const r = applyVehicleFit(next, vehicle, change, ctx);
      (window as unknown as { __lastFit: unknown }).__lastFit = r;
      return next;
    });
  };
  const attend = (vehicle: VehicleId) => {
    const w = window as unknown as { __lastKeeper: unknown; __fitSeq: number };
    w.__fitSeq = (w.__fitSeq ?? 0) + 1;
    setState((prev) => {
      const next = structuredClone(prev);
      const r = keeperAttend(next, vehicle);
      (window as unknown as { __lastKeeper: unknown }).__lastKeeper = r;
      return next;
    });
  };

  const ctx: WindowCtx = {
    state,
    now: 1762000000000,
    token: "harness",
    onBeginResearch: () => {},
    onVehicleFit: fit,
    onKeeperAttend: attend,
    onAction: () => {},
  };

  return (
    <div style={{ minHeight: "100vh" }}>
      <div style={{ display: "flex", gap: 8, padding: 10 }}>
        <button data-testid="open-wheel-buggy" onClick={() => setWheel("buggy")} style={{ padding: "10px 14px" }}>
          Tap the Doom Buggy
        </button>
        <button data-testid="open-wheel-ship" onClick={() => setWheel("ship")} style={{ padding: "10px 14px" }}>
          Tap the ship
        </button>
      </div>
      {wheel ? <VehicleRadialWheel vehicle={wheel} onClose={() => setWheel(null)} /> : null}
      <WindowHost ctx={ctx} />
      <LoadoutTab
        state={state}
        busy={false}
        onEquip={() => {}}
        onUnequip={() => {}}
        onVehicleFit={fit}
        onKeeperAttend={attend}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <I18nProvider>
    <App />
  </I18nProvider>,
);
