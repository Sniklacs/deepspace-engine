// voice-ear.test.ts — the tolerant ear's hearing, pinned (owner grade
// 2026-11-02). Repair clarifies a token toward the order vocabulary
// only when exactly one hearing is plausible; doubt is left untouched
// so the strict parsers keep failing closed on it.
import { describe, expect, test } from "bun:test";
import { editDistance, repairToken, repairTokens, soundexKey, tokenClose } from "./voice-ear";

describe("voice-ear", () => {
  test("soundex groups the swaps a recognizer makes", () => {
    expect(soundexKey("hold")).toBe("H430");
    expect(soundexKey("smyth")).toBe(soundexKey("smith"));
    expect(soundexKey("delta")).not.toBe(soundexKey("alpha"));
  });

  test("edit distance is the plain measure", () => {
    expect(editDistance("hold", "hold")).toBe(0);
    expect(editDistance("della", "delta")).toBe(1);
    expect(editDistance("banana", "bunker")).toBeGreaterThan(2);
  });

  test("tokenClose hears the drawl garbles and rejects strangers", () => {
    expect(tokenClose("haul", "hold")).toBe(true); // curated garble
    expect(tokenClose("della", "delta")).toBe(true); // one edit
    expect(tokenClose("advanse", "advance")).toBe(true);
    expect(tokenClose("banana", "bunker")).toBe(false);
    expect(tokenClose("rain", "hold")).toBe(false);
  });

  test("repairToken substitutes a unique plausible hearing only", () => {
    const vocab = new Set(["twenty", "hold", "advance", "squad"]);
    expect(repairToken("twenny", vocab)).toBe("twenty");
    expect(repairToken("haul", vocab)).toBe("hold");
    expect(repairToken("hold", vocab)).toBe("hold"); // already vocabulary
    expect(repairToken("banana", vocab)).toBe("banana"); // nothing close
    expect(repairToken("20", vocab)).toBe("20"); // digits untouched
    expect(repairToken("to", vocab)).toBe("to"); // short words untouched
  });

  test("repairToken leaves a TIE untouched — two equal hearings is a doubt", () => {
    const vocab = new Set(["hold", "hall"]);
    expect(repairToken("holl", vocab)).toBe("holl");
  });

  test("repairTokens maps a whole rough line toward the vocabulary", () => {
    const vocab = new Set(["squad", "advance", "north", "twenty", "paces"]);
    expect(repairTokens(["squad", "advanse", "north", "twenny", "paces"], vocab)).toEqual([
      "squad", "advance", "north", "twenty", "paces",
    ]);
  });
});
