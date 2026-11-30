// chat-store.ts — THE CLIENT'S CHAT STATE, and the ONE poll that feeds it.
//
// WHY A MODULE-LEVEL STORE AND NOT CONTEXT: the dock bar and the sheet are two
// different subtrees (one fixed above the nav, one inside a modal), and both must
// see the same open surface, the same feed and the same counts. A plain
// subscribe/getSnapshot pair with `useSyncExternalStore` gives both that, survives
// a re-render, and needs no provider in AppShell.
//
// THE POLLING RULE (chat-mail-spec §1 · D8) is the important part of this file:
//
//   • ONE call, `chatSyncFn`, on a ~5 s beat.
//   • It runs ONLY when the bar is on screen OR the sheet is open — a player
//     reading the Circuit does not pay for a chat poll — AND only while the
//     document is visible (`visibilitychange` pauses it; a backgrounded phone
//     stops talking to the server entirely).
//   • It NEVER rides the existing 4 s state poll. That poll is the game's clock;
//     chat is a different cadence, a different cost and a different failure mode.
//
// NOTHING HERE TOUCHES `dse.device.v1`. Chat's UI state (the open surface, the
// last surface opened) is chat state and lives here, in memory, for this session —
// the device record is gated by `i18n-verify` §7 and holds language and text size,
// not conversation state.
//
// HONEST LIMITS, stated here rather than discovered later:
//   • The unread counts are real (the server computes them from the tables), but
//     in A1 only the World surface is live — and World is never counted. So the
//     dock's chip reads 0 until A2 wires Personal, Rooms and Mail. The plumbing is
//     not stubbed; there is simply nothing counted to show yet.
//   • Translations are cached in memory by the translator itself: a reload loses
//     them. That is honest and accepted (chat-mail-spec §3.4) — nothing here
//     promises otherwise.

import {
  channelFeedFn,
  chatListsFn,
  chatSyncFn,
  closeThreadFn,
  createRoomFn,
  joinRoomFn,
  leaveRoomFn,
  markLetterReadFn,
  markReadFn,
  openThreadFn,
  sendChannelFn,
  sendLetterFn,
  sendWorldFn,
} from "./chat-api";
import { sound } from "../sound";
import { deviceSnapshot } from "../i18n/device";
import {
  openWindow,
  closeWindowsOfKind,
  isWindowOpen,
  subscribeWindows,
} from "../windows/window-store";
import {
  channelKind,
  CHAT_SURFACES,
  personalChannel,
  unreadChip,
  type ChatCovenant,
  type ChatMessage,
  type ChatRoomView,
  type ChatSurface,
  type ChatThreadView,
  type MailLetter,
} from "./chat-types";

export interface ChatState {
  /** the sheet is open */
  open: boolean;
  /** the surface the sheet is showing */
  surface: ChatSurface;
  /** the surface the bar names when nothing is unread */
  lastSurface: ChatSurface;
  /** the world feed, oldest first */
  messages: ChatMessage[];
  /** what is unread per surface (World and Covenant are structurally 0) */
  unread: Record<ChatSurface, number>;
  /** loading | ready | error — `error` never clears `messages` (stale-while-error) */
  phase: "idle" | "loading" | "ready" | "error";
  /** the catalogue key for the current failure, when there is one */
  errorKey: string | null;
  signedOut: boolean;
  sending: boolean;
  /** the signed-in account id — my own lines read "You" and sit at the logical end */
  me: string | null;
  // ── slice A2 ────────────────────────────────────────────────────────────
  /** my Covenant (alliance), or null when bandless — from the server's answer */
  covenant: ChatCovenant | null;
  /** the open non-world channel (`covenant:…` / `room:…` / `personal:…`), or null = the surface's list */
  activeChannel: string | null;
  /** the active channel's feed, oldest first */
  channelMessages: ChatMessage[];
  /** my personal threads, newest conversation first */
  threads: ChatThreadView[];
  /** the room directory */
  rooms: ChatRoomView[];
  /** letters addressed to me, oldest first (the panel renders newest first) */
  letters: MailLetter[];
  /** true once one lists answer has landed */
  listsLoaded: boolean;
}

const ZERO_UNREAD = (): Record<ChatSurface, number> =>
  Object.fromEntries(CHAT_SURFACES.map((s) => [s, 0])) as Record<ChatSurface, number>;

function initialState(): ChatState {
  return {
    open: false,
    surface: "world",
    lastSurface: "world",
    messages: [],
    unread: ZERO_UNREAD(),
    phase: "idle",
    errorKey: null,
    signedOut: false,
    sending: false,
    me: null,
    covenant: null,
    activeChannel: null,
    channelMessages: [],
    threads: [],
    rooms: [],
    letters: [],
    listsLoaded: false,
  };
}

/** The poll's beat. Slow enough to be cheap, fast enough to feel alive. */
export const CHAT_POLL_MS = 5_000;

let state: ChatState = initialState();
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

function set(patch: Partial<ChatState>): void {
  state = { ...state, ...patch };
  emit();
}

export function subscribeChat(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The live snapshot. Stable between changes (useSyncExternalStore requires it). */
export function chatSnapshot(): ChatState {
  return state;
}

/** What the server render sees: nothing is open, nothing is loaded, nobody is me. */
const SERVER_STATE: ChatState = initialState();
export function chatServerSnapshot(): ChatState {
  return SERVER_STATE;
}

/** The dock's chip, derived — never stored twice. */
export function chatChip(): { surface: ChatSurface | null; n: number } {
  return unreadChip(state.unread);
}

// ── identity + the poll's gate ──────────────────────────────────────────────
let token: string | null = null;
let dockVisible = false;
let docVisible = true;
let timer: ReturnType<typeof setInterval> | null = null;

/** Is the poll allowed to run at all right now? */
export function pollAllowed(): boolean {
  return !!token && (dockVisible || state.open) && docVisible;
}

function stopTimer(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function syncTimer(): void {
  if (pollAllowed()) {
    if (timer === null) {
      timer = setInterval(() => {
        void refreshChat();
      }, CHAT_POLL_MS);
    }
  } else {
    stopTimer();
  }
}

/**
 * Point the store at the signed-in account. Called by the shell when the session
 * resolves. A null token stops everything and empties the feed, so a signed-out
 * device keeps no conversation on screen.
 *
 * `me` is only a PLACEHOLDER for who I am: the account id the server compares is
 * not knowable on the client, so every sync answers with it (`ChatResult.me`) and
 * that answer wins. Until the first sync lands there is nothing on screen to
 * judge, so the placeholder can never mislabel a line.
 */
export function configureChat(nextToken: string | null, me: string | null): void {
  // Same account: nothing to re-point, but the poll's gates may have changed while
  // a screen was away (the dock unmounts on the Circuit page).
  if (nextToken === token) {
    syncTimer();
    return;
  }
  token = nextToken;
  if (!nextToken) {
    stopTimer();
    state = initialState();
    emit();
    return;
  }
  set({ me });
  syncTimer();
}

/** The dock tells the store whether the bar is on screen (the poll's first gate). */
export function setDockVisible(visible: boolean): void {
  dockVisible = visible;
  syncTimer();
}

/** `visibilitychange` — a backgrounded app stops polling (the poll's second gate). */
export function setDocumentVisible(visible: boolean): void {
  docVisible = visible;
  syncTimer();
  if (visible && pollAllowed()) void refreshChat();
}

let listening = false;
/** Register the page-visibility listener once, on the client only. */
export function watchChatVisibility(): void {
  if (listening || typeof document === "undefined") return;
  listening = true;
  setDocumentVisible(document.visibilityState !== "hidden");
  document.addEventListener("visibilitychange", () => {
    setDocumentVisible(document.visibilityState !== "hidden");
  });
}

// ── the window ──────────────────────────────────────────────────────────────
// Chat is a first-class window (owner 2026-10-01): the window manager owns
// open/minimized/focus, this store owns the data. The `open` flag stays in
// sync via the subscription below, so every existing reader (the poll gate,
// the chime rule, the dock) keeps working unchanged.
/** Open the chat window on a surface (default: the last one the player used). */
export function openChat(surface?: ChatSurface): void {
  watchChatVisibility();
  set({ ...(surface ? { surface, lastSurface: surface } : {}) });
  openWindow("chat", { titleKey: "windows.chatTitle", titleFallback: "Chat" });
  syncTimer();
  void refreshChat();
}

export function closeChat(): void {
  closeWindowsOfKind("chat");
  syncTimer();
}

// One source of truth: the window manager's registry drives `open`.
subscribeWindows(() => {
  const open = isWindowOpen("chat");
  if (open !== state.open) {
    set({ open });
    syncTimer();
  }
});

/** Switch tabs. The bar follows the player's last choice when nothing is unread.
 *  A channel view belongs to its surface — switching tabs returns to the list. */
export function setChatSurface(surface: ChatSurface): void {
  set({ surface, lastSurface: surface, activeChannel: null, channelMessages: [] });
  if (surface === "rooms" || surface === "personal" || surface === "mail") void refreshLists();
  if (surface === "covenant" && state.covenant) openChannel(state.covenant.channel);
}

// ── the poll ────────────────────────────────────────────────────────────────
/** True once one sync has landed: everything after that is a delta, not a baseline. */
let syncedOnce = false;

/**
 * One sync. A failure KEEPS the last-known messages on screen (stale-while-error):
 * clearing the list because the network blinked would destroy the only copy of the
 * conversation the player can see.
 */
export async function refreshChat(): Promise<void> {
  if (!token) return;
  if (state.phase === "idle") set({ phase: "loading" });
  try {
    const res = await chatSyncFn({ data: { token } });
    if (res.signedOut) {
      stopTimer();
      set({ signedOut: true, phase: "error", errorKey: "chat.loggedOut" });
      return;
    }
    if (!res.ok) {
      set({ phase: "error", errorKey: "chat.loadFailed" });
      return;
    }
    // The chime (owner 2026-10-01): a new line from someone else is worth a
    // sound, because a quiet world channel is a missed conversation. Never on
    // the first sync (the baseline is not an arrival), never for my own lines,
    // and never while I am already looking at the world surface.
    const incoming = res.messages ?? state.messages;
    const me = res.me ?? state.me;
    if (syncedOnce) {
      const seen = new Set(state.messages.map((m) => m.id));
      const fresh = incoming.some((m) => !seen.has(m.id) && m.accountId !== me);
      const watching = state.open && state.surface === "world";
      if (fresh && !watching && deviceSnapshot().chatChime) sound.chime();
    }
    syncedOnce = true;
    set({
      messages: incoming,
      unread: res.unread ?? state.unread,
      // The server's answer is the authority on who I am (see configureChat).
      me: res.me ?? state.me,
      phase: "ready",
      errorKey: null,
      signedOut: false,
      covenant: res.covenant !== undefined ? res.covenant : state.covenant,
    });
    // Slice A2: while the window is open, the open channel and the lists ride
    // the same beat — a room or a DM updates live, not on the next visit.
    if (state.open) {
      if (state.activeChannel) void refreshChannel();
      else if (state.surface === "covenant" && res.covenant) openChannel(res.covenant.channel);
      else if (state.surface === "rooms" || state.surface === "personal" || state.surface === "mail") void refreshLists();
    }
  } catch {
    set({ phase: "error", errorKey: "chat.loadFailed" });
  }
}

// ── sending ─────────────────────────────────────────────────────────────────
export interface SendOutcome {
  ok: boolean;
  /** a catalogue key the composer renders in the player's own language */
  errorKey?: string;
}

/**
 * Post one line to the world. On success the returned row is appended locally (the
 * server's copy is the truth, and it carries the server's `lang` stamp), on failure
 * the caller keeps the typed text — the player's words are never thrown away.
 */
export async function sendChatMessage(body: string, lang: string): Promise<SendOutcome> {
  if (!token) return { ok: false, errorKey: "chat.loggedOut" };
  set({ sending: true });
  try {
    const res = await sendWorldFn({ data: { token, body, lang } });
    if (res.signedOut) {
      set({ sending: false, signedOut: true });
      return { ok: false, errorKey: "chat.loggedOut" };
    }
    if (!res.ok || !res.message) {
      set({ sending: false });
      return { ok: false, errorKey: res.errorKey ?? "chat.sendFailed" };
    }
    set({ messages: [...state.messages, res.message], sending: false });
    return { ok: true };
  } catch {
    set({ sending: false });
    return { ok: false, errorKey: "chat.sendFailed" };
  }
}

// ── slice A2: channels, lists, letters ──────────────────────────────────────

/** Open a non-world channel: fetch its feed and clear its unread count. */
export function openChannel(channel: string): void {
  if (state.activeChannel === channel) {
    void refreshChannel();
    return;
  }
  set({ activeChannel: channel, channelMessages: [] });
  void refreshChannel();
  if (token) {
    void markReadFn({ data: { token, channel } })
      .then(() => void refreshChat())
      .catch(() => {});
  }
}

/** Back to the surface's list (rooms directory / thread list). */
export function closeChannelView(): void {
  set({ activeChannel: null, channelMessages: [] });
  void refreshLists();
}

/** One feed fetch for the open channel. A failure keeps the lines on screen. */
export async function refreshChannel(): Promise<void> {
  const channel = state.activeChannel;
  if (!token || !channel) return;
  try {
    const res = await channelFeedFn({ data: { token, channel } });
    if (res.ok && state.activeChannel === channel) {
      set({ channelMessages: res.messages ?? state.channelMessages });
    }
  } catch {
    /* stale-while-error: the last feed stays */
  }
}

/** The lists answer: threads, the room directory, my letters, my covenant. */
export async function refreshLists(): Promise<void> {
  if (!token) return;
  try {
    const res = await chatListsFn({ data: { token } });
    if (!res.ok) return;
    set({
      threads: res.threads ?? state.threads,
      rooms: res.rooms ?? state.rooms,
      letters: res.letters ?? state.letters,
      covenant: res.covenant !== undefined ? res.covenant : state.covenant,
      listsLoaded: true,
    });
  } catch {
    /* the last lists stay on screen */
  }
}

/** Post one line to the OPEN channel. Same contract as the world's send. */
export async function sendChannelChatMessage(body: string, lang: string): Promise<SendOutcome> {
  const channel = state.activeChannel;
  if (!token) return { ok: false, errorKey: "chat.loggedOut" };
  if (!channel) return { ok: false, errorKey: "chat.sendFailed" };
  set({ sending: true });
  try {
    const res = await sendChannelFn({ data: { token, channel, body, lang } });
    if (res.signedOut) {
      set({ sending: false, signedOut: true });
      return { ok: false, errorKey: "chat.loggedOut" };
    }
    if (!res.ok || !res.message) {
      set({ sending: false });
      return { ok: false, errorKey: res.errorKey ?? "chat.sendFailed" };
    }
    set({
      channelMessages: state.activeChannel === channel ? [...state.channelMessages, res.message] : state.channelMessages,
      sending: false,
    });
    return { ok: true };
  } catch {
    set({ sending: false });
    return { ok: false, errorKey: "chat.sendFailed" };
  }
}

/**
 * Post one line to MY Covenant (alliance) channel WITHOUT touching the
 * open view (owner 2026-11-11, Call for Reinforcements): the broadcast
 * must reach the alliance floor even while the player is looking at
 * another channel — or has chat closed entirely. The store already
 * knows my covenant from the sync answer; a bandless player gets an
 * honest no-covenant outcome, never a silent drop. When the covenant
 * channel IS the open one, the line joins its feed locally like any
 * other send.
 */
export async function postToCovenantChannel(body: string, lang: string): Promise<SendOutcome> {
  if (!token) return { ok: false, errorKey: "chat.loggedOut" };
  const channel = state.covenant?.channel;
  if (!channel) return { ok: false, errorKey: "chat.noCovenant" };
  try {
    const res = await sendChannelFn({ data: { token, channel, body, lang } });
    if (res.signedOut) {
      set({ signedOut: true });
      return { ok: false, errorKey: "chat.loggedOut" };
    }
    if (!res.ok || !res.message) return { ok: false, errorKey: res.errorKey ?? "chat.sendFailed" };
    if (state.activeChannel === channel) {
      set({ channelMessages: [...state.channelMessages, res.message] });
    }
    return { ok: true };
  } catch {
    return { ok: false, errorKey: "chat.sendFailed" };
  }
}

/** Open (or start) a personal thread with a colony, by exact name. */
export async function startThread(colonyName: string): Promise<SendOutcome> {
  if (!token) return { ok: false, errorKey: "chat.loggedOut" };
  try {
    const res = await openThreadFn({ data: { token, colonyName } });
    if (res.signedOut) return { ok: false, errorKey: "chat.loggedOut" };
    if (!res.ok || !res.channel) return { ok: false, errorKey: res.errorKey ?? "chat.noSuchColony" };
    set({ surface: "personal", lastSurface: "personal" });
    await refreshLists();
    openChannel(res.channel);
    return { ok: true };
  } catch {
    return { ok: false, errorKey: "chat.sendFailed" };
  }
}

/** Close the personal thread behind the open channel (either side may). */
export async function closeActiveThread(): Promise<void> {
  const channel = state.activeChannel;
  if (!token || !channel || channelKind(channel) !== "personal") return;
  const threadId = channel.slice(personalChannel("").length);
  try {
    await closeThreadFn({ data: { token, threadId } });
  } catch {
    /* the list refresh below shows the truth either way */
  }
  await refreshLists();
  void refreshChannel();
}

/** Create a room and step inside it. */
export async function createChatRoom(name: string): Promise<SendOutcome> {
  if (!token) return { ok: false, errorKey: "chat.loggedOut" };
  try {
    const res = await createRoomFn({ data: { token, name } });
    if (res.signedOut) return { ok: false, errorKey: "chat.loggedOut" };
    if (!res.ok || !res.channel) return { ok: false, errorKey: res.errorKey ?? "chat.roomName" };
    set({ surface: "rooms", lastSurface: "rooms" });
    await refreshLists();
    openChannel(res.channel);
    return { ok: true };
  } catch {
    return { ok: false, errorKey: "chat.sendFailed" };
  }
}

/** Join a room from the directory, then open it. */
export async function joinChatRoom(roomId: string, channel: string): Promise<SendOutcome> {
  if (!token) return { ok: false, errorKey: "chat.loggedOut" };
  try {
    const res = await joinRoomFn({ data: { token, roomId } });
    if (!res.ok) return { ok: false, errorKey: res.errorKey ?? "chat.noSuchRoom" };
    await refreshLists();
    openChannel(channel);
    return { ok: true };
  } catch {
    return { ok: false, errorKey: "chat.sendFailed" };
  }
}

/** Leave a room; if I am standing in it, step back to the directory. */
export async function leaveChatRoom(roomId: string): Promise<void> {
  if (!token) return;
  try {
    await leaveRoomFn({ data: { token, roomId } });
  } catch {
    /* the refresh shows the truth */
  }
  if (state.activeChannel === `room:${roomId}`) set({ activeChannel: null, channelMessages: [] });
  await refreshLists();
}

/** Write a letter to a colony, by exact name. */
export async function sendChatLetter(colonyName: string, subject: string, body: string, lang: string): Promise<SendOutcome> {
  if (!token) return { ok: false, errorKey: "chat.loggedOut" };
  try {
    const res = await sendLetterFn({ data: { token, colonyName, subject, body, lang } });
    if (res.signedOut) return { ok: false, errorKey: "chat.loggedOut" };
    if (!res.ok) return { ok: false, errorKey: res.errorKey ?? "chat.sendFailed" };
    return { ok: true };
  } catch {
    return { ok: false, errorKey: "chat.sendFailed" };
  }
}

/** Open a letter: stamp it read on the server and in the local list at once. */
export async function readChatLetter(letterId: string): Promise<void> {
  // Optimistic local stamp: the badge clears the moment the letter opens.
  set({
    letters: state.letters.map((l) => (l.id === letterId && l.readAt === null ? { ...l, readAt: Date.now() } : l)),
  });
  if (!token) return;
  try {
    await markLetterReadFn({ data: { token, letterId } });
    void refreshChat();
  } catch {
    /* the next lists refresh shows the truth */
  }
}
