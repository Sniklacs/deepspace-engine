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
import { applyVehicleFit, ensureVehicleFits, packsOnPersonOf, PERSON_PACK_CAP } from "./vehicle-loadouts";
import { resolvePackBuilds, turretPackStateOf } from "./turret-packs";
import {
  EXTRACTOR_PACK_KIND,
  EXTRACTOR_PACK_SPEC,
  consumeCarriedExtractorPack,
  extractorPackLedger,
  extractorPacksCarried,
  extractorPacksHeld,
  extractorPacksOnPerson,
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

// THE BACK (belt loop repair, Nov 12 2026): the owner's first belt
// walk — a pack taken off the rack vanished into colony inventory,
// unplantable and invisible. The person-level carry is the fix:
// take it onto his back and it rides HIM, named, reversible, and
// planting spends from the back first.
describe("the back — the pack rides the man", () => {
  const CTX = { atBase: true, moving: false };
  function carriedState(): GameState {
    const s = richState();
    s.turretPacks = { packs: { extractor: 2 }, building: [], fielded: [] };
    ensureVehicleFits(s).ship.rack.push({ type: "pack", id: EXTRACTOR_PACK_KIND, qty: 1 });
    return s;
  }

  test("take from the rack MOVES the claim: rack empties, back fills, inventory untouched", () => {
    const s = carriedState();
    const r = applyVehicleFit(s, "ship", { type: "take-pack-person", item: { type: "pack", id: EXTRACTOR_PACK_KIND }, from: "rack" }, CTX);
    expect(r.ok).toBe(true);
    expect(extractorPacksCarried(s).ship).toBe(0);
    expect(extractorPacksOnPerson(s)).toBe(1);
    // A claim moved — the inventory count itself is unspent.
    expect(extractorPacksHeld(s)).toBe(2);
  });

  test("take from inventory adds the claim without touching any rack", () => {
    const s = carriedState();
    const r = applyVehicleFit(s, "ship", { type: "take-pack-person", item: { type: "pack", id: EXTRACTOR_PACK_KIND }, from: "inventory" }, CTX);
    expect(r.ok).toBe(true);
    expect(extractorPacksOnPerson(s)).toBe(1);
    expect(extractorPacksCarried(s).ship).toBe(1);
  });

  test("the back has a cap, and the refusal names it", () => {
    const s = richState();
    s.turretPacks = { packs: { extractor: 9 }, building: [], fielded: [] };
    for (let i = 0; i < PERSON_PACK_CAP; i++) {
      const r = applyVehicleFit(s, "ship", { type: "take-pack-person", item: { type: "pack", id: EXTRACTOR_PACK_KIND }, from: "inventory" }, CTX);
      expect(r.ok).toBe(true);
    }
    const over = applyVehicleFit(s, "ship", { type: "take-pack-person", item: { type: "pack", id: EXTRACTOR_PACK_KIND }, from: "inventory" }, CTX);
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.error).toContain("back is full");
    expect(extractorPacksOnPerson(s)).toBe(PERSON_PACK_CAP);
  });

  test("stow reverses the take — the pack is back on the named rack", () => {
    const s = carriedState();
    applyVehicleFit(s, "ship", { type: "take-pack-person", item: { type: "pack", id: EXTRACTOR_PACK_KIND }, from: "rack" }, CTX);
    const r = applyVehicleFit(s, "ship", { type: "stow-pack-person", item: { type: "pack", id: EXTRACTOR_PACK_KIND } }, CTX);
    expect(r.ok).toBe(true);
    expect(extractorPacksOnPerson(s)).toBe(0);
    expect(extractorPacksCarried(s).ship).toBe(1);
  });

  test("the spend order is back, then ship, then buggy", () => {
    const s = richState();
    s.turretPacks = { packs: { extractor: 3 }, building: [], fielded: [] };
    const fits = ensureVehicleFits(s);
    fits.ship.rack.push({ type: "pack", id: EXTRACTOR_PACK_KIND, qty: 1 });
    fits.buggy.rack.push({ type: "pack", id: EXTRACTOR_PACK_KIND, qty: 1 });
    packsOnPersonOf(s)[EXTRACTOR_PACK_KIND] = 1;
    expect(consumeCarriedExtractorPack(s)).toBe("person");
    expect(consumeCarriedExtractorPack(s)).toBe("ship");
    expect(consumeCarriedExtractorPack(s)).toBe("buggy");
    expect(consumeCarriedExtractorPack(s)).toBeNull();
    expect(extractorPacksHeld(s)).toBe(0);
  });

  test("a pack on his back plants — the owner's road, walked in the small", () => {
    const s = richState();
    beginSiteVisit(s, zone, null, T0);
    ensureSiteWorks(s, zone.id, T0).setupUntil = T0;
    s.turretPacks = { packs: { extractor: 1 }, building: [], fielded: [] };
    const take = applyVehicleFit(s, "ship", { type: "take-pack-person", item: { type: "pack", id: EXTRACTOR_PACK_KIND }, from: "inventory" }, CTX);
    expect(take.ok).toBe(true);
    const dep = siteGroundDeposits(zone)[0];
    const r = plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0);
    expect(r.ok).toBe(true);
    expect(extractorPacksOnPerson(s)).toBe(0);
    expect(extractorPacksHeld(s)).toBe(0);
  });

  test("the refusal names the back as one of the roads", () => {
    const s = richState();
    beginSiteVisit(s, zone, null, T0);
    ensureSiteWorks(s, zone.id, T0).setupUntil = T0;
    s.turretPacks = { packs: { extractor: 1 }, building: [], fielded: [] };
    const dep = siteGroundDeposits(zone)[0];
    const r = plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("on your back");
  });
});
