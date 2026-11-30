// WORMHOLE — the model's pins (owner's specs, Nov 21 2026):
// the cycle lives 48 h and dies for 12 h; a pass spends the
// ship's whole mass and is refused only when NOTHING remains;
// a pass that spends her last pound closes her behind that
// ship; her read carries class + spots and NEVER a number of
// hers (no capacity, no clock — the owner's no-numbers law).
import { describe, expect, test } from "bun:test";
import {
  generateCycle,
  isPocketBelt,
  pocketField,
  POCKET_CHORUS_GRADE,
  POCKET_FIELD_SPEC,
  POCKET_SALVAGE_TIER,
  sanitizePocketShip,
  WORMHOLE_CLASS_BUDGET,
  WORMHOLE_DARK_MS,
  WORMHOLE_LIFE_MS,
} from "./wormhole";
// MASS CONVERGENCE (merge wave 2): the mass pins moved with the
// function — game/ship-mass.ts is the one mass source now.
import { shipMassOf } from "./ship-mass";
import {
  emptyWorldWormhole,
  judgePass,
  mergePocketLives,
  normalizeWorldWormhole,
  settleWormhole,
  wormholeReadFor,
} from "./wormhole-ledger";
import { spaceBelt } from "./space-belts";
import { BELT_SCAN_RANGE_M, PLANET_SCAN_RANGE_M, scanRangeFor, wormholeContact } from "./ground/sector-scan";

const WORLD = "draconians-world";
const T0 = 1_700_000_000_000;

describe("wormhole — generation", () => {
  test("deterministic off (world, cycle): the same derivation, every reader", () => {
    const a = generateCycle(WORLD, 3, T0);
    const b = generateCycle(WORLD, 3, T0);
    expect(a).toEqual(b);
    const c = generateCycle(WORLD, 4, T0);
    expect(c.cycleIndex).toBe(4);
  });

  test("her budget starts inside her class band, and her clock is 48 h", () => {
    for (let i = 0; i < 24; i++) {
      const c = generateCycle(WORLD, i, T0);
      const band = WORMHOLE_CLASS_BUDGET[c.cls];
      expect(c.capacityTotal >= band.min).toBe(true);
      expect(c.capacityTotal <= band.max).toBe(true);
      expect(c.capacityLeft).toBe(c.capacityTotal);
      expect(c.closesAt - c.spawnedAt).toBe(WORMHOLE_LIFE_MS);
      expect(c.phase).toBe("open");
    }
  });

  test("all three classes walk the world over enough cycles", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) seen.add(generateCycle(WORLD, i, T0).cls);
    expect(seen).toEqual(new Set(["Light", "Heavy", "Great"]));
  });
});

describe("wormhole — the clock (settle)", () => {
  test("an untouched file births cycle 0, open now", () => {
    const f = emptyWorldWormhole();
    expect(settleWormhole(f, WORLD, T0)).toBe(true);
    expect(f.cycle?.phase).toBe("open");
    expect(f.cycle?.spawnedAt).toBe(T0);
  });

  test("the timer closes her at 48 h; the dark runs 12 h; she respawns elsewhere", () => {
    const f = emptyWorldWormhole();
    settleWormhole(f, WORLD, T0);
    const firstSpot = f.cycle!.outside;
    // One minute before the close: still open.
    settleWormhole(f, WORLD, T0 + WORMHOLE_LIFE_MS - 60_000);
    expect(f.cycle?.phase).toBe("open");
    // At the close: dark, and the dark ends 12 h after the close.
    settleWormhole(f, WORLD, T0 + WORMHOLE_LIFE_MS);
    expect(f.cycle?.phase).toBe("dark");
    expect(f.cycle?.darkUntil).toBe(T0 + WORMHOLE_LIFE_MS + WORMHOLE_DARK_MS);
    // Through the dark: respawned, cycle 1, a fresh budget.
    settleWormhole(f, WORLD, T0 + WORMHOLE_LIFE_MS + WORMHOLE_DARK_MS);
    expect(f.cycle?.phase).toBe("open");
    expect(f.cycle?.cycleIndex).toBe(1);
    expect(f.cycle?.capacityLeft).toBe(f.cycle?.capacityTotal);
    expect(f.cycle!.outside).not.toEqual(firstSpot);
  });

  test("a world left alone for a week still lands on a live cycle", () => {
    const f = emptyWorldWormhole();
    settleWormhole(f, WORLD, T0);
    const later = T0 + 7 * 24 * 3600_000;
    settleWormhole(f, WORLD, later);
    const c = f.cycle!;
    expect(c.cycleIndex).toBeGreaterThan(1);
    if (c.phase === "open") expect(later).toBeLessThan(c.closesAt);
    else expect(later).toBeLessThan(c.darkUntil);
  });
});

describe("wormhole — the pass (the owner's corrected rule)", () => {
  test("a pass spends EXACTLY the ship's mass", () => {
    const f = emptyWorldWormhole();
    settleWormhole(f, WORLD, T0);
    const before = f.cycle!.capacityLeft;
    const v = judgePass(f, WORLD, 40, T0 + 1000);
    expect(v).toEqual({ passed: true, closedBehind: false });
    expect(f.cycle!.capacityLeft).toBe(before - 40);
  });

  test("ANY remainder passes — one pound is enough, and she closes behind that ship", () => {
    const f = emptyWorldWormhole();
    settleWormhole(f, WORLD, T0);
    f.cycle!.capacityLeft = 1;
    const v = judgePass(f, WORLD, 320, T0 + 2000); // a bare fatcat through a dying Light
    expect(v.passed).toBe(true);
    expect(v.closedBehind).toBe(true);
    expect(f.cycle?.phase).toBe("dark");
    expect(f.cycle?.darkUntil).toBe(T0 + 2000 + WORMHOLE_DARK_MS);
    // The ship behind him doesn't make it.
    expect(judgePass(f, WORLD, 40, T0 + 3000).passed).toBe(false);
  });

  test("spending her to exactly zero closes her behind the spender", () => {
    const f = emptyWorldWormhole();
    settleWormhole(f, WORLD, T0);
    const left = f.cycle!.capacityLeft;
    const v = judgePass(f, WORLD, left, T0 + 1000);
    expect(v).toEqual({ passed: true, closedBehind: true });
    expect(f.cycle?.phase).toBe("dark");
  });

  test("a dark wormhole refuses every pass", () => {
    const f = emptyWorldWormhole();
    settleWormhole(f, WORLD, T0);
    settleWormhole(f, WORLD, T0 + WORMHOLE_LIFE_MS);
    expect(f.cycle?.phase).toBe("dark");
    expect(judgePass(f, WORLD, 1, T0 + WORMHOLE_LIFE_MS + 1).passed).toBe(false);
  });
});

describe("wormhole — the read obeys the no-numbers law", () => {
  test("class + spots ride; capacity and clock NEVER do", () => {
    const f = emptyWorldWormhole();
    settleWormhole(f, WORLD, T0);
    const read = wormholeReadFor(f);
    expect(read.open).toBe(true);
    expect(read.cls).toBe(f.cycle!.cls);
    expect(read.outside).toEqual(f.cycle!.outside);
    const flat = JSON.stringify(read);
    expect(flat).not.toContain("capacity");
    expect(flat).not.toContain("closesAt");
    expect(flat).not.toContain("spawnedAt");
    expect(flat).not.toContain("darkUntil");
  });

  test("a dark wormhole reads as gone — no class, no spots", () => {
    const f = emptyWorldWormhole();
    settleWormhole(f, WORLD, T0);
    settleWormhole(f, WORLD, T0 + WORMHOLE_LIFE_MS);
    const read = wormholeReadFor(f);
    expect(read.open).toBe(false);
    expect(read.cls).toBeNull();
    expect(read.outside).toBeNull();
    expect(read.inside).toBeNull();
  });
});

describe("the pocket's identity — the devil's playground (owner, Nov 21 ~12:22)", () => {
  test("her salvage tier is the rarest; her Chorus stands at the roster's top grade", () => {
    expect(POCKET_SALVAGE_TIER).toBe("rarest");
    expect(POCKET_FIELD_SPEC.salvageTier).toBe("rarest");
    expect(POCKET_CHORUS_GRADE).toBe(5);
    expect(POCKET_FIELD_SPEC.chorusGrade).toBe(5);
  });
});

describe("the training gate — reach + the wormhole contact", () => {
  test("reach grows with level and tops out at the shipped ranges", () => {
    expect(scanRangeFor("belt", 0)).toBe(0);
    expect(scanRangeFor("planet", 0)).toBe(0);
    let prev = 0;
    for (let lv = 1; lv <= 5; lv++) {
      const r = scanRangeFor("belt", lv);
      expect(r > prev).toBe(true);
      prev = r;
    }
    expect(scanRangeFor("belt", 5)).toBe(BELT_SCAN_RANGE_M);
    expect(scanRangeFor("planet", 5)).toBe(PLANET_SCAN_RANGE_M);
    expect(scanRangeFor("belt", 99)).toBe(BELT_SCAN_RANGE_M);
  });

  test("her contact carries class + the tell — and no number of hers", () => {
    const c = wormholeContact("Heavy", 100, -50);
    expect(c.cls).toBe("wormhole");
    expect(c.classLine).toBe("Heavy wormhole");
    const flat = JSON.stringify(c);
    expect(flat).toContain("Negative mass");
    expect(flat).not.toContain("capacity");
    expect(flat).not.toContain("Left");
  });
});

describe("ship mass — hull + fit + cargo", () => {
  test("a bare scout masses her hull", () => {
    expect(shipMassOf({ cls: "scout", fitGun: null, fitTier: 0, holdUnits: 0, buggyAboard: false }).total).toBe(40);
  });

  test("fit, cargo and the buggy stack on the hull", () => {
    const m = shipMassOf({ cls: "fatcat", fitGun: "chaingun", fitTier: 2, holdUnits: 25_000, buggyAboard: true });
    expect(Math.round(m.total)).toBe(320 + 8 + 12 + Math.round(25_000 * 0.02) + 25);
  });
});

describe("the pocket field", () => {
  test("deterministic, belt-shaped, derelicts only — and not a belt", () => {
    const a = pocketField(WORLD);
    const b = pocketField(WORLD);
    expect(a).toEqual(b);
    expect(a.rocks.length).toBe(18);
    expect(a.rocks.every((r) => r.kind === "mining")).toBe(true);
    expect(isPocketBelt(a)).toBe(true);
    expect(isPocketBelt(spaceBelt(WORLD, 0))).toBe(false);
  });

  test("pocket lives merge monotonic — worked only ever rises", () => {
    const f = emptyWorldWormhole();
    expect(mergePocketLives(f, { "pocket-x-d0": 50 })).toBe(1);
    expect(mergePocketLives(f, { "pocket-x-d0": 30 })).toBe(0);
    expect(f.pocketLives["pocket-x-d0"]?.workedUnits).toBe(50);
    expect(mergePocketLives(f, { "pocket-x-d0": 80 })).toBe(1);
  });
});

describe("the marooned ship's record", () => {
  test("a true record survives its sanitize; a corrupt one reads absent", () => {
    const rec = sanitizePocketShip({ shipClass: "frigate", x: 100, z: -50, hold: { units: 10, embers: 6, alloys: 4 }, enteredAt: T0, cycleIndex: 2 });
    expect(rec?.shipClass).toBe("frigate");
    expect(rec?.hold.embers).toBe(6);
    expect(sanitizePocketShip({ shipClass: 7, x: "far" })).toBeNull();
    expect(sanitizePocketShip(null)).toBeNull();
  });

  test("the file normalize keeps a true cycle and drops a corrupt one", () => {
    const f = emptyWorldWormhole();
    settleWormhole(f, WORLD, T0);
    const round = normalizeWorldWormhole(JSON.parse(JSON.stringify(f)) as never);
    expect(round.cycle?.cls).toBe(f.cycle!.cls);
    const corrupt = normalizeWorldWormhole({ version: 1, cycle: { phase: "sideways" }, pocketLives: {} } as never);
    expect(corrupt.cycle).toBeNull();
  });
});
