// voice-room.ts — VOICE COMMS: the room, the member, and the proof
// (owner 2026-11-08; built 2026-11-09, wave 2 — design in
// hidden_files/voice-comms-checkpoint-2026-11-09.md §0).
//
// This module is PURE: room keys, the roster merge, the verified-open
// read, and the wake-ear phrase judgement. The browser pieces (capture,
// analyser, peer connections) live in transport.ts / the client store;
// the server rules live in voice-server.ts. Everything the doctrine
// pins as a NUMBER is a named constant here.
//
// THE DOCTRINE, as this file keeps it:
//   · A formed group carries an open voice channel (D1): the alliance
//     room and the open rally's room. Party has no object in the game
//     yet — a named seam in `VoiceRoomKind`, not a fake room.
//   · Verified-open is a PROOF with three legs (D4): permission +
//     live track + real measured input, freshly re-proven. A stale
//     heartbeat reads NOT verified — presence is never assumed.
//   · The switch is the player's hand alone (D5): nothing in this
//     file — or anywhere in voice comms — mutes or unmutes anybody.
//     There is no verb for it.

/** The group shapes that carry a voice room today. "party" is the
 *  named seam: when a party/expedition-group record exists it joins
 *  this union and `voiceRoomKey` gains its case — nothing else moves. */
export type VoiceRoomKind = "alliance" | "rally";

export interface VoiceRoomRef {
  kind: VoiceRoomKind;
  /** allianceId or rallyId. */
  id: string;
  /** Display name (the alliance's or rally's own name). */
  name: string;
}

/** `voice:<kind>:<id>` — one flattened key, the chat-channel mould. */
export function voiceRoomKey(room: Pick<VoiceRoomRef, "kind" | "id">): string {
  return `voice:${room.kind}:${room.id}`;
}

/** The numbers the doctrine or the transport pin, named once. */
export const VOICE_CONFIG = {
  /** A heartbeat older than this is not presence (matches the store TTL). */
  presenceTtlMs: 9_000,
  /** The client heartbeats its proof at this beat while in a room. */
  heartbeatMs: 3_000,
  /** The sync poll beat while a room is joined / the surface is open. */
  syncMs: 2_000,
  /** Media connects to at most this many peers (presence/read cover all). */
  mediaCap: 8,
  /** Real input must have been measured within this window for the
   *  proof's third leg to stand. */
  verifyWindowMs: 2_500,
  /** RMS at/above this counts as real input (speech over a quiet room's
   *  floor), judged on the analyser's time-domain samples. */
  speechFloorRms: 0.02,
  /** Envelope payload cap (an SDP offer is a few KB; ICE lines are small). */
  maxSignalBytes: 65_536,
} as const;

/** One member's standing in a room, as the roster renders it. The
 *  `open` here is always the PROVEN read — see `verifiedOpen`. */
export interface VoiceMemberView {
  accountId: string;
  colonyName: string;
  /** Verified open: proven within the TTL by their own client. */
  open: boolean;
  /** Their capture track was live at the last beat. */
  trackLive: boolean;
  beatAt: number;
  /** Media standing toward this member (client-local; the server
   *  never sees it): absent = presence only. */
  media?: "connecting" | "live" | "unreachable" | "present";
}

export interface VoicePresenceLike {
  accountId: string;
  colonyName: string;
  open: boolean;
  trackLive: boolean;
  beatAt: number;
}

/**
 * The roster merge: presence rows → the room as it stands NOW. A row
 * past the TTL is dropped outright (the store sweeps it too — this is
 * the same rule judged client-side so a slow sweep can never make a
 * dead member look present). `open` survives only on a fresh row whose
 * own client proved it; anything else reads closed. Sorted by join
 * (first beat) so the roster doesn't reshuffle under the player's eye.
 */
export function voiceRoster(
  rows: readonly VoicePresenceLike[],
  now: number,
): VoiceMemberView[] {
  return rows
    .filter((r) => now - r.beatAt <= VOICE_CONFIG.presenceTtlMs)
    .map((r) => ({
      accountId: r.accountId,
      colonyName: r.colonyName,
      open: r.open === true,
      trackLive: r.trackLive === true,
      beatAt: r.beatAt,
    }))
    .sort((a, b) => a.beatAt - b.beatAt || (a.accountId < b.accountId ? -1 : 1));
}

/**
 * THE VERIFIED-OPEN PROOF (D4) — the three legs, judged on LOCAL facts
 * by the owner's own client:
 *   1. permission: the browser's standing grant;
 *   2. track: a live, unmuted capture track in hand;
 *   3. input: real measured audio above the speech floor within the
 *      verify window — a meter that moved on real input, not a flag.
 * All three, or the mic does not read open. This is the ONLY function
 * that decides the local proof; the heartbeat carries its verdict.
 */
export interface MicProofFacts {
  permission: "granted" | "denied" | "prompt" | "unknown";
  trackLive: boolean;
  trackMuted: boolean;
  /** Epoch ms of the last above-floor measurement (null = never). */
  lastInputAt: number | null;
  now: number;
}

export function verifiedOpen(f: MicProofFacts): boolean {
  if (f.permission !== "granted") return false;
  if (!f.trackLive || f.trackMuted) return false;
  if (f.lastInputAt === null) return false;
  return f.now - f.lastInputAt <= VOICE_CONFIG.verifyWindowMs;
}

/** Why the proof fails, for the surface's one plain line (D4: if it is
 *  not open, the game SAYS SO). Checked in the order a player fixes
 *  them: permission first, then the device, then "speak up". */
export type MicProofGap = "permission" | "no-track" | "silent";

export function micProofGap(f: MicProofFacts): MicProofGap | null {
  if (verifiedOpen(f)) return null;
  if (f.permission !== "granted") return "permission";
  if (!f.trackLive || f.trackMuted) return "no-track";
  return "silent";
}

// ── THE WAKE EAR (D6) ────────────────────────────────────────────────────
// The wake ear hears ONLY the two switches. A transcript is judged
// whole-line against the shipped catalogues' own phrase lists
// (comms.kw.open / comms.kw.close — the same words that open the hero
// comms channel), normalized with the battle parser's normalization.
// Anything else is discarded by the caller without leaving the device.

import { translate } from "../i18n/translate";
import { normalizeVoiceText } from "../war/voice-command";

export type WakeWord = "open" | "close";

function wakePhrases(lang: string, key: string): string[] {
  const raw = translate(lang, key);
  if (!raw || raw === key) return [];
  return raw
    .split("|")
    .map((p) => normalizeVoiceText(p))
    .filter((s) => s.length > 0);
}

/**
 * Judge one transcript. Returns the switch it names, or null. The
 * match is the WHOLE normalized line (open phrases first — "open
 * comms" must never judge as anything else): a sentence that merely
 * CONTAINS the words is conversation, not a switch, and the wake ear
 * lets it die on the device.
 */
export function wakeWordFor(lang: string, transcript: string): WakeWord | null {
  const line = normalizeVoiceText(transcript);
  if (!line) return null;
  if (wakePhrases(lang, "comms.kw.open").includes(line)) return "open";
  if (wakePhrases(lang, "comms.kw.close").includes(line)) return "close";
  return null;
}

/**
 * The meter's judgement: is this RMS a real input? One named floor so
 * the client meter, the proof and the tests all judge the same line.
 */
export function isRealInput(rms: number): boolean {
  return Number.isFinite(rms) && rms >= VOICE_CONFIG.speechFloorRms;
}
