// ground-mode.ts — THE GROUND OWNS THE SCREEN (owner, Nov 6 2026,
// from his own phone: "Take the bar off the bottom when I'm in ground
// mode, I don't want anything on there. I want full screen.").
//
// One boolean, house pattern (window-store / device-store shape):
// GroundView raises it on mount and drops it on unmount; the shell
// (AppShell) subscribes and takes its bottom chrome away while the
// ground stands — the main nav bar, the chat dock, the floating
// Atlas/comms/help buttons — and lets the layout spend the full
// viewport. Exiting the ground brings every piece back, untouched.
//
// This store owns the SIGNAL only. The ground's own exit stands
// inside GroundView — and since the NO DEATH-DODGE ruling (owner,
// Nov 6 2026) that exit is a physical DOOR in the world, not a
// button: the registry below lets the stage chrome around a ground
// (a page's ◀ Return) ASK the ground to light the way home instead
// of yanking the commander off the field mid-fight.
let on = false;
const listeners = new Set<() => void>();

export function subscribeGroundMode(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function groundModeSnapshot(): boolean {
  return on;
}

export function groundModeServerSnapshot(): boolean {
  return false;
}

export function setGroundMode(next: boolean): void {
  if (on === next) return;
  on = next;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

// ---- THE DOOR-GUIDE REGISTRY (NO DEATH-DODGE, owner Nov 6 2026) ------
//
// The ruling: the "Back to the Cradle" button comes OFF the ground —
// there is no tap-to-leave anywhere, in-scene or in the stage chrome
// around the scene. The only way off a ground is the command center's
// door, walked to under fire. But the stage pages (Beachhead, Home
// Ground, a sub-colony section) carry their own ◀ Return in their
// chrome, and a Return that closes the page while the hero stands on
// the ground would be the widest death-dodge door in the game.
//
// So the standing GroundView registers its way-home guidance here
// for exactly its mounted life. A stage Return calls
// requestDoorGuide() FIRST: while a ground stands, the tap ANSWERS
// (the gate line, the edge arrow, the beacon over the door) and the
// page stays; once no ground stands (he stepped through, or he fell
// and the report stands), it returns false and the Return closes the
// page as it always did.
let doorGuide: (() => void) | null = null;

/** Register the standing ground's guide. Returns the unregister —
 *  it clears only its own registration, never a successor's. */
export function registerDoorGuide(fn: () => void): () => void {
  doorGuide = fn;
  return () => {
    if (doorGuide === fn) doorGuide = null;
  };
}

/** Ask the standing ground to light the way home. True = a ground
 *  stood and answered (the caller must NOT leave); false = no ground
 *  stands, the caller's own exit may proceed. */
export function requestDoorGuide(): boolean {
  if (!doorGuide) return false;
  try {
    doorGuide();
  } catch {
    /* a guide that throws must not strand the stage — but the ground
       still stood, so the answer is still "do not leave" */
  }
  return true;
}
