// SITE EXTRACTORS — the machine's pins (The Site Build, Phase 2).
// Planting is in person; the drain waits for setup; a pack burns only
// while the machine works; wear slows, then seizes; the hopper is the
// second leash; research moves all three gains; the modifier line is
// the machine's own. Every number asserted here is the module's named
// pencil, read off the module's own tables where one exists.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import type { GameState } from "./types";
import { getZone } from "./zones";
import { beginSiteVisit, ensureSiteWorks, sitePoolBalance } from "./site-works";
import { ensureVehicleFits } from "./vehicle-loadouts";
import { siteGroundDeposits } from "./site-ground";
import {
  EXTRACTOR_HOPPER_UNITS,
  EXTRACTOR_PULL_PER_HOUR,
  EXTRACTOR_RACK_CELLS,
  extractionGains,
  extractorChargeHoursLeft,
  extractorStatus,
  fitExtractorModifier,
  loadExtractorCells,
  plantExtractor,
  serviceExtractor,
  tickExtractors,
  uprootExtractor,
} from "./site-extractors";

const zone = getZone("shard-fields");
const T0 = 1_700_000_000_000;
const H = 3_600_000;

function freshState(): GameState {
  const s = newGame("TestCommander", "draconians", T0);
  s.resources.battery = 20;
  (s.resources as unknown as Record<string, number>).mechkit = 3;
  (s.resources as unknown as Record<string, number>).skmech = 1;
  // THE PACK LAW (Nov 12 2026): planting spends a built extractor
  // pack CARRIED on a rack — this file's colony hauls four aboard
  // the ship, so the machine tests below stand under the new law.
  carryExtractorPacks(s, 4);
  return s;
}

/** Stand the colony under the pack law: `n` built extractor packs in
 *  inventory, all riding the ship's rack (the carriage planting
 *  spends). Mirrors what the Armory build + container load produce. */
export function carryExtractorPacks(s: GameState, n: number): void {
  s.turretPacks = { packs: { extractor: n }, building: [], fielded: [] };
  const fits = ensureVehicleFits(s);
  fits.ship.rack = fits.ship.rack.filter((e) => !(e.type === "pack" && e.id === "extractor"));
  if (n > 0) fits.ship.rack.push({ type: "pack", id: "extractor", qty: n });
}

/** A state standing on the site with setup already complete and one
 *  extractor planted + fully loaded at deposit 0. */
function plantedState() {
  const s = freshState();
  beginSiteVisit(s, zone, null, T0);
  const works = ensureSiteWorks(s, zone.id, T0);
  works.setupUntil = T0; // setup paid (the gate has its own test below)
  const dep = siteGroundDeposits(zone)[0];
  const planted = plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0);
  if (!planted.ok) throw new Error(planted.error);
  const ex = planted.extractor!;
  const loaded = loadExtractorCells(s, zone, ex.id, EXTRACTOR_RACK_CELLS, T0);
  expect(loaded.ok).toBe(true);
  return { s, works, ex };
}

describe("planting — in person, one per deposit", () => {
  test("refuses without an open visit; refuses from across the section", () => {
    const s = freshState();
    const dep = siteGroundDeposits(zone)[0];
    expect(plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0).ok).toBe(false);
    beginSiteVisit(s, zone, null, T0);
    expect(plantExtractor(s, zone, 0, { x: dep.x + 200, z: dep.z }, T0).ok).toBe(false);
    expect(plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0).ok).toBe(true);
    expect(plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0).ok).toBe(false); // second on the same deposit
  });

  test("loading refuses past the six-cell rack and past the stores", () => {
    const { s, ex } = plantedState();
    expect(ex.cells).toBe(EXTRACTOR_RACK_CELLS);
    expect(loadExtractorCells(s, zone, ex.id, 1, T0).ok).toBe(false);
    const s2 = freshState();
    s2.resources.battery = 2;
    beginSiteVisit(s2, zone, null, T0);
    const dep = siteGroundDeposits(zone)[0];
    const p = plantExtractor(s2, zone, 0, { x: dep.x, z: dep.z }, T0);
    if (!p.ok) throw new Error(p.error);
    const r = loadExtractorCells(s2, zone, p.extractor!.id, 6, T0);
    expect(r.ok).toBe(true);
    expect(p.extractor!.cells).toBe(2); // only what the stores held
    expect(s2.resources.battery).toBe(0);
  });
});

describe("the tick — setup gate, burn, yield", () => {
  test("no drain before setup completes; drain starts the moment it does", () => {
    const s = freshState();
    beginSiteVisit(s, zone, null, T0);
    const works = ensureSiteWorks(s, zone.id, T0);
    const setupUntil = works.setupUntil!;
    const dep = siteGroundDeposits(zone)[0];
    const p = plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0);
    if (!p.ok) throw new Error(p.error);
    loadExtractorCells(s, zone, p.extractor!.id, 6, T0);
    const before = tickExtractors(s, zone, setupUntil - 1, 1_000);
    expect(before.spentCapacity).toBe(0);
    const after = tickExtractors(s, zone, setupUntil + 1 * H, 1_000);
    expect(after.spentCapacity).toBeCloseTo(EXTRACTOR_PULL_PER_HOUR * 1, 6);
  });

  test("three working hours pull, burn a cell and a half, and bank ember yield in the hopper — then offload to the pool", () => {
    const { s, works, ex } = plantedState();
    const r = tickExtractors(s, zone, T0 + 3 * H, 1_000);
    expect(r.spentCapacity).toBeCloseTo(3 * EXTRACTOR_PULL_PER_HOUR, 6);
    expect(ex.cells).toBe(EXTRACTOR_RACK_CELLS - 1); // 3h at 2h/cell: one cell emptied, the second an hour in
    expect(ex.bufferUnits).toBeCloseTo(3 * EXTRACTOR_PULL_PER_HOUR, 6);
    const dep = siteGroundDeposits(zone)[0];
    const expectedYield = 3 * EXTRACTOR_PULL_PER_HOUR * (dep.kind === "embers" ? zone.emberYield / 5 : 2);
    expect(ex.buffer[dep.kind]).toBeCloseTo(expectedYield, 4);
    // The next tick offloads the hopper into the pool (extraction line).
    tickExtractors(s, zone, T0 + 3 * H + 1, 1_000);
    expect(ex.bufferUnits).toBeLessThan(0.001); // offloaded; the 1 ms since pulled a whisper more
    expect(sitePoolBalance(works.pool, dep.kind)).toBeCloseTo(expectedYield, 4);
    expect(works.pool.ledger.some((l) => l.reason === "extraction")).toBe(true);
  });

  test("the ecology budget caps the pull exactly", () => {
    const { s, ex } = plantedState();
    const r = tickExtractors(s, zone, T0 + 10 * H, 1);
    expect(r.spentCapacity).toBeCloseTo(1, 9);
    expect(ex.bufferUnits).toBeCloseTo(1, 9);
  });

  test("the hopper is the second leash: a full hopper stops the pull and spares the charge", () => {
    const { s, ex } = plantedState();
    const r = tickExtractors(s, zone, T0 + 100 * H, 100_000);
    expect(r.spentCapacity).toBeCloseTo(EXTRACTOR_HOPPER_UNITS, 6);
    // 12 units at 1.2/h = 10 working hours of the 12-hour rack burned.
    expect(extractorChargeHoursLeft(ex, 0)).toBeCloseTo(2, 6);
  });

  test("starved: charge runs out mid-window and the pull stops with it", () => {
    const { s, works, ex } = plantedState();
    const r = tickExtractors(s, zone, T0 + 12 * H + 30 * 60_000, 100_000);
    // Hopper (12) binds before the rack (14.4 wanted) — drain the
    // hopper via a settle, then the rack can finish.
    tickExtractors(s, zone, T0 + 12 * H + 30 * 60_000 + 1, 100_000);
    const r2 = tickExtractors(s, zone, T0 + 40 * H, 100_000);
    expect(ex.cells).toBe(0);
    expect(extractorStatus(ex, works, T0 + 40 * H)).toBe("starved");
    expect(r.spentCapacity + r2.spentCapacity).toBeGreaterThan(0);
    const r3 = tickExtractors(s, zone, T0 + 80 * H, 100_000);
    expect(r3.spentCapacity).toBe(0);
  });
});

describe("wear — slower at half, seized at full, the pack economy services it", () => {
  test("wear climbs only while working; at 100 the machine seizes and only the advanced pack frees it", () => {
    const { s, ex } = plantedState();
    ex.wear = 99;
    tickExtractors(s, zone, T0 + 1 * H, 1_000);
    expect(ex.wear).toBe(100);
    const pulledAtSeize = ex.pulledTotal;
    tickExtractors(s, zone, T0 + 5 * H, 1_000);
    expect(ex.pulledTotal).toBe(pulledAtSeize); // seized: no more pull
    const routine = serviceExtractor(s, zone, ex.id, "routine", T0 + 5 * H);
    expect(routine.ok).toBe(false);
    if (!routine.ok) expect(routine.error.includes("advanced")).toBe(true);
    const major = serviceExtractor(s, zone, ex.id, "major", T0 + 5 * H);
    expect(major.ok).toBe(true);
    expect(ex.wear).toBe(0);
    expect((s.resources as unknown as Record<string, number>).skmech).toBe(0);
  });

  test("routine service cleans honest wear for one mechanic pack", () => {
    const { s, ex } = plantedState();
    ex.wear = 60;
    expect(serviceExtractor(s, zone, ex.id, "routine", T0).ok).toBe(true);
    expect(ex.wear).toBe(0);
    expect((s.resources as unknown as Record<string, number>).mechkit).toBe(2);
    // A clean machine refuses a wasted pack.
    expect(serviceExtractor(s, zone, ex.id, "routine", T0).ok).toBe(false);
  });

  test("half wear pulls at the worn multiplier", () => {
    const a = plantedState();
    const b = plantedState();
    b.ex.wear = 50;
    const ra = tickExtractors(a.s, zone, T0 + 1 * H, 1_000);
    const rb = tickExtractors(b.s, zone, T0 + 1 * H, 1_000);
    expect(rb.spentCapacity).toBeCloseTo(ra.spentCapacity * 0.6, 6);
  });
});

describe("research + the modifier line move the machine", () => {
  test("Extraction I stretches the pack: 2.4 hours no longer empties the first cell", () => {
    const { s, ex } = plantedState();
    s.techsResearched = ["extraction_1"];
    tickExtractors(s, zone, T0 + 2.4 * H, 1_000);
    expect(ex.cells).toBe(EXTRACTOR_RACK_CELLS); // span is 2.5h now
    expect(extractionGains(1).hoursPerPack).toBe(2.5);
  });

  test("the Ember Sifter pays a quarter more from an ember deposit", () => {
    const plain = plantedState();
    const fitted = plantedState();
    const dep = siteGroundDeposits(zone)[0];
    if (dep.kind !== "embers") return; // shard-fields deposit 0 is embers by the section layout
    expect(fitExtractorModifier(fitted.s, zone, fitted.ex.id, "mod-sifter", T0).ok).toBe(true);
    tickExtractors(plain.s, zone, T0 + 1 * H, 1_000);
    tickExtractors(fitted.s, zone, T0 + 1 * H, 1_000);
    expect(fitted.ex.buffer.embers!).toBeCloseTo(plain.ex.buffer.embers! * 1.25, 4);
  });

  test("an unknown part is refused; clearing the line is free", () => {
    const { s, ex } = plantedState();
    expect(fitExtractorModifier(s, zone, ex.id, "mod-nope", T0).ok).toBe(false);
    expect(fitExtractorModifier(s, zone, ex.id, "mod-seal", T0).ok).toBe(true);
    expect(fitExtractorModifier(s, zone, ex.id, null, T0).ok).toBe(true);
    expect(ex.modifier).toBeNull();
  });
});

describe("uproot — pick it up and plant it again", () => {  test("whole unburned packs come back; the burned cell is spent; the hopper banks to the pool", () => {
    const { s, works, ex } = plantedState();
    tickExtractors(s, zone, T0 + 1 * H, 1_000); // 1h into cell one, yield in the hopper
    const batteriesBefore = s.resources.battery;
    expect(uprootExtractor(s, zone, ex.id, T0 + 1 * H).ok).toBe(true);
    expect(works.extractors.length).toBe(0);
    expect(s.resources.battery).toBe(batteriesBefore + EXTRACTOR_RACK_CELLS - 1);
    const dep = siteGroundDeposits(zone)[0];
    expect(sitePoolBalance(works.pool, dep.kind)).toBeGreaterThan(0);
  });
});

describe("the Extraction research line — the Lab's own flow", () => {
  test("appoint, study, resolve: the level lands in techsResearched and the gains table moves", async () => {
    const { advance, beginResearch } = await import("./engine");
    const { extractionLevel } = await import("./research");
    const s = freshState();
    s.codices = 50;
    const leader = s.leaders.find((l) => l.status === "active" && !l.assignment);
    expect(leader).toBeDefined();
    // Out of order refuses: level 2 before level 1.
    expect(beginResearch(s, "extraction_2", leader!.id, T0).ok).toBe(false);
    const begun = beginResearch(s, "extraction_1", leader!.id, T0);
    expect(begun.ok).toBe(true);
    expect(s.codices).toBe(46); // 4 codices — the ladder's first rung
    advance(s, T0 + 10 * 60_000); // well past the 40 s rung (leader-shortened)
    expect(extractionLevel(s.techsResearched)).toBe(1);
    expect(extractionGains(1).hoursPerPack).toBe(2.5);
  });
});
