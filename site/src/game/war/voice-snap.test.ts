// voice-snap.test.ts — CLOSED-VOCABULARY SNAPPING PINS (Job 1B,
// Nov 13 2026). The recognizer's raw output is scored against the
// closed world of legal calls; near-misses of names and positions
// snap to the right party; genuinely unrelated speech does NOT snap
// (no false orders); the echo always shows raw → snapped because the
// result carries both.

import { describe, expect, test } from "bun:test";
import { buildSnapVocab, snapTranscript } from "./voice-snap";

const VOCAB = buildSnapVocab({
  bookPhrases: ["take us home"],
  heroNames: ["Vaskar", "Ohya"],
  adjutantName: "Sariel",
  stationWords: ["pilot", "engineer", "gunner", "logistics", "driver"],
  fieldWords: ["helm", "lab"],
  squadNames: ["Squad 1 — Main", "Tempest"],
});

describe("NEAR-MISS TRANSCRIPTS SNAP TO THE RIGHT PARTY", () => {
  test("a mangled hero name snaps to the hero", () => {
    const r = snapTranscript(["vasker"], VOCAB);
    expect(r.snappedTo?.phrase).toBe("vaskar");
    expect(r.text).toBe("vaskar");
    expect(r.raw).toBe("vasker"); // the echo's left side survives verbatim
  });

  test("a mangled name inside an order line snaps in place — the order words ride untouched", () => {
    const r = snapTranscript(["vasker advance"], VOCAB);
    expect(r.text).toBe("vaskar advance");
    expect(r.snappedTo?.kind).toBe("hero");
  });

  test("a mangled station word snaps to the station", () => {
    const r = snapTranscript(["piolot"], VOCAB);
    expect(r.text).toBe("pilot");
    expect(r.snappedTo?.kind).toBe("station");
  });

  test("a mangled squad callsign snaps to the squad", () => {
    const r = snapTranscript(["tempast"], VOCAB);
    expect(r.text).toBe("tempest");
    expect(r.snappedTo?.kind).toBe("squad");
  });

  test("a near-miss of the player's own book phrase snaps whole", () => {
    const r = snapTranscript(["take us hone"], VOCAB);
    expect(r.text).toBe("take us home");
    expect(r.snappedTo?.kind).toBe("book");
  });

  test("the adjutant's mangled name snaps to the adjutant", () => {
    const r = snapTranscript(["sariel"], VOCAB); // exact — no snap needed
    expect(r.snappedTo).toBeUndefined();
    expect(r.text).toBe("sariel");
    const near = snapTranscript(["sarial"], VOCAB);
    expect(near.text).toBe("sariel");
    expect(near.snappedTo?.kind).toBe("adjutant");
  });
});

describe("ALTERNATIVES — the engine's other guesses are scored too", () => {
  test("an alternative that is EXACTLY legal beats a bad transcript, unsnapped", () => {
    const r = snapTranscript(["basket case", "sariel"], VOCAB);
    expect(r.text).toBe("sariel");
    expect(r.snappedTo).toBeUndefined();
    expect(r.raw).toBe("basket case");
  });

  test("an alternative that NEAR-matches snaps when the transcript matches nothing", () => {
    const r = snapTranscript(["basket", "vasker"], VOCAB);
    expect(r.text).toBe("vaskar");
    expect(r.snappedTo?.phrase).toBe("vaskar");
  });
});

describe("NO FALSE ORDERS — unrelated speech never snaps", () => {
  test("small talk passes through untouched", () => {
    const r = snapTranscript(["what is the weather today"], VOCAB);
    expect(r.text).toBe("what is the weather today");
    expect(r.snappedTo).toBeUndefined();
  });

  test("a word that merely resembles a book word does not complete the phrase", () => {
    // "take me home" — 'me' is not a near-form of 'us' at this length;
    // a half-phrase is not a call.
    const r = snapTranscript(["take me home"], VOCAB);
    expect(r.snappedTo).toBeUndefined();
    expect(r.text).toBe("take me home");
  });

  test("an already-exact order line is never rewritten", () => {
    const r = snapTranscript(["tempest charge"], VOCAB);
    expect(r.text).toBe("tempest charge");
    expect(r.snappedTo).toBeUndefined();
  });

  test("an empty heard set stays empty", () => {
    const r = snapTranscript([], VOCAB);
    expect(r.text).toBe("");
    expect(r.snappedTo).toBeUndefined();
  });
});
