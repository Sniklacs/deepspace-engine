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
//   · Doors: Forge (left arch), Command Center (right arch).
//
// NAMED GAPS (checkpoint, not faked):
//   · The Lab's live three.js assembling-hull cradle (procedural
//     hulls, welding animation) is NOT re-implemented — the window
//     is the game's real ship art + touch-spin.
//   · There is NO cancel/refund verb for a ship build anywhere in
//     the game — a queued build runs to doneAt; no cancel lever is
//     faked on the console.
//   · Tender art is owed for every race (shipArtUrl returns null) —
//     a Tender on the cradle reads by name and specs, no invented art.
//   · The Lab's bench fits (beam turret / armor skirts / cargo pods
//     as abstract toggles) have no game verb as toggles; the bench
//     carries the game's real fitting path instead — locker pieces.
import { useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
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
import { ensureSalvage, salvageItemLine } from "../../game/salvage";
import { itemDisplayName } from "../../game/production";
import { shipLoadoutRead } from "../../game/ship-loadout-read";
import type { VehicleFitChange, VehicleId, FitContext } from "../../game/vehicle-loadouts";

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
  const cost = SHIP_COST[cls];
  const blocker = shipCostBlocker(state, cls);
  const duration = shipBuildDurationMs(cls, 0, level);
  const hull = raceHullOf(race, cls);
  const needsAlliance = cls !== "scout";
  const art = shipArtUrl(race, cls);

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

  const dials: { key: string; label: string; need: number; have: number }[] = [
    { key: "supplies", label: "SUPPLIES", need: cost.supplies, have: Math.floor(state.resources.supplies) },
    { key: "mat", label: "RACE MAT", need: cost.raceMaterial, have: Math.floor(state.resources.mats[race as keyof typeof state.resources.mats] ?? 0) },
    { key: "alloys", label: "ALLOYS", need: cost.alloys, have: Math.floor(state.resources.alloys ?? 0) },
  ];

  return (
    <OperationsRoomShell room="shipyard" raceId={raceId} title="Shipyard" sub="Ships are born and healed under the gantry" onLeave={onLeave}>
      {/* THE WINDOW — the hull herself on the cradle, touch-spin */}
      <CradleHull art={art} name={shipName(race, cls)} cls={cls} />

      {/* yard plate under the glass (Lab: left 50%, top 67.1%, w 58%) */}
      <p className="absolute left-1/2 top-[65.5%] w-[72%] -translate-x-1/2 text-center text-[13px] font-semibold text-teal-50/90"
        data-testid="shipyard-plate" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
        {plateLine}
      </p>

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
function CradleHull({ art, name, cls }: { art: string | null; name: string; cls: ShipClass }) {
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
      {art ? (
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
