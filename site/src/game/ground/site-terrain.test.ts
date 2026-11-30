// SITE TERRAIN pins — the forms are ground truth, so they are pinned
// like ground truth: deterministic per seed, bounded to fought-over
// relief, zero at the patch edge, and the dig is a hole a figure can
// stand in — not a canyon, not a decal.
import { describe, expect, test } from "bun:test";
import {
  SITE_FORM_BOUNDS,
  SITE_SECTION_BOUNDS,
  SITE_FORM_EDGE,
  SITE_FORMS,
  composeSiteHeightAt,
  siteDepositForm,
  siteFormForZone,
  siteFormGlyph,
  siteGlowAt,
  siteSectionGlowAt,
  siteSectionHeightAt,
  siteSeedKeyForZone,
  siteStampHeightAt,
} from "./site-terrain";
import { ZONES } from "../zones";
import { sectionDeposits } from "../site-sections";

const zone = (id: string) => {
  const z = ZONES.find((zz) => zz.id === id);
  if (!z) throw new Error(`zone ${id} missing`);
  return z;
};

/** A coarse grid over the patch, step 4 m. */
function grid(fn: (x: number, z: number) => number): number[] {
  const out: number[] = [];
  for (let x = -SITE_FORM_EDGE; x <= SITE_FORM_EDGE; x += 4) {
    for (let z = -SITE_FORM_EDGE; z <= SITE_FORM_EDGE; z += 4) {
      out.push(fn(x, z));
    }
  }
  return out;
}

describe("site terrain forms", () => {
  test("deterministic: same seed + form + point, same height, every call", () => {
    for (const form of SITE_FORMS) {
      for (const [x, z] of [[0, 0], [17.3, -42.1], [-88, 63.5], [120, -120]] as const) {
        expect(siteStampHeightAt("forge-valleys", form, x, z)).toBe(
          siteStampHeightAt("forge-valleys", form, x, z),
        );
      }
    }
  });

  test("bounded: every form stays inside its relief budget on a full grid", () => {
    for (const form of SITE_FORMS) {
      const b = SITE_FORM_BOUNDS[form];
      for (const h of grid((x, z) => siteStampHeightAt("starfall-core", form, x, z))) {
        expect(h >= b.min).toBe(true);
        expect(h <= b.max).toBe(true);
      }
    }
  });

  test("zero at and beyond the patch edge, for every form", () => {
    for (const form of SITE_FORMS) {
      expect(siteStampHeightAt("outer-ruins", form, SITE_FORM_EDGE, 0)).toBe(0);
      expect(siteStampHeightAt("outer-ruins", form, SITE_FORM_EDGE + 40, -SITE_FORM_EDGE)).toBe(0);
      expect(siteGlowAt("outer-ruins", form, SITE_FORM_EDGE + 10, 0)).toBe(0);
    }
  });

  test("every site has a face of its own: different seeds, different ground", () => {
    for (const form of SITE_FORMS) {
      let diff = 0;
      grid((x, z) => {
        diff += Math.abs(
          siteStampHeightAt("ash-columns", form, x, z) - siteStampHeightAt("shard-fields", form, x, z),
        );
        return 0;
      });
      expect(diff).toBeGreaterThan(20);
    }
  });

  test("the dig pit is deep enough to stand in — and never a canyon", () => {
    const hs = grid((x, z) => siteStampHeightAt("boneyard", "artifact-dig", x, z));
    const min = Math.min(...hs);
    expect(min <= -1.8).toBe(true); // a 1.92 m figure stands IN it
    expect(min >= -3.0).toBe(true);
    // …and what came out of it is piled beside it.
    expect(Math.max(...hs) >= 1.0).toBe(true);
  });

  test("ember glow lives in the cracks: high-glow ground sits lower", () => {
    const pts: { h: number; g: number }[] = [];
    for (let x = -90; x <= 90; x += 3) {
      for (let z = -90; z <= 90; z += 3) {
        pts.push({
          h: siteStampHeightAt("forge-valleys", "ember-field", x, z),
          g: siteGlowAt("forge-valleys", "ember-field", x, z),
        });
      }
    }
    const glowing = pts.filter((p) => p.g > 0.45);
    expect(glowing.length).toBeGreaterThan(10); // the field really glows
    const mean = (a: { h: number }[]) => a.reduce((s, p) => s + p.h, 0) / a.length;
    expect(mean(glowing)).toBeLessThan(mean(pts) - 0.15);
  });

  test("composition is the base truth plus the stamp — nothing else", () => {
    const base = (x: number, _z: number) => 2.5 + x * 0.01;
    for (const form of SITE_FORMS) {
      for (const [x, z] of [[0, 0], [-33, 48], [71, -12]] as const) {
        expect(composeSiteHeightAt(base, "deep-vaults", form, x, z)).toBeCloseTo(
          base(x, z) + siteStampHeightAt("deep-vaults", form, x, z),
          10,
        );
        expect(composeSiteHeightAt(() => 0, "deep-vaults", form, x, z)).toBe(
          siteStampHeightAt("deep-vaults", form, x, z),
        );
      }
    }
  });
});

describe("site form picker — named zones (the game's own data decides)", () => {
  test("deep scientific ground takes slabs — chipsets live there", () => {
    for (const id of ["quantum-facility", "collider-ruins", "dark-matter-observatory", "deep-vaults", "starfall-core"]) {
      expect(siteFormForZone(zone(id))).toBe("chipset-slabs");
    }
  });

  test("depth-tier ground takes the dig — warplate and dust country", () => {
    for (const id of ["boneyard", "shattered-academies", "glass-harbor", "wailing-towers"]) {
      expect(siteFormForZone(zone(id))).toBe("artifact-dig");
    }
  });

  test("ember-rich ground takes the ember field", () => {
    for (const id of ["forge-valleys", "hollow-warrens", "ash-columns", "shard-fields"]) {
      expect(siteFormForZone(zone(id))).toBe("ember-field");
    }
  });

  test("the mild near ring stays ruin field", () => {
    for (const id of ["outer-ruins", "cinder-farms", "hearth-lanes", "lantern-reach"]) {
      expect(siteFormForZone(zone(id))).toBe("ruin-field");
    }
  });

  test("every one of the 29 zones resolves to a real form", () => {
    for (const z of ZONES) {
      expect(SITE_FORMS.includes(siteFormForZone(z))).toBe(true);
      expect(siteSeedKeyForZone(z)).toBe(z.id);
    }
  });

  test("the map glyph is the form's own signature (map read = ground truth)", () => {
    expect(siteFormGlyph("ember-field")).toBe("ember-halo");
    expect(siteFormGlyph("artifact-dig")).toBe("dig-ring");
    expect(siteFormGlyph("chipset-slabs")).toBe("chip-glint");
    expect(siteFormGlyph("ruin-field")).toBe("ruin-dust");
    expect(siteFormGlyph(siteFormForZone(zone("forge-valleys")))).toBe("ember-halo");
    expect(siteFormGlyph(siteFormForZone(zone("boneyard")))).toBe("dig-ring");
    expect(siteFormGlyph(siteFormForZone(zone("quantum-facility")))).toBe("chip-glint");
    expect(siteFormGlyph(siteFormForZone(zone("outer-ruins")))).toBe("ruin-dust");
  });
});

describe("the section — the site's real frame (site-sections deposits)", () => {
  test("deposit kinds map to their ground forms", () => {
    expect(siteDepositForm("embers")).toBe("ember-field");
    expect(siteDepositForm("chipsets")).toBe("chipset-slabs");
    expect(siteDepositForm("warplate")).toBe("artifact-dig");
    expect(siteDepositForm("relic-dust")).toBe("artifact-dig");
    expect(siteDepositForm("relic-core")).toBe("artifact-dig");
  });

  test("section height is deterministic and bounded across the whole mile", () => {
    for (const id of ["forge-valleys", "boneyard", "quantum-facility", "outer-ruins"]) {
      const z = zone(id);
      const deps = sectionDeposits(z);
      for (let x = -800; x <= 800; x += 40) {
        for (let zz = -800; zz <= 800; zz += 40) {
          const h = siteSectionHeightAt(z, deps, x, zz);
          expect(h).toBe(siteSectionHeightAt(z, deps, x, zz));
          expect(h >= SITE_SECTION_BOUNDS.min).toBe(true);
          expect(h <= SITE_SECTION_BOUNDS.max).toBe(true);
        }
      }
    }
  });

  test("a deposit's own ground is its form: the dig deposit has a pit at its feet", () => {
    const z = zone("boneyard");
    const deps = sectionDeposits(z);
    const digIdx = deps.findIndex((d) => siteDepositForm(d.kind) === "artifact-dig");
    expect(digIdx >= 0).toBe(true);
    const d = deps[digIdx];
    // Scan the deposit's own patch (its stamp frame) for the pit.
    let min = Infinity;
    for (let x = -60; x <= 60; x += 4) {
      for (let zz = -60; zz <= 60; zz += 4) {
        min = Math.min(min, siteSectionHeightAt(z, deps, d.x + x, d.z + zz));
      }
    }
    expect(min <= -1.6).toBe(true);
  });

  test("an embers deposit glows at its own ground", () => {
    const z = zone("forge-valleys");
    const deps = sectionDeposits(z);
    const emb = deps.find((d) => d.kind === "embers");
    expect(emb).toBeDefined();
    let max = 0;
    for (let x = -70; x <= 70; x += 3) {
      for (let zz = -70; zz <= 70; zz += 3) {
        max = Math.max(max, siteSectionGlowAt(z, deps, emb!.x + x, emb!.z + zz));
      }
    }
    expect(max).toBeGreaterThan(0.4);
  });

  test("far from every deposit, the section is broad land only — no stamp bleed", () => {
    const z = zone("outer-ruins");
    const deps = sectionDeposits(z);
    // The section's corners are ≥ 500 m from any deposit (90 m edge
    // margin + ≥220 m separation cannot put one near a corner's far
    // side) — verify glow is 0 at a far corner.
    expect(siteSectionGlowAt(z, deps, -790, -790)).toBe(0);
  });
});
