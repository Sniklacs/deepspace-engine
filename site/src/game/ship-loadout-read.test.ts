import { describe, expect, test as it } from "bun:test";
import { shipLoadoutRead, type ShipLoadoutHolder } from "./ship-loadout-read";
import { applyVehicleFit, ensureVehicleFits } from "./vehicle-loadouts";

function holder(extra: Partial<ShipLoadoutHolder> = {}): ShipLoadoutHolder {
  return {
    resources: { hazmat: 10, mechkit: 5, skmech: 2, armorkit: 10, supplies: 100 },
    leaders: [{ id: "lead-1", specialty: "pilot" }],
    earnedHeroes: [{ id: "hero-1" }],
    worldMap: { shipyard: { ships: [{ class: "scout" }] } },
    techsResearched: [],
    ...extra,
  } as ShipLoadoutHolder;
}

describe("shipLoadoutRead — the ship as fitted", () => {
  it("a bare scout reads at the law's numbers", () => {
    const r = shipLoadoutRead(holder());
    expect(r.cls).toBe("scout");
    expect(r.gunKind).toBeNull();
    expect(r.mass.total).toBe(40);
    expect(r.topSpeedMph).toBeCloseTo(300, 5);
    expect(r.hullMaxPts).toBe(500);
    expect(r.standing).toBe(false);
    expect(r.holdCapacity).toBeGreaterThan(0);
    expect(r.rackCapacity).toBe(16);
  });

  it("fitting plating moves mass, hull, and speed together", () => {
    const h = holder();
    const res = applyVehicleFit(h, "ship", { type: "fit-plating", tier: 2 }, { atBase: true });
    expect(res.ok).toBe(true);
    const r = shipLoadoutRead(h);
    expect(r.hullTier).toBe(2);
    expect(r.mass.plating).toBe(12);
    expect(r.mass.total).toBe(52);
    expect(r.hullMaxPts).toBe(1000);
    expect(r.topSpeedMph).toBeCloseTo(300 * (1 - 0.06 * 2), 5);
  });

  it("a fitted chaingun (backed by its rack pack) adds its mass", () => {
    const h = holder({ turretPacks: { packs: { chaingun: 1 }, building: [], fielded: [] } });
    expect(applyVehicleFit(h, "ship", { type: "load-rack", item: { type: "pack", id: "chaingun" }, qty: 1 }, { atBase: true }).ok).toBe(true);
    expect(applyVehicleFit(h, "ship", { type: "fit-gun", kind: "chaingun" }, { atBase: true }).ok).toBe(true);
    const r = shipLoadoutRead(h);
    expect(r.gunKind).toBe("chaingun");
    expect(r.gunBacked).toBe(true);
    expect(r.mass.gun).toBe(8);
    expect(r.mass.total).toBe(48);
  });

  it("an unbacked fitted gun falls back to her own gun in the read (the judge's truth)", () => {
    const h = holder();
    // Fit the record directly (a legacy/unbacked state): the pack is
    // not on the rack, so the mount cannot bear the kind.
    ensureVehicleFits(h).ship.gunKind = "chaingun";
    const r = shipLoadoutRead(h);
    expect(r.fitGunKind).toBe("chaingun");
    expect(r.gunKind).toBeNull();
    expect(r.mass.gun).toBe(0);
  });

  it("belt hold units and the buggy aboard move the mass", () => {
    const h = holder({ recovery: { buggyAboardShip: { at: 1 } } });
    const r = shipLoadoutRead(h, { holdUnits: 1000 });
    expect(r.holdUnits).toBe(1000);
    expect(r.mass.cargo).toBe(20);
    expect(r.mass.buggy).toBe(25);
    expect(r.mass.total).toBe(40 + 20 + 25);
  });

  it("the modifier seam multiplier reaches the mass", () => {
    const r = shipLoadoutRead(holder(), { massMult: 0.8 });
    expect(r.mass.total).toBe(32);
  });

  it("stations read off the fit record", () => {
    const h = holder();
    expect(applyVehicleFit(h, "ship", { type: "seat", heroId: "lead-1" }, { atBase: true }).ok).toBe(true);
    const r = shipLoadoutRead(h);
    expect(r.pilotId).toBe("lead-1");
    expect(r.stations.find((s) => s.station === "pilot")?.heroId).toBe("lead-1");
    expect(r.stations.find((s) => s.station === "engineer")?.heroId).toBeNull();
  });
});
