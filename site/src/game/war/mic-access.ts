// mic-access.ts — THE MICROPHONE ASK for the voice lanes (owner
// 2026-10-24: "I need microphone permissions — and I haven't seen any
// yet").
//
// The bug this fixes: nothing in the game ever asked. The voice lanes
// called SpeechRecognition.start() and swallowed its errors whole — a
// permission denial looked exactly like any other end of session, so a
// player whose browser had said no (or never been asked properly) got a
// silent blink and no explanation, forever.
//
// THE ASK, AT THE RIGHT MOMENT: the first push-to-talk press on a device
// whose mic permission is not yet granted runs the browser's real mic
// request (getUserMedia audio, tracks stopped the instant it answers).
// That call IS the permission prompt — it belongs to the player's own
// gesture, never to page load. Once granted, later presses go straight
// to the recognizer (the Permissions API says so). A denial is reported
// as a denial, in a line that points at the typed lane and at the
// browser's site settings — the mic button stays, and pressing it again
// after fixing the settings is the way back (Fallback Always Allowed).
//
// The browser seams are injectable so tests drive the whole flow with
// fakes — no real microphone in the harness.

/** What the explicit ask came back with. */
export type MicAccess = "granted" | "denied" | "unavailable";

/** The browser's standing answer, before anyone asks. */
export type MicPermissionState = "granted" | "denied" | "prompt" | "unknown";

/** Why a recognizer session died — the kinds the UI explains differently. */
export type MicErrorKind = "denied" | "no-device" | "network" | "no-speech" | "other";

interface MicTrackLike {
  stop(): void;
}
interface MicStreamLike {
  getTracks(): MicTrackLike[];
}
interface PermissionsLike {
  query(desc: { name: string }): Promise<{ state: string }>;
}
interface MediaDevicesLike {
  getUserMedia(constraints: { audio: boolean }): Promise<MicStreamLike>;
}

export interface MicDeps {
  permissions?: PermissionsLike | null;
  mediaDevices?: MediaDevicesLike | null;
}

function defaultDeps(): MicDeps {
  if (typeof navigator === "undefined") return { permissions: null, mediaDevices: null };
  const nav = navigator as unknown as {
    permissions?: PermissionsLike;
    mediaDevices?: MediaDevicesLike;
  };
  return {
    permissions: nav.permissions ?? null,
    mediaDevices: nav.mediaDevices ?? null,
  };
}

/**
 * The standing permission, without asking. "unknown" wherever the
 * Permissions API can't say (older Safari) — callers treat it like
 * "prompt": try the ask and let its result speak.
 */
export async function micPermissionState(deps: MicDeps = defaultDeps()): Promise<MicPermissionState> {
  const perms = deps.permissions;
  if (!perms) return "unknown";
  try {
    const status = await perms.query({ name: "microphone" });
    if (status.state === "granted" || status.state === "denied" || status.state === "prompt") {
      return status.state;
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * The ask itself. Resolves "granted" only when the browser handed over a
 * live stream (stopped immediately — this call exists to ask, not to
 * listen; the recognizer does the listening). A refusal is "denied";
 * no API, no device, or any other failure is "unavailable" — the UI
 * explains the two differently on purpose.
 */
export async function requestMicAccess(deps: MicDeps = defaultDeps()): Promise<MicAccess> {
  const md = deps.mediaDevices;
  if (!md || typeof md.getUserMedia !== "function") return "unavailable";
  try {
    const stream = await md.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        /* a track that won't stop is the browser's business, not a failure */
      }
    }
    return "granted";
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    if (name === "NotAllowedError" || name === "SecurityError") return "denied";
    return "unavailable";
  }
}

/**
 * SpeechRecognition's error strings, mapped to the kinds the UI explains.
 * "aborted" is deliberately NOT in this map's output: it is what a manual
 * stop sounds like, and the recognizer factory suppresses it before it
 * ever reaches here.
 */
export function micErrorKind(error?: string): MicErrorKind {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "denied";
    case "audio-capture":
      return "no-device";
    case "network":
      return "network";
    case "no-speech":
      // The session ran and heard nothing at all — a different fact
      // from a failure, and the player is owed the difference
      // (owner's device, Nov 10 2026: three silent attempts).
      return "no-speech";
    default:
      return "other";
  }
}
