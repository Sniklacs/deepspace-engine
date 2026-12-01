// THE SHIP'S CREW, SERVING — the full chain, post by post
// (owner, Nov 30 2026: PAINT→EXECUTE and the Gunner hard-lock
// closed; a post is done only when the appointed hero SERVES).
// Each test appoints through the standing change door — the same
// verbs the Ship Cockpit room's taps and the crew window post —
// then drives the serve the ground actually runs:
//   PILOT     — his fitted multipliers fly her (and price her
//               guns); the fit writes him onto the ship herself.
//   ENGINEER  — his repair rate mends her hull, tick by tick.
//   LOGISTICS — his bends price the paint that starts the chain.
//   GUNNER    — the lock is his to lay (an empty post refuses in
//               the plain words); the gun swings onto his lock;
//               the commander's EXECUTE fires on it and lands.
// The one-seat-read law stands throughout: flight and fire price
// off the PILOT's line (vehicle-loadouts' shipSeatMultipliers) —
// the gunner's serve is the lock, never a second price on the shot.

import { describe, expect, test } from "bun:test";
import {
  applyShipFit,
  applyVehicleFit,
  fittedShipPilotMultipliers,
  shipEngineerRepairRate,
  shipSeatMultipliers,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import { savedCrewAssignment } from "./crew-seats";
import { logisticsBendsOf } from "./logistics-skills";
import { xpForLevel } from "./leader-xp";
import { PAINT_DURATION_MS, type PaintRecord } from "./target-paint";
import {
  gunnerPriority,
  orderGunLock,
  paintShipTarget,
  rundownOf,
  stepGunSwing,
  type RundownContact,
} from "./ship-fire-control";
import { createShip, shipFireAtFigure, stepShipInternalRepairs } from "./ground/ship-flight";
import { lockHitFactor } from "./ground/target-lock";
import type { GroundFigure } from "./ground/vehicles";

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
  } as unknown as VehicleFitHolder;
}

function appointAll(h: VehicleFitHolder): void {
  expect(applyVehicleFit(h, "ship", { type: "seat", heroId: "pilot-pete" }, { atBase: true }).ok).toBe(true);
  expect(applyVehicleFit(h, "ship", { type: "seat-station", station: "engineer", heroId: "senna" }, { atBase: true }).ok).toBe(true);
  expect(applyVehicleFit(h, "ship", { type: "seat-station", station: "gunner", heroId: "gunner-gail" }, { atBase: true }).ok).toBe(true);
  expect(applyVehicleFit(h, "ship", { type: "seat-station", station: "logistics", heroId: "logi-lou" }, { atBase: true }).ok).toBe(true);
}

describe("the ship's crew — appointed, then serving", () => {
  test("all four posts appoint through the change door; the crew read names them", () => {
    const h = holder();
    expect(savedCrewAssignment(h, "ship")).toEqual({ pilot: null, gunner: null, engineer: null, logistics: null });
    appointAll(h);
    expect(savedCrewAssignment(h, "ship")).toEqual({
      pilot: "pilot-pete",
      gunner: "gunner-gail",
      engineer: "senna",
      logistics: "logi-lou",
    });
  });

  test("PILOT serves: his line flies her — change the seat, the numbers change; the fit writes him aboard", () => {
    const h = holder();
    (h as { pilotSkills?: Record<string, { xp: number }> }).pilotSkills = { "pilot-pete": { xp: xpForLevel(4) } };
    const before = fittedShipPilotMultipliers(h); // no seat: the plain L1 read
    expect(before.level).toBe(1);
    expect(applyVehicleFit(h, "ship", { type: "seat", heroId: "pilot-pete" }, { atBase: true }).ok).toBe(true);
    const his = fittedShipPilotMultipliers(h);
    expect(his.level).toBe(4);
    expect(his.gunnery).toBeGreaterThan(before.gunnery);
    expect(his.handling).toBeGreaterThan(before.handling);
    // The fit writes the seated pilot onto the ship herself — he
    // is her pilot of record whether or not the commander sits
    // in the seat (and the server's jump gate reads the same seat:
    // "Seat a pilot first — a jump is flown, not sent").
    const s = createShip(0, 0, 0, "helm-fallback");
    applyShipFit(s, h);
    expect(s.pilotHeroId).toBe("pilot-pete");
  });

  test("ENGINEER serves: his rate mends the hull while he rides", () => {
    const h = holder();
    expect(shipEngineerRepairRate(h)).toBe(0); // nobody posted: no mending
    expect(applyVehicleFit(h, "ship", { type: "seat-station", station: "engineer", heroId: "senna" }, { atBase: true }).ok).toBe(true);
    const rate = shipEngineerRepairRate(h);
    expect(rate).toBeGreaterThan(0);
    const s = createShip(0, 0, 0, "pilot-pete");
    s.mode = "flying";
    s.hull01 = 0.5;
    const mended = stepShipInternalRepairs(s, 60, rate);
    expect(mended).toBeCloseTo(rate, 10);
    expect(s.hull01).toBeCloseTo(0.5 + rate, 10);
  });

  test("PAINT → LOCK → EXECUTE: logistics paints, the gunner locks, the commander's fire lands on his lock", () => {
    const h = holder();
    appointAll(h);
    (h as { logisticsSkills?: Record<string, { xp: number }> }).logisticsSkills = { "logi-lou": { xp: xpForLevel(3) } };

    // LOGISTICS serves: the rundown shows the red target; the
    // paint is laid priced by HER bends (a leveled officer's
    // marks live longer than the plain duration).
    const contact: RundownContact = { id: "t1", name: "Chorus Reaver", kind: "reaver", standing: "hostile", x: 10, z: 0 };
    const bends = logisticsBendsOf(h, "logi-lou");
    expect(bends.paintDurationMul).toBeGreaterThan(1);
    const book: PaintRecord[] = [];
    const painted = paintShipTarget(book, {
      painterColonyId: "c1",
      paintedByHeroId: "logi-lou",
      painterPos: { x: 0, z: 0 },
      target: { id: "t1", x: 10, z: 0 },
      now: 1000,
      bends,
    });
    expect(painted.ok).toBe(true);
    if (painted.ok) {
      expect(painted.paint.paintedByHeroId).toBe("logi-lou");
      expect(painted.paint.expiresAt).toBeCloseTo(1000 + PAINT_DURATION_MS * bends.paintDurationMul, 6);
    }
    const rundown = rundownOf({ x: 0, z: 0 }, [contact], book, 1000);
    expect(rundown.length).toBe(1);
    expect(rundown[0].painted).toBe(true);

    // GUNNER serves: the painted list is his; the lock refuses an
    // empty post in the plain words, and lands for the posted man.
    const prio = gunnerPriority({ x: 0, z: 0 }, book, (id) => (id === "t1" ? contact : null), 1000);
    expect(prio.length).toBe(1);
    const refused = orderGunLock(book, "t1", { x: 0, z: 0 }, { x: 10, z: 0 }, 1000, { gunnerId: null });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toContain("GUNNER POST IS EMPTY");
    const order = orderGunLock(book, "t1", { x: 0, z: 0 }, { x: 10, z: 0 }, 1000, { gunnerId: "gunner-gail" });
    expect(order.ok).toBe(true);
    if (!order.ok) throw new Error("lock refused");
    // The gun swings onto his bearing and reads ON TARGET.
    const swing = stepGunSwing(0, order.bearingDeg, 1);
    expect(swing.onTarget).toBe(true);
    expect(swing.bearingDeg).toBeCloseTo(order.bearingDeg, 6);

    // EXECUTE: the commander's fire from the command seat, borne
    // on the gunner's lock (the fire loop's lock-first law), priced
    // on the pilot's one seat read — and the target's hull pays.
    const s = createShip(0, 0, 0, "pilot-pete");
    s.mode = "flying";
    s.altitudeM = 10;
    applyShipFit(s, h);
    const fig: GroundFigure & { entrySoak: number } = { id: "t1", x: 10, z: 0, hp01: 1, entrySoak: 1 };
    const r = shipFireAtFigure(s, fig, shipSeatMultipliers(h, 1), 0.1, lockHitFactor(order.lock, 10, 0));
    expect(r.fired).toBe(true);
    expect(r.hit).toBe(true);
    expect(fig.hp01).toBeLessThan(1);
  });

  test("FIRE from the command seat needs no station: the commander's own gunnery (Nov 10 2026)", () => {
    // No crew at all — the commander in the seat still fires on
    // his crosshair (the standing ruling). The posts serve the
    // chain around him; they never gate his trigger.
    const h = holder();
    const s = createShip(0, 0, 0, "the-commander");
    s.mode = "flying";
    s.altitudeM = 10;
    const fig: GroundFigure & { entrySoak: number } = { id: "t1", x: 10, z: 0, hp01: 1, entrySoak: 1 };
    const r = shipFireAtFigure(s, fig, shipSeatMultipliers(h, 3), 0.1, 1);
    expect(r.fired).toBe(true);
    expect(fig.hp01).toBeLessThan(1);
  });
});
