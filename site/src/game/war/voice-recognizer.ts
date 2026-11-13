// voice-recognizer.ts — the mic lane for BATTLE VOICE COMMAND v1
// (owner 2026-10-22). A thin factory over the browser's SpeechRecognition
// (webkit-prefixed on Safari/Chrome Android), push-to-talk only — the mic
// is NEVER left open: the console starts it on the commander's tap and it
// stops itself on the first final transcript or any error. Since Nov 13
// 2026 the command lane runs WINDOWED (MIC_LISTEN_WINDOW_MS, below): the
// tap opens a ruled 20-second window of the commander's own time, phrases
// land as he speaks them, and the window — never the browser — closes it.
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
    /** Alternatives by index — [0] is the engine's best guess; the
     *  snapper (game/war/voice-snap.ts) reads the rest. */
    [index: number]: { transcript: string };
    length: number;
  }>;
}

/** THE LISTENING WINDOW (owner ruling, Nov 13 2026: "The mic time is
 *  way too short. Extend it to twenty seconds."). Before this ruling
 *  NO game constant owned the window at all: a push-to-talk session
 *  ended on the first final transcript or the BROWSER's own silent
 *  timeout (~5 s in Chrome) — the short window the owner hit was the
 *  browser's, unowned. Now the command lane runs windowed: the
 *  session stays open for MIC_LISTEN_WINDOW_MS of the COMMANDER's
 *  time. Answer time is never charged (the clock pauses while a net
 *  answer plays — same ruling), a second press or a delivered line
 *  still ends a transmission the moment he is done, and the mic is
 *  never left open past the window (push-to-talk law holds). */
export const MIC_LISTEN_WINDOW_MS = 20_000;

/** How many guesses the command lane asks the engine for. It was 1 —
 *  the alternatives the snapper scores against the closed vocabulary
 *  were never requested, which was part of the Nov 13 break ("it's
 *  not understanding a goddamn thing I'm saying"). */
export const MIC_MAX_ALTERNATIVES = 3;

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
export interface VoiceRecognizerOpts {
  continuous?: boolean;
  onNoResult?: () => void;
  /** THE WINDOWED COMMAND LANE (Nov 13 2026): run continuous inside
   *  the ruled listening window (MIC_LISTEN_WINDOW_MS unless
   *  `windowMs` overrides — a test seam). Each final phrase is
   *  delivered as it lands; the session ends when the window runs
   *  out, on error, or on a manual stop. */
  windowed?: boolean;
  windowMs?: number;
  /** Answer-time seam: while this returns true, the window clock
   *  PAUSES — the net's answer time is never charged to the
   *  commander (owner ruling, Nov 13 2026). */
  answerPlaying?: () => boolean;
  /** The window ran out (distinct from a manual stop and from an
   *  error): the surface owes the "window closed" line when nothing
   *  was heard, instead of the generic no-speech read. */
  onWindowEnd?: () => void;
}

export function createVoiceRecognizer(
  lang: string,
  onTranscript: (text: string, alternatives?: string[]) => void,
  onDone: () => void,
  ctor?: SpeechRecognitionCtor | null,
  onError?: (kind: MicErrorKind) => void,
  opts?: VoiceRecognizerOpts,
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
  // `continuous` is the WAKE EAR's mode (voice comms, 2026-11-09) and
  // now also the windowed command lane's (Nov 13 2026): the default
  // stays push-to-talk's single-utterance session exactly as before —
  // the wake ear opts in, and its caller owns restarting the session
  // when the browser ends it.
  const windowed = opts?.windowed === true;
  rec.continuous = opts?.continuous === true || windowed;
  rec.maxAlternatives = MIC_MAX_ALTERNATIVES;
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
  // THE WINDOW CLOCK (windowed mode only): starts at start(), pauses
  // whole while an answer plays (answerPlaying), and ends the session
  // when MIC_LISTEN_WINDOW_MS of the COMMANDER's time has run.
  let windowTimer: ReturnType<typeof setInterval> | null = null;
  let windowStartAt = 0;
  let pausedTotalMs = 0;
  let pauseBeganAt: number | null = null;
  const clearWindowClock = () => {
    if (windowTimer !== null) clearInterval(windowTimer);
    windowTimer = null;
  };
  const windowElapsedMs = (): number => {
    const now = Date.now();
    const paused = pausedTotalMs + (pauseBeganAt !== null ? now - pauseBeganAt : 0);
    return now - windowStartAt - paused;
  };
  let windowEnded = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearWindowClock();
    // A window that ran out reports through onWindowEnd — its own
    // honest line — not through the generic no-result path.
    if (!gotTranscript && !errorReported && !stoppedByHand && !windowEnded) opts?.onNoResult?.();
    onDone();
  };
  let stoppedByHand = false;
  const endWindow = () => {
    if (done) return;
    windowEnded = true;
    opts?.onWindowEnd?.();
    try {
      rec.stop();
    } catch {
      /* already stopped */
    }
    finish();
  };
  const armWindowClock = () => {
    if (!windowed) return;
    windowStartAt = Date.now();
    pausedTotalMs = 0;
    pauseBeganAt = null;
    clearWindowClock();
    windowTimer = setInterval(() => {
      if (done) return;
      const playing = opts?.answerPlaying?.() === true;
      if (playing && pauseBeganAt === null) pauseBeganAt = Date.now();
      if (!playing && pauseBeganAt !== null) {
        pausedTotalMs += Date.now() - pauseBeganAt;
        pauseBeganAt = null;
      }
      if (windowElapsedMs() >= (opts?.windowMs ?? MIC_LISTEN_WINDOW_MS)) endWindow();
    }, 200);
  };
  rec.onresult = (ev) => {
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal && r[0]?.transcript) {
        gotTranscript = true;
        // The engine's other guesses ride along (Job 1B): the
        // snapper scores them against the closed vocabulary.
        const alternatives: string[] = [];
        for (let k = 1; k < (r.length ?? 1); k++) {
          const alt = r[k]?.transcript;
          if (alt) alternatives.push(alt);
        }
        onTranscript(r[0].transcript, alternatives);
        if (windowed) continue; // a phrase landed — the window stays open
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
  rec.onend = () => {
    // A windowed session the BROWSER ends early (Chrome ends
    // continuous sessions on its own clock) is restarted inside the
    // same window — his 20 s is the game's promise, not Chrome's.
    // A dead clock or a spent window finishes honestly instead.
    if (windowed && !done && !stoppedByHand && windowTimer !== null && windowElapsedMs() < (opts?.windowMs ?? MIC_LISTEN_WINDOW_MS)) {
      try {
        rec.start();
        return;
      } catch {
        /* restart refused — fall through to the honest finish */
      }
    }
    finish();
  };
  return {
    start() {
      done = false;
      gotTranscript = false;
      errorReported = false;
      stoppedByHand = false;
      windowEnded = false;
      try {
        rec.start();
      } catch {
        finish();
        return;
      }
      armWindowClock();
    },
    stop() {
      stoppedByHand = true;
      clearWindowClock();
      try {
        rec.stop();
      } catch {
        /* not running */
      }
      finish();
    },
  };
}
