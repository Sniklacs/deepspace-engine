import { describe, expect, test } from "bun:test";
import {
  BATTERY_CELL_RANGE_M,
  BUGGY_TANK,
  FACTORY_FILL,
  FUEL_PACK_RANGE_M,
  SHIP_BURN_MULTIPLIER,
  activeWholePacks,
  burnPerMeter,
  cascadeLine,
  createMachinePower,
  emptyMachinePower,
  loadMachinePower,
  machineCanMove,
  machineSilent,
  powerOrderFor,
  sanitizeMachinePower,
  settleActiveSource,
  stepMachinePower,
} from "./vehicle-power";

describe("per-race power order (doctrine: data, not hardcode)", () => {
  test("the fleet burns fuel first, battery the quiet reserve", () => {
    for (const race of ["grays", "nephilim", "draconians", "anunnaki", "ashtar", "watchers"]) {
      expect(powerOrderFor(race)).toEqual(["fuel", "battery"]);
    }
    expect(powerOrderFor(null)).toEqual(["fuel", "battery"]);
    expect(powerOrderFor("nonsense")).toEqual(["fuel", "battery"]);
  });

  test("THE UNBOUND INVERT: battery primary, fuel emergency only", () => {
    expect(powerOrderFor("unbound")).toEqual(["battery", "fuel"]);
    expect(createMachinePower("unbound").active).toBe("battery");
    expect(createMachinePower("watchers").active).toBe("fuel");
  });
});

describe("the burn", () => {
  test("driving burns the active source at the named rate; parked burns nothing", () => {
    const p = createMachinePower("watchers");
    stepMachinePower(p, 0);
    expect(p.fuel).toBe(FACTORY_FILL.fuel);
    stepMachinePower(p, FUEL_PACK_RANGE_M / 2);
    expect(p.fuel).toBeCloseTo(FACTORY_FILL.fuel - 0.5, 9);
    expect(p.battery).toBe(FACTORY_FILL.battery); // the reserve is untouched
  });

  test("a fuel pack is ~25 miles of buggy driving (the owner's pencil)", () => {
    expect(FUEL_PACK_RANGE_M).toBeGreaterThan(39_000);
    expect(FUEL_PACK_RANGE_M).toBeLessThan(41_500);
    expect(burnPerMeter("fuel") * FUEL_PACK_RANGE_M).toBeCloseTo(1, 9);
    expect(burnPerMeter("battery") * BATTERY_CELL_RANGE_M).toBeCloseTo(1, 9);
  });

  test("a ship burns deeper per meter than a buggy", () => {
    const buggy = emptyMachinePower("grays");
    buggy.fuel = 1;
    const ship = emptyMachinePower("grays");
    ship.fuel = 1;
    stepMachinePower(buggy, 1_000);
    stepMachinePower(ship, 1_000, { ship: true });
    expect(1 - ship.fuel).toBeCloseTo((1 - buggy.fuel) * SHIP_BURN_MULTIPLIER, 9);
  });

  test("the planet size factor scales the burn (bigger world, thirstier mile)", () => {
    const small = emptyMachinePower("grays");
    small.fuel = 2;
    const big = emptyMachinePower("grays");
    big.fuel = 2;
    stepMachinePower(small, 1_000, { planetSizeFactor: 1 });
    stepMachinePower(big, 1_000, { planetSizeFactor: 2 });
    expect(2 - big.fuel).toBeCloseTo((2 - small.fuel) * 2, 9);
  });
});

describe("the cascade", () => {
  test("active runs dry mid-step: seamless switch, the rest of the step rides the reserve", () => {
    const p = emptyMachinePower("draconians");
    p.fuel = 0.25; // a quarter pack
    p.battery = 1;
    const step = FUEL_PACK_RANGE_M * 0.25 + BATTERY_CELL_RANGE_M * 0.5;
    const ev = stepMachinePower(p, step);
    expect(ev.switched).toEqual({ from: "fuel", to: "battery" });
    expect(p.active).toBe("battery");
    expect(p.fuel).toBe(0);
    expect(p.battery).toBeCloseTo(0.5, 9);
    expect(ev.died).toBe(false);
  });

  test("the Unbound cascade runs the other way: battery dies, fuel answers", () => {
    const p = emptyMachinePower("unbound");
    p.battery = 0.1;
    p.fuel = 1;
    const ev = stepMachinePower(p, BATTERY_CELL_RANGE_M * 0.1 + 100);
    expect(ev.switched).toEqual({ from: "battery", to: "fuel" });
    expect(p.active).toBe("fuel");
    expect(machineSilent(p)).toBe(false);
  });

  test("both dry: she dies on the emptying step, and only there", () => {
    const p = emptyMachinePower("grays");
    p.fuel = 0.1;
    p.battery = 0;
    const ev = stepMachinePower(p, FUEL_PACK_RANGE_M); // way past dry
    expect(ev.died).toBe(true);
    expect(machineCanMove(p)).toBe(false);
    const again = stepMachinePower(p, 100);
    expect(again.died).toBe(false); // no re-fire on a dead machine
  });

  test("silent mode reads true only while battery actually burns", () => {
    const p = createMachinePower("unbound");
    expect(machineSilent(p)).toBe(true);
    p.battery = 0;
    expect(machineSilent(p)).toBe(false);
  });

  test("the cascade line names the new source (bare text at the view)", () => {
    expect(cascadeLine("battery", "fuel").includes("fuel")).toBe(true);
    expect(cascadeLine("fuel", "battery").includes("battery")).toBe(true);
  });
});

describe("the supply count read", () => {
  test("active whole packs: the HUD counts what she'll burn next, in wholes", () => {
    const p = emptyMachinePower("watchers");
    p.fuel = 2.7;
    p.battery = 3;
    expect(activeWholePacks(p)).toBe(2);
    p.active = "battery";
    expect(activeWholePacks(p)).toBe(3);
  });
});

describe("loading aboard (stores → machine, one ledger truth)", () => {
  test("whole packs move out of the stores into the tank, capped by room and stores", () => {
    const holder = { resources: { gas: 10, battery: 1 } };
    const p = emptyMachinePower("grays");
    const moved = loadMachinePower(holder, p, BUGGY_TANK, { fuel: 99, battery: 99 });
    expect(moved.fuel).toBe(BUGGY_TANK.fuel); // tank cap
    expect(moved.battery).toBe(1); // stores cap
    expect(holder.resources.gas).toBe(10 - BUGGY_TANK.fuel);
    expect(holder.resources.battery).toBe(0);
    expect(p.fuel).toBe(BUGGY_TANK.fuel);
  });

  test("a loaded-dead machine settles onto the source that holds charge", () => {
    const p = emptyMachinePower("grays"); // active: fuel (dry)
    p.battery = 2;
    settleActiveSource(p, "grays");
    expect(p.active).toBe("battery");
    const q = emptyMachinePower("unbound"); // active: battery (dry), fuel loaded
    q.fuel = 1;
    settleActiveSource(q, "unbound");
    expect(q.active).toBe("fuel");
  });
});

describe("persistence read (sanitize)", () => {
  test("counts clamp to the tank, a bad active falls to the race's primary", () => {
    const p = sanitizeMachinePower({ battery: 99, fuel: -3, active: "warp" }, BUGGY_TANK, "unbound");
    expect(p).not.toBeNull();
    expect(p!.battery).toBe(BUGGY_TANK.battery);
    expect(p!.fuel).toBe(0);
    expect(p!.active).toBe("battery"); // unbound primary
    expect(sanitizeMachinePower(null, BUGGY_TANK, "grays")).toBeNull();
    expect(sanitizeMachinePower({ battery: "x", fuel: 1 }, BUGGY_TANK, "grays")).toBeNull();
  });
});
