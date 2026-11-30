// surface-door.ts — ONE DOOR (owner, Nov 12 2026, from his own
// phone on the Cradle: "Clean up the redundancy — I've got Return
// to your avatar AND Step onto the ground").
//
// The presence system's Return button floats over every scene of
// the shell (presence-return.ts). Some scenes stand their OWN door
// onto a ground — the Cradle's "Step onto the home ground", the
// beachhead page's "Take the ground". When the avatar stands on
// THAT ground, the scene's door and the floating Return are the
// same door twice: in the owner's shot they rendered on top of each
// other, one clipped mid-word.
//
// So a scene whose own door serves the avatar's ground CLAIMS the
// return for exactly the door's standing life: the floater keeps
// its alerts (the fell line, poke notices — they reach him wherever
// his attention is, which is their whole point) but drops its state
// line and its button, and the scene's door area carries both
// instead. One door, one verb path, where he already stands.
//
// This store owns the SIGNAL only — a ground id, or none. It holds
// no truth about where anybody stands (that is game/presence.ts)
// and carries no navigation (that is game/presence-return.ts).
// House pattern (ground-mode.ts shape): a host claims on mount /
// state change and releases on unmount; a release clears only its
// own claim, never a successor's.
let claimed: string | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

export function subscribeSurfaceDoor(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function surfaceDoorSnapshot(): string | null {
  return claimed;
}

export function surfaceDoorServerSnapshot(): string | null {
  return null;
}

/** The standing scene door claims the return for this ground. */
export function claimSurfaceDoor(groundId: string): void {
  if (claimed === groundId) return;
  claimed = groundId;
  emit();
}

/** A claim released by anyone but its holder is ignored, so a
 *  stale cleanup can never erase a live successor's claim. */
export function releaseSurfaceDoor(groundId: string): void {
  if (claimed !== groundId) return;
  claimed = null;
  emit();
}
