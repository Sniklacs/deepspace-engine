// Sound-announce tests — the ding/tick pair and the mute law (owner
// 2026-10-24). The SoundManager is inert without a browser AudioContext;
// its announcement counters are the observable record and are what these
// tests pin: a ding counts when it sounds, and a muted ding is a DROP —
// counted as dropped, never sounded.
import { describe, expect, test } from "bun:test";
import { sound } from "./sound";

describe("sound.ding / sound.tick", () => {
  test("ding and tick count when unmuted; muted attempts drop silently", () => {
    const wasMuted = sound.muted;
    const before = { ...sound.announceStats };
    try {
      sound.muted = false;
      sound.ding();
      sound.tick();
      expect(sound.announceStats.dinged).toBe(before.dinged + 1);
      expect(sound.announceStats.ticked).toBe(before.ticked + 1);
      expect(sound.announceStats.mutedDrops).toBe(before.mutedDrops);

      sound.muted = true;
      sound.ding();
      sound.tick();
      expect(sound.announceStats.dinged).toBe(before.dinged + 1);
      expect(sound.announceStats.ticked).toBe(before.ticked + 1);
      expect(sound.announceStats.mutedDrops).toBe(before.mutedDrops + 2);
    } finally {
      sound.muted = wasMuted;
    }
  });
});

describe("sound.doorDing — the exit-in-range doorbell (owner, Nov 20 2026)", () => {
  test("it keeps its OWN counters — a ring is never a ding, a muted ring drops on its own book", () => {
    const wasMuted = sound.muted;
    const dBefore = { ...sound.doorStats };
    const aBefore = { ...sound.announceStats };
    try {
      sound.muted = false;
      sound.doorDing();
      expect(sound.doorStats.rung).toBe(dBefore.rung + 1);
      expect(sound.doorStats.mutedDrops).toBe(dBefore.mutedDrops);
      // The arrival books never hear it: the doorbell is not a ding.
      expect(sound.announceStats.dinged).toBe(aBefore.dinged);
      expect(sound.announceStats.ticked).toBe(aBefore.ticked);

      sound.muted = true;
      sound.doorDing();
      expect(sound.doorStats.rung).toBe(dBefore.rung + 1);
      expect(sound.doorStats.mutedDrops).toBe(dBefore.mutedDrops + 1);
    } finally {
      sound.muted = wasMuted;
    }
  });
});
