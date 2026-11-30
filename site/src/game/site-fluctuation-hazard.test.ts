// SITE BUILD PHASE 5 — FLUCTUATION + THE HAZARD READ. Pins:
//   • the richness cycle is deterministic (id + hour, no state),
//     bounded (±25%), and per-site (neighbours not in lockstep);
//   • richnessNow composes the life factor and the cycle, and BOTH
//     spends record the fluctuated figure — quote and pay agree;
//   • the extractor tick pays the richness on the EMBER line only
//     and wears at the hazard multiplier;
//   • the hazard read: clean ground is clean; deep ground uncovered
//     doubles wear; a radiation-duty fit with suits for the crew
//     covers; duty without suits (or suits without duty) does not.
// Run: bun test src/game/site-fluctuation-hazard.test.ts
import { describe, expect, test } from "bun:test";
import {
  applyExtractorSpend,
  applySpend,
  cycleFactor,
  cycleSlope,
  ensureWorldSites,
  richnessFactor,
  richnessNow,
  FLUCTUATION_AMP,
} from "./living-sites";
import { DEEP_RADIATION, siteHazardRead, UNCOVERED_WEAR_MULT } from "./site-hazard";
import { EXTRACTOR_RACK_CELLS, loadExtractorCells, plantExtractor, tickExtractors } from "./site-extractors";
import { beginSiteVisit, ensureSiteWorks } from "./site-works";
import { siteGroundDeposits } from "./site-ground";
import { emptyVehicleLoadouts, ensureVehicleFits } from "./vehicle-loadouts";
import { newGame } from "./engine";
import { getZone } from "./zones";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const H = 3_600_000;
const emberZone = getZone("shard-fields");
const deepZone = getZone("shattered-academies"); // radiationLevel 40

describe("fluctuation — the cycle", () => {
  test("deterministic and bounded across a long sweep", () => {
    expect(cycleFactor("shard-fields", NOW)).toBe(cycleFactor("shard-fields", NOW));
    for (let h = 0; h < 200; h++) {
      const f = cycleFactor("shard-fields", NOW + h * H);
      expect(f >= 1 - FLUCTUATION_AMP - 1e-9).toBe(true);
      expect(f <= 1 + FLUCTUATION_AMP + 1e-9).toBe(true);
    }
  });

  test("neighbouring sites are not in lockstep", () => {
    let differ = false;
    for (let h = 0; h < 24; h++) {
      if (cycleFactor("shard-fields", NOW + h * H) !== cycleFactor("boneyard", NOW + h * H)) differ = true;
    }
    expect(differ).toBe(true);
  });

  test("the slope word flips over a period", () => {
    const slopes = new Set<string>();
    for (let h = 0; h < 12; h++) slopes.add(cycleSlope("shard-fields", NOW + h * (H / 2)));
    expect(slopes.has("rising")).toBe(true);
    expect(slopes.has("falling")).toBe(true);
  });

  test("richnessNow composes life and cycle; spends record it", () => {
    const file = ensureWorldSites(null, NOW).file;
    const life = file.lives["shard-fields"];
    expect(Math.abs(richnessNow(life, "shard-fields", NOW) - richnessFactor(life) * cycleFactor("shard-fields", NOW)) < 1e-12).toBe(true);
    const expected = richnessNow(life, "shard-fields", NOW);
    const verdict = applySpend(file, "shard-fields", "exp-fluct", 2, NOW);
    expect(verdict).not.toBeNull();
    expect(Math.abs((verdict?.richness ?? 0) - expected) < 1e-9).toBe(true);
    const exExpected = richnessNow(life, "shard-fields", NOW);
    const exVerdict = applyExtractorSpend(file, "shard-fields", 10, NOW);
    expect(Math.abs((exVerdict?.richness ?? 0) - exExpected) < 1e-9).toBe(true);
  });
});

function plantedState() {
  const s = newGame("FluctTest", "draconians", NOW);
  s.resources.battery = 20;
  // THE PACK LAW (Nov 12 2026): planting spends a built extractor
  // pack carried on the ship's rack — this fixture hauls one aboard.
  s.turretPacks = { packs: { extractor: 1 }, building: [], fielded: [] };
  ensureVehicleFits(s).ship.rack.push({ type: "pack", id: "extractor", qty: 1 });
  beginSiteVisit(s, emberZone, null, NOW);
  const works = ensureSiteWorks(s, emberZone.id, NOW);
  works.setupUntil = NOW;
  const dep = siteGroundDeposits(emberZone)[0];
  const planted = plantExtractor(s, emberZone, 0, { x: dep.x, z: dep.z }, NOW);
  if (!planted.ok) throw new Error(planted.error);
  const loaded = loadExtractorCells(s, emberZone, planted.extractor!.id, EXTRACTOR_RACK_CELLS, NOW);
  if (!loaded.ok) throw new Error(loaded.error);
  return { s, ex: planted.extractor! };
}

describe("the tick reads richness + hazard wear", () => {
  test("embers pay the richness; materials do not ride it (ember-only line)", () => {
    const a = plantedState();
    tickExtractors(a.s, emberZone, NOW + 2 * H, 1e9);
    const plain = a.ex.buffer["embers"] ?? 0;
    const b = plantedState();
    tickExtractors(b.s, emberZone, NOW + 2 * H, 1e9, { richnessMult: 2 });
    const rich = b.ex.buffer["embers"] ?? 0;
    expect(plain > 0).toBe(true);
    expect(Math.abs(rich - plain * 2) < 1e-6).toBe(true);
  });

  test("uncovered hazard wear doubles the machine's wear", () => {
    const a = plantedState();
    tickExtractors(a.s, emberZone, NOW + 2 * H, 1e9);
    const b = plantedState();
    tickExtractors(b.s, emberZone, NOW + 2 * H, 1e9, { wearMult: UNCOVERED_WEAR_MULT });
    expect(a.ex.wear > 0).toBe(true);
    expect(Math.abs(b.ex.wear - a.ex.wear * 2) < 1e-9).toBe(true);
  });
});

describe("the hazard read — the rack joins the site", () => {
  test("clean ground reads clean; deep ground uncovered doubles wear", () => {
    const s: GameState = newGame("HazTest", "draconians", NOW);
    expect(deepZone.radiationLevel >= DEEP_RADIATION).toBe(true);
    expect(siteHazardRead(s, emberZone).hazard).toBeNull();
    const read = siteHazardRead(s, deepZone);
    expect(read.hazard).toBe("radiation");
    expect(read.covered).toBe(false);
    expect(read.wearMult).toBe(UNCOVERED_WEAR_MULT);
  });

  test("a radiation-duty buggy with suits for its crew covers the ground", () => {
    const s: GameState = newGame("HazTest", "draconians", NOW);
    s.vehicleFits = emptyVehicleLoadouts();
    s.vehicleFits.buggy.hazardDuty = "radiation";
    s.vehicleFits.buggy.rack.push({ type: "resource", id: "hazmat", qty: 2 }); // buggy crew = 2
    const read = siteHazardRead(s, deepZone);
    expect(read.covered).toBe(true);
    expect(read.coveredBy).toBe("buggy");
    expect(read.wearMult).toBe(1);
  });

  test("duty without enough suits does not cover; suits without duty do not cover", () => {
    const s: GameState = newGame("HazTest", "draconians", NOW);
    s.vehicleFits = emptyVehicleLoadouts();
    s.vehicleFits.buggy.hazardDuty = "radiation";
    s.vehicleFits.buggy.rack.push({ type: "resource", id: "hazmat", qty: 1 }); // one short of crew 2
    expect(siteHazardRead(s, deepZone).covered).toBe(false);
    const s2: GameState = newGame("HazTest", "draconians", NOW);
    s2.vehicleFits = emptyVehicleLoadouts();
    s2.vehicleFits.ship.rack.push({ type: "resource", id: "hazmat", qty: 3 }); // ship crew of suits, no duty set
    expect(siteHazardRead(s2, deepZone).covered).toBe(false);
  });
});
