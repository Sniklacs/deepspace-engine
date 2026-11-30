// capture.ts — LOCAL CAPTURE + THE LIVE METER (design §0 D4).
//
// The capture is the room's only microphone: one getUserMedia stream,
// one AnalyserNode, and a meter that measures REAL input. The proof
// (voice-room.ts `verifiedOpen`) reads this module's facts — the
// track's liveness and the last moment the meter crossed the speech
// floor — and nothing else anywhere claims "the mic is open".
//
// Track-state honesty: if the browser/OS mutes or ends the track
// (headset unplugged, another app takes the mic), `trackLive` drops
// and the proof drops with it within one heartbeat. The game then
// SAYS SO (the store raises the gap line; the officer speaks it once
// per drop). Nothing here ever restarts a track on its own — capture
// starts only from the player's switch (his tap or his wake word).
//
// Injectable seams throughout (the mic-access.ts pattern) so tests
// drive the whole lane with fakes — no real microphone in the harness.

import { isRealInput, type MicProofFacts } from "./voice-room";
import { micPermissionState, type MicPermissionState } from "../war/mic-access";

export interface CaptureTrackLike {
  readyState: string;
  muted: boolean;
  stop(): void;
  addEventListener?: (type: string, fn: () => void) => void;
  removeEventListener?: (type: string, fn: () => void) => void;
}

export interface CaptureStreamLike {
  getAudioTracks(): CaptureTrackLike[];
}

export interface AnalyserLike {
  fftSize: number;
  getFloatTimeDomainData(array: Float32Array): void;
}

export interface CaptureDeps {
  getUserMedia?: ((constraints: { audio: boolean }) => Promise<CaptureStreamLike>) | null;
  makeAnalyser?: ((stream: CaptureStreamLike) => AnalyserLike | null) | null;
  permission?: () => Promise<MicPermissionState>;
  now?: () => number;
}

export interface MicCapture {
  /** Start capture. False = no stream could be had (the caller shows
   *  the plain line; permission denials resolve through the same
   *  false with `facts().permission` saying why). */
  start(): Promise<boolean>;
  /** Stop capture and release the device. */
  stop(): void;
  /** The live MediaStream for the transport, or null. Typed loosely
   *  at this seam — transport.ts takes the platform shape. */
  stream(): MediaStream | null;
  /** Current RMS of the input (0 while stopped). */
  level(): number;
  /** The proof facts, judged fresh on every call. */
  facts(): MicProofFacts;
  /** True while a stream is held (regardless of proof). */
  running(): boolean;
}

function defaultGetUserMedia(): CaptureDeps["getUserMedia"] {
  if (typeof navigator === "undefined") return null;
  const md = (navigator as unknown as { mediaDevices?: { getUserMedia?: unknown } }).mediaDevices;
  return typeof md?.getUserMedia === "function"
    ? (md.getUserMedia.bind(md) as CaptureDeps["getUserMedia"])
    : null;
}

function defaultMakeAnalyser(stream: CaptureStreamLike): AnalyserLike | null {
  if (typeof window === "undefined") return null;
  const Ctor = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    const src = ctx.createMediaStreamSource(stream as unknown as MediaStream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    return analyser as unknown as AnalyserLike;
  } catch {
    return null;
  }
}

/**
 * RMS of float time-domain samples — the meter's one judgement,
 * shared by the capture and driven directly by the tests.
 */
export function rmsOf(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

export function createMicCapture(deps: CaptureDeps = {}): MicCapture {
  const gum = deps.getUserMedia === undefined ? defaultGetUserMedia() : deps.getUserMedia;
  const makeAnalyser = deps.makeAnalyser === undefined ? defaultMakeAnalyser : deps.makeAnalyser;
  const permission = deps.permission ?? (() => micPermissionState());
  const now = deps.now ?? (() => Date.now());

  let stream: CaptureStreamLike | null = null;
  let analyser: AnalyserLike | null = null;
  let samples: Float32Array | null = null;
  let lastInputAt: number | null = null;
  let lastRms = 0;
  let permCache: MicPermissionState = "unknown";
  let permAt = 0;

  const track = (): CaptureTrackLike | null => stream?.getAudioTracks()[0] ?? null;

  /** Sample the meter once: updates the RMS and, on real input, the
   *  proof's third leg. Called by the store's meter loop while open. */
  const sample = (): number => {
    if (!analyser || !samples) {
      lastRms = 0;
      return 0;
    }
    analyser.getFloatTimeDomainData(samples);
    lastRms = rmsOf(samples);
    if (isRealInput(lastRms)) lastInputAt = now();
    return lastRms;
  };

  return {
    async start() {
      if (stream) return true;
      if (!gum) return false;
      try {
        stream = await gum({ audio: true });
      } catch {
        stream = null;
        return false;
      }
      if (!track()) {
        stream = null;
        return false;
      }
      permCache = "granted";
      permAt = now();
      analyser = makeAnalyser ? makeAnalyser(stream) : null;
      samples = analyser ? new Float32Array(analyser.fftSize) : null;
      lastInputAt = null;
      lastRms = 0;
      return true;
    },
    stop() {
      if (stream) {
        for (const t of stream.getAudioTracks()) {
          try {
            t.stop();
          } catch {
            /* a track that won't stop is the browser's business */
          }
        }
      }
      stream = null;
      analyser = null;
      samples = null;
      lastRms = 0;
      lastInputAt = null;
    },
    stream() {
      return stream as unknown as MediaStream | null;
    },
    level() {
      return sample();
    },
    facts() {
      const t = track();
      // Permission is asked of the browser at most once per second —
      // the standing answer changes only on a settings flip, and the
      // proof must never block a render on a Permissions query.
      if (now() - permAt > 1_000) {
        permAt = now();
        void permission().then((p) => {
          permCache = p;
        });
      }
      return {
        permission: permCache,
        trackLive: !!t && t.readyState === "live",
        trackMuted: !!t && t.muted === true,
        lastInputAt,
        now: now(),
      };
    },
    running() {
      return stream !== null;
    },
  };
}
