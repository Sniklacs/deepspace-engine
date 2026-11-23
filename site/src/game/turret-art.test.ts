import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { TURRET_KINDS } from "./war/beachheads";
import {
  TURRET_PAINTINGS,
  TURRET_SPRITES,
  TURRET_WRECK_PAINTINGS,
  TURRET_WRECK_SPRITES,
  turretArtComplete,
  turretFaceSpriteUrl,
  turretPaintingUrl,
  turretSpriteUrl,
  turretWreckArtComplete,
  turretWreckPaintingUrl,
  turretWreckSpriteUrl,
} from "./turret-art";

const PUBLIC = join(import.meta.dir, "..", "..", "public");

describe("turret art wave — every kind has a face", () => {
  test("all 13 fieldable kinds carry a painting and a sprite", () => {
    expect(TURRET_KINDS.length).toBe(13);
    expect(turretArtComplete()).toBe(true);
    for (const kind of TURRET_KINDS) {
      expect(TURRET_PAINTINGS[kind]).toBe(`/art/turrets/${kind}.webp`);
      expect(TURRET_SPRITES[kind]).toBe(`/art/turrets/sprites/${kind}.webp`);
    }
  });

  test("the painting and sprite files actually ship in public/", () => {
    for (const kind of TURRET_KINDS) {
      expect(existsSync(join(PUBLIC, TURRET_PAINTINGS[kind]))).toBe(true);
      expect(existsSync(join(PUBLIC, TURRET_SPRITES[kind]))).toBe(true);
    }
  });

  test("unknown kinds fall back to the Chaingun, never to nothing", () => {
    expect(turretPaintingUrl("not-a-kind")).toBe(TURRET_PAINTINGS.chaingun);
    expect(turretSpriteUrl("not-a-kind")).toBe(TURRET_SPRITES.chaingun);
    expect(turretPaintingUrl("trebuchet")).toBe("/art/turrets/trebuchet.webp");
  });
});

describe("turret wrecks — every kind has a destroyed face (Oct 31 2026)", () => {
  test("all 13 fieldable kinds carry a wreck painting and a wreck sprite", () => {
    expect(turretWreckArtComplete()).toBe(true);
    for (const kind of TURRET_KINDS) {
      expect(TURRET_WRECK_PAINTINGS[kind]).toBe(`/art/turrets/wrecks/${kind}-wreck.webp`);
      expect(TURRET_WRECK_SPRITES[kind]).toBe(`/art/turrets/wrecks/sprites/${kind}-wreck.webp`);
    }
  });

  test("the wreck painting and sprite files actually ship in public/", () => {
    for (const kind of TURRET_KINDS) {
      expect(existsSync(join(PUBLIC, TURRET_WRECK_PAINTINGS[kind]))).toBe(true);
      expect(existsSync(join(PUBLIC, TURRET_WRECK_SPRITES[kind]))).toBe(true);
    }
  });

  test("a wreck is never its intact face — dead reads different from alive", () => {
    for (const kind of TURRET_KINDS) {
      expect(TURRET_WRECK_PAINTINGS[kind]).not.toBe(TURRET_PAINTINGS[kind]);
      expect(TURRET_WRECK_SPRITES[kind]).not.toBe(TURRET_SPRITES[kind]);
    }
  });

  test("the face seam: destroyed draws the wreck, living draws the intact", () => {
    expect(turretFaceSpriteUrl("plasma-lance", true)).toBe(TURRET_WRECK_SPRITES["plasma-lance"]);
    expect(turretFaceSpriteUrl("plasma-lance", false)).toBe(TURRET_SPRITES["plasma-lance"]);
    expect(turretWreckPaintingUrl("not-a-kind")).toBe(TURRET_WRECK_PAINTINGS.chaingun);
    expect(turretWreckSpriteUrl("not-a-kind")).toBe(TURRET_WRECK_SPRITES.chaingun);
    expect(turretFaceSpriteUrl("not-a-kind", true)).toBe(TURRET_WRECK_SPRITES.chaingun);
  });
});
