// voice-store.ts — VOICE COMMS as session state: the room a player
// stands in, their switch, their proof, the roster, the peers.
//
// Session-local like comms-store.ts: no GameState field, nothing
// persisted except the switch's standing position (the device record —
// HIS hand alone, see device.ts `voiceMicOpen`).
//
// ── THE SWITCH DISCIPLINE (owner 2026-11-08, the doctrine's core) ──
// The mic state in this store changes ONLY from:
//   1. `setSwitch(true/false)` — called by the surface's toggle (his
//      tap) and by the wake ear on HIS OWN VOICE ("open comms" /
//      "close comms"). Nothing else in the game calls it. Joining a
//      room does NOT call it: on stand-up the store READS the device
//      record's standing position and honours it — that position was
//      his last act, not the game's assumption.
//   2. `leaveRoom()` / unmount — capture stops because he LEFT. That
//      is not a mute: rejoining restores the standing position.
// There is no auto-mute, no auto-unmute, no remote mute, no timer
// that touches the switch. If the proof drops (track died, permission
// revoked), SENDING stops — the stream detaches — but the switch
// position stands exactly where he left it, and the surface says why.
//
// ── THE LOOPS ──
// While joined: a 250 ms meter tick (level + proof), a heartbeat at
// VOICE_CONFIG.heartbeatMs carrying the proof verdict inside the sync,
// and the sync poll at VOICE_CONFIG.syncMs. All stop on leave/unmount
// or when the tab hides (chat's D8 discipline: polling only while
// somebody is looking — visibilitychange pauses, return resumes).

import {
  VOICE_CONFIG,
  micProofGap,
  verifiedOpen,
  voiceRoomKey,
  wakeWordFor,
  type MicProofGap,
  type VoiceMemberView,
  type VoiceRoomRef,
} from "./voice-room";
import { claimCommsDuck } from "../audio/comms-duck";
import { createMicCapture, type MicCapture } from "./capture";
import { createVoiceTransport, type PeerMediaState, type VoiceTransport } from "./transport";
import { OFFICER_LINES, speakOfficer } from "./officer";
import { deviceSnapshot, setDeviceVoiceMicOpen } from "../i18n/device";
import { micPermissionState, requestMicAccess } from "../war/mic-access";
import {
  browserSpeechCtor,
  createVoiceRecognizer,
  type VoiceRecognizer,
} from "../war/voice-recognizer";

export interface VoiceChatState {
  /** Rooms the server says I may stand in (empty until first load). */
  rooms: VoiceRoomRef[];
  roomKey: string | null;
  roomName: string | null;
  /** The switch: MY hand's position. */
  micOpen: boolean;
  /** The proof, as last judged on this device. */
  provenOpen: boolean;
  /** Why the proof fails, when it does (the surface's plain line). */
  gap: MicProofGap | null;
  /** Live input level 0..1 (meter). */
  level: number;
  /** The roster, server rows merged with local media standing. */
  members: VoiceMemberView[];
  meAccountId: string | null;
  /** Speech recognition exists here (the wake ear's precondition). */
  wakeAvailable: boolean;
  /** The wake ear is running (mic closed, in a room, surface mounted). */
  wakeListening: boolean;
  /** Last sync failed / room refused — the surface's honest state. */
  syncError: boolean;
}

const INITIAL: VoiceChatState = {
  rooms: [],
  roomKey: null,
  roomName: null,
  micOpen: false,
  provenOpen: false,
  gap: null,
  level: 0,
  members: [],
  meAccountId: null,
  wakeAvailable: false,
  wakeListening: false,
  syncError: false,
};

export interface VoiceDoors {
  rooms: (token: string) => Promise<{ ok: boolean; rooms?: VoiceRoomRef[]; me?: string }>;
  sync: (
    token: string,
    roomKey: string,
    open: boolean,
    trackLive: boolean,
  ) => Promise<{
    ok: boolean;
    me?: string;
    members?: VoiceMemberView[];
    signals?: Array<{ id: string; fromAccount: string; kind: "offer" | "answer" | "ice"; payload: string }>;
  }>;
  leave: (token: string, roomKey: string) => Promise<unknown>;
  signal: (
    token: string,
    roomKey: string,
    toAccount: string,
    kind: "offer" | "answer" | "ice",
    payload: string,
  ) => Promise<unknown>;
}

export interface VoiceStoreDeps {
  doors: VoiceDoors;
  token: () => string | null;
  lang: () => string;
  capture?: MicCapture;
  /** Officer speech sink (tests count the lines; app uses speakOfficer). */
  speak?: (lang: string, key: (typeof OFFICER_LINES)[keyof typeof OFFICER_LINES]) => void;
  /** Transport factory seam (tests drive a fake mesh; app default). */
  makeTransport?: (deps: {
    meAccountId: string;
    sendSignal: (toAccount: string, kind: "offer" | "answer" | "ice", payload: string) => void;
    onPeerState: (accountId: string, state: PeerMediaState) => void;
  }) => VoiceTransport | null;
  /** Speech-recognition availability seam (the wake ear's gate). */
  speechAvailable?: () => boolean;
}

export interface VoiceStore {
  subscribe(fn: () => void): () => void;
  snapshot(): VoiceChatState;
  serverSnapshot(): VoiceChatState;
  /** Load the room list (the surface mounted / token changed). */
  refreshRooms(): Promise<void>;
  joinRoom(room: VoiceRoomRef): void;
  leaveRoom(): void;
  /** THE SWITCH — his tap, or his voice via the wake ear. Nothing
   *  else in the game may call this. */
  setSwitch(open: boolean): Promise<void>;
  /** One manual proof judgment (the surface's refresh/test seam): the
   *  same judgement the 250 ms meter loop runs. */
  judgeNow(): void;
  /** The surface unmounted: loops stop, capture releases, the room
   *  is left (heartbeat removed server-side). */
  dispose(): void;
}

export function createVoiceStore(deps: VoiceStoreDeps): VoiceStore {
  const capture = deps.capture ?? createMicCapture();
  const speak = deps.speak ?? speakOfficer;
  const makeTransport = deps.makeTransport ?? ((d) => createVoiceTransport(d));
  const speechAvailable = deps.speechAvailable ?? (() => browserSpeechCtor() !== null);
  let state: VoiceChatState = INITIAL;
  const listeners = new Set<() => void>();
  let transport: VoiceTransport | null = null;
  let wakeRec: VoiceRecognizer | null = null;
  let meterTimer: ReturnType<typeof setInterval> | null = null;
  let syncTimer: ReturnType<typeof setInterval> | null = null;
  let syncing = false;
  let wasProven = false;
  let disposed = false;
  const mediaByPeer = new Map<string, PeerMediaState | "present">();

  const emit = () => {
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {
        /* a broken listener must never stop comms */
      }
    }
  };
  const set = (patch: Partial<VoiceChatState>) => {
    state = { ...state, ...patch };
    emit();
  };

  // ── capture + proof ────────────────────────────────────────────────
  const judgeProof = () => {
    const facts = capture.facts();
    const proven = state.micOpen && verifiedOpen(facts);
    return { facts, proven };
  };

  let lastSentStream: MediaStream | null = null;

  /** Sending follows the proof, exactly: stream attached while
   *  proven, detached the moment the proof or the switch drops. The
   *  switch position itself is never touched here. Idempotent — the
   *  transport hears about a stream only when it CHANGES. */
  const applySending = () => {
    const { proven } = judgeProof();
    const want = proven ? capture.stream() : null;
    if (want === lastSentStream) return;
    lastSentStream = want;
    transport?.setLocalStream(want);
  };

  const startCaptureIfWanted = async () => {
    if (!state.micOpen || capture.running()) return;
    const ok = await capture.start();
    if (!ok) {
      // The ask failed (denied / no device): the proof's gap line
      // names it. The switch position STANDS — his hand put it there;
      // the game reports, it does not correct him.
    }
    applySending();
  };

  // ── the wake ear ───────────────────────────────────────────────────
  const stopWake = () => {
    wakeRec?.stop();
    wakeRec = null;
    if (state.wakeListening) set({ wakeListening: false });
  };

  const startWake = () => {
    if (wakeRec || state.micOpen || !state.roomKey) return;
    if (!speechAvailable()) {
      if (state.wakeAvailable) set({ wakeAvailable: false });
      return;
    }
    const rec = createVoiceRecognizer(
      deps.lang(),
      (transcript) => {
        const word = wakeWordFor(deps.lang(), transcript);
        if (word === "open") void setSwitch(true);
        else if (word === "close") void setSwitch(false);
        // Anything else dies here, on the device (design §0 D6).
      },
      () => {
        // The browser ended the session (its own timeouts are its
        // business): restart while the ear should stand — closed mic,
        // in a room, surface mounted, tab visible.
        if (wakeRec === rec) wakeRec = null;
        if (state.wakeListening) set({ wakeListening: false });
        if (!disposed && !state.micOpen && state.roomKey && !documentHidden()) startWake();
      },
      undefined,
      undefined,
      { continuous: true },
    );
    if (!rec) {
      if (state.wakeAvailable) set({ wakeAvailable: false });
      return;
    }
    wakeRec = rec;
    set({ wakeAvailable: true, wakeListening: true });
    rec.start();
  };

  const documentHidden = (): boolean =>
    typeof document !== "undefined" && document.visibilityState === "hidden";

  // ── the loops ──────────────────────────────────────────────────────
  const meterTick = () => {
    if (capture.running()) capture.level();
    const { proven } = judgeProof();
    applySending();
    const gap = state.micOpen ? micProofGap(capture.facts()) : null;
    if (proven !== state.provenOpen || gap !== state.gap) {
      set({ provenOpen: proven, gap, level: capture.level() });
    } else if (capture.running()) {
      set({ level: capture.level() });
    }
    if (proven && !wasProven) {
      // THE SPOKEN VERIFICATION (doctrine §5): the officer confirms
      // the open, once per opening — and only once the proof stands.
      speak(deps.lang(), OFFICER_LINES.open);
    }
    if (!proven && wasProven && state.micOpen) {
      // The proof dropped under an open switch: the game SAYS SO.
      speak(deps.lang(), OFFICER_LINES.lost);
    }
    wasProven = proven;
  };

  const syncOnce = async () => {
    const token = deps.token();
    const roomKey = state.roomKey;
    if (!token || !roomKey || syncing) return;
    syncing = true;
    try {
      const { proven } = judgeProof();
      const facts = capture.facts();
      const res = await deps.doors.sync(token, roomKey, proven, facts.trackLive);
      if (disposed || state.roomKey !== roomKey) return;
      if (!res.ok) {
        set({ syncError: true });
        return;
      }
      if (res.me && res.me !== state.meAccountId) set({ meAccountId: res.me });
      const me = res.me ?? state.meAccountId;
      if (res.signals && transport) {
        for (const s of res.signals) void transport.handleSignal(s.fromAccount, s.kind, s.payload);
      }
      if (res.members) {
        const others = res.members.filter((m) => m.accountId !== me);
        // Media discipline: presence for everyone; connections only
        // for the nearest mediaCap (roster order = join order).
        const mediaPeers = others.slice(0, VOICE_CONFIG.mediaCap);
        const wanted = new Set(mediaPeers.map((m) => m.accountId));
        if (transport) {
          for (const m of mediaPeers) transport.ensurePeer(m.accountId);
          for (const id of [...mediaByPeer.keys()]) {
            if (!wanted.has(id)) {
              transport.dropPeer(id);
              mediaByPeer.delete(id);
            }
          }
        }
        set({
          syncError: false,
          members: res.members.map((m) => ({
            ...m,
            media: m.accountId === me ? undefined : (mediaByPeer.get(m.accountId) ?? "present"),
          })),
        });
      }
    } catch {
      if (!disposed) set({ syncError: true });
    } finally {
      syncing = false;
    }
  };

  const startLoops = () => {
    stopLoops();
    meterTimer = setInterval(meterTick, 250);
    syncTimer = setInterval(() => void syncOnce(), VOICE_CONFIG.syncMs);
    void syncOnce();
  };
  const stopLoops = () => {
    if (meterTimer) clearInterval(meterTimer);
    if (syncTimer) clearInterval(syncTimer);
    meterTimer = null;
    syncTimer = null;
  };

  // ── the switch (his hand alone) ────────────────────────────────────
  async function setSwitch(open: boolean): Promise<void> {
    if (open === state.micOpen && (open ? capture.running() : !capture.running())) return;
    setDeviceVoiceMicOpen(open); // the standing position — his act, recorded on HIS device
    set({ micOpen: open });
    if (open) {
      stopWake();
      // The ask rides his gesture/voice: until the browser has
      // granted the mic, opening IS the request (mic-access law).
      if ((await micPermissionState()) !== "granted") await requestMicAccess();
      await startCaptureIfWanted();
    } else {
      capture.stop();
      lastSentStream = null;
      transport?.setLocalStream(null);
      speak(deps.lang(), OFFICER_LINES.closed);
      wasProven = false;
      set({ provenOpen: false, gap: null, level: 0 });
      startWake();
    }
    meterTick();
  }

  // ── room join / leave ──────────────────────────────────────────────
  const joinRoom = (room: VoiceRoomRef) => {
    if (state.roomKey === voiceRoomKey(room)) return;
    leaveRoom();
    // The standing switch position is READ, never written, here:
    // what he last did with his own hand is what the room honours.
    const micOpen = deviceSnapshot().voiceMicOpen;
    set({
      roomKey: voiceRoomKey(room),
      roomName: room.name,
      micOpen,
      provenOpen: false,
      gap: null,
      members: [],
      syncError: false,
    });
    transport = makeTransport({
      meAccountId: state.meAccountId ?? "",
      sendSignal: (toAccount, kind, payload) => {
        const tk = deps.token();
        const rk = state.roomKey;
        if (tk && rk) void deps.doors.signal(tk, rk, toAccount, kind, payload);
      },
      onPeerState: (accountId, peerState) => {
        mediaByPeer.set(accountId, peerState);
        set({
          members: state.members.map((m) =>
            m.accountId === accountId ? { ...m, media: peerState } : m,
          ),
        });
      },
    });
    if (micOpen) void startCaptureIfWanted();
    else startWake();
    startLoops();
  };

  const leaveRoom = () => {
    const roomKey = state.roomKey;
    const token = deps.token();
    if (roomKey && token) void deps.doors.leave(token, roomKey);
    stopLoops();
    stopWake();
    capture.stop();
    transport?.dispose();
    transport = null;
    lastSentStream = null;
    mediaByPeer.clear();
    wasProven = false;
    if (state.roomKey) {
      set({ roomKey: null, roomName: null, members: [], provenOpen: false, gap: null, level: 0 });
    }
  };

  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    snapshot: () => state,
    serverSnapshot: () => INITIAL,
    async refreshRooms() {
      const token = deps.token();
      if (!token) return;
      try {
        const res = await deps.doors.rooms(token);
        if (res.ok) {
          set({
            rooms: res.rooms ?? [],
            meAccountId: res.me ?? state.meAccountId,
            wakeAvailable: speechAvailable(),
          });
        }
      } catch {
        /* the room list failing leaves the surface's honest empty state */
      }
    },
    joinRoom,
    leaveRoom,
    setSwitch,
    judgeNow() {
      meterTick();
    },
    dispose() {
      disposed = true;
      leaveRoom();
    },
  };
}

// ── THE APP-WIDE SINGLETON ───────────────────────────────────────────────
// One room per player, one capture, one wake ear — the game gets ONE
// voice store, configured by the shell with its token + language (the
// chat store's configure pattern). Surfaces subscribe; the store's
// loops run only while joined.

import { voiceLeaveFn, voiceRoomsFn, voiceSignalFn, voiceSyncFn } from "./voice-api";

let appStore: VoiceStore | null = null;
let appToken: string | null = null;
let appLang = "en";
let appLangGetter: () => string = () => appLang;

const appDoors: VoiceDoors = {
  rooms: (token) => voiceRoomsFn({ data: { token } }),
  sync: (token, roomKey, open, trackLive) =>
    voiceSyncFn({ data: { token, roomKey, open, trackLive } }),
  leave: (token, roomKey) => voiceLeaveFn({ data: { token, roomKey } }),
  signal: (token, roomKey, toAccount, kind, payload) =>
    voiceSignalFn({ data: { token, roomKey, toAccount, kind, payload } }),
};

function ensureAppStore(): VoiceStore {
  if (!appStore) {
    appStore = createVoiceStore({
      doors: appDoors,
      token: () => appToken,
      lang: () => appLangGetter(),
    });
  }
  return appStore;
}

/** Point voice comms at the signed-in account (the shell calls this
 *  when the session resolves, exactly like configureChat). A token
 *  CHANGE leaves any joined room first — a room belongs to an
 *  account, never to a device session that changed hands. The lang
 *  getter is read live so the wake ear and the officer always speak
 *  the language in force. */
export function configureVoice(nextToken: string | null, langGetter?: () => string): void {
  if (langGetter) appLangGetter = langGetter;
  if (nextToken === appToken) return;
  if (appStore && appToken) appStore.dispose();
  appStore = null;
  appToken = nextToken;
  if (nextToken) void ensureAppStore().refreshRooms();
}

export function subscribeVoice(fn: () => void): () => void {
  return ensureAppStore().subscribe(fn);
}

export function voiceSnapshot(): VoiceChatState {
  return ensureAppStore().snapshot();
}

const VOICE_SERVER_STATE: VoiceChatState = INITIAL;
export function voiceServerSnapshot(): VoiceChatState {
  return appStore ? appStore.serverSnapshot() : VOICE_SERVER_STATE;
}

// THE AUDIO PRIORITY LAW (owner 2026-11-11): while a voice comms room
// is joined, music and battle SFX duck under the conversation
// (game/audio/comms-duck.ts). The claim rides THESE verbs — every join
// and leave in the game passes through them — so the duck holds
// wherever the room was joined from, and releases when it is left.
let roomDuckRelease: (() => void) | null = null;

export function joinVoiceRoom(room: VoiceRoomRef): void {
  ensureAppStore().joinRoom(room);
  if (!roomDuckRelease) roomDuckRelease = claimCommsDuck();
}

export function leaveVoiceRoom(): void {
  appStore?.leaveRoom();
  roomDuckRelease?.();
  roomDuckRelease = null;
}

export function setVoiceSwitch(open: boolean): void {
  void ensureAppStore().setSwitch(open);
}

export function refreshVoiceRooms(): void {
  void ensureAppStore().refreshRooms();
}
