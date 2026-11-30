// Tests for Oracle audiences — petitioning, acceptance, the credit-report
// ding (owner 2026-10-22, design/oracle-standing.md). The Hall's engine:
// oracles.requestAudience + audienceStatus, plus the standing view-model.
import { describe, expect, test } from "bun:test";
import {
  AUDIENCE_ACCEPT_LEVEL,
  AUDIENCE_COOLDOWN_MS,
  AUDIENCE_DING_FAVOR,
  AUDIENCE_FREE_ASKS,
  AUDIENCE_WINDOW_MS,
  ensureOracles,
  freshOracles,
  requestAudience,
  audienceStatus,
  type OraclesState,
} from "./oracles";
import { buildOracleStanding } from "./oracle-standing";
import type { GameState } from "./types";

const NOW = 1_800_000_000_000;
const HOUR = 60 * 60 * 1000;

function stateWith(oracleId: string, favor: number, race: GameState["race"] = "draconians"): GameState {
  const st = { race, devotion: 0, codices: 3 } as unknown as GameState;
  ensureOracles(st);
  const o = (st as GameState & { oracles: OraclesState }).oracles;
  const fav = o.oracles[oracleId as keyof typeof o.oracles];
  fav.met = true;
  fav.metAt = NOW - 10 * AUDIENCE_WINDOW_MS;
  fav.favor = favor;
  fav.lifetimeFavor = favor;
  return st;
}

describe("audiences — acceptance is standing, not luck", () => {
  test("she receives you at the accept level, declines below it", () => {
    const hi = stateWith("draconians", 40);
    const accepted = requestAudience(hi, "draconians", NOW);
    expect(accepted.ok).toBe(true);
    expect(accepted.outcome).toBe("accepted");
    expect((accepted.line ?? "").length > 0).toBe(true);
    expect(accepted.dinged).toBe(false);

    const lo = stateWith("draconians", 5);
    const declined = requestAudience(lo, "draconians", NOW);
    expect(declined.ok).toBe(true);
    expect(declined.outcome).toBe("declined");
    expect(declined.dinged).toBe(false);
    // A respectful ask costs nothing.
    const o = (lo as GameState & { oracles: OraclesState }).oracles;
    expect(o.oracles.draconians.favor).toBe(5);
  });

  test("the accept threshold is the published level (favor ≥ 15)", () => {
    expect(AUDIENCE_ACCEPT_LEVEL).toBe(1);
    const edge = stateWith("draconians", 15);
    expect(requestAudience(edge, "draconians", NOW).outcome).toBe("accepted");
    const under = stateWith("draconians", 14);
    expect(requestAudience(under, "draconians", NOW).outcome).toBe("declined");
  });

  test("an unmet Oracle cannot be petitioned", () => {
    const st = { race: "draconians", devotion: 0, codices: 0 } as unknown as GameState;
    ensureOracles(st);
    const res = requestAudience(st, "grays", NOW);
    expect(res.ok).toBe(false);
  });

  test("an audience grants NO favor — earn-only holds", () => {
    const st = stateWith("draconians", 40);
    requestAudience(st, "draconians", NOW);
    const o = (st as GameState & { oracles: OraclesState }).oracles;
    expect(o.oracles.draconians.favor).toBe(40);
    expect(o.oracles.draconians.audiencesHeld).toBe(1);
  });
});

describe("audiences — the rest (cooldown)", () => {
  test("a petition inside the rest is refused, unrecorded, undinged", () => {
    const st = stateWith("draconians", 40);
    expect(requestAudience(st, "draconians", NOW).ok).toBe(true);
    const refused = requestAudience(st, "draconians", NOW + 5 * 60 * 1000);
    expect(refused.ok).toBe(false);
    expect(refused.nextAskAt).toBe(NOW + AUDIENCE_COOLDOWN_MS);
    const o = (st as GameState & { oracles: OraclesState }).oracles;
    expect(o.oracles.draconians.audienceAsks.length).toBe(1);
    expect(o.oracles.draconians.favor).toBe(40);
    expect(o.dings.length).toBe(0);
    // After the rest, she hears you again.
    expect(requestAudience(st, "draconians", NOW + AUDIENCE_COOLDOWN_MS + 1).ok).toBe(true);
  });

  test("audienceStatus reports the rest and the free asks left", () => {
    const st = stateWith("draconians", 40);
    requestAudience(st, "draconians", NOW);
    const s = audienceStatus(st, "draconians", NOW + 1000);
    expect(s.asksInWindow).toBe(1);
    expect(s.freeAsksLeft).toBe(AUDIENCE_FREE_ASKS - 1);
    expect(s.nextAskAt).toBe(NOW + AUDIENCE_COOLDOWN_MS);
    expect(s.wouldAccept).toBe(true);
  });
});

describe("audiences — the credit-report ding", () => {
  test("petitions past the free count each ding favor, recorded in her book", () => {
    const st = stateWith("draconians", 40);
    // Free asks: spaced past the cooldown, inside the window.
    for (let i = 0; i < AUDIENCE_FREE_ASKS; i++) {
      const r = requestAudience(st, "draconians", NOW + i * (AUDIENCE_COOLDOWN_MS + 1000));
      expect(r.dinged).toBe(false);
    }
    const t4 = NOW + AUDIENCE_FREE_ASKS * (AUDIENCE_COOLDOWN_MS + 1000);
    const dinged = requestAudience(st, "draconians", t4);
    expect(dinged.ok).toBe(true);
    expect(dinged.dinged).toBe(true);
    expect(dinged.favorLost).toBe(AUDIENCE_DING_FAVOR);
    expect(dinged.asksInWindow).toBe(AUDIENCE_FREE_ASKS + 1);
    const o = (st as GameState & { oracles: OraclesState }).oracles;
    expect(o.oracles.draconians.favor).toBe(40 - AUDIENCE_DING_FAVOR);
    expect(o.oracles.draconians.audienceDings).toBe(1);
    expect(o.dings.length).toBe(1);
    expect(o.dings[0]).toEqual({
      oracleId: "draconians",
      favorLost: AUDIENCE_DING_FAVOR,
      asksInWindow: AUDIENCE_FREE_ASKS + 1,
      at: t4,
    });
  });

  test("a dinged petition is still answered — the ding is a price, not a lockout", () => {
    const st = stateWith("draconians", 40);
    for (let i = 0; i < AUDIENCE_FREE_ASKS; i++) {
      requestAudience(st, "draconians", NOW + i * (AUDIENCE_COOLDOWN_MS + 1000));
    }
    const r = requestAudience(st, "draconians", NOW + AUDIENCE_FREE_ASKS * (AUDIENCE_COOLDOWN_MS + 1000));
    expect(r.outcome).toBe("accepted"); // 38 favor still stands above the gate
    expect((r.line ?? "").length > 0).toBe(true);
  });

  test("the ding can drop you below her door — answered on what remains", () => {
    const st = stateWith("draconians", 16);
    for (let i = 0; i < AUDIENCE_FREE_ASKS; i++) {
      requestAudience(st, "draconians", NOW + i * (AUDIENCE_COOLDOWN_MS + 1000));
    }
    const r = requestAudience(st, "draconians", NOW + AUDIENCE_FREE_ASKS * (AUDIENCE_COOLDOWN_MS + 1000));
    expect(r.dinged).toBe(true);
    expect(r.favor).toBe(14); // 16 − 2: the ding lands BEFORE her answer
    expect(r.outcome).toBe("declined");
  });

  test("favor floors at zero — a ding at the floor is recorded at 0 lost", () => {
    const st = stateWith("draconians", 1);
    for (let i = 0; i < AUDIENCE_FREE_ASKS; i++) {
      requestAudience(st, "draconians", NOW + i * (AUDIENCE_COOLDOWN_MS + 1000));
    }
    const r = requestAudience(st, "draconians", NOW + AUDIENCE_FREE_ASKS * (AUDIENCE_COOLDOWN_MS + 1000));
    expect(r.dinged).toBe(true);
    expect(r.favorLost).toBe(1); // only 1 to lose
    expect(r.favor).toBe(0);
    const r2 = requestAudience(st, "draconians", NOW + (AUDIENCE_FREE_ASKS + 1) * (AUDIENCE_COOLDOWN_MS + 1000));
    expect(r2.favorLost).toBe(0);
    expect(r2.favor).toBe(0);
  });

  test("asks older than the window stop counting — the report forgives with time", () => {
    const st = stateWith("draconians", 40);
    for (let i = 0; i < AUDIENCE_FREE_ASKS + 2; i++) {
      requestAudience(st, "draconians", NOW + i * (AUDIENCE_COOLDOWN_MS + 1000));
    }
    const later = NOW + AUDIENCE_WINDOW_MS + 10 * HOUR;
    const r = requestAudience(st, "draconians", later);
    expect(r.dinged).toBe(false);
    expect(r.asksInWindow).toBe(1);
  });
});

describe("standing view-model — the Hall reads the real record", () => {
  test("rows show favor, level, next gate, and real steps; Dawn stays hidden unmet", () => {
    const st = stateWith("draconians", 40);
    const view = buildOracleStanding(st, NOW);
    expect(view.rows.length).toBe(6); // the seventh is hidden until met
    const drac = view.rows.find((r) => r.id === "draconians")!;
    expect(drac.met).toBe(true);
    expect(drac.favor).toBe(40);
    expect(drac.level).toBe(2); // Vouched
    expect(drac.nextLevel).toEqual({ level: 3, favorNeeded: 20 });
    expect(drac.bonuses).toEqual({ economy: 6, weaponry: 4, soul: 2 }); // Cinder weights ×2
    const keys = drac.steps.map((s) => s.key);
    expect(keys.includes("oracle.step.codices")).toBe(true);
    expect(keys.includes("oracle.step.vouchReady")).toBe(true);
    expect(keys.includes("oracle.step.devotion")).toBe(true); // own race's Oracle
    const grays = view.rows.find((r) => r.id === "grays")!;
    expect(grays.met).toBe(false);
    expect(grays.steps.map((s) => s.key)).toEqual(["oracle.step.meet"]);
    expect(view.codicesHeld).toBe(3);
    expect(view.metCount).toBe(1);
  });

  test("the ding record surfaces newest-first", () => {
    const st = stateWith("draconians", 40);
    for (let i = 0; i < AUDIENCE_FREE_ASKS + 2; i++) {
      requestAudience(st, "draconians", NOW + i * (AUDIENCE_COOLDOWN_MS + 1000));
    }
    const view = buildOracleStanding(st, NOW + 10 * HOUR);
    expect(view.dings.length).toBe(2);
    expect(view.dings[0].asksInWindow).toBe(AUDIENCE_FREE_ASKS + 2);
    expect(view.rows.find((r) => r.id === "draconians")!.audienceDings).toBe(2);
  });

  test("a state with no Oracles block reads as a fresh, unmet record", () => {
    const st = { race: "watchers", devotion: 0, codices: 0 } as unknown as GameState;
    const view = buildOracleStanding(st, NOW);
    expect(view.rows.length).toBe(6);
    expect(view.metCount).toBe(0);
    expect(view.dings).toEqual([]);
  });
});

describe("backfill — old saves gain the petition book", () => {
  test("ensureOracles fills audience fields without touching favor", () => {
    const fresh = freshOracles();
    const st = { race: "grays", devotion: 0 } as unknown as GameState;
    (st as GameState & { oracles: unknown }).oracles = {
      ...fresh,
      dings: undefined,
      oracles: {
        ...fresh.oracles,
        // an old record: none of the audience fields exist
        grays: { met: true, favor: 33, lifetimeFavor: 33, codicesDonated: 4, cleansings: 0, betrayals: 0, riddlesAsked: 1 },
      },
    } as unknown as OraclesState;
    ensureOracles(st);
    const o = (st as GameState & { oracles: OraclesState }).oracles;
    expect(o.oracles.grays.favor).toBe(33);
    expect(o.oracles.grays.audienceAsks).toEqual([]);
    expect(o.oracles.grays.audiencesHeld).toBe(0);
    expect(o.dings).toEqual([]);
  });
});
