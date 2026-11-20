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
