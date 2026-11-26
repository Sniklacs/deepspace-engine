// pilot-xp.test.ts — THE AWARDING (Nov 6 2026): the pilot clause's
// ladder finally climbs. The scaffold (pilot-skills.ts) always had
// the verb and the pencil sources; nothing fired them. These pins
// cover the wiring's laws end to end, composed from the REAL parts:
// the deed ledger the view keeps, the seated-pilot gate the server
// judges, and the flight judge's own events (ship-flight.ts) —
//   · XP lands on the seated pilot only; the helm escort fallback
//     and the empty seat earn nothing, ever.
//   · A completed flight's deeds pay exactly once.
//   · Kills pay per adjudicated "ship-down", never per hit.
//   · Minutes pay per whole minute at the stick, to the seat at
//     the crossing; restored minutes never re-pay.
//   · A level boundary crossed moves the SAME multipliers the
//     flight judge reads (one truth).
import { describe, expect, test } from "bun:test";
import {
  PILOT_XP_SOURCES,
  createPilotDeedLedger,
  drainPilotDeeds,
  observeFlightMinutes,
  pilotLevelOf,
  pilotMultipliersOf,
  pilotProgressOf,
  pilotRecordOf,
  recordFlightDeed,
} from "./pilot-skills";
import {
  applyPilotXpAwards,
  applyShipFit,
  fittedShipPilotMultipliers,
  seatPerson,
  shipSeatMultipliers,
  type VehicleFitHolder,
} from "./vehicle-loadouts";
import {
  beginLanding,
  createShip,
  resolveTouchdown,
  shipFireAtFigure,
  stepShip,
  takeOff,
  type ShipState,
} from "./ground/ship-flight";
import type { GroundFigure } from "./ground/vehicles";
import { xpForLevel } from "./leader-xp";

type Holder = VehicleFitHolder & { pilotSkills?: Record<string, { xp: number }> };

function colonyWithSeat(pilotId: string | null): Holder {
  const holder: Holder = {
    resources: {},
    leaders: [{ id: "hero-1" }, { id: "hero-2" }],
  };
  if (pilotId) {
    const r = seatPerson(holder, "ship", pilotId);
    if (!r.ok) throw new Error(r.error);
  }
  return holder;
}

describe("the deed ledger — minutes", () => {
  test("whole minutes accrue to the seated pilot, exactly once each", () => {
    const ledger = createPilotDeedLedger();
    observeFlightMinutes(ledger, "hero-1", 0.4);
    expect(drainPilotDeeds(ledger)).toEqual([]);
    observeFlightMinutes(ledger, "hero-1", 1.0);
    observeFlightMinutes(ledger, "hero-1", 2.6);
    expect(drainPilotDeeds(ledger)).toEqual([
      { heroId: "hero-1", awards: [{ source: "flightMinute", times: 2 }] },
    ]);
    // Settled is settled: re-observing the same accumulator pays nothing.
    observeFlightMinutes(ledger, "hero-1", 2.6);
    observeFlightMinutes(ledger, "hero-1", 2.99);
    expect(drainPilotDeeds(ledger)).toEqual([]);
  });

  test("seatless minutes settle silently — the escort fallback never earns", () => {
    const ledger = createPilotDeedLedger();
    observeFlightMinutes(ledger, null, 3.2);
    observeFlightMinutes(ledger, undefined, 3.8);
    expect(drainPilotDeeds(ledger)).toEqual([]);
    // A pilot seated afterwards earns only minutes that complete
    // from here — the crossing pays the seat at the crossing.
    observeFlightMinutes(ledger, "hero-1", 3.9);
    expect(drainPilotDeeds(ledger)).toEqual([]);
    observeFlightMinutes(ledger, "hero-1", 4.0);
    expect(drainPilotDeeds(ledger)).toEqual([
      { heroId: "hero-1", awards: [{ source: "flightMinute", times: 1 }] },
    ]);
  });

  test("a seat change keeps each pilot's deeds his own", () => {
    const ledger = createPilotDeedLedger();
    observeFlightMinutes(ledger, "hero-1", 1.0);
    observeFlightMinutes(ledger, "hero-2", 2.0);
    const batches = drainPilotDeeds(ledger);
    expect(batches).toEqual([
      { heroId: "hero-1", awards: [{ source: "flightMinute", times: 1 }] },
      { heroId: "hero-2", awards: [{ source: "flightMinute", times: 1 }] },
    ]);
  });

  test("a restored accumulator never re-pays old minutes", () => {
    const ledger = createPilotDeedLedger(37);
    observeFlightMinutes(ledger, "hero-1", 37.9);
    expect(drainPilotDeeds(ledger)).toEqual([]);
    observeFlightMinutes(ledger, "hero-1", 38.0);
    expect(drainPilotDeeds(ledger)).toEqual([
      { heroId: "hero-1", awards: [{ source: "flightMinute", times: 1 }] },
    ]);
  });
});

describe("the deed ledger — one-shot deeds", () => {
  test("deeds record only under a seat, on the seat that flew them", () => {
    const ledger = createPilotDeedLedger();
    recordFlightDeed(ledger, null, "shipKill");
    recordFlightDeed(ledger, undefined, "touchdown");
    expect(drainPilotDeeds(ledger)).toEqual([]);
    recordFlightDeed(ledger, "hero-2", "shipKill");
    recordFlightDeed(ledger, "hero-2", "touchdown");
    expect(drainPilotDeeds(ledger)).toEqual([
      {
        heroId: "hero-2",
        awards: [
          { source: "shipKill", times: 1 },
          { source: "touchdown", times: 1 },
        ],
      },
    ]);
    expect(drainPilotDeeds(ledger)).toEqual([]);
  });
});

describe("the gate — applyPilotXpAwards", () => {
  test("no seat refuses, and mints no record", () => {
    const holder = colonyWithSeat(null);
    const r = applyPilotXpAwards(holder, "hero-1", [{ source: "shipKill", times: 1 }]);
    expect(r.ok).toBe(false);
    expect(pilotRecordOf(holder, "hero-1")).toBeNull();
  });

  test("another hero's name refuses — the seat is the earner", () => {
    const holder = colonyWithSeat("hero-1");
    const r = applyPilotXpAwards(holder, "hero-2", [{ source: "shipKill", times: 1 }]);
    expect(r.ok).toBe(false);
    expect(pilotRecordOf(holder, "hero-2")).toBeNull();
    expect(pilotRecordOf(holder, "hero-1")).toBeNull();
  });

  test("the seated pilot is paid the pencil amounts, per source", () => {
    const holder = colonyWithSeat("hero-1");
    const r = applyPilotXpAwards(holder, "hero-1", [
      { source: "flightMinute", times: 2 },
      { source: "touchdown", times: 1 },
    ]);
    expect(r.ok).toBe(true);
    expect(r.xp).toBe(2 * PILOT_XP_SOURCES.flightMinute + PILOT_XP_SOURCES.touchdown);
    expect(pilotRecordOf(holder, "hero-2")).toBeNull();
  });

  test("a forged flood clamps to the per-call caps", () => {
    const holder = colonyWithSeat("hero-1");
    const r = applyPilotXpAwards(holder, "hero-1", [{ source: "flightMinute", times: 100_000 }]);
    expect(r.ok).toBe(true);
    expect(r.xp).toBe(30 * PILOT_XP_SOURCES.flightMinute);
  });

  test("an empty batch refuses", () => {
    const holder = colonyWithSeat("hero-1");
    expect(applyPilotXpAwards(holder, "hero-1", []).ok).toBe(false);
    expect(applyPilotXpAwards(holder, "hero-1", [{ source: "shipKill", times: 0 }]).ok).toBe(false);
  });
});

describe("the gate — the buggy door (ground-gunner build, Nov 26 2026)", () => {
  function colonyWithDriver(driverId: string | null): Holder {
    const holder: Holder = {
      resources: {},
      leaders: [{ id: "hero-1" }, { id: "hero-2" }],
    };
    if (driverId) {
      const r = seatPerson(holder, "buggy", driverId);
      if (!r.ok) throw new Error(r.error);
    }
    return holder;
  }

  test("buggyKill pays the appointed driver — no ship pilot needed", () => {
    const holder = colonyWithDriver("hero-1");
    const r = applyPilotXpAwards(holder, "hero-1", [{ source: "buggyKill", times: 2 }]);
    expect(r.ok).toBe(true);
    expect(r.xp).toBe(2 * PILOT_XP_SOURCES.buggyKill);
    expect(pilotRecordOf(holder, "hero-2")).toBeNull();
  });

  test("no appointed driver refuses the gun deeds, and mints no record", () => {
    const holder = colonyWithDriver(null);
    const r = applyPilotXpAwards(holder, "hero-1", [{ source: "buggyKill", times: 1 }]);
    expect(r.ok).toBe(false);
    expect(pilotRecordOf(holder, "hero-1")).toBeNull();
  });

  test("another hero's name refuses — the driver seat is the earner", () => {
    const holder = colonyWithDriver("hero-1");
    const r = applyPilotXpAwards(holder, "hero-2", [{ source: "buggyKill", times: 1 }]);
    expect(r.ok).toBe(false);
    expect(pilotRecordOf(holder, "hero-2")).toBeNull();
    expect(pilotRecordOf(holder, "hero-1")).toBeNull();
  });

  test("one hero holding both seats settles both families in one batch", () => {
    const holder = colonyWithDriver("hero-1");
    const seat = seatPerson(holder, "ship", "hero-1");
    expect(seat.ok).toBe(true);
    const r = applyPilotXpAwards(holder, "hero-1", [
      { source: "shipKill", times: 1 },
      { source: "buggyKill", times: 1 },
    ]);
    expect(r.ok).toBe(true);
    expect(r.xp).toBe(PILOT_XP_SOURCES.shipKill + PILOT_XP_SOURCES.buggyKill);
  });

  test("a pilot who is not the driver cannot land the buggy's deeds", () => {
    const holder = colonyWithDriver("hero-2");
    const seat = seatPerson(holder, "ship", "hero-1");
    expect(seat.ok).toBe(true);
    const r = applyPilotXpAwards(holder, "hero-1", [
      { source: "shipKill", times: 1 },
      { source: "buggyKill", times: 1 },
    ]);
    expect(r.ok).toBe(false);
    expect(pilotRecordOf(holder, "hero-1")).toBeNull();
  });

  test("a buggyKill deed records under the driver's seat and drains as its own award", () => {
    const ledger = createPilotDeedLedger();
    recordFlightDeed(ledger, null, "buggyKill");
    expect(drainPilotDeeds(ledger)).toEqual([]);
    recordFlightDeed(ledger, "hero-1", "buggyKill");
    recordFlightDeed(ledger, "hero-1", "buggyKill");
    expect(drainPilotDeeds(ledger)).toEqual([
      { heroId: "hero-1", awards: [{ source: "buggyKill", times: 2 }] },
    ]);
  });
});

describe("the judge composition — kills and touchdowns", () => {
  function armedShip(holder: Holder): ShipState {
    const ship = createShip(0, 0, 0, "unset");
    applyShipFit(ship, holder);
    ship.mode = "flying";
    ship.altitudeM = 20;
    return ship;
  }

  test("a kill pays the seated pilot once — hits pay nothing", () => {
    const holder = colonyWithSeat("hero-1");
    const ship = armedShip(holder);
    expect(ship.pilotHeroId).toBe("hero-1");
    const mul = fittedShipPilotMultipliers(holder);
    const ledger = createPilotDeedLedger();
    const target: GroundFigure & { entrySoak: number } = {
      id: "chorus-1", x: 5, z: 0, hp01: 1, dead: false, entrySoak: 1,
    };
    let downs = 0;
    for (let i = 0; i < 60 && downs === 0; i++) {
      ship.gunCooldownS = 0;
      const r = shipFireAtFigure(ship, target, mul, 0); // roll 0: a hit
      if (!r.fired || !r.hit) throw new Error("the judge refused a lawful shot");
      // The view's exact rule: only the adjudicated down is a deed.
      if (r.event?.type === "ship-down") {
        recordFlightDeed(ledger, "hero-1", "shipKill");
        downs += 1;
      } else {
        expect(drainPilotDeeds(ledger)).toEqual([]); // a hit alone pays nothing
      }
    }
    expect(downs).toBe(1);
    const batches = drainPilotDeeds(ledger);
    expect(batches).toEqual([{ heroId: "hero-1", awards: [{ source: "shipKill", times: 1 }] }]);
    const paid = applyPilotXpAwards(holder, batches[0].heroId, batches[0].awards);
    expect(paid.ok).toBe(true);
    expect(paid.xp).toBe(PILOT_XP_SOURCES.shipKill);
    expect(pilotRecordOf(holder, "hero-2")).toBeNull();
  });

  test("the same kill with the seat empty pays nobody", () => {
    const holder = colonyWithSeat(null);
    const ship = armedShip(holder);
    const mul = pilotMultipliersOf(holder, "hero-1"); // baseline L1
    const ledger = createPilotDeedLedger();
    const target: GroundFigure & { entrySoak: number } = {
      id: "chorus-1", x: 5, z: 0, hp01: 1, dead: false, entrySoak: 1,
    };
    let down = false;
    for (let i = 0; i < 60 && !down; i++) {
      ship.gunCooldownS = 0;
      const r = shipFireAtFigure(ship, target, mul, 0);
      if (r.event?.type === "ship-down") {
        recordFlightDeed(ledger, null, "shipKill"); // the view has no seat to name
        down = true;
      }
    }
    expect(down).toBe(true);
    expect(drainPilotDeeds(ledger)).toEqual([]);
    expect(holder.pilotSkills).toBeUndefined();
  });

  test("a telegraphed touchdown pays exactly once; a flown set-down pays nothing", () => {
    const holder = colonyWithSeat("hero-1");
    const mul = fittedShipPilotMultipliers(holder);
    const ledger = createPilotDeedLedger();
    const dt = 1 / 20;
    // The view's sequence, faithfully: fly her up, commit the
    // descent, and the frame the landing mode meets the ground the
    // deed records and the touchdown resolves — after which the
    // mode is parked and the moment cannot recur.
    const ship = createShip(0, 0, 0, "unset");
    applyShipFit(ship, holder);
    expect(takeOff(ship).ok).toBe(true);
    for (let i = 0; i < 40; i++) stepShip(ship, { throttle: 1, pitch: 1, roll: 0 }, dt, mul); // the jet takeoff: throttle + pull
    expect(ship.altitudeM).toBeGreaterThan(5);
    expect(beginLanding(ship).ok).toBe(true);
    let paid = false;
    for (let i = 0; i < 2000 && ship.mode === "landing"; i++) {
      stepShip(ship, { throttle: 0, pitch: 0, roll: 0 }, dt, mul);
      if (ship.mode === "landing" && ship.altitudeM <= 0 && !paid) {
        recordFlightDeed(ledger, "hero-1", "touchdown");
        resolveTouchdown(ship, []);
        paid = true;
      }
    }
    expect(paid).toBe(true);
    expect(ship.mode).toBe("parked");
    // She stands parked through many more frames: no second deed.
    for (let i = 0; i < 200; i++) stepShip(ship, { throttle: 0, pitch: 0, roll: 0 }, dt, mul);
    expect(drainPilotDeeds(ledger)).toEqual([
      { heroId: "hero-1", awards: [{ source: "touchdown", times: 1 }] },
    ]);
    // The gentle set-down: flown descent, no telegraph — the
    // touchdown flag (landing mode at the ground) never stands.
    const ship2 = createShip(0, 0, 0, "unset");
    applyShipFit(ship2, holder);
    expect(takeOff(ship2).ok).toBe(true);
    for (let i = 0; i < 40; i++) stepShip(ship2, { throttle: 1, pitch: 1, roll: 0 }, dt, mul);
    let touchdownStood = false;
    const readMode = (s: ShipState): ShipState["mode"] => s.mode;
    for (let i = 0; i < 2000 && ship2.mode === "flying"; i++) {
      stepShip(ship2, { throttle: 0, pitch: -1, roll: 0 }, dt, mul); // stick pushed: the fans lower her
      if (readMode(ship2) === "landing" && ship2.altitudeM <= 0) touchdownStood = true;
    }
    expect(ship2.mode).toBe("parked");
    expect(touchdownStood).toBe(false);
    expect(drainPilotDeeds(ledger)).toEqual([]);
  });
});

describe("one truth — the boundary moves the judge's own numbers", () => {
  test("crossing L2 raises the fitted multipliers the flight model reads", () => {
    const holder = colonyWithSeat("hero-1");
    const before = fittedShipPilotMultipliers(holder);
    expect(before.level).toBe(1);
    expect(before.gunnery).toBe(1);
    // 100 whole minutes at the stick = exactly the L2 threshold,
    // paid in honest flush-sized batches (the per-call cap is 30 —
    // the way the heartbeat actually sends them, never one flood).
    const minutes = xpForLevel(2) / PILOT_XP_SOURCES.flightMinute;
    let standing: ReturnType<typeof applyPilotXpAwards> | null = null;
    for (let left = minutes; left > 0; left -= 30) {
      standing = applyPilotXpAwards(holder, "hero-1", [{ source: "flightMinute", times: Math.min(30, left) }]);
      expect(standing.ok).toBe(true);
    }
    if (!standing) throw new Error("no batch paid");
    expect(standing.level).toBe(2);
    expect(pilotLevelOf(holder, "hero-1")).toBe(2);
    const after = fittedShipPilotMultipliers(holder);
    expect(after.level).toBe(2);
    expect(after.gunnery).toBeCloseTo(1.05, 9);
    expect(after.handling).toBeCloseTo(1.04, 9);
    expect(after.speed).toBeCloseTo(1.02, 9);
    expect(pilotMultipliersOf(holder, "hero-1")).toEqual(after);
    const prog = pilotProgressOf(holder, "hero-1");
    expect(prog).toEqual({ xp: xpForLevel(2), level: 2, nextLevelAt: xpForLevel(3), toNext: xpForLevel(3) - xpForLevel(2) });
  });

  test("progress at the cap reads mastered, never a next threshold", () => {
    const holder = colonyWithSeat("hero-1");
    for (let i = 0; i < 200 && pilotLevelOf(holder, "hero-1") < 10; i++) {
      applyPilotXpAwards(holder, "hero-1", [{ source: "shipKill", times: 40 }]);
    }
    expect(pilotLevelOf(holder, "hero-1")).toBe(10);
    const prog = pilotProgressOf(holder, "hero-1");
    expect(prog.nextLevelAt).toBeNull();
    expect(prog.toNext).toBeNull();
  });
});

describe("one seat read — flight and fire read the same man (Nov 6 2026 mop-up)", () => {
  test("helm ≠ seated: the seat read IS the seated pilot's fitted multipliers", () => {
    const holder = colonyWithSeat("hero-1");
    holder.pilotSkills = { "hero-1": { xp: xpForLevel(3) } };
    expect(pilotLevelOf(holder, "hero-1")).toBe(3);
    // The helm hero stands at L9 — a different man's line entirely.
    const seat = shipSeatMultipliers(holder, 9);
    expect(seat).toEqual(fittedShipPilotMultipliers(holder));
    expect(seat.level).toBe(3);
    expect(seat.gunnery).toBeCloseTo(1.1, 9); // hero-1's L3, never the helm's 1.40
  });

  test("the gun shoots on the seat read: damage follows the seated pilot, not the helm", () => {
    const holder = colonyWithSeat("hero-1");
    holder.pilotSkills = { "hero-1": { xp: xpForLevel(3) } };
    const ship = createShip(0, 0, 0, "unset");
    applyShipFit(ship, holder);
    ship.mode = "flying";
    ship.altitudeM = 20;
    const mkTarget = (): GroundFigure & { entrySoak: number } => ({
      id: "chorus-1", x: 5, z: 0, hp01: 1, dead: false, entrySoak: 1,
    });
    const seatTarget = mkTarget();
    ship.gunCooldownS = 0;
    const rSeat = shipFireAtFigure(ship, seatTarget, shipSeatMultipliers(holder, 9), 0);
    const helmTarget = mkTarget();
    ship.gunCooldownS = 0;
    const rHelm = shipFireAtFigure(ship, helmTarget, shipSeatMultipliers(colonyWithSeat(null), 9), 0);
    if (!rSeat.hit || !rHelm.hit) throw new Error("the judge refused a lawful shot");
    // Same target, same roll — the ONLY difference is whose gunnery
    // fired. The seat read spends the target on hero-1's L3 line;
    // the helm fallback spends it faster on the L9 line.
    expect(seatTarget.hp01).toBeGreaterThan(helmTarget.hp01);
    const fitTarget = mkTarget();
    ship.gunCooldownS = 0;
    shipFireAtFigure(ship, fitTarget, fittedShipPilotMultipliers(holder), 0);
    expect(seatTarget.hp01).toBe(fitTarget.hp01);
  });

  test("seatless: the seat read is the helm fallback, exactly as before", () => {
    const holder = colonyWithSeat(null);
    expect(shipSeatMultipliers(holder, 4)).toEqual({
      level: 4,
      handling: 1 + 0.04 * 3,
      gunnery: 1 + 0.05 * 3,
      speed: 1 + 0.02 * 3,
    });
    expect(shipSeatMultipliers(null, 4).level).toBe(4);
    expect(shipSeatMultipliers(undefined, 0)).toEqual({ level: 1, handling: 1, gunnery: 1, speed: 1 });
  });
});
