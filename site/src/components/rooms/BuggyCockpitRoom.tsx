// BUGGY COCKPIT — operation 5 (Rooms Integration, Nov 23 2026).
// The camp stage: the Doom Buggy's cockpit standing at its camp
// place — the Lab painting as the room, the wheel / throttle / aim
// stick cuts standing at their painted seats. ONE verb: GET IN,
// worked into the wheel itself.
//
// GET IN IS THE MACHINE DOOR (boarding fix, Nov 23 2026): the
// first integration wired it to the beachhead TAB — every buggy
// entry dumped the player on the wide-war face, wherever she
// actually stood, and the seat was never reached (the owner's
// floor report). GET IN now raises the board request
// (game/board-request): the shell routes to the ground HER record
// names, the ground's host opens it, and GroundView stands the
// player at her side and fires the same mounting verb the walk-up
// BOARD door fires — the seat is the ground's own real seat (the
// Lab skin on it, in CockpitDash), never a fake seat in this room.
// Boarding stays walk-up law on the ground itself: the mounting
// gates read live off the pose at her side, wrecked and dry answer
// with the seat's own lines, and boarding is never fuel-gated.
// The room's reads are the buggy's real parked record
// (state.vehicleMachines): where she stands, her hull as left,
// the feed aboard her gun. The Lab's mock pilot/stores never cross.
// CREW SEATS (owner, Nov 30 2026 — the buggy gunner, full
// completion): the buggy's crew stands here as two seats on the
// console edge — DRIVER and GUNNER — the Ship Cockpit's station
// pattern over the game's real fit record (game/crew-seats reads,
// the standing seat verbs write, through play.tsx's fit door).
// The gunner appointed here is the gunner who serves: posted with
// the driver off, he mans the cage gun himself (GroundView's
// posted-gunner circuit reads the same record this room writes).
// An empty gunner post reports plainly on the room's face.
import { lazy, Suspense, useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import { BUGGY_COCKPIT_CUTS, ROOM_SHARED_ART, roomSkinResolution } from "../../game/rooms-art";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import { requestGlobeWaypointOpen } from "../../game/globe-waypoint-store";
import { rankCrewCandidates, savedCrewAssignment } from "../../game/crew-seats";
import { HERO_BY_ID } from "../../game/heroes-data";

/** The buggy's two seats, standing in the Ship Cockpit's order. */
const BUGGY_SEATS: { id: "driver" | "gunner"; label: string; left: number }[] = [
  { id: "driver", label: "Driver", left: 4 },
  { id: "gunner", label: "Gunner", left: 52 },
];

/** The true 3D machine — lazy, so three.js loads only when her
 *  cockpit opens (the Cave's pattern). */
const ModelStage3D = lazy(() => import("../ModelStage3D"));

const shadow = { textShadow: "0 2px 8px rgba(0,0,0,.95)" } as const;

export default function BuggyCockpitRoom({
  state, raceId, onLeave, onGetIn, onSeatCrew,
}: {
  state: GameState;
  raceId?: string | null;
  onLeave: () => void;
  /** GET IN — the machine door: to her ground, and into her seat */
  onGetIn: () => void;
  /** THE CREW DOOR: appoint (or stand down, heroId null) a hero at
   *  one of the buggy's two seats — play.tsx posts it through the
   *  standing fit door, so the appointment persists with the
   *  colony exactly as the crew window's save does. */
  onSeatCrew: (seat: "driver" | "gunner", heroId: string | null) => void;
}) {
  const rec = state.vehicleMachines?.buggy ?? null;
  const hullPct = rec ? Math.round(((rec.hull01 ?? 1) as number) * 100) : null;
  // THE CREW (Nov 30 2026): the fit record's saved seats, and the
  // bench of earned heroes ranked for the seat in hand by the
  // game's own ranking — the crew window's brain, the Ship
  // Cockpit's shape. Tapping a seat stone selects it; tapping a
  // bench name appoints him at once (the ship's tap-to-appoint);
  // tapping the holder's name stands him down.
  const crew = savedCrewAssignment(state, "buggy");
  const [seat, setSeat] = useState<"driver" | "gunner">("driver");
  const bench = useMemo(() => {
    const roster = (state.earnedHeroes ?? []).map((h) => ({ id: h.id, name: HERO_BY_ID[h.id]?.name ?? h.id }));
    return rankCrewCandidates(state, roster, seat);
  }, [state, seat]);
  /** THE TRUE MODEL (Nov 26 2026): the painted Draconian buggy —
   *  ridge, bold scales, her red alive — stands at the room's edge
   *  where her flat cut stood, turning slowly for the eye (and the
   *  trailer cameras); drag her to turn her yourself. Ships and
   *  buggies carry a DIFFERENT DESIGN PER RACE (Hans's law).
   *  EVERY RACE'S BUGGY WIRED (Nov 29 2026, Hans's live report —
   *  "the skins still aren't here on the buggy either"): the other
   *  five races' buggies were modeled Nov 26 but never wired — the
   *  stand stood Draconian-gated and every other race kept the flat
   *  shared cut. Each race now stands on her OWN painted model,
   *  resolved through this map (the Cave's per-race pattern); her
   *  own front cut is the model's loading/failure face. A race with
   *  no model in the map keeps the shared cut. */
  const race = (state.race ?? raceId ?? WORLD_CONFIG_PUBLIC.raceLock ?? "").trim().toLowerCase();
  const BUGGY_MODEL_3D: Partial<Record<string, string>> = {
    draconians: "/art/vehicles/draconian-buggy-3d.glb",
    watchers: "/art/vehicles/watchers-buggy-3d.glb",
    grays: "/art/vehicles/grays-buggy-3d.glb",
    nephilim: "/art/vehicles/nephilim-buggy-3d.glb",
    anunnaki: "/art/vehicles/anunnaki-buggy-3d.glb",
    ashtar: "/art/vehicles/ashtar-buggy-3d.glb",
  };
  const buggyModelUrl = BUGGY_MODEL_3D[race] ?? null;
  const buggyCut = race && race !== "draconians" ? `/art/vehicles/buggy-${race}-front.webp` : ROOM_SHARED_ART.doomBuggy;
  const [buggyFacing, setBuggyFacing] = useState(24);
  const buggyDrag = useRef<{ x: number; last: number } | null>(null);
  /** The skin this stage stands on — a "race-family" source means
   *  the race's cradle skin stands in as a holding skin for the
   *  owed cockpit painting, named on a plate (the Shipyard
   *  pattern). */
  const skin = roomSkinResolution("buggy-cockpit", raceId);
  const skinRace = (raceId ?? WORLD_CONFIG_PUBLIC.raceLock ?? "").trim().toLowerCase();
  const skinRaceName = skinRace ? skinRace.charAt(0).toUpperCase() + skinRace.slice(1) : "";
  return (
    <OperationsRoomShell room="buggy-cockpit" raceId={raceId} title="Buggy Cockpit" sub="The Doom Buggy's seat" onLeave={onLeave}>
      {/* HOLDING SKIN PLATE — stands only where the race's cradle
          skin stands in for the owed cockpit painting. */}
      {skin.source === "race-family" ? (
        <p className="pointer-events-none absolute left-1/2 top-[1.5%] z-10 w-[88%] -translate-x-1/2 text-center text-[11px] font-semibold text-white/70"
          data-testid="buggy-cockpit-holding-skin" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Holding skin — the {skinRaceName} cradle stands in for the cockpit until her own cockpit painting is drawn.
        </p>
      ) : null}
      {/* the wheel standing at its painted seat — GET IN is worked
          into it: tap the wheel, walk to her ground. The label
          stands ON THE HUB (absolute, at the wheel's own center,
          pointer-events-none) — it used to flow BELOW the wheel
          box, down where the crew bench flows, and the bench's
          names rendered over it and ate the taps aimed at it
          (the walk's run-2 GET IN timeout, Nov 30 2026). */}
      <button
        type="button"
        data-testid="buggy-get-in"
        aria-label="Get in — to the ground where she stands, and into her seat"
        onClick={onGetIn}
        className="absolute touch-manipulation bg-transparent"
        style={{ left: "32%", top: "55%", width: "36%", height: "30%" }}
      >
        <img src={BUGGY_COCKPIT_CUTS.wheel} alt="" aria-hidden="true" draggable={false}
          className="h-full w-full object-contain drop-shadow-[0_8px_20px_rgba(0,0,0,0.7)]" />
        <span className="pointer-events-none absolute inset-x-0 top-1/2 block -translate-y-1/2 text-center text-[13px] font-black uppercase tracking-[0.22em] text-emerald-100"
          style={shadow}>
          Get in
        </span>
      </button>

      {/* the throttle + aim stick cuts at their painted seats —
          furniture of the room, standing where the seat keeps them */}
      <img src={BUGGY_COCKPIT_CUTS.throttle} alt="" aria-hidden="true" draggable={false}
        className="pointer-events-none absolute object-contain" style={{ left: "63.5%", top: "52%", width: "9%", height: "11%" }} />
      <img src={BUGGY_COCKPIT_CUTS.stick} alt="" aria-hidden="true" draggable={false}
        className="pointer-events-none absolute object-contain" style={{ left: "78%", top: "50%", width: "11%", height: "14%" }} />

      {/* the machine herself, standing at the room's edge — the true
          3D model of the standing race's own buggy, her own flat cut
          as the loading/failure face (the shared cut only where a
          race carries no model of her own) */}
      {buggyModelUrl ? (
        <div className="absolute touch-none select-none" style={{ left: "0%", top: "50%", width: "31%" }}
          data-testid="buggy-room-model"
          onPointerDown={(e: RPointerEvent<HTMLDivElement>) => { buggyDrag.current = { x: e.clientX, last: e.clientX }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e: RPointerEvent<HTMLDivElement>) => {
            if (!buggyDrag.current) return;
            const dx = e.clientX - buggyDrag.current.last; buggyDrag.current.last = e.clientX;
            setBuggyFacing((f) => ((f + dx * 0.9) % 360 + 360) % 360);
          }}
          onPointerUp={() => { buggyDrag.current = null; }}>
          <Suspense fallback={null}>
            <ModelStage3D
              modelUrl={buggyModelUrl}
              facing={buggyFacing}
              fallbackSrc={buggyCut}
              alt="The Doom Buggy — a true 3D model; drag her to turn her"
              className="block w-full"
              autoTurnDegPerSec={5}
              style={{ filter: "drop-shadow(0 10px 12px rgba(0,0,0,.6))" }} />
          </Suspense>
        </div>
      ) : (
        <img src={buggyCut} alt="" aria-hidden="true" draggable={false}
          className="pointer-events-none absolute object-contain" style={{ left: "2%", top: "58%", width: "26%" }} />
      )}

      {/* the carved read — her real parked record, no mock pilot */}
      <div className="absolute left-[3%] top-[8%] max-w-[62%]" data-testid="buggy-room-read">
        <p className="text-[13px] font-semibold leading-snug text-white/90" style={shadow}>
          {rec
            ? rec.destroyed
              ? "She stands a wreck where she fell — the tow is her only road home (Recovery, in the seat)."
              : `She stands parked on ${rec.groundId} ground — hull ${hullPct}%${typeof rec.feed === "number" ? ` · gun feed aboard: ${Math.floor(rec.feed)}` : ""}.`
            : "She stands at the door park — no parked record yet; the ground by the command door is her home."}
        </p>
        <p className="mt-1 text-[12px] leading-snug text-white/65" style={shadow}>
          GET IN takes you to the ground where she stands and puts you in her seat — the wheel, the stick and FIRE are live in there. Stepping out leaves you at her side; the walk-up BOARD door by her hull is the other way in.
        </p>
        {/* THE WIRE (Hans Nov 29 2026): the Globe is the buggy's big
            waypoint map — the SAME Command Center opening as everywhere
            (no cockpit-specific door). Set the waypoint on the floating
            world and the wire brings you straight back to this seat. */}
        <button type="button" data-testid="buggy-waypoint-door" onClick={() => requestGlobeWaypointOpen()}
          className="mt-2 min-h-[44px] touch-manipulation bg-transparent text-left text-[12px] font-semibold text-amber-100/90 underline decoration-dotted underline-offset-4" style={shadow}>
          Set waypoint — open the world →
        </button>
      </div>

      {/* THE CREW SEATS (Nov 30 2026) — the Ship Cockpit's station
          pattern on the console edge: stones in the skin, the bench
          on the console, the plain report when the gun stands
          empty. The block starts right of the standing model so
          nothing covers her. The block itself is tap-transparent
          (pointer-events-none, seats/buttons auto): its empty
          console area overlaps the GET IN wheel's lower half, and
          a tap there must fall through to the door, not die on
          the block (walk finding, Nov 30 2026). THE BOUND (same
          finding, second half): tap-transparency alone did not
          save the door — the stones and bench buttons are real
          targets (pointer-events-auto) and the uncapped bench grew
          them upward over the door's center and its label, so the
          tap still landed on a stone. The block is now hard-capped
          at the stage's bottom quarter and the bench scrolls
          INSIDE that bound: the door's center (70% of the stage)
          always stands clear above this block's top edge (73.5%). */}
      <div className="pointer-events-none absolute bottom-[1.5%] left-[34%] right-[2%] flex max-h-[25%] flex-col" data-testid="buggy-stations">
        {!crew.gunner ? (
          <p className="mb-1 flex-none text-[11px] font-bold tracking-[0.14em] text-red-200/90" style={shadow} data-testid="buggy-gunner-post-empty">
            GUNNER POST IS EMPTY — the cage gun sleeps until a gunner is appointed.
          </p>
        ) : null}
        <div className="relative h-12 flex-none">
          {BUGGY_SEATS.map((s) => {
            const holderId = crew[s.id];
            const holder = holderId ? (HERO_BY_ID[holderId]?.name ?? holderId) : null;
            const selected = seat === s.id;
            return (
              <button key={s.id} type="button" data-testid={`buggy-station-${s.id}`}
                onClick={() => setSeat(s.id)}
                className="pointer-events-auto absolute top-0 flex h-12 flex-col items-center justify-center rounded-sm border backdrop-blur-[1px]"
                style={{ left: `${s.left}%`, width: "44%", borderColor: selected ? "rgba(251,191,36,0.85)" : "rgba(255,255,255,0.22)", background: selected ? "rgba(120,53,15,0.35)" : "rgba(0,0,0,0.35)" }}>
                <span className="text-[10px] font-bold tracking-[0.18em] text-amber-100/90" style={shadow}>{s.label.toUpperCase()}</span>
                <span className="max-w-full truncate px-1 text-[11px] text-white/85" style={shadow}>{holder ?? "stands empty"}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain" data-testid="buggy-station-bench">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[10px] font-semibold tracking-[0.14em] text-white/55" style={shadow}>
            {seat === "gunner" ? "GUNNER BENCH" : "DRIVER BENCH"} — tap a name to appoint
          </span>
          {bench.length === 0 ? (
            <span className="text-[11px] text-white/60" style={shadow}>No earned heroes yet — the seat waits.</span>
          ) : bench.map((c) => {
            const holds = crew[seat] === c.id;
            return (
              <button key={c.id} type="button" data-testid={`buggy-bench-hero-${c.id}`}
                onClick={() => onSeatCrew(seat, holds ? null : c.id)}
                className="pointer-events-auto min-h-[28px] touch-manipulation bg-transparent text-[11px] font-semibold text-amber-100/90 underline decoration-dotted underline-offset-4" style={shadow}>
                {c.name}{holds ? " — holds it (tap to stand down)" : ` · L${c.level}`}
              </button>
            );
          })}
          </div>
        </div>
      </div>
    </OperationsRoomShell>
  );
}
