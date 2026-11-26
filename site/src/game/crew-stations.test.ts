// CREW STATIONS (Part C) + THE SHIP'S ENGINEER (Part B) — the fit
// record's own truth: one hero per station, one station per hero;
// the seated engineer is the ship's refit hands and her mending.

import { describe, expect, test } from "bun:test";
import {
  applyMechSeatAwards,
  applyVehicleFit,
  ensureVehicleFits,
  fitGun,
  refitHands,
  seatStation,
  shipEngineerRepairRate,
  stationHeroOf,
  stationOfHero,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import { createShip, stepShipInternalRepairs } from "./ground/ship-flight";

function holder(): VehicleFitHolder {
  return {
    resources: { hazmat: 0, mechkit: 0, skmech: 0, armorkit: 0, supplies: 0 },
    leaders: [
      { id: "senna", specialty: "engineer" },
      { id: "pilot-pete" },
      { id: "gunner-gail" },
      { id: "logi-lou" },
    ],
    earnedHeroes: [{ id: "hero-hank" }],
  };
}

describe("stations — one hero per station, one station per hero", () => {
  test("seating a hero at a second station stands him down from the first", () => {
    const h = holder();
    expect(seatStation(h, "gunner", "gunner-gail").ok).toBe(true);
    expect(stationHeroOf(h, "gunner")).toBe("gunner-gail");
    expect(seatStation(h, "logistics", "gunner-gail").ok).toBe(true);
    expect(stationHeroOf(h, "gunner")).toBeNull();
    expect(stationHeroOf(h, "logistics")).toBe("gunner-gail");
    expect(stationOfHero(h, "gunner-gail")).toBe("logistics");
  });

  test("the pilot's seat is a station too: seating the pilot clears his other station", () => {
    const h = holder();
    seatStation(h, "engineer", "senna");
    expect(seatStation(h, "pilot", "senna").ok).toBe(true);
    expect(stationHeroOf(h, "engineer")).toBeNull();
    expect(stationHeroOf(h, "pilot")).toBe("senna");
    // And the reverse: taking the engineer bench stands him down from the helm.
    expect(seatStation(h, "engineer", "senna").ok).toBe(true);
    expect(stationHeroOf(h, "pilot")).toBeNull();
  });

  test("only the roster can be stationed; emptying a station is free", () => {
    const h = holder();
    expect(seatStation(h, "gunner", "stranger").ok).toBe(false);
    seatStation(h, "gunner", "gunner-gail");
    expect(seatStation(h, "gunner", null).ok).toBe(true);
    expect(stationHeroOf(h, "gunner")).toBeNull();
  });

  test("a pre-stations save sanitizes to empty stations — nobody is unseated by the upgrade", () => {
    const h = holder();
    (h as { vehicleFits?: unknown }).vehicleFits = {
      buggy: { gunKind: null, tier: 0, rack: [], hazardDuty: null, driverId: "hero-hank", presets: {} },
      ship: { gunKind: null, tier: 0, rack: [], hazardDuty: null, pilotId: "pilot-pete", presets: {} },
      keeperAsks: { buggy: 0, ship: 0 },
      keeperLog: [],
    };
    const fits = ensureVehicleFits(h);
    expect(fits.ship.pilotId).toBe("pilot-pete");
    expect(fits.ship.engineerId).toBeNull();
    expect(fits.ship.gunnerId).toBeNull();
    expect(fits.ship.logisticsId).toBeNull();
  });

  test("the change door carries seat-station; the buggy refuses stations in plain words", () => {
    const h = holder();
    const ok = applyVehicleFit(h, "ship", { type: "seat-station", station: "gunner", heroId: "gunner-gail" }, { atBase: true });
    expect(ok.ok).toBe(true);
    const no = applyVehicleFit(h, "buggy", { type: "seat-station", station: "gunner", heroId: "gunner-gail" }, { atBase: true });
    expect(no.ok).toBe(false);
    expect(no.error).toContain("command ship");
  });
});

describe("the ship's engineer — refit hands + internal repairs (Part B)", () => {
  test("a seated engineer WITH the standing is the ship's refit hands before the pilot", () => {
    const h = holder();
    applyVehicleFit(h, "ship", { type: "seat", heroId: "pilot-pete" }, { atBase: true });
    seatStation(h, "engineer", "senna");
    const hands = refitHands(h, "ship");
    expect(hands.driverId).toBe("senna");
    expect(hands.skilled).toBe(true);
    expect(hands.via).toBe("trade");
  });

  test("ship field refit runs on the engineer's hands; without him the unskilled pilot is refused", () => {
    const h = holder();
    applyVehicleFit(h, "ship", { type: "seat", heroId: "pilot-pete" }, { atBase: true });
    // Load a mechanics kit on the ship's rack at base.
    h.resources.mechkit = 2;
    expect(applyVehicleFit(h, "ship", { type: "load-rack", item: { type: "resource", id: "mechkit" }, qty: 1 }, { atBase: true }).ok).toBe(true);
    // No engineer: the pilot holds no skill and the rack path names the PILOT's hands — still refused, because the rack path requires the seat's own skill first... judged by the gate itself:
    const refused = fitGun(h, "ship", null, { atBase: false, moving: false });
    expect(refused.ok).toBe(false);
    // Seat the engineer: the same field refit now proceeds.
    seatStation(h, "engineer", "senna");
    const done = fitGun(h, "ship", null, { atBase: false, moving: false });
    expect(done.ok).toBe(true);
  });

  test("the repair rate reads the seated engineer's standing, stretched by his aptitude", () => {
    const h = holder();
    expect(shipEngineerRepairRate(h)).toBe(0);
    seatStation(h, "engineer", "hero-hank"); // a hero with no standing
    expect(shipEngineerRepairRate(h)).toBe(0);
    seatStation(h, "engineer", "senna"); // the engineer's trade
    expect(shipEngineerRepairRate(h)).toBeGreaterThan(0);
    // Her trade alone scores 6 on the aptitude read (talent01 0.5 →
    // aptitude 1.125): the trickle is the pencil 0.02 stretched by it.
    expect(shipEngineerRepairRate(h)).toBeCloseTo(0.02 * 1.125, 10);
  });

  test("internal repairs mend toward the fitted whole; a down ship does not mend", () => {
    const s = createShip(0, 0, 0, "pilot-pete");
    s.mode = "flying";
    s.hull01 = 0.5;
    expect(stepShipInternalRepairs(s, 60, 0.02)).toBeCloseTo(0.02, 10);
    expect(s.hull01).toBeCloseTo(0.52, 10);
    s.hull01 = 0.999;
    stepShipInternalRepairs(s, 600, 0.02);
    expect(s.hull01 <= 1).toBe(true);
    s.mode = "down";
    s.hull01 = 0.4;
    expect(stepShipInternalRepairs(s, 60, 0.02)).toBe(0);
  });
});

describe("the buggy seat gate — minutes land on the appointed driver alone", () => {
  test("the gate pays the driver, refuses another name, refuses a driverless buggy", () => {
    const h = holder();
    expect(applyMechSeatAwards(h, "hero-hank", 5).ok).toBe(false); // no driver appointed
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-hank" }, { atBase: true });
    expect(applyMechSeatAwards(h, "senna", 5).ok).toBe(false);
    const paid = applyMechSeatAwards(h, "hero-hank", 5);
    expect(paid.ok).toBe(true);
    expect(paid.xp).toBe(10); // 5 minutes × 2
  });
});
