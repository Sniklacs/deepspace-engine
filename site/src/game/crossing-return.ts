// crossing-return.ts — THE TRANSIT LINE'S TAP, the signal (owner,
// Nov 13 2026: a crossing must be visible everywhere, and tapping
// its line takes the player back to the sheet/panel that owns it).
//
// One pending request, house store pattern (presence-return.ts
// shape): the shell's TransitLine raises it with the crossing's
// kind and ids; play.tsx routes the tab; the owning surface
// consumes it — the World desk selects the destination planet (its
// sheet already carries the live crossing read) or focuses the
// raid's desk entry; the rally tap rides the rally board's own
// door (game/rally-entry.ts) instead, so it needs no case here.
//
// This store owns the SIGNAL only. What crossings stand is
// game/crossings.ts's read, never this module's business.

export interface CrossingReturnRequest {
  kind: "solo" | "raid";
  /** solo: the destination world id — the sheet to open. */
  worldId?: string;
  /** raid: the raid's id — the desk entry to focus. */
  raidId?: string;
  nonce: number;
}

let pending: CrossingReturnRequest | null = null;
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

export function subscribeCrossingReturns(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function crossingReturnSnapshot(): CrossingReturnRequest | null {
  return pending;
}

export function crossingReturnServerSnapshot(): CrossingReturnRequest | null {
  return null;
}

/** The line's word: take me to the sheet/panel that owns this crossing. */
export function requestCrossingReturn(req: Omit<CrossingReturnRequest, "nonce">): void {
  nonce += 1;
  pending = { ...req, nonce };
  emit();
}

/** The surface that answered the request consumes it, so no later
 *  mount replays a spent return. */
export function consumeCrossingReturn(n: number): void {
  if (pending && pending.nonce === n) {
    pending = null;
    emit();
  }
}
