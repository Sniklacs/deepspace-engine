// comms-duck.test.ts — THE AUDIO PRIORITY LAW's switch (owner
// 2026-11-11): while any mic listens or a voice room stands joined,
// the mix ducks to the pencil level; the last release restores it.
// Refcounted: overlapping claims hold the duck until ALL close.
// Run: bun test site/src/game/audio/comms-duck.test.ts

import { describe, expect, test } from "bun:test";
import { COMMS_DUCK_LEVEL, claimCommsDuck, commsDuckFactor, subscribeCommsDuck } from "./comms-duck";

describe("the duck", () => {
  test("no claims — full mix; one claim — the pencil level; release — restored", () => {
    expect(commsDuckFactor()).toBe(1);
    expect(COMMS_DUCK_LEVEL).toBe(0.25);
    const release = claimCommsDuck();
    expect(commsDuckFactor()).toBe(COMMS_DUCK_LEVEL);
    release();
    expect(commsDuckFactor()).toBe(1);
  });

  test("overlapping claims hold until the last release; double release is harmless", () => {
    const a = claimCommsDuck();
    const b = claimCommsDuck();
    a();
    expect(commsDuckFactor()).toBe(COMMS_DUCK_LEVEL);
    b();
    b();
    expect(commsDuckFactor()).toBe(1);
  });

  test("subscribers hear the edges only", () => {
    const seen: number[] = [];
    const unsub = subscribeCommsDuck(() => seen.push(commsDuckFactor()));
    const a = claimCommsDuck();
    const b = claimCommsDuck();
    a();
    b();
    unsub();
    expect(seen).toEqual([COMMS_DUCK_LEVEL, 1]);
    expect(commsDuckFactor()).toBe(1);
  });
});
