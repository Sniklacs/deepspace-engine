// GROUND DOORS — the player's own crossings between the ground and
// the overland POV stand (owner ruling, Nov 26 2026: BUILD MODE +
// DOORS). The law this module serves:
//   • A section holds FOUR built doors — a door per side, basically —
//     placed anywhere the player wants in his section.
//   • Doors are built IN POV ONLY (the surface judges that; this
//     module judges the count, the naming, and the crossing range).
//   • POV IS DOOR-GATED: the stand is reached only by crossing a
//     door — a built door, or the command door that already stands
//     (the Cradle door's ground face, scene.door). Stepping back
//     through the crossed door returns the player to the exact
//     origin: he never moved; the stand anchored on his pose.
//   • The command door's other job is untouched: stepping through
//     it INTO the command center remains the ground's only exit
//     (the Ground Door Law). A POV crossing is not an exit.
// Pure logic — GroundView holds the records and the rendering.

import { DOOR_RANGE_M } from "./ground-model";

/** How many built doors a section holds at once (owner: four — a
 *  door per side). The command door stands apart and never counts. */
export const MAX_GROUND_DOORS = 4;

/** How close the hero must stand to cross (meters) — the owner's
 *  enlarged door radius, shared with the command door's own judge
 *  so every door in the section answers at the same distance. */
export const DOOR_CROSS_RANGE_M = DOOR_RANGE_M;

export interface GroundDoor {
  id: string;
  /** The door's name — crossings name themselves (standing door
   *  law), so every door carries the name it is crossed by. */
  name: string;
  x: number;
  z: number;
}

/** The command door as a crossable record — id "command", never in
 *  the built list, never struck, never counted against the cap. */
export function commandDoorCrossing(door: { x: number; z: number }): GroundDoor {
  return { id: "command", name: "Command door", x: door.x, z: door.z };
}

/** Name a new door by the side of the section it stands on — the
 *  dominant axis from the field's center (scene coords: -z reads
 *  north on the disc, +x east). A side already named falls back to
 *  a numbered door: two doors may share a side; they may not share
 *  a name. */
export function doorNameFor(x: number, z: number, doors: GroundDoor[]): string {
  const side =
    Math.abs(z) >= Math.abs(x)
      ? z < 0
        ? "North door"
        : "South door"
      : x > 0
        ? "East door"
        : "West door";
  if (!doors.some((d) => d.name === side)) return side;
  let n = doors.length + 1;
  while (doors.some((d) => d.name === `Door ${n}`)) n += 1;
  return `Door ${n}`;
}

export type PlaceDoorResult =
  | { ok: true; doors: GroundDoor[]; door: GroundDoor }
  | { ok: false; reason: "cap"; doors: GroundDoor[] };

/** Place a door at a chosen ground spot. The cap is judged here so
 *  no surface can promise a fifth door; the refusal carries the
 *  standing list back unchanged (the surface states NEED/HAVE and
 *  offers the strike list — the undo rule lives beside the make). */
export function placeDoor(
  doors: GroundDoor[],
  id: string,
  x: number,
  z: number,
): PlaceDoorResult {
  if (doors.length >= MAX_GROUND_DOORS) return { ok: false, reason: "cap", doors };
  const door: GroundDoor = { id, name: doorNameFor(x, z, doors), x, z };
  return { ok: true, doors: [...doors, door], door };
}

/** Take a door down (THE UNDO RULE: a place that makes a thing
 *  lets you unmake it there). The command door is not in this list
 *  and can never be struck. */
export function strikeDoor(doors: GroundDoor[], id: string): GroundDoor[] {
  return doors.filter((d) => d.id !== id);
}

/** THE WALK-TO STEER (door walk-to, Dec 1 2026 — Hans's ruling:
 *  clicking a door sends his figure automatically heading toward
 *  it). Given the hero's stand and view yaw and a door's stand,
 *  the body-space input (fwd/strafe, the same pair the stick and
 *  the keys feed the body step) that walks him at the door. The
 *  magnitude eases inside 2 m so the arrival is a stop at the
 *  threshold, not an orbit around it; the floor keeps the last
 *  pace honest against the arrival radius. Pure — the view owns
 *  the walking, this owns the arithmetic. */
export function doorWalkSteer(
  px: number,
  pz: number,
  yaw: number,
  tx: number,
  tz: number,
): { fwd: number; strafe: number; dist: number } {
  const dx = tx - px;
  const dz = tz - pz;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6) return { fwd: 0, strafe: 0, dist };
  const rel = Math.atan2(dx, dz) - yaw;
  const mag = Math.min(1, Math.max(0.35, dist / 2));
  return { fwd: Math.cos(rel) * mag, strafe: Math.sin(rel) * mag, dist };
}

/** The door the hero can cross from where he stands — the nearest
 *  crossable (built doors + the command door) inside the crossing
 *  radius, or null. The command door competes on distance like any
 *  other: standing between two doors, he crosses the nearer one. */
export function nearestCrossableDoor(
  doors: GroundDoor[],
  commandDoor: { x: number; z: number },
  x: number,
  z: number,
): (GroundDoor & { distM: number }) | null {
  let best: (GroundDoor & { distM: number }) | null = null;
  for (const d of [commandDoorCrossing(commandDoor), ...doors]) {
    const distM = Math.hypot(x - d.x, z - d.z);
    if (distM <= DOOR_CROSS_RANGE_M && (!best || distM < best.distM)) {
      best = { ...d, distM };
    }
  }
  return best;
}
