// THE INTRO'S SESSION MEMORY (owner order, Nov 22 2026 — "take care of
// the repeat on the opening screens").
//
// The landing opening (gate → voice → dark → reveal → StarMap) serves
// ONCE per session. Every later arrival at `/` in the same session —
// browser-back out of the game, a reload, the "Back to the game" /
// "Back to Solar System" doors — lands straight on the StarMap. A new
// session (new tab session, fresh login) serves the opening again:
// the every-login prologue design stands; only the repeat dies.
//
// The memory lives in sessionStorage (one tab session, never longer),
// in the door-stash idiom: storage is a courtesy, never a gate — if it
// is unavailable or throws, the opening simply serves as it always did.

const SERVED_KEY = "unbound-intro-served";

/** Has the landing opening already served in this session? */
export function introServedThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(SERVED_KEY) === "1";
  } catch {
    return false;
  }
}

/** The opening is serving now: remember it for the rest of the session. */
export function markIntroServed(): void {
  try {
    window.sessionStorage.setItem(SERVED_KEY, "1");
  } catch {
    /* storage is a courtesy, never a gate */
  }
}
