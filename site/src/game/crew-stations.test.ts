// CREW STATIONS (Part C) + THE SHIP'S ENGINEER (Part B) — the fit
// record's own truth: one hero per station, one station per hero;
// the seated engineer is the ship's refit hands and her mending.

import { describe, expect, test } from "bun:test";
import {
  applyMechSeatAwards,
  applyVehicleFit,
  buggyCrewOf,
  ensureVehicleFits,
  fitGun,
  refitHands,
  seatBuggyGunner,
  seatStation,
  shipEngineerRepairRate,
  stationHeroOf,
  stationOfHero,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import { crewChangesFor, crewSeatsFor, stageCrewPick } from "./crew-seats";
import { createShip, stepShipInternalRepairs } from "./ground/ship-flight";
import { buggyGunFire, buggyGunTarget, createBuggy, type GroundFigure } from "./ground/vehicles";
import { engineerSeatBends } from "./mech-skills";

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

  test("the change door carries seat-station for the ship — and the buggy's gunner lands through it too", () => {
    // REWRITTEN Nov 30 2026 (owner order — the buggy gunner, full
    // completion): this test once pinned the fence — EVERY
    // seat-station change refused on the buggy ("Stations are the
    // command ship's crew"), so a station-named gunner appointment
    // bounced off a buggy whose own record runs driver + gunner.
    // The fence is gone: the buggy's gunner is the same seat
    // whichever door names him, and the appointment LANDS.
    const h = holder();
    const ok = applyVehicleFit(h, "ship", { type: "seat-station", station: "gunner", heroId: "gunner-gail" }, { atBase: true });
    expect(ok.ok).toBe(true);
    expect(stationHeroOf(h, "gunner")).toBe("gunner-gail");
    const landed = applyVehicleFit(h, "buggy", { type: "seat-station", station: "gunner", heroId: "gunner-gail" }, { atBase: true });
    expect(landed.ok).toBe(true);
    expect(buggyCrewOf(h).gunnerId).toBe("gunner-gail");
    // The stations the buggy does not carry still refuse — in the
    // buggy's own words, naming her own crew, never the old fence.
    const no = applyVehicleFit(h, "buggy", { type: "seat-station", station: "engineer", heroId: "senna" }, { atBase: true });
    expect(no.ok).toBe(false);
    expect(no.error).toContain("driver and a gunner");
  });
});

describe("the buggy's gunner — the seat beside the driver (owner, Nov 26 2026)", () => {
  test("the change door seats the gunner; the crew read names both seats", () => {
    const h = holder();
    expect(applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-hank" }, { atBase: true }).ok).toBe(true);
    expect(applyVehicleFit(h, "buggy", { type: "seat-gunner", heroId: "gunner-gail" }, { atBase: true }).ok).toBe(true);
    expect(buggyCrewOf(h)).toEqual({ driverId: "hero-hank", gunnerId: "gunner-gail" });
  });

  test("any hero may sit the gun — no trade, no specialty asked (the FREEDOM law)", () => {
    const h = holder();
    expect(seatBuggyGunner(h, "hero-hank").ok).toBe(true); // a hero with no gunnery standing at all
    expect(seatBuggyGunner(h, "senna").ok).toBe(true); // the engineer, out of her trade — allowed
    expect(buggyCrewOf(h).gunnerId).toBe("senna");
    expect(seatBuggyGunner(h, "stranger").ok).toBe(false); // the roster is the only fence
  });

  test("one hero, one seat aboard the buggy: taking the gun leaves the wheel, and the reverse", () => {
    const h = holder();
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-hank" }, { atBase: true });
    expect(seatBuggyGunner(h, "hero-hank").ok).toBe(true);
    expect(buggyCrewOf(h)).toEqual({ driverId: null, gunnerId: "hero-hank" });
    expect(applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-hank" }, { atBase: true }).ok).toBe(true);
    expect(buggyCrewOf(h)).toEqual({ driverId: "hero-hank", gunnerId: null });
  });

  test("the gunner STAYS POSTED when the driver steps off — the seat outlives the wheel", () => {
    const h = holder();
    applyVehicleFit(h, "buggy", { type: "seat", heroId: "hero-hank" }, { atBase: true });
    seatBuggyGunner(h, "gunner-gail");
    // The driver stands down (out on foot): the gun stays manned.
    expect(applyVehicleFit(h, "buggy", { type: "seat", heroId: null }, { atBase: true }).ok).toBe(true);
    expect(buggyCrewOf(h)).toEqual({ driverId: null, gunnerId: "gunner-gail" });
    // A new driver taking the wheel does not unseat him either.
    expect(applyVehicleFit(h, "buggy", { type: "seat", heroId: "senna" }, { atBase: true }).ok).toBe(true);
    expect(buggyCrewOf(h).gunnerId).toBe("gunner-gail");
    // Only standing the gunner down himself empties the seat.
    expect(seatBuggyGunner(h, null).ok).toBe(true);
    expect(buggyCrewOf(h).gunnerId).toBeNull();
  });

  test("the appointed gunner SERVES: posted with the driver off, his gun bears and fires", () => {
    // The full-completion pin (owner, Nov 30 2026): the seat is
    // done only when the appointed gunner works the gun. This
    // drives the exact circuit GroundView runs for the posted
    // gunner — the crew read off the fit record names him, the
    // mount's target judge bears on the nearest living figure,
    // and the gun judge fires priced with HIS seat bends.
    const h = holder();
    // Nobody posted: the read the view gates on names no gunner.
    expect(buggyCrewOf(h).gunnerId).toBeNull();
    // Appointed through the once-fenced station door.
    expect(applyVehicleFit(h, "buggy", { type: "seat-station", station: "gunner", heroId: "gunner-gail" }, { atBase: true }).ok).toBe(true);
    const gunnerId = buggyCrewOf(h).gunnerId;
    expect(gunnerId).toBe("gunner-gail");
    // His serve: the target judge bears, the gun judge fires, the
    // target's hull pays — with the gunner's own dispersion bends.
    const b = createBuggy(0, 0, 0);
    const f: GroundFigure = { id: "t", x: 10, z: 0, hp01: 1 };
    const tgt = buggyGunTarget(b, [f]);
    expect(tgt?.id).toBe("t");
    const bends = engineerSeatBends(h, gunnerId!);
    const r = buggyGunFire(b, tgt!, { roll: 0, dispersionFactor: bends.dispersionFactor });
    expect(r.fired).toBe(true);
    expect(f.hp01).toBeLessThan(1);
    // And the crew-changes door (the crew window / cockpit room
    // save) appoints the same seat the same way.
    const h2 = holder();
    const changes = crewChangesFor({ driver: null, gunner: null }, { driver: null, gunner: "gunner-gail" }, "buggy");
    for (const c of changes) expect(applyVehicleFit(h2, "buggy", c, { atBase: true }).ok).toBe(true);
    expect(buggyCrewOf(h2).gunnerId).toBe("gunner-gail");
  });

  test("the ship refuses the buggy's door in plain words", () => {
    const h = holder();
    const no = applyVehicleFit(h, "ship", { type: "seat-gunner", heroId: "gunner-gail" }, { atBase: true });
    expect(no.ok).toBe(false);
    expect(no.error).toContain("command ship");
  });

  test("a pre-gunner save sanitizes to an empty gunner seat — nobody is seated by the upgrade", () => {
    const h = holder();
    (h as { vehicleFits?: unknown }).vehicleFits = {
      buggy: { gunKind: null, tier: 0, rack: [], hazardDuty: null, driverId: "hero-hank", presets: {} },
      ship: { gunKind: null, tier: 0, rack: [], hazardDuty: null, pilotId: "pilot-pete", presets: {} },
      keeperAsks: { buggy: 0, ship: 0 },
      keeperLog: [],
    };
    const fits = ensureVehicleFits(h);
    expect(fits.buggy.driverId).toBe("hero-hank");
    expect(fits.buggy.gunnerId).toBeNull();
  });

  test("the crew window's diff seats the buggy gunner through seat-gunner", () => {
    expect(crewSeatsFor("buggy")).toEqual(["driver", "gunner"]);
    const changes = crewChangesFor({ driver: "hero-hank", gunner: null }, { driver: "hero-hank", gunner: "gunner-gail" }, "buggy");
    expect(changes).toEqual([{ type: "seat-gunner", heroId: "gunner-gail" }]);
    // And the staged picture obeys one-hero-one-seat in the window too.
    const staged = stageCrewPick({ driver: "hero-hank", gunner: null }, "gunner", "hero-hank");
    expect(staged).toEqual({ driver: null, gunner: "hero-hank" });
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
