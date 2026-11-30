// PROVING GROUND — operation stage stub (Rooms Integration foundation).
// FOUNDATION ONLY: this stage renders the room's true skin in the
// shared shell, with the leave door back to Camp. The room crew that
// follows wires the room's real verbs into the controls drawn in
// this skin (see ROOMS-INTEGRATION-CHECKPOINT.md per-room mapping).
// No dead buttons live here by design (Button Law).
import OperationsRoomShell from "../OperationsRoomShell";

export default function ProvingGroundRoom({ raceId, onLeave }: { raceId?: string | null; onLeave: () => void }) {
  return (
    <OperationsRoomShell room="proving-ground" raceId={raceId} title="Proving Ground" sub="The range" onLeave={onLeave}>
      {/* HONEST PLATE (checkpoint named gap): the Proving Ground has
          no artwork to carry — its Lab piece is a three.js capacity
          instrument with procedural stand-ins. It is NOT integrated
          in this pass; this plate says so, it does not fake a room. */}
      <p className="absolute left-1/2 top-1/2 w-[min(88vw,30rem)] -translate-x-1/2 -translate-y-1/2 text-center text-base leading-relaxed text-amber-100/90" style={{ textShadow: "0 2px 10px rgba(0,0,0,.9)" }}>
        The Proving Ground is not in yet. Its skin was never drawn — the range stands owed, and this door will open when the artwork exists.
      </p>
    </OperationsRoomShell>
  );
}
