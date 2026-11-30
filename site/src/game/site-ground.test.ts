// SITE GROUND — the frame bridge pins (The Site Build, Phase 1).
// The section's deposits, carried through ONE uniform survey scale
// onto the ground tile; heights = the section's own terrain read
// through the window; the scene record stands no invented bunkers.
import { describe, expect, test } from "bun:test";
import { getZone } from "./zones";
import { sectionDeposits, SECTION_SIDE_M } from "./site-sections";
import { FIELD_W, FIELD_D } from "./ground/ground-model";
import { groundHeightAt } from "./ground/ground-height";
import {
  SITE_SURVEY_SCALE,
  SITE_TILE_D,
  SITE_TILE_W,
  siteBeachheadRecord,
  siteGroundDeposits,
  siteGroundHeightAt,
  siteGroundId,
  zoneIdFromSiteGroundId,
} from "./site-ground";

const zone = getZone("shard-fields");

describe("site ground — the frame bridge", () => {
  test("the tile constants are the ground engine's field", () => {
    expect(SITE_TILE_W).toBe(FIELD_W);
    expect(SITE_TILE_D).toBe(FIELD_D);
  });

  test("ground ids round-trip", () => {
    expect(siteGroundId(zone.id)).toBe(`site:${zone.id}`);
    expect(zoneIdFromSiteGroundId(siteGroundId(zone.id))).toBe(zone.id);
    expect(zoneIdFromSiteGroundId("bh-1")).toBeNull();
  });

  test("deposits: same kinds, same order as the section layout", () => {
    const section = sectionDeposits(zone);
    const ground = siteGroundDeposits(zone);
    expect(ground.length).toBe(section.length);
    expect(ground.map((d) => d.kind)).toEqual(section.map((d) => d.kind));
    for (let i = 0; i < section.length; i++) {
      expect(ground[i].sectionX).toBe(section[i].x);
      expect(ground[i].sectionZ).toBe(section[i].z);
      expect(ground[i].x).toBeCloseTo(section[i].x * SITE_SURVEY_SCALE, 9);
      expect(ground[i].z).toBeCloseTo(section[i].z * SITE_SURVEY_SCALE, 9);
    }
  });

  test("every deposit lands inside the tile, clear of the rim", () => {
    for (const z of ["shard-fields", "outer-ruins", "hollow-warrens"]) {
      const zn = getZone(z);
      for (const d of siteGroundDeposits(zn)) {
        expect(Math.abs(d.x)).toBeLessThan(FIELD_W / 2 - 60);
        expect(Math.abs(d.z)).toBeLessThan(FIELD_D / 2 - 10);
      }
    }
  });

  test("ground separation is the section separation through the scale", () => {
    const ground = siteGroundDeposits(zone);
    let min = Infinity;
    for (let i = 0; i < ground.length; i++) {
      for (let j = i + 1; j < ground.length; j++) {
        min = Math.min(min, Math.hypot(ground[i].x - ground[j].x, ground[i].z - ground[j].z));
      }
    }
    // Section law: deposits stand ≥ 220 m apart in the section frame.
    expect(min >= 220 * SITE_SURVEY_SCALE - 1e-6).toBe(true);
    expect(SECTION_SIDE_M).toBe(1609.34);
    // The survey scale is built on the section's half-side (restated
    // as a literal in site-ground.ts to keep its module top level
    // cycle-free — this pin is the weld).
    expect(SITE_SURVEY_SCALE).toBeCloseTo(150 / (SECTION_SIDE_M / 2), 12);
  });

  test("deterministic: the same zone builds the same ground twice", () => {
    expect(siteGroundDeposits(zone)).toEqual(siteGroundDeposits(zone));
    expect(siteGroundHeightAt(zone, 12, -40)).toBe(siteGroundHeightAt(zone, 12, -40));
  });
});

describe("site ground — heights are the section's own truth", () => {
  test("groundHeightAt routes site ids to the site sampler", () => {
    const id = siteGroundId(zone.id);
    for (const [x, z] of [[0, 0], [50, 80], [-120, -60], [200, 140]] as const) {
      expect(groundHeightAt(id, x, z)).toBeCloseTo(siteGroundHeightAt(zone, x, z), 9);
    }
  });

  test("heights stay inside the section relief budget", () => {
    for (let x = -250; x <= 250; x += 25) {
      for (let z = -150; z <= 150; z += 25) {
        const h = siteGroundHeightAt(zone, x, z);
        expect(h >= -5.2).toBe(true);
        expect(h <= 4.4).toBe(true);
      }
    }
  });

  test("the ground is not flat — deposits carry their forms", () => {
    const samples = new Set<number>();
    for (let x = -200; x <= 200; x += 10) {
      for (let z = -140; z <= 140; z += 10) {
        samples.add(Math.round(siteGroundHeightAt(zone, x, z) * 20));
      }
    }
    expect(samples.size).toBeGreaterThan(12);
  });
});

describe("site ground — the scene record", () => {
  test("bare ground: no bunkers, no columns, the site's own name", () => {
    const rec = siteBeachheadRecord(zone);
    expect(rec.id).toBe(siteGroundId(zone.id));
    expect(rec.name).toBe(zone.name);
    expect(rec.bunkers).toEqual([]);
    expect(rec.columns).toEqual([]);
    expect(rec.bareGround).toBe(true);
  });
});
