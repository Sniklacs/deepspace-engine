// MODIFIER LINES — the pins. A part is an item: loose in cargo it is
// lootable, fitted it is equipped and safe. A line bends a real number
// or it does not ship. The ANTI family negates: scrambler breaks the
// lock judge, cloak erases the hull from a foreign contact read.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import type { GameState } from "./types";
import { getZone } from "./zones";
import { beginSiteVisit, ensureSiteWorks } from "./site-works";
import { ensureVehicleFits, rackCapacityForHolder } from "./vehicle-loadouts";
import { siteGroundDeposits } from "./site-ground";
import { plantExtractor, extractorModifier, fitExtractorFromHold } from "./site-extractors";
import {
  BELT_ROCK_MODIFIER_TABLE,
  CHORUS_SITE_MODIFIER_TABLE,
  DROPPABLE_MODIFIER_IDS,
  MODIFIER_CATALOGUE,
  POCKET_MODIFIER_TABLE,
  fitModifierPart,
  grantModifierPart,
  hostEffect,
  looseParts,
  modifierCardLines,
  modifierDef,
  partEffect,
  partFittedOn,
  prospectorFitted,
  rollModifierDrop,
  shipCloaked,
  shipMassMult,
  shipScrambled,
  unfitModifierPart,
} from "./modifiers";
import { acquireLock, acquireLockOn, stepVehicleLock } from "./ground/target-lock";
import { berthedShipContacts } from "./ground/sector-scan";

const T0 = 1_700_000_000_000;

function freshState(): GameState {
  return newGame("TestCommander", "draconians", T0);
}

/** A deterministic rng stream from a fixed queue (then 0.99 forever). */
function rngQueue(values: number[]): () => number {
  let i = 0;
  return () => (i < values.length ? values[i++] : 0.99);
}

describe("the catalogue — one source, honest lines", () => {
  test("ids are unique and every def names a host and a line", () => {
    const ids = MODIFIER_CATALOGUE.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of MODIFIER_CATALOGUE) {
      expect(d.hosts.length).toBeGreaterThan(0);
      expect(d.line.length).toBeGreaterThan(10);
      expect(d.name.length).toBeGreaterThan(2);
    }
  });

  test("the extractor four keep their standing ids and numbers", () => {
    for (const id of ["mod-sifter", "mod-bore", "mod-cells", "mod-seal"]) {
      const def = modifierDef(id);
      const ex = extractorModifier(id);
      expect(def).not.toBeNull();
      expect(ex).not.toBeNull();
      expect(def!.effect.pullMult ?? 1).toBe(ex!.pullMult);
      expect(def!.effect.cellMult ?? 1).toBe(ex!.cellMult);
      expect(def!.effect.wearMult ?? 1).toBe(ex!.wearMult);
      expect(def!.effect.emberYieldMult ?? 1).toBe(ex!.emberYieldMult);
    }
  });

  test("Lightening never drops in this tree (its mass debit is the wormhole build's)", () => {
    expect(DROPPABLE_MODIFIER_IDS).not.toContain("mod-lightening");
    expect(modifierDef("mod-lightening")!.effect.massMult).toBe(0.8);
  });

  test("ANTI scoping: cloak and scrambler are ship-host lines", () => {
    expect(modifierDef("mod-quiet-hull")!.hosts).toEqual(["ship"]);
    expect(modifierDef("mod-chaff-choir")!.hosts).toEqual(["ship"]);
  });
});

describe("parts — grant, fit, swap, unfit", () => {
  test("a granted part sits loose in cargo (the lootable side of the law)", () => {
    const s = freshState();
    const part = grantModifierPart(s, ["mod-hot-load"])!;
    expect(part.fittedTo).toBeNull();
    expect(looseParts(s).map((p) => p.id)).toEqual([part.id]);
  });

  test("grant refuses unknown lines and duplicates", () => {
    const s = freshState();
    expect(grantModifierPart(s, ["mod-nope"])).toBeNull();
    expect(grantModifierPart(s, ["mod-hot-load", "mod-hot-load"])).toBeNull();
    expect(looseParts(s).length).toBe(0);
  });

  test("fitting moves the number: the gun's damage bends by the line", () => {
    const s = freshState();
    const gun = { kind: "gun", ref: "hero-gun" } as const;
    expect(hostEffect(s, gun).damageMult).toBe(1);
    const part = grantModifierPart(s, ["mod-hot-load"])!;
    expect(fitModifierPart(s, part.id, gun).ok).toBe(true);
    expect(hostEffect(s, gun).damageMult).toBe(1.25);
    expect(looseParts(s).length).toBe(0); // fitted = equipped, out of cargo
    expect(modifierCardLines(s, gun)).toEqual([
      { name: "Hot Load", line: modifierDef("mod-hot-load")!.line },
    ]);
  });

  test("the gate speaks plainly: a ship line refuses a gun, the button stands", () => {
    const s = freshState();
    const part = grantModifierPart(s, ["mod-quiet-hull"])!;
    const res = fitModifierPart(s, part.id, { kind: "gun", ref: "hero-gun" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("does not fit");
    expect(part.fittedTo).toBeNull(); // nothing moved
  });

  test("a swap returns the standing part to cargo in the same motion", () => {
    const s = freshState();
    const gun = { kind: "gun", ref: "hero-gun" } as const;
    const a = grantModifierPart(s, ["mod-hot-load"])!;
    const b = grantModifierPart(s, ["mod-hair-trigger"])!;
    fitModifierPart(s, a.id, gun);
    fitModifierPart(s, b.id, gun);
    expect(partFittedOn(s, gun)!.id).toBe(b.id);
    expect(a.fittedTo).toBeNull();
    expect(hostEffect(s, gun).rateOfFireMult).toBe(1.3);
    expect(hostEffect(s, gun).damageMult).toBe(1);
  });

  test("unfit returns the part to cargo, loose and lootable again", () => {
    const s = freshState();
    const gun = { kind: "gun", ref: "hero-gun" } as const;
    const part = grantModifierPart(s, ["mod-forge-load"])!;
    fitModifierPart(s, part.id, gun);
    expect(unfitModifierPart(s, gun).ok).toBe(true);
    expect(looseParts(s).map((p) => p.id)).toEqual([part.id]);
    expect(hostEffect(s, gun).damageMult).toBe(1);
  });

  test("a two-line piece sums both lines on its host", () => {
    const s = freshState();
    const part = grantModifierPart(s, ["mod-hot-load", "mod-hair-trigger"])!;
    const eff = partEffect(part);
    expect(eff.damageMult).toBe(1.25);
    expect(eff.rateOfFireMult).toBe(1.3);
  });
});

describe("capacity — Deep Racks grows the real rack", () => {
  test("rack room reads base +4 fitted; the ship's rack is unbent", () => {
    const s = freshState();
    expect(rackCapacityForHolder(s, "buggy")).toBe(8);
    const part = grantModifierPart(s, ["mod-deep-racks"])!;
    expect(fitModifierPart(s, part.id, { kind: "vehicle", ref: "buggy" }).ok).toBe(true);
    expect(rackCapacityForHolder(s, "buggy")).toBe(12);
    expect(rackCapacityForHolder(s, "ship")).toBe(16);
  });
});

describe("the extractor door — fitted standing at the machine, from the hold", () => {
  const zone = getZone("shard-fields");

  function planted() {
    const s = freshState();
    s.turretPacks = { packs: { extractor: 1 }, building: [], fielded: [] };
    const fits = ensureVehicleFits(s);
    fits.ship.rack.push({ type: "pack", id: "extractor", qty: 1 });
    beginSiteVisit(s, zone, null, T0);
    const works = ensureSiteWorks(s, zone.id, T0);
    works.setupUntil = T0;
    const dep = siteGroundDeposits(zone)[0];
    const planted = plantExtractor(s, zone, 0, { x: dep.x, z: dep.z }, T0);
    if (!planted.ok) throw new Error(planted.error);
    return { s, ex: planted.extractor! };
  }

  test("fitting without the part in the hold is refused, plainly", () => {
    const { s, ex } = planted();
    const res = fitExtractorFromHold(s, zone, ex.id, "mod-sifter", T0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("in the hold");
    expect(ex.modifier).toBeNull();
  });

  test("fitting consumes the loose part and moves the machine's real numbers", () => {
    const { s, ex } = planted();
    grantModifierPart(s, ["mod-sifter"]);
    expect(fitExtractorFromHold(s, zone, ex.id, "mod-sifter", T0).ok).toBe(true);
    expect(ex.modifier).toBe("mod-sifter");
    expect(looseParts(s).length).toBe(0);
    // The machine's own engine reads the fitted line:
    expect(extractorModifier(ex.modifier)!.emberYieldMult).toBe(1.25);
    // Clearing returns the part to cargo:
    expect(fitExtractorFromHold(s, zone, ex.id, null, T0).ok).toBe(true);
    expect(ex.modifier).toBeNull();
    expect(looseParts(s).length).toBe(1);
  });

  test("a two-line piece does not fit an extractor (one-line slot)", () => {
    const s = freshState();
    const part = grantModifierPart(s, ["mod-sifter", "mod-seal"])!;
    const res = fitModifierPart(s, part.id, { kind: "extractor", ref: "z:e" });
    expect(res.ok).toBe(false);
  });
});

describe("drop tables — thin in the wide game, the pocket a hook", () => {
  test("a failed chance roll grants nothing", () => {
    const s = freshState();
    const part = rollModifierDrop(s, CHORUS_SITE_MODIFIER_TABLE, rngQueue([0.5]));
    expect(part).toBeNull();
    expect(looseParts(s).length).toBe(0);
  });

  test("a made roll grants a tier-1 part at the standing weights", () => {
    const s = freshState();
    // chance 0.01 < 0.06 · tier roll 0.5 (tier 1) · pick 0 (first tier-1 def)
    const part = rollModifierDrop(s, CHORUS_SITE_MODIFIER_TABLE, rngQueue([0.01, 0.5, 0]));
    expect(part).not.toBeNull();
    expect(part!.lines.length).toBe(1);
    expect(modifierDef(part!.lines[0])!.tier).toBe(1);
  });

  test("a two-line piece rolls at the top of the weights", () => {
    const s = freshState();
    const part = rollModifierDrop(s, BELT_ROCK_MODIFIER_TABLE, rngQueue([0.001, 0.005, 0, 0]));
    expect(part).not.toBeNull();
    expect(part!.lines.length).toBe(2);
  });

  test("the pocket hook carries richer weights and the same roller", () => {
    expect(POCKET_MODIFIER_TABLE.weights.tier2).toBeGreaterThan(CHORUS_SITE_MODIFIER_TABLE.weights.tier2);
    const s = freshState();
    const part = rollModifierDrop(s, POCKET_MODIFIER_TABLE, rngQueue([0.1, 0.5, 0]));
    expect(part).not.toBeNull();
    expect(modifierDef(part!.lines[0])!.tier).toBe(2);
  });

  test("prospector shifts quality, never quantity: strong lines come up more", () => {
    const s = freshState();
    // Same stream, tier roll 0.30: tier 1 at standing weights, tier 2 under prospector.
    const plain = rollModifierDrop(s, CHORUS_SITE_MODIFIER_TABLE, rngQueue([0.01, 0.3, 0]));
    expect(modifierDef(plain!.lines[0])!.tier).toBe(1);
    const rich = rollModifierDrop(s, CHORUS_SITE_MODIFIER_TABLE, rngQueue([0.01, 0.3, 0]), { prospector: true });
    expect(modifierDef(rich!.lines[0])!.tier).toBe(2);
  });

  test("prospectorFitted reads a fitted rig on any hull", () => {
    const s = freshState();
    expect(prospectorFitted(s)).toBe(false);
    const part = grantModifierPart(s, ["mod-prospector"])!;
    fitModifierPart(s, part.id, { kind: "ship", ref: "ship-1" });
    expect(prospectorFitted(s)).toBe(true);
  });
});

describe("the ANTI family — negation, proven on the real judges", () => {
  test("scrambler: a lock cannot be acquired on the carrier", () => {
    expect(acquireLockOn("ship-1", { scrambled: true })).toBeNull();
    expect(acquireLockOn("ship-1", { scrambled: false })).not.toBeNull();
    expect(acquireLock("ship-1")).not.toBeNull();
  });

  test("scrambler: a standing lock breaks 'scrambled' the moment it steps", () => {
    const lock = acquireLock("ship-1");
    const r = stepVehicleLock(lock, {
      vehX: 0, vehZ: 0, rangeM: 500,
      target: { id: "ship-1", x: 100, z: 0, vx: 0, vz: 0, dead: false },
      losClear: true, targetScrambled: true, dtS: 0.25,
    });
    expect(r.lock).toBeNull();
    expect(r.broke).toBe("scrambled");
  });

  test("the same lock holds on an unscrambled control", () => {
    const lock = acquireLock("ship-2");
    const r = stepVehicleLock(lock, {
      vehX: 0, vehZ: 0, rangeM: 500,
      target: { id: "ship-2", x: 100, z: 0, vx: 0, vz: 0, dead: false },
      losClear: true, targetScrambled: false, dtS: 0.25,
    });
    expect(r.lock).not.toBeNull();
    expect(r.broke).toBeUndefined();
  });

  test("the fitted reads: a Chaff Choir on a hull scrambles her; a bare hull does not", () => {
    const s = freshState();
    expect(shipScrambled(s, "ship-1")).toBe(false);
    const part = grantModifierPart(s, ["mod-chaff-choir"])!;
    fitModifierPart(s, part.id, { kind: "ship", ref: "ship-1" });
    expect(shipScrambled(s, "ship-1")).toBe(true);
    expect(shipScrambled(s, "ship-2")).toBe(false);
  });

  test("cloak: the carrier vanishes from a foreign contact read; the control hull still shows; the owner sees both", () => {
    const visiting = [
      { shipId: "ship-1", name: "Quiet One", shipClass: "scout", originWorldId: "grays", originWorldName: "Grays", arrivedAt: T0 },
      { shipId: "ship-2", name: "Loud One", shipClass: "frigate", originWorldId: "grays", originWorldName: "Grays", arrivedAt: T0 },
    ] as const;
    const cloaked = new Set(["ship-1"]);
    const foreign = berthedShipContacts(visiting, { x: 0, z: 0 }, { viewerIsOwner: false, cloakedShipIds: cloaked });
    expect(foreign.map((c) => c.id)).toEqual(["ship-ship-2"]);
    const own = berthedShipContacts(visiting, { x: 0, z: 0 }, { viewerIsOwner: true, cloakedShipIds: cloaked });
    expect(own.length).toBe(2);
    const standing = berthedShipContacts(visiting, { x: 0, z: 0 });
    expect(standing.length).toBe(2); // the v1 read is unchanged without opts
  });

  test("the fitted reads: a Quiet Hull cloaks her; lightening bends the mass read", () => {
    const s = freshState();
    const cloak = grantModifierPart(s, ["mod-quiet-hull"])!;
    fitModifierPart(s, cloak.id, { kind: "ship", ref: "ship-1" });
    expect(shipCloaked(s, "ship-1")).toBe(true);
    expect(shipCloaked(s, "ship-2")).toBe(false);
    const light = grantModifierPart(s, ["mod-lightening"])!;
    fitModifierPart(s, light.id, { kind: "ship", ref: "ship-2" });
    expect(shipMassMult(s, "ship-2")).toBe(0.8);
    expect(shipMassMult(s, "ship-1")).toBe(1);
  });
});
