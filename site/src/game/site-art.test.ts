// SITE ARTWORK — the ground shows what you dig (owner 2026-10-25).
// These tests pin the promise the artwork makes: the plate a site
// wears is derived from the SAME tables the engine pays out with, so
// the picture can never promise loot the ground doesn't hold — and
// every zone in the catalog has a real painted plate on disk.
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ZONES, getZone } from "./zones";
import { zoneProfile } from "./map";
import { relicGroundEligible, siteArtSpec, siteSeed, sparkField } from "./site-art";

const ART_DIR = join(dirname(fileURLToPath(import.meta.url)), "../../public/art/sites");
const plateExists = (plate: string) =>
  existsSync(join(ART_DIR, `${plate}.webp`)) && existsSync(join(ART_DIR, `${plate}-sm.webp`));

describe("site art spec — every zone has a painted face", () => {
  test("all 29 catalog zones map to plates that exist on disk", () => {
    expect(ZONES.length).toBe(29);
    for (const z of ZONES) {
      const spec = siteArtSpec(z);
      expect(plateExists(spec.plate)).toBe(true);
      expect(spec.url.includes(spec.plate)).toBe(true);
      expect(spec.thumbUrl.includes("-sm")).toBe(true);
    }
  });

  test("living ids wear their slot's face", () => {
    const risen = { ...getZone("hollow-warrens"), id: "hollow-warrens~3" };
    expect(siteArtSpec(risen).plate).toBe(siteArtSpec(getZone("hollow-warrens")).plate);
  });
});

describe("site art spec — the picture is the promise of the dig", () => {
  test("shared ground wears embers, tiered by its own ember yield", () => {
    expect(siteArtSpec(getZone("outer-ruins")).plate).toBe("ember-thin"); // 12 embers
    expect(siteArtSpec(getZone("grain-silos")).plate).toBe("ember-standard"); // 26
    expect(siteArtSpec(getZone("shard-fields")).plate).toBe("ember-rich"); // 42
    for (const z of ZONES.filter((z) => z.owner === "shared")) {
      expect(siteArtSpec(z).signature).toBe("ember");
    }
  });

  test("race ground wears that race's material outcrop", () => {
    for (const z of ZONES) {
      if (z.owner === "shared" || z.owner === "special") continue;
      const spec = siteArtSpec(z);
      expect(spec.plate).toBe(`material-${z.owner}`);
      expect(spec.signature).toBe("material");
    }
    expect(siteArtSpec(getZone("hollow-warrens")).plate).toBe("material-draconians");
    expect(siteArtSpec(getZone("forge-valleys")).plate).toBe("material-anunnaki");
    expect(siteArtSpec(getZone("shattered-academies")).plate).toBe("material-watchers");
  });

  test("deep special ground: plasma where the atlas pays plasma, chipsets elsewhere", () => {
    for (const z of ZONES.filter((z) => z.owner === "special")) {
      if (z.id === "dark-matter-observatory") continue;
      const plasma = zoneProfile(z.id)?.plasmaPerDay;
      const spec = siteArtSpec(z);
      if (plasma && plasma[1] >= 3) {
        expect(spec.plate).toBe("plasma-deep");
        expect(spec.signature).toBe("plasma");
      } else {
        expect(spec.plate).toBe("chipset-deep");
        expect(spec.signature).toBe("chipset");
      }
    }
    expect(siteArtSpec(getZone("quantum-facility")).plate).toBe("chipset-deep");
    expect(siteArtSpec(getZone("collider-ruins")).plate).toBe("plasma-deep");
    expect(siteArtSpec(getZone("starfall-core")).plate).toBe("plasma-deep");
  });

  test("the heart wears the seated core", () => {
    const spec = siteArtSpec(getZone("dark-matter-observatory"));
    expect(spec.plate).toBe("heart-core");
    expect(spec.signature).toBe("heart");
    expect(spec.richness).toBe("rich");
  });

  test("a rich site reads rich: richness follows the yield tables", () => {
    expect(siteArtSpec(getZone("outer-ruins")).richness).toBe("thin");
    expect(siteArtSpec(getZone("wailing-towers")).richness).toBe("rich"); // 55 embers
    expect(siteArtSpec(getZone("collider-ruins")).richness).toBe("rich");
  });
});

describe("relic ground — the glint only where a relic can be pulled", () => {
  test("foreign race ground only, mirroring the yield line's rule", () => {
    const foreign = getZone("hollow-warrens"); // draconians-owned
    expect(relicGroundEligible(foreign, "grays")).toBe(true);
    expect(relicGroundEligible(foreign, "draconians")).toBe(false); // home ground
    expect(relicGroundEligible(getZone("outer-ruins"), "grays")).toBe(false); // shared
    expect(relicGroundEligible(getZone("quantum-facility"), "grays")).toBe(false); // special
    expect(relicGroundEligible(foreign, null)).toBe(false);
    expect(relicGroundEligible(foreign, undefined)).toBe(false);
  });
});

describe("the living layer — deterministic and richness-scaled", () => {
  test("the seed is stable per site", () => {
    expect(siteSeed("hollow-warrens")).toBe(siteSeed("hollow-warrens"));
    expect(siteSeed("hollow-warrens")).not.toBe(siteSeed("outer-ruins"));
  });

  test("spark count follows richness — thin ground breathes slower", () => {
    expect(sparkField(getZone("outer-ruins"), "ember").length).toBe(4);
    expect(sparkField(getZone("shard-fields"), "ember").length).toBe(8);
    const sparks = sparkField(getZone("quantum-facility"), "chipset");
    expect(sparks.length).toBe(8);
    for (const s of sparks) {
      expect(s.left.includes("%")).toBe(true);
      expect(s.duration.includes("s")).toBe(true);
    }
  });

  test("the spark field is identical across calls — same face everywhere", () => {
    const a = sparkField(getZone("forge-valleys"), "material");
    const b = sparkField(getZone("forge-valleys"), "material");
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
