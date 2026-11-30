// voice-server.ts — THE RULES OF VOICE COMMS, server-side, with no
// React and no HTTP (the chat-server.ts posture: api.ts wires zod
// validators to these functions, and the headless harness exercises
// the REAL rules).
//
// It owns exactly four things:
//   1 · THE ROOM (D1) — which voice rooms a player may stand in,
//       resolved from THEIR OWN saves: their alliance (the covenantFor
//       pattern) and the open/launched rallies they take part in
//       (caller or pledger). Nobody enumerates another player's rooms.
//   2 · MEMBERSHIP IS THE GATE — a heartbeat, a roster read or a
//       signal for a room the caller does not belong to is refused
//       exactly like a room that does not exist (chat's canSeeChannel
//       law). Alliance membership is colonyId === gameId against the
//       roster, the identity the alliance system itself uses.
//   3 · PRESENCE IS A HEARTBEAT — beat writes the caller's OWN row
//       (their client-computed proof verdict + track flag); sync
//       returns the room's live rows, stale ones swept by the store.
//       Nothing here is history: no log, no last-seen, no receipt.
//   4 · SIGNALING IS A MAILBOX — offer/answer/ice envelopes addressed
//       to ONE fellow member, taken (deleted) on delivery. Payloads
//       are opaque and size-capped; the server never parses SDP.
//
// THE SWITCH IS HIS HAND ALONE: there is deliberately NO verb here —
// and none in the API — that changes another member's mic state, or
// records a "muted by" anyone. A member's `open` is only ever their
// own client's proof, carried on their own heartbeat.

import { accountForToken } from "../auth";
import type { AccountSaves } from "../store";
import {
  appendVoiceSignal,
  beatVoicePresence,
  clearVoicePresence,
  loadAccountSaves,
  loadVoicePresence,
  takeVoiceSignals,
  type VoicePresenceRow,
  type VoiceSignalRow,
} from "../store";
import { colonyNameIn } from "../chat/chat-server";
import { noteFirst } from "../firsts";
import { saveAccountSaves } from "../store";
import type { GameState } from "../types";
import { VOICE_CONFIG, voiceRoomKey, voiceRoster, type VoiceMemberView, type VoiceRoomRef } from "./voice-room";

const SIGNED_OUT = { ok: false, signedOut: true, error: "Not signed in.", errorKey: "chat.loggedOut" } as const;

/** A signal envelope as the sync answer carries it. */
export interface VoiceSignalView {
  id: string;
  fromAccount: string;
  kind: "offer" | "answer" | "ice";
  payload: string;
}

export interface VoiceResult {
  ok: boolean;
  signedOut?: boolean;
  error?: string;
  errorKey?: string;
  /** The signed-in account id, as the SERVER resolved it (chat's rule:
   *  the client cannot derive it from the token, and needs it to know
   *  which roster row is "you"). */
  me?: string;
  stamp?: number;
  /** The rooms the caller may stand in (their own groups only). */
  rooms?: VoiceRoomRef[];
  /** The joined room's key, when the answer carries one. */
  roomKey?: string;
  /** The joined room's live roster (proof reads included). */
  members?: VoiceMemberView[];
  /** Signaling envelopes delivered by this sync (consumed on delivery). */
  signals?: VoiceSignalView[];
}

/** One game of the account's, active first — the covenantFor order. */
function gamesInOrder(saves: AccountSaves): GameState[] {
  const ids = Object.keys(saves.games);
  const ordered =
    saves.activeGameId && saves.games[saves.activeGameId]
      ? [saves.activeGameId, ...ids.filter((g) => g !== saves.activeGameId)]
      : ids;
  return ordered.map((gid) => saves.games[gid]).filter(Boolean) as GameState[];
}

/**
 * The rooms an account may stand in, from its own saves alone:
 * its alliance's room, and one room per open/launched rally it calls
 * or has pledged to. First game (active first) that proves a shape
 * wins it — an alliance found in any of the account's games is proof,
 * exactly as chat's covenantFor judges it.
 */
export async function voiceRoomsFor(accountId: string): Promise<VoiceRoomRef[]> {
  const saves = await loadAccountSaves(accountId);
  if (!saves) return [];
  const rooms: VoiceRoomRef[] = [];
  const seen = new Set<string>();
  for (const game of gamesInOrder(saves)) {
    const colonyId = game.gameId ?? "";
    if (!colonyId) continue;
    for (const alliance of Object.values(game.alliances ?? {})) {
      if (!alliance.members.some((m) => m.colonyId === colonyId)) continue;
      const key = `alliance:${alliance.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        rooms.push({ kind: "alliance", id: alliance.id, name: alliance.name });
      }
    }
    const rallies = (game as unknown as { rallies?: Record<string, {
      id: string; name: string; state: string; callerId: string;
      pledges?: Array<{ colonyId: string }>;
    }> }).rallies ?? {};
    for (const rally of Object.values(rallies)) {
      if (rally.state !== "open" && rally.state !== "launched") continue;
      const mine =
        rally.callerId === colonyId || (rally.pledges ?? []).some((p) => p.colonyId === colonyId);
      if (!mine) continue;
      const key = `rally:${rally.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        rooms.push({ kind: "rally", id: rally.id, name: rally.name });
      }
    }
  }
  return rooms;
}

/** May this account stand in this room? The gate every verb passes. */
async function roomFor(accountId: string, roomKeyWanted: string): Promise<VoiceRoomRef | null> {
  const rooms = await voiceRoomsFor(accountId);
  return rooms.find((r) => voiceRoomKey(r) === roomKeyWanted) ?? null;
}

// ── the doors ────────────────────────────────────────────────────────────

/** The room list: the caller's own groups, and nothing else's. */
export async function voiceRooms(input: { token: string }): Promise<VoiceResult> {
  const accountId = await accountForToken(input.token);
  if (!accountId) return { ...SIGNED_OUT };
  return { ok: true, me: accountId, stamp: Date.now(), rooms: await voiceRoomsFor(accountId) };
}

/**
 * One sync round for a joined room:
 *   1. the caller's heartbeat lands FIRST (their proof verdict from
 *      their own client — the server stores it, never judges it);
 *   2. the roster reads back, stale rows swept;
 *   3. the caller's signaling envelopes are delivered and consumed.
 * A room the caller does not belong to answers like one that does not
 * exist — and the heartbeat is refused with it (no ghost rows for
 * rooms you cannot stand in).
 */
export async function voiceSync(input: {
  token: string;
  roomKey: string;
  open: boolean;
  trackLive: boolean;
}): Promise<VoiceResult> {
  const accountId = await accountForToken(input.token);
  if (!accountId) return { ...SIGNED_OUT };
  const room = await roomFor(accountId, input.roomKey);
  if (!room) return { ok: false, error: "No such room.", errorKey: "vchat.roomNone" };
  const now = Date.now();
  const saves = await loadAccountSaves(accountId);
  const name = (saves && colonyNameIn(saves)) || accountId;
  // FIRSTS (Nov 9 2026): this sync standing the caller in a room is
  // the join's proof — the first comms ever opened pays its first,
  // once, on the active colony's book (the stamp rides its own save,
  // best-effort beside the heartbeat: a lost save never eats a beat).
  if (saves?.activeGameId && saves.games[saves.activeGameId]) {
    const active = saves.games[saves.activeGameId];
    if (noteFirst(active, "comms-opened", 1, now) > 0) {
      try {
        await saveAccountSaves(accountId, saves);
      } catch {
        /* the heartbeat stands regardless */
      }
    }
  }
  const row: VoicePresenceRow = {
    roomKey: input.roomKey,
    accountId,
    colonyName: name,
    open: input.open === true,
    trackLive: input.trackLive === true,
    beatAt: now,
  };
  await beatVoicePresence(row);
  const rows = await loadVoicePresence(input.roomKey, now);
  const signals = await takeVoiceSignals(input.roomKey, accountId);
  return {
    ok: true,
    me: accountId,
    stamp: now,
    roomKey: input.roomKey,
    members: voiceRoster(rows, now),
    signals: signals.map((s) => ({ id: s.id, fromAccount: s.fromAccount, kind: s.kind, payload: s.payload })),
  };
}

/** Leaving removes the heartbeat at once — the roster forgets you now,
 *  not at the TTL. A non-member leaving is a no-op that answers ok:
 *  there was nothing of theirs to remove. */
export async function voiceLeave(input: { token: string; roomKey: string }): Promise<VoiceResult> {
  const accountId = await accountForToken(input.token);
  if (!accountId) return { ...SIGNED_OUT };
  await clearVoicePresence(input.roomKey, accountId);
  return { ok: true, me: accountId, stamp: Date.now() };
}

/**
 * Post one signaling envelope to one fellow member. Both parties must
 * stand in the room (sender by membership, addressee by a live
 * heartbeat — a signal to someone who isn't there is refused, not
 * queued for a ghost). Payloads are opaque, capped, and kind-checked.
 */
export async function voiceSignal(input: {
  token: string;
  roomKey: string;
  toAccount: string;
  kind: string;
  payload: string;
}): Promise<VoiceResult> {
  const accountId = await accountForToken(input.token);
  if (!accountId) return { ...SIGNED_OUT };
  const room = await roomFor(accountId, input.roomKey);
  if (!room) return { ok: false, error: "No such room.", errorKey: "vchat.roomNone" };
  if (input.kind !== "offer" && input.kind !== "answer" && input.kind !== "ice") {
    return { ok: false, error: "Unknown signal kind.", errorKey: "vchat.roomNone" };
  }
  if (typeof input.payload !== "string" || input.payload.length === 0 || input.payload.length > VOICE_CONFIG.maxSignalBytes) {
    return { ok: false, error: "Signal payload out of bounds.", errorKey: "vchat.roomNone" };
  }
  if (input.toAccount === accountId) {
    return { ok: false, error: "A signal to oneself is not a signal.", errorKey: "vchat.roomNone" };
  }
  const now = Date.now();
  const rows = await loadVoicePresence(input.roomKey, now);
  const live = voiceRoster(rows, now);
  if (!live.some((m) => m.accountId === input.toAccount)) {
    return { ok: false, error: "That member is not in the room.", errorKey: "vchat.roomNone" };
  }
  const row: VoiceSignalRow = {
    id: `vs-${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    roomKey: input.roomKey,
    fromAccount: accountId,
    toAccount: input.toAccount,
    kind: input.kind,
    payload: input.payload,
    createdAt: now,
  };
  await appendVoiceSignal(row);
  return { ok: true, me: accountId, stamp: now };
}
