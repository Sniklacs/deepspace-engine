// ARMOR KINDS — pins (weapons & armor wave, Nov 22 2026).
// The soak table is the spec §3 table; effectiveness prices the
// mismatch only (the full answer reads the standing number); pools
// eat their own word first; remnants protect at half.

import { describe, expect, test } from "bun:test";
import {
  ARMOR_KIND_DEFS,
  armorEffectiveness,
  armorKindTakenMult,
  armorPoolAbsorb,
  armorPoolMax,
  armorPoolRepairBill,
  saneArmorKind,
} from "./armor";

describe("the spec §3 soak table", () => {
  test("plate answers kinetic, ablative beam, reactive explosive", () => {
    expect(ARMOR_KIND_DEFS.plate.soak).toEqual({ kinetic: 1.0, beam: 0.6, explosive: 0.7, pulse: 0.8 });
    expect(ARMOR_KIND_DEFS.ablative.soak).toEqual({ kinetic: 0.5, beam: 1.0, explosive: 0.6, pulse: 0.7 });
    expect(ARMOR_KIND_DEFS.reactive.soak).toEqual({ kinetic: 0.7, beam: 0.6, explosive: 1.0, pulse: 0.8 });
  });
  test("mass per tier: plate 6 (standing), ablative 4, reactive 5", () => {
    expect(ARMOR_KIND_DEFS.plate.massPerTier).toBe(6);
    expect(ARMOR_KIND_DEFS.ablative.massPerTier).toBe(4);
    expect(ARMOR_KIND_DEFS.reactive.massPerTier).toBe(5);
  });
  test("an unknown kind word sanitizes to plate", () => {
    expect(saneArmorKind("ablative")).toBe("ablative");
    expect(saneArmorKind("unobtanium")).toBe("plate");
    expect(saneArmorKind(null)).toBe("plate");
    expect(saneArmorKind(undefined)).toBe("plate");
  });
});

describe("effectiveness and the taken multiplier", () => {
  test("the full answer prices the standing number (mult 1.0)", () => {
    expect(armorKindTakenMult("plate", "kinetic")).toBe(1);
    expect(armorKindTakenMult("ablative", "beam")).toBe(1);
    expect(armorKindTakenMult("reactive", "explosive")).toBe(1);
  });
  test("a leak prices more taken, monotone in the table", () => {
    expect(armorKindTakenMult("plate", "beam")).toBeCloseTo(1.2);
    expect(armorKindTakenMult("ablative", "kinetic")).toBeCloseTo(1.25);
    expect(armorKindTakenMult("reactive", "kinetic")).toBeCloseTo(1.15);
  });
  test("the exotic words read their counters", () => {
    // Sonic does not dent plate (spec §2: damage 0 vs plate).
    expect(armorEffectiveness("plate", "sonic")).toBe(0);
    // Energy reads the beam row (Ablative is the Kiln's answer).
    expect(armorEffectiveness("ablative", "energy")).toBe(1);
    expect(armorEffectiveness("plate", "energy")).toBe(0.6);
    // Unspoken reads the bare line — mass/bracing price the rest.
    expect(armorEffectiveness("reactive", "unspoken")).toBe(0.5);
  });
  test("a remnant protects at half: its deviation from the bare line halves", () => {
    expect(armorEffectiveness("plate", "kinetic", { remnant: true })).toBeCloseTo(0.75);
    expect(armorEffectiveness("ablative", "kinetic", { remnant: true })).toBeCloseTo(0.5);
    expect(armorKindTakenMult("plate", "kinetic", { remnant: true })).toBeCloseTo(1.125);
  });
});

describe("the soak pools (spec §3: tier × 150, repair restores)", () => {
  test("pool size by kind and tier; plate has none", () => {
    expect(armorPoolMax("ablative", 2)).toBe(300);
    expect(armorPoolMax("reactive", 3)).toBe(450);
    expect(armorPoolMax("plate", 3)).toBe(0);
    expect(armorPoolMax("ablative", 0)).toBe(0);
  });
  test("the pool eats its own word first, and only its own word", () => {
    expect(armorPoolAbsorb("ablative", 300, "beam", 120)).toEqual({ absorbed: 120, through: 0 });
    expect(armorPoolAbsorb("ablative", 300, "beam", 400)).toEqual({ absorbed: 300, through: 100 });
    expect(armorPoolAbsorb("ablative", 300, "kinetic", 120)).toEqual({ absorbed: 0, through: 120 });
    expect(armorPoolAbsorb("reactive", 150, "explosive", 150)).toEqual({ absorbed: 150, through: 0 });
    expect(armorPoolAbsorb("reactive", 150, "beam", 150)).toEqual({ absorbed: 0, through: 150 });
    expect(armorPoolAbsorb("plate", 0, "beam", 50)).toEqual({ absorbed: 0, through: 50 });
    expect(armorPoolAbsorb("ablative", 0, "beam", 50)).toEqual({ absorbed: 0, through: 50 });
  });
  test("pool repair bills at half the tier bill (spec §4 pencil)", () => {
    expect(armorPoolRepairBill("ablative", 2)).toEqual({ warplate: 3, embers: 2 });
    expect(armorPoolRepairBill("plate", 3)).toEqual({ warplate: 6 });
  });
});
