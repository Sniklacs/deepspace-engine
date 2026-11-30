// battle-entry.ts — THE BATTLE DOOR (owner 2026-11-12).
//
// Joining a battle from the Battles window means walking the EXISTING
// battle-entry path: the Battles tab's list → scene view → the
// fullscreen battle. The window lives in the shell's window layer and
// cannot reach into the tab's local selection state, so the request
// rides this module store (the chat-store / window-store pattern:
// plain subscribe/getSnapshot, no provider):
//
//   1. the window's Join tap calls requestBattleEntry(battleId);
//   2. play.tsx hears it (its onEnterBattle) and switches to the
//      Battles tab — the tab mounts (or already stands);
//   3. the tab's ActiveBattles consumes the pending id: it selects
//      that battle, opens its scene view, and raises the fullscreen
//      battle — the same end state as tapping the row by hand.
//   4. consumption clears the request, so a later plain visit to the
//      tab never re-enters a battle uninvited (windows open when
//      asked; battles are entered when asked).
//
// The battle ENTITY is never touched here — battles keep fighting on
// AUTO whether watched or not (exit-anytime doctrine).

export interface BattleEntryState {
  /** the battle awaiting entry, or null when no request stands */
  battleId: string | null;
  /** monotonic stamp so a repeat request for the same battle re-fires */
  seq: number;
}

const INITIAL: BattleEntryState = { battleId: null, seq: 0 };

let state: BattleEntryState = INITIAL;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken listener must never stop the door */
    }
  }
}

export function subscribeBattleEntry(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The live snapshot. Stable between changes (useSyncExternalStore). */
export function battleEntrySnapshot(): BattleEntryState {
  return state;
}

/** What the server render sees: no request. */
export function battleEntryServerSnapshot(): BattleEntryState {
  return INITIAL;
}

/** Ask the Battles tab to take the player INTO this battle. */
export function requestBattleEntry(battleId: string): void {
  state = { battleId, seq: state.seq + 1 };
  emit();
}

/** The tab consumed the request (or it went stale). Clears only the
 *  request it was handed — a newer one is never eaten by an old ack. */
export function clearBattleEntry(battleId: string, seq: number): void {
  if (state.battleId !== battleId || state.seq !== seq) return;
  state = { battleId: null, seq: state.seq };
  emit();
}

/** Test/utility: reset the door. */
export function resetBattleEntry(): void {
  state = INITIAL;
  emit();
}
