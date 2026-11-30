import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { HERO_DEFS } from "./heroes-data";
import { HERO_PORTRAITS, heroArtComplete, heroPortraitSrc } from "./hero-art";

const PUBLIC = join(import.meta.dir, "..", "..", "public");

describe("portraits wave — every catalog hero has a face", () => {
  test("all 17 HERO_DEFS heroes resolve at the standard name", () => {
    expect(HERO_DEFS.length).toBe(17);
    expect(heroArtComplete()).toBe(true);
    for (const def of HERO_DEFS) {
      expect(HERO_PORTRAITS[def.id]).toBe(`/art/heroes/hero-${def.id}.webp`);
      expect(heroPortraitSrc(def.id)).toBe(`/art/heroes/hero-${def.id}.webp`);
    }
  });

  test("the portrait files actually ship in public/", () => {
    for (const def of HERO_DEFS) {
      expect(existsSync(join(PUBLIC, HERO_PORTRAITS[def.id]))).toBe(true);
    }
  });

  test("the eight portraits-wave faces are the wave's own files", () => {
    // The seven newly painted heroes + the Azazel-3 repaint — the
    // repaint stands at the standard name; the convention-breaking
    // watcher-azazel-3.png is retired and must not come back.
    for (const id of [
      "vesper-syllabus",
      "azazel-3",
      "chained-syllabus",
      "last-lecturer",
      "unwritten-answer",
      "semira-revealer",
      "brother-candle",
      "keeper-mend",
    ]) {
      expect(existsSync(join(PUBLIC, `/art/heroes/hero-${id}.webp`))).toBe(true);
    }
    expect(existsSync(join(PUBLIC, "art/heroes/watcher-azazel-3.png"))).toBe(false);
  });

  test("unknown ids get no face — never another hero's", () => {
    expect(heroPortraitSrc("not-a-hero")).toBeNull();
    expect(heroPortraitSrc("seraphel")).toBeNull();
    expect(heroPortraitSrc(null)).toBeNull();
    expect(heroPortraitSrc(undefined)).toBeNull();
    expect(heroPortraitSrc("")).toBeNull();
  });
});
