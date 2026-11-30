// Tests for the Ascension Gate (site/src/game/oracle-ascension.ts,
// design/unbound-ascension.md): unanimous max trust (B1, owner-locked),
// the Elevation (§4), Dawn's claim (§4.3), the grants (§5), and the
// title's permanence (§6). The gate writes no favor — oracles.ts stays
// the only favor writer (§9).
import { describe, expect, test } from "bun:test";
import {
  ASCENSION_GATE_ORACLES,
  ASCENSION_MAX_FAVOR,
  ascensionBonuses,
  ascensionStatus,
  elevationProclamation,
  ensureAscension,
  hasFreePassage,
  isAscended,
  meetsCaptaincyPrerequisite,
  performElevation,
} from "./oracle-ascension";
import { ORACLE_LEVELS, freshOracles, type OracleId } from "./oracles";
import type { GameState } from "./types";

const T0 = Date.UTC(2026, 9, 31, 12, 0, 0);

function mockState(over: Record<string, unknown> = {}): GameState {
  return {
    race: "watchers",
    gameId: "game-asc-1",
    playerName: "Gate Tester",
    devotion: 0,
    oracles: freshOracles(),
    ...over,
  } as unknown as GameState;
}

/** Seed favor for the six gate Oracles: all at max except the overrides. */
function seedTrust(st: GameState, overrides: Partial<Record<OracleId, number>> = {}): void {
  const orc = (st as unknown as { oracles: ReturnType<typeof freshOracles> }).oracles;
  for (const id of ASCENSION_GATE_ORACLES) {
    orc.oracles[id].met = true;
    orc.oracles[id].metAt = T0 - 1000;
    orc.oracles[id].favor = overrides[id] ?? ASCENSION_MAX_FAVOR;
    orc.oracles[id].lifetimeFavor = orc.oracles[id].favor;
  }
}

describe("the gate (B1 — unanimous max trust)", () => {
  test("six gate Oracles, Dawn not among them; max is the ladder's top", () => {
    expect(ASCENSION_GATE_ORACLES.length).toBe(6);
    expect(ASCENSION_GATE_ORACLES).not.toContain("unbound" as OracleId);
    expect(ASCENSION_MAX_FAVOR).toBe(ORACLE_LEVELS[5].favor);
  });

  test("a fresh colony: no seals, cannot elevate, grants are zero", () => {
    const st = mockState();
    const s = ascensionStatus(st);
    expect(s.sealedCount).toBe(0);
    expect(s.unanimous).toBe(false);
    expect(s.canElevate).toBe(false);
    expect(ascensionBonuses(st)).toEqual({ economy: 0, weaponry: 0, soul: 0 });
    expect(hasFreePassage(st)).toBe(false);
    expect(meetsCaptaincyPrerequisite(st)).toBe(false);
  });

  test("five of six at max is NOT the gate — no averaging (B1)", () => {
    const st = mockState();
    seedTrust(st, { watchers: ASCENSION_MAX_FAVOR - 1 });
    const s = ascensionStatus(st);
    expect(s.sealedCount).toBe(5);
    expect(s.unanimous).toBe(false);
    expect(s.canElevate).toBe(false);
    const row = s.rows.find((r) => r.id === ("watchers" as OracleId))!;
    expect(row.atMax).toBe(false);
    expect(row.favorToMax).toBe(1);
    const res = performElevation(st, T0);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("do not yet agree");
    expect(isAscended(st)).toBe(false);
  });

  test("meeting Dawn early (six Trusted) does not open the gate", () => {
    const st = mockState();
    seedTrust(st, {
      grays: 60, nephilim: 60, draconians: 60, anunnaki: 60, ashtar: 60, watchers: 60,
    });
    const s = ascensionStatus(st);
    expect(s.rows.every((r) => r.levelTitle === "Trusted")).toBe(true);
    expect(s.unanimous).toBe(false);
  });
});

describe("the Elevation (§4)", () => {
  test("unanimous trust → the title, the claim, the proclamation, the dent", () => {
    const st = mockState();
    seedTrust(st);
    expect(ascensionStatus(st).canElevate).toBe(true);
    const res = performElevation(st, T0);
    expect(res.ok).toBe(true);
    expect(res.proclamation).toContain("The six speak as one");
    expect(res.dawnGreeting).toBeDefined(); // her first meeting happens here
    const s = ascensionStatus(st);
    expect(s.elevated).toBe(true);
    expect(s.elevatedAt).toBe(T0);
    expect(s.claimedByDawn).toBe(true);
    expect(isAscended(st)).toBe(true);
    // Dawn was met by the claim — the seventh seat took its patron.
    const orc = (st as unknown as { oracles: ReturnType<typeof freshOracles> }).oracles;
    expect(orc.oracles.unbound.met).toBe(true);
    // The permanent record: a memorial dent in the ledger.
    expect(orc.dents.some((d) => d.kind === "memorial_raised")).toBe(true);
    // The Elevation writes NO favor (§9): the six read exactly as seeded.
    for (const id of ASCENSION_GATE_ORACLES) expect(orc.oracles[id].favor).toBe(ASCENSION_MAX_FAVOR);
  });

  test("the Elevation cannot be performed twice", () => {
    const st = mockState();
    seedTrust(st);
    expect(performElevation(st, T0).ok).toBe(true);
    const again = performElevation(st, T0 + 1000);
    expect(again.ok).toBe(false);
    expect(again.error).toContain("does not fade");
  });

  test("if Dawn was already met on the hidden track, the claim still records", () => {
    const st = mockState();
    seedTrust(st);
    const orc = (st as unknown as { oracles: ReturnType<typeof freshOracles> }).oracles;
    orc.oracles.unbound.met = true;
    const res = performElevation(st, T0);
    expect(res.ok).toBe(true);
    expect(res.dawnGreeting).toBeUndefined();
    expect(ascensionStatus(st).claimedByDawn).toBe(true);
  });

  test("the proclamation weaves all six riddles and names the worthy", () => {
    const st = mockState();
    const p = elevationProclamation(st);
    for (const name of ["Quill", "Rook", "Cinder", "Aurum", "Serene", "Iris"]) {
      expect(p).toContain(name);
    }
    expect(p).toContain("Gate Tester");
  });
});

describe("the grants (§5)", () => {
  test("Oracle-max attributes: all six weightings at the top level, at once", () => {
    const st = mockState();
    seedTrust(st);
    performElevation(st, T0);
    // Weightings summed × 5: economy (1+1+3+3+2+1)=11 → 55;
    // weaponry (1+3+2+1+1+2)=10 → 50; soul (3+1+1+2+3+3)=13 → 65.
    expect(ascensionBonuses(st)).toEqual({ economy: 55, weaponry: 50, soul: 65 });
    expect(hasFreePassage(st)).toBe(true);
    expect(meetsCaptaincyPrerequisite(st)).toBe(true);
  });

  test("the title is permanent: ensure never clears the record (§6)", () => {
    const st = mockState();
    seedTrust(st);
    performElevation(st, T0);
    ensureAscension(st);
    ensureAscension(st);
    expect(isAscended(st)).toBe(true);
    expect(ascensionStatus(st).elevatedAt).toBe(T0);
  });
});

describe("ensure is additive", () => {
  test("old saves gain the gate record, un-elevated", () => {
    const st = mockState();
    delete (st as unknown as { ascension?: unknown }).ascension;
    ensureAscension(st);
    expect(isAscended(st)).toBe(false);
    expect(ascensionStatus(st).elevated).toBe(false);
  });
});
