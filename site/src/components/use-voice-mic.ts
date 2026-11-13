// use-voice-mic.ts — the ONE push-to-talk lane behind both mic buttons
// (the battle VoiceConsole and the floating Comms window), owner
// 2026-10-24.
//
// Before this hook the two surfaces each wired the recognizer by hand
// and shared the same silent failure: press 🎙, the browser says no (or
// was never properly asked), and nothing explains anything. Now the
// press runs the permission story in game/war/mic-access.ts:
//
//   1. permission already granted → the recognizer starts at once;
//   2. not yet granted → the press itself asks (getUserMedia on the
//      player's own gesture — the browser's real prompt), then starts;
//   3. denied → the note says so in one line: type instead, or allow
//      the mic in the browser's site settings and press 🎙 again —
//      the button IS the door back, and it never leaves the surface;
//   4. no speech recognition on this device at all → the note points
//      at the typed lane, which is always there (Fallback Always
//      Allowed, Button Is Always There).
//
// Push-to-talk law holds: the mic is never left open — the recognizer
// ends on the first final transcript, on any error, or on a second
// press, and unmounting the surface stops it cold.
//
// Nov 13 2026 (the answering net) — three owner rulings land here:
//   · THE WINDOW: a press opens the ruled 20-second listening window
//     (MIC_LISTEN_WINDOW_MS) instead of the browser's ~5 s mercy.
//     Phrases dispatch as they land; a second press ends the
//     transmission at once; the window closing with nothing heard
//     says so in its own line ("window-done").
//   · BARGE-IN + ANSWER TIME NEVER CHARGED: keying the mic cancels a
//     playing net answer instantly (cancelSpokenAnswers), and while
//     an answer plays the window clock PAUSES (answerPlaying) — his
//     time is his.
//   · SNAPPING: the transcript AND its alternatives reach the surface
//     through onHeard, so the surface can snap the raw engine output
//     to the closed vocabulary before the router judges it. Surfaces
//     that pass only onTranscript keep the plain best-guess line.

import { useEffect, useRef, useState } from "react";
import {
  browserSpeechCtor,
  createVoiceRecognizer,
  type VoiceRecognizer,
} from "../game/war/voice-recognizer";
import { micPermissionState, requestMicAccess } from "../game/war/mic-access";
import { claimCommsDuck } from "../game/audio/comms-duck";
import { cancelSpokenAnswers, netAnswerSpeaking } from "./comms-host";

/** Which one-line explanation the surface owes the player, if any.
 *  Every recognizer death gets its OWN line (Nov 10 2026): a denial is
 *  not a network failure is not an empty listen, and none of them may
 *  collapse into a generic failure — or worse, into silence. */
export type MicNote =
  | "none"
  | "unavailable"
  | "denied"
  | "error"
  | "network"
  | "no-speech"
  | "no-device"
  | "window-done";

export function useVoiceMic(
  lang: string,
  onTranscript: (text: string) => void,
  onKeySound?: () => void,
  opts?: {
    /** The full heard event: best transcript + the engine's other
     *  guesses. When given, it replaces onTranscript for spoken lines
     *  (the snap seam); onTranscript still serves surfaces that never
     *  opt in. */
    onHeard?: (text: string, alternatives: string[]) => void;
  },
) {
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState<MicNote>("none");
  const recRef = useRef<VoiceRecognizer | null>(null);
  const askingRef = useRef(false);
  const heardRef = useRef(opts?.onHeard);
  heardRef.current = opts?.onHeard;
  const available = browserSpeechCtor() !== null;

  // Never leave a mic open past the surface (push-to-talk law).
  useEffect(() => {
    return () => {
      recRef.current?.stop();
      recRef.current = null;
    };
  }, []);

  // THE AUDIO PRIORITY LAW (owner 2026-11-11): while this mic is
  // listening — on any surface riding this one hook, which is every
  // mic surface — music and battle SFX duck under the player's voice
  // (game/audio/comms-duck.ts). The claim follows the listening state:
  // key the mic, the mix steps aside; recognition ends, it returns.
  useEffect(() => {
    if (!listening) return;
    const release = claimCommsDuck();
    return release;
  }, [listening]);

  const toggle = async () => {
    if (!available) {
      // The button explains itself in one line and points at the typed lane.
      onKeySound?.();
      setNote("unavailable");
      return;
    }
    if (listening) {
      recRef.current?.stop();
      recRef.current = null;
      setListening(false);
      return;
    }
    if (askingRef.current) return; // a press mid-ask is not a second ask
    askingRef.current = true;
    setNote("none");
    // BARGE-IN (owner, Nov 13 2026): keying the mic cuts a playing
    // net answer off instantly — his transmission outranks playback.
    cancelSpokenAnswers();
    try {
      // The ask, on the player's own gesture (owner 2026-10-24): until
      // the browser has granted the mic, pressing talk IS the request.
      if ((await micPermissionState()) !== "granted") {
        const access = await requestMicAccess();
        if (access === "denied") {
          setNote("denied");
          return;
        }
        // "unavailable" (no getUserMedia seam) falls through: the
        // recognizer's own start makes the browser's ask where it can.
      }
      const rec = createVoiceRecognizer(
        lang,
        (transcript, alternatives) => {
          // A spoken line is just a typed line with a different pen.
          // The full heard event (transcript + alternatives) goes to
          // surfaces that snap; the plain line serves the rest.
          if (heardRef.current) heardRef.current(transcript, alternatives ?? []);
          else onTranscript(transcript);
        },
        () => {
          recRef.current = null;
          setListening(false);
        },
        undefined,
        (kind) => {
          // Each death speaks its own name: denied (site settings),
          // network (recognition is a network service), no-speech
          // (the mic heard nothing), no-device (no mic reached).
          setNote(
            kind === "denied"
              ? "denied"
              : kind === "network"
                ? "network"
                : kind === "no-speech"
                  ? "no-speech"
                  : kind === "no-device"
                    ? "no-device"
                    : "error",
          );
        },
        {
          // THE WINDOW (Nov 13 2026): the ruled 20 s, pausing while a
          // net answer plays — answer time is never charged.
          windowed: true,
          answerPlaying: () => netAnswerSpeaking(),
          onWindowEnd: () => setNote("window-done"),
          // A session that ends with NO transcript and no error (the
          // silent blink, off-window paths) is owed the no-speech
          // line, not silence.
          onNoResult: () => setNote("no-speech"),
        },
      );
      if (!rec) {
        setNote("unavailable");
        return;
      }
      recRef.current = rec;
      onKeySound?.(); // beep on key-up — the mic is live (mute-governed)
      setListening(true);
      rec.start();
    } finally {
      askingRef.current = false;
    }
  };

  return { listening, note, available, toggle };
}
