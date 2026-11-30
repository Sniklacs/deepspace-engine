// THE PROLOGUE FILM data — sanity pins. The timings were transcribed
// from the film's own build recipe (files/vo/build-prologue.py +
// prologue-captions-v2.tsv); these tests keep a future edit from
// silently breaking the film's shape: shots tile the whole narration
// without gaps or overlaps, captions sit inside it in order, and the
// helpers answer at the seams the player actually crosses.
import { describe, expect, test } from "bun:test";
import {
  PROLOGUE_CAPTIONS,
  PROLOGUE_END_S,
  PROLOGUE_ENDCARD_AT_S,
  PROLOGUE_SHOTS,
  prologueCaptionAt,
  prologueShotAt,
} from "./prologue-film";

describe("prologue film data", () => {
  test("17 shots tile the narration end to end", () => {
    expect(PROLOGUE_SHOTS.length).toBe(17);
    expect(PROLOGUE_SHOTS[0].start).toBe(0);
    for (let i = 1; i < PROLOGUE_SHOTS.length; i++) {
      expect(PROLOGUE_SHOTS[i].start).toBe(PROLOGUE_SHOTS[i - 1].end);
    }
    expect(PROLOGUE_SHOTS[PROLOGUE_SHOTS.length - 1].end).toBe(PROLOGUE_END_S);
  });

  test("captions are ordered, inside the film, and verbatim-shaped", () => {
    expect(PROLOGUE_CAPTIONS.length).toBe(44);
    for (let i = 0; i < PROLOGUE_CAPTIONS.length; i++) {
      const c = PROLOGUE_CAPTIONS[i];
      expect(c.start).toBeGreaterThan(-1);
      expect(c.end).toBeGreaterThan(c.start);
      expect(c.end).toBeLessThanOrEqual(PROLOGUE_END_S);
      expect(c.text.length).toBeGreaterThan(0);
      if (i > 0) expect(c.start >= PROLOGUE_CAPTIONS[i - 1].end).toBe(true);
    }
    expect(PROLOGUE_CAPTIONS[0].text).toContain("six peoples");
    expect(PROLOGUE_CAPTIONS[PROLOGUE_CAPTIONS.length - 1].text).toContain("you earn");
  });

  test("helpers answer at the seams", () => {
    expect(prologueShotAt(0).name).toBe("teaser");
    expect(prologueShotAt(139.26).name).toBe("satellite");
    expect(prologueShotAt(999).name).toBe("endcard");
    expect(prologueCaptionAt(1)?.text).toContain("six peoples");
    expect(prologueCaptionAt(9.0)).toBeNull(); // the silence before the Watchers line
    expect(prologueCaptionAt(288)?.text).toContain("you earn");
    expect(PROLOGUE_ENDCARD_AT_S).toBeGreaterThan(PROLOGUE_SHOTS[15].end);
    expect(PROLOGUE_ENDCARD_AT_S).toBeLessThan(PROLOGUE_END_S);
  });
});
