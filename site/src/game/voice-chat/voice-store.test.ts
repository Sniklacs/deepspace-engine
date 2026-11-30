// voice-store.test.ts — THE SWITCH DISCIPLINE (owner 2026-11-08),
// driven end to end with fakes: fake doors, fake capture, a fake
// transport, a counted officer. The laws pinned:
//   · joining a room does NOT open the mic — the store reads the
//     device record's standing position and honours it;
//   · the officer speaks "Comms are open" only when the PROOF stands
//     (capture live + real input), never on the switch alone;
//   · closing by hand stops capture, detaches the stream, and the
//     officer speaks the closing line;
//   · a proof drop under an open switch detaches sending and the
//     officer says it is lost — but the switch position STANDS.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createVoiceStore, type VoiceDoors } from "./voice-store";
import type { MicCapture } from "./capture";
import type { VoiceTransport } from "./transport";
import type { MicProofFacts } from "./voice-room";
import { deviceSnapshot, resetDeviceCache, setDeviceVoiceMicOpen } from "../i18n/device";

const ROOM = { kind: "alliance" as const, id: "al-1", name: "Band One" };
const ROOM_KEY = "voice:alliance:al-1";

function fakeDevice(): Map<string, string> {
  const store = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
    location: { search: "" },
  };
  // Other suites in the full run can leave a stub `document` global
  // standing (jsdom-style shells); device.ts's applyToDocument reads
  // documentElement off it inside a guarded call — a bare stub makes
  // that SETTER throw inside setDeviceVoiceMicOpen (its try/catch
  // only covers storage). Give the document a minimal honest element
  // so the write path runs the same in every company.
  (globalThis as { document?: unknown }).document = {
    documentElement: {
      getAttribute: () => null,
      setAttribute: () => {},
      style: { setProperty: () => {} },
      classList: { remove: () => {}, add: () => {} },
    },
    querySelector: () => null,
  };
  return store;
}
function dropDevice(): void {
  delete (globalThis as { window?: unknown }).window;
  delete (globalThis as { document?: unknown }).document;
  resetDeviceCache();
}

interface FakeCapture extends MicCapture {
  factsNow: MicProofFacts;
  startCalls: number;
  stopCalls: number;
}

function fakeCapture(): FakeCapture {
  const cap: FakeCapture = {
    factsNow: {
      permission: "granted",
      trackLive: true,
      trackMuted: false,
      lastInputAt: null,
      now: Date.now(),
    },
    startCalls: 0,
    stopCalls: 0,
    async start() {
      cap.startCalls += 1;
      return true;
    },
    stop() {
      cap.stopCalls += 1;
    },
    stream() {
      return { fake: true } as unknown as MediaStream;
    },
    level() {
      return 0.4;
    },
    facts() {
      return { ...cap.factsNow, now: Date.now() };
    },
    running() {
      return cap.startCalls > cap.stopCalls;
    },
  };
  return cap;
}

function fakeTransport() {
  const streams: Array<MediaStream | null> = [];
  const transport: VoiceTransport = {
    ensurePeer: () => {},
    dropPeer: () => {},
    handleSignal: async () => {},
    setLocalStream: (s) => {
      streams.push(s);
    },
    dispose: () => {},
  };
  return { transport, streams };
}

function rig() {
  const capture = fakeCapture();
  const { transport, streams } = fakeTransport();
  const spoken: string[] = [];
  const beats: Array<{ open: boolean; trackLive: boolean }> = [];
  const doors: VoiceDoors = {
    rooms: async () => ({ ok: true, rooms: [ROOM], me: "me-acct" }),
    sync: async (_t, _rk, open, trackLive) => {
      beats.push({ open, trackLive });
      return {
        ok: true,
        me: "me-acct",
        members: [{ accountId: "me-acct", colonyName: "Me", open, trackLive, beatAt: Date.now() }],
        signals: [],
      };
    },
    leave: async () => ({}),
    signal: async () => ({}),
  };
  const store = createVoiceStore({
    doors,
    token: () => "tok",
    lang: () => "en",
    capture,
    speak: (_lang, key) => {
      spoken.push(key);
    },
    makeTransport: () => transport,
    speechAvailable: () => false,
  });
  return { store, capture, streams, spoken, beats };
}

/** Run the meter/sync loops' first beats without real timers: join
 *  fires one sync immediately; proof transitions ride setSwitch and
 *  the meter tick — the tests poke the same doors the surface does. */
async function flush(): Promise<void> {
  await new Promise((r) => setTimeout(r, 5));
}

beforeEach(() => {
  fakeDevice();
  resetDeviceCache();
});
afterEach(() => {
  dropDevice();
});

describe("joining never opens the mic by itself", () => {
  test("a fresh device (standing position closed) joins closed: no capture started", async () => {
    const r = rig();
    await r.store.refreshRooms();
    r.store.joinRoom(ROOM);
    await flush();
    expect(r.store.snapshot().roomKey).toBe(ROOM_KEY);
    expect(r.store.snapshot().micOpen).toBe(false);
    expect(r.capture.startCalls).toBe(0);
    r.store.dispose();
  });

  test("a standing OPEN position is honoured on join — read, not written", async () => {
    setDeviceVoiceMicOpen(true);
    const r = rig();
    await r.store.refreshRooms();
    r.store.joinRoom(ROOM);
    await flush();
    expect(r.store.snapshot().micOpen).toBe(true);
    expect(r.capture.startCalls).toBe(1);
    r.store.dispose();
  });
});

describe("the switch and the spoken verification", () => {
  test("opening starts capture; the officer speaks only once real input proves the mic", async () => {
    const r = rig();
    await r.store.refreshRooms();
    r.store.joinRoom(ROOM);
    await r.store.setSwitch(true);
    expect(r.capture.startCalls).toBe(1);
    // Capturing but silent: no proof yet, no spoken line, nothing sent.
    expect(r.spoken).toHaveLength(0);
    expect(r.store.snapshot().provenOpen).toBe(false);
    expect(r.streams.filter(Boolean)).toHaveLength(0);
    // Real input lands (fresh stamp): one meter judgement — the
    // same tick the 250 ms loop runs — proves the mic, attaches the
    // stream to the transport, and the officer speaks the line.
    r.capture.factsNow = { ...r.capture.factsNow, lastInputAt: Date.now() };
    r.store.judgeNow();
    expect(r.store.snapshot().provenOpen).toBe(true);
    expect(r.spoken).toEqual(["vchat.officerOpen"]);
    expect(r.streams.filter(Boolean).length).toBeGreaterThan(0);

    // The proof drops (track dies under an open switch): sending
    // detaches, the officer says it is lost — and the switch STANDS.
    r.capture.factsNow = { ...r.capture.factsNow, trackLive: false };
    r.store.judgeNow();
    expect(r.store.snapshot().provenOpen).toBe(false);
    expect(r.spoken).toEqual(["vchat.officerOpen", "vchat.officerLost"]);
    expect(r.streams[r.streams.length - 1]).toBeNull();
    expect(r.store.snapshot().micOpen).toBe(true);
    expect(deviceSnapshot().voiceMicOpen).toBe(true);
    r.store.dispose();
  });

  test("closing by hand: capture stops, stream detaches, officer speaks the closing line, device record follows HIS hand", async () => {
    const r = rig();
    await r.store.refreshRooms();
    r.store.joinRoom(ROOM);
    await r.store.setSwitch(true);
    await r.store.setSwitch(false);
    expect(r.capture.stopCalls).toBeGreaterThan(0);
    expect(r.streams[r.streams.length - 1]).toBeNull();
    expect(r.spoken).toContain("vchat.officerClosed");
    expect(deviceSnapshot().voiceMicOpen).toBe(false);
    expect(r.store.snapshot().micOpen).toBe(false);
    r.store.dispose();
  });

  test("leaving the room is not a mute: the standing position survives leave + rejoin", async () => {
    const r = rig();
    await r.store.refreshRooms();
    r.store.joinRoom(ROOM);
    await r.store.setSwitch(true);
    r.store.leaveRoom();
    expect(deviceSnapshot().voiceMicOpen).toBe(true); // his position, untouched by leaving
    r.store.joinRoom(ROOM);
    await flush();
    expect(r.store.snapshot().micOpen).toBe(true); // honoured again on return
    r.store.dispose();
  });
});
