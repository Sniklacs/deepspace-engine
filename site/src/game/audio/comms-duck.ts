// comms-duck.ts — THE AUDIO PRIORITY LAW (owner 2026-11-11).
//
// "Comms outranks everything in the mix." While the player is ON
// comms — the mic open for a voice command, or a voice comms room
// joined — music AND battlefield SFX/gunfire DUCK under him and come
// back when comms closes. Hans's own diagnosis of the Nov 10–11 voice
// failures: the battlefield noise over his voice was the real reason
// he couldn't be heard. Comms voices themselves never duck.
//
// THE SHAPE: a refcounted claim, the music-silence pattern
// (game/music-silence.ts) — any surface claims the duck, the last
// release restores. Consumers: the SoundManager's battle bus + boom
// tap (game/sound.ts) and the landing music elements
// (components/IntroSequence.tsx) subscribe and scale their gains by
// commsDuckFactor(). Triggers live at the shared seams: useVoiceMic's
// listening state (every mic surface rides that one hook) and the
// voice-comms room membership (VoiceCommsSection).

/** The duck level (pencil — Hans's ears grade it): while comms is
 *  live, music and battle SFX sit at this fraction of their level. */
export const COMMS_DUCK_LEVEL = 0.25;

let claims = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a deaf consumer never breaks the claim */
    }
  }
}

/** Claim the duck. Returns the release — call it when comms closes. */
export function claimCommsDuck(): () => void {
  claims += 1;
  if (claims === 1) emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    claims = Math.max(0, claims - 1);
    if (claims === 0) emit();
  };
}

export function commsDuckActive(): boolean {
  return claims > 0;
}

/** The gain multiplier consumers apply: COMMS_DUCK_LEVEL while any
 *  claim stands, 1 otherwise. */
export function commsDuckFactor(): number {
  return claims > 0 ? COMMS_DUCK_LEVEL : 1;
}

export function subscribeCommsDuck(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
