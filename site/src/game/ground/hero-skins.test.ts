import { describe, expect, test } from "bun:test";
import { HERO_BODY_ART, heroBodyArtSrc } from "./hero-skins";

describe("hero body skin registry", () => {
  test("the proof hero resolves to his body art", () => {
    expect(heroBodyArtSrc("ohya")).toBe("/art/heroes/bodies/hero-ohya-body.webp");
  });
  test("the back is the default facing — the view the ground has always worn", () => {
    expect(heroBodyArtSrc("ohya", "back")).toBe("/art/heroes/bodies/hero-ohya-body.webp");
  });
  test("the proof hero resolves his FRONT — the opponent's view", () => {
    expect(heroBodyArtSrc("ohya", "front")).toBe("/art/heroes/bodies/hero-ohya-front.webp");
  });
  test("the beachhead three are complete: Vesper resolves BOTH views", () => {
    expect(heroBodyArtSrc("vesper-syllabus")).toBe("/art/heroes/bodies/hero-vesper-syllabus-body.webp");
    expect(heroBodyArtSrc("vesper-syllabus", "back")).toBe("/art/heroes/bodies/hero-vesper-syllabus-body.webp");
    expect(heroBodyArtSrc("vesper-syllabus", "front")).toBe("/art/heroes/bodies/hero-vesper-syllabus-front.webp");
  });
  test("the beachhead three are complete: Mahaway resolves BOTH views", () => {
    expect(heroBodyArtSrc("mahaway")).toBe("/art/heroes/bodies/hero-mahaway-body.webp");
    expect(heroBodyArtSrc("mahaway", "back")).toBe("/art/heroes/bodies/hero-mahaway-body.webp");
    expect(heroBodyArtSrc("mahaway", "front")).toBe("/art/heroes/bodies/hero-mahaway-front.webp");
  });
  test("heroes without art resolve null — the procedural figure stands", () => {
    expect(heroBodyArtSrc("enki")).toBeNull();
    expect(heroBodyArtSrc("keeper-mend")).toBeNull();
    expect(heroBodyArtSrc("no-such-hero")).toBeNull();
  });
  test("heroes without art resolve null for the front too", () => {
    expect(heroBodyArtSrc("enki", "front")).toBeNull();
    expect(heroBodyArtSrc("keeper-mend", "front")).toBeNull();
    expect(heroBodyArtSrc("no-such-hero", "front")).toBeNull();
  });
  test("no hero committed resolves null", () => {
    expect(heroBodyArtSrc(null)).toBeNull();
    expect(heroBodyArtSrc(undefined)).toBeNull();
    expect(heroBodyArtSrc("")).toBeNull();
    expect(heroBodyArtSrc(null, "front")).toBeNull();
    expect(heroBodyArtSrc(undefined, "front")).toBeNull();
  });
  test("every registered hero carries BOTH views — a skin is front and back (owner law)", () => {
    for (const [id, art] of Object.entries(HERO_BODY_ART)) {
      expect(typeof art.back).toBe("string");
      expect(art.back.length).toBeGreaterThan(0);
      expect(typeof art.front).toBe("string");
      expect((art.front ?? "").length).toBeGreaterThan(0);
      expect(heroBodyArtSrc(id, "front")).toBe(art.front ?? null);
      expect(heroBodyArtSrc(id, "back")).toBe(art.back);
      // and the two views are two different pieces of art
      expect(art.front).not.toBe(art.back);
    }
  });
  test("every registered path lives in the body-art home", () => {
    for (const art of Object.values(HERO_BODY_ART)) {
      for (const src of [art.back, art.front]) {
        if (src === undefined) continue;
        expect(src.startsWith("/art/heroes/bodies/")).toBe(true);
        expect(src.endsWith(".webp")).toBe(true);
      }
    }
  });
});
