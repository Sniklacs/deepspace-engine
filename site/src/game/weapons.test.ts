// THE WEAPONS CATALOGUE — pins (weapons & armor wave, Nov 22 2026).
// The catalogue is the card source: every weapon reads class / kind /
// damage / rate / range / arc from one table; the class gate extends
// the scout law to the spec §1 fit shape; exotics carry named
// counters and the pocket drop hook; bills speak five materials only.

import { describe, expect, test } from "bun:test";
import {
  WEAPONS,
  GUN_CLASSES_BY_HULL,
  TROOP_FAMILY_MAP,
  damageKindOf,
  eclipseBlinds,
  exoticWeapons,
  gunClassAllowed,
  gunClassGateLine,
  pocketDropPool,
  resonatorRateMult,
  shearLandedFrac,
  weaponClassOf,
  weaponDef,
  weaponsOfFamily,
} from "./weapons";
import { TURRET_PACK_KINDS } from "./turret-packs";
import { TURRETS as MOUNTS } from "./turrets";
import { TURRET_KINDS } from "./war/beachheads";

describe("the catalogue covers every standing weapon id", () => {
  test("every turret-pack kind has a card", () => {
    for (const kind of TURRET_PACK_KINDS) {
      expect(weaponDef(kind)).not.toBeNull();
    }
  });
  test("every beachhead array kind has a card", () => {
    for (const kind of TURRET_KINDS) {
      expect(weaponDef(kind)).not.toBeNull();
    }
  });
  test("every ship signature mount has a card", () => {
    for (const m of MOUNTS) {
      expect(weaponDef(m.id)).not.toBeNull();
    }
  });
  test("ids are unique and every card reads all five card numbers + kind", () => {
    const ids = WEAPONS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const w of WEAPONS) {
      expect(typeof w.damage).toBe("number");
      expect(typeof w.ratePerMin).toBe("number");
      expect(typeof w.rangeM).toBe("number");
      expect(typeof w.arcDeg).toBe("number");
      expect(typeof w.kind).toBe("string");
      expect(w.counter.note.length).toBeGreaterThan(0);
    }
  });
  test("every bill speaks the five materials only, all positive", () => {
    const mats = ["warplate", "embers", "chipsets", "plasma", "dust"];
    for (const w of WEAPONS) {
      for (const [k, v] of Object.entries(w.bill)) {
        expect(mats).toContain(k);
        expect(v).toBeGreaterThan(0);
      }
    }
  });
  test("spec §2 anchors: chaingun 6/120 kinetic light, trebuchet 260 heavy, flak air-only", () => {
    const cg = weaponDef("chaingun")!;
    expect([cg.damage, cg.ratePerMin, cg.kind, cg.cls]).toEqual([6, 120, "kinetic", "light"]);
    const tb = weaponDef("trebuchet")!;
    expect([tb.damage, tb.cls, tb.deadZoneM]).toEqual([260, "heavy", 800]);
    expect(weaponDef("flak-turret")!.airOnly).toBe(true);
    expect(weaponDef("plasma-lance")!.kind).toBe("beam");
    expect(weaponDef("rocket-turret")!.kind).toBe("explosive");
    expect(weaponDef("emp-turret")!.kind).toBe("pulse");
  });
  test("one family, several seats: the chaingun family stands in three seats", () => {
    const fam = weaponsOfFamily("chaingun").map((w) => w.id).sort();
    expect(fam).toEqual(["chain-gun-battery", "chaingun", "hero-gun", "light-turret"]);
  });
});

describe("the gun-class gate (spec §1 fit shape)", () => {
  test("the hull table matches the spec", () => {
    expect(GUN_CLASSES_BY_HULL.scout).toEqual(["light"]);
    expect(GUN_CLASSES_BY_HULL.herald).toEqual(["light", "medium"]);
    expect(GUN_CLASSES_BY_HULL.frigate).toEqual(["light", "medium"]);
    expect(GUN_CLASSES_BY_HULL.vanguard).toEqual(["light", "medium", "heavy"]);
    expect(GUN_CLASSES_BY_HULL.bulwark).toEqual(["light", "medium", "heavy"]);
    expect(GUN_CLASSES_BY_HULL.fatcat).toEqual(["light"]);
    expect(GUN_CLASSES_BY_HULL.tender).toEqual(["light"]);
  });
  test("the scout law is the floor: chaingun yes, anything heavier no", () => {
    expect(gunClassAllowed("scout", "chaingun")).toBe(true);
    expect(gunClassAllowed("scout", null)).toBe(true);
    expect(gunClassAllowed("scout", "rocket-turret")).toBe(false);
    expect(gunClassAllowed("scout", "thunder-turret")).toBe(false);
  });
  test("frigate takes medium, refuses heavy; vanguard takes heavy", () => {
    expect(gunClassAllowed("frigate", "plasma-lance")).toBe(true);
    expect(gunClassAllowed("frigate", "thunder-turret")).toBe(false);
    expect(gunClassAllowed("vanguard", "thunder-turret")).toBe(true);
    expect(gunClassAllowed("bulwark", "trebuchet")).toBe(true);
  });
  test("support never rides the gun slot; unknown kinds never fit", () => {
    expect(gunClassAllowed("vanguard", "supply-turret")).toBe(false);
    expect(gunClassAllowed("vanguard", "aegis-grid")).toBe(false);
    expect(gunClassAllowed("vanguard", "no-such-gun")).toBe(false);
    expect(weaponClassOf("no-such-gun")).toBeNull();
    expect(damageKindOf("no-such-gun")).toBeNull();
  });
  test("the gate line names the gate; the scout keeps her standing words", () => {
    expect(gunClassGateLine("frigate", "chaingun")).toBeNull();
    const scout = gunClassGateLine("scout", "rocket-turret")!;
    expect(scout).toContain("paper bag with eyes");
    const frig = gunClassGateLine("frigate", "thunder-turret")!;
    expect(frig).toContain("HEAVY");
    expect(frig).toContain("LIGHT–MEDIUM");
  });
});

describe("the exotics shelf", () => {
  test("six exotics, every one with a named counter and the pocket drop hook", () => {
    const ex = exoticWeapons().map((w) => w.id).sort();
    expect(ex).toEqual(["eclipse", "graviton-turret", "kiln", "resonator", "shear", "sunlance"]);
    for (const w of exoticWeapons()) {
      expect(w.dropTier).toBe("pocket-rarest");
      expect(w.counter.note.length).toBeGreaterThan(0);
    }
    expect(pocketDropPool().sort()).toEqual(ex);
  });
  test("the counters name their answers: Hush, Ablative, Signal", () => {
    expect(weaponDef("resonator")!.counter.modifierId).toBe("mod-hush");
    expect(weaponDef("resonator")!.counter.armorKind).toBe("reactive");
    expect(weaponDef("sunlance")!.counter.armorKind).toBe("ablative");
    expect(weaponDef("kiln")!.counter.armorKind).toBe("ablative");
    expect(weaponDef("eclipse")!.counter.modifierId).toBe("mod-signal");
  });
  test("the Resonator judge: Hush answers whole, Reactive's weave half", () => {
    expect(resonatorRateMult({ hush: true })).toBe(1);
    expect(resonatorRateMult({ hush: false, armorKind: "reactive" })).toBeCloseTo(0.8);
    expect(resonatorRateMult({ hush: false, armorKind: "plate" })).toBeCloseTo(0.6);
    expect(resonatorRateMult({ hush: false })).toBeCloseTo(0.6);
  });
  test("the Shear judge: mass and bracing shrug her", () => {
    expect(shearLandedFrac({ platingTier: 0, hullMass: 40 })).toBeGreaterThan(0.9);
    expect(shearLandedFrac({ platingTier: 3, hullMass: 260 })).toBeCloseTo(0.25);
    expect(shearLandedFrac({ platingTier: 3, hullMass: 9999 })).toBe(0.25);
  });
  test("the Eclipse judge: the Signal line holds the lights on", () => {
    expect(eclipseBlinds({ signalLine: false })).toBe(true);
    expect(eclipseBlinds({ signalLine: true })).toBe(false);
  });
});

describe("troop scale", () => {
  test("the armory's five types map onto catalogue families", () => {
    expect(Object.keys(TROOP_FAMILY_MAP).sort()).toEqual(["assault", "engine", "frontline", "precision", "siege"]);
    for (const fam of Object.values(TROOP_FAMILY_MAP)) {
      expect(weaponsOfFamily(fam).length).toBeGreaterThan(0);
    }
  });
});
