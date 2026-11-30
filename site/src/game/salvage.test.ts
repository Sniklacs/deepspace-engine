// ============================================================================
// SALVAGE — the pins (salvage build, Nov 22 2026).
//
// The owner's ruled shape, pinned: the fates (40/40/20 standard;
// the Chorus table richer in whole pieces), the remnant law in
// every judge (weapons half RATE, damage untouched; armor half;
// modifier lines half bend), the work gates in their order
// (module → expiry → altitude → range → hold), the keeping
// (unload conversions), the tool seat's contract, and the ledger's
// 48-hour settle. The kill leg itself is NOT REACHED in the rig
// (no live space-combat kill exists) — the scuttle seam's product
// is pinned here at the builder instead.
// ============================================================================

import { describe, expect, test as it } from "bun:test";
import {
  FATE_CHORUS,
  FATE_STANDARD,
  buildChorusWreck,
  buildFieldGear,
  buildWreck,
  ensureSalvage,
  fateOf,
  grantSalvageGear,
  holdUnitsOf,
  salvageExpired,
  unloadSalvageHold,
  workFieldGear,
  workWreck,
  type ShipSalvageSnapshot,
  type SalvageItem,
  type WreckRecord,
} from "./salvage";
import { grantModifierPart, partEffect } from "./modifiers";
import { normalizeWorldWrecks, settleWorldWrecks, type WorldWrecksFile } from "./wreck-ledger";
import { shipToolOf } from "./ship-tool-seam";
import { applyVehicleFit, ensureVehicleFits } from "./vehicle-loadouts";
import { createShip, shipGunProfile } from "./ground/ship-flight";
import { applyShipFit, applyBuggyFit } from "./vehicle-loadouts";
import { createBuggy, buggyMountProfile, buggyPlatingSoak } from "./ground/vehicles";
import { wreckScanContacts } from "./ground/sector-scan";

const NOW = 1_800_000_000_000;

function snap(extra: Partial<ShipSalvageSnapshot> = {}): ShipSalvageSnapshot {
  return {
    shipName: "Test Hull",
    cls: "frigate",
    chorus: false,
    mass: 120,
    gunKind: "chaingun",
    tier: 2,
    toolKind: "salvage",
    rack: [{ type: "resource", id: "supplies", qty: 5 }],
    modifierLines: [["mod-hot-load"]],
    holdEmbers: 10,
    holdAlloys: 0,
    ...extra,
  };
}

describe("the fates — the tables are the law", () => {
  it("the standard table reads 40 destroyed / 40 remnant / 20 whole", () => {
    expect(FATE_STANDARD).toEqual({ destroyed: 0.4, remnant: 0.4, whole: 0.2 });
    expect(fateOf(0.0, false)).toBe("destroyed");
    expect(fateOf(0.39, false)).toBe("destroyed");
    expect(fateOf(0.4, false)).toBe("remnant");
    expect(fateOf(0.79, false)).toBe("remnant");
    expect(fateOf(0.8, false)).toBe("whole");
    expect(fateOf(0.99, false)).toBe("whole");
  });

  it("THE CHORUS PENCIL: her gear drops intact more often — 25 / 35 / 40", () => {
    expect(FATE_CHORUS).toEqual({ destroyed: 0.25, remnant: 0.35, whole: 0.4 });
    expect(FATE_CHORUS.whole).toBeGreaterThan(FATE_STANDARD.whole);
    expect(fateOf(0.24, true)).toBe("destroyed");
    expect(fateOf(0.25, true)).toBe("remnant");
    expect(fateOf(0.59, true)).toBe("remnant");
    expect(fateOf(0.6, true)).toBe("whole");
  });

  it("a fleet of wrecks lands near the tables (deterministic seeds)", () => {
    const tally = { destroyed: 0, remnant: 0, whole: 0 };
    const tallyC = { destroyed: 0, remnant: 0, whole: 0 };
    for (let i = 0; i < 200; i++) {
      const w = buildWreck(`w-${i}`, snap(), { frame: "planet", beltIndex: null, x: 0, z: 0, ownerId: "c1" }, NOW);
      tally.destroyed += w.destroyedCount;
      for (const item of w.items) tally[item.remnant ? "remnant" : "whole"] += 1;
      const c = buildChorusWreck(`c-${i}`, snap(), { frame: "pocket", beltIndex: null, x: 0, z: 0 }, NOW);
      tallyC.destroyed += c.destroyedCount;
      for (const item of c.items) tallyC[item.remnant ? "remnant" : "whole"] += 1;
    }
    const total = tally.destroyed + tally.remnant + tally.whole;
    expect(Math.abs(tally.destroyed / total - 0.4)).toBeLessThan(0.06);
    expect(Math.abs(tally.remnant / total - 0.4)).toBeLessThan(0.06);
    expect(Math.abs(tally.whole / total - 0.2)).toBeLessThan(0.06);
    const totalC = tallyC.destroyed + tallyC.remnant + tallyC.whole;
    expect(Math.abs(tallyC.whole / totalC - 0.4)).toBeLessThan(0.06);
    expect(tallyC.whole / totalC).toBeGreaterThan(tally.whole / total);
  });

  it("a wreck's manifest is deterministic in her id + snapshot", () => {
    const a = buildWreck("w-det", snap(), { frame: "belt", beltIndex: 1, x: 5, z: 6, ownerId: "c1" }, NOW);
    const b = buildWreck("w-det", snap(), { frame: "belt", beltIndex: 1, x: 5, z: 6, ownerId: "c1" }, NOW);
    expect(a).toEqual(b);
  });

  it("the hull herself salvages as scrap, and relics never enter a manifest", () => {
    const w = buildWreck("w-scrap", snap({ gunKind: null, tier: 0, toolKind: null, rack: [], modifierLines: [], holdEmbers: 0 }), { frame: "planet", beltIndex: null, x: 0, z: 0, ownerId: null }, NOW);
    const kinds = new Set(w.items.map((i) => i.kind));
    for (const k of kinds) expect(["gun", "armor", "modifier", "resource", "crate", "tool"]).toContain(k);
    // Even a bare hull leaves her scrap behind when the roll spares it.
    const scrap = w.items.find((i) => i.kind === "resource" && i.ref === "alloys");
    if (scrap) expect(scrap.qty).toBe(12); // round(120 / 10)
  });

  it("a piece already remnant stays remnant when it survives its ship", () => {
    // One gun aboard, remnant: across many ids it is never whole.
    for (let i = 0; i < 40; i++) {
      const w = buildWreck(`w-pre-${i}`, snap({ gunKind: null, tier: 0, toolKind: null, rack: [], modifierLines: [], holdEmbers: 0, gunInstance: { ref: "chaingun", remnant: true } }), { frame: "planet", beltIndex: null, x: 0, z: 0, ownerId: null }, NOW);
      const gun = w.items.find((x) => x.kind === "gun");
      if (gun) expect(gun.remnant).toBe(true);
    }
  });
});

describe("the remnant law in the judges", () => {
  it("a remnant modifier part bends at clean half; flags ride whole", () => {
    const whole = grantModifierPart({} as never, ["mod-hot-load"]);
    const rem = grantModifierPart({} as never, ["mod-hot-load"], { remnant: true });
    expect(whole).not.toBeNull();
    expect(rem?.remnant).toBe(true);
    expect(partEffect(whole).damageMult).toBeCloseTo(1.25, 6);
    expect(partEffect(rem).damageMult).toBeCloseTo(1.125, 6);
    const racks = grantModifierPart({} as never, ["mod-deep-racks"], { remnant: true });
    expect(partEffect(racks).capacityAdd).toBe(2);
    const weave = grantModifierPart({} as never, ["mod-plate-weave"], { remnant: true });
    expect(partEffect(weave).armorMult).toBeCloseTo(0.925, 6);
  });

  it("a remnant ship gun fires at half rate, full damage", () => {
    const h: Record<string, unknown> = { resources: { armorkit: 10 }, leaders: [], earnedHeroes: [] };
    grantSalvageGear(h as never, { kind: "gun", ref: "chaingun", qty: 1, remnant: true });
    const gear = ensureSalvage(h as never).gear;
    const fit = applyVehicleFit(h as never, "ship", { type: "fit-gear-gun", itemId: gear[0].id }, { atBase: true });
    expect(fit.ok).toBe(true);
    const ship = createShip(0, 0, 0, "unset");
    applyShipFit(ship, h as never);
    const prof = shipGunProfile(ship);
    const bare = createShip(0, 0, 0, "unset");
    applyShipFit(bare, { resources: {}, leaders: [], earnedHeroes: [] } as never);
    const bareProf = shipGunProfile(bare);
    expect(prof.dmg).toBe(bareProf.dmg);
    expect(prof.intervalS).toBeCloseTo(bareProf.intervalS * 2, 6);
  });

  it("remnant plating protects at half — ship hull bonus and buggy soak", () => {
    const h: Record<string, unknown> = { resources: { armorkit: 10 }, leaders: [], earnedHeroes: [] };
    grantSalvageGear(h as never, { kind: "armor", ref: "plating", tier: 2, qty: 1, remnant: true });
    const item = ensureSalvage(h as never).gear[0];
    expect(applyVehicleFit(h as never, "ship", { type: "fit-gear-plating", itemId: item.id }, { atBase: true }).ok).toBe(true);
    const ship = createShip(0, 0, 0, "unset");
    applyShipFit(ship, h as never);
    // Tier 2 whole would read 1 + 0.5*2 = 2.0× the base hull; the
    // remnant reads 1 + 0.25*2 = 1.5×.
    const bare = createShip(0, 0, 0, "unset");
    applyShipFit(bare, { resources: {}, leaders: [], earnedHeroes: [] } as never);
    expect(ship.hullMax01 ?? 0).toBeCloseTo((bare.hullMax01 ?? 0) * 1.5, 6);

    const hb: Record<string, unknown> = { resources: { armorkit: 10 }, leaders: [], earnedHeroes: [] };
    grantSalvageGear(hb as never, { kind: "armor", ref: "plating", tier: 2, qty: 1, remnant: true });
    const itemB = ensureSalvage(hb as never).gear[0];
    expect(applyVehicleFit(hb as never, "buggy", { type: "fit-gear-plating", itemId: itemB.id }, { atBase: true }).ok).toBe(true);
    const buggy = createBuggy(0, 0, 0);
    applyBuggyFit(buggy, hb as never);
    const bareBuggy = createBuggy(0, 0, 0);
    applyBuggyFit(bareBuggy, { resources: {}, leaders: [], earnedHeroes: [] } as never);
    expect(buggyPlatingSoak(buggy)).toBeCloseTo(buggyPlatingSoak({ ...bareBuggy, platingTier: 2 }) / 2 + buggyPlatingSoak(bareBuggy) * 0, 6);
  });

  it("a remnant buggy mount fires at half rate, full damage", () => {
    const h: Record<string, unknown> = { resources: {}, leaders: [], earnedHeroes: [] };
    grantSalvageGear(h as never, { kind: "gun", ref: "chaingun", qty: 1, remnant: true });
    const item = ensureSalvage(h as never).gear[0];
    expect(applyVehicleFit(h as never, "buggy", { type: "fit-gear-gun", itemId: item.id }, { atBase: true }).ok).toBe(true);
    const buggy = createBuggy(0, 0, 0);
    applyBuggyFit(buggy, h as never);
    const whole = createBuggy(0, 0, 0);
    whole.mountKind = null;
    const prof = buggyMountProfile(buggy);
    const base = buggyMountProfile(whole);
    expect(prof.dmg).toBe(base.dmg);
    expect(prof.intervalS).toBeCloseTo(base.intervalS * 2, 6);
  });
});

describe("the tool seat — the seam's contract, landed", () => {
  it("shipToolOf reads the fitted tool; fitting moves the instance", () => {
    const h: Record<string, unknown> = { resources: {}, leaders: [], earnedHeroes: [] };
    expect(shipToolOf(h as never)).toBeNull();
    grantSalvageGear(h as never, { kind: "tool", ref: "salvage", qty: 1, remnant: false });
    grantSalvageGear(h as never, { kind: "tool", ref: "salvage", qty: 1, remnant: true });
    const r = applyVehicleFit(h as never, "ship", { type: "fit-tool", kind: "salvage" }, { atBase: true });
    expect(r.ok).toBe(true);
    expect(shipToolOf(h as never)).toBe("salvage");
    // The WHOLE piece was fitted before the remnant; one remains.
    const fits = ensureVehicleFits(h as never);
    expect(fits.ship.toolInstance?.remnant).toBe(false);
    expect(ensureSalvage(h as never).gear).toHaveLength(1);
    // Unfit returns the piece to the locker.
    expect(applyVehicleFit(h as never, "ship", { type: "fit-tool", kind: null }, { atBase: true }).ok).toBe(true);
    expect(shipToolOf(h as never)).toBeNull();
    expect(ensureSalvage(h as never).gear).toHaveLength(2);
  });

  it("fitting a module the locker doesn't hold refuses in plain words", () => {
    const h: Record<string, unknown> = { resources: {}, leaders: [], earnedHeroes: [] };
    const r = applyVehicleFit(h as never, "ship", { type: "fit-tool", kind: "salvage" }, { atBase: true });
    expect(r.ok).toBe(false);
    expect(r.error).toContain("gear locker");
  });

  it("the buggy has no tool seat", () => {
    const h: Record<string, unknown> = { resources: {}, leaders: [], earnedHeroes: [] };
    const r = applyVehicleFit(h as never, "buggy", { type: "fit-tool", kind: "salvage" }, { atBase: true });
    expect(r.ok).toBe(false);
  });
});

describe("the work verbs — gates in their order", () => {
  function wreckWith(items: SalvageItem[]): WreckRecord {
    return {
      id: "w-test", shipName: "Test Hull", cls: "scout", chorus: false, ownerId: "someone-else",
      frame: "planet", beltIndex: null, x: 0, z: 0, bornAt: NOW, items, destroyedCount: 0,
    };
  }
  const piece = (id: string): SalvageItem => ({ id, kind: "resource", ref: "supplies", qty: 1, remnant: false });

  it("no module, no salvage — whoever owns the wreck", () => {
    const h: Record<string, unknown> = {};
    const w = wreckWith([piece("a")]);
    const r = workWreck(h as never, w, { toolKind: null, distanceM: 0, cls: "scout", now: NOW });
    expect(r.ok).toBe(false);
    expect(r.stop).toBe("no-module");
    expect(w.items).toHaveLength(1);
  });

  it("range gates after the module; a worked wreck empties into the hold", () => {
    const h: Record<string, unknown> = {};
    const w = wreckWith([piece("a"), piece("b")]);
    const far = workWreck(h as never, w, { toolKind: "salvage", distanceM: 500, cls: "scout", now: NOW });
    expect(far.stop).toBe("out-of-range");
    const r = workWreck(h as never, w, { toolKind: "salvage", distanceM: 10, cls: "scout", now: NOW });
    expect(r.ok).toBe(true);
    expect(r.moved).toHaveLength(2);
    expect(w.items).toHaveLength(0);
    expect(holdUnitsOf(h as never)).toBe(2);
  });

  it("a full hold stops the take with pieces still aboard", () => {
    const h: Record<string, unknown> = {};
    // Scout hold = 1,000 units; fill it nearly, then work a wreck.
    const st = ensureSalvage(h as never);
    for (let i = 0; i < 999; i++) st.hold.push(piece(`f-${i}`));
    const w = wreckWith([piece("a"), piece("b"), piece("c")]);
    const r = workWreck(h as never, w, { toolKind: "salvage", distanceM: 0, cls: "scout", now: NOW });
    expect(r.ok).toBe(true);
    expect(r.stop).toBe("hold-full");
    expect(r.moved).toHaveLength(1);
    expect(w.items).toHaveLength(2);
  });

  it("an expired wreck is gone — no ghost salvage", () => {
    const h: Record<string, unknown> = {};
    const w = wreckWith([piece("a")]);
    w.bornAt = NOW - 49 * 3600_000;
    const r = workWreck(h as never, w, { toolKind: "salvage", distanceM: 0, cls: "scout", now: NOW });
    expect(r.stop).toBe("expired");
    expect(salvageExpired(w.bornAt, NOW)).toBe(true);
  });

  it("ground work gates altitude BEFORE range, and takes no cloak reading", () => {
    const h: Record<string, unknown> = {};
    const field = buildFieldGear("f-1", { weaponKinds: ["chaingun"], modifierLines: [] }, { groundId: "home", label: "Fallen gear", x: 0, z: 0 }, NOW);
    const high = workFieldGear(h as never, field, { toolKind: "salvage", distanceM: 9999, altitudeM: 500, cls: "scout", now: NOW });
    expect(high.stop).toBe("too-high");
    const low = workFieldGear(h as never, field, { toolKind: "salvage", distanceM: 9999, altitudeM: 10, cls: "scout", now: NOW });
    expect(low.stop).toBe("out-of-range");
  });
});

describe("the keeping — unload conversions", () => {
  it("whole guns join the packs, remnants stay instances, armor breaks to kits, parts land flagged", () => {
    const h: Record<string, unknown> = {
      resources: { armorkit: 0 },
      turretPacks: { packs: {}, building: [], fielded: [] },
      leaders: [],
      earnedHeroes: [],
    };
    const st = ensureSalvage(h as never);
    st.hold.push(
      { id: "u1", kind: "gun", ref: "chaingun", qty: 1, remnant: false },
      { id: "u2", kind: "gun", ref: "chaingun", qty: 1, remnant: true },
      { id: "u3", kind: "armor", ref: "plating", tier: 2, qty: 1, remnant: false },
      { id: "u4", kind: "modifier", ref: "", qty: 1, lines: ["mod-hot-load"], remnant: true },
      { id: "u5", kind: "resource", ref: "supplies", qty: 7, remnant: false },
      { id: "u6", kind: "tool", ref: "salvage", qty: 1, remnant: false },
    );
    const receipt = unloadSalvageHold(h as never, NOW);
    expect(receipt.moved).toBe(6);
    expect(st.hold).toHaveLength(0);
    const packs = (h as { turretPacks: { packs: Record<string, number> } }).turretPacks.packs;
    expect(packs.chaingun).toBe(1);
    expect((h as { resources: Record<string, number> }).resources.armorkit).toBe(2);
    expect((h as { resources: Record<string, number> }).resources.supplies).toBe(7);
    // The remnant gun + the tool stand in the locker as instances.
    expect(st.gear.map((g) => g.id).sort()).toEqual(["u2", "u6"]);
    // The modifier piece became a real part, remnant flag riding.
    const part = grantModifierPart({} as never, ["mod-hot-load"]); // (shape reference)
    expect(part).not.toBeNull();
    const ms = (h as { modifiers?: { parts: { lines: string[]; remnant?: boolean }[] } }).modifiers;
    expect(ms?.parts.some((p) => p.lines[0] === "mod-hot-load" && p.remnant === true)).toBe(true);
  });
});

describe("the ledger — the 48-hour settle", () => {
  it("expired and emptied records clear; live ones stand", () => {
    const file: WorldWrecksFile = {
      version: 1,
      wrecks: [
        { id: "old", shipName: "Old", cls: "scout", chorus: false, ownerId: null, frame: "planet", beltIndex: null, x: 0, z: 0, bornAt: NOW - 49 * 3600_000, items: [{ id: "i", kind: "resource", ref: "supplies", qty: 1, remnant: false }], destroyedCount: 0 },
        { id: "live", shipName: "Live", cls: "scout", chorus: false, ownerId: null, frame: "planet", beltIndex: null, x: 0, z: 0, bornAt: NOW, items: [{ id: "i", kind: "resource", ref: "supplies", qty: 1, remnant: false }], destroyedCount: 0 },
        { id: "empty", shipName: "Empty", cls: "scout", chorus: false, ownerId: null, frame: "planet", beltIndex: null, x: 0, z: 0, bornAt: NOW, items: [], destroyedCount: 3 },
      ],
      fields: [],
    };
    const cleared = settleWorldWrecks(file, NOW);
    expect(cleared).toBe(2);
    expect(file.wrecks.map((w) => w.id)).toEqual(["live"]);
    const round = normalizeWorldWrecks(JSON.parse(JSON.stringify(file)) as Partial<WorldWrecksFile>);
    expect(round.wrecks).toHaveLength(1);
  });
});

describe("the scan read — wrecks are named contacts", () => {
  it("frame-matched, belt-indexed, with the salvage lines standing", () => {
    const wrecks: WreckRecord[] = [
      { id: "a", shipName: "Alpha", cls: "frigate", chorus: false, ownerId: null, frame: "planet", beltIndex: null, x: 1, z: 2, bornAt: NOW, items: [{ id: "i", kind: "resource", ref: "supplies", qty: 1, remnant: false }], destroyedCount: 2 },
      { id: "b", shipName: "Beta", cls: "Verse", chorus: true, ownerId: null, frame: "belt", beltIndex: 1, x: 3, z: 4, bornAt: NOW, items: [], destroyedCount: 0 },
      { id: "c", shipName: "Gamma", cls: "scout", chorus: false, ownerId: null, frame: "belt", beltIndex: 2, x: 5, z: 6, bornAt: NOW, items: [], destroyedCount: 0 },
    ];
    const planet = wreckScanContacts(wrecks, "planet");
    expect(planet).toHaveLength(1);
    expect(planet[0].cls).toBe("wreck");
    expect(planet[0].name).toBe("Wreck — Alpha");
    expect(planet[0].wreckId).toBe("a");
    const belt1 = wreckScanContacts(wrecks, "belt", 1);
    expect(belt1).toHaveLength(1);
    expect(belt1[0].classLine).toContain("Chorus");
  });
});
