/**
 * THE MUSIC SILENCE CLAIM (owner order, Nov 8 2026 — emergency fix):
 * "When the prologue plays or is showing, stop the music. Stop the
 * fucking music."
 *
 * While ANY silence claim stands, the game's music is STOPPED — not
 * ducked, not quieter: stopped, for the whole showing. The claim lives
 * here, at the film's own seam, so no door can forget it: the prologue
 * component takes a claim when it mounts and releases it when it
 * unmounts, whichever door raised it (the every-login serve, the
 * Settings replay, the Cradle replay, the door battle's exit).
 *
 * The music system (IntroSequence's intro/landing program) subscribes
 * to transitions: the first claim suspends playback — remembering
 * exactly what was playing — and the last release restores exactly
 * that state. Music that was not playing is never started by a
 * release; a muted/off player stays off.
 *
 * Claims are refcounted and each release is idempotent, so nested or
 * overlapping films (and StrictMode's double-mount in dev) can never
 * double-suspend or double-restore. Listeners hear TRANSITIONS only:
 * claimed=true when the first claim lands, claimed=false when the
 * last one leaves.
 */

type MusicSilenceListener = (claimed: boolean) => void;

let claimCount = 0;
const listeners = new Set<MusicSilenceListener>();

function notify(claimed: boolean): void {
  for (const fn of [...listeners]) {
    try {
      fn(claimed);
    } catch {
      /* a listener's failure never breaks the claim itself */
    }
  }
}

/**
 * Take a silence claim. Returns the release function for THIS claim;
 * calling it more than once is a safe no-op.
 */
export function claimMusicSilence(): () => void {
  claimCount += 1;
  if (claimCount === 1) notify(true);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    claimCount = Math.max(0, claimCount - 1);
    if (claimCount === 0) notify(false);
  };
}

/** True while at least one silence claim stands. */
export function musicSilenceClaimed(): boolean {
  return claimCount > 0;
}

/** The live claim count (tests and diagnostics). */
export function musicSilenceClaimCount(): number {
  return claimCount;
}

/**
 * Subscribe to claim transitions (first claim / last release).
 * Returns the unsubscribe function.
 */
export function onMusicSilenceChange(fn: MusicSilenceListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
