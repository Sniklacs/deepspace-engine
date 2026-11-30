// Engine voices — the two-state law's pins (owner, Nov 9 2026).
// The pure brain and the seat table are judged here; the WebAudio
// shell is thin over them (the bench has no ears — Hans's device is
// the closing grade, as with every sound build).

import { describe, expect, test } from "bun:test";
import {
  ALL_ENGINE_FILES,
  ALL_ENGINE_PAIRS,
  ELECTRIC_PAIR,
  ENGINE_INPUT_FLOOR,
  ENGINE_MOVE_SPEED_FLOOR_MS,
  FUEL_PAIRS,
  MOTOR_VOLUME,
  SHIP_ELECTRIC_PAIR,
  SHIP_FUEL_PAIRS,
  engineFileFor,
  engineMoving,
  enginePairFor,
  engineVoiceCommand,
} from "./engine-voice";

describe("the seats — owner-closed picks, wired exactly", () => {
  test("the five Nov 8 fuel seats + the heart-approved Watchers rotary", () => {
    expect(FUEL_PAIRS.draconians.take).toContain("run-A");
    expect(FUEL_PAIRS.nephilim.take).toContain("hold-D");
    expect(FUEL_PAIRS.grays.take).toContain("hold-E");
    expect(FUEL_PAIRS.ashtar.take).toContain("hold-F");
    expect(FUEL_PAIRS.annunaki.take).toContain("boxerbuggy-A");
    expect(FUEL_PAIRS.watchers.take).toContain("rotary-B-CLEAN");
  });

  test("the Unbound fuel seat is BLANK — no entry, no substitute", () => {
    expect(FUEL_PAIRS.unbound).toBeUndefined();
    expect(enginePairFor("unbound", "fuel")).toBeNull();
    expect(enginePairFor("no-such-race", "fuel")).toBeNull();
    expect(enginePairFor(null, "fuel")).toBeNull();
  });

  test("battery speaks the one shared electric pair for EVERY race", () => {
    for (const race of ["draconians", "nephilim", "grays", "ashtar", "annunaki", "watchers", "unbound", null]) {
      expect(enginePairFor(race, "battery")?.id).toBe(ELECTRIC_PAIR.id);
    }
    expect(ELECTRIC_PAIR.take).toContain("electric-B");
  });

  test("every pair ships exactly two loop files, idle and full", () => {
    expect(ALL_ENGINE_FILES.length).toBe(ALL_ENGINE_PAIRS.length * 2);
    // No file serves two pairs — the ship/buggy separation is a
    // FILE separation, not a label.
    expect(new Set(ALL_ENGINE_FILES).size).toBe(ALL_ENGINE_FILES.length);
    for (const pair of ALL_ENGINE_PAIRS) {
      expect(pair.idleFile).toBe(`engine-${pair.id.replace("-fuel", "")}-idle.m4a`);
      expect(pair.fullFile).toBe(`engine-${pair.id.replace("-fuel", "")}-full.m4a`);
      expect(pair.idleFile).not.toBe(pair.fullFile);
      // Loop floors, stated honestly (Nov 10 2026): buggy pairs
      // carry ≥3 s as they always did. Two SHIP loops are shorter —
      // the Grays' and Watchers' takes had only ~2 s of honest
      // stretch left after the buggy's cuts (named in the
      // jet-stick checkpoint); their floor is 2 s, never silent
      // padding.
      const floor = pair.machine === "ship" ? 2 : 3;
      expect(pair.idleDurationS >= floor).toBe(true);
      expect(pair.fullDurationS >= floor).toBe(true);
      expect(ALL_ENGINE_FILES).toContain(pair.idleFile);
      expect(ALL_ENGINE_FILES).toContain(pair.fullFile);
    }
  });

  test("the Annunaki identity flag rides its provenance, not hidden", () => {
    expect(FUEL_PAIRS.annunaki.take).toContain("identity flag");
  });
});

describe("movement — the law's one trigger", () => {
  test("touching the drive is moving, even before she rolls", () => {
    expect(engineMoving(ENGINE_INPUT_FLOOR + 0.01, 0)).toBe(true);
    expect(engineMoving(1, 0)).toBe(true);
    expect(engineMoving(-1, 0)).toBe(true); // reverse is a touch too
  });

  test("rolling above the speed floor is moving, hands off", () => {
    expect(engineMoving(0, ENGINE_MOVE_SPEED_FLOOR_MS + 0.1)).toBe(true);
    expect(engineMoving(0, -12)).toBe(true);
  });

  test("stopped is stopped: no input, no roll, no creep past the floors", () => {
    expect(engineMoving(0, 0)).toBe(false);
    expect(engineMoving(ENGINE_INPUT_FLOOR, ENGINE_MOVE_SPEED_FLOOR_MS)).toBe(false);
    expect(engineMoving(0.01, 0.2)).toBe(false);
  });

  test("garbage reads as stopped, never as moving", () => {
    expect(engineMoving(Number.NaN, Number.NaN)).toBe(false);
    expect(engineMoving(Number.POSITIVE_INFINITY, 0)).toBe(false);
  });
});

describe("the brain — frame truth to sounding voice", () => {
  const base = { running: true, race: "draconians", source: "fuel" as const, moving: false, earshot01: 1 };

  test("stopped on fuel: the race's IDLE loop, at the seat's flat gain, halved by the owner's motor volume (Nov 21 2026)", () => {
    const cmd = engineVoiceCommand(base);
    expect(cmd.pair?.id).toBe("draconians-fuel");
    expect(cmd.state).toBe("idle");
    expect(cmd.file).toBe(FUEL_PAIRS.draconians.idleFile);
    expect(cmd.gain).toBeCloseTo(FUEL_PAIRS.draconians.gain * MOTOR_VOLUME);
    expect(MOTOR_VOLUME).toBe(0.5);
  });

  test("moving on fuel: the SAME race's FULL loop — the pair never changes with the state", () => {
    const cmd = engineVoiceCommand({ ...base, moving: true });
    expect(cmd.pair?.id).toBe("draconians-fuel");
    expect(cmd.state).toBe("full");
    expect(cmd.file).toBe(FUEL_PAIRS.draconians.fullFile);
    expect(cmd.gain).toBeCloseTo(FUEL_PAIRS.draconians.gain * MOTOR_VOLUME);
  });

  test("the cascade flip swaps the PAIR, not a rate: battery speaks the electric pair", () => {
    const idle = engineVoiceCommand({ ...base, source: "battery" });
    const full = engineVoiceCommand({ ...base, source: "battery", moving: true });
    expect(idle.file).toBe(ELECTRIC_PAIR.idleFile);
    expect(full.file).toBe(ELECTRIC_PAIR.fullFile);
    expect(idle.pair?.id).toBe(full.pair?.id);
  });

  test("the Unbound on battery speaks (their primary); on fuel, silence — no file is ever requested", () => {
    expect(engineVoiceCommand({ ...base, race: "unbound", source: "battery" }).file).toBe(ELECTRIC_PAIR.idleFile);
    expect(engineVoiceCommand({ ...base, race: "unbound", source: "battery", moving: true }).file).toBe(ELECTRIC_PAIR.fullFile);
    const fuel = engineVoiceCommand({ ...base, race: "unbound", source: "fuel", moving: true });
    expect(fuel.pair).toBeNull();
    expect(fuel.file).toBeNull();
    expect(fuel.gain).toBe(0);
  });

  test("not running is silent — parked, dry, absent", () => {
    expect(engineVoiceCommand({ ...base, running: false }).file).toBeNull();
    expect(engineVoiceCommand({ ...base, running: false, moving: true }).file).toBeNull();
  });

  test("out of earshot is silent; half earshot halves the gain in BOTH states", () => {
    expect(engineVoiceCommand({ ...base, earshot01: 0 }).file).toBeNull();
    for (const moving of [false, true]) {
      const full = engineVoiceCommand({ ...base, moving }).gain;
      const half = engineVoiceCommand({ ...base, moving, earshot01: 0.5 }).gain;
      expect(half).toBeCloseTo(full / 2);
    }
  });

  test("state is a step, not a slope: the gain does not breathe with the state", () => {
    // The two-state law has no in-between: idle gain == full gain for
    // the same frame; the loops' own recorded levels carry the states.
    expect(engineVoiceCommand(base).gain).toBeCloseTo(engineVoiceCommand({ ...base, moving: true }).gain);
  });
});

describe("THE SHIP SPEAKS ELECTRIC-B (owner ruling, Nov 10 2026 ~20:16 EST)", () => {
  const races = ["draconians", "nephilim", "grays", "ashtar", "annunaki", "watchers"];

  test("a ship speaks ELECTRIC_PAIR on battery AND on fuel — every race, incl. the Unbound", () => {
    for (const race of [...races, "unbound", null]) {
      expect(enginePairFor(race, "battery", "ship")?.id).toBe(ELECTRIC_PAIR.id);
      expect(enginePairFor(race, "fuel", "ship")?.id).toBe(ELECTRIC_PAIR.id);
    }
    expect(ELECTRIC_PAIR.take).toContain("electric-B");
  });

  test("the brain routes the ship seat to the electric-B files in both states", () => {
    const frame = { running: true, race: "annunaki", source: "fuel" as const, moving: true, earshot01: 1 };
    expect(engineVoiceCommand({ ...frame, machine: "ship" }).file).toBe(ELECTRIC_PAIR.fullFile);
    expect(engineVoiceCommand({ ...frame, machine: "ship", moving: false }).file).toBe(ELECTRIC_PAIR.idleFile);
    const bat = { ...frame, source: "battery" as const };
    expect(engineVoiceCommand({ ...bat, machine: "ship" }).file).toBe(ELECTRIC_PAIR.fullFile);
  });

  test("the buggy is untouched: fuel speaks the race pair, battery the shared electric pair", () => {
    const frame = { running: true, race: "annunaki", source: "fuel" as const, moving: true, earshot01: 1 };
    expect(engineVoiceCommand({ ...frame, machine: "buggy" }).file).toBe(FUEL_PAIRS.annunaki.fullFile);
    expect(engineVoiceCommand(frame).file).toBe(FUEL_PAIRS.annunaki.fullFile);
    expect(engineVoiceCommand({ ...frame, source: "battery" as const }).file).toBe(ELECTRIC_PAIR.fullFile);
    // The Unbound buggy's fuel seat stays blank — silence, as ruled.
    expect(enginePairFor("unbound", "fuel", "buggy")).toBeNull();
  });

  test("the retired ship pairs are unreachable: not in the preload list", () => {
    expect(ALL_ENGINE_PAIRS).not.toContain(SHIP_ELECTRIC_PAIR);
    for (const p of Object.values(SHIP_FUEL_PAIRS)) expect(ALL_ENGINE_PAIRS).not.toContain(p);
  });
});

describe("the file read", () => {
  test("engineFileFor answers the state's own file", () => {
    const pair = FUEL_PAIRS.watchers;
    expect(engineFileFor(pair, "idle")).toBe(pair.idleFile);
    expect(engineFileFor(pair, "full")).toBe(pair.fullFile);
  });
});
