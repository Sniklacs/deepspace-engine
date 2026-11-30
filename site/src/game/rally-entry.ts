/**
 * RALLY ENTRY STORE — the rally-board door (rally finish, Nov 12 2026).
 *
 * The reinforcement JOIN card's third door ("Create a rally") lives in
 * chat, far from the tab state. Same one-shared-door pattern as the
 * globe-focus store: any component calls `requestRallyBoard()` with a
 * plain call, no prop threading; the Play page subscribes, switches to
 * the Alliance tab — where the muster board and its creation form
 * stand — and consumes the request. A request nobody consumes just
 * lapses: nothing opens itself, ever (windows open when asked).
 */

let pending: { nonce: number } | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) fn();
}

/** Ask the Play page to take the player to the rally board. */
export function requestRallyBoard(): void {
  pending = { nonce: Date.now() + Math.random() };
  emit();
}

export function subscribeRallyEntry(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Read and clear the pending request (the Play page consumes it). */
export function takeRallyEntry(): { nonce: number } | null {
  const p = pending;
  pending = null;
  return p;
}

// ---------------------------------------------------------------------------
// THE PRESET (probe report doors, Nov 13 2026): a report's Rally door
// opens the board with the cross-planet target preset FROM THAT
// REPORT. The navigation request above carries the player to the
// board; the preset rides beside it in its own slot until the
// mounted RallyMusterPanel applies it to its cross-planet form and
// ACKs by clearing with the same seq (battle-entry's proven shape):
// a stale preset can never refire on a later mount, and a newer
// request is never erased by an older consumer.
// ---------------------------------------------------------------------------

let preset: { worldId: string; seq: number } | null = null;
let presetSeq = 0;

/** Take the player to the rally board AND preset this target world. */
export function requestRallyPreset(worldId: string): void {
  presetSeq += 1;
  preset = { worldId, seq: presetSeq };
  requestRallyBoard();
}

export function rallyPresetSnapshot(): { worldId: string; seq: number } | null {
  return preset;
}

export function rallyPresetServerSnapshot(): null {
  return null;
}

/** The panel applied the preset — clear ONLY that exact request. */
export function clearRallyPreset(worldId: string, seq: number): void {
  if (preset && preset.worldId === worldId && preset.seq === seq) {
    preset = null;
    emit();
  }
}

/** Test hook: forget any pending preset. */
export function resetRallyPreset(): void {
  preset = null;
  presetSeq = 0;
}
