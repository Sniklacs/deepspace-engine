// supply-runs.test.ts — the physical supply run: state machine, capacity
// cap, cost charging, recurring vs one-trip, auto-front-line stop
// conditions, and the Supply Law gate (an unfed turret is silent).
import { describe, expect, test } from "bun:test";
import {
  HAULER_SPECS,
  clampLoadAmount,
  createSupplyLedger,
  createSupplyShip,
  createTurretFeedBook,
  launchRun,
  quoteLaunch,
  refreshTurretFeed,
  resolveTurretFire,
  setAutoFrontLine,
  setLoadAmount,
  setTripMode,
  shipRoutePosition01,
  stepSupplyShip,
  supplyClassForShip,
  turretFeedState,
} from "./supply-runs";

/** Run a ship through whole phases with generous steps until idle. */
function runToIdle(ledger: ReturnType<typeof createSupplyLedger>, ship: ReturnType<typeof createSupplyShip>, battleDone = false) {
  let guard = 0;
  while (ship.phase !== "idle" && guard++ < 500) stepSupplyShip(ledger, ship, 10, { battleDone });
  return ship;
}

describe("ship classes for hauling", () => {
  test("Fat Cat is the heavy hauler, Hauler the smaller standard", () => {
    expect(HAULER_SPECS.fatcat.capacity).toBeGreaterThan(HAULER_SPECS.hauler.capacity);
    expect(HAULER_SPECS.fatcat.capacity).toBe(600);
    expect(HAULER_SPECS.hauler.capacity).toBe(200);
    expect(supplyClassForShip("fatcat")).toBe("fatcat");
    expect(supplyClassForShip("frigate")).toBe("hauler");
  });

  test("load amount is capped at stated capacity", () => {
    expect(clampLoadAmount("fatcat", 9999)).toBe(600);
    expect(clampLoadAmount("hauler", 250)).toBe(200);
    expect(clampLoadAmount("hauler", -5)).toBe(0);
    const ship = createSupplyShip("s1", "hauler", 100);
    setLoadAmount(ship, 500);
    expect(ship.loadAmount).toBe(200);
  });
});

describe("the run state machine", () => {
  test("idle → loading → enroute → unloading → returning → idle (needs reload)", () => {
    const ledger = createSupplyLedger(1000);
    const ship = createSupplyShip("s1", "hauler", 180); // 10 s out at 18 m/s
    setLoadAmount(ship, 100);
    expect(ship.needsReload).toBe(true);
    expect(launchRun(ledger, ship).ok).toBe(true);
    expect(ship.phase).toBe("loading");
    // Run cost charged at launch, cargo not yet drawn.
    expect(ledger.homeSupplies).toBe(1000 - HAULER_SPECS.hauler.runCostSupplies);
    stepSupplyShip(ledger, ship, HAULER_SPECS.hauler.loadSeconds);
    expect(ship.phase).toBe("enroute");
    expect(ship.cargo).toBe(100);
    expect(ledger.homeSupplies).toBe(1000 - HAULER_SPECS.hauler.runCostSupplies - 100);
    // Real distance at real speed: halfway after half the travel time.
    stepSupplyShip(ledger, ship, 5);
    expect(shipRoutePosition01(ship)).toBeCloseTo(0.5);
    stepSupplyShip(ledger, ship, 5);
    expect(ship.phase).toBe("unloading");
    const ev = stepSupplyShip(ledger, ship, HAULER_SPECS.hauler.unloadSeconds);
    expect(ev.delivered).toBe(100);
    expect(ledger.frontStockpile).toBe(100);
    expect(ship.phase).toBe("returning");
    runToIdle(ledger, ship);
    expect(ship.phase).toBe("idle");
    expect(ship.cargo).toBe(0);
    expect(ship.needsReload).toBe(true); // must be reloaded before running again
    expect(ship.tripsCompleted).toBe(1);
  });

  test("a launch that cannot be paid for refuses visibly and touches nothing", () => {
    const ledger = createSupplyLedger(50);
    const ship = createSupplyShip("s1", "hauler", 100);
    setLoadAmount(ship, 100); // 100 load + 12 run cost > 50 home
    const q = quoteLaunch(ledger, ship);
    expect(q.canAfford).toBe(false);
    expect(q.blocker).toBe("cannot-afford");
    expect(q.homeAfter).toBe(50 - 112);
    const r = launchRun(ledger, ship);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("cannot-afford");
    expect(ledger.homeSupplies).toBe(50);
    expect(ship.phase).toBe("idle");
  });

  test("no load, no launch; busy ship refuses a second launch", () => {
    const ledger = createSupplyLedger(1000);
    const ship = createSupplyShip("s1", "fatcat", 100);
    expect(launchRun(ledger, ship).reason).toBe("no-load");
    setLoadAmount(ship, 10);
    expect(launchRun(ledger, ship).ok).toBe(true);
    expect(launchRun(ledger, ship).reason).toBe("busy");
  });
});

describe("trip modes", () => {
  test("ONE manual trip: exactly one cycle, then idle", () => {
    const ledger = createSupplyLedger(5000);
    const ship = createSupplyShip("s1", "hauler", 180);
    setLoadAmount(ship, 50);
    setTripMode(ship, "one");
    launchRun(ledger, ship);
    runToIdle(ledger, ship);
    expect(ship.tripsCompleted).toBe(1);
    expect(ship.phase).toBe("idle");
    expect(ledger.frontStockpile).toBe(50);
  });

  test("RECURRING trips auto-loop and reload each cycle", () => {
    const ledger = createSupplyLedger(5000);
    const ship = createSupplyShip("s1", "hauler", 180);
    setLoadAmount(ship, 50);
    setTripMode(ship, "recurring");
    launchRun(ledger, ship);
    // Two full cycles land without any manual relaunch.
    let guard = 0;
    while (ship.tripsCompleted < 2 && guard++ < 500) stepSupplyShip(ledger, ship, 10);
    expect(ship.tripsCompleted).toBe(2);
    expect(ledger.frontStockpile).toBe(100);
    // Each cycle charged its own run cost + load.
    expect(ledger.homeSupplies <= 5000 - 2 * (50 + HAULER_SPECS.hauler.runCostSupplies)).toBe(true);
  });

  test("recurring loop stops VISIBLY when the next cycle is unaffordable", () => {
    const ledger = createSupplyLedger(50 + HAULER_SPECS.hauler.runCostSupplies); // exactly one cycle
    const ship = createSupplyShip("s1", "hauler", 180);
    setLoadAmount(ship, 50);
    setTripMode(ship, "recurring");
    launchRun(ledger, ship);
    runToIdle(ledger, ship);
    expect(ship.tripsCompleted).toBe(1);
    expect(ship.phase).toBe("idle");
    expect(ship.stoppedReason).toBe("cannot-afford");
  });
});

describe("AUTO-TO-FRONT-LINE", () => {
  test("keeps running until the battle is done", () => {
    const ledger = createSupplyLedger(5000);
    const ship = createSupplyShip("s1", "hauler", 180);
    setLoadAmount(ship, 40);
    setAutoFrontLine(ship, true);
    launchRun(ledger, ship);
    let guard = 0;
    while (ship.tripsCompleted < 2 && guard++ < 500) stepSupplyShip(ledger, ship, 10);
    expect(ship.tripsCompleted).toBeGreaterThan(1);
    runToIdle(ledger, ship, true); // battle done
    expect(ship.phase).toBe("idle");
    expect(ship.stoppedReason).toBe("battle-done");
  });

  test("switching it off mid-cycle finishes the cycle, then stands down", () => {
    const ledger = createSupplyLedger(5000);
    const ship = createSupplyShip("s1", "hauler", 180);
    setLoadAmount(ship, 40);
    setAutoFrontLine(ship, true);
    launchRun(ledger, ship);
    setAutoFrontLine(ship, false);
    runToIdle(ledger, ship);
    expect(ship.tripsCompleted).toBe(1);
    expect(ship.phase).toBe("idle");
    expect(ship.stoppedReason).toBe("switched-off");
  });
});

describe("THE SUPPLY LAW — an unfed turret is silent", () => {
  test("a turret with no feed does not fire and draws nothing", () => {
    const ledger = createSupplyLedger(0, 0);
    const book = createTurretFeedBook();
    const r = resolveTurretFire(book, ledger, "t1", "chaingun");
    expect(r.fired).toBe(false);
    expect(r.silent).toBe(true);
    expect(ledger.frontStockpile).toBe(0);
    expect(turretFeedState(book, "t1", "chaingun").shotsSilenced).toBe(1);
  });

  test("delivered supplies feed shots until the stockpile drains, then silence", () => {
    const ledger = createSupplyLedger(1000, 0);
    // Deliver 15 supplies to the front with a real run.
    const ship = createSupplyShip("s1", "hauler", 180);
    setLoadAmount(ship, 15);
    launchRun(ledger, ship);
    runToIdle(ledger, ship);
    expect(ledger.frontStockpile).toBe(15);
    const book = createTurretFeedBook();
    refreshTurretFeed(book, ledger);
    // Chaingun feed is 5/shot (owner-factored from its damage):
    // three shots fire, the fourth is silent.
    expect(resolveTurretFire(book, ledger, "t1", "chaingun").fired).toBe(true);
    expect(resolveTurretFire(book, ledger, "t1", "chaingun").fired).toBe(true);
    expect(resolveTurretFire(book, ledger, "t1", "chaingun").fired).toBe(true);
    const last = resolveTurretFire(book, ledger, "t1", "chaingun");
    expect(last.fired).toBe(false);
    expect(last.silent).toBe(true);
    expect(ledger.frontStockpile).toBe(0);
  });

  test("dearer guns drain faster: one trebuchet shot costs 9 (owner-factored)", () => {
    const ledger = createSupplyLedger(0, 10);
    const book = createTurretFeedBook();
    expect(resolveTurretFire(book, ledger, "t9", "trebuchet").fired).toBe(true);
    expect(ledger.frontStockpile).toBe(1);
    expect(resolveTurretFire(book, ledger, "t9", "trebuchet").silent).toBe(true);
  });
});
