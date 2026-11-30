// THE EXTRACTOR PACK — the pins (owner, Nov 12 2026). The machine is
// a pack now: built in the Armory on the family's ledger + clock,
// held as a real inventory item, carried on a rack, and spent by the
// planting. Before this law, planting conjured the machine for free.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import type { GameState } from "./types";
import { getZone } from "./zones";
import { beginSiteVisit, ensureSiteWorks } from "./site-works";
import { siteGroundDeposits } from "./site-ground";
import { plantExtractor } from "./site-extractors";
import { applyVehicleFit, ensureVehicleFits } from "./vehicle-loadouts";
import { resolvePackBuilds, turretPackStateOf } from "./turret-packs";
import {
  EXTRACTOR_PACK_KIND,
  EXTRACTOR_PACK_SPEC,
  consumeCarriedExtractorPack,
  extractorPackLedger,
  extractorPacksCarried,
  extractorPacksHeld,
  startExtractorPackBuild,
} from "./extractor-pack";

const T0 = 1_700_000_000_000;
const zone = getZone("shard-fields");

function richState(): GameState {
  const s = newGame("PackTest", "draconians", T0);
  s.resources.supplies = 500;
  s.resources.warplate = 20;
  s.resources.plasma = 20;
  return s;
}

describe("build — the Armory bench law", () => {
  test("ledger reads hold / cost / left off the spec", () => {
    const s = richState();
    const l = extractorPackLedger(s.resources);
    expect(l.cost).toEqual(EXTRACTOR_PACK_SPEC.cost);
    expect(l.hold.supplies).toBe(500);
    expect(l.left.supplies).toBe(500 - EXTRACTOR_PACK_SPEC.cost.supplies);
    expect(l.left.warplate).toBe(20 - EXTRACTOR_PACK_SPEC.cost.warplate);
  });

  test("a build debits the stores, queues on the shared slots, and lands in inventory on its clock", () => {
    const s = richState();
    const packs = turretPackStateOf(s);
    const res = startExtractorPackBuild(packs, s.resources, T0);
    expect(res.ok).toBe(true);
    expect(s.resources.supplies).toBe(500 - EXTRACTOR_PACK_SPEC.cost.supplies);
    expect(packs.building).toHaveLength(1);
    expect(extractorPacksHeld({ turretPacks: packs })).toBe(0);
    // Not yet: the clock is the clock.
    resolvePackBuilds(packs, T0 + EXTRACTOR_PACK_SPEC.buildMs - 1);
    expect(extractorPacksHeld({ turretPacks: packs })).toBe(0);
    const landed = resolvePackBuilds(packs, T0 + EXTRACTOR_PACK_SPEC.buildMs);
    expect(landed).toEqual([EXTRACTOR_PACK_KIND]);
    expect(extractorPacksHeld({ turretPacks: packs })).toBe(1);
  });

  test("short stores refuse in plain words and debit nothing", () => {
    const s = richState();
    s.resources.warplate = 0;
    const packs = turretPackStateOf(s);
    const res = startExtractorPackBuild(packs, s.resources, T0);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("short");
    expect(s.resources.supplies).toBe(500);
    expect(packs.building).toHaveLength(0);
  });

  test("the Armory's two slots are shared with turret packs", () => {
    const s = richState();
    const packs = turretPackStateOf(s);
    packs.building.push({ kind: "chaingun", readyAt: T0 + 60_000 }, { kind: "trebuchet", readyAt: T0 + 60_000 });
    const res = startExtractorPackBuild(packs, s.resources, T0);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("slots are full");
  });
});

describe("carry — the rack is the road", () => {
  test("an inventory pack loads onto the ship's rack through the rack verb", () => {
    const s = richState();
    s.turretPacks = { packs: { extractor: 2 }, building: [], fielded: [] };
    const r = applyVehicleFit(s, "ship", { type: "load-rack", item: { type: "pack", id: EXTRACTOR_PACK_KIND }, qty: 1 }, { atBase: true, moving: false });
    expect(r.ok).toBe(true);
    expect(extractorPacksCarried(s)).toEqual({ ship: 1, buggy: 0 });
    // Manifest semantics, the family's own: loading does not debit the
    // inventory count — the spend happens at the planting.
    expect(extractorPacksHeld(s)).toBe(2);
    const off = applyVehicleFit(s, "ship", { type: "unload-rack", item: { type: "pack", id: EXTRACTOR_PACK_KIND }, qty: 1 }, { atBase: true, moving: false });
    expect(off.ok).toBe(true);
    expect(extractorPacksCarried(s).ship).toBe(0);
  });

  test("loading more than inventory holds refuses with the ledger", () => {
    const s = richState();
    s.turretPacks = { packs: {}, building: [], fielded: [] };
    const r = applyVehicleFit(s, "ship", { type: "load-rack", item: { type: "pack", id: EXTRACTOR_PACK_KIND }, qty: 1 }, { atBase: true, moving: false });
    expect(r.ok).toBe(false);
    expect(r.error).toContain("Extractor Pack");
  });
});

describe("plant — the pack is the price", () => {
  function standingState(): GameState {
    const s = richState();
    beginSiteVisit(s, zone, null, T0);
    ensureSiteWorks(s, zone.id, T0).setupUntil = T0;
    return s;
  }

  test("no carried pack: planting refuses and names the whole road", () => {
    const s = standingState();
    s.turretPacks = { packs: { extractor: 1 }, building: [], fielded: [] };
    const dep = siteGroundDeposits(zone)[0];
    const r = plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("No extractor pack aboard");
    // The uncarried pack is untouched.
    expect(extractorPacksHeld(s)).toBe(1);
  });

  test("a carried pack plants the machine and is spent — inventory and rack both drop", () => {
    const s = standingState();
    s.turretPacks = { packs: { extractor: 1 }, building: [], fielded: [] };
    ensureVehicleFits(s).ship.rack.push({ type: "pack", id: EXTRACTOR_PACK_KIND, qty: 1 });
    const dep = siteGroundDeposits(zone)[0];
    const r = plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0);
    expect(r.ok).toBe(true);
    expect(r.ok && r.extractor?.depositIdx).toBe(0);
    expect(extractorPacksHeld(s)).toBe(0);
    expect(extractorPacksCarried(s)).toEqual({ ship: 0, buggy: 0 });
  });

  test("a refused planting (too far off the deposit) never spends the pack", () => {
    const s = standingState();
    s.turretPacks = { packs: { extractor: 1 }, building: [], fielded: [] };
    ensureVehicleFits(s).buggy.rack.push({ type: "pack", id: EXTRACTOR_PACK_KIND, qty: 1 });
    const dep = siteGroundDeposits(zone)[0];
    const r = plantExtractor(s, zone, 0, { x: dep.x + 500, z: dep.z + 500 }, T0);
    expect(r.ok).toBe(false);
    expect(extractorPacksHeld(s)).toBe(1);
    expect(extractorPacksCarried(s).buggy).toBe(1);
  });

  test("the buggy's rack carries too — the spend reads ship first, then buggy", () => {
    const s = richState();
    s.turretPacks = { packs: { extractor: 1 }, building: [], fielded: [] };
    ensureVehicleFits(s).buggy.rack.push({ type: "pack", id: EXTRACTOR_PACK_KIND, qty: 1 });
    expect(consumeCarriedExtractorPack(s)).toBe("buggy");
    expect(consumeCarriedExtractorPack(s)).toBeNull();
  });
});
