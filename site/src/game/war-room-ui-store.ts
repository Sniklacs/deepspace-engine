// WAR ROOM UI STORE — the room's open-request state, shell side.
// Follows the game's window-store / Game Hall ui-store pattern: a plain
// subscribe/getSnapshot module, no provider.
//
// WHY (owner, Oct 24 2026): the War Room had exactly ONE door — a
// button deep in the Arena's proving-ground card — and the owner could
// not get in ("that's the only way I see into the War Room"). The room
// itself is hosted by the Arena panel (its wiring — roster, wall feed,
// save/deploy actions — lives there), so other surfaces don't mount a
// second copy: they file an OPEN REQUEST here and switch to the Arena,
// whose panel consumes the request and raises the room. One room, one
// host, many doors (redundancy by design).
import { useSyncExternalStore } from "react";

export interface WarRoomUIState {
  /** a door elsewhere asked for the room; the Arena host consumes it */
  openRequested: boolean;
}

let state: WarRoomUIState = { openRequested: false };
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken subscriber must not break the room */
    }
  }
}

function set(patch: Partial<WarRoomUIState>): void {
  state = { ...state, ...patch };
  emit();
}

export function subscribeWarRoom(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function warRoomSnapshot(): WarRoomUIState {
  return state;
}

export function useWarRoomUI(): WarRoomUIState {
  return useSyncExternalStore(subscribeWarRoom, warRoomSnapshot, warRoomSnapshot);
}

/** A door asks for the room. Idempotent: asking twice is asking once. */
export function requestWarRoomOpen(): void {
  if (!state.openRequested) set({ openRequested: true });
}

/** The Arena host takes the request — exactly once per ask. */
export function consumeWarRoomOpenRequest(): boolean {
  if (!state.openRequested) return false;
  set({ openRequested: false });
  return true;
}
