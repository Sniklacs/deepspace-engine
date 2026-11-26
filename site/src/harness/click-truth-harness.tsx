// CLICK-TRUTH HARNESS (temporary — stripped in the crew's final
// commit; the drive script + frames stay as the record). Mounts the
// REAL components on a fabricated-but-real GameState: every verb
// stub calls the REAL engine functions on the in-memory state (the
// same code the server fns call), and the state persists to
// localStorage so reload legs prove the records, not the session.
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "../styles/app.css";
import type { GameState } from "../game/types";
import {
  newGame,
  ensureTroops,
  createFormation as engineCreateFormation,
  assignFormationShip as engineAssignShip,
  loadFormationTroops as engineLoad,
  unloadFormationTroops as engineUnload,
  setFormationLocked as engineSetLocked,
  setFormationLeader as engineSetLeader,
  deleteFormation as engineDelete,
  saveFormationPlan as engineSavePlan,
} from "../game/engine";
import { sanitizeFormationPlan } from "../game/formations";
import Ribbon from "../components/shell/Ribbon";
import WorldGlobe from "../components/WorldGlobe";
import type { GlobeFocusTarget } from "../components/WorldGlobe";
import { requestGlobeFocus, subscribeGlobeFocus, takeGlobeFocus } from "../game/globe-focus-store";
import { chorusHeartGlobePosition } from "../game/globe-layers";
import RadarRoom from "../components/rooms/RadarRoom";
import FormationRoom from "../components/rooms/FormationRoom";
import FormationSendBriefing from "../components/FormationSendBriefing";
import { briefingAcked } from "../game/briefing-acks";
import { feedCallInFormations, subscribeFormationCallIn } from "../game/formation-callin-store";
import { formationShortages, formationTroopsByType } from "../game/formations";
import { label, supplyWeight, type TroopType } from "../game/war/troops";
import { VoiceConsole } from "../components/BattleScene/VoiceConsole";
import { I18nProvider } from "../components/i18n/I18n";
import { pushCommsLine } from "../game/comms-store";
import type { WaypointBook } from "../game/waypoints";

const STORE_KEY = "click-truth-state-v1";

function fabricate(): GameState {
  const now = Date.now();
  const st = newGame("Harness", "draconians", now);
  ensureTroops(st, now);
  st.chorusAttention = 80;
  // Home roster: free troops of every kind.
  const roster = st.troops!.home.roster;
  roster.cohorts = [
    { type: "reaver", count: 12, veterans: 0 },
    { type: "bulwark", count: 8, veterans: 0 },
    { type: "longeye", count: 6, veterans: 0 },
    { type: "thunder", count: 4, veterans: 0 },
    // Wardens: NONE at home — all five stand in the garrison below.
    { type: "warden", count: 0, veterans: 0 },
  ] as typeof roster.cohorts;
  // The battle-weight variant (?weight=1): nearly the whole roster's
  // weight is committed to a battle — loads must refuse with the
  // double-spend truth (Amendment 1's engine guard).
  if (typeof location !== "undefined" && location.search.includes("weight=1")) {
    const total = roster.cohorts.reduce((n, c) => n + c.count * supplyWeight(c.type as TroopType), 0);
    roster.committedWeight = Math.max(0, total - supplyWeight("reaver"));
  }
  const leaders = (st.leaders ?? []).filter((l) => l.status === "active");
  // A fresh colony seeds ONE active leader; the same-name flow needs
  // a second — a real second record in the leaders list, not a fork.
  if (leaders.length < 2 && leaders[0]) {
    const second = { ...leaders[0], id: `${leaders[0].id}-2`, name: "Corin Vale", history: [] };
    st.leaders = [...(st.leaders ?? []), second];
    leaders.push(second);
  }
  const heroA = leaders[0];
  const heroB = leaders[1] ?? (st.prologue?.heroes ?? [])[0] ?? leaders[0];
  // Formation A — led, shipped, loaded, planned.
  const a = engineCreateFormation(st, "Iron Wedge", "raid", heroA?.id ?? "", now + 1);
  const ships = st.worldMap?.shipyard?.ships ?? [];
  const shipA = ships.find((s) => s.status === "ready");
  if (a.ok && a.formationId && shipA) {
    engineAssignShip(st, a.formationId, shipA.id, now + 2);
    engineLoad(st, a.formationId, shipA.id, "reaver", 5, now + 3);
    engineLoad(st, a.formationId, shipA.id, "bulwark", 3, now + 4);
    engineSavePlan(st, a.formationId, sanitizeFormationPlan({
      groups: [
        { id: "g1", type: "reaver", count: 5, x: 0.6, y: 0.6, role: "MAIN", enterAtS: 0 },
        { id: "g2", type: "bulwark", count: 3, x: 0.9, y: 0.6, role: "REAR", enterAtS: 30 },
      ],
    }, now + 5), now + 5);
    // Two reavers come back off the ship: the design still calls for
    // five — Iron Wedge stands SHORT 2 Reaver (NEED 5 · HAVE 3), the
    // ledger the tree, the briefing and the call-in all must read.
    engineUnload(st, a.formationId, shipA.id, "reaver", 2, now + 55);
  }
  // A fresh colony seeds ONE ready ship; the twin needs her own —
  // a second real record in the shipyard list, not a fork.
  if (shipA) {
    const yard = st.worldMap?.shipyard;
    if (yard && !yard.ships.some((s) => s.id === `${shipA.id}-b`)) {
      yard.ships = [...yard.ships, { ...shipA, id: `${shipA.id}-b`, name: "Second Eye", status: "ready" as const }];
    }
  }
  // Formation B — the same-name twin (the engine renumbers her) with
  // thunder aboard: thunder reads spoken-for by another formation.
  const b = engineCreateFormation(st, "Iron Wedge", "raid", heroB?.id ?? "", now + 6);
  const shipB = (st.worldMap?.shipyard?.ships ?? []).find((s) => s.status === "ready");
  if (b.ok && b.formationId && shipB) {
    engineAssignShip(st, b.formationId, shipB.id, now + 7);
    engineLoad(st, b.formationId, shipB.id, "thunder", 4, now + 8);
  }
  // Formation C — leaderless by design (Hans's corrected law).
  engineCreateFormation(st, "Paper Wing", "response", "", now + 9);
  // A garrison of wardens out in the field: wardens read field-spoken.
  const me = st.gameId ?? "";
  st.beachheads = [
    {
      id: "bh-harness",
      name: "Harness Post",
      bunkers: [
        {
          id: "bk-harness",
          garrison: { owner: { colonyId: me }, parts: [{ type: "warden", count: 5, tier: 1 }] },
        },
      ],
    } as never,
  ];
  return st;
}

function loadState(): GameState {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as GameState;
  } catch { /* fresh */ }
  const st = fabricate();
  try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch { /* */ }
  return st;
}

function useHarnessState() {
  const [state, setState] = useState<GameState>(loadState);
  const apply = (next: GameState) => {
    // The engine verbs mutate their draft in place; the real app
    // re-renders off a fresh JSON state from the server round-trip.
    // Mirror that exactly: persist + hand React the parsed copy, so
    // every nested identity is new and memos recompute.
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch { /* */ }
    setState(JSON.parse(JSON.stringify(next)) as GameState);
  };
  return { state, apply };
}

function GlobeSection({ state }: { state: GameState }) {
  const [worldFocus, setWorldFocus] = useState<GlobeFocusTarget | null>(null);
  useEffect(
    () =>
      subscribeGlobeFocus(() => {
        const p = takeGlobeFocus();
        if (p) setWorldFocus(p);
      }),
    [],
  );
  return (
    <div>
      <Ribbon
        state={state}
        unread={0}
        onIdentity={() => {}}
        onSettings={() => {}}
        onLedger={() => {}}
        onLearn={() => {}}
        onHall={() => {}}
        onOracle={() => {}}
        onUnbound={() => {}}
        onReports={() => {}}
        onMailbox={() => {}}
        onOpenStores={() => {}}
        onAlertGo={() => {
          const p = chorusHeartGlobePosition();
          requestGlobeFocus(p.lat, p.lon, "chorus");
        }}
      />
      <div style={{ height: "78vh" }}>
        <WorldGlobe state={state} now={Date.now()} focusTarget={worldFocus ?? undefined} fill />
      </div>
    </div>
  );
}

function RadarSection({ state, apply }: { state: GameState; apply: (s: GameState) => void }) {
  return (
    <RadarRoom
      state={state}
      raceId={state.race}
      onLeave={() => {}}
      onNavigate={() => {}}
      onEmplaceRadar={() => {}}
      onWaypoints={(groundId, book: WaypointBook) => {
        const next = { ...state, waypoints: { ...(state.waypoints ?? {}), [groundId]: book } };
        apply(next as GameState);
      }}
    />
  );
}

function FormationSection({ state, apply }: { state: GameState; apply: (s: GameState) => void }) {
  const wrap = (fn: () => { ok: boolean; state?: GameState }) => async (): Promise<boolean> => {
    const res = fn();
    if (res.ok && res.state) apply(res.state);
    return !!res.ok;
  };
  return (
    <FormationRoom
      state={state}
      raceId={state.race}
      onLeave={() => {}}
      onOpenOfficer={() => {}}
      onSaveFormationPlan={(formationId, plan) => {
        const res = engineSavePlan(state, formationId, plan, Date.now());
        if (res.ok && res.state) apply(res.state);
      }}
      onCreateFormation={async (name, type, heroId) => {
        const before = new Set((state.formations?.formations ?? []).map((f) => f.id));
        const res = engineCreateFormation(state, name, type, heroId, Date.now());
        if (!res.ok || !res.state) return null;
        apply(res.state);
        const fresh = (res.state.formations?.formations ?? []).find((f) => !before.has(f.id));
        return fresh?.id ?? null;
      }}
      onLoadTroops={(formationId, shipId, type, count) =>
        wrap(() => engineLoad(state, formationId, shipId, type, count, Date.now()))()}
      onUnloadTroops={(formationId, shipId, type, count) =>
        wrap(() => engineUnload(state, formationId, shipId, type, count, Date.now()))()}
      onDeleteFormation={(formationId) => wrap(() => engineDelete(state, formationId, Date.now()))()}
      onSetLocked={(formationId, locked) => wrap(() => engineSetLocked(state, formationId, locked, Date.now()))()}
      onSetLeader={(formationId, heroId) => wrap(() => engineSetLeader(state, formationId, heroId, Date.now()))()}
      onSquadLibrary={(library) => apply({ ...state, squadLibrary: library })}
    />
  );
}

function BriefingSection({ state }: { state: GameState }) {
  const [sent, setSent] = useState<string>("");
  const [open, setOpen] = useState(false);
  const formation = useMemo(() => {
    const f = (state.formations?.formations ?? []).find((x) => x.name.startsWith("Iron Wedge") && x.heroId);
    return f ?? null;
  }, [state]);
  if (!formation) return <p style={{ color: "#fff" }}>no led formation</p>;
  const acked = briefingAcked("formation-send");
  return (
    <div style={{ padding: 16, color: "#e6dec0", fontFamily: "monospace" }}>
      <p data-testid="briefing-formation-name">{formation.name} — under {formation.heroName}</p>
      <p data-testid="briefing-acked">{acked ? "ACKED — sends go straight through" : "NOT ACKED — the briefing stands"}</p>
      <button type="button" data-testid="briefing-open"
        onClick={() => { if (acked) { setSent("straight through — no stop"); } else { setOpen(true); } }}
        style={{ minHeight: 48, padding: "0 18px", background: "#7a3c10", color: "#fffbe8", border: "none" }}>
        CALL HER OUT (deploy)
      </button>
      {sent && <p data-testid="briefing-sent">{sent}</p>}
      {open && (
        <FormationSendBriefing
          formation={formation}
          onSend={() => { setOpen(false); setSent("SENT — she goes out"); }}
          onStandDown={() => { setOpen(false); setSent("STOOD DOWN — she stays home"); }}
        />
      )}
    </div>
  );
}

function CallInSection({ state }: { state: GameState }) {
  const [receipt, setReceipt] = useState<string>("");
  useEffect(() => {
    const list = (state.formations?.formations ?? []).map((f) => {
      const byType = formationTroopsByType(f);
      const composition = (Object.entries(byType) as [TroopType, number][])
        .filter(([, n]) => n > 0)
        .map(([t, n]) => `${n} ${label(t)}`)
        .join(" · ");
      const shortages = formationShortages(f)
        .filter((s) => s.short > 0)
        .map((s) => `SHORT ${s.short} ${label(s.type)}`)
        .join(" · ");
      return { id: f.id, name: f.name, heroName: f.heroName, status: f.status, locked: !!f.locked, composition, shortages };
    });
    feedCallInFormations(list);
  }, [state]);
  useEffect(
    () =>
      subscribeFormationCallIn((f) => {
        // play.tsx's own answer logic, mirrored line for line (the
        // harness proves the surface + the door; play.tsx's wording
        // is the same code path the parent reviews).
        if (f.status !== "standby") {
          pushCommsLine(null, `${f.name} is already out with her raid — she's in the field, not on standby.`, true);
          setReceipt(`${f.name} is already out with her raid — she's in the field, not on standby.`);
        } else if (!f.heroName) {
          pushCommsLine(null, `${f.name} — no leader: she doesn't go out. Give her a leader in the Formation Room and she'll march.`, true);
          setReceipt(`${f.name} — no leader: she doesn't go out. Give her a leader in the Formation Room and she'll march.`);
        } else {
          const line = `${f.name} stands ready under ${f.heroName}${f.composition ? ` — ${f.composition}` : ""}${f.shortages ? ` · ${f.shortages}` : ""}. No road runs a fresh formation into a standing fight: formations enter at the deploy, before the fight is joined. She marches from the Formations deck.`;
          pushCommsLine(null, line, true);
          setReceipt(line);
        }
      }),
    [],
  );
  return (
    <I18nProvider>
      <div style={{ padding: 12 }}>
        <VoiceConsole onCommand={() => {}} practice={false} />
        <p data-testid="callin-receipt" style={{ color: "#e6dec0", fontFamily: "monospace", fontSize: 12, marginTop: 10 }}>{receipt}</p>
      </div>
    </I18nProvider>
  );
}

function App() {
  const { state, apply } = useHarnessState();
  useEffect(() => { (window as unknown as { __ctState?: GameState }).__ctState = state; }, [state]);
  const [section, setSection] = useState(
    () => (typeof location !== "undefined" ? location.hash.replace("#", "") : "") || "formation",
  );
  useEffect(() => {
    const onHash = () => setSection(location.hash.replace("#", "") || "formation");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ display: "flex", gap: 8, padding: 6, background: "#14150f", flex: "none" }}>
        {["globe", "radar", "formation", "briefing", "callin"].map((s) => (
          <a key={s} href={`#${s}`} onClick={() => setTimeout(() => location.reload(), 30)}
            style={{ color: "#ffb27d", fontFamily: "monospace", fontSize: 12 }}>{s}</a>
        ))}
        <button type="button" data-testid="harness-reset"
          onClick={() => { localStorage.removeItem(STORE_KEY); location.reload(); }}
          style={{ marginLeft: "auto", fontFamily: "monospace", fontSize: 12 }}>RESET STATE</button>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden", position: "relative" }}>
        {section === "globe" && <GlobeSection state={state} />}
        {section === "radar" && <RadarSection state={state} apply={apply} />}
        {section === "formation" && <FormationSection state={state} apply={apply} />}
        {section === "briefing" && <BriefingSection state={state} />}
        {section === "callin" && <CallInSection state={state} />}
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
