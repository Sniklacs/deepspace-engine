// Battle-report mail — the structured Bulge report built from the
// game's real filed records (rooms integration item 13).
import { describe, expect, test } from "bun:test";
import {
  mailReportFromBattleReport,
  mailReportFromRaidResult,
  shareTextForReport,
  benchProjection,
  benchShape,
  reportHasShapes,
} from "./battle-report-mail";
import type { BattleReport } from "./war/war-types";
import type { RaidResultPayload } from "./raid-protocol";

function ledger(): BattleReport {
  return {
    battleId: "bat-1",
    zoneId: "z1",
    zoneName: "Muster Flats",
    startedAt: 1000,
    endedAt: 2000,
    durationMs: 60_000,
    outcome: "attacker_victory",
    winnerColonyId: "c-a",
    winnerColonyName: "Ember Field",
    resolvedAt: 2000,
    decisions: [],
    attacker: {
      colonyId: "c-a",
      colonyName: "Ember Field",
      heroNames: ["Vess"],
      weapons: [{ family: "chaingun", tier: 2, count: 3 } as never],
      troops: 100,
      fobStage: 1 as never,
      power: 300,
      casualties: 20,
    },
    defender: {
      colonyId: "c-d",
      colonyName: "Sable Reach",
      heroNames: ["Soren"],
      weapons: [{ family: "beam", tier: 1, count: 2 } as never],
      troops: 80,
      fobStage: 1 as never,
      power: 200,
      casualties: 40,
    },
  };
}

describe("mailReportFromBattleReport", () => {
  test("derives totals, survivability and kills from the filed numbers", () => {
    const r = mailReportFromBattleReport(ledger(), undefined, "attacker");
    expect(r.attacker.survivabilityPct).toBe(80);
    expect(r.defender.survivabilityPct).toBe(50);
    expect(r.attacker.kills).toBe(40);
    expect(r.defender.kills).toBe(20);
    expect(r.winnerName).toBe("Ember Field");
    expect(reportHasShapes(r)).toBe(true);
    // Power share: 300 / (300+200) = 60.
    expect(r.attacker.shape[0]).toBe(60);
    expect(r.defender.shape[0]).toBe(40);
  });

  test("squads come from the maneuver intel composition, with real troop facts", () => {
    const r = mailReportFromBattleReport(
      ledger(),
      [
        { side: "attacker", composition: { bulwark: 60, thunder: 20 }, entered: [], unentered: 0 },
        { side: "defender", composition: { warden: 40 }, entered: [], unentered: 0 },
      ],
      "attacker",
    );
    expect(r.attacker.squads.map((s) => s.kind)).toEqual(["bulwark", "thunder"]);
    expect(r.attacker.squads[0].troops).toBe(60);
    expect(r.attacker.squads[0].sharePct).toBe(60);
    expect(r.attacker.squads[1].rangeM).toBe(500); // thunder, TROOP_RANGE_M
    expect(r.attacker.squads[1].supplyWeight).toBe(2);
    // (House matcher note, graphics-quality.test.ts: this tree's
    // bun Matchers stubs don't declare toBeTruthy — the same check,
    // asserted as a boolean.)
    expect(!!r.defender.squads[0].name).toBe(true);
  });

  test("coaching is computed for the owner and NEVER enters the share copy", () => {
    const r = mailReportFromBattleReport(ledger(), undefined, "attacker");
    expect(r.coaching.length).toBeGreaterThan(0);
    const share = shareTextForReport(r);
    for (const line of r.coaching) expect(share).not.toContain(line);
    expect(share).toContain("Muster Flats");
    expect(share).toContain("Ember Field");
    expect(share.toLowerCase()).not.toContain("coaching");
  });

  test("no mySide → no coaching (a neutral copy carries facts only)", () => {
    const r = mailReportFromBattleReport(ledger());
    expect(r.coaching).toEqual([]);
  });
});

describe("mailReportFromRaidResult", () => {
  test("carries the payload's own facts; shapes stay empty (no invented pentagon)", () => {
    const payload = {
      raidId: "raid-1",
      attackerWorldId: "w2",
      attackerNames: ["Kael"],
      targetColonyId: "c-d",
      won: false,
      attackerLosses: 12,
      defenderLosses: 3,
      lootTaken: { supplies: 0, embers: 0, fuel: 0 },
      resolvedAt: 5000,
    } as unknown as RaidResultPayload;
    const r = mailReportFromRaidResult(payload);
    expect(r.mySide).toBe("defender");
    expect(r.defender.casualties).toBe(3);
    expect(r.attacker.casualties).toBe(12);
    expect(reportHasShapes(r)).toBe(false);
    expect(r.coaching).toEqual([]);
  });
});

describe("the additive stretch — real pentagon data (Nov 23 2026)", () => {
  test("hero levels filed at resolution ride the report, copied by value", () => {
    const l = ledger();
    l.attacker.heroLevels = [7];
    l.defender.heroLevels = [3, 5];
    l.defender.heroNames = ["Soren", "Mira"];
    const r = mailReportFromBattleReport(l, undefined, "attacker");
    expect(r.attacker.heroLevels).toEqual([7]);
    expect(r.defender.heroLevels).toEqual([3, 5]);
    // The filed snapshot is the lock: mutating the ledger afterwards
    // must not rewrite the report.
    l.attacker.heroLevels[0] = 99;
    expect(r.attacker.heroLevels).toEqual([7]);
  });

  test("a complete damage-by-family cut on both sides draws the REAL pentagon", () => {
    const l = ledger();
    l.attacker.damageByFamily = { kinetic: 80, beam: 20, pulse: 0, explosive: 0, chorus: 0 };
    l.defender.damageByFamily = { kinetic: 20, beam: 80, pulse: 0, explosive: 0, chorus: 0 };
    const r = mailReportFromBattleReport(l, undefined, "attacker");
    expect(r.shapeSource).toBe("real");
    expect(r.axisLabels).toEqual(["Kinetic", "Beam", "Pulse", "Explosive", "Chorus"]);
    // Family shares; a family neither side dealt reads 50 (no bulge).
    expect(r.attacker.shape).toEqual([80, 20, 50, 50, 50]);
    expect(r.defender.shape).toEqual([20, 80, 50, 50, 50]);
    expect(shareTextForReport(r)).toContain("Bulge: Kinetic 80%");
  });

  test("a partial damage-by-family cut falls back to the derived axes, labelled", () => {
    const l = ledger();
    l.attacker.damageByFamily = { kinetic: 80, beam: 20, pulse: 0, explosive: 0, chorus: 0 };
    l.defender.damageByFamily = { kinetic: 20, beam: 80, pulse: 0, explosive: 0 };
    const r = mailReportFromBattleReport(l, undefined, "attacker");
    expect(r.shapeSource).toBe("derived");
    expect(r.axisLabels).toEqual(["Power", "Numbers", "Stood", "Kills", "Hardware"]);
    expect(r.attacker.shape[0]).toBe(60); // power share, as before
  });

  test("per-squad casualties and defense stacks ride only when filed", () => {
    const l = ledger();
    l.attacker.squadCasualties = { bulwark: 9 };
    l.attacker.defenseStacks = { shield: 40, armor: 25, hull: 90 };
    const r = mailReportFromBattleReport(
      l,
      [
        { side: "attacker", composition: { bulwark: 60, thunder: 20 }, entered: [], unentered: 0 },
        { side: "defender", composition: { warden: 40 }, entered: [], unentered: 0 },
      ],
      "attacker",
    );
    expect(r.attacker.squads[0].casualties).toBe(9);
    expect(r.attacker.squads[1].casualties).toBeUndefined();
    expect(r.attacker.defenseStacks).toEqual({ shield: 40, armor: 25, hull: 90 });
    expect(r.defender.defenseStacks).toBeUndefined();
    expect(shareTextForReport(r)).toContain("lost 9");
  });
});

describe("the bench", () => {
  test("benchShape follows the Lab formula: ×condition + 3 per hero level, clamped", () => {
    expect(benchShape([50, 50, 50, 50, 50], "fresh", 0)).toEqual([50, 50, 50, 50, 50]);
    expect(benchShape([50, 50, 50, 50, 50], "upgraded", 1)).toEqual([60, 60, 60, 60, 60]);
    expect(benchShape([100, 100, 100, 100, 100], "upgraded", 3)).toEqual([100, 100, 100, 100, 100]);
    expect(benchShape([10, 10, 10, 10, 10], "worn", -3)).toEqual([2, 2, 2, 2, 2]);
  });

  test("projection counts lines won, filed vs rehearsed", () => {
    const p = benchProjection("Mine", [60, 40, 80, 20, 50], "Foe", [50, 50, 50, 50, 50], "upgraded", 2);
    expect(p.filedLines).toBe(2);
    expect(p.projectedLines).toBe(4);
    expect(p.line).toContain("Rehearsed this way");
    const idle = benchProjection("Mine", [60, 40, 80, 20, 50], "Foe", [50, 50, 50, 50, 50], "fresh", 0);
    expect(idle.changed).toBe(false);
  });
});
