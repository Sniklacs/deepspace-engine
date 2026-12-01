// SHIP COCKPIT — operation 6 (Rooms Integration, Nov 23 2026).
// The camp stage: the command ship's helm standing at its camp
// place — the Green Halo painting as the room, the jet stick and
// thrust lever cuts at their painted seats. ONE verb: GET IN,
// worked into the stick itself.
//
// GET IN IS THE MACHINE DOOR (boarding fix, Nov 23 2026): the
// first integration wired it to the beachhead TAB — every ship
// entry dumped the player on the wide-war face, wherever she
// actually stood, and the seat was never reached (the owner's
// floor report). GET IN now raises the board request
// (game/board-request): the shell routes to the ground HER record
// names, the ground's host opens it, and GroundView stands the
// player at her side and fires the same mounting verb the walk-up
// BOARD door fires — the seat is the ground's own real seat (the
// Green Halo skin on it, in CockpitDash), never a fake flight
// inside this room. Boarding is never fuel-gated: a dry ship
// still takes her pilot in, and the flight gate speaks from the
// seat, exactly as at her side in person.
//
// CREW POSTS: the four painted crew stations on the console edge
// are the tap targets for the game's REAL hero-post appointments
// (the Barracks post-stone pattern, reused — escort.ts fields):
// PILOT stands over the Helm field, GUNNER over the Barracks
// field, ENGINEER over the Lab field, LOGISTICS over the
// Beachhead field (Enki's post). The bench stands as name stones
// beside the chosen station, best-first by the game's own
// hero-placement ranks; appoint / stand-down fire the real
// assignFieldHeroFn through play.tsx.
//
// THE SERVING SEATS (owner, Nov 30 2026 — PAINT→EXECUTE and the
// Gunner hard-lock CLOSED): a tap here seats BOTH books — the
// colony field above AND the ship's fit station (seat-station,
// through play.tsx's fit door), because the ship's serve reads
// the fit record alone: the pilot's multipliers fly and shoot
// her, the engineer's rate mends her, the logistics officer's
// bends price the paints, and the lock is the posted gunner's
// to lay. Before this bridge the room appointed only the field,
// so its "gunner" never stood in the chain that fires — the
// hard-lock. The bench is ranked by crew-seats' own ranking for
// the station in hand, and an empty post reports plainly on the
// room's face (the GUNNER POST IS EMPTY pattern, all four posts).
//
// THE LOGISTICS SEAT's verbs that exist land as reads + doors:
// the presence-grade picture's ground truth (radar tower held),
// the formation preset shelf (the player's real formations, door
// to the Formation field), and comms (the real comms window).
import { useMemo, useState } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import { SHIP_COCKPIT_CUTS, roomSkinResolution } from "../../game/rooms-art";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import { type EscortFieldId } from "../../game/escort";
import { HERO_BY_ID } from "../../game/heroes-data";
import { rankCrewCandidates, savedCrewAssignment, type CrewSeatId } from "../../game/crew-seats";
import { radarTowerHeld } from "../../game/ground/ground-radar";
import { requestGlobeWaypointOpen } from "../../game/globe-waypoint-store";

const shadow = { textShadow: "0 2px 8px rgba(0,0,0,.95)" } as const;

/** The Lab's four stations over the game's real appointable fields
 *  — and, since Nov 30 2026, over the ship's fit stations of the
 *  same names (the serving seats). */
const STATIONS: { id: CrewSeatId; label: string; field: EscortFieldId; left: number }[] = [
  { id: "pilot", label: "Pilot", field: "helm", left: 8 },
  { id: "gunner", label: "Gunner", field: "barracks", left: 30 },
  { id: "engineer", label: "Engineer", field: "lab", left: 52 },
  { id: "logistics", label: "Logistics", field: "beachhead", left: 74 },
];

export default function ShipCockpitRoom({
  state, raceId, onLeave, onNavigate, onAssignField, onSeatStation, onOpenComms, onGetIn,
}: {
  state: GameState;
  raceId?: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  onAssignField: (field: EscortFieldId, heroId: string | null) => void;
  /** THE SERVING SEAT's door (Nov 30 2026): seat (or stand down,
   *  heroId null) the ship's fit station of the same name —
   *  play.tsx posts it through the standing fit door, so the
   *  appointment persists with the colony and the appointee
   *  SERVES (see the header: the serve reads the fit record). */
  onSeatStation: (station: CrewSeatId, heroId: string | null) => void;
  onOpenComms: () => void;
  /** GET IN — the machine door: to her ground, and into her seat */
  onGetIn: () => void;
}) {
  const [stationId, setStationId] = useState("pilot");
  const station = STATIONS.find((s) => s.id === stationId) ?? STATIONS[0];
  // The holders this room names are the SERVING seats — the fit
  // record's stations, the book every serve in the chain reads.
  const crew = savedCrewAssignment(state, "ship");
  const holder = crew[station.id];
  const bench = useMemo(() => {
    const roster = (state.earnedHeroes ?? []).map((h) => ({ id: h.id, name: HERO_BY_ID[h.id]?.name ?? h.id }));
    return rankCrewCandidates(state, roster, station.id);
  }, [state, station.id]);
  /** One tap, both books: the colony field the station stands
   *  over, and the ship's serving seat of the same name. */
  const appoint = (heroId: string | null) => {
    onAssignField(station.field, heroId);
    onSeatStation(station.id, heroId);
  };

  const rec = state.vehicleMachines?.ship ?? null;
  const towerHeld = (state.beachheads ?? []).some((bh) => radarTowerHeld(bh, state.gameId ?? ""));
  const formations = state.formations?.formations ?? [];
  const pilotName = rec?.pilotHeroId ? (HERO_BY_ID[rec.pilotHeroId]?.name ?? rec.pilotHeroId) : null;

  /** The skin this stage stands on — a "race-family" source means
   *  the race's cradle skin stands in as a holding skin for the
   *  owed cockpit painting, named on a plate (the Shipyard
   *  pattern). */
  const skin = roomSkinResolution("ship-cockpit", raceId);
  const skinRace = (raceId ?? WORLD_CONFIG_PUBLIC.raceLock ?? "").trim().toLowerCase();
  const skinRaceName = skinRace ? skinRace.charAt(0).toUpperCase() + skinRace.slice(1) : "";

  return (
    <OperationsRoomShell room="ship-cockpit" raceId={raceId} title="Ship Cockpit" sub="The command ship's helm" onLeave={onLeave}>
      {/* HOLDING SKIN PLATE — stands only where the race's cradle
          skin stands in for the owed cockpit painting. */}
      {skin.source === "race-family" ? (
        <p className="pointer-events-none absolute left-1/2 top-[1.5%] z-10 w-[88%] -translate-x-1/2 text-center text-[11px] font-semibold text-white/70"
          data-testid="ship-cockpit-holding-skin" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Holding skin — the {skinRaceName} cradle stands in for the cockpit until her own cockpit painting is drawn.
        </p>
      ) : null}
      {/* the jet stick at its painted seat — GET IN worked into it */}
      <button
        type="button"
        data-testid="ship-get-in"
        aria-label="Get in — to the ground where she stands, and into her seat"
        onClick={onGetIn}
        className="absolute touch-manipulation bg-transparent"
        style={{ left: "12%", top: "42%", width: "26%", height: "26%" }}
      >
        <img src={SHIP_COCKPIT_CUTS.stick} alt="" aria-hidden="true" draggable={false}
          className="h-full w-full object-contain drop-shadow-[0_8px_20px_rgba(0,0,0,0.7)]" />
        <span className="mt-1 block text-center text-[13px] font-black uppercase tracking-[0.22em] text-emerald-100" style={shadow}>
          Get in
        </span>
      </button>
      <img src={SHIP_COCKPIT_CUTS.throttle} alt="" aria-hidden="true" draggable={false}
        className="pointer-events-none absolute object-contain" style={{ left: "19%", top: "72%", width: "10%", height: "12%" }} />

      {/* her real parked read */}
      <div className="absolute right-[3%] top-[8%] max-w-[56%] text-right" data-testid="ship-room-read">
        <p className="text-[13px] font-semibold leading-snug text-white/90" style={shadow}>
          {rec
            ? rec.mode === "down"
              ? "She is DOWN where she fell — hull breached; the tow is her road home (Recovery, in the seat)."
              : `She stands parked on ${rec.groundId} ground — hull ${Math.round((rec.hull01 ?? 1) * 100)}%${typeof rec.feed === "number" ? ` · gun feed aboard: ${Math.floor(rec.feed)}` : ""}${pilotName ? ` · last flown by ${pilotName}` : ""}.`
            : "She stands at the door park — no parked record yet."}
        </p>
        <p className="mt-1 text-[12px] leading-snug text-white/65" style={shadow}>
          GET IN takes you to the ground where she stands and puts you in her seat — stick, throttle and the snapback switch are live in there. Boarding is never fuel-gated: a dry ship still takes you in, and her tanks are loaded from the seat.
        </p>
        {/* THE WIRE (Hans Nov 29 2026): the Globe is the ship's big
            waypoint map — the SAME Command Center opening as everywhere
            (no cockpit-specific door). Set the waypoint on the floating
            world and the wire brings you straight back to this helm. */}
        <button type="button" data-testid="ship-waypoint-door" onClick={() => requestGlobeWaypointOpen()}
          className="mt-2 min-h-[44px] touch-manipulation bg-transparent text-[12px] font-semibold text-amber-100/90 underline decoration-dotted underline-offset-4" style={shadow}>
          Set waypoint — open the world →
        </button>
      </div>

      {/* THE LOGISTICS SEAT's standing reads (its station is below):
          presence-grade picture truth, the preset shelf, comms. */}
      {station.id === "logistics" && (
        <div className="absolute left-[3%] top-[30%] max-w-[46%]" data-testid="logistics-reads">
          <p className="text-[12px] leading-snug text-white/85" style={shadow}>
            Scan picture: {towerHeld ? "a radar tower stands on held ground — presence reads on the ground glass, bearing and band only." : "no radar tower on held ground — the picture is dark until one stands (Radar room plants them)."}
          </p>
          <p className="mt-1 text-[12px] leading-snug text-white/85" style={shadow}>
            Formation presets: {formations.length ? formations.map((f) => f.name).join(" · ") : "none filed yet"}.
          </p>
          <div className="mt-1 flex gap-3">
            <button type="button" data-testid="logistics-formation-door" onClick={() => onNavigate("room-formation")}
              className="touch-manipulation bg-transparent text-[12px] font-semibold text-amber-100/90 underline decoration-dotted underline-offset-4" style={shadow}>
              The Formation field →
            </button>
            <button type="button" data-testid="logistics-comms-door" onClick={onOpenComms}
              className="touch-manipulation bg-transparent text-[12px] font-semibold text-amber-100/90 underline decoration-dotted underline-offset-4" style={shadow}>
              Comms →
            </button>
          </div>
        </div>
      )}

      {/* THE CREW STATIONS — painted seats on the console edge;
          the bench stands as name stones beneath the chosen one */}
      <div className="absolute inset-x-[2%] bottom-[1.5%]" data-testid="ship-stations">
        {/* THE PLAIN REPORTS (Nov 30 2026): every empty post says
            so on the room's face, in the pattern's own words. */}
        <div className="mb-1 flex flex-wrap gap-x-4 gap-y-0.5">
          {STATIONS.filter((s) => !crew[s.id]).map((s) => (
            <p key={s.id} data-testid={`ship-post-empty-${s.id}`} className="text-[11px] font-bold tracking-[0.14em] text-red-200/90" style={shadow}>
              {s.label.toUpperCase()} POST IS EMPTY
            </p>
          ))}
        </div>
        <div className="relative h-12">
          {STATIONS.map((s) => {
            const h = crew[s.id];
            const sel = station.id === s.id;
            return (
              <button key={s.id} type="button" data-testid={`station-${s.id}`} aria-pressed={sel}
                onClick={() => setStationId(s.id)}
                className="absolute touch-manipulation bg-transparent text-center"
                style={{ left: `${s.left}%`, width: "20%" }}>
                <span className="block text-[11px] font-bold uppercase tracking-widest"
                  style={{ color: sel ? "#a7f3c9" : "rgba(255,255,255,.6)", ...shadow }}>{s.label}</span>
                <span className="block text-[12px] text-white/85" style={shadow}>
                  {h ? (HERO_BY_ID[h]?.name ?? h) : "stands empty"}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="station-bench">
          <span className="text-[11px] uppercase tracking-widest text-white/55" style={shadow}>
            Bench for {station.label} — best first:
          </span>
          {bench.length === 0 ? (
            <span className="text-[12px] text-white/70" style={shadow}>No heroes earned yet — the bench stands empty.</span>
          ) : bench.map((c) => {
            const isHolder = holder === c.id;
            return (
              <button key={c.id} type="button" data-testid={`station-bench-hero-${c.id}`}
                onClick={() => appoint(isHolder ? null : c.id)}
                className="touch-manipulation bg-transparent text-[13px] font-semibold"
                style={{ color: isHolder ? "#a7f3c9" : "rgba(255,255,255,.85)", ...shadow }}>
                {c.name} · L{c.level}{isHolder ? " — holds it (tap to stand down)" : ""}
              </button>
            );
          })}
        </div>
      </div>
    </OperationsRoomShell>
  );
}
