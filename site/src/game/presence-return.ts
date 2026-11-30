// presence-return.ts — RETURN TO AVATAR, the signal (owner Nov 8
// 2026: "a floating button on EVERY scene").
//
// One pending request, house store pattern (ground-mode.ts shape):
// the shell's ReturnToAvatar button raises it with the stand's
// ground id; play.tsx routes the tab; the ground's own host (Cradle
// screen for the home ground, the beachhead view, the Circuit page
// for a site, the sub-colony list for a section) sees its ground
// named, opens the ground, and consumes the request. The pose
// itself does NOT ride this signal — it rides the server stand
// (game/presence.ts): each host seeds its fresh ground session from
// state.presence, so the return lands on the exact spot whether the
// request came from this button, a poke notice, or a fresh login.
//
// This store owns the SIGNAL only. It holds no truth about where
// anybody stands.

export interface ReturnRequest {
  groundId: string;
  nonce: number;
}

let pending: ReturnRequest | null = null;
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

export function subscribeReturnRequests(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function returnRequestSnapshot(): ReturnRequest | null {
  return pending;
}

export function returnRequestServerSnapshot(): ReturnRequest | null {
  return null;
}

/** The button's word: take me back to my avatar on THIS ground. */
export function requestReturnToAvatar(groundId: string): void {
  nonce += 1;
  pending = { groundId, nonce };
  emit();
}

/** The host that opened the named ground consumes its request, so
 *  no second host (or a later mount) replays a spent return. */
export function consumeReturnRequest(n: number): void {
  if (pending && pending.nonce === n) {
    pending = null;
    emit();
  }
}
