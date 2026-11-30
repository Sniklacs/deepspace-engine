// pov-request.ts — THE POV DOOR (owner, Nov 30 2026: "we need to
// be able to go to POV anytime in any fucking place. That's a
// floating button").
//
// The survey stand (GroundView's overland camera) used to be
// reachable only by walking to a built door on the ground and
// crossing it — and the Globe's own-colony tab, its one other door,
// stood only when the home marker happened to be selected. Both
// doors were real; neither presented. This module is the universal
// door's signal + session, on the house pattern (presence-return /
// board-request shape: plain subscribe / getSnapshot, no provider):
//
//   1. the floating PovButton (components/PovButton.tsx, mounted
//      once at the shell root) names the ground the avatar stands
//      on and calls requestPovEntry(groundId);
//   2. play.tsx hears it, NOTES THE ORIGIN — the tab the player
//      stands on at the tap — and switches to the tab that owns
//      that ground (the presence router's own table). It never
//      consumes;
//   3. the ground's host (Cradle screen for the home ground, the
//      beachhead view, the Circuit page for a site ground, the
//      sub-colony list for a section, the arrival page for a
//      foreign world) sees its ground named, consumes the entry,
//      opens the ground with a pov intent held for GroundView, and
//      STARTS THE SESSION with the noted origin;
//   4. GroundView, handed the intent, crosses into the stand
//      through the command door (game/ground/ground-doors: the
//      command door that already stands) — the hero never moves;
//      the stand anchors on his pose;
//   5. THE EXIT (the Doors law — every entrance carries its exit):
//      the stand's step-back, while a session stands, asks the
//      session's exit instead of only stepping back to the ground.
//      play.tsx answers by switching back to the noted origin tab
//      and ending the session; the host that opened the ground for
//      the session closes it as the session ends. The player lands
//      exactly where he stood, with what he set in effect (the
//      Wire).
//
//   A player ALREADY standing on his ground needs no routing: the
//   standing GroundView consumes an entry naming its own ground
//   and crosses in place — the session's origin is then the ground
//   itself (originTab null), and its exit is the ordinary step
//   back through the crossed door.
//
// This store owns the SIGNAL and the SESSION only. It holds no
// truth about where anybody stands (that is game/presence.ts) and
// none about the stand itself (that is GroundView's camera).

export interface PovEntryRequest {
  groundId: string;
  nonce: number;
}

export interface PovSession {
  /** The ground whose survey stand is up. */
  groundId: string;
  /** The shell tab the player stood on when he tapped the door —
   *  the exit returns him there. Null = he was already standing
   *  on the ground (in-place crossing): the exit steps back
   *  through the crossed door and nothing else moves. */
  originTab: string | null;
  /** The entry nonce that opened this session. */
  nonce: number;
  /** 0 while the stand is up; the entry nonce once the exit has
   *  been asked — the shell answers an asked exit exactly once. */
  exitNonce: number;
}

// ---- the entry signal -------------------------------------------------

let pending: PovEntryRequest | null = null;
let entryNonce = 0;
const entryListeners = new Set<() => void>();

function emitEntry(): void {
  for (const fn of entryListeners) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

export function subscribePovEntries(fn: () => void): () => void {
  entryListeners.add(fn);
  return () => entryListeners.delete(fn);
}

export function povEntrySnapshot(): PovEntryRequest | null {
  return pending;
}

export function povEntryServerSnapshot(): PovEntryRequest | null {
  return null;
}

/** The button's word: take me into the survey stand over THIS
 *  ground, from wherever I stand. */
export function requestPovEntry(groundId: string): void {
  entryNonce += 1;
  pending = { groundId, nonce: entryNonce };
  emitEntry();
}

/** The host (or standing ground) that opened the named ground
 *  consumes its entry, so no second host — or a later mount —
 *  replays a spent entry. */
export function consumePovEntry(n: number): void {
  if (pending && pending.nonce === n) {
    pending = null;
    emitEntry();
  }
}

// ---- the origin note --------------------------------------------------
//
// The router (play.tsx) is the only one who knows where the player
// stood at the tap. It notes the origin against the entry nonce
// BEFORE switching tabs; the host that starts the session reads
// the note for its nonce. A note is single-use: starting a session
// spends it, and a note whose entry is never consumed simply sits
// until the next entry overwrites it.

let originNote: { nonce: number; tab: string } | null = null;

export function notePovOrigin(nonce: number, tab: string): void {
  originNote = { nonce, tab };
}

/** The origin noted for THIS entry, or null when the router noted
 *  none (the entry was raised from the ground itself, or by a
 *  caller with no shell to return to). */
export function povOriginFor(nonce: number): string | null {
  return originNote && originNote.nonce === nonce ? originNote.tab : null;
}

// ---- the session ------------------------------------------------------

let session: PovSession | null = null;
const sessionListeners = new Set<() => void>();

function emitSession(): void {
  for (const fn of sessionListeners) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

export function subscribePovSession(fn: () => void): () => void {
  sessionListeners.add(fn);
  return () => sessionListeners.delete(fn);
}

export function povSessionSnapshot(): PovSession | null {
  return session;
}

export function povSessionServerSnapshot(): PovSession | null {
  return null;
}

/** The stand is up: the host that opened the ground (or the
 *  standing ground itself, in place) starts the session with the
 *  origin the router noted for this entry. Starting a session for
 *  the entry that is already standing is a no-op — a remount must
 *  never reset a live session's exit state. */
export function startPovSession(groundId: string, nonce: number, originTab: string | null): void {
  if (session && session.nonce === nonce) return;
  session = { groundId, originTab, nonce, exitNonce: 0 };
  if (originNote && originNote.nonce === nonce) originNote = null;
  emitSession();
}

/** The exit's word: put me back where I stood. Idempotent — the
 *  shell answers an asked exit once and ends the session. */
export function requestPovExit(): void {
  if (!session || session.exitNonce !== 0) return;
  session = { ...session, exitNonce: session.nonce };
  emitSession();
}

/** The session is over — the shell restored the origin (or the
 *  ground closed under it). Hosts watching the session close the
 *  ground they opened for it. */
export function endPovSession(): void {
  if (!session) return;
  session = null;
  emitSession();
}

// ---- the standing-stand flag ------------------------------------------
//
// While ANY survey stand is up on a standing ground (a door
// crossing included, session or not), the floating button yields:
// that stand's own step-back stands, and a second door into the
// same stand would be a redundancy. GroundView publishes its
// camera here; the button reads it.

let standUp = false;
const standListeners = new Set<() => void>();

function emitStand(): void {
  for (const fn of standListeners) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

export function subscribePovStand(fn: () => void): () => void {
  standListeners.add(fn);
  return () => standListeners.delete(fn);
}

export function povStandSnapshot(): boolean {
  return standUp;
}

export function povStandServerSnapshot(): boolean {
  return false;
}

export function setPovStandUp(next: boolean): void {
  if (standUp === next) return;
  standUp = next;
  emitStand();
}

/** Test/utility: reset the whole door. */
export function resetPovDoor(): void {
  pending = null;
  session = null;
  originNote = null;
  standUp = false;
  emitEntry();
  emitSession();
  emitStand();
}
