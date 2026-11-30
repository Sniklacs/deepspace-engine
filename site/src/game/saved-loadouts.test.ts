// saved-loadouts.test.ts — the saved-loadout build's pins (Nov 26
// 2026): the preset book gains RENAME and the formation book's
// discipline (names to 40 characters, the book capped at 25), judged
// through the same one change door the surfaces speak. Save/apply
// whole-swap law itself is pinned in vehicle-loadouts.test.ts.
import { describe, expect, test } from "bun:test";
import {
  applyPreset,
  applyVehicleFit,
  emptyVehicleLoadouts,
  ensureVehicleFits,
  fitOf,
  loadRack,
  PRESET_CAP,
  PRESET_NAME_MAX,
  RACK_RESOURCE_IDS,
  rackCount,
  renamePreset,
  savePreset,
  unloadRack,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import { CRATE_RESOURCE_IDS } from "./crates";

const BASE = { atBase: true } as const;

function makeHolder(over: Partial<VehicleFitHolder> = {}): VehicleFitHolder {
  return {
    resources: { hazmat: 4, mechkit: 2, skmech: 1, armorkit: 6, supplies: 500 },
    turretPacks: { packs: { "thunder-turret": 1, "plasma-lance": 1, trebuchet: 1, chaingun: 1 }, building: [], fielded: [] },
    ...over,
  };
}

/** A holder whose ship wears a small fit worth naming. The command
 *  ship is a Scout: the chaingun is the one gun she may be fitted
 *  with, and it stands backed by its pack riding her rack. */
function fittedHolder(): VehicleFitHolder {
  const h = makeHolder();
  loadRack(h, "ship", { type: "pack", id: "chaingun" }, 1);
  applyVehicleFit(h, "ship", { type: "fit-gun", kind: "chaingun" }, BASE);
  loadRack(h, "ship", { type: "resource", id: "mechkit" }, 1);
  return h;
}

describe("rename-preset", () => {
  test("the name moves, the fit and the book's order stand", () => {
    const h = fittedHolder();
    expect(savePreset(h, "ship", "First").ok).toBe(true);
    expect(savePreset(h, "ship", "Second").ok).toBe(true);
    const before = fitOf(h, "ship").presets["First"];
    const r = renamePreset(h, "ship", "First", "Harbor Fit");
    expect(r.ok).toBe(true);
    const presets = fitOf(h, "ship").presets;
    expect(Object.keys(presets)).toEqual(["Harbor Fit", "Second"]);
    expect(presets["Harbor Fit"]).toEqual(before);
    // And the renamed preset still applies whole under its new name.
    applyVehicleFit(h, "ship", { type: "fit-gun", kind: null }, BASE);
    expect(applyPreset(h, "ship", "Harbor Fit", BASE).ok).toBe(true);
    expect(fitOf(h, "ship").gunKind).toBe("chaingun");
  });

  test("rename rides the one change door", () => {
    const h = fittedHolder();
    expect(savePreset(h, "ship", "Old Name").ok).toBe(true);
    const r = applyVehicleFit(h, "ship", { type: "rename-preset", name: "Old Name", to: "New Name" }, BASE);
    expect(r.ok).toBe(true);
    expect(Object.keys(fitOf(h, "ship").presets)).toEqual(["New Name"]);
  });

  test("a taken name is refused, never merged; a missing one is refused", () => {
    const h = fittedHolder();
    savePreset(h, "ship", "Alpha");
    savePreset(h, "ship", "Beta");
    const clash = renamePreset(h, "ship", "Alpha", "Beta");
    expect(clash.ok).toBe(false);
    expect(Object.keys(fitOf(h, "ship").presets)).toEqual(["Alpha", "Beta"]);
    expect(renamePreset(h, "ship", "Ghost", "New").ok).toBe(false);
    // Same name is a standing no-op, not an error.
    expect(renamePreset(h, "ship", "Alpha", "Alpha").ok).toBe(true);
    expect(renamePreset(h, "ship", "Alpha", "   ").ok).toBe(false);
  });
});

describe("supplies ride the rack (defect fix, Nov 26 2026)", () => {
  test("supplies load, save into a preset, and the apply judges them whole", () => {
    const h = fittedHolder();
    // Supplies were missing from RACK_RESOURCE_IDS — the rack refused
    // them at the validator and the panel never listed them.
    expect(loadRack(h, "ship", { type: "resource", id: "supplies" }, 10).ok).toBe(true);
    expect(rackCount(fitOf(h, "ship"), "resource", "supplies")).toBe(10);
    expect(savePreset(h, "ship", "Feed Run").ok).toBe(true);
    expect(unloadRack(h, "ship", { type: "resource", id: "supplies" }, 10).ok).toBe(true);
    // Stores drained: the preset can't be made whole — nothing swaps,
    // and the ledger names Supplies as the short.
    h.resources.supplies = 0;
    const short = applyPreset(h, "ship", "Feed Run", BASE);
    expect(short.ok).toBe(false);
    expect(short.ledger?.some((l) => l.label === "Supplies" && l.need === 10 && l.short === 10)).toBe(true);
    expect(rackCount(fitOf(h, "ship"), "resource", "supplies")).toBe(0);
    // Stores restored: the swap lands whole, supplies aboard.
    h.resources.supplies = 500;
    expect(applyPreset(h, "ship", "Feed Run", BASE).ok).toBe(true);
    expect(rackCount(fitOf(h, "ship"), "resource", "supplies")).toBe(10);
  });
});

describe("EVERYTHING LOADABLE — the twin lists stay honest (resume, Nov 26 2026)", () => {
  test("RACK_RESOURCE_IDS and CRATE_RESOURCE_IDS are the same set", () => {
    // The list is declared in vehicle-loadouts.ts because crates.ts
    // imports that module; this pin is the only thing keeping the
    // twins from drifting apart again.
    expect([...RACK_RESOURCE_IDS].sort()).toEqual([...CRATE_RESOURCE_IDS].sort());
  });

  test("the widened goods actually ride the rack — embers, fuel, warplate", () => {
    const h = makeHolder({ resources: { embers: 40, gas: 12, warplate: 3 } });
    expect(loadRack(h, "buggy", { type: "resource", id: "embers" }, 5).ok).toBe(true);
    expect(loadRack(h, "buggy", { type: "resource", id: "gas" }, 2).ok).toBe(true);
    expect(loadRack(h, "buggy", { type: "resource", id: "warplate" }, 1).ok).toBe(true);
    expect(rackCount(fitOf(h, "buggy"), "resource", "embers")).toBe(5);
    expect(h.resources.embers).toBe(35);
    expect(h.resources.gas).toBe(10);
    expect(h.resources.warplate).toBe(2);
    expect(unloadRack(h, "buggy", { type: "resource", id: "embers" }, 5).ok).toBe(true);
    expect(h.resources.embers).toBe(40);
  });
});

describe("preset discipline — the formation book's law, mirrored", () => {
  test("names run to 40 characters and no further", () => {
    const h = fittedHolder();
    const at = "x".repeat(PRESET_NAME_MAX);
    const over = "x".repeat(PRESET_NAME_MAX + 1);
    expect(savePreset(h, "ship", at).ok).toBe(true);
    expect(savePreset(h, "ship", over).ok).toBe(false);
    expect(renamePreset(h, "ship", at, over).ok).toBe(false);
    expect(renamePreset(h, "ship", at, "y".repeat(PRESET_NAME_MAX)).ok).toBe(true);
  });

  test("the book holds 25 — a 26th new name is refused, standing names still save and rename", () => {
    const h = fittedHolder();
    for (let i = 1; i <= PRESET_CAP; i++) {
      expect(savePreset(h, "ship", `Fit ${i}`).ok).toBe(true);
    }
    expect(savePreset(h, "ship", "One Too Many").ok).toBe(false);
    // Re-saving a standing name at the cap is a save, not a new entry.
    expect(savePreset(h, "ship", "Fit 1").ok).toBe(true);
    expect(renamePreset(h, "ship", "Fit 1", "Harbor Fit").ok).toBe(true);
    expect(Object.keys(fitOf(h, "ship").presets).length).toBe(PRESET_CAP);
  });

  test("the sanitizer sheds an over-long name and trims the book to its cap", () => {
    const fits = emptyVehicleLoadouts();
    const core = { gunKind: null, tier: 0, rack: [], hazardDuty: null, gunInstance: null, platingInstance: null, platingKind: "plate" as const, armorPoolPts: 0 };
    fits.ship.presets["z".repeat(PRESET_NAME_MAX + 5)] = { ...core };
    for (let i = 1; i <= PRESET_CAP + 2; i++) fits.ship.presets[`Fit ${i}`] = { ...core };
    const h = makeHolder({ vehicleFits: fits });
    const clean = ensureVehicleFits(h).ship.presets;
    expect(Object.keys(clean).length).toBe(PRESET_CAP);
    expect(clean["z".repeat(PRESET_NAME_MAX + 5)]).toBeUndefined();
    expect(clean["Fit 1"]).toBeDefined();
  });
});
