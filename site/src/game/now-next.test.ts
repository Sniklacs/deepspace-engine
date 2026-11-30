// now-next.test.ts — PROGRESSION TRANSPARENCY pins (owner directive,
// Nov 5 2026: attributes as what they are and what they can be, before
// the player commits). The contract under test:
//   1. The building reader's values EQUAL the tier tables' own values
//      at every tier — the card can never promise what the house
//      doesn't do (one truth, read from the definitions).
//   2. Delta math: signed counts, mult deltas as the percentage the
//      multiplier moves, bool unlocks, flat rows that say nothing.
//   3. MAX honesty: at a ladder's top the reading says maxed and every
//      row's next is null — no fake next column.
//   4. The NEED / HAVE / SHORT boundary: a ledger whose held == cost
//      is affordable; one less is not.
// (String assertions use includes()/toBe — this config's bun:test
// typing lacks some matchers; see the field log.)
import { describe, expect, test } from "bun:test";
import {
  ALLIANCE_HALL_TIERS,
  ARENA_TIERS,
  CRADLE_TIERS,
  LAB_TIERS,
  LOGISTICS_BASE_AUTO_PLAYS,
  PROBE_TIERS,
  SHIP_FACTORY_TIERS,
  TIER_CONFIG,
  nextTierLedger,
  shipOrderCap,
  type AllianceTierShape,
} from "./building-tiers";
import { BUILDING_ATTR_DEFS, buildingAttrValues, buildingNowNext } from "./building-attrs";
import { deltaKind, deltaText, numericDelta, pairRows, type NowNextRow } from "./now-next";
import { ORACLES, ORACLE_LEVELS, oracleLevel, oracleWeightingAtLevel } from "./oracles";
import * as engine from "./engine";
import type { GameState } from "./types";

function row(rows: NowNextRow[], attr: string): NowNextRow {
  const r = rows.find((x) => x.labelKey.endsWith(`.${attr}`));
  if (!r) throw new Error(`no row for ${attr}`);
  return r;
}

describe("the building reader reads the tables themselves", () => {
  test("cradle values equal CRADLE_TIERS at every tier", () => {
    for (let tier = 1; tier <= 5; tier++) {
      const v = buildingAttrValues("cradle", tier);
      const i = tier - 1;
      expect(v[0]).toBe(CRADLE_TIERS.garrisonCap[i]);
      expect(v[1]).toBe(CRADLE_TIERS.subColonies[i]);
      expect(v[2]).toBe(CRADLE_TIERS.buildTimeMult[i]);
      expect(v[3]).toBe(CRADLE_TIERS.buildSlots[i]);
      expect(v[4]).toBe(CRADLE_TIERS.farmMult[i]);
    }
  });

  test("lab + probes + arena values equal their tables", () => {
    for (let tier = 1; tier <= 5; tier++) {
      const i = tier - 1;
      const lab = buildingAttrValues("lab", tier);
      expect(lab[0]).toBe(LAB_TIERS.emberBurn[i]);
      expect(lab[1]).toBe(LAB_TIERS.researchTimeMult[i]);
      expect(lab[2]).toBe(LAB_TIERS.benches[i]);
      const probes = buildingAttrValues("probes", tier);
      expect(probes[0]).toBe(TIER_CONFIG.probeReadyBase + PROBE_TIERS.readyBonus[i]);
      expect(probes[1]).toBe(PROBE_TIERS.sightRings[i]);
      expect(probes[2]).toBe(PROBE_TIERS.paired[i]);
      const arena = buildingAttrValues("arena", tier);
      expect(arena[0]).toBe(ARENA_TIERS.practiceMaxGrade[i]);
      expect(arena[2]).toBe(ARENA_TIERS.practiceFilm[i]);
    }
  });

  test("ship-factory orders equal shipOrderCap at the same shape", () => {
    const alliance: AllianceTierShape = { hallTier: 3, shipyard: { level: 1 } };
    for (let tier = 1; tier <= 5; tier++) {
      const v = buildingAttrValues("ship-factory", tier, alliance);
      expect(v[0]).toBe(TIER_CONFIG.shipBaseConcurrent + SHIP_FACTORY_TIERS.concurrentBonus[tier - 1]);
      expect(v[1]).toBe(shipOrderCap({ ...alliance, shipyard: { level: tier } }));
      expect(v[2]).toBe(SHIP_FACTORY_TIERS.preloadedStores[tier - 1]);
    }
  });

  test("alliance-hall kitty equals base × the Hall ladder", () => {
    for (let tier = 1; tier <= 5; tier++) {
      const v = buildingAttrValues("alliance-hall", tier, { hallTier: tier });
      expect(v[0]).toBe(TIER_CONFIG.kittyBaseCapacity * ALLIANCE_HALL_TIERS.kittyCapMult[tier - 1]);
    }
  });

  test("every house's defs and values stay in step (no ragged rows)", () => {
    const ids = Object.keys(BUILDING_ATTR_DEFS) as (keyof typeof BUILDING_ATTR_DEFS)[];
    for (const id of ids) {
      for (let tier = 1; tier <= 5; tier++) {
        expect(buildingAttrValues(id, tier, { hallTier: 2 }).length).toBe(BUILDING_ATTR_DEFS[id].length);
      }
    }
  });
});

describe("delta math", () => {
  test("count delta is signed arithmetic (cradle garrison T1→T2)", () => {
    const r = row(buildingNowNext("cradle", 1).rows, "garrison");
    expect(r.now).toBe(200);
    expect(r.next).toBe(650);
    expect(numericDelta(r)).toBe(450);
    expect(deltaText(r)).toBe("+450");
    expect(deltaKind(r)).toBe("gain");
  });

  test("mult delta prints as the percentage the multiplier moves", () => {
    // Cradle build times: ×1 at T3 → ×0.9 at T4 — ten percent faster.
    const r = row(buildingNowNext("cradle", 3).rows, "buildTime");
    expect(r.now).toBe(1);
    expect(r.next).toBe(0.9);
    expect(deltaText(r)).toBe("−10%");
    expect(deltaKind(r)).toBe("gain"); // lower build time is better (tone: down)
  });

  test("a flat row says nothing (cradle build times T1→T2 are both ×1)", () => {
    const r = row(buildingNowNext("cradle", 1).rows, "buildTime");
    expect(numericDelta(r)).toBe(0);
    expect(deltaKind(r)).toBe("flat");
    expect(deltaText(r)).toBe("");
  });

  test("a bool row unlocking reads as an unlock, not a number", () => {
    // Arena practice film: false at T2, true at T3.
    const r = row(buildingNowNext("arena", 2).rows, "practiceFilm");
    expect(r.now).toBe(false);
    expect(r.next).toBe(true);
    expect(deltaKind(r)).toBe("unlock");
    expect(numericDelta(r)).toBe(null);
  });

  test("a rising cost is a cost, never a gain (Lab ember burn T1→T2)", () => {
    const r = row(buildingNowNext("lab", 1).rows, "emberBurn");
    expect(r.now).toBe(2);
    expect(r.next).toBe(4);
    expect(deltaKind(r)).toBe("cost");
    expect(deltaText(r)).toBe("+2");
  });

  test("a worsening good-direction row reads as a loss", () => {
    const rows = pairRows(
      [{ labelKey: "x.y", label: "Y", format: "count", tone: "up" }],
      [10],
      [7],
    );
    expect(deltaKind(rows[0])).toBe("loss");
    expect(deltaText(rows[0])).toBe("−3");
  });
});

describe("MAX honesty", () => {
  test("at T5 every house reads maxed with next = null on every row", () => {
    const ids = Object.keys(BUILDING_ATTR_DEFS) as (keyof typeof BUILDING_ATTR_DEFS)[];
    for (const id of ids) {
      const reading = buildingNowNext(id, 5, { hallTier: 5 });
      expect(reading.maxed).toBe(true);
      for (const r of reading.rows) {
        expect(r.next).toBe(null);
        expect(deltaKind(r)).toBe("none");
      }
    }
  });

  test("at T4 nothing reads maxed and every row has a next", () => {
    const reading = buildingNowNext("logistics", 4);
    expect(reading.maxed).toBe(false);
    expect(row(reading.rows, "autoPlays").now).toBe(LOGISTICS_BASE_AUTO_PLAYS + 1);
    for (const r of reading.rows) expect(r.next).not.toBe(null);
  });
});

describe("the Oracle blessing reader (weighting × level, one formula)", () => {
  test("at every level the blessing equals the Oracle's weighting × level", () => {
    for (const def of ORACLES) {
      for (let level = 0; level <= 5; level++) {
        const w = oracleWeightingAtLevel(def, level);
        expect(w.economy).toBe(def.weighting.economy * level);
        expect(w.weaponry).toBe(def.weighting.weaponry * level);
        expect(w.soul).toBe(def.weighting.soul * level);
      }
    }
  });

  test("the level ladder's top is the last gate (favor 150, level 5)", () => {
    const top = ORACLE_LEVELS[ORACLE_LEVELS.length - 1];
    expect(top.level).toBe(5);
    expect(top.favor).toBe(150);
    expect(oracleLevel(150)).toBe(5);
    expect(oracleLevel(149)).toBe(4);
  });
});

describe("the NEED / HAVE / SHORT boundary (the tier ledger)", () => {
  function stateWith(supplies: number, warplate: number, codices: number): GameState {
    const s = engine.newGame("Ledger Tester", "draconians" as never, 1_000_000);
    s.resources.supplies = supplies;
    s.resources.warplate = warplate;
    s.codices = codices;
    return s;
  }

  test("held exactly == cost is affordable, remains exactly zero", () => {
    // Lab T1→T2 step: 250 supplies · 10 warplate · 20 codices (curve ×1).
    const led = nextTierLedger(stateWith(250, 10, 20), "lab");
    expect(led).not.toBe(null);
    expect(led!.affordable).toBe(true);
    expect(led!.remains).toEqual({ supplies: 0, warplate: 0, codices: 0 });
  });

  test("one short in any purse is NOT affordable and the remain goes negative by exactly one", () => {
    const led = nextTierLedger(stateWith(250, 10, 19), "lab");
    expect(led!.affordable).toBe(false);
    expect(led!.remains.codices).toBe(-1);
    expect(led!.remains.supplies).toBe(0);
  });
});
