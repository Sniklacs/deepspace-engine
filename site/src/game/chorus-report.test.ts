// chorus-report.test.ts — THE CHORUS REPORT (owner report, Nov 23 2026:
// "Just finished the battle with the chorus — I didn't get a report").
//
// The diagnosis these pins hold (CHORUS-REPORT-CHECKPOINT.md):
//   · the filing itself works — a finished Chorus fight files its
//     battle + rally reports (control assertions below);
//   · but resolveRally read its per-colony losses off the roster
//     segments AFTER resolveRosterCasualties had billed and zeroed
//     them (advance order), so every rally outcome — and therefore
//     every rally report — carried ZERO losses, always;
//   · the battle report flattened a STANDOFF into "Lost" and dropped
//     the Chorus grade, the loot and the relic dust entirely;
//   · settleRelicBattles paid Chorus dust only when the winner was
//     the colony itself — a rally-pooled win (winner `rally:<id>`,
//     the only production Chorus fight) never paid its dust.
// These tests walk the REAL player path (createRally → pledge →
// launch → engine.advance) and pin the facts the reports must carry.
import { describe, expect, test } from "bun:test";
import { advance, blankColony } from "./engine";
import { createAlliance, allianceOf } from "./war/alliances";
import { createRally, pledgeToRally, launchRally, rallyOf } from "./war/rallies";
import { addCohort, emptyTroopHome } from "./war/troops";
import { afterActionReportsOf } from "./after-action";
import { dustForChorusGrade, ensureRelics } from "./relics";
import type { BattleHeroSnapshot } from "./war/war-types";
import type { GameState } from "./types";

const NOW = 1_800_000_000_000;
const ME = "col-a";

function must<T>(r: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r.value;
}

function veteranState(): GameState {
  const st = blankColony(NOW);
  st.gameId = ME;
  st.playerName = "Sniklacs";
  st.race = "watchers";
  st.resources.supplies = 50_000;
  must(createAlliance(st, { id: ME, name: "Sniklacs" }, { name: "Hans Band" }, NOW));
  if (!st.troops) st.troops = { home: emptyTroopHome(NOW), bands: [], history: [] } as GameState["troops"];
  addCohort(st.troops!.home.roster, "bulwark", 900, NOW);
  addCohort(st.troops!.home.roster, "reaver", 400, NOW);
  return st;
}

const STRONG_HERO = {
  id: "hero-1",
  name: "Vaera Sun",
  level: 12,
  attributes: { power: 30, guard: 20, craft: 10, presence: 10 },
  specialization: null,
  skills: [],
} as unknown as BattleHeroSnapshot;

/** Call, pledge, launch and fight a Chorus-site rally to its end. */
function fightChorusRally(st: GameState, troops: number, heroes: BattleHeroSnapshot[]) {
  const aid = allianceOf(st, ME)!.id;
  const rally = must(
    createRally(
      st,
      { id: ME, name: "Sniklacs" },
      aid,
      {
        name: "Hit the Chorus",
        target: { kind: "chorus-site", label: "Chorus Site", zoneId: `chorus-${NOW}` },
        launchAt: NOW + 3_600_000,
      },
      NOW,
    ),
  );
  must(pledgeToRally(st, rally.id, { id: ME, name: "Sniklacs" }, troops, heroes, NOW));
  const battle = must(launchRally(st, rally.id, ME, NOW));
  advance(st, battle.startedAt + battle.durationMs + 60_000);
  const bAfter = (st.battles ?? []).find((b) => b.id === battle.id)!;
  const rAfter = rallyOf(st, rally.id)!;
  const reports = afterActionReportsOf(st);
  return {
    battle: bAfter,
    rally: rAfter,
    battleReport: reports.find((r) => r.kind === "battle" && r.opId === battle.id),
    rallyReport: reports.find((r) => r.kind === "rally" && r.opId === rally.id),
  };
}

describe("a finished Chorus fight files reports carrying the real facts", () => {
  test("standoff: the battle report says standoff, with the Chorus grade", () => {
    const st = veteranState();
    const { battle, battleReport } = fightChorusRally(st, 590, []);
    expect(battle.result?.outcome).toBe("standoff");
    expect(battleReport).toBeDefined();
    // The verdict is the fight's own — never flattened into a loss.
    expect(battleReport!.outcome).toBe("standoff");
    expect(battleReport!.won).toBe(false);
    // The scratch garrison stands at FOB stage 0 → Chorus grade 1.
    expect(battleReport!.chorusGrade).toBe(1);
    // Casualties are the battle's own stamped tolls (control: these
    // already filed correctly before the fix).
    expect(battleReport!.myCasualties).toBe(battle.casualties.attacker);
    expect(battleReport!.foeCasualties).toBe(battle.casualties.defender);
    expect(battle.casualties.attacker).toBeGreaterThan(0);
  });

  test("standoff: the rally outcome and report carry the losses the roster actually paid", () => {
    const st = veteranState();
    const { battle, rally, rallyReport } = fightChorusRally(st, 590, []);
    // Sole pledger: the whole attacker toll is his.
    expect(battle.casualties.attacker).toBeGreaterThan(0);
    expect(rally.outcome?.losses?.[ME]).toBe(battle.casualties.attacker);
    expect(rallyReport).toBeDefined();
    expect(rallyReport!.myLosses).toBe(battle.casualties.attacker);
    // A standoff is not a defeat on the rally report either.
    expect(rallyReport!.outcome).toBe("standoff");
  });

  test("a won Chorus rally pays its relic dust and the battle report carries grade, loot and dust", () => {
    const st = veteranState();
    ensureRelics(st);
    const dustBefore = st.relics!.dust;
    const { battle, rally, battleReport } = fightChorusRally(st, 300, [STRONG_HERO]);
    expect(battle.result?.outcome).toBe("attacker_victory");
    expect(rally.outcome?.victory).toBe(true);
    const dustOwed = dustForChorusGrade(1);
    expect(dustOwed).toBeGreaterThan(0);
    // The dust actually lands in the Vault (the pooled winner is the
    // rally's caller — battleEarnFacts' own rule).
    expect(st.relics!.dust).toBe(dustBefore + dustOwed);
    // And the report carries the facts: grade, my loot share, dust.
    expect(battleReport).toBeDefined();
    expect(battleReport!.won).toBe(true);
    expect(battleReport!.chorusGrade).toBe(1);
    expect(battleReport!.relicDust).toBe(dustOwed);
    expect(battleReport!.lootSupplies).toBe(rally.outcome!.shares[ME]);
    expect(battleReport!.lootSupplies).toBeGreaterThan(0);
    // Losses ride too — the winner's toll is not free.
    expect(battleReport!.myCasualties).toBe(battle.casualties.attacker);
  });

  test("a lost Chorus fight reports a loss — distinct from a standoff", () => {
    const st = veteranState();
    const { battle, battleReport, rallyReport } = fightChorusRally(st, 10, []);
    expect(battle.result?.outcome).toBe("defender_victory");
    expect(battleReport!.outcome).toBe("resolved");
    expect(battleReport!.won).toBe(false);
    expect(rallyReport!.outcome).toBe("lost");
  });

  test("exactly once: a second advance files nothing new", () => {
    const st = veteranState();
    const { battle } = fightChorusRally(st, 590, []);
    const before = afterActionReportsOf(st).length;
    advance(st, battle.startedAt + battle.durationMs + 3_600_000);
    const after = afterActionReportsOf(st);
    expect(after.length).toBe(before);
    expect(after.filter((r) => r.opId === battle.id)).toHaveLength(1);
  });
});
