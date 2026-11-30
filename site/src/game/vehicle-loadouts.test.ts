// vehicle-loadouts.test.ts — the fitting build's pins: fits come only
// from what the colony owns (with the ledger on every refusal), the
// judges READ the fits (gun, plate, hull, pilot), the field-refit
// gates stand in the owner's order, the rack's capacity is a wall,
// readiness names its shorts, and the Appointed Keeper asks twice
// and then draws — attributed, capped at the shortfall.
import { describe, expect, test } from "bun:test";
import {
  applyBuggyFit,
  applyPreset,
  applyShipFit,
  applyVehicleFit,
  dailyRackReport,
  ensureVehicleFits,
  fitOf,
  fittedShipPilotMultipliers,
  keeperAttend,
  loadRack,
  mountBacked,
  rackCount,
  rackReadiness,
  refitHands,
  savePreset,
  unloadRack,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import { awardMechXp, hasMechanicalSkill, mechLevelOf } from "./mech-skills";
import {
  BUGGY_GUN_DMG,
  BUGGY_TOP_SPEED_MS,
  GUN_FEED_FACTORY,
  GUN_FEED_PER_SHOT,
  buggyFeedSupplies,
  buggyGunFire,
  buggyGunRefusal,
  buggyTopSpeedMs,
  createBuggy,
  mountProfileFor,
  stepBuggy,
  type GroundFigure,
} from "./ground/vehicles";
import {
  SHIP_TOP_SPEED_MS,
  createShip,
  shipFireAtFigure,
  shipGunProfile,
  shipHullMax,
  shipTakeHit,
  stepShip,
  takeOff,
} from "./ground/ship-flight";
import { pilotMultipliersOf } from "./pilot-skills";

function makeHolder(over: Partial<VehicleFitHolder> = {}): VehicleFitHolder {
  return {
    resources: { hazmat: 4, mechkit: 2, skmech: 1, armorkit: 6, supplies: 500 },
    turretPacks: { packs: { "thunder-turret": 1, "plasma-lance": 1, trebuchet: 1, chaingun: 1 }, building: [], fielded: [] },
    leaders: [
      { id: "leader-eng", specialty: "engineer" },
      { id: "leader-tac", specialty: "tactician" },
    ],
    earnedHeroes: [{ id: "hero-1" }, { id: "hero-2" }],
    prologue: { heroes: [{ id: "hero-1" }, { id: "hero-2" }, { id: "hero-fallen", fate: "fallen" }] },
    ...over,
  };
}

const BASE = { atBase: true } as const;
const FIELD = { atBase: false } as const;

describe("fit from owned only — refusals carry the ledger", () => {
  test("a gun whose pack is not on the rack refuses, naming NEED / HAVE / SHORT", () => {
    const h = makeHolder();
    const r = applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, BASE);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("load it on the rack first")).toBe(true);
    expect(r.ledger?.[0]).toEqual({ label: "Thunder Turret pack on the rack", need: 1, have: 0, short: 1 });
    expect(fitOf(h, "buggy").gunKind).toBeNull();
  });

  test("a gun with no pack anywhere refuses toward the Armory", () => {
    const h = makeHolder({ turretPacks: { packs: {}, building: [], fielded: [] } });
    loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1); // refuses too — nothing to load
    const r = applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, BASE);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("build one in the Armory")).toBe(true);
  });

  test("loading gear past the stores refuses with the exact short", () => {
    const h = makeHolder();
    const r = loadRack(h, "buggy", { type: "resource", id: "hazmat" }, 5);
    expect(r.ok).toBe(false);
    expect(r.ledger?.[0]).toEqual({ label: "Hazmat suits", need: 5, have: 4, short: 1 });
  });

  test("loading packs past the inventory count refuses", () => {
    const h = makeHolder();
    const r = loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 2);
    expect(r.ok).toBe(false);
    expect(r.ledger?.[0].short).toBe(1);
  });

  test("a kind with no figure-shooting gun cannot ride the mount", () => {
    const h = makeHolder({ turretPacks: { packs: { "supply-turret": 1 }, building: [], fielded: [] } });
    expect(loadRack(h, "buggy", { type: "pack", id: "supply-turret" }, 1).ok).toBe(true);
    const r = applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "supply-turret" }, BASE);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("no gun that shoots at figures")).toBe(true);
  });

  test("gear really moves: stores fall on load, rise on unload; packs stay intents", () => {
    const h = makeHolder();
    expect(loadRack(h, "buggy", { type: "resource", id: "hazmat" }, 2).ok).toBe(true);
    expect(h.resources.hazmat).toBe(2);
    expect(unloadRack(h, "buggy", { type: "resource", id: "hazmat" }, 2).ok).toBe(true);
    expect(h.resources.hazmat).toBe(4);
    expect(loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1).ok).toBe(true);
    expect(h.turretPacks && "packs" in h.turretPacks ? (h.turretPacks as { packs: Record<string, number> }).packs["thunder-turret"] : 0).toBe(1);
  });
});

describe("the judges read the fit", () => {
  test("a fitted thunder mount out-damages and out-reaches the factory chaingun", () => {
    const h = makeHolder();
    loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1);
    expect(applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, BASE).ok).toBe(true);
    const b = createBuggy(0, 0, 0);
    applyBuggyFit(b, h);
    expect(b.mountKind).toBe("thunder-turret");
    const profile = mountProfileFor("thunder-turret")!;
    expect(profile.dmg).toBeGreaterThan(BUGGY_GUN_DMG);
    // At 130 m the factory gun (120 m) refuses; the thunder mount fires.
    const far: GroundFigure = { id: "f1", x: 130, z: 0, hp01: 1 };
    const bare = createBuggy(0, 0, 0);
    expect(buggyGunFire(bare, far).fired).toBe(false);
    const before = far.hp01;
    const shot = buggyGunFire(b, far);
    expect(shot.fired).toBe(true);
    expect(before - far.hp01).toBeCloseTo(profile.dmg, 5);
  });

  test("a mount whose backing pack is spent elsewhere falls back to the factory gun", () => {
    const h = makeHolder();
    loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1);
    applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, BASE);
    expect(mountBacked(h, "buggy")).toBe(true);
    // The pack is deployed by another chair — the count is spent.
    (h.turretPacks as { packs: Record<string, number> }).packs["thunder-turret"] = 0;
    expect(mountBacked(h, "buggy")).toBe(false);
    const b = createBuggy(0, 0, 0);
    applyBuggyFit(b, h);
    expect(b.mountKind).toBeNull(); // the judge fires what's TRUE
    expect(fitOf(h, "buggy").gunKind).toBe("thunder-turret"); // the record keeps the fit
  });

  test("plating taxes the buggy's pace in the judge, and kits move both ways", () => {
    const h = makeHolder();
    expect(applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 2 }, BASE).ok).toBe(true);
    expect(h.resources.armorkit).toBe(4);
    const b = createBuggy(0, 0, 0);
    applyBuggyFit(b, h);
    expect(buggyTopSpeedMs(b)).toBeCloseTo(BUGGY_TOP_SPEED_MS * 0.84, 5);
    for (let i = 0; i < 400; i++) stepBuggy(b, { throttle: 1, steer: 0 }, 1 / 20, []);
    expect(b.speed).toBeGreaterThan(BUGGY_TOP_SPEED_MS * 0.84 * 0.96);
    expect(b.speed).toBeLessThan(BUGGY_TOP_SPEED_MS * 0.84 * 1.04);
    expect(applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 0 }, BASE).ok).toBe(true);
    expect(h.resources.armorkit).toBe(6); // kits came home
  });

  test("ship hull tiers raise her whole and tax her pace; she survives what downs a bare hull", () => {
    const h = makeHolder();
    expect(applyVehicleFit(h, "ship", { type: "fit-plating", tier: 2 }, BASE).ok).toBe(true);
    const s = createShip(0, 0, 0, "hero-1");
    applyShipFit(s, h);
    expect(shipHullMax(s)).toBeCloseTo(2.0, 5);
    expect(s.hull01).toBeCloseTo(2.0, 5); // fitted at rest, undamaged: topped to the new whole
    takeOff(s);
    s.altitudeM = 30;
    const hit = shipTakeHit(s, 1.5);
    expect(hit.down).toBe(false); // a bare hull (1.0) is DOWN under this
    expect(s.hull01).toBeCloseTo(0.5, 5);
    const pilot = pilotMultipliersOf(h, "hero-1");
    for (let i = 0; i < 400; i++) stepShip(s, { throttle: 1, pitch: 0, roll: 0 }, 1 / 20, pilot);
    expect(s.speed).toBeGreaterThan(SHIP_TOP_SPEED_MS * 0.88 * 0.94);
    expect(s.speed).toBeLessThan(SHIP_TOP_SPEED_MS * 0.88 * 1.02); // the base × 0.88, not the bare base
  });

  test("the Scout refuses a heavy gun (Nov 12 2026) — a trebuchet profile still prices in the judge, and the no-execution cap still binds", () => {
    const h = makeHolder();
    loadRack(h, "ship", { type: "pack", id: "trebuchet" }, 1);
    // THE LAW: the fitting door refuses — one gun, chaingun class.
    const refused = applyVehicleFit(h, "ship", { type: "fit-gun", kind: "trebuchet" }, BASE);
    expect(refused.ok).toBe(false);
    expect(refused.error).toContain("paper bag");
    // The judge's profile math is untouched machinery (the buggy's
    // cage derives the same way): a state NAMING the kind prices its
    // weight — the fit law governs the door, not the derivation.
    const s = createShip(0, 0, 0, "hero-1");
    applyShipFit(s, h);
    expect(s.gunKind).toBe(null); // the refused fit never stood
    s.gunKind = "trebuchet";
    expect(shipGunProfile(s).dmg).toBeCloseTo(0.09, 5); // 0.045 × (12/6)
    takeOff(s);
    s.altitudeM = 30;
    const wm: GroundFigure & { entrySoak: number } = { id: "wm", x: 0, z: 0, hp01: 1, aegis01: 2, warmonger: true, entrySoak: 3 };
    const pilot = pilotMultipliersOf(h, "hero-1");
    const r = shipFireAtFigure(s, wm, pilot, 0);
    expect(r.fired).toBe(true);
    expect(r.event && r.event.type !== undefined).toBe(true);
    expect(wm.aegis01).toBeCloseTo(2 - 0.09, 5); // aegis burned first, by the fitted weight
    // Even a maxed pilot cannot execute: raw 0.09 × 1.45 = 0.1305…
    // a heavier hypothetical still caps at 5% of entry soak (0.15).
    const s2 = createShip(0, 0, 0, "hero-1");
    applyShipFit(s2, h);
    s2.gunKind = "trebuchet"; // judge state named directly, as above
    takeOff(s2);
    s2.altitudeM = 30;
    const wm2: GroundFigure & { entrySoak: number } = { id: "wm2", x: 0, z: 0, hp01: 1, aegis01: 2, warmonger: true, entrySoak: 3 };
    const maxPilot = { level: 10, handling: 1.36, gunnery: 1.45, speed: 1.18 };
    shipFireAtFigure(s2, wm2, maxPilot, 0);
    expect(2 - (wm2.aegis01 ?? 0)).toBeCloseTo(0.09 * 1.45, 5);
    expect(2 - (wm2.aegis01 ?? 0) <= 0.15).toBe(true);
  });
});

describe("pilot seating drives the model's skill read", () => {
  test("change the seat and the multipliers the flight model receives change", () => {
    const h = makeHolder({ pilotSkills: { "hero-2": { xp: 450 } } });
    expect(applyVehicleFit(h, "ship", { type: "seat", heroId: "hero-2" }, BASE).ok).toBe(true);
    const seated = fittedShipPilotMultipliers(h);
    expect(seated.level).toBe(3);
    expect(seated.gunnery).toBeCloseTo(1.1, 5);
    expect(applyVehicleFit(h, "ship", { type: "seat", heroId: "hero-1" }, BASE).ok).toBe(true);
    const other = fittedShipPilotMultipliers(h);
    expect(other.level).toBe(1);
    expect(other.gunnery).toBe(1);
    // And applyShipFit writes the seat into the judge state.
    const s = createShip(0, 0, 0, "hero-1");
    applyVehicleFit(h, "ship", { type: "seat", heroId: "hero-2" }, BASE);
    applyShipFit(s, h);
    expect(s.pilotHeroId).toBe("hero-2");
  });

  test("only standing roster members can be seated — strangers and the fallen refuse", () => {
    const h = makeHolder();
    expect(applyVehicleFit(h, "ship", { type: "seat", heroId: "nobody" }, BASE).ok).toBe(false);
    expect(applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-fallen" }, BASE).ok).toBe(false);
    expect(applyVehicleFit(h, "buggy", { type: "seat", heroId: "leader-eng" }, BASE).ok).toBe(true); // a leader can drive
  });
});

describe("rack capacity is a wall", () => {
  test("the ninth item on the buggy's rack refuses with the room ledger", () => {
    const h = makeHolder({ resources: { hazmat: 20, mechkit: 0, skmech: 0, armorkit: 0, supplies: 0 } });
    expect(loadRack(h, "buggy", { type: "resource", id: "hazmat" }, 8).ok).toBe(true);
    const r = loadRack(h, "buggy", { type: "resource", id: "hazmat" }, 1);
    expect(r.ok).toBe(false);
    expect(r.ledger?.[0]).toEqual({ label: "Rack room (items)", need: 1, have: 0, short: 1 });
    expect(unloadRack(h, "buggy", { type: "resource", id: "hazmat" }, 1).ok).toBe(true);
    expect(loadRack(h, "buggy", { type: "resource", id: "hazmat" }, 1).ok).toBe(true);
  });
});

describe("field refit — the gates stand in the owner's order", () => {
  test("moving refuses first", () => {
    const h = makeHolder();
    const r = applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, { atBase: false, moving: true });
    expect(r.ok).toBe(false);
    expect(r.error?.includes("stop her first")).toBe(true);
  });

  test("no driver refuses", () => {
    const h = makeHolder();
    const r = applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, FIELD);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("No driver appointed")).toBe(true);
  });

  test("an unskilled driver with no skilled mechanics aboard refuses on skill", () => {
    const h = makeHolder();
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-1" }, BASE);
    loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1);
    loadRack(h, "buggy", { type: "resource", id: "mechkit" }, 1);
    expect(refitHands(h, "buggy").skilled).toBe(false);
    const r = applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, FIELD);
    expect(r.ok).toBe(false);
    expect(r.ledger?.[0]).toEqual({ label: "Mechanical skill aboard", need: 1, have: 0, short: 1 });
  });

  test("a skilled driver with no mechanics pack aboard refuses on the pack", () => {
    const h = makeHolder();
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "leader-eng" }, BASE); // engineer: skilled by trade
    loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1);
    const r = applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, FIELD);
    expect(r.ok).toBe(false);
    expect(r.ledger?.[0].label).toBe("Mechanics pack in the rack");
    expect(r.ledger?.[0].short).toBe(1);
  });

  test("the full gate passes — and the work seasons the driver", () => {
    const h = makeHolder();
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "leader-eng" }, BASE);
    loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1);
    loadRack(h, "buggy", { type: "resource", id: "mechkit" }, 1);
    const r = applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, FIELD);
    expect(r.ok).toBe(true);
    expect(h.mechSkills?.["leader-eng"]?.xp).toBe(25);
  });

  test("skilled mechanics aboard carry an unseasoned driver — and doing the work seasons him to his own skill", () => {
    const h = makeHolder();
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-1" }, BASE);
    loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1);
    loadRack(h, "buggy", { type: "pack", id: "plasma-lance" }, 1);
    loadRack(h, "buggy", { type: "resource", id: "skmech" }, 1); // the skill rides the rack
    expect(refitHands(h, "buggy")).toEqual({ driverId: "hero-1", skilled: true, via: "rack" });
    const kinds = ["thunder-turret", "plasma-lance"];
    for (let i = 0; i < 8; i++) {
      const r = applyVehicleFit(h, "buggy", { type: "fit-gun", kind: kinds[i % 2] }, FIELD);
      expect(r.ok).toBe(true);
    }
    expect(mechLevelOf(h, "hero-1")).toBe(2); // 8 × 25 = 200 XP on the Leader spine
    // Now his own seasoning carries him: skilled mechanics go home,
    // a plain kit aboard suffices.
    expect(unloadRack(h, "buggy", { type: "resource", id: "skmech" }, 1).ok).toBe(true);
    loadRack(h, "buggy", { type: "resource", id: "mechkit" }, 1);
    expect(refitHands(h, "buggy").via).toBe("seasoning");
    expect(applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, FIELD).ok).toBe(true);
  });

  test("field plate work is the advanced job — it wants skilled mechanics, and draws kits from the rack", () => {
    const h = makeHolder();
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "leader-eng" }, BASE);
    loadRack(h, "buggy", { type: "resource", id: "mechkit" }, 1);
    loadRack(h, "buggy", { type: "resource", id: "armorkit" }, 2);
    const refused = applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 1 }, FIELD);
    expect(refused.ok).toBe(false);
    expect(refused.ledger?.[0].label?.includes("Advanced mechanics pack")).toBe(true);
    loadRack(h, "buggy", { type: "resource", id: "skmech" }, 1);
    const ok = applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 2 }, FIELD);
    expect(ok.ok).toBe(true);
    expect(rackCount(fitOf(h, "buggy"), "resource", "armorkit")).toBe(0); // both kits went onto the hull
    expect(h.resources.armorkit).toBe(4); // stores paid only the rack load (6 − 2); the field work drew from the rack alone
  });
});

describe("readiness + the Appointed Keeper", () => {
  test("a bare rack reads MISSING, naming the short — the daily report's line", () => {
    const h = makeHolder();
    const report = dailyRackReport(h);
    expect(report.map((r) => r.vehicle)).toEqual(["buggy", "ship"]);
    const buggy = report[0];
    expect(buggy.status).toBe("missing");
    expect(buggy.missing[0]).toEqual({ label: "Mechanics pack aboard", need: 1, have: 0, short: 1 });
    loadRack(h, "buggy", { type: "resource", id: "mechkit" }, 1);
    expect(rackReadiness(h, "buggy").status).toBe("racked");
  });

  test("radiation duty adds the suits line at crew strength", () => {
    const h = makeHolder();
    applyVehicleFit(h, "buggy", { type: "hazard-duty", duty: "radiation" }, BASE);
    const r = rackReadiness(h, "buggy");
    const suits = r.missing.find((l) => l.label.startsWith("Radiation suits"));
    expect(suits).toEqual({ label: "Radiation suits aboard (hazmat)", need: 2, have: 0, short: 2 });
  });

  test("ask, ask, draw — attributed, ledgered, capped at the shortfall", () => {
    const h = makeHolder();
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-1" }, BASE);
    const fits = ensureVehicleFits(h);
    const a1 = keeperAttend(h, "buggy", 1000);
    expect(a1.stage).toBe("ask");
    if (a1.stage === "ask") expect(a1.askNumber).toBe(1);
    const a2 = keeperAttend(h, "buggy", 2000);
    expect(a2.stage).toBe("ask");
    if (a2.stage === "ask") expect(a2.askNumber).toBe(2);
    expect(h.resources.mechkit).toBe(2); // asks move nothing
    const d = keeperAttend(h, "buggy", 3000);
    expect(d.stage).toBe("draw");
    if (d.stage === "draw") {
      expect(d.drawn).toEqual([{ type: "resource", id: "mechkit", qty: 1 }]); // exactly the shortfall
      expect(d.stillShort).toEqual([]);
    }
    expect(h.resources.mechkit).toBe(1);
    expect(rackReadiness(h, "buggy").status).toBe("racked");
    expect(rackReadiness(h, "buggy").asks).toBe(0); // cycle reset
    const log = fits.keeperLog;
    expect(log.map((e) => e.stage)).toEqual(["ask", "ask", "draw"]);
    expect(log.every((e) => e.heroId === "hero-1")).toBe(true);
    expect(keeperAttend(h, "buggy", 4000).stage).toBe("ready");
  });

  test("a draw the stocks can't cover takes what's there and says what's still short", () => {
    const h = makeHolder({ resources: { hazmat: 1, mechkit: 1, skmech: 0, armorkit: 0, supplies: 0 } });
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-1" }, BASE);
    applyVehicleFit(h, "buggy", { type: "hazard-duty", duty: "radiation" }, BASE);
    keeperAttend(h, "buggy", 1);
    keeperAttend(h, "buggy", 2);
    const d = keeperAttend(h, "buggy", 3);
    expect(d.stage).toBe("draw");
    if (d.stage === "draw") {
      expect(d.drawn.some((x) => x.type === "resource" && x.id === "hazmat" && x.qty === 1)).toBe(true);
      expect(d.stillShort.some((l) => l.label.startsWith("Radiation suits") && l.short === 1)).toBe(true);
    }
  });

  test("a keeperless post never escalates — the report shows it standing alone", () => {
    const h = makeHolder();
    const r = keeperAttend(h, "ship", 1000);
    expect(r.stage).toBe("no-keeper");
    expect(ensureVehicleFits(h).keeperLog.length).toBe(0);
  });
});

describe("presets", () => {
  test("apply refuses in the field, refuses whole when short, and swaps clean at base", () => {
    const h = makeHolder();
    loadRack(h, "buggy", { type: "pack", id: "thunder-turret" }, 1);
    loadRack(h, "buggy", { type: "resource", id: "mechkit" }, 1);
    applyVehicleFit(h, "buggy", { type: "fit-gun", kind: "thunder-turret" }, BASE);
    applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 1 }, BASE);
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-1" }, BASE);
    expect(savePreset(h, "buggy", "Hill Runner").ok).toBe(true);
    // Strip her bare.
    applyVehicleFit(h, "buggy", { type: "fit-gun", kind: null }, BASE);
    applyVehicleFit(h, "buggy", { type: "fit-plating", tier: 0 }, BASE);
    unloadRack(h, "buggy", { type: "resource", id: "mechkit" }, 1);
    // In the field: refused.
    expect(applyPreset(h, "buggy", "Hill Runner", FIELD).ok).toBe(false);
    // At base: whole swap.
    const storesBefore = h.resources.armorkit;
    expect(applyPreset(h, "buggy", "Hill Runner", BASE).ok).toBe(true);
    const fit = fitOf(h, "buggy");
    expect(fit.gunKind).toBe("thunder-turret");
    expect(fit.tier).toBe(1);
    expect(rackCount(fit, "resource", "mechkit")).toBe(1);
    expect(h.resources.armorkit).toBe((storesBefore ?? 0) - 1);
    // People are not cargo: the seat never rode the preset.
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-2" }, BASE);
    applyPreset(h, "buggy", "Hill Runner", BASE);
    expect((fitOf(h, "buggy") as { driverId: string | null }).driverId).toBe("hero-2");
  });

  test("a preset the stores can't make whole swaps nothing", () => {
    const h = makeHolder();
    loadRack(h, "buggy", { type: "resource", id: "hazmat" }, 4);
    expect(savePreset(h, "buggy", "Rad Runner").ok).toBe(true);
    unloadRack(h, "buggy", { type: "resource", id: "hazmat" }, 4);
    // Spend the suits elsewhere — stores hold none now.
    h.resources.hazmat = 0;
    const r = applyPreset(h, "buggy", "Rad Runner", BASE);
    expect(r.ok).toBe(false);
    expect(r.ledger?.some((l) => l.label === "Hazmat suits" && l.short === 4)).toBe(true);
    expect(rackCount(fitOf(h, "buggy"), "resource", "hazmat")).toBe(0);
  });
});

describe("mech-skills — the wrench line", () => {
  test("an engineer carries the skill by trade; a green hero does not", () => {
    const h = makeHolder();
    expect(hasMechanicalSkill(h, { id: "leader-eng", specialty: "engineer" })).toBe(true);
    expect(hasMechanicalSkill(h, { id: "hero-1" })).toBe(false);
    expect(h.mechSkills).toBeUndefined(); // reads never mint state
  });

  test("seasoning crosses at the Leader spine's L2", () => {
    const h = makeHolder();
    awardMechXp(h, "hero-1", "fieldRefit", 7); // 175 XP — still L1
    expect(hasMechanicalSkill(h, { id: "hero-1" })).toBe(false);
    awardMechXp(h, "hero-1", "fieldRefit", 1); // 200 XP — L2
    expect(mechLevelOf(h, "hero-1")).toBe(2);
    expect(hasMechanicalSkill(h, { id: "hero-1" })).toBe(true);
  });
});

describe("the gun's feed — firing eats supplies (owner correction, Nov 9 2026)", () => {
  const near: GroundFigure = { id: "feed-t", x: 10, z: 0, hp01: 1 };

  test("PIN: the main gun fires with NO fit and NO pack aboard — it always stands", () => {
    const b = createBuggy(0, 0, 0);
    expect(b.mountKind ?? null).toBeNull(); // no fit: the factory chaingun
    expect(buggyGunRefusal(b)).toBeNull();
    const r = buggyGunFire(b, { ...near });
    expect(r.fired).toBe(true);
    // …and the shot was BOUGHT from the feed she fields with.
    expect(buggyFeedSupplies(b)).toBe(GUN_FEED_FACTORY - GUN_FEED_PER_SHOT);
  });

  test("PIN: supplies empty → NO FEED refusal, zero shots, nothing debited", () => {
    const b = createBuggy(0, 0, 0);
    b.feedSupplies = GUN_FEED_PER_SHOT - 1; // 4: one short of a shot
    const t = { ...near };
    const r = buggyGunFire(b, t);
    expect(r.fired).toBe(false);
    expect(r.reason).toContain("NO FEED");
    expect(r.reason).toContain("Short 1");
    expect(t.hp01).toBe(1); // zero shots: the target never felt it
    expect(b.feedSupplies).toBe(GUN_FEED_PER_SHOT - 1); // a refusal never debits
    expect(b.gunCooldownS).toBe(0); // and never starts the cycle
  });

  test("exactly one shot's worth fires once, then the refusal stands", () => {
    const b = createBuggy(0, 0, 0);
    b.feedSupplies = GUN_FEED_PER_SHOT;
    expect(buggyGunFire(b, { ...near }).fired).toBe(true);
    expect(buggyFeedSupplies(b)).toBe(0);
    b.gunCooldownS = 0; // the cycle done — the feed is now the only gate
    expect(buggyGunFire(b, { ...near }).reason).toContain("NO FEED");
  });

  test("a pre-feed machine (no feed block) fields at the factory load", () => {
    const b = createBuggy(0, 0, 0);
    delete b.feedSupplies;
    expect(buggyFeedSupplies(b)).toBe(GUN_FEED_FACTORY);
    expect(buggyGunFire(b, { ...near }).fired).toBe(true);
  });
});
