// cosmetic-art.test.ts — SKIN SHOW SURFACES (owner order Nov 13 2026
// 23:03; built Nov 15 2026): Chronicle cosmetics were sold but rendered
// nowhere. These pins hold the shared art seam the show surfaces read:
//   · every id in the art table points at the cosmetics art dir;
//   · every art-table id is a REAL cosmetic in one of the catalogues
//     (a typo'd id would silently never show — the original disease);
//   · the surface slots (banner / cradleFacade / leaderGarb /
//     vehicleTrim) each carry at least one wave-1 piece WITH art, so
//     every show surface has something real to stand on;
//   · the equip reads + the census showcase read the server's equips
//     truth and nothing else.
import { describe, expect, test } from "bun:test";
import {
  COSMETIC_ART,
  cosmeticArtUrl,
  equippedCosmeticArt,
  equippedCosmeticId,
  showcaseOf,
  trimPalette,
} from "./cosmetic-art";
import { COSMETIC_BY_ID, SEASON_COSMETIC_BY_ID } from "./monetization";
import type { EntitlementsState } from "./types";

const ent = (equips: EntitlementsState["equips"]): Pick<EntitlementsState, "equips"> => ({ equips });

describe("the shared cosmetic art table", () => {
  test("every art path lives under the cosmetics art dir, keyed by id", () => {
    for (const [id, path] of Object.entries(COSMETIC_ART)) {
      expect(path).toBe(`/art/cosmetics/${id}.webp`);
    }
  });

  test("every art-table id is a real cosmetic in a catalogue", () => {
    for (const id of Object.keys(COSMETIC_ART)) {
      expect(COSMETIC_BY_ID[id] ?? SEASON_COSMETIC_BY_ID[id]).toBeDefined();
    }
  });

  test("each show-surface slot has wave-1 art to stand on", () => {
    const withArt = (slot: string) =>
      Object.keys(COSMETIC_ART).filter(
        (id) => (COSMETIC_BY_ID[id] ?? SEASON_COSMETIC_BY_ID[id])?.slot === slot,
      );
    expect(withArt("banner").length).toBeGreaterThan(2);
    expect(withArt("cradleFacade").length).toBeGreaterThan(3);
    expect(withArt("leaderGarb").length).toBeGreaterThan(1);
    expect(withArt("vehicleTrim").length).toBeGreaterThan(1);
  });

  test("an id with no art reads null — never a faked picture", () => {
    expect(cosmeticArtUrl("s0-facade-brass")).toBeNull();
    expect(cosmeticArtUrl("not-a-cosmetic")).toBeNull();
    expect(cosmeticArtUrl(null)).toBeNull();
    expect(cosmeticArtUrl(undefined)).toBeNull();
  });
});

describe("equip reads + the census showcase", () => {
  test("equippedCosmeticId reads only the slot's own entry", () => {
    const e = ent({ banner: "the-long-vigil", cradleFacade: "basalt-citadel" });
    expect(equippedCosmeticId(e, "banner")).toBe("the-long-vigil");
    expect(equippedCosmeticId(e, "leaderGarb")).toBeNull();
    expect(equippedCosmeticId(null, "banner")).toBeNull();
    expect(equippedCosmeticId(undefined, "banner")).toBeNull();
  });

  test("equippedCosmeticArt resolves through the shared table", () => {
    expect(equippedCosmeticArt(ent({ banner: "the-long-vigil" }), "banner")).toBe(
      "/art/cosmetics/the-long-vigil.webp",
    );
    // Equipped but artless: the slot reads empty, the surface falls back.
    expect(equippedCosmeticArt(ent({ cradleFacade: "s0-facade-brass" }), "cradleFacade")).toBeNull();
  });

  test("showcaseOf carries exactly the three visitor-visible slots, ids only", () => {
    const s = showcaseOf(
      ent({
        banner: "frontier-banner",
        cradleFacade: "cleansed-hull",
        leaderGarb: "the-visionarys-robes",
        vehicleTrim: "emberline",
        sigilFrame: "the-sundered-ring",
      }),
    );
    expect(s).toEqual({ facade: "cleansed-hull", banner: "frontier-banner", garb: "the-visionarys-robes" });
  });

  test("showcaseOf is undefined when nothing showable is equipped", () => {
    expect(showcaseOf(ent({}))).toBeUndefined();
    expect(showcaseOf(ent({ vehicleTrim: "emberline" }))).toBeUndefined();
    expect(showcaseOf(null)).toBeUndefined();
  });
});

describe("trim palettes", () => {
  test("every wave-1 trim has a ground palette", () => {
    expect(trimPalette("emberline")).toEqual({ stripe: "#ff7a26", lamp: "#ffb066" });
    expect(trimPalette("wardens-livery")).not.toBeNull();
  });
  test("an unknown trim paints nothing", () => {
    expect(trimPalette("nope")).toBeNull();
    expect(trimPalette(null)).toBeNull();
  });
});
