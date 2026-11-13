// BUBBLE LIFETIME — the auto-close law for order confirmations
// (owner, Nov 8 2026, from his own fight on the TEST build).
//
// The report: charging a line, the field-report bubbles ("tap to
// confirm ✓") piled up — he counted ~32 across a charge — each one
// standing until tapped, each one a wide tappable button sitting
// over the fight, eating the taps he was trying to fight with.
// "Half the battle's done" by the time he'd tapped through them.
//
// THE RULING, built here as pure arithmetic so it is testable
// without a renderer:
//   1. AUTO-CLOSE — a confirmation lives about a second, then it is
//      gone on its own. Nobody taps a confirmation away ever again.
//   2. NO STACKING — at most BUBBLE_MAX_STANDING stand at any
//      instant; under a burst the newest replace the older.
//   3. (The component's half: the bubbles render pointer-events
//      none — a tap aimed at one lands on the game beneath.)
//
// Nothing is lost by a dismissal: every bubble was written to the
// full comms log at post time (battle-comms.ts — bubble AND log
// entry, always). Dismissing here only clears the transient glass.

/** How long a confirmation stands before it closes itself. */
export const BUBBLE_TTL_MS = 1000;

/** The most confirmations that may stand at one instant. */
export const BUBBLE_MAX_STANDING = 2;

/** THE GUIDED EXCEPTION (owner, Nov 13 2026 — the tutorial dwell):
 *  in the guided battle the same bubbles carry the adjutant's
 *  teaching lines, so they price themselves by TUTORIAL_DWELL_MS
 *  (game/tutorial/framework.ts) instead of the second above, and the
 *  standing cap rises with it — a fresh teaching line must not be
 *  displaced at birth by a cap written for live-fire bursts. The
 *  component passes both numbers in; live battles pass neither. */
export const BUBBLE_MAX_STANDING_TUTORIAL = 6;

/**
 * Which standing bubbles should be dismissed right now.
 *
 * `queueIds` are the standing bubble ids in arrival order (oldest
 * first). `births` maps id → the ms clock reading when the bubble
 * was first seen standing. A bubble with no birth record is treated
 * as just-born — never dismissed by this plan (the caller registers
 * births before planning).
 *
 * Expiry first: any bubble whose age has reached the TTL goes.
 * Then the cap: of what remains, only the newest `maxStanding`
 * survive — the older ones are dismissed into the log at once, so
 * a burst collapses instead of piling up.
 */
export function planBubbleDismissals(
  queueIds: readonly number[],
  births: ReadonlyMap<number, number>,
  now: number,
  ttlMs: number = BUBBLE_TTL_MS,
  maxStanding: number = BUBBLE_MAX_STANDING,
): number[] {
  const expired = new Set<number>();
  for (const id of queueIds) {
    const born = births.get(id);
    if (born !== undefined && now - born >= ttlMs) expired.add(id);
  }
  const survivors = queueIds.filter((id) => !expired.has(id));
  const overflow =
    survivors.length > maxStanding ? survivors.slice(0, survivors.length - maxStanding) : [];
  const dismiss = new Set<number>([...expired, ...overflow]);
  return queueIds.filter((id) => dismiss.has(id));
}
