// voice-room.test.ts — VOICE COMMS pure rules (owner 2026-11-08):
// the room key, the roster merge, the verified-open proof, and the
// wake ear's whole-line judgement. The doctrine pinned as tests:
//   · verified-open is a PROOF (permission + live track + real input,
//     fresh) — every missing leg fails it, and the gap names the leg;
//   · a stale heartbeat is not presence: the roster drops it, and an
//     "open" claim on a stale row never survives the merge;
//   · the wake ear judges WHOLE lines against the shipped phrase
//     lists — a sentence containing the words is conversation, not a
//     switch; the phrases hold in all five shipped languages.
import { describe, expect, test } from "bun:test";
import {
  VOICE_CONFIG,
  isRealInput,
  micProofGap,
  verifiedOpen,
  voiceRoomKey,
  voiceRoster,
  wakeWordFor,
  type MicProofFacts,
} from "./voice-room";

const NOW = 1_800_000_000_000;

describe("voice room keys", () => {
  test("one flattened key per group shape", () => {
    expect(voiceRoomKey({ kind: "alliance", id: "al-1" })).toBe("voice:alliance:al-1");
    expect(voiceRoomKey({ kind: "rally", id: "r-9" })).toBe("voice:rally:r-9");
  });
});

describe("the verified-open proof", () => {
  const good: MicProofFacts = {
    permission: "granted",
    trackLive: true,
    trackMuted: false,
    lastInputAt: NOW - 500,
    now: NOW,
  };

  test("all three legs standing = open", () => {
    expect(verifiedOpen(good)).toBe(true);
    expect(micProofGap(good)).toBeNull();
  });

  test("no permission grant = not open, gap names permission", () => {
    const f = { ...good, permission: "prompt" as const };
    expect(verifiedOpen(f)).toBe(false);
    expect(micProofGap(f)).toBe("permission");
    expect(verifiedOpen({ ...good, permission: "denied" as const })).toBe(false);
  });

  test("a dead or muted track = not open, gap names the track", () => {
    expect(verifiedOpen({ ...good, trackLive: false })).toBe(false);
    expect(micProofGap({ ...good, trackLive: false })).toBe("no-track");
    expect(verifiedOpen({ ...good, trackMuted: true })).toBe(false);
    expect(micProofGap({ ...good, trackMuted: true })).toBe("no-track");
  });

  test("no real input ever = not open, gap names silence", () => {
    const f = { ...good, lastInputAt: null };
    expect(verifiedOpen(f)).toBe(false);
    expect(micProofGap(f)).toBe("silent");
  });

  test("input older than the verify window = stale proof, not open", () => {
    const f = { ...good, lastInputAt: NOW - VOICE_CONFIG.verifyWindowMs - 1 };
    expect(verifiedOpen(f)).toBe(false);
    expect(micProofGap(f)).toBe("silent");
    expect(verifiedOpen({ ...good, lastInputAt: NOW - VOICE_CONFIG.verifyWindowMs })).toBe(true);
  });

  test("the floor is one named line", () => {
    expect(isRealInput(VOICE_CONFIG.speechFloorRms)).toBe(true);
    expect(isRealInput(VOICE_CONFIG.speechFloorRms / 2)).toBe(false);
    expect(isRealInput(Number.NaN)).toBe(false);
  });
});

describe("the roster merge", () => {
  test("fresh rows stand in join order; open rides only on fresh proof", () => {
    const rows = voiceRoster(
      [
        { accountId: "b", colonyName: "Bee", open: true, trackLive: true, beatAt: NOW - 2_000 },
        { accountId: "a", colonyName: "Ay", open: false, trackLive: true, beatAt: NOW - 4_000 },
      ],
      NOW,
    );
    expect(rows.map((r) => r.accountId)).toEqual(["a", "b"]);
    expect(rows[1].open).toBe(true);
    expect(rows[0].open).toBe(false);
  });

  test("a stale heartbeat is dropped — an open claim on it dies with it", () => {
    const rows = voiceRoster(
      [
        {
          accountId: "ghost",
          colonyName: "Ghost",
          open: true,
          trackLive: true,
          beatAt: NOW - VOICE_CONFIG.presenceTtlMs - 1,
        },
      ],
      NOW,
    );
    expect(rows).toHaveLength(0);
  });

  test("a row exactly at the TTL still stands", () => {
    const rows = voiceRoster(
      [{ accountId: "a", colonyName: "Ay", open: true, trackLive: true, beatAt: NOW - VOICE_CONFIG.presenceTtlMs }],
      NOW,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].open).toBe(true);
  });
});

describe("the wake ear", () => {
  test("the switches, whole-line, in English", () => {
    expect(wakeWordFor("en", "open comms")).toBe("open");
    expect(wakeWordFor("en", "Open comms!")).toBe("open");
    expect(wakeWordFor("en", "comms open")).toBe("open");
    expect(wakeWordFor("en", "close comms")).toBe("close");
    expect(wakeWordFor("en", "shut comms")).toBe("close");
  });

  test("conversation is not a switch", () => {
    expect(wakeWordFor("en", "open comms and tell them to advance")).toBeNull();
    expect(wakeWordFor("en", "did you open comms yet")).toBeNull();
    expect(wakeWordFor("en", "advance twenty paces")).toBeNull();
    expect(wakeWordFor("en", "")).toBeNull();
  });

  test("the shipped phrases hold in the other four languages", () => {
    expect(wakeWordFor("es", "abrir comunicaciones")).toBe("open");
    expect(wakeWordFor("es", "cerrar comunicaciones")).toBe("close");
    expect(wakeWordFor("pt-BR", "abrir comunicações")).toBe("open");
    expect(wakeWordFor("pt-BR", "fechar comunicações")).toBe("close");
    expect(wakeWordFor("ru", "открыть связь")).toBe("open");
    expect(wakeWordFor("ru", "закрыть связь")).toBe("close");
    expect(wakeWordFor("fa", "ارتباطات را باز کن")).toBe("open");
    expect(wakeWordFor("fa", "ارتباطات را ببند")).toBe("close");
  });
});
