// board-request.ts — THE MACHINE DOOR (boarding fix, Nov 23 2026).
//
// The camp cockpits' GET IN is a door, not a tab guess: it names the
// machine and the ground she stands on, and the ground's own host
// does the rest. The signal rides this module store (the
// presence-return / battle-entry pattern: plain subscribe /
// getSnapshot, no provider):
//
//   1. a cockpit's GET IN (or any future machine door) calls
//      requestBoarding(machine, groundId) — the ground read off the
//      machine's parked record (vehicleMachines), the home ground
//      when no record stands;
//   2. play.tsx hears it and switches to the tab that owns that
//      ground (the presence router's own table) — it never consumes;
//   3. the ground's host (Cradle screen for the home ground, the
//      beachhead view for one of its beachheads, the Circuit page
//      for a site ground) sees its ground named, consumes the
//      request, opens the ground, and hands GroundView the board
//      intent;
//   4. GroundView walks the hero to the machine's side and fires
//      the same mounting verb the walk-up BOARD door fires — the
//      seat is the ground's own, never a remote fake.
//
// This store owns the SIGNAL only. It holds no truth about where
// any machine stands.

export type BoardMachine = "buggy" | "ship";

export interface BoardRequest {
  machine: BoardMachine;
  groundId: string;
  nonce: number;
}

let pending: BoardRequest | null = null;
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

export function subscribeBoardRequests(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function boardRequestSnapshot(): BoardRequest | null {
  return pending;
}

export function boardRequestServerSnapshot(): BoardRequest | null {
  return null;
}

/** The door's word: take me to THIS machine, on the ground she
 *  stands on, and stand me at her side. */
export function requestBoarding(machine: BoardMachine, groundId: string): void {
  nonce += 1;
  pending = { machine, groundId, nonce };
  emit();
}

/** The host that opened the named ground consumes its request, so
 *  no second host (or a later mount) replays a spent boarding. */
export function consumeBoardRequest(n: number): void {
  if (pending && pending.nonce === n) {
    pending = null;
    emit();
  }
}

/** Test/utility: reset the door. */
export function resetBoardRequests(): void {
  pending = null;
  emit();
}
