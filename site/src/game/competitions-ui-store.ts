// GAME HALL UI STORE — the Hall's open state, shell side. Follows the
// game's window-store / tutorial ui-store pattern: a plain
// subscribe/getSnapshot module, no provider. The door is shell-level
// state so every surface — the ribbon's pinned cluster, the Arena —
// opens the SAME Game Hall overlay.
import { useSyncExternalStore } from "react";

export interface GameHallUIState {
  /** the Game Hall overlay is open */
  hallOpen: boolean;
}

let state: GameHallUIState = { hallOpen: false };
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken subscriber must not break the Hall */
    }
  }
}

function set(patch: Partial<GameHallUIState>): void {
  state = { ...state, ...patch };
  emit();
}

export function subscribeGameHall(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function gameHallSnapshot(): GameHallUIState {
  return state;
}

export function useGameHall(): GameHallUIState {
  return useSyncExternalStore(subscribeGameHall, gameHallSnapshot, gameHallSnapshot);
}

export function openGameHall(): void {
  set({ hallOpen: true });
}

export function closeGameHall(): void {
  set({ hallOpen: false });
}
