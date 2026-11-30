// Tests for the Fall + seasonal rekindling (site/src/game/oracle-fall.ts,
// design/unbound-ascension.md §8 + §6). The Fall judges the record the
// game already keeps — recorded betrayals per Oracle — and demands the
// gate's own symmetry: unanimity. Rekindling is measured in lifetime
// favor earned in deed since the ember lit. Nothing here grants favor.
import { describe, expect, test } from "bun:test";
import {
  FALL_BETRAYALS_EACH,
  REKINDLE_FAVOR_DEEDS,
  lifetimeFavorOfTheSix,
  oracleFallVerdict,
  performRekindling,
  reconcileOracleSeason,
  rekindleStatus,
  sweepOracleFall,
} from "./oracle-fall";
import {
  ASCENSION_GATE_ORACLES,
  ASCENSION_MAX_FAVOR,
  FALL_REASCENSION_BAR_SEASONS,
  ascensionBonuses,
  ascensionStatus,
  ensureAscension,
  hasFreePassage,
  isAscended,
  performElevation,
  type AscensionState,
} from "./oracle-ascension";
import { freshOracles, noteBetrayal, type OracleId, type OraclesState } from "./oracles";
import type { GameState } from "./types";

const T0 = Date.UTC(2026, 10, 9, 12, 0, 0);

function mockState(over: Record<string, unknown> = {}): GameState {
  return {
    race: "watchers",
    gameId: "game-fall-1",
    playerName: "Fallen Tester",
    devotion: 0,
    seasonId: "s0_the_shattering",
    oracles: freshOracles(),
    ...over,
  } as unknown as GameState;
}

function oraclesOf(st: GameState): OraclesState {
  return (st as unknown as { oracles: OraclesState }).oracles;
}

function ascensionOf(st: GameState): AscensionState {
  ensureAscension(st);
  return (st as unknown as { ascension: AscensionState }).ascension;
}

/** An ascended colony: six at max trust, Elevation performed. */
function ascendedState(): GameState {
  const st = mockState();
  const orc = oraclesOf(st);
  for (const id of ASCENSION_GATE_ORACLES) {
    orc.oracles[id].met = true;
    orc.oracles[id].metAt = T0 - 1000;
    orc.oracles[id].favor = ASCENSION_MAX_FAVOR;
    orc.oracles[id].lifetimeFavor = ASCENSION_MAX_FAVOR;
  }
  const res = performElevation(st, T0);
  if (!res.ok) throw new Error("seed elevation failed");
  return st;
}

/** Record n betrayals against every gate Oracle through the real verb. */
function betrayAll(st: GameState, n: number): void {
  for (const id of ASCENSION_GATE_ORACLES) {
    for (let i = 0; i < n; i++) noteBetrayal(st, id);
  }
}

describe("the Fall's judge (§8 — unanimity or nothing)", () => {
  test("a standing ascended colony with a clean record does not fall", () => {
    const st = ascendedState();
    const v = oracleFallVerdict(st);
    expect(v.ascended).toBe(true);
    expect(v.unanimous).toBe(false);
    expect(v.falls).toBe(false);
    expect(sweepOracleFall(st, T0 + 1)).toBeNull();
    expect(isAscended(st)).toBe(true);
  });

  test("betrayals against only five Oracles can never fell — the sixth must agree", () => {
    const st = ascendedState();
    for (const id of ASCENSION_GATE_ORACLES) {
      if (id === "watchers") continue;
      for (let i = 0; i < FALL_BETRAYALS_EACH + 2; i++) noteBetrayal(st, id);
    }
    const v = oracleFallVerdict(st);
    expect(v.unanimous).toBe(false);
    expect(v.falls).toBe(false);
    expect(sweepOracleFall(st, T0 + 1)).toBeNull();
  });

  test("one short of the bar against every Oracle does not fall", () => {
    const st = ascendedState();
    betrayAll(st, FALL_BETRAYALS_EACH - 1);
    expect(oracleFallVerdict(st).falls).toBe(false);
    expect(sweepOracleFall(st, T0 + 1)).toBeNull();
  });

  test("the un-ascended are never judged — there is no title to revoke", () => {
    const st = mockState();
    const orc = oraclesOf(st);
    for (const id of ASCENSION_GATE_ORACLES) {
      orc.oracles[id].met = true;
      orc.oracles[id].favor = 100;
      orc.oracles[id].betrayals = FALL_BETRAYALS_EACH + 5;
    }
    expect(oracleFallVerdict(st).falls).toBe(false);
    expect(sweepOracleFall(st, T0)).toBeNull();
  });
});

describe("the Fall itself (§8 — the dark entry)", () => {
  test("at the bar against all six, the sweep casts the colony down whole", () => {
    const st = ascendedState();
    // Dawn also holds favor — the withdrawal is all seven.
    oraclesOf(st).oracles.unbound.met = true;
    oraclesOf(st).oracles.unbound.favor = 77;
    betrayAll(st, FALL_BETRAYALS_EACH);
    const rec = sweepOracleFall(st, T0 + 5000);
    expect(rec).not.toBeNull();
    expect(rec!.at).toBe(T0 + 5000);
    expect(rec!.seasonsSince).toBe(0);
    for (const id of ASCENSION_GATE_ORACLES) {
      expect(rec!.betrayals[id] ?? 0).toBeGreaterThan(FALL_BETRAYALS_EACH - 1);
    }
    // Title's powers gone; history kept.
    expect(isAscended(st)).toBe(false);
    expect(hasFreePassage(st)).toBe(false);
    expect(ascensionBonuses(st)).toEqual({ economy: 0, weaponry: 0, soul: 0 });
    expect(ascensionStatus(st).fallen).toBeDefined();
    expect(ascensionOf(st).falls).toBe(1);
    for (const id of [...ASCENSION_GATE_ORACLES, "unbound" as OracleId]) {
      expect(oraclesOf(st).oracles[id].favor).toBe(0);
      expect(oraclesOf(st).oracles[id].cleansedUntil).toBeUndefined();
    }
    // Lifetime favor — the historical ledger — is NOT erased.
    expect(oraclesOf(st).oracles.grays.lifetimeFavor).toBe(ASCENSION_MAX_FAVOR);
    // The dark entry stands in the Dent ledger.
    const dents = oraclesOf(st).dents;
    expect(dents.some((d) => d.label.includes("The Fall"))).toBe(true);
    // Idempotent: judged once.
    expect(sweepOracleFall(st, T0 + 6000)).toBeNull();
    expect(ascensionOf(st).falls).toBe(1);
  });
});

describe("the bar and the road back (§8 — forgive slowly, from zero)", () => {
  test("elevation is refused while the bar stands, naming the seasons left", () => {
    const st = ascendedState();
    betrayAll(st, FALL_BETRAYALS_EACH);
    sweepOracleFall(st, T0);
    // Re-earn max trust on paper — the bar still refuses.
    const orc = oraclesOf(st);
    for (const id of ASCENSION_GATE_ORACLES) orc.oracles[id].favor = ASCENSION_MAX_FAVOR;
    const res = performElevation(st, T0 + 1);
    expect(res.ok).toBe(false);
    expect(res.error).toContain(`${FALL_REASCENSION_BAR_SEASONS} seasons must still pass`);
    const status = ascensionStatus(st);
    expect(status.barSeasonsLeft).toBe(FALL_REASCENSION_BAR_SEASONS);
    expect(status.canElevate).toBe(false);
  });

  test("each observed season turn counts one over the bar; after the bar, re-elevation from re-earned trust clears the record", () => {
    const st = ascendedState();
    betrayAll(st, FALL_BETRAYALS_EACH);
    sweepOracleFall(st, T0);
    reconcileOracleSeason(st); // arms at s0
    for (let i = 1; i <= FALL_REASCENSION_BAR_SEASONS; i++) {
      (st as unknown as { seasonId: string }).seasonId = `s${i}_next`;
      const r = reconcileOracleSeason(st);
      expect(r.barCounted).toBe(true);
      expect(ascensionStatus(st).barSeasonsLeft).toBe(FALL_REASCENSION_BAR_SEASONS - i);
    }
    // From zero trust: favor was withdrawn; re-earn it and the gate opens.
    const orc = oraclesOf(st);
    for (const id of ASCENSION_GATE_ORACLES) orc.oracles[id].favor = ASCENSION_MAX_FAVOR;
    const res = performElevation(st, T0 + 100);
    expect(res.ok).toBe(true);
    expect(isAscended(st)).toBe(true);
    expect(ascensionStatus(st).fallen).toBeUndefined();
    // Forgiven, never forgotten: the count of falls is kept.
    expect(ascensionOf(st).falls).toBe(1);
  });
});

describe("seasonal rekindling (§6 — the ember)", () => {
  test("the first season sighting arms without lighting; a turn lights the ember and fades ONLY the attributes", () => {
    const st = ascendedState();
    const before = ascensionBonuses(st);
    expect(before.soul).toBeGreaterThan(0);
    const arm = reconcileOracleSeason(st);
    expect(arm.turned).toBe(false);
    expect(ascensionBonuses(st)).toEqual(before);
    (st as unknown as { seasonId: string }).seasonId = "s1_the_next";
    const turn = reconcileOracleSeason(st);
    expect(turn.turned).toBe(true);
    expect(turn.emberLit).toBe(true);
    expect(ascensionBonuses(st)).toEqual({ economy: 0, weaponry: 0, soul: 0 });
    // The title and free passage never fade.
    expect(isAscended(st)).toBe(true);
    expect(hasFreePassage(st)).toBe(true);
    expect(ascensionStatus(st).ember).toBe(true);
    // Idempotent within the season.
    const again = reconcileOracleSeason(st);
    expect(again.turned).toBe(false);
  });

  test("rekindling refuses early, naming the deeds still owed; at the count it relights the power", () => {
    const st = ascendedState();
    reconcileOracleSeason(st);
    (st as unknown as { seasonId: string }).seasonId = "s1_the_next";
    reconcileOracleSeason(st);
    const early = performRekindling(st, T0 + 10);
    expect(early.ok).toBe(false);
    expect(early.error).toContain(`${REKINDLE_FAVOR_DEEDS} more favor in deed`);
    // Earn partway in deed (lifetime favor is the deed ledger).
    const orc = oraclesOf(st);
    orc.oracles.grays.lifetimeFavor += REKINDLE_FAVOR_DEEDS - 1;
    const mid = rekindleStatus(st);
    expect(mid.deedsEarned).toBe(REKINDLE_FAVOR_DEEDS - 1);
    expect(mid.canRekindle).toBe(false);
    orc.oracles.grays.lifetimeFavor += 1;
    const done = performRekindling(st, T0 + 20);
    expect(done.ok).toBe(true);
    expect(done.deedsEarned).toBe(REKINDLE_FAVOR_DEEDS);
    expect(ascensionBonuses(st).soul).toBeGreaterThan(0);
    // And it does not fire twice.
    expect(performRekindling(st, T0 + 30).ok).toBe(false);
  });

  test("rekindling refusals name the state honestly (not ascended / fallen / whole)", () => {
    const fresh = mockState();
    expect(performRekindling(fresh, T0).error).toContain("not ascended");
    const st = ascendedState();
    expect(performRekindling(st, T0).error).toContain("stands whole");
    betrayAll(st, FALL_BETRAYALS_EACH);
    sweepOracleFall(st, T0);
    expect(performRekindling(st, T0).error).toContain("Fallen have no ember");
  });

  test("a Fall over an ember clears the ember — the power is gone, not faded", () => {
    const st = ascendedState();
    reconcileOracleSeason(st);
    (st as unknown as { seasonId: string }).seasonId = "s1_the_next";
    reconcileOracleSeason(st);
    expect(rekindleStatus(st).ember).toBe(true);
    betrayAll(st, FALL_BETRAYALS_EACH);
    sweepOracleFall(st, T0);
    expect(rekindleStatus(st).ember).toBe(false);
    expect(lifetimeFavorOfTheSix(st)).toBeGreaterThan(0); // history intact
  });
});
