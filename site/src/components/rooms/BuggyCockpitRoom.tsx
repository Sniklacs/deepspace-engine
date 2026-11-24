// BUGGY COCKPIT — operation 5 (Rooms Integration, Nov 23 2026).
// The camp stage: the Doom Buggy's cockpit standing at its camp
// place — the Lab painting as the room, the wheel / throttle / aim
// stick cuts standing at their painted seats. ONE verb: GET IN,
// worked into the wheel itself.
//
// GET IN is honest about the game's boarding law: machines are
// boarded by WALKING UP (buggy ~4 m — Free-Travel Law; there is no
// programmatic seat-in anywhere in the game, and none is faked
// here). GET IN walks the player to the machine's real door — the
// beachhead ground, whose Take-the-ground stands him beside her —
// and the carved line under the wheel says exactly that. The
// room's reads are the buggy's real parked record
// (state.vehicleMachines): where she stands, her hull as left,
// the feed aboard her gun. The Lab's mock pilot/stores never cross.
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import { BUGGY_COCKPIT_CUTS, ROOM_SHARED_ART } from "../../game/rooms-art";

const shadow = { textShadow: "0 2px 8px rgba(0,0,0,.95)" } as const;

export default function BuggyCockpitRoom({
  state, raceId, onLeave, onNavigate,
}: {
  state: GameState;
  raceId?: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
}) {
  const rec = state.vehicleMachines?.buggy ?? null;
  const hullPct = rec ? Math.round(((rec.hull01 ?? 1) as number) * 100) : null;
  return (
    <OperationsRoomShell room="buggy-cockpit" raceId={raceId} title="Buggy Cockpit" sub="The Doom Buggy's seat" onLeave={onLeave}>
      {/* the wheel standing at its painted seat — GET IN is worked
          into it: tap the wheel, walk to her ground */}
      <button
        type="button"
        data-testid="buggy-get-in"
        aria-label="Get in — go to the ground where she stands"
        onClick={() => onNavigate("beachhead")}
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

      {/* her cut, standing at the room's edge — the machine herself */}
      <img src={ROOM_SHARED_ART.doomBuggy} alt="" aria-hidden="true" draggable={false}
        className="pointer-events-none absolute object-contain" style={{ left: "2%", top: "58%", width: "26%" }} />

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
          Boarding is walk-up, by law — GET IN takes you to the beachhead; Take the ground there and step up to her.
        </p>
        <button type="button" data-testid="buggy-home-ground-door" onClick={() => onNavigate("colony")}
          className="mt-1.5 touch-manipulation bg-transparent text-left text-[12px] font-semibold text-sky-200/90 underline decoration-dotted underline-offset-4"
          style={shadow}>
          Her home ground stands at the Cradle →
        </button>
      </div>
    </OperationsRoomShell>
  );
}
