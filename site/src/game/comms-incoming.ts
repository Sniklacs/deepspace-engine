// comms-incoming.ts — THE COMMS BUTTON'S FLASH (owner 2026-11-11,
// AUDIO PRIORITY LAW: "The comms BUTTON also flashes on an incoming
// comms call ... same as the Battles button flashes for a battle").
//
// The flash is driven ONLY by real incoming signals that exist in the
// game today — each with its own honest acknowledgement path, so the
// flash dies when the player has actually answered the call, never on
// a timer and never by a fake local flag:
//
//   • POKES — another commander poked him (presence.ts's unseen
//     count, server truth). Acknowledged where pokes are answered:
//     the existing mark-seen verb zeroes the count and the flash
//     stops on its own.
//   • CHAT — unread chat on the counted surfaces (the chat store's
//     server-computed unread record: Personal / Rooms / Mail).
//     Acknowledged by reading: the chat store clears a surface's
//     count when he opens it.
//   • REINFORCEMENT CALLS — a Call for Reinforcements lands as a
//     marked message in the world chat feed (game/chat/
//     reinforce-call.ts). World chat carries no unread count by
//     design (chat-store: World is structurally 0), so the call's
//     acknowledgement is the player's own: opening the comms window
//     or the chat stamps the newest call's moment as seen (this
//     module's device record, like the window sizes). A call that
//     arrives later flashes again.
//
// NOT WIRED, honestly: a voice-room "call". The voice rooms carry no
// passive occupancy a client can read — a room's roster exists only
// once you stand in it (voice-store) — so there is no real signal to
// flash on. When the rooms grow one, it joins this list.
import { parseReinforceCall } from "./chat/reinforce-call";
import type { ChatMessage } from "./chat/chat-types";

export interface CommsIncoming {
  pokes: boolean;
  chat: boolean;
  call: boolean;
  /** any incoming signal standing — the button flashes */
  any: boolean;
}

/**
 * The newest reinforcement call in a feed that is NOT the player's
 * own, as an epoch-ms stamp (−1 when the feed holds none). The feed
 * is the chat store's world messages — the broadcast's public lane.
 */
export function latestReinforceCallAt(messages: readonly ChatMessage[], me: string | null): number {
  let latest = -1;
  for (const m of messages) {
    if (me !== null && m.accountId === me) continue;
    if (m.createdAt <= latest) continue;
    if (parseReinforceCall(m.body)) latest = m.createdAt;
  }
  return latest;
}

/** The flash predicate — pure over the three real signals. */
export function commsIncoming(input: {
  /** presence's unseen pokes (resolvePresence) */
  pokesUnseen: number;
  /** the chat store's unread total over the counted surfaces */
  chatUnreadTotal: number;
  /** latestReinforceCallAt over the world feed */
  latestCallAt: number;
  /** the device record: the newest call already acknowledged */
  callAckAt: number;
}): CommsIncoming {
  const pokes = input.pokesUnseen > 0;
  const chat = input.chatUnreadTotal > 0;
  const call = input.latestCallAt > input.callAckAt;
  return { pokes, chat, call, any: pokes || chat || call };
}

// ── the call acknowledgement record ─────────────────────────────────
// Device-local, like the window sizes: in-memory is the working
// truth, localStorage mirrors it so an acknowledged call stays
// acknowledged across reloads. Session-only fallbacks apply when
// storage is unavailable (private mode, tests).

const ACK_KEY = "unbound:comms-call-ack";
let ackMemory: number | null = null;

export function callAckAt(): number {
  if (ackMemory !== null) return ackMemory;
  try {
    if (typeof localStorage === "undefined") return 0;
    const raw = localStorage.getItem(ACK_KEY);
    const parsed = raw === null ? 0 : Number(raw);
    ackMemory = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    ackMemory = 0;
  }
  return ackMemory;
}

/** His word that the calls up to `at` have reached his eyes (he opened
 *  the comms window or the chat). Never moves backwards. */
export function ackReinforceCalls(at: number): void {
  if (!(at > callAckAt())) return;
  ackMemory = at;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(ACK_KEY, String(at));
  } catch {
    /* private mode — the in-memory ack still holds for the session */
  }
}

/** Test/utility: forget the acknowledgement record. */
export function resetCallAck(): void {
  ackMemory = null;
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem(ACK_KEY);
  } catch {
    /* ignore */
  }
}
