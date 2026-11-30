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
import { lazy, Suspense, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import { BUGGY_COCKPIT_CUTS, ROOM_SHARED_ART, roomSkinResolution } from "../../game/rooms-art";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import { requestGlobeWaypointOpen } from "../../game/globe-waypoint-store";

/** The true 3D machine — lazy, so three.js loads only when her
 *  cockpit opens (the Cave's pattern). */
const ModelStage3D = lazy(() => import("../ModelStage3D"));

const shadow = { textShadow: "0 2px 8px rgba(0,0,0,.95)" } as const;

export default function BuggyCockpitRoom({
  state, raceId, onLeave, onGetIn,
}: {
  state: GameState;
  raceId?: string | null;
  onLeave: () => void;
  /** GET IN — the machine door: to her ground, and into her seat */
  onGetIn: () => void;
}) {
  const rec = state.vehicleMachines?.buggy ?? null;
  const hullPct = rec ? Math.round(((rec.hull01 ?? 1) as number) * 100) : null;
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
          into it: tap the wheel, walk to her ground */}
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
        <span className="mt-1 block text-center text-[13px] font-black uppercase tracking-[0.22em] text-emerald-100"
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
    </OperationsRoomShell>
  );
}
