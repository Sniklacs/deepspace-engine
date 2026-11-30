// SHIPYARD — operation 4 (Rooms Integration, Nov 23 2026).
// Ships are born here. The Lab skin IS the room; the console is the
// skin's own console, and every control on it is a real shipyard verb:
//
//   · HULL WHEEL (the console's slide) — the game's REAL class
//     catalogue (SHIP_CLASSES from the spine: scout, frigate,
//     bulwark, vanguard, fatcat, herald, tender — the game's seven
//     govern; the Lab wheel carried six bench classes). Slide/tap
//     picks the hull that stands on the cradle.
//   · COST DIALS — supplies / race material / alloys + build clock,
//     read from SHIP_COST + shipBuildDurationMs at the factory's
//     real level; the stock window beside them reads the player's
//     REAL yard stores vs the need, SHORT spelled on the dial.
//   · BUILD LEVER — orderShipFn, the game's real build verb: solo
//     scout on the personal yard, warships on the alliance factory
//     (allianceOf). Queue, timer and crew-contribute follow the
//     game's standing rules (contributeShipFn speeds a build).
//   · BUILD BOARD — the standing board at the cradle's right: its
//     FACE is the class/queue list (tap a class line = wheel to it;
//     tap a queued build's crew line = join its crew). No panel.
//   · LOADOUT BENCH — the bench at the cradle's left: the gear
//     locker's real pieces laid on it as objects; tap one and it
//     fits to the command ship through the real fitting verbs
//     (applyVehicleFitFn: fit-gear-gun / fit-gear-plating /
//     fit-tool, at base). The fitted read is shipLoadoutRead's own.
//   · THE WINDOW — the selected hull's REAL game ship art
//     (shipArtUrl) standing on the cradle; touch-spin by dragging
//     the hull herself (the standing inspection gesture — drag
//     turns her, past edge-on her far side carries around).
//   · YARD PLATE under the glass reads the real cradle/queue state.
//   · OHYA stands at the gantry's foot — the yard is his post
//     (staffing board, Nov 23 2026). Tap him: his line is carved
//     on the glass and spoken through the game's voice engine
//     (voiceEngine.cue, speaker "ohya") — never raw speechSynthesis.
//   · Doors: Forge (left arch), Command Center (right arch).
//
// THE BLACK, ROOT-CAUSED (Shipyard un-black, Nov 24 2026): the
// room's skin seam (game/rooms-art.ts) held NO fallback family for
// the shipyard, so on every non-Draconian world the stage resolved
// a null backdrop and OperationsRoomShell painted nothing — the
// room stood on the shell's bare #070910 while its furniture
// (board, dials, wheel) is drawn to ride on the Lab painting, and
// on Grays/Nephilim hulls shipArtUrl is null too. Black, nothing
// to be seen — Hans's Nov 23 walk, on Nephilim. The seam now
// resolves the race's OWN cradle skin as a holding skin, and this
// room NAMES it on a plate wherever it stands in. The Draconian
// Lab painting was never broken (it stands on disk, 818,534 B).
//
// NAMED GAPS (checkpoint, not faked):
//   · The Lab's live three.js assembling-hull cradle (procedural
//     hulls, welding animation) is NOT re-implemented — the window
//     is the game's real ship art + touch-spin.
//   · There is NO cancel/refund verb for a ship build anywhere in
//     the game — a queued build runs to doneAt; no cancel lever is
//     faked on the console.
//   · There is NO ship REPAIR verb anywhere in the game (no
//     repairShipFn; JumpShip carries no damage field) — the old
//     sub promised ships are "healed under the gantry"; the sub
//     now promises only what the yard can do: ships are born here.
//   · Ohya has no direction of his own in the voice cast table
//     yet (voice-direction.ts) — the engine lends him the
//     narrator's direction until casting gives him his own.
//   · The Tender's FLAT art is still owed for every race (shipArtUrl
//     returns null; no painting, no bake) — but her true 3D model now
//     stands on the cradle for the Watchers, Draconians, Ashtar and
//     Anunnaki (tender-wiring, Nov 30 2026); the Grays and Nephilim
//     models are still on the bench. No invented flat art stands in.
//   · Grays and Nephilim hull sets do not exist (shipArtUrl null) —
//     ART OWED; the cradle reads the honest owed plate, no stand-ins.
//   · The Lab's bench fits (beam turret / armor skirts / cargo pods
//     as abstract toggles) have no game verb as toggles; the bench
//     carries the game's real fitting path instead — locker pieces.
import { lazy, Suspense, useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";

/** The true 3D machine — lazy, so three.js loads only when the
 *  yard opens (the Cave's pattern). */
const ModelStage3D = lazy(() => import("../ModelStage3D"));
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import {
  SHIP_CLASSES,
  SHIP_COST,
  ensureShipyard,
  shipBuildDurationMs,
  shipCostBlocker,
  type ShipBuild,
} from "../../game/shipyard";
import { shipArtUrl, shipName, type ShipClass } from "../../game/worldmap";
import { orderShipFn, contributeShipFn } from "../../game/api";
import type { GameResult } from "../../game/api";
import { allianceOf } from "../../game/war/alliances";
import { raceHullOf } from "../../game/race-hulls";
import { groundShipArt, shipModelSideArt } from "../../game/ground/buggy-skins";
import { ensureSalvage, salvageItemLine } from "../../game/salvage";
import { itemDisplayName } from "../../game/production";
import { shipLoadoutRead } from "../../game/ship-loadout-read";
import type { VehicleFitChange, VehicleId, FitContext } from "../../game/vehicle-loadouts";
import { roomSkinResolution } from "../../game/rooms-art";
import { voiceEngine } from "../../game/voice/voice-engine";

/** THE CRADLE STANDS — every race's own frigate as a true 3D model
 *  (Nov 29 2026 widening, Hans: "all the skins need to be added").
 *  The Watchers keep their proven v3 gold command ship; the other
 *  five races stand on their painted frigate GLBs. The tender
 *  joined the cradle Nov 30 2026 (TENDER_MODEL_3D below); the other
 *  classes have no models yet and keep the flat road — named, not
 *  hidden. */
const FRIGATE_MODEL_3D: Partial<Record<string, string>> = {
  watchers: "/art/ships/watcher-command-ship-3d.glb",
  grays: "/art/ships/grays-frigate-3d.glb",
  nephilim: "/art/ships/nephilim-frigate-3d.glb",
  anunnaki: "/art/ships/anunnaki-frigate-3d.glb",
  ashtar: "/art/ships/ashtar-frigate-3d.glb",
  draconians: "/art/ships/draconians-frigate-3d.glb",
};

/** THE TENDER STANDS (Nov 30 2026) — Hans's Rodin bakes, graded
 *  from the files: the Watchers in ivory (the reduced game pick),
 *  the Draconian ember-red, the Ashtar and Anunnaki in-family
 *  straight off the temp-9 recipe. She has NO flat face — no
 *  painting, no bake yet — so the model is her only face on the
 *  cradle; her flat surfaces (ground, landed, lists) light up the
 *  day her bearing masters are baked into SHIP_MODEL_ART. Grays +
 *  Nephilim are still on the bench (their Rodin run is in flight)
 *  — one line each here when their hulls land. */
const TENDER_MODEL_3D: Partial<Record<string, string>> = {
  watchers: "/art/ships/watchers-tender-3d.glb",
  draconians: "/art/ships/draconians-tender-3d.glb",
  ashtar: "/art/ships/ashtar-tender-3d.glb",
  anunnaki: "/art/ships/anunnaki-tender-3d.glb",
};

/** The cradle's model table — class → race → her true model. A
 *  class with no entry keeps the flat road. */
const CRADLE_MODEL_3D: Partial<Record<ShipClass, Partial<Record<string, string>>>> = {
  frigate: FRIGATE_MODEL_3D,
  tender: TENDER_MODEL_3D,
};

/** Ohya's standing cut — the game's own hero body art (the same
 *  cut family the ground nameplates carry), at his yard post. */
const OHYA_CUT = "/art/heroes/bodies/hero-ohya-front.webp";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

function fmtClock(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${m % 60}m` : `${Math.floor(h / 24)}d ${h % 24}h`;
}

function Needle({ value }: { value: number }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2">
      <div className="absolute left-1/2 top-1/2 h-[46%] w-[3px] origin-bottom rounded-full bg-amber-200"
        style={{ transform: `translate(-50%,-100%) rotate(${-120 + v * 240}deg)`, boxShadow: "0 0 6px rgba(255,170,60,.8)" }} />
      <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-100" />
    </div>
  );
}

export default function ShipyardRoom({
  state, now, token, raceId, onLeave, onNavigate, onAction, onVehicleFit,
}: {
  state: GameState;
  now: number;
  token?: string;
  raceId?: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  onAction: Act;
  onVehicleFit: (vehicle: VehicleId, change: VehicleFitChange, ctx: FitContext) => void;
}) {
  const race = state.race ?? "draconians";
  const me = state.gameId ?? "";
  const alliance = useMemo(() => (me ? allianceOf(state, me) : null), [state, me]);
  const factory = alliance ? ensureShipyard(alliance) : null;
  const level = factory?.level ?? 1;
  const personal = state.worldMap?.shipyard;
  const queue: { build: ShipBuild; yard: "alliance" | "personal" }[] = [
    ...(factory?.queue ?? []).map((build) => ({ build, yard: "alliance" as const })),
    ...(personal?.queue ?? []).map((build) => ({ build, yard: "personal" as const })),
  ];
  const fleetCount = (factory?.ships?.length ?? 0) + (personal?.ships?.length ?? 0);

  const [cls, setCls] = useState<ShipClass>("scout");
  const [hint, setHint] = useState<string | null>(null);
  const [ohyaSaid, setOhyaSaid] = useState(false);
  /** The skin this stage actually stands on — a "race-family"
   *  source means the holding skin stands in for the owed yard
   *  painting, and the room names it on a plate (never silently). */
  const skin = roomSkinResolution("shipyard", raceId);
  const cost = SHIP_COST[cls];
  const blocker = shipCostBlocker(state, cls);
  const duration = shipBuildDurationMs(cls, 0, level);
  const hull = raceHullOf(race, cls);
  const needsAlliance = cls !== "scout";
  // THE FLAT FACE — the card portrait where a race carries one; where
  // she does not (grays/nephilim card art was never painted), the
  // hull's own baked model side stands in, and behind that the class's
  // keyed ground painting — so a class with ANY true art never reads
  // "portrait owed" at her own yard (ship-models build, Nov 29 2026).
  // The tender's flat face is still owed (no painting, no bake) —
  // her cradle stands on the 3D model alone (see TENDER_MODEL_3D).
  const art = shipArtUrl(race, cls) ?? shipModelSideArt(cls, race) ?? groundShipArt(cls);

  const order = () => {
    if (!token) { setHint("Sign in to order ships."); return; }
    if (needsAlliance && !alliance) { setHint("Join a war band first — warships are built at the alliance factory."); return; }
    if (blocker) {
      const label = blocker.kind === "supplies" ? "supplies" : blocker.kind === "alloys" ? "alloys" : "race material";
      setHint(`Needs ${blocker.need.toLocaleString()} ${label} — you have ${blocker.have.toLocaleString()}.`);
      return;
    }
    setHint(null);
    onAction(() => orderShipFn({ data: { token, allianceId: alliance?.id ?? "solo", shipClass: cls } }), "orderShip");
  };

  const contribute = (buildId: string) => {
    if (!token || !alliance) return;
    onAction(() => contributeShipFn({ data: { token, allianceId: alliance.id, buildId } }), "contributeShip");
  };

  const head = queue[0]?.build;
  const headPct = head ? Math.max(0, Math.min(100, Math.round(((now - head.startedAt) / Math.max(1, head.doneAt - head.startedAt)) * 100))) : 0;
  const plateLine = head
    ? `On the cradle: ${shipName(head.raceId, head.shipClass)} — ${headPct}% · ready in ${fmtClock(head.doneAt - now)} · ${queue.length} in the book`
    : `Cradle empty — ${shipName(race, cls)} stands ready to lay down · ${fleetCount} ships in the fleet`;

  /** Ohya's word — read off the real cradle: the build on the
   *  frame when one stands, the wheel's hull when none does. */
  const ohyaLine = head
    ? `The ${shipName(head.raceId, head.shipClass)} stands on her frame — ${headPct}% along, ready in ${fmtClock(head.doneAt - now)}. A hull is not hurried, Commander. She is finished.`
    : `The cradle stands empty, Commander. The ${shipName(race, cls)} waits on the wheel — pull the lever and I will lay her down myself.`;
  const speakOhya = () => {
    setOhyaSaid(true);
    voiceEngine.cue({ id: `shipyard-ohya-${cls}-${queue.length}-${ohyaLine.length}`, line: ohyaLine, speaker: { id: "ohya" } });
  };

  const dials: { key: string; label: string; need: number; have: number }[] = [
    { key: "supplies", label: "SUPPLIES", need: cost.supplies, have: Math.floor(state.resources.supplies) },
    { key: "mat", label: "RACE MAT", need: cost.raceMaterial, have: Math.floor(state.resources.mats[race as keyof typeof state.resources.mats] ?? 0) },
    { key: "alloys", label: "ALLOYS", need: cost.alloys, have: Math.floor(state.resources.alloys ?? 0) },
  ];

  return (
    <OperationsRoomShell room="shipyard" raceId={raceId} title="Shipyard" sub="Ships are born under the gantry" onLeave={onLeave}>
      {/* HOLDING SKIN PLATE — stands only where the race's cradle
          skin stands in for the owed yard painting; the true Lab
          painting needs no plate. */}
      {skin.source === "race-family" ? (
        <p className="absolute left-1/2 top-[1.5%] w-[88%] -translate-x-1/2 text-center text-[11px] font-semibold text-white/70"
          data-testid="shipyard-holding-skin" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Holding skin — the {race.charAt(0).toUpperCase() + race.slice(1)} cradle stands in for the yard until her own shipyard painting is drawn.
        </p>
      ) : null}

      {/* THE WINDOW — the hull herself on the cradle, touch-spin.
          THE TRUE MODELS (Nov 26 2026; EVERY RACE Nov 29 2026): each
          race's own frigate stands on this cradle as a real 3D model
          when the wheel rests on her frigate; her flat art is the
          model's loading/failure face, and the other classes (no
          models exist yet) keep the flat road. THE TENDER (Nov 30
          2026): four races stand their graded Rodin hulls here too —
          model only, no flat face exists for her yet. */}
      <CradleHull art={art} name={shipName(race, cls)} cls={cls}
        modelUrl={CRADLE_MODEL_3D[cls]?.[race] ?? null} />

      {/* yard plate under the glass (Lab: left 50%, top 67.1%, w 58%) */}
      <p className="absolute left-1/2 top-[65.5%] w-[72%] -translate-x-1/2 text-center text-[13px] font-semibold text-teal-50/90"
        data-testid="shipyard-plate" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
        {plateLine}
      </p>

      {/* OHYA — master of the yard, standing at the gantry's foot.
          Tap him: his line is carved on the glass and spoken
          through the voice engine (speaker "ohya"). */}
      <button type="button" data-testid="shipyard-ohya" onClick={speakOhya}
        aria-label="Ohya — master of the yard. Tap to hear him."
        className="absolute bottom-[23%] right-[3%] w-[13%] max-w-24 touch-manipulation bg-transparent">
        <img src={OHYA_CUT} alt="" aria-hidden="true" draggable={false}
          className="block w-full" style={{ filter: "drop-shadow(0 5px 7px rgba(0,0,0,.65))" }} />
        <span className="block text-center text-[10px] font-bold uppercase tracking-widest text-white/85"
          style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Ohya</span>
      </button>
      {ohyaSaid ? (
        <p className="absolute bottom-[39%] left-[3%] w-[60%] text-left text-[13px] text-sky-100/90"
          data-testid="shipyard-ohya-line" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          {ohyaLine}
        </p>
      ) : null}

      {/* side doors — the painted arches (Lab: edges, top 37%) */}
      <button type="button" data-testid="shipyard-door-forge" onClick={() => onNavigate("room-forge")}
        className="absolute left-[0.5%] top-[37%] touch-manipulation bg-transparent px-1 py-6 text-[12px] font-bold uppercase tracking-[0.25em] text-white/70 active:text-amber-200"
        style={{ writingMode: "vertical-rl", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>‹ Forge</button>
      <button type="button" data-testid="shipyard-door-command" onClick={() => onNavigate("room-command")}
        className="absolute right-[0.5%] top-[37%] touch-manipulation bg-transparent px-1 py-6 text-[12px] font-bold uppercase tracking-[0.25em] text-white/70 active:text-amber-200"
        style={{ writingMode: "vertical-rl", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Command ›</button>

      {/* BUILD BOARD — standing at the cradle's right; its face is
          the class/queue list */}
      <div className="absolute right-[2%] top-[12%] w-[24%] max-w-52" data-testid="shipyard-build-board">
        <p className="text-center text-[11px] font-bold uppercase tracking-widest text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Build board</p>
        <div className="mt-1 space-y-0.5">
          {SHIP_CLASSES.map((c) => (
            <button key={c} type="button" data-testid={`shipyard-board-${c}`} aria-pressed={cls === c} onClick={() => setCls(c)}
              className="block w-full touch-manipulation rounded-full bg-black/30 px-2 py-1 text-left text-[11px] font-semibold active:bg-amber-400/20"
              style={{ color: cls === c ? "#ffd9a0" : "rgba(255,255,255,.75)", textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
              {shipName(race, c)} · {fmtClock(shipBuildDurationMs(c, 0, level))}
            </button>
          ))}
        </div>
        {queue.length > 0 ? (
          <div className="mt-2 space-y-1" data-testid="shipyard-queue">
            {queue.map(({ build, yard }) => {
              const pct = Math.max(0, Math.min(100, Math.round(((now - build.startedAt) / Math.max(1, build.doneAt - build.startedAt)) * 100)));
              const onCrew = build.contributors.includes(me);
              return (
                <div key={build.id} className="rounded-2xl bg-black/30 px-2 py-1.5" data-testid={`shipyard-build-${build.id}`}>
                  <p className="text-[11px] font-semibold text-white/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                    {shipName(build.raceId, build.shipClass)} — {pct}% · {fmtClock(build.doneAt - now)} left
                  </p>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/15">
                    <div className="h-full rounded-full bg-amber-300" style={{ width: `${pct}%` }} />
                  </div>
                  {yard === "alliance" && !onCrew ? (
                    <button type="button" data-testid={`shipyard-crew-${build.id}`} onClick={() => contribute(build.id)}
                      className="mt-1 touch-manipulation rounded-full bg-black/30 px-2 py-1 text-[11px] font-bold text-teal-100 active:bg-teal-400/25">
                      Join build crew ({build.contributors.length} on)
                    </button>
                  ) : (
                    <p className="mt-0.5 text-[10px] text-white/60">{yard === "alliance" ? (onCrew ? "You're on her crew ✓" : "") : "Personal yard"}</p>
                  )}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* LOADOUT BENCH — at the cradle's left: locker pieces laid on
          the bench, fitted to the command ship by the real verbs */}
      <LoadoutBench state={state} onVehicleFit={onVehicleFit} />

      {/* THE CONSOLE — the skin's own: hull wheel, cost dials, stock
          window, BUILD lever (Lab console: bottom of frame) */}
      <div className="absolute inset-x-[2%] bottom-[1%]" data-testid="shipyard-console">
        <div className="flex items-end justify-center gap-3">
          {dials.map((d) => {
            const short = d.have < d.need;
            return (
              <div key={d.key} className="relative w-16 text-center" data-testid={`shipyard-dial-${d.key}`}>
                <div className="relative mx-auto aspect-square w-full rounded-full" style={{ background: "radial-gradient(circle, rgba(8,20,24,.6), rgba(0,0,0,.25) 72%)", boxShadow: "inset 0 0 16px rgba(45,212,191,.2)" }}>
                  <Needle value={d.need > 0 ? d.have / d.need : 1} />
                </div>
                <p className="mt-0.5 text-[9px] font-bold tracking-wider text-white/85" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>{d.label}</p>
                <p className={`text-[10px] font-bold ${short ? "text-red-300" : "text-teal-200"}`} style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                  {short ? `SHORT ${d.have}/${d.need}` : `${d.have.toLocaleString()} ✓`}
                </p>
              </div>
            );
          })}
          <div className="w-16 text-center" data-testid="shipyard-dial-time">
            <p className="pt-3 text-[15px] font-bold text-amber-100" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>{fmtClock(duration)}</p>
            <p className="text-[9px] font-bold tracking-wider text-white/85" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>BUILD TIME</p>
            <p className="text-[10px] text-white/60" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>factory Lv {level}</p>
          </div>
          {/* the BUILD lever */}
          <button type="button" data-testid="shipyard-build-lever" onClick={order}
            className="touch-manipulation rounded-full bg-ember/85 px-5 py-3 text-[13px] font-bold uppercase tracking-wider text-black active:brightness-110">
            ⚒ Build
          </button>
        </div>
        {/* the hull wheel — slide the real classes */}
        <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-1" data-testid="shipyard-hull-wheel" role="group" aria-label="Hull wheel">
          {SHIP_CLASSES.map((c) => (
            <button key={c} type="button" data-testid={`shipyard-wheel-${c}`} aria-pressed={cls === c} onClick={() => setCls(c)}
              className="shrink-0 touch-manipulation rounded-full bg-black/35 px-3.5 py-2 text-[12px] font-bold active:bg-amber-400/25"
              style={{ color: cls === c ? "#ffd9a0" : "rgba(255,255,255,.7)", textShadow: "0 1px 6px rgba(0,0,0,.95)", boxShadow: cls === c ? "0 0 14px rgba(255,150,60,.35)" : undefined }}>
              {shipName(race, c)}
            </button>
          ))}
        </div>
        <p className="text-center text-[12px] text-white/85" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }} data-testid="shipyard-selected-line">
          {shipName(race, cls)} — ⚔ {hull.firepower} · 🛡 {hull.soak} · ⚖ {hull.mass} mass
          {needsAlliance && !alliance ? " · warships need a war band" : ""}
        </p>
        {hint ? (
          <p className="text-center text-[12px] font-semibold text-amber-200" data-testid="shipyard-hint" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>{hint}</p>
        ) : null}
      </div>
    </OperationsRoomShell>
  );
}

/** The hull on the cradle: real game ship art, touch-spin by dragging
 *  the hull herself. Past edge-on the art carries around (mirrored),
 *  the Barracks carry-around for a single-view cut. */
function CradleHull({ art, name, cls, modelUrl }: { art: string | null; name: string; cls: ShipClass; modelUrl?: string | null }) {
  const [rot, setRot] = useState(0);
  const drag = useRef<{ x: number; rot: number } | null>(null);
  const onPointer = (kind: "down" | "move" | "up") => (e: RPointerEvent<HTMLDivElement>) => {
    if (kind === "down") { drag.current = { x: e.clientX, rot }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }
    else if (kind === "move" && drag.current) setRot(drag.current.rot + (e.clientX - drag.current.x) * 0.6);
    else if (kind === "up") drag.current = null;
  };
  const norm = ((rot % 360) + 360) % 360;
  const flip = norm > 90 && norm < 270;
  const squash = Math.abs(Math.cos((norm * Math.PI) / 180));
  return (
    <div className="absolute left-[8.8%] top-[10.8%] flex h-[52%] w-[58%] touch-none flex-col items-center justify-center"
      data-testid="shipyard-cradle" onPointerDown={onPointer("down")} onPointerMove={onPointer("move")} onPointerUp={onPointer("up")}>
      {modelUrl ? (
        <div className="flex max-h-[82%] w-full items-center justify-center" data-testid="shipyard-cradle-model">
          <Suspense fallback={null}>
            <ModelStage3D
              modelUrl={modelUrl}
              facing={rot}
              fallbackSrc={art}
              alt={`${name} — a true 3D model; drag her to turn her`}
              className="block w-full max-w-[520px]"
              style={{ filter: "drop-shadow(0 14px 14px rgba(0,0,0,.65))" }} />
          </Suspense>
        </div>
      ) : art ? (
        <img src={art} alt="" aria-hidden="true" draggable={false}
          className="max-h-[82%] w-auto max-w-full object-contain"
          style={{ transform: `scaleX(${(flip ? -1 : 1) * Math.max(0.12, squash)})`, filter: "drop-shadow(0 14px 14px rgba(0,0,0,.65))" }} />
      ) : (
        <p className="px-4 text-center text-sm text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          {name} — her portrait is still owed at the yard (no art stands in for her)
        </p>
      )}
      <p className="mt-1 text-[12px] font-bold uppercase tracking-widest text-white/80" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
        {name} · {cls} — drag her to turn her
      </p>
    </div>
  );
}

/** The loadout bench: real locker pieces as objects on the bench.
 *  Tap = fit to the command ship (at base) via applyVehicleFitFn's
 *  change shapes. Empty locker = an honest empty bench. */
function LoadoutBench({
  state, onVehicleFit,
}: {
  state: GameState;
  onVehicleFit: (vehicle: VehicleId, change: VehicleFitChange, ctx: FitContext) => void;
}) {
  const gear = ensureSalvage(state).gear.slice(0, 6);
  const read = shipLoadoutRead(state);
  const fit = (itemId: string, kind: string) => {
    const change: VehicleFitChange =
      kind === "gun" ? { type: "fit-gear-gun", itemId }
      : kind === "armor" ? { type: "fit-gear-plating", itemId }
      : { type: "fit-tool", kind: null };
    if (change.type === "fit-tool") {
      // fit-tool seats by kind, not instance — read the piece's kind.
      const item = gear.find((g) => g.id === itemId);
      const toolKind = item?.ref === "mining" || item?.ref === "salvage" ? item.ref : null;
      onVehicleFit("ship", { type: "fit-tool", kind: toolKind }, { atBase: true });
      return;
    }
    onVehicleFit("ship", change, { atBase: true });
  };
  return (
    <div className="absolute left-[2%] top-[12%] w-[24%] max-w-52" data-testid="shipyard-loadout-bench">
      <p className="text-center text-[11px] font-bold uppercase tracking-widest text-teal-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Loadout bench</p>
      <p className="mt-0.5 text-center text-[10px] text-white/65" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
        Her gun: {read.gunKind ?? "her own"} · tap a piece to fit it
      </p>
      <div className="mt-1 space-y-0.5">
        {gear.length === 0 ? (
          <p className="rounded-full bg-black/25 px-2 py-1.5 text-center text-[11px] text-white/65" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
            The bench stands empty — the gear locker holds nothing to fit
          </p>
        ) : gear.map((item) => (
          <button key={item.id} type="button" data-testid={`shipyard-fit-${item.id}`} onClick={() => fit(item.id, item.kind)}
            className="block w-full touch-manipulation rounded-full bg-black/30 px-2 py-1.5 text-left text-[11px] font-semibold text-white/85 active:bg-teal-400/25"
            style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
            {item.kind === "armor" || item.kind === "gun" || item.kind === "tool" ? itemDisplayName(item) : salvageItemLine(item)}
            {item.remnant ? " · remnant (half)" : ""}
          </button>
        ))}
      </div>
    </div>
  );
}
