// site-door.ts — THE SITE DOOR'S INTENT, the signal (Nov 14 2026).
//
// When a refused site entry names a visit stranded on ANOTHER
// world, the refusal's GO door raises the presence return for that
// world's arrival ground (`xw:<worldId>` — play.tsx opens the
// ArrivalPage) and leaves THIS intent behind: the ArrivalPage, on
// mount, reads it and opens the occupying site's own ground, so
// the door lands the player on the visit's ground itself, not
// merely on its planet. One pending intent, house store pattern
// (presence-return.ts shape): the surface that answered consumes
// it, so no later mount replays a spent door.
//
// This store owns the SIGNAL only. Where anybody stands, and
// whether a visit is open, is the save's truth, never this module's.
export interface SiteDoorIntent {
  zoneId: string;
  worldId: string;
  nonce: number;
}

let pending: SiteDoorIntent | null = null;
let nonce = 0;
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

export function subscribeSiteDoors(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function siteDoorSnapshot(): SiteDoorIntent | null {
  return pending;
}

export function siteDoorServerSnapshot(): SiteDoorIntent | null {
  return null;
}

/** The GO door's word: when the arrival ground for this world
 *  stands, open THIS site's ground on it. */
export function requestSiteDoor(zoneId: string, worldId: string): void {
  nonce += 1;
  pending = { zoneId, worldId, nonce };
  emit();
}

/** The host that opened the named ground consumes its intent, so
 *  no second host (or a later mount) replays a spent door. */
export function consumeSiteDoor(n: number): void {
  if (pending && pending.nonce === n) {
    pending = null;
    emit();
  }
}
