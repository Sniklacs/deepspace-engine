// THE TACTICS TRIAL (owner, Nov 29 2026) — the Proving Ground
// instrument. Same squad, same adversary, same ground; the tactic
// is the only variable, and the ledger must show it. The numbers
// pinned here were read off the real sim (probe, Nov 29 2026) with
// wide margins — they pin the tactics' CHARACTERS (the rush takes
// ground, the kite gives it, the walls plant), not decimal places.
import { describe, expect, test } from "bun:test";
import {
  runTrialRun, runTacticsTrial, trialSuggestions,
  type TrialSetup,
} from "./tactics-trial";

const EVEN: TrialSetup = {
  squadKind: "reaver", squadTier: 1,
  adversary: { mode: "manual", kind: "reaver", count: 3, tier: 1 },
  seedKey: "trial-test-even",
};

describe("the tactics trial — same fight, four postures", () => {
  test("FOUR RUNS, ONE LEDGER: every run reports the five measures", () => {
    const runs = runTacticsTrial(EVEN);
    expect(runs.map((r) => r.tactic)).toEqual([
      "evasive-offense", "aggressive-offense", "evasive-defense", "aggressive-defense",
    ]);
    for (const r of runs) {
      expect(Number.isFinite(r.damageDealt)).toBe(true);
      expect(Number.isFinite(r.damageTaken)).toBe(true);
      expect(Number.isFinite(r.timeS)).toBe(true);
      expect(Number.isFinite(r.groundM)).toBe(true);
      expect(r.survivors).toBeGreaterThanOrEqual(0);
      expect(r.survivors).toBeLessThanOrEqual(3);
      expect(r.adversaryCount).toBe(3); // the trimmed patrol members are not phantom kills
      expect(r.trace.frames.length).toBeGreaterThan(10);
      expect(r.trace.frames[0].length).toBe(3 + 3); // 3 squad bodies + 3 adversaries
    }
  });

  test("DETERMINISM: the same setup reads the same ledger twice", () => {
    const a = runTacticsTrial(EVEN);
    const b = runTacticsTrial(EVEN);
    const strip = (rs: typeof a) => rs.map((r) => [r.damageDealt, r.damageTaken, r.survivors, r.timeS, r.groundM, r.outcome]);
    expect(strip(b)).toEqual(strip(a));
  });

  test("THE CHARACTERS SHOW: the rush takes ground, the kite gives it, the walls plant", () => {
    const runs = runTacticsTrial(EVEN);
    const by = Object.fromEntries(runs.map((r) => [r.tactic, r]));
    expect(by["aggressive-offense"].groundM).toBeGreaterThan(10); // the rush closed
    expect(by["evasive-offense"].groundM).toBeLessThan(-10);      // the kite gave ground to live
    expect(Math.abs(by["evasive-defense"].groundM)).toBeLessThan(1.5);  // planted
    expect(Math.abs(by["aggressive-defense"].groundM)).toBeLessThan(1.5); // the wall
    for (const r of runs) expect(r.outcome).toBe("squad"); // an even 3v3 — every posture CAN win it
  });

  test("SURVIVAL READS TRUE: in the even fight the kite keeps more of the squad than the rush", () => {
    const runs = runTacticsTrial(EVEN);
    const by = Object.fromEntries(runs.map((r) => [r.tactic, r]));
    expect(by["evasive-offense"].damageTaken).toBeLessThan(by["aggressive-offense"].damageTaken);
    expect(by["evasive-offense"].survivors).toBeGreaterThanOrEqual(by["aggressive-offense"].survivors);
  });

  test("THE LEVEL THE PLAYER SETS IS REAL: a T4 squad bleeds less than the same squad at T1", () => {
    const t1 = runTrialRun(EVEN, "aggressive-offense");
    const t4 = runTrialRun({ ...EVEN, squadTier: 4 }, "aggressive-offense");
    expect(t4.damageTaken).toBeLessThan(t1.damageTaken);
    expect(t4.outcome).toBe("squad");
  });

  test("AUTOMATIC: the patrol as the game fields it — five strong, and the ledger still reads", () => {
    const runs = runTacticsTrial({
      squadKind: "bulwark", squadTier: 1,
      adversary: { mode: "automatic", kind: "reaver", count: 3, tier: 1 },
      seedKey: "trial-test-auto",
    });
    for (const r of runs) expect(r.adversaryCount).toBe(5);
    const lines = trialSuggestions(runs);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join(" ")).toContain("outmatches"); // a lone T1 squad vs the full patrol — the report says so plainly
  });

  test("PURITY: the trial spends nothing and keeps nothing — the setup is untouched", () => {
    const setup: TrialSetup = JSON.parse(JSON.stringify(EVEN));
    runTacticsTrial(setup);
    expect(setup).toEqual(EVEN); // bloodless practice: no XP, no store, no mutation
  });
});
