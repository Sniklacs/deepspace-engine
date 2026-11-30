// NAV ORIGIN — the Origin Law's memory (owner 2026-10-24, 02:21 EDT:
// "Everything should remember where it came from and what it came for —
// the back button only goes back to the previous, where they came from,
// so it's almost like walking that map… as long as it makes sense.").
//
// Caught live the same night (02:50): the owner rode the Globe into the
// Exploration Hall and found NO back control at all — the only exit was
// the bottom nav, a teleport that loses the traveller's place. This
// module is the pure stack logic behind the fix: every tab switch
// records where the player came from, and Back walks that trail one
// step at a time — never a snap to a hardcoded home.
//
// Pure data only (the nav-slots pattern): play.tsx owns the state and
// the wiring; this file owns the rules so they can be pinned by tests.
//
// THE FALLBACK: a Back press with no recorded origin (a first-load /
// deep-linked arrival — the player has never switched tabs this
// session) lands on the World/Globe, the game's outside home. It never
// lands on the Cradle: "back" must not read as "restart".
import type { Tab } from "./nav-slots";

export const ORIGIN_FALLBACK: Tab = "world";

/** A walking trail, not an archive — a dozen steps is deeper than any
 *  real walk between two places in this game. Older steps fall off. */
export const ORIGIN_MAX_DEPTH = 12;

/**
 * Record a switch from `from` to `to`: the origin stack gains `from`
 * (where the traveller came from). A switch to the tab already stood on
 * records nothing; consecutive duplicates collapse (defensive — the
 * caller only records real switches, but doors that re-fire a switch
 * must not stuff the trail with repeats of the same step).
 */
export function recordOrigin(stack: readonly Tab[], from: Tab, to: Tab): Tab[] {
  if (from === to) return [...stack];
  const next = [...stack, from].filter((t, i, a) => i === 0 || t !== a[i - 1]);
  return next.slice(-ORIGIN_MAX_DEPTH);
}

/**
 * Where Back would land from `current`: the nearest recorded origin
 * that is not the surface already stood on, else ORIGIN_FALLBACK.
 * Read-only — consuming the step is consumeOriginBack's job.
 */
export function originBackTarget(stack: readonly Tab[], current: Tab): Tab {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i] !== current) return stack[i];
  }
  return ORIGIN_FALLBACK;
}

/** True when a Back control has somewhere honest to go from here. */
export function hasOriginBack(stack: readonly Tab[], current: Tab): boolean {
  return originBackTarget(stack, current) !== current;
}

/**
 * Take one Back step from `current`: pop the trail to the nearest
 * origin that is not `current` and land there; the steps above it are
 * spent (the traveller has walked them). With nothing recorded, land
 * on ORIGIN_FALLBACK and leave the trail empty.
 */
export function consumeOriginBack(
  stack: readonly Tab[],
  current: Tab,
): { target: Tab; stack: Tab[] } {
  const rest = [...stack];
  while (rest.length > 0 && rest[rest.length - 1] === current) rest.pop();
  const target = rest.length > 0 ? rest.pop()! : ORIGIN_FALLBACK;
  return { target, stack: rest };
}
