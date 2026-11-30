// comms-store.ts — THE COMMS CHANNEL, as session state (owner 2026-10-22).
//
// The channel is a conversation window, not a screen: it opens
// (button tap, or the spoken phrase "open comms"), stays open for
// COMMS_CONFIG.windowMs — the owner's ten seconds — from the LAST
// exchange, and closes when the window lapses or the button is tapped
// again. Every handled exchange refreshes the window, so a
// conversation in flow is never cut mid-sentence. When the channel
// closes, any standing readback DIES with it: a priced order that
// never got its Go word inside the window executes nothing and spends
// nothing (the Go Protocol's backstop).
//
// Session-local by design — like the battle scene's UI store, this
// rides no GameState field and persists nothing. The auto-close timer
// is the authority on the window; the countdown the button shows is
// derived from the same `closesAt`.

import { COMMS_CONFIG, type CommsPending } from "./comms";

export interface CommsChannelLine {
  id: number;
  /** Who speaks the line (a hero's name), or null for the channel. */
  speaker: string | null;
  /** The line, already rendered in the player's language. */
  text: string;
  /** false = a fail-closed mark (never spoken, amber in the rail). */
  heard: boolean;
  at: number;
}

export interface CommsChannelState {
  open: boolean;
  /** Epoch ms at which the window lapses (null while closed). */
  closesAt: number | null;
  /** The standing readback / offer / tier question, if any. */
  pending: CommsPending | null;
  /** The channel transcript, newest first, capped. */
  lines: CommsChannelLine[];
}

const INITIAL: CommsChannelState = { open: false, closesAt: null, pending: null, lines: [] };

let state: CommsChannelState = INITIAL;
let lineSeq = 0;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let windowMs: number = COMMS_CONFIG.windowMs;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken listener must never stop the channel */
    }
  }
}

function set(patch: Partial<CommsChannelState>): void {
  state = { ...state, ...patch };
  emit();
}

export function subscribeComms(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The live snapshot. Stable between changes (useSyncExternalStore). */
export function commsChannelSnapshot(): CommsChannelState {
  return state;
}

/** What the server render sees: a closed, empty channel. */
export function commsChannelServerSnapshot(): CommsChannelState {
  return INITIAL;
}

function armCloseTimer(): void {
  if (closeTimer !== null) clearTimeout(closeTimer);
  closeTimer = null;
  if (!state.open || state.closesAt === null) return;
  const delay = Math.max(0, state.closesAt - Date.now());
  closeTimer = setTimeout(() => {
    closeTimer = null;
    // The window lapsed. The channel closes and the standing
    // readback dies with it — nothing executes, nothing spends.
    set({ open: false, closesAt: null, pending: null });
  }, delay);
}

/** Open the channel and start the window. `winMs` exists as a test
 *  seam (driven probes and unit tests run a short window); production
 *  callers never pass it — the owner's ten seconds is the default. */
export function openCommsChannel(now = Date.now(), winMs: number = COMMS_CONFIG.windowMs): void {
  windowMs = winMs;
  set({ open: true, closesAt: now + winMs });
  armCloseTimer();
}

/** Refresh the window from an exchange (any handled line while open). */
export function touchCommsChannel(now = Date.now()): void {
  if (!state.open) return;
  set({ closesAt: now + windowMs });
  armCloseTimer();
}

export function closeCommsChannel(): void {
  if (closeTimer !== null) clearTimeout(closeTimer);
  closeTimer = null;
  if (!state.open && state.pending === null) return;
  set({ open: false, closesAt: null, pending: null });
}

export function setCommsPending(pending: CommsPending | null): void {
  if (state.pending === pending) return;
  set({ pending });
}

/** One line into the channel transcript. */
export function pushCommsLine(speaker: string | null, text: string, heard: boolean, now = Date.now()): void {
  lineSeq += 1;
  const line: CommsChannelLine = { id: lineSeq, speaker, text, heard, at: now };
  set({ lines: [line, ...state.lines].slice(0, COMMS_CONFIG.maxLines) });
}

/** Whole seconds left in the window (0 while closed) — the countdown
 *  the comms button shows, honestly derived from closesAt. */
export function commsSecondsLeft(s: CommsChannelState, now = Date.now()): number {
  if (!s.open || s.closesAt === null) return 0;
  return Math.max(0, Math.ceil((s.closesAt - now) / 1000));
}

/** Test seam: reset the channel to its initial state. */
export function resetCommsChannel(): void {
  if (closeTimer !== null) clearTimeout(closeTimer);
  closeTimer = null;
  windowMs = COMMS_CONFIG.windowMs;
  state = INITIAL;
  emit();
}
