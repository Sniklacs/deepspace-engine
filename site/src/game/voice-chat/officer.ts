// officer.ts — THE HELM-OFFICER SEAM (owner 2026-11-08): ONE calm,
// measured, shipboard officer voice runs ALL comms/system speech.
//
// Every spoken system line in voice comms goes through speakOfficer()
// — there is no other speechSynthesis caller in the voice-chat tree.
// The voice itself is a PENCIL: Hans picks his officer from candidates
// in a separate pass. Until then this seam speaks with a PLACEHOLDER:
// the device's first suitable en voice at a measured rate/pitch (the
// OFFICER_DELIVERY constants). When Hans picks — a named device voice
// or recorded lines — it lands HERE and nowhere else: the pick swaps
// the `pickOfficerVoice` choice (or replaces the speak body with
// recorded-line playback), and no caller changes.
//
// The mute law holds: game muted = the officer is silent (the text
// line always stands in the UI regardless — each channel complete
// alone). Speech is dressing: any failure is swallowed, never thrown.

import { translate } from "../i18n/translate";
import { sound } from "../sound";

/** The officer's delivery — measured, shipboard. Constants, not taste
 *  scattered through callers. */
export const OFFICER_DELIVERY = {
  rate: 0.92,
  pitch: 0.85,
  volume: 1,
} as const;

/** The lines the officer speaks, by catalogue key. Named once so the
 *  verification pair can never drift apart across surfaces. */
export const OFFICER_LINES = {
  open: "vchat.officerOpen",
  closed: "vchat.officerClosed",
  lost: "vchat.officerLost",
} as const;

export type OfficerLineKey = (typeof OFFICER_LINES)[keyof typeof OFFICER_LINES];

interface OfficerDeps {
  synth?: Pick<SpeechSynthesis, "getVoices" | "speak" | "cancel"> | null;
  makeUtterance?: ((text: string) => SpeechSynthesisUtterance | null) | null;
  isMuted?: () => boolean;
}

let injected: OfficerDeps | null = null;

/** Test seam: drive the officer with fakes. App code never calls this. */
export function setOfficerDeps(deps: OfficerDeps | null): void {
  injected = deps;
}

function platformSynth(): OfficerDeps["synth"] {
  if (typeof window === "undefined") return null;
  return (window as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis ?? null;
}

function platformUtterance(text: string): SpeechSynthesisUtterance | null {
  if (typeof window === "undefined") return null;
  const Ctor = (window as unknown as { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance })
    .SpeechSynthesisUtterance;
  if (!Ctor) return null;
  return new Ctor(text);
}

/**
 * PLACEHOLDER VOICE PICK — the seam Hans's chosen officer replaces.
 * Prefers a calm en-GB/en-US voice (the shipboard read), then any en
 * voice, then the device default. Deliberately deterministic: the
 * same device greets the same way every time.
 */
export function pickOfficerVoice(
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  const en = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
  return (
    en.find((v) => /en[-_]GB/i.test(v.lang)) ??
    en.find((v) => /en[-_]US/i.test(v.lang)) ??
    en[0] ??
    voices[0] ??
    null
  );
}

/** The last line the officer actually spoke (or tried to — the
 *  record is kept even when the platform has no synthesis, so the
 *  spoken word is auditable: glass rigs read it to prove a report
 *  fired with the right words). Muted attempts are NOT recorded —
 *  silence leaves no trace, by design. */
let lastSpokenLine: { text: string; at: number } | null = null;

export function officerLastSpoken(): { text: string; at: number } | null {
  return lastSpokenLine;
}

function speakText(lang: string, text: string): void {
  const muted = injected?.isMuted ? injected.isMuted() : sound.muted;
  if (muted) return;
  lastSpokenLine = { text, at: Date.now() };
  const synth = injected && "synth" in injected ? injected.synth : platformSynth();
  if (!synth) return;
  const make = injected?.makeUtterance ?? platformUtterance;
  try {
    const u = make(text);
    if (!u) return;
    const voice = pickOfficerVoice(synth.getVoices());
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? lang;
    u.rate = OFFICER_DELIVERY.rate;
    u.pitch = OFFICER_DELIVERY.pitch;
    u.volume = OFFICER_DELIVERY.volume;
    synth.cancel();
    synth.speak(u);
  } catch {
    /* the officer's silence never breaks the surface */
  }
}

/**
 * Speak one officer line in the player's language. A fresh line
 * replaces whatever the officer was saying (cancel-and-replace: a
 * stale "open" must never land after a "closed"). Silent when muted,
 * when no synthesis exists, or on any platform refusal — and the
 * caller always stands the same line as text, so nothing is lost.
 */
export function speakOfficer(lang: string, key: OfficerLineKey): void {
  speakText(lang, translate(lang, key));
}

/**
 * Speak a composed officer line — the completion reports and the
 * director's suggestions (owner, Nov 22 2026: "generic voice
 * answering everything — training is done, everything is done").
 * The caller composes the line from the i18n catalogue (with its
 * params filled); the seam owns the voice, the delivery, and the
 * mute law, exactly as for the keyed lines. This is the SAME
 * generic officer voice — one calm device voice for all system
 * speech — never a hero's character voice, never a recording.
 */
export function speakOfficerText(lang: string, text: string): void {
  if (!text.trim()) return;
  speakText(lang, text);
}
