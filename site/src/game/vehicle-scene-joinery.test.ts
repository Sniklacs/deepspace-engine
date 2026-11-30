// vehicle-scene-joinery.test.ts — the joinery's own pins (Nov 6
// 2026): what the loadout build left as its seam 1, proven at the
// seams this build actually wires —
//   · a fit made IN THE FIELD (the window at the machine: stopped,
//     driver seated, hands skilled, packs aboard) is the record a
//     scene spawn dresses the machine from: field fit == spawned fit;
//   · re-dressing a standing machine from a changed record touches
//     the fit fields only — position and speed carry on;
//   · the radial wheel's motion snapshot rides the window props to
//     the fitting window (the store round-trip the host reads).
// The verb, the gates and the apply writers themselves are pinned in
// vehicle-loadouts.test.ts; the live scene (prompt → wheel → window
// → drive) is proven by flow-check/vehicle-joinery-drive.mjs.
import { describe, expect, test } from "bun:test";
import {
  applyBuggyFit,
  applyShipFit,
  applyVehicleFit,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import { createBuggy } from "./ground/vehicles";
import { createShip, shipHullMax } from "./ground/ship-flight";
import { openWindow, resetWindows, windowSnapshot } from "./windows/window-store";

function makeHolder(over: Partial<VehicleFitHolder> = {}): VehicleFitHolder {
  return {
    resources: { hazmat: 4, mechkit: 2, skmech: 1, armorkit: 6, supplies: 500 },
    turretPacks: { packs: { "thunder-turret": 1, trebuchet: 1 }, building: [], fielded: [] },
    leaders: [
      { id: "leader-eng", specialty: "engineer" },
      { id: "leader-tac", specialty: "tactician" },
    ],
    earnedHeroes: [{ id: "hero-1" }, { id: "hero-2" }],
    prologue: { heroes: [{ id: "hero-1" }, { id: "hero-2" }] },
    ...over,
  };
}

const FIELD = { atBase: false, moving: false } as const;
const BASE = { atBase: true } as const;

describe("field fit == spawned fit (the scene spawn reads the same record)", () => {
  test("a buggy fitted at her own side spawns carrying the gun, the plate and the rack", () => {
    const h = makeHolder();
    // The field sequence the window at the machine walks: seat the
    // engineer, load the hands' kit and the gun's pack, plate kits
    // aboard — then the refits pass the field gates in order.
    expect(applyVehicleFit(h, "buggy", { type: "seat", heroId: "leader-eng" }, FIELD).ok).toBe(true);
    expect(applyVehicleFit(h, "buggy", { type: "load-rack", item: { type: "resource", id: "skmech" }, qty: 1 }, FIELD).ok).toBe(true);
    expect(applyVehicleFit(h, "buggy", { type: "load-rack", item: { type: "pack", id: "thunder-turret" }, qty: 1 }, FIELD).ok).toBe(true);
    expect(applyVehicleFit(h, "buggy", { type: "load-rack", item: { type: "resource", id: "armorkit" }, qty: 2 }, FIELD).ok).toBe(true);
    expect(applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, FIELD).ok).toBe(true);
    expect(applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 2 }, FIELD).ok).toBe(true);

    // THE SPAWN — the exact composition the ground loop runs.
    const b = createBuggy(6, 6, 0);
    applyBuggyFit(b, h);
    expect(b.mountKind).toBe("thunder-turret");
    expect(b.platingTier).toBe(2);
    expect(b.carriedKind).toBe("thunder-turret");
  });

  test("a ship seated at her own side spawns with her pilot and her plated hull", () => {
    const h = makeHolder();
    expect(applyVehicleFit(h, "ship", { type: "load-rack", item: { type: "resource", id: "armorkit" }, qty: 1 }, BASE).ok).toBe(true);
    expect(applyVehicleFit(h, "ship", { type: "fit-plating", tier: 1 }, BASE).ok).toBe(true);
    // The seat is taken standing at the hull — a field change.
    expect(applyVehicleFit(h, "ship", { type: "seat", heroId: "hero-2" }, FIELD).ok).toBe(true);

    const s = createShip(-9, 6, 0, "helm-hero");
    applyShipFit(s, h);
    expect(s.pilotHeroId).toBe("hero-2");
    expect(s.hullTier).toBe(1);
    expect(shipHullMax(s)).toBeGreaterThan(1);
  });

  test("re-dressing a standing machine from a changed record leaves her where she rolls", () => {
    const h = makeHolder();
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "leader-eng" }, FIELD);
    // Field work runs on packs: the skmech pack rides aboard too.
    applyVehicleFit(h, "buggy", { type: "load-rack", item: { type: "resource", id: "skmech" }, qty: 1 }, FIELD);
    applyVehicleFit(h, "buggy", { type: "load-rack", item: { type: "resource", id: "armorkit" }, qty: 2 }, FIELD);
    const b = createBuggy(6, 6, 0);
    applyBuggyFit(b, h);
    expect(b.platingTier ?? 0).toBe(0);
    // She drove off; then the record changed (plate fitted at the
    // window) and the scene re-dresses her in place.
    b.x = 42;
    b.z = -17;
    b.speed = 3;
    expect(applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 2 }, FIELD).ok).toBe(true);
    applyBuggyFit(b, h);
    expect(b.platingTier).toBe(2);
    expect(b.x).toBe(42);
    expect(b.z).toBe(-17);
    expect(b.speed).toBe(3);
  });
});

describe("the wheel's motion snapshot reaches the fitting window", () => {
  test("window props carry vehicleMoving through the store, per machine", () => {
    resetWindows();
    const id = openWindow("vehicle-fit", {
      key: "buggy",
      titleKey: "vehicle.windowTitle",
      titleFallback: "Doom Buggy — loadout",
      props: { vehicleId: "buggy", vehicleSection: "gun", vehicleMoving: true },
    });
    const win = windowSnapshot().windows.find((w) => w.id === id);
    expect(win?.props.vehicleId).toBe("buggy");
    expect(win?.props.vehicleMoving).toBe(true);
    resetWindows();
    const still = openWindow("vehicle-fit", {
      key: "ship",
      titleKey: "vehicle.windowTitle",
      titleFallback: "Ship — loadout",
      props: { vehicleId: "ship", vehicleSection: "crew", vehicleMoving: false },
    });
    const win2 = windowSnapshot().windows.find((w) => w.id === still);
    expect(win2?.props.vehicleId).toBe("ship");
    expect(win2?.props.vehicleMoving).toBe(false);
    resetWindows();
  });
});
