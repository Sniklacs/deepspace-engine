// COCKPIT WALK HARNESS (temporary — stripped in the crew's final
// commit; the drive script + frames stay as the record). Mounts the
// REAL CampStage, CradleScreen, BuggyCockpitRoom and
// ShipCockpitRoom on a fabricated-but-founded GameState (Grays or
// Watchers, home ground built, heroes earned), with play.tsx's
// cockpit wiring copied verbatim in miniature: the rooms' seat
// doors post through the REAL applyVehicleFit / assignFieldHero
// (the exact functions the server fns call on the loaded state),
// GET IN is play.tsx's getInMachine word for word, and the board
// router is play.tsx's table. Everything the doors route TO is the
// production component.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../styles/app.css";
import type { GameState } from "../game/types";
import { newGame, ensureTroops } from "../game/engine";
import { buildHomeGround, homeGroundOf } from "../game/home-ground";
import { recordStand } from "../game/presence";
import { HOME_GROUND_ID } from "../game/home-ground";
import { applyVehicleFit, type VehicleFitChange, type VehicleId } from "../game/vehicle-loadouts";
import { assignFieldHero, type EscortFieldId } from "../game/escort";
import {
  requestBoarding,
  subscribeBoardRequests,
  boardRequestSnapshot,
  consumeBoardRequest,
  type BoardMachine,
} from "../game/board-request";
import { SITE_GROUND_PREFIX } from "../game/site-ground";
import { I18nProvider } from "../components/i18n/I18n";
import CampStage from "../components/CampStage";
import CradleScreen from "../components/screens/CradleScreen";
import BuggyCockpitRoom from "../components/rooms/BuggyCockpitRoom";
import ShipCockpitRoom from "../components/rooms/ShipCockpitRoom";
import type { Tab } from "../game/nav-slots";

const HERO_IDS = [
  "keeper-mend",
  "j-rod",
  "mahaway-wings",
  "vesper-syllabus",
  "semira-revealer",
  "brother-candle",
  "chained-syllabus",
];

function fabricate(race: string): GameState {
  const now = Date.now();
  const st = newGame("Harness", race, now);
  ensureTroops(st, now);
  st.earnedHeroes = HERO_IDS.map((id) => ({ id })) as GameState["earnedHeroes"];
  st.homeGround = buildHomeGround({
    colonyId: st.gameId ?? "harness",
    colonyName: "Harness",
    worldId: st.gameId ?? "home",
    now,
  });
  st.presence = recordStand(
    st as never,
    { groundId: HOME_GROUND_ID, groundLabel: "Harness", x: 0.5, z: 0.5, yaw: 0 },
    now,
  );
  return st;
}

const noop = () => {};

type HTab = "camp" | "colony" | "room-buggy" | "room-ship" | "other";

function Shell({ race }: { race: string }) {
  const [state, setState] = useState<GameState>(() => fabricate(race));
  const stateRef = useRef(state);
  stateRef.current = state;
  const [tab, setTab] = useState<HTab>("camp");
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const fitLogRef = useRef<{ vehicle: string; change: unknown; ok: boolean; error?: string }[]>([]);
  const commsRef = useRef(0);

  // THE FIT DOOR — play.tsx posts applyVehicleFitFn; the server fn
  // loads the state and calls applyVehicleFit(st, vehicle, change,
  // { atBase, moving }) on it. The harness calls the same function
  // on the same shape of state, in memory.
  const actFit = (vehicle: VehicleId, change: VehicleFitChange) => {
    setState((prev) => {
      const next = structuredClone(prev);
      const res = applyVehicleFit(next as never, vehicle, change, { atBase: true, moving: false });
      fitLogRef.current.push({ vehicle, change, ok: res.ok, error: res.error });
      return next;
    });
  };
  const actField = (field: EscortFieldId, heroId: string | null) => {
    setState((prev) => {
      const next = structuredClone(prev);
      assignFieldHero(next, field, heroId);
      return next;
    });
  };

  // A cockpit's GET IN — play.tsx's word, verbatim.
  const getInMachine = (machine: BoardMachine) => {
    const st = stateRef.current;
    if (!st) return;
    const rec = st.vehicleMachines?.[machine] ?? null;
    const gid = rec?.groundId ?? homeGroundOf(st)?.id ?? null;
    if (gid) requestBoarding(machine, gid);
    else setTab("colony");
  };

  // THE MACHINE DOOR — ROUTING: play.tsx's board table, verbatim
  // in miniature (the harness's tabs stand in for the shell's).
  useEffect(() => {
    const route = () => {
      const req = boardRequestSnapshot();
      if (!req) return;
      const st = stateRef.current;
      const gid = req.groundId;
      if (gid === homeGroundOf(st)?.id || gid.startsWith("subsec-")) setTab("colony");
      else if ((st.beachheads ?? []).some((b) => b.id === gid)) setTab("other");
      else if (gid.startsWith(SITE_GROUND_PREFIX)) setTab("other");
      else if (gid.startsWith("xw:")) consumeBoardRequest(req.nonce);
    };
    route();
    return subscribeBoardRequests(route);
  }, []);

  // The drive reads the shell's truth here: the tab, the fit record
  // itself (the book every serve reads), and the fit door's log.
  (window as unknown as { __walk?: unknown }).__walk = {
    tab: () => tabRef.current,
    fits: () => stateRef.current.vehicleFits ?? null,
    fitLog: () => fitLogRef.current,
    comms: () => commsRef.current,
    race: () => stateRef.current.race,
  };

  const switchTab = (t: Tab) => {
    if (t === "camp" || t === "colony" || t === "room-buggy" || t === "room-ship") setTab(t);
    else setTab("other");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ display: "flex", gap: 8, padding: 6, background: "#14150f", flex: "none", alignItems: "center" }}>
        {(["camp", "colony", "room-buggy", "room-ship"] as HTab[]).map((tb) => (
          <button
            key={tb}
            type="button"
            data-testid={`harness-tab-${tb}`}
            onClick={() => setTab(tb)}
            style={{ color: tab === tb ? "#ffd9a0" : "#ffb27d", fontFamily: "monospace", fontSize: 12 }}
          >
            {tb}
          </button>
        ))}
        <span data-testid="harness-tab-now" style={{ marginLeft: "auto", color: "#9fd", fontFamily: "monospace", fontSize: 12 }}>
          {tab}
        </span>
      </div>
      <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
        {tab === "camp" && (
          <CampStage state={state} onEnter={switchTab} onOpenMailbox={noop} onClose={noop} />
        )}
        {tab === "colony" && (
          <CradleScreen
            state={state}
            now={Date.now()}
            timeTokens={{}}
            onPurify={noop}
            onSpeedup={noop as never}
            onOpenAlliance={noop}
            onClaim={noop}
            onDeploy={noop as never}
            onOpenCodex={noop}
            onOpenStore={noop}
            onForgeRoll={noop}
            onForgeMelt={noop}
            onRelicDraw={noop}
            onRelicRename={noop}
            onField={noop}
            onLeaveHeight={noop}
            canLeaveHeight={false}
            onAction={noop as never}
            onNavigate={switchTab as never}
            onGoLabView={noop}
            onGoWorkshop={noop}
            onCommitSupplies={noop as never}
            onCraftExpedition={noop}
          />
        )}
        {tab === "room-buggy" && (
          <BuggyCockpitRoom
            state={state}
            raceId={state.race}
            onLeave={() => setTab("camp")}
            onGetIn={() => getInMachine("buggy")}
            onSeatCrew={(seat, heroId) =>
              actFit("buggy", seat === "gunner" ? { type: "seat-gunner", heroId } : { type: "seat", heroId })
            }
          />
        )}
        {tab === "room-ship" && (
          <ShipCockpitRoom
            state={state}
            raceId={state.race}
            onLeave={() => setTab("camp")}
            onNavigate={switchTab}
            onAssignField={actField}
            onSeatStation={(station, heroId) => actFit("ship", { type: "seat-station", station, heroId })}
            onOpenComms={() => { commsRef.current += 1; }}
            onGetIn={() => getInMachine("ship")}
          />
        )}
        {tab === "other" && (
          <div style={{ color: "#ffb27d", fontFamily: "monospace", fontSize: 13, padding: 16 }}>
            harness: navigated off the walked surfaces
          </div>
        )}
      </div>
    </div>
  );
}

function App() {
  const [race, setRace] = useState(
    () => (typeof location !== "undefined" ? location.hash.replace("#", "") : "") || "grays",
  );
  useEffect(() => {
    const onHash = () => setRace(location.hash.replace("#", "") || "grays");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return (
    <I18nProvider>
      <Shell key={race} race={race === "watchers" ? "watchers" : "grays"} />
    </I18nProvider>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
