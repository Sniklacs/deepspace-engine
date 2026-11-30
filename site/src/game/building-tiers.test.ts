// building-tiers.test.ts — BUILDING TIERS (owner Oct 22 2026;
// design/building-tiers.md): the shared curve, the trunk, the ledger,
// the migration that never drops a colony, and the ruled formulas
// (Lab ember burn, Sanctuary beds, sub-colony caps) pinned against
// the doc's own printed numbers.
import { describe, expect, test } from "bun:test";
import {
  ALLIANCE_HALL_TIERS,
  BUILDING_BASE_COST,
  CRADLE_TIERS,
  LAB_TIERS,
  SANCTUARY_TIERS,
  SHIP_FACTORY_TIERS,
  TIER_CONFIG,
  allianceTierLedger,
  armoryTierExtraSlots,
  barracksTierFx,
  buildingTier,
  buildingTierJob,
  cradleTierOf,
  derivedCradleTier,
  effectiveTier,
  ensureBuildingTiers,
  explorationTierFx,
  hallTierOf,
  kittyCapacity,
  labBenches,
  labEmberBurn,
  labResearchTimeMult,
  logisticsTierFx,
  nextTierLedger,
  probeTierFx,
  resetBuildingTiersForSeason,
  resolveBuildingTiers,
  sanctuaryTierBedsBase,
  sanctuaryTierHealMult,
  shipConcurrentCap,
  shipFactoryTierOf,
  shipOrderCap,
  startBuildingTier,
  subColonyCap,
  tierGate,
  tierStepCost,
  type AllianceTierShape,
} from "./building-tiers";
import { TROOPS_CONFIG } from "./war/troops";
import type { GameState } from "./types";
import * as engine from "./engine";

const H = 3600_000;

/** A founded colony state with deep pockets, tiers untouched. */
function richState(): GameState {
  const s = engine.newGame("Tier Tester", "draconians" as never, 1_000_000);
  s.resources.supplies = 1_000_000;
  s.resources.warplate = 100_000;
  s.codices = 100_000;
  return s;
}

function setTier(s: GameState, id: Parameters<typeof buildingTier>[1], tier: number) {
  const rec = ensureBuildingTiers(s);
  rec.tiers[id] = tier;
}

describe("the shared cost curve (doc §3)", () => {
  test("Cradle steps print the doc's numbers", () => {
    expect(tierStepCost("cradle", 1)).toEqual({ supplies: 400, warplate: 30, codices: 8, timeMs: 2 * H });
    expect(tierStepCost("cradle", 2)).toEqual({ supplies: 1000, warplate: 75, codices: 20, timeMs: 5 * H });
    expect(tierStepCost("cradle", 3)).toEqual({ supplies: 2400, warplate: 180, codices: 48, timeMs: 12 * H });
    expect(tierStepCost("cradle", 4)).toEqual({ supplies: 5600, warplate: 420, codices: 112, timeMs: 28 * H });
    expect(tierStepCost("cradle", 5)).toBeNull();
  });

  test("Lab, Armory, Scout, Alliance Hall, Ship Factory steps match the doc", () => {
    expect(tierStepCost("lab", 4)).toEqual({ supplies: 3500, warplate: 140, codices: 280, timeMs: 14 * H });
    expect(tierStepCost("armory", 2)).toEqual({ supplies: 875, warplate: 75, codices: 20, timeMs: 225 * 60_000 });
    expect(tierStepCost("probes", 1)).toEqual({ supplies: 200, warplate: 15, codices: 12, timeMs: 45 * 60_000 });
    expect(tierStepCost("alliance-hall", 3)).toEqual({ supplies: 6000, warplate: 480, codices: 120, timeMs: 24 * H });
    expect(tierStepCost("ship-factory", 4)).toEqual({ supplies: 8400, warplate: 840, codices: 140, timeMs: 28 * H });
  });

  test("every building's base is the doc's §3 base row", () => {
    for (const [id, base] of Object.entries(BUILDING_BASE_COST)) {
      const step = tierStepCost(id as never, 1)!;
      expect(step.supplies).toBe(base.supplies);
      expect(step.warplate).toBe(base.warplate);
      expect(step.codices).toBe(base.codices);
    }
  });
});

describe("migration — the building system lands without a nerf", () => {
  test("a pre-tier save seeds its Cradle from the old derivation", () => {
    const s = richState();
    s.deployedDomains = { weaponry: 4, agriculture: 4, economy: 4, logistics: 0, industry: 0 } as never;
    expect(derivedCradleTier(s)).toBe(4); // 12 levels → 1 + 3
    delete (s as { buildingTiers?: unknown }).buildingTiers;
    const rec = ensureBuildingTiers(s);
    expect(rec.tiers.cradle).toBe(4);
    expect(cradleTierOf(s)).toBe(4);
    expect(engine.cradleTier(s)).toBe(4);
  });

  test("every other house starts at T1 — as built", () => {
    const s = richState();
    for (const id of ["lab", "barracks", "forge", "armory", "exploration", "logistics", "sanctuary", "arena", "probes"] as const) {
      expect(buildingTier(s, id)).toBe(1);
    }
  });

  test("the mode switch still reads the derivation when set to derived", () => {
    const s = richState();
    s.deployedDomains = { weaponry: 8, agriculture: 0, economy: 0, logistics: 0, industry: 0 } as never;
    const prev = TIER_CONFIG.cradleTierMode;
    TIER_CONFIG.cradleTierMode = "derived";
    try {
      expect(cradleTierOf(s)).toBe(3);
    } finally {
      TIER_CONFIG.cradleTierMode = prev;
    }
  });

  test("the Cradle's garrison ladder is troops.ts's own table", () => {
    expect([...CRADLE_TIERS.garrisonCap]).toEqual([...TROOPS_CONFIG.homeGarrisonCapByTier]);
  });
});

describe("the ledger + the build (doc §2)", () => {
  test("hold / cost / remains read from state before the tap", () => {
    const s = richState();
    setTier(s, "cradle", 5);
    s.resources.supplies = 1000;
    s.resources.warplate = 100;
    s.codices = 50;
    const led = nextTierLedger(s, "lab")!;
    expect(led.toTier).toBe(2);
    expect(led.cost).toEqual({ supplies: 250, warplate: 10, codices: 20, timeMs: 3_600_000 });
    expect(led.held).toEqual({ supplies: 1000, warplate: 100, codices: 50 });
    expect(led.remains).toEqual({ supplies: 750, warplate: 90, codices: 30 });
    expect(led.affordable).toBe(true);
  });

  test("starting a build charges exactly the ledger, once, and resolves on the clock", () => {
    const s = richState();
    setTier(s, "cradle", 5);
    const before = { sup: s.resources.supplies, wp: s.resources.warplate, cod: s.codices };
    const r = startBuildingTier(s, "lab", 5_000);
    expect(r.ok).toBe(true);
    expect(s.resources.supplies).toBe(before.sup - 250);
    expect(s.resources.warplate).toBe(before.wp - 10);
    expect(s.codices).toBe(before.cod - 20);
    expect(buildingTier(s, "lab")).toBe(1); // not yet — the build is rising
    expect(buildingTierJob(s, "lab")?.toTier).toBe(2);
    // A second tap while rising refuses and spends nothing.
    const r2 = startBuildingTier(s, "lab", 6_000);
    expect(r2.ok).toBe(false);
    expect(s.resources.supplies).toBe(before.sup - 250);
    // The clock lands it.
    const done = resolveBuildingTiers(s, 5_000 + r.job!.durationMs);
    expect(done).toEqual([{ id: "lab", tier: 2 }]);
    expect(buildingTier(s, "lab")).toBe(2);
    expect(buildingTierJob(s, "lab")).toBeNull();
    // Idempotent: resolving again does nothing.
    expect(resolveBuildingTiers(s, 5_000 + r.job!.durationMs + 1)).toEqual([]);
  });

  test("an unaffordable build refuses and spends nothing", () => {
    const s = richState();
    s.resources.supplies = 10;
    const r = startBuildingTier(s, "cradle", 0);
    expect(r.ok).toBe(false);
    expect(s.resources.supplies).toBe(10);
    expect(buildingTierJob(s, "cradle")).toBeNull();
  });

  test("the Cradle's own time bend shortens later builds (T4 −10%)", () => {
    const s = richState();
    setTier(s, "cradle", 4);
    const led = nextTierLedger(s, "lab")!;
    expect(led.durationMs).toBe(Math.round(H * 0.9));
  });

  test("effectiveTier counts a finished build before advance resolves it", () => {
    const s = richState();
    setTier(s, "cradle", 5);
    startBuildingTier(s, "lab", 0);
    const job = buildingTierJob(s, "lab")!;
    expect(effectiveTier(s, "lab", job.startedAt + job.durationMs)).toBe(2);
    expect(effectiveTier(s, "lab", job.startedAt)).toBe(1);
  });
});

describe("the trunk (doc §2, switch (a))", () => {
  test("no house rises past the Cradle: tier ≤ Cradle tier, always", () => {
    const s = richState();
    expect(cradleTierOf(s)).toBe(1);
    // Lab T2 under a T1 Cradle refuses, names the Cradle, points at it.
    const gate = tierGate(s, "lab");
    expect(gate.ok).toBe(false);
    expect(gate.go).toBe("cradle");
    const r = startBuildingTier(s, "lab", 0);
    expect(r.ok).toBe(false);
    expect(r.go).toBe("cradle");
    // Raise the Cradle first — then the Lab may follow to the same tier.
    expect(startBuildingTier(s, "cradle", 0).ok).toBe(true);
    resolveBuildingTiers(s, 3 * H);
    expect(cradleTierOf(s)).toBe(2);
    expect(startBuildingTier(s, "lab", 3 * H).ok).toBe(true);
    resolveBuildingTiers(s, 3 * H + 2 * H);
    expect(buildingTier(s, "lab")).toBe(2);
    // And no further: T3 waits on a T3 Cradle.
    expect(startBuildingTier(s, "lab", 6 * H).ok).toBe(false);
  });

  test("the Cradle itself is never trunk-gated, and the switch lifts the rule", () => {
    const s = richState();
    expect(tierGate(s, "cradle").ok).toBe(true);
    const prev = TIER_CONFIG.trunkRule;
    TIER_CONFIG.trunkRule = false;
    try {
      expect(tierGate(s, "lab").ok).toBe(true);
    } finally {
      TIER_CONFIG.trunkRule = prev;
    }
  });

  test("colony build slots: one build at a time under a T1 Cradle, two from T2", () => {
    const s = richState();
    setTier(s, "cradle", 5);
    // Cradle T5 still caps slots by ITS OWN ladder (buildSlots[4] = 2).
    expect(startBuildingTier(s, "lab", 0).ok).toBe(true);
    expect(startBuildingTier(s, "forge", 0).ok).toBe(true);
    const third = startBuildingTier(s, "armory", 0);
    expect(third.ok).toBe(false);
    expect(third.error?.includes("builders are committed")).toBe(true);
  });
});

describe("the ruled formulas", () => {
  test("Lab ember burn ladder (doc §5): 2 → 4 → 6 → 10 → 14", () => {
    const s = richState();
    expect(LAB_TIERS.emberBurn).toEqual([2, 4, 6, 10, 14]);
    for (let t = 1; t <= 5; t++) {
      setTier(s, "lab", t);
      expect(labEmberBurn(s)).toBe([2, 4, 6, 10, 14][t - 1]);
      expect(labResearchTimeMult(s)).toBe([1, 0.9, 0.8, 0.7, 0.6][t - 1]);
    }
    setTier(s, "lab", 3);
    expect(labBenches(s)).toBe(2);
  });

  test("Sanctuary tier floor (doc §11): beds base 20 → 70, heal ×1.00 → ×0.80", () => {
    const s = richState();
    expect(SANCTUARY_TIERS.bedsBase).toEqual([20, 30, 40, 55, 70]);
    for (let t = 1; t <= 5; t++) {
      setTier(s, "sanctuary", t);
      expect(sanctuaryTierBedsBase(s)).toBe([20, 30, 40, 55, 70][t - 1]);
      expect(sanctuaryTierHealMult(s)).toBe([1, 0.95, 0.9, 0.85, 0.8][t - 1]);
    }
  });

  test("sub-colony cap rides the Cradle ladder (doc §4, carrier (b))", () => {
    const s = richState();
    for (let t = 1; t <= 5; t++) {
      setTier(s, "cradle", t);
      expect(subColonyCap(s)).toBe(t); // 1..5 — the ladder IS the count
    }
    const prev = TIER_CONFIG.subColonyCapCarrier;
    TIER_CONFIG.subColonyCapCarrier = "research";
    try {
      expect(subColonyCap(s)).toBe(1); // the parked line reads as founding 1 until built
    } finally {
      TIER_CONFIG.subColonyCapCarrier = prev;
    }
  });

  test("Barracks / Armory / Exploration / Logistics / Probe readers follow their tables", () => {
    const s = richState();
    setTier(s, "barracks", 4);
    expect(barracksTierFx(s)).toEqual({ musterTimeMult: 0.55, ordersHeld: 18, musterLines: 2 });
    setTier(s, "armory", 5);
    expect(armoryTierExtraSlots(s)).toBe(4);
    setTier(s, "exploration", 3);
    expect(explorationTierFx(s).slotBonus).toBe(1);
    expect(explorationTierFx(s).supplyCostMult).toBe(0.95);
    setTier(s, "logistics", 5);
    expect(logisticsTierFx(s).klaxonMusterMult).toBe(0.6);
    expect(logisticsTierFx(s).autoPlays).toBe(3);
    setTier(s, "probes", 4);
    expect(probeTierFx(s)).toEqual({ readyCap: TIER_CONFIG.probeReadyBase + 6, paired: false, sightRings: 1 });
    setTier(s, "probes", 5);
    expect(probeTierFx(s).paired).toBe(true);
  });
});

describe("alliance houses (doc §14)", () => {
  const hall: AllianceTierShape = { hallTier: 1, shipyard: { level: 1 }, kitty: { supplies: 0 } };

  test("kitty capacity bends with the Hall ladder over the invented base", () => {
    expect(kittyCapacity(hall)).toBe(TIER_CONFIG.kittyBaseCapacity);
    expect(kittyCapacity({ ...hall, hallTier: 2 })).toBe(TIER_CONFIG.kittyBaseCapacity * 2);
    expect(kittyCapacity({ ...hall, hallTier: 5 })).toBe(TIER_CONFIG.kittyBaseCapacity * 4);
    expect(ALLIANCE_HALL_TIERS.kittyCapMult).toEqual([1, 2, 2, 4, 4]);
  });

  test("ship concurrency and the order cap compose Factory + Hall", () => {
    expect(shipFactoryTierOf(hall)).toBe(1);
    expect(shipConcurrentCap(hall)).toBe(TIER_CONFIG.shipBaseConcurrent);
    expect(shipOrderCap(hall)).toBe(
      TIER_CONFIG.shipBaseConcurrent + TIER_CONFIG.shipBaseQueueExtra,
    );
    const grown: AllianceTierShape = { hallTier: 4, shipyard: { level: 4 } };
    expect(shipConcurrentCap(grown)).toBe(TIER_CONFIG.shipBaseConcurrent + 2);
    expect(shipOrderCap(grown)).toBe(TIER_CONFIG.shipBaseConcurrent + 2 + TIER_CONFIG.shipBaseQueueExtra + 2);
    expect(SHIP_FACTORY_TIERS.concurrentBonus).toEqual([0, 1, 1, 2, 2]);
  });

  test("the alliance ledger rides the same curve", () => {
    const led = allianceTierLedger(hall, "alliance-hall", { supplies: 5000, warplate: 500, codices: 100 })!;
    expect(led.toTier).toBe(2);
    expect(led.cost).toEqual({ supplies: 1000, warplate: 80, codices: 20, timeMs: 4 * 3_600_000 });
    expect(led.remains).toEqual({ supplies: 4000, warplate: 420, codices: 80 });
    expect(hallTierOf(hall)).toBe(1);
  });
});

describe("the season switch (c) — persist is the shipped default", () => {
  test("reset wipes tiers and builds, and touches nothing else", () => {
    const s = richState();
    setTier(s, "lab", 4);
    const items = s.forgeItems.length;
    resetBuildingTiersForSeason(s);
    expect(buildingTier(s, "lab")).toBe(1);
    expect(s.forgeItems.length).toBe(items);
    expect(TIER_CONFIG.tiersPersistAcrossSeasons).toBe(true);
  });
});
