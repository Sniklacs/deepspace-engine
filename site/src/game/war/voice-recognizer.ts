// voice-recognizer.ts — the mic lane for BATTLE VOICE COMMAND v1
// (owner 2026-10-22). A thin factory over the browser's SpeechRecognition
// (webkit-prefixed on Safari/Chrome Android), push-to-talk only — the mic
// is NEVER left open: the console starts it on the commander's tap and it
// stops itself on the first final transcript or any error.
//
// The constructor is injectable so tests can drive the whole lane with a
// stub — no real microphone in the harness. When no constructor exists the
// factory returns null and the console shows the one-line explanation that
// points at the typed lane (Button-Is-Always-There).

/** Game language → BCP-47 tag for the recognizer. */
export const SPEECH_LANG: Record<string, string> = {
  en: "en-US",
  es: "es-ES",
  "pt-BR": "pt-BR",
  ru: "ru-RU",
  fa: "fa-IR",
};

export function speechLangFor(lang: string): string {
  return SPEECH_LANG[lang] ?? "en-US";
}

/** The slice of the SpeechRecognition API the lane actually uses. */
export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechResultEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export interface SpeechResultEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
    length: number;
  }>;
}

import { micErrorKind, type MicErrorKind } from "./mic-access";

export type { MicErrorKind };

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export interface VoiceRecognizer {
  start(): void;
  stop(): void;
}

/** The browser's constructor, or null where speech recognition doesn't exist. */
export function browserSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Create a push-to-talk recognizer for `lang`. Returns null when speech
 * recognition is unavailable on this device/browser. `onTranscript` fires
 * once per final result; `onDone` fires when the session ends for any
 * reason (result, error, or stop) so the console can drop its listening
 * state exactly once.
 */
export function createVoiceRecognizer(
  lang: string,
  onTranscript: (text: string) => void,
  onDone: () => void,
  ctor?: SpeechRecognitionCtor | null,
  onError?: (kind: MicErrorKind) => void,
  opts?: { continuous?: boolean; onNoResult?: () => void },
): VoiceRecognizer | null {
  const Ctor = ctor === undefined ? browserSpeechCtor() : ctor;
  if (!Ctor) return null;
  let rec: SpeechRecognitionLike;
  try {
    rec = new Ctor();
  } catch {
    return null;
  }
  rec.lang = speechLangFor(lang);
  rec.interimResults = false;
  // `continuous` is the WAKE EAR's mode (voice comms, 2026-11-09):
  // the default stays push-to-talk's single-utterance session exactly
  // as before — the wake ear opts in, and its caller owns restarting
  // the session when the browser ends it.
  rec.continuous = opts?.continuous === true;
  rec.maxAlternatives = 1;
  let done = false;
  // Did this session ever hand over a transcript? A session that ends
  // with none — silently, the way Chrome ends a push-to-talk listen
  // that caught nothing — used to vanish without a word: the player
  // spoke, the button blinked, NO receipt of any kind (owner's device,
  // Nov 10 2026). `onNoResult` is the surface's chance to say "the mic
  // heard nothing" honestly. A manual stop is the player's own act and
  // never reports; an error already reported itself via onError.
  let gotTranscript = false;
  let errorReported = false;
  const finish = () => {
    if (done) return;
    done = true;
    if (!gotTranscript && !errorReported && !stoppedByHand) opts?.onNoResult?.();
    onDone();
  };
  let stoppedByHand = false;
  rec.onresult = (ev) => {
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal && r[0]?.transcript) {
        gotTranscript = true;
        onTranscript(r[0].transcript);
        try {
          rec.stop();
        } catch {
          /* already stopped */
        }
        finish();
        return;
      }
    }
  };
  rec.onerror = (ev) => {
    // WHY the session died matters now (owner 2026-10-24): a permission
    // denial is not a stumble — the console explains it and points at the
    // typed lane. "aborted" is what a manual stop sounds like, so it is
    // never reported as an error, and neither is anything after stop().
    if (!stoppedByHand && ev?.error !== "aborted") {
      errorReported = true;
      onError?.(micErrorKind(ev?.error));
    }
    finish();
  };
  rec.onend = () => finish();
  return {
    start() {
      done = false;
      gotTranscript = false;
      errorReported = false;
      stoppedByHand = false;
      try {
        rec.start();
      } catch {
        finish();
      }
    },
    stop() {
      stoppedByHand = true;
      try {
        rec.stop();
      } catch {
        /* not running */
      }
      finish();
    },
  };
}
