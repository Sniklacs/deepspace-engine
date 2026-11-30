import { describe, expect, test as it } from "bun:test";
import { SHIP_MASS, shipMassOf } from "./ship-mass";

describe("shipMassOf — the one mass source", () => {
  it("a bare scout is her hull alone", () => {
    const m = shipMassOf({ cls: "scout", fitGun: null, fitTier: 0, holdUnits: 0, buggyAboard: false });
    expect(m.hull).toBe(SHIP_MASS.scout);
    expect(m.total).toBe(40);
  });

  it("a fitted gun adds 8 and each plating tier adds 6", () => {
    const m = shipMassOf({ cls: "scout", fitGun: "chaingun", fitTier: 2, holdUnits: 0, buggyAboard: false });
    expect(m.gun).toBe(8);
    expect(m.plating).toBe(12);
    expect(m.total).toBe(40 + 8 + 12);
  });

  it("cargo runs 0.02 a unit — a full fatcat hold (25,000) is 500 of mass", () => {
    const m = shipMassOf({ cls: "fatcat", fitGun: null, fitTier: 0, holdUnits: 500, buggyAboard: false });
    expect(m.cargo).toBe(10);
    const loaded = shipMassOf({ cls: "fatcat", fitGun: "chaingun", fitTier: 3, holdUnits: 25000, buggyAboard: true });
    expect(loaded.cargo).toBe(500);
    expect(loaded.total).toBe(320 + 8 + 18 + 500 + 25);
  });

  it("the buggy aboard adds 25", () => {
    const m = shipMassOf({ cls: "frigate", fitGun: null, fitTier: 0, holdUnits: 0, buggyAboard: true });
    expect(m.buggy).toBe(25);
    expect(m.total).toBe(120 + 25);
  });

  it("the modifier seam multiplier bends the whole ship (Lightening ×0.80)", () => {
    const m = shipMassOf({ cls: "bulwark", fitGun: null, fitTier: 0, holdUnits: 0, buggyAboard: false, massMult: 0.8 });
    expect(m.total).toBe(260 * 0.8);
  });

  it("bad inputs read as the bare ship, never NaN", () => {
    const m = shipMassOf({ cls: "scout", fitGun: null, fitTier: Number.NaN, holdUnits: -5, buggyAboard: false, massMult: 0 });
    expect(Number.isFinite(m.total)).toBe(true);
    expect(m.total).toBe(40);
  });
});
