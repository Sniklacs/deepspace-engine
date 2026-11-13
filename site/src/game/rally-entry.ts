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
