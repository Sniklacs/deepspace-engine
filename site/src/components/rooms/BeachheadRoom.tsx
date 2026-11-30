// BEACHHEAD — operation 11 (Rooms Integration, Nov 23 2026).
// Enki's post: landing & embarkation on the colony's own ground.
//
// THE DOOR DECISION (this crew's, recorded in the checkpoint): this
// room is the beachhead's FACE — it hosts the standing beachhead's
// real verbs on the Lab ground skin. The standing `beachhead` tab
// (BeachheadPage/BeachheadView, the wide war) keeps working
// untouched, and the two doors do not fork anything: both read the
// same state.beachheads and fire the same beachheadOrderFn /
// forward-base server fns through play.tsx's one act() plumbing.
// One beachhead, two doors — the Camp door lands here, the BottomNav
// door lands on the wide war, and a stone in this room walks to the
// wide war (and its Return walks back to the Cradle as always).
//
// NO SQUARES: the ground is the surface. Bunkers stand as mounds on
// the dirt at their real positions; garrisons stand as troop figures
// beside their mound; orders are stones at the pad's edge; board
// lines are carved on stones; Enki stands at his post as a figure.
//
//   STAGE / LOAD BY HAND — the home roster's kinds stand at the
//     apron edge as figures; tap one to stage a body (counts are the
//     real at-home roster), drag a staged figure onto the Doom Buggy
//     to load her by hand. The loaded buggy HERSELF is the send
//     control (the Lab square hunt's ruling): tap her with a
//     destination mound chosen and she ships the loaded force —
//     the real beachheadOrderFn garrison/assault column launch.
//   VERBS on the chosen mound's stones: garrison / assault (the
//     staged force, or the loaded force), relieve (fresh staged
//     force takes over), withdraw (free — marches home), stock
//     (depot amount stone), emplace (a real turret pack from the
//     pack inventory), dismantle / clear wreck per emplaced kit.
//   DESTINATION STONES — forward-base sites on this front stand as
//     named stones; a chosen base offers its real ship verbs
//     (forwardBaseShipFn load, forwardBaseLaunchFn launch).
//   ARRIVALS — columns on the road are the real BeachheadColumns,
//     drawn at columnPositionAt(now); nothing here is generated.
//   THE MACHINE (beachhead pass, Nov 24 2026) — the buggy is THE
//     Doom Buggy on her real parked record (vehicle-persistence):
//     she stands here only when her record names this ground, with
//     her state carved under her and her GET IN door beside her
//     (board-request, the boarding build's one machine door). When
//     she stands elsewhere a parking stone names her ground, her
//     state and her door — a vehicle is never "just a card" again.
//     The ship gets the same truth as a board stone when her record
//     names this ground. Enki speaks through the voice engine.
import { useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import {
  beachheadSummary, bunkerCapacity, bunkerDefenses, bunkerDepot, bunkerViewState,
  columnPositionAt, forceCounts, kitWrecked, sameController,
  type Beachhead, type Bunker, type ControllerRef, type TroopCounts,
} from "../../game/war/beachheads";
import { TROOP_TYPES, label, rosterByType, type TroopType } from "../../game/war/troops";
import { packInventory, turretPackStateOf } from "../../game/turret-packs";
import { assignedEscortId, escortCandidates } from "../../game/escort";
import { ROOM_SHARED_ART, roomSkinResolution } from "../../game/rooms-art";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import TroopFigure from "../TroopFigure";
import { savedBuggyFor, savedShipFor } from "../../game/vehicle-persistence";
import { BUGGY_TANK } from "../../game/vehicle-power";
import { requestBoarding } from "../../game/board-request";
import { homeGroundOf } from "../../game/home-ground";
import { voiceEngine } from "../../game/voice/voice-engine";

export type BeachheadRoomOrderOpts = { amount?: number; turret?: string; emplacedIndex?: number };
export type BeachheadRoomVerb = "garrison" | "assault" | "relieve" | "withdraw" | "stock" | "emplace" | "dismantle" | "clearWreck";

const ZERO: Record<TroopType, number> = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
const STOCK_STEPS = [10, 25, 50] as const;
const LOAD_STEPS = [25, 50, 100] as const;

export default function BeachheadRoom({
  state, now, raceId, onLeave, onOpenWideWar, onOrder, onForwardBaseShip, onForwardBaseLaunch,
}: {
  state: GameState;
  now: number;
  raceId?: string | null;
  onLeave: () => void;
  /** the second door — the standing wide-war face, same state */
  onOpenWideWar: () => void;
  onOrder: (beachheadId: string, bunkerId: string, verb: BeachheadRoomVerb, troops: TroopCounts, opts?: BeachheadRoomOrderOpts) => void;
  onForwardBaseShip: (siteId: string, loadAmount: number) => void;
  onForwardBaseLaunch: (siteId: string) => void;
}) {
  const beachheads = state.beachheads ?? [];
  const [bhId, setBhId] = useState<string | null>(null);
  const bh: Beachhead | undefined = beachheads.find((b) => b.id === bhId) ?? beachheads[0];
  const viewer: ControllerRef = useMemo(
    () => ({ colonyId: state.gameId ?? "", colonyName: state.playerName ?? "Commander", worldId: state.gameId ?? "home" }),
    [state.gameId, state.playerName],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fbId, setFbId] = useState<string | null>(null);
  const [staged, setStaged] = useState<Record<TroopType, number>>({ ...ZERO });
  const [loaded, setLoaded] = useState<Record<TroopType, number>>({ ...ZERO });
  const [stockIdx, setStockIdx] = useState(0);
  const [loadIdx, setLoadIdx] = useState(0);
  const [dragKind, setDragKind] = useState<TroopType | null>(null);
  const buggyRef = useRef<HTMLDivElement | null>(null);

  const roster = state.troops?.home.roster ?? null;
  const atHome = roster ? rosterByType(roster) : ZERO;
  const summary = bh ? beachheadSummary(bh, viewer) : null;
  const selected: Bunker | null = bh?.bunkers.find((b) => b.id === selectedId) ?? null;
  const fbSites = bh ? (state.forwardBaseSites ?? []).filter((s) => s.beachheadId === bh.id) : [];
  const fb = fbSites.find((s) => s.id === fbId) ?? null;
  const packState = useMemo(() => turretPackStateOf(state), [state]);
  const packs = packInventory(packState);
  const keeperId = assignedEscortId(state, "beachhead");
  const keeper = keeperId ? escortCandidates(state).find((c) => c.id === keeperId) ?? null : null;

  // THE MACHINES THEMSELVES (beachhead pass, Nov 24 2026): the buggy
  // in this room is THE Doom Buggy — her real parked record
  // (vehicle-persistence, the boarding build's machine truth), never
  // a painted card. She stands in the room only when her record names
  // THIS beachhead's ground (a beachhead's groundId is its id — the
  // same id BeachheadView hands GroundView); when she stands
  // elsewhere the room says where, with her state, and her door walks
  // to her there (board-request — the one machine door, not forked).
  const buggyRec = state.vehicleMachines?.buggy ?? null;
  const buggyHere = bh ? savedBuggyFor(state.vehicleMachines, bh.id) : null;
  const shipHere = bh ? savedShipFor(state.vehicleMachines, bh.id) : null;
  const homeGroundId = homeGroundOf(state)?.id ?? null;
  const groundName = (groundId: string): string => {
    if (homeGroundId && groundId === homeGroundId) return "the Cradle's ground";
    const other = beachheads.find((b) => b.id === groundId);
    return other ? `${other.name}'s ground` : "another ground";
  };
  const buggyHullPct = buggyRec ? Math.round(((buggyRec.hull01 ?? 1) as number) * 100) : null;
  const buggyStateLine = buggyRec
    ? buggyRec.destroyed
      ? `a wreck where she stands — hull ${buggyHullPct}%`
      : `hull ${buggyHullPct}%${buggyRec.power ? ` · fuel ${Math.round(buggyRec.power.fuel * 10) / 10} of ${BUGGY_TANK.fuel} packs · battery ${Math.round(buggyRec.power.battery * 10) / 10} of ${BUGGY_TANK.battery}` : ""}${typeof buggyRec.feed === "number" ? ` · gun feed aboard: ${Math.floor(buggyRec.feed)}` : ""}`
    : null;
  const shipStateLine = shipHere
    ? shipHere.mode === "down"
      ? "down — a wreck on this ground"
      : `hull ${Math.round(((shipHere.hull01 ?? 1) as number) * 100)}%${typeof shipHere.feed === "number" ? ` · gun feed aboard: ${Math.floor(shipHere.feed)}` : ""}`
    : null;

  const stagedTotal = TROOP_TYPES.reduce((s, t) => s + staged[t], 0);
  const loadedTotal = TROOP_TYPES.reduce((s, t) => s + loaded[t], 0);
  const myColumns = bh ? bh.columns.filter((c) => sameController(c.owner, viewer)) : [];
  const lastColumn = myColumns.length ? [...myColumns].sort((a, b) => b.departAt - a.departAt)[0] : null;
  const lastEvent = !bh
    ? "no front stands"
    : lastColumn
      ? `a column of ${lastColumn.parts.reduce((s, p) => s + p.count, 0)} marches — ${lastColumn.intent}, lands ${new Date(lastColumn.arriveAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
      : bh.columns.length
        ? `${bh.columns.length} column${bh.columns.length === 1 ? "" : "s"} on the road`
        : "the road stands quiet";

  // Enki speaks through the game's voice engine (beachhead pass,
  // Nov 24 2026) — the raw speechSynthesis bypass the Formation room
  // already struck is struck here too: one voice path for every room.
  const speak = (line: string) => {
    voiceEngine.cue({ id: `beachhead-enki-${line.length}-${line.slice(0, 12)}`, line, speaker: { id: "enki" } });
  };
  const enkiLine = bh
    ? `${summary?.heldByViewer ?? 0} of ${summary?.total ?? 0} mounds held. ${stagedTotal} staged, ${loadedTotal} loaded by hand. ${lastEvent}.`
    : "No front stands yet — the wide war raises the first beachhead.";

  const sendLoaded = () => {
    if (!bh || !selected || loadedTotal === 0) return;
    const mine = !!selected.garrison && sameController(selected.garrison.owner, viewer);
    const verb: BeachheadRoomVerb = !selected.garrison && !selected.conversion ? "garrison" : mine ? "garrison" : "assault";
    onOrder(bh.id, selected.id, verb, { ...loaded });
    setLoaded({ ...ZERO });
  };

  /** The skin this stage stands on — a "race-family" source means
   *  the race's cradle skin stands in as a holding ground for the
   *  owed beachhead ground painting, named on a plate (the
   *  Shipyard pattern). */
  const skin = roomSkinResolution("beachhead", raceId);
  const skinRace = (raceId ?? WORLD_CONFIG_PUBLIC.raceLock ?? "").trim().toLowerCase();
  const skinRaceName = skinRace ? skinRace.charAt(0).toUpperCase() + skinRace.slice(1) : "";

  return (
    <OperationsRoomShell room="beachhead" raceId={raceId} title="Beachhead"
      sub="Enki's post — landing and embarkation" onLeave={onLeave}>
      {/* HOLDING SKIN PLATE — stands only where the race's cradle
          skin stands in for the owed ground painting. It sits at
          13%, below the room's own front-status lines — at the
          shell's 1.5% it collided with them on glass (drive frame
          08, Nov 24 2026). */}
      {skin.source === "race-family" ? (
        <p className="pointer-events-none absolute left-1/2 top-[13%] z-10 w-[88%] -translate-x-1/2 text-center text-[11px] font-semibold text-white/70"
          data-testid="beachhead-holding-skin" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Holding skin — the {skinRaceName} cradle stands in for the beachhead ground until her own ground painting is drawn.
        </p>
      ) : null}
      {!bh ? (
        <div className="absolute inset-x-[6%] top-[32%] text-center" data-testid="beachhead-room-empty">
          <p className="text-base text-white/90" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>No beachhead stands yet.</p>
          <p className="mt-1 text-sm text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            The front is raised and fought on the wide war — this ground receives what stands there.
          </p>
          <button type="button" data-testid="beachhead-room-wide-door" onClick={onOpenWideWar}
            className="mt-2 touch-manipulation bg-transparent text-sm font-semibold text-amber-200 underline decoration-dotted underline-offset-4">
            To the wide war →
          </button>
        </div>
      ) : (
        <>
          {/* BOARD STONES — counts + last event, carved at the pad's edge.
              z-10 (beachhead pass, Nov 24 2026): the ground layer below
              is inset-0 and later in the DOM, so it stood OVER this row
              and ate every tap meant for it — the wide-war door, the
              front stones and the ship's door were dead under a
              transparent sheet (elementFromPoint at their centers
              returned the ground). The row stands above the ground. */}
          <div className="absolute inset-x-[2%] top-[1.5%] z-10 flex flex-wrap gap-x-4 gap-y-0.5" data-testid="beachhead-board">
            <span className="text-[12px] font-bold uppercase tracking-wider text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {bh.name} — mounds {summary?.total ?? 0} · held {summary?.heldByViewer ?? 0} · empty {summary?.empty ?? 0} · turning {summary?.converting ?? 0}
            </span>
            <span className="text-[12px] text-white/70" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>Last: {lastEvent}</span>
            {beachheads.length > 1 ? beachheads.map((b) => (
              <button key={b.id} type="button" data-testid={`bh-stone-${b.id}`} aria-pressed={b.id === bh.id}
                onClick={() => { setBhId(b.id); setSelectedId(null); setFbId(null); }}
                className="touch-manipulation bg-transparent text-[12px] font-semibold"
                style={{ color: b.id === bh.id ? "#ffd9a0" : "rgba(255,255,255,.6)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                {b.name}
              </button>
            )) : null}
            <button type="button" data-testid="beachhead-room-wide-door" onClick={onOpenWideWar}
              className="touch-manipulation bg-transparent text-[12px] font-semibold text-sky-200/90 underline decoration-dotted underline-offset-4"
              style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              The wide war — the standing face →
            </button>
            {shipHere ? (
              <button type="button" data-testid="ship-board" onClick={() => requestBoarding("ship", bh.id)}
                className="touch-manipulation bg-transparent text-[12px] font-semibold text-amber-100/90 underline decoration-dotted underline-offset-4"
                style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                Your ship stands on this ground — {shipStateLine} · Get in →
              </button>
            ) : null}
          </div>

          {/* THE GROUND — mounds at their real positions, garrisons as figures */}
          <div className="absolute inset-0" data-testid="beachhead-ground">
            {bh.bunkers.map((b) => {
              const st = bunkerViewState(b);
              const mine = !!b.garrison && sameController(b.garrison.owner, viewer);
              const counts = forceCounts(b.garrison);
              const topKind = TROOP_TYPES.reduce<TroopType>((best, t) => (counts[t] > counts[best] ? t : best), "warden");
              const sel = selected?.id === b.id;
              return (
                <div key={b.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${4 + b.x * 92}%`, top: `${14 + b.y * 58}%` }}>
                  <button type="button" data-testid={`mound-${b.id}`} aria-pressed={sel} aria-label={`Mound — ${st}${mine ? ", held by you" : ""}`}
                    onClick={() => { setSelectedId(b.id); setFbId(null); }}
                    className="touch-manipulation bg-transparent">
                    <span aria-hidden="true" className="block h-9 w-14"
                      style={{
                        borderRadius: "50% 50% 46% 54% / 68% 70% 30% 32%",
                        background: sel
                          ? "radial-gradient(ellipse at 50% 35%, rgba(255,170,60,.75), rgba(70,45,20,.9) 70%)"
                          : mine
                            ? "radial-gradient(ellipse at 50% 35%, rgba(96,180,255,.5), rgba(25,35,55,.9) 70%)"
                            : st === "empty"
                              ? "radial-gradient(ellipse at 50% 35%, rgba(200,200,200,.28), rgba(40,38,34,.9) 70%)"
                              : "radial-gradient(ellipse at 50% 35%, rgba(255,90,70,.5), rgba(55,25,20,.9) 70%)",
                        boxShadow: "0 4px 8px rgba(0,0,0,.55)",
                      }} />
                    <span className="block text-center text-[10px] font-bold text-white/85" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                      {b.depth} · {st === "held" ? (mine ? "yours" : "held") : st}
                    </span>
                  </button>
                  {b.garrison && counts[topKind] > 0 ? (
                    <TroopFigure kind={topKind} raceId={raceId}
                      className="pointer-events-none absolute -top-7 right-[-14px] w-6" style={{ filter: "drop-shadow(0 3px 4px rgba(0,0,0,.6))" }} />
                  ) : null}
                </div>
              );
            })}
            {/* columns on the road — real arrivals, at their real march position */}
            {bh.columns.map((col) => {
              const dest = bh.bunkers.find((b) => b.id === col.toBunkerId);
              if (!dest) return null;
              const pos = columnPositionAt(col, dest, now);
              const topKind = col.parts.reduce<TroopType>((best, p) => (p.count > (col.parts.find((q) => q.type === best)?.count ?? 0) ? p.type : best), col.parts[0]?.type ?? "warden");
              return (
                <TroopFigure key={col.id} kind={topKind} raceId={raceId}
                  testId={`column-${col.id}`}
                  className="pointer-events-none absolute w-7 -translate-x-1/2 -translate-y-1/2 opacity-95"
                  style={{ left: `${4 + pos.x * 92}%`, top: `${14 + pos.y * 58}%`, filter: "drop-shadow(0 3px 5px rgba(0,0,0,.65))" }} />
              );
            })}
            {/* forward-base destination stones */}
            {fbSites.map((s) => (
              <button key={s.id} type="button" data-testid={`fb-stone-${s.id}`} aria-pressed={fb?.id === s.id}
                onClick={() => { setFbId(s.id); setSelectedId(null); }}
                className="absolute -translate-x-1/2 -translate-y-1/2 touch-manipulation bg-transparent text-center"
                style={{ left: `${4 + s.x * 92}%`, top: `${14 + s.y * 58}%` }}>
                <span aria-hidden="true" className="mx-auto block h-5 w-9" style={{ borderRadius: "46% 54% 50% 50% / 60% 62% 38% 40%", background: "radial-gradient(ellipse at 50% 35%, rgba(255,215,140,.6), rgba(60,48,25,.9) 72%)", boxShadow: "0 3px 6px rgba(0,0,0,.55)" }} />
                <span className="block text-[10px] font-bold text-amber-100/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>{s.name}</span>
              </button>
            ))}
          </div>

          {/* THE APRON — staged figures stand here; drag one onto the
              buggy to load her by hand; the buggy herself sends them */}
          <div className="absolute bottom-[15%] left-[2%] w-[30%] max-w-[260px]" data-testid="beachhead-apron">
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/55" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {buggyHere
                ? "The apron — tap a kind to stage · drag a figure onto the buggy to load"
                : "The apron — tap a kind to stage · the buggy stands elsewhere, so the mound stones send the staged force"}
            </p>
            <div className="mt-1 flex items-end gap-2">
              {TROOP_TYPES.map((t) => (
                <div key={t} className="text-center">
                  <div role="button" tabIndex={0} aria-label={`${label(t)} — drag onto the buggy to load by hand`}
                    data-testid={`apron-figure-${t}`}
                    className="w-10 touch-none select-none"
                    draggable={false}
                    onPointerDown={(e: RPointerEvent<HTMLDivElement>) => { setDragKind(t); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
                    onPointerUp={(e: RPointerEvent<HTMLDivElement>) => {
                      if (dragKind === t && buggyRef.current) {
                        const r = buggyRef.current.getBoundingClientRect();
                        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && staged[t] > 0) {
                          setLoaded((l) => ({ ...l, [t]: l[t] + 1 }));
                          setStaged((s) => ({ ...s, [t]: s[t] - 1 }));
                        }
                      }
                      setDragKind(null);
                    }}>
                    <TroopFigure kind={t} raceId={raceId} className="block w-full" style={{ filter: "drop-shadow(0 3px 5px rgba(0,0,0,.6))", opacity: atHome[t] > 0 ? 1 : 0.35 }} />
                  </div>
                  <button type="button" data-testid={`stage-${t}`} disabled={atHome[t] - staged[t] - loaded[t] <= 0}
                    onClick={() => setStaged((s) => ({ ...s, [t]: s[t] + 1 }))}
                    className="touch-manipulation bg-transparent text-[11px] font-bold text-white/90 disabled:opacity-40" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                    {label(t)} +1
                  </button>
                  <span className="block text-[10px] text-white/60" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
                    home {atHome[t] - staged[t] - loaded[t]} · staged {staged[t]}
                  </span>
                  {staged[t] > 0 ? (
                    <button type="button" data-testid={`unstage-${t}`} onClick={() => setStaged((s) => ({ ...s, [t]: Math.max(0, s[t] - 1) }))}
                      className="touch-manipulation bg-transparent text-[10px] text-white/60 underline decoration-dotted underline-offset-2">−1 back</button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          {/* THE BUGGY — the machine herself, on her parked record.
              Standing here: tap her, loaded, with a mound chosen, and
              she ships; her state is carved under her and her GET IN
              door stands beside her (the one machine door — board-
              request to this ground, where BeachheadView's GroundView
              seats the player by the same verb as the walk-up door).
              Standing elsewhere: no card pretends she is here — a
              parking stone names her ground, her state, and her door. */}
          {buggyHere ? (
            <div ref={buggyRef} className="absolute bottom-[16%] left-[38%] w-[17%] max-w-40" data-testid="beachhead-buggy"
              style={{ background: "radial-gradient(ellipse at 50% 38%, rgba(0,0,0,.52), transparent 72%)" }}>
              <button type="button" data-testid="buggy-send" onClick={sendLoaded}
                className="touch-manipulation bg-transparent" aria-label={loadedTotal > 0 ? "The loaded buggy — tap to send her to the chosen mound" : "The Doom Buggy — nothing loaded yet"}>
                <img src={ROOM_SHARED_ART.doomBuggy} alt="" aria-hidden="true" draggable={false} className="block w-full" style={{ filter: "drop-shadow(0 5px 7px rgba(0,0,0,.65))" }} />
                <span className="block text-center text-[11px] font-bold text-amber-100/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                  {loadedTotal > 0 ? `Loaded: ${TROOP_TYPES.filter((t) => loaded[t] > 0).map((t) => `${label(t)} ×${loaded[t]}`).join(" · ")} — tap her to send` : "Nothing loaded — drag staged figures onto her"}
                </span>
              </button>
              <p className="mt-0.5 text-center text-[10px] leading-snug text-white/75" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }} data-testid="buggy-state">
                The Doom Buggy — {buggyRec?.destroyed ? "a wreck on this ground" : "standing on this ground"} · {buggyStateLine}
              </p>
              <button type="button" data-testid="buggy-board" onClick={() => requestBoarding("buggy", bh.id)}
                className="mt-0.5 w-full touch-manipulation bg-transparent text-center text-[11px] font-bold uppercase tracking-wider text-amber-100/90 underline decoration-dotted underline-offset-4"
                style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                Get in — her seat
              </button>
            </div>
          ) : (
            <div className="absolute bottom-[16%] left-[36%] w-[24%] max-w-60 px-1" data-testid="beachhead-buggy-away"
              style={{ background: "radial-gradient(ellipse at 50% 42%, rgba(0,0,0,.55), transparent 74%)" }}>
              <p className="text-[11px] leading-snug text-white/80" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                {buggyRec
                  ? <>The Doom Buggy stands on {groundName(buggyRec.groundId)} — {buggyStateLine}. She is not on this ground, so no hand loads her here.</>
                  : <>The Doom Buggy has not stood on any ground yet — she waits at the Cradle.</>}
              </p>
              {buggyRec || homeGroundId ? (
                <button type="button" data-testid="buggy-board" onClick={() => requestBoarding("buggy", buggyRec?.groundId ?? homeGroundId!)}
                  className="mt-1 touch-manipulation bg-transparent text-[11px] font-bold uppercase tracking-wider text-amber-100/90 underline decoration-dotted underline-offset-4"
                  style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                  Go to her — get in
                </button>
              ) : null}
            </div>
          )}

          {/* ORDER STONES — the chosen mound's verbs, on stones at the edge */}
          {selected ? (
            <div className="absolute inset-x-[2%] bottom-[1.5%]" data-testid="beachhead-orders">
              <p className="text-[12px] text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                <b>{selected.depth} mound</b> — {bunkerViewState(selected)}
                {selected.garrison ? ` · garrison ${TROOP_TYPES.filter((t) => forceCounts(selected.garrison)[t] > 0).map((t) => `${label(t)} ×${forceCounts(selected.garrison)[t]}`).join(" · ")} (${selected.garrison.owner.colonyName})` : " · stands empty"}
                {` · holds ${bunkerCapacity(selected)} · depot ${bunkerDepot(selected)}`}
                {bunkerDefenses(selected).length ? ` · kit: ${bunkerDefenses(selected).map((k) => k.name).join(", ")}` : ""}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                {(() => {
                  const mine = !!selected.garrison && sameController(selected.garrison.owner, viewer);
                  const sendVerb: BeachheadRoomVerb | null = !selected.garrison && !selected.conversion ? "garrison" : mine ? "garrison" : selected.conversion ? null : "assault";
                  return (
                    <>
                      {sendVerb ? (
                        <button type="button" data-testid="order-send" disabled={stagedTotal === 0}
                          onClick={() => { onOrder(bh.id, selected.id, sendVerb, { ...staged }); setStaged({ ...ZERO }); }}
                          className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-wider disabled:opacity-40"
                          style={{ color: "#ffd9a0", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                          {sendVerb === "assault" ? "Assault" : mine ? "Reinforce" : "Garrison"} — the staged {stagedTotal}
                        </button>
                      ) : null}
                      {mine && selected.garrison ? (
                        <>
                          <button type="button" data-testid="order-relieve" disabled={stagedTotal === 0}
                            onClick={() => { onOrder(bh.id, selected.id, "relieve", { ...staged }); setStaged({ ...ZERO }); }}
                            className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-wider disabled:opacity-40" style={{ color: "#ffd9a0", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                            Relieve — fresh {stagedTotal} take over
                          </button>
                          <button type="button" data-testid="order-withdraw"
                            onClick={() => onOrder(bh.id, selected.id, "withdraw", { ...ZERO })}
                            className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-wider text-red-200/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                            Withdraw — march home
                          </button>
                          <button type="button" data-testid="order-stock"
                            onClick={() => { onOrder(bh.id, selected.id, "stock", { ...ZERO }, { amount: STOCK_STEPS[stockIdx] }); setStockIdx((i) => (i + 1) % STOCK_STEPS.length); }}
                            className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-wider text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                            Stock the depot +{STOCK_STEPS[stockIdx]}
                          </button>
                          {packs.map((p) => (
                            <button key={p.kind} type="button" data-testid={`order-emplace-${p.kind}`}
                              onClick={() => onOrder(bh.id, selected.id, "emplace", { ...ZERO }, { turret: p.kind })}
                              className="touch-manipulation bg-transparent text-[12px] font-semibold text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                              Emplace pack ×{p.count}
                            </button>
                          ))}
                          {bunkerDefenses(selected).map((k, i) => kitWrecked(k) ? (
                            <button key={i} type="button" data-testid={`order-clearwreck-${i}`}
                              onClick={() => onOrder(bh.id, selected.id, "clearWreck", { ...ZERO }, { emplacedIndex: i })}
                              className="touch-manipulation bg-transparent text-[12px] font-semibold text-amber-200" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                              Clear wreck — {k.name}
                            </button>
                          ) : (
                            <button key={i} type="button" data-testid={`order-dismantle-${i}`}
                              onClick={() => onOrder(bh.id, selected.id, "dismantle", { ...ZERO }, { turret: k.kind, emplacedIndex: i })}
                              className="touch-manipulation bg-transparent text-[12px] font-semibold text-white/75" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                              Dismantle — {k.name}
                            </button>
                          ))}
                        </>
                      ) : null}
                      {selected.conversion && sameController(selected.conversion.by, viewer) ? (
                        <button type="button" data-testid="order-withdraw-crew"
                          onClick={() => onOrder(bh.id, selected.id, "withdraw", { ...ZERO })}
                          className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-wider text-red-200/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                          Withdraw crew — cancel the taking
                        </button>
                      ) : null}
                    </>
                  );
                })()}
              </div>
            </div>
          ) : fb ? (
            <div className="absolute inset-x-[2%] bottom-[1.5%]" data-testid="beachhead-fb">
              <p className="text-[12px] text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                <b>{fb.name}</b> — forward base · depot {fb.depot} · staged {TROOP_TYPES.reduce((s, t) => s + (fb.staged[t] ?? 0), 0)} · deliveries {fb.deliveries}
                {fb.ship ? ` · ship ${fb.ship.phase}` : " · no ship on the route"}
              </p>
              <div className="mt-0.5 flex flex-wrap gap-x-4">
                <button type="button" data-testid="fb-load-ship"
                  onClick={() => { onForwardBaseShip(fb.id, LOAD_STEPS[loadIdx]); setLoadIdx((i) => (i + 1) % LOAD_STEPS.length); }}
                  className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-wider" style={{ color: "#ffd9a0", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                  Load her ship +{LOAD_STEPS[loadIdx]}
                </button>
                <button type="button" data-testid="fb-launch"
                  onClick={() => onForwardBaseLaunch(fb.id)}
                  className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-wider text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                  Launch the run — go there
                </button>
              </div>
            </div>
          ) : (
            <p className="absolute inset-x-[2%] bottom-[1.5%] text-[12px] text-white/70" data-testid="beachhead-hint" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              Tap a mound for its orders — or a named stone for a forward base.
            </p>
          )}

          {/* ENKI AT HIS POST — figure, his line, the speaker */}
          <div className="absolute bottom-[15%] right-[2%] w-[16%] max-w-28 text-center" data-testid="enki-post">
            <img src={ROOM_SHARED_ART.enki} alt="Enki at his post" draggable={false} className="mx-auto block w-full" style={{ filter: "drop-shadow(0 4px 6px rgba(0,0,0,.6))" }} />
            <p className="text-[11px] font-bold uppercase tracking-widest text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              Enki{keeper ? ` · post held by ${keeper.name}` : ""}
            </p>
            <p className="text-[11px] leading-snug text-white/80" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>{enkiLine}</p>
            <button type="button" data-testid="enki-speaker" aria-label="Speaker — hear Enki's line"
              onClick={() => speak(enkiLine)}
              className="mt-1 inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full bg-transparent text-lg text-amber-100"
              style={{ boxShadow: "inset 0 0 16px rgba(0,0,0,.7), 0 0 10px rgba(255,150,60,.25)", border: "2px solid rgba(190,160,110,.55)" }}>
              <span aria-hidden="true">🔊</span>
            </button>
          </div>
        </>
      )}
    </OperationsRoomShell>
  );
}
