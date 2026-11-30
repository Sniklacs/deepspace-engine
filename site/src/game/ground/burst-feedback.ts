// burst-feedback.ts — the burst's voice and face (owner's ruling,
// Oct 27 2026, 04:20 EDT): a player must always KNOW he is in burst
// speed — a signal "pretty hard to miss" — and he must be warned as
// the tank nears its end. Per the Click Law both channels speak and
// each is complete alone:
//
//   • SOUND (this module's cues, voiced by GroundView through the
//     existing sound engine): ENGAGE when the burn starts, LOW once
//     per descent into the tank's last stretch, DISENGAGE when the
//     player eases off, DRY when the pool itself runs out mid-burn.
//   • VISUAL (GroundView's stamina sliver — this module only names
//     the states): the sliver turns hot and grows while bursting,
//     and in the low band it PULSES — motion, not a tint, because a
//     tint is exactly the kind of signal a man mid-fight misses.
//
// The Settings toggle "Burst alerts" (game/i18n/device.ts) gates the
// AUDIBLE cues here and stills the pulse there; it never touches
// the burst, and it never touches the gauge — the sliver still
// reads the pool's true state in its low color, alerts or not.
//
// This module is pure: it reads body samples and returns cue events.
// Nothing here plays a sound or touches the DOM, which is what lets
// the battery in burst-feedback.test.ts prove the edges instead of
// hoping at them.

/** The low-tank line, as a pool fraction. PENCIL.
 *  0.25 of the 6 s pool is the final ≈1.5 s of burn — the warning
 *  lands while there is still time to spend it on purpose. It
 *  coincides numerically with STAMINA_ENGAGE_FLOOR today (a tank
 *  that can just barely engage is a tank already in its last
 *  stretch), but the two numbers mean different things — a gate
 *  and a warning — and either is free to move without the other. */
export const BURST_LOW_FRACTION = 0.25;

export type BurstCue = "engage" | "low" | "disengage" | "dry";

export interface BurstFeedbackState {
  /** The burst was live on the previous sample. */
  bursting: boolean;
  /** True while the pool sits above the low line. A descent into
   *  the low band fires once and disarms; climbing back above the
   *  line re-arms, so a later descent warns again. */
  lowArmed: boolean;
}

export const BURST_FEEDBACK_IDLE: BurstFeedbackState = { bursting: false, lowArmed: true };

/** The slice of a body this layer reads (BodyState satisfies it). */
export interface BurstBodySample {
  bursting?: boolean;
  stamina?: number;
}

/** Advance the feedback state over one body sample and return the
 *  cues the sample speaks, in firing order. Edge-triggered
 *  throughout: a state held for a hundred frames cues once. */
export function stepBurstFeedback(
  prev: BurstFeedbackState,
  body: BurstBodySample,
): { state: BurstFeedbackState; cues: BurstCue[] } {
  const stamina = body.stamina;
  // A body with no pool has no burst and no voice.
  if (stamina === undefined) return { state: BURST_FEEDBACK_IDLE, cues: [] };
  const bursting = body.bursting === true;
  const cues: BurstCue[] = [];
  let lowArmed = prev.lowArmed;
  if (stamina > BURST_LOW_FRACTION) lowArmed = true; // back above the line re-arms
  if (bursting && !prev.bursting) {
    cues.push("engage");
    // A burn that starts already in its last stretch (an engage at
    // the very floor) owes the warning in the same breath.
    if (stamina <= BURST_LOW_FRACTION && lowArmed) {
      cues.push("low");
      lowArmed = false;
    }
  } else if (bursting && prev.bursting) {
    if (stamina <= BURST_LOW_FRACTION && lowArmed) {
      cues.push("low");
      lowArmed = false;
    }
  }
  if (!bursting && prev.bursting) {
    // The pool hitting empty is the model ending the burn, not the
    // player easing off — the two endings get different words.
    cues.push(stamina <= 0 ? "dry" : "disengage");
  }
  return { state: { bursting, lowArmed }, cues };
}

/** Is the pool in its low band right now? The visual low STATE is a
 *  pool state, not a burn state: a tank refilling from empty reads
 *  low until it climbs past the line, burning or not. (The low CUE
 *  above is stricter — it only speaks during a burn.) */
export function burstLowActive(body: BurstBodySample): boolean {
  return body.stamina !== undefined && body.stamina <= BURST_LOW_FRACTION;
}

/** The Settings gate: "Burst alerts" off silences the audible cues.
 *  It gates nothing else — the burst itself and the visual gauge
 *  are not alerts. */
export function audibleCues(cues: readonly BurstCue[], alertsOn: boolean): BurstCue[] {
  return alertsOn ? [...cues] : [];
}
