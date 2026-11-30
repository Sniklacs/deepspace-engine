// FIELD EFFECTS — the pins (crew emp-gravitron-fields, Nov 3 2026).
// The real-time EMP + Graviton fields read the judge's own numbers;
// these pins hold the module to the judge's book and to the field law:
// distance is the only defense, the field works only the other side,
// a dead emitter throws nothing, and a field kills nothing — ever.
import { describe, expect, test } from "bun:test";
import {
  EMP_ENERGY_SLOW_FRAC,
  GRAVITON_TEAR,
  empDealtMul,
  empDealtMulForKind,
  empSlowsWeapon,
  fieldRadiusM,
  fieldStateAt,
  inHostileField,
  tornDivisor,
  tornShieldMax,
  turretWeaponKindFor,
  type FieldEmitter,
} from "./field-effects";
import { BEACHHEAD_CONFIG, GRAVITON_TEAR_FRAC, TURRETS } from "./beachheads";

const empAt = (x: number, y: number, side = "defender", up = true): FieldEmitter => ({
  x, y, side, kind: "emp-turret", up,
});
const gravAt = (x: number, y: number, side = "defender", up = true): FieldEmitter => ({
  x, y, side, kind: "graviton-turret", up,
});

describe("the radii are the roster's — no second copy", () => {
  test("EMP reads 250 m and Graviton 300 m off the turret specs", () => {
    expect(fieldRadiusM("emp-turret")).toBe(TURRETS["emp-turret"].rangeM);
    expect(fieldRadiusM("emp-turret")).toBe(250);
    expect(fieldRadiusM("graviton-turret")).toBe(TURRETS["graviton-turret"].rangeM);
    expect(fieldRadiusM("graviton-turret")).toBe(300);
  });
  test("the fractions are the judge's own constants", () => {
    expect(EMP_ENERGY_SLOW_FRAC).toBe(BEACHHEAD_CONFIG.empEnergySlowFrac);
    expect(GRAVITON_TEAR).toBe(GRAVITON_TEAR_FRAC);
  });
});

describe("inHostileField — distance is the only defense", () => {
  test("inside the radius: worked. Outside: nothing.", () => {
    const emitters = [empAt(0, 0)];
    expect(inHostileField(emitters, "emp-turret", 100, 0, "attacker")).toBe(true);
    expect(inHostileField(emitters, "emp-turret", 250, 0, "attacker")).toBe(true); // the rim is in
    expect(inHostileField(emitters, "emp-turret", 251, 0, "attacker")).toBe(false);
    expect(inHostileField(emitters, "emp-turret", 900, 900, "attacker")).toBe(false);
  });
  test("the Graviton's wider blanket: 300 m", () => {
    const emitters = [gravAt(0, 0)];
    expect(inHostileField(emitters, "graviton-turret", 280, 0, "attacker")).toBe(true);
    expect(inHostileField(emitters, "graviton-turret", 301, 0, "attacker")).toBe(false);
    // ...and the EMP question asked of a Graviton emitter is a different field
    expect(inHostileField(emitters, "emp-turret", 100, 0, "attacker")).toBe(false);
  });
  test("terrain cannot block a field — there is no wall in this math", () => {
    // The module takes no cover, no boxes, no sight line: a body directly
    // "behind" any obstacle the caller might imagine is at distance d,
    // and distance is all that is ever asked. A body 40 m from the
    // emitter is worked exactly as hard as one in the open at 40 m.
    const emitters = [empAt(0, 0)];
    expect(inHostileField(emitters, "emp-turret", -40, 0, "attacker")).toBe(true);
    expect(inHostileField(emitters, "emp-turret", 40, 0, "attacker")).toBe(true);
  });
  test("never its own side — the garrison's power is not the field's prey", () => {
    const emitters = [empAt(0, 0, "defender"), gravAt(0, 0, "defender")];
    expect(inHostileField(emitters, "emp-turret", 10, 0, "defender")).toBe(false);
    expect(inHostileField(emitters, "graviton-turret", 10, 0, "defender")).toBe(false);
  });
  test("a dead emitter throws no field — emitter death ends it", () => {
    const emitters = [empAt(0, 0, "defender", false), gravAt(0, 0, "defender", false)];
    expect(fieldStateAt(emitters, 10, 0, "attacker")).toEqual({ emp: false, graviton: false });
  });
  test("fieldStateAt reads both fields in one pass", () => {
    const emitters = [empAt(0, 0), gravAt(500, 0)];
    expect(fieldStateAt(emitters, 10, 0, "attacker")).toEqual({ emp: true, graviton: false });
    expect(fieldStateAt(emitters, 510, 0, "attacker")).toEqual({ emp: false, graviton: true });
  });
});

describe("the EMP — energy cycles slow, kinetic walks through (§2.4)", () => {
  test("the prey line: energy and siege are slowed, kinetic is not", () => {
    expect(empSlowsWeapon("energy")).toBe(true);
    expect(empSlowsWeapon("siege")).toBe(true);
    expect(empSlowsWeapon("kinetic")).toBe(false);
  });
  test("an energy shooter inside a hostile field deals the judge's cut", () => {
    const emitters = [empAt(0, 0)];
    // warden = energy emitter; thunder = siege cannon (the judge cuts both)
    expect(empDealtMulForKind(emitters, 100, 0, "attacker", "warden")).toBe(1 - EMP_ENERGY_SLOW_FRAC);
    expect(empDealtMulForKind(emitters, 100, 0, "attacker", "thunder")).toBe(1 - EMP_ENERGY_SLOW_FRAC);
  });
  test("kinetic shooters inside the same field deal full", () => {
    const emitters = [empAt(0, 0)];
    for (const kind of ["bulwark", "reaver", "longeye"]) {
      expect(empDealtMulForKind(emitters, 100, 0, "attacker", kind)).toBe(1);
    }
  });
  test("outside the field, or under a friendly one, energy deals full", () => {
    expect(empDealtMulForKind([empAt(0, 0)], 900, 0, "attacker", "warden")).toBe(1);
    expect(empDealtMulForKind([empAt(0, 0, "attacker")], 100, 0, "attacker", "warden")).toBe(1);
    expect(empDealtMul(emitters0(), 100, 0, "attacker", "energy")).toBe(1);
  });
  test("the turret seats: lance + thunder cycle electronically; the rest throw mass", () => {
    expect(turretWeaponKindFor("plasma-lance")).toBe("energy");
    expect(turretWeaponKindFor("thunder-turret")).toBe("siege");
    expect(turretWeaponKindFor("chaingun")).toBe("kinetic");
    expect(turretWeaponKindFor("trebuchet")).toBe("kinetic");
    expect(turretWeaponKindFor("rocket-turret")).toBe("kinetic");
  });
});

const emitters0 = (): FieldEmitter[] => [empAt(0, 0, "defender", false)];

describe("the Graviton — the tear (§2.12)", () => {
  test("the shield pool is torn by the judge's fraction, in the field only", () => {
    expect(tornShieldMax(0.75, true)).toBe(0.75 * (1 - GRAVITON_TEAR_FRAC));
    expect(tornShieldMax(0.75, true)).toBe(0.375);
    expect(tornShieldMax(0.75, false)).toBe(0.75);
    expect(tornShieldMax(0, true)).toBe(0);
  });
  test("armor divisors compress toward nothing — and never below nothing", () => {
    expect(tornDivisor(2, true)).toBe(1.5); // the hero's ground armor, torn
    expect(tornDivisor(3, true)).toBe(2);
    expect(tornDivisor(2, false)).toBe(2);
    expect(tornDivisor(1, true)).toBe(1); // no protection = nothing to tear
    expect(tornDivisor(1, false)).toBe(1);
  });
});
