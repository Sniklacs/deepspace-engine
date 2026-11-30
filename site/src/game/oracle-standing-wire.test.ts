// Tests for six-server standing (site/src/game/oracle-standing-wire.ts,
// design/unbound-ascension.md §2): the envelope carries standing and
// NOTHING else, a dirty or malformed answer is refused whole (fail
// closed, the census rule), and a world with no colony for the account
// answers honestly — null, never an invented empty book.
import { describe, expect, test } from "bun:test";
import {
  buildOracleStandingEnvelope,
  oracleStandingAnswerFor,
  sanitizeOracleStanding,
} from "./oracle-standing-wire";
import { freshOracles } from "./oracles";
import { emptySaves, type AccountSaves } from "./store";
import type { GameState } from "./types";

const T0 = Date.UTC(2026, 10, 9, 12, 0, 0);

function mockState(over: Record<string, unknown> = {}): GameState {
  const oracles = freshOracles();
  oracles.oracles.watchers.met = true;
  oracles.oracles.watchers.favor = 88;
  oracles.oracles.watchers.lifetimeFavor = 120;
  oracles.oracles.grays.met = true;
  oracles.oracles.grays.favor = 150;
  oracles.oracles.grays.lifetimeFavor = 150;
  return {
    race: "watchers",
    gameId: "game-wire-1",
    playerName: "Wire Tester",
    devotion: 10,
    seasonId: "s0_the_shattering",
    oracles,
    ...over,
  } as unknown as GameState;
}

describe("the envelope (standing and nothing else)", () => {
  test("builds from the colony's own record: met/favor/level per Oracle, title state, contribution", () => {
    const st = mockState();
    const env = buildOracleStandingEnvelope(st, "acct-1", T0);
    expect(env.v).toBe(1);
    expect(env.accountId).toBe("acct-1");
    expect(env.colonyName).toBe("Wire Tester");
    expect(env.worldId.length).toBeGreaterThan(0);
    expect(env.rows.length).toBe(7);
    const grays = env.rows.find((r) => r.oracleId === "grays")!;
    expect(grays).toEqual({ oracleId: "grays", met: true, favor: 150, level: 5 });
    const ashtar = env.rows.find((r) => r.oracleId === "ashtar")!;
    expect(ashtar).toEqual({ oracleId: "ashtar", met: false, favor: 0, level: 0 });
    expect(env.elevated).toBe(false);
    expect(env.fallen).toBe(false);
    expect(env.contribution).toBeGreaterThan(0);
    // The envelope's keys are the whitelist itself — nothing else rides.
    expect(Object.keys(env).sort()).toEqual(
      ["accountId", "asOf", "colonyName", "contribution", "elevated", "fallen", "race", "rows", "v", "worldId"].sort(),
    );
  });

  test("the receiver's answer: the active colony, or null when there is none", () => {
    const saves: AccountSaves = emptySaves();
    saves.activeGameId = "game-wire-1";
    saves.games["game-wire-1"] = mockState();
    const env = oracleStandingAnswerFor(saves, "acct-1", T0);
    expect(env).not.toBeNull();
    expect(env!.colonyName).toBe("Wire Tester");
    expect(oracleStandingAnswerFor(emptySaves(), "acct-1", T0)).toBeNull();
    expect(oracleStandingAnswerFor(null, "acct-1", T0)).toBeNull();
    const noActive = emptySaves();
    noActive.games["game-wire-1"] = mockState();
    expect(oracleStandingAnswerFor(noActive, "acct-1", T0)).toBeNull();
  });
});

describe("sanitize — the dirt rule (fail closed)", () => {
  test("a clean envelope round-trips", () => {
    const env = buildOracleStandingEnvelope(mockState(), "acct-1", T0);
    const back = sanitizeOracleStanding(JSON.parse(JSON.stringify(env)), env.worldId);
    expect(back).toEqual(env);
  });

  test("an envelope carrying stores is refused whole", () => {
    const env = buildOracleStandingEnvelope(mockState(), "acct-1", T0) as unknown as Record<string, unknown>;
    env.resources = { supplies: 99999 };
    expect(sanitizeOracleStanding(env, String(env.worldId))).toBeNull();
  });

  test("a row carrying troop counts is refused whole", () => {
    const env = buildOracleStandingEnvelope(mockState(), "acct-1", T0);
    const dirty = JSON.parse(JSON.stringify(env)) as Record<string, unknown>;
    (dirty.rows as Record<string, unknown>[])[0].troops = 500;
    expect(sanitizeOracleStanding(dirty, env.worldId)).toBeNull();
  });

  test("wrong world, wrong version, unknown Oracle, duplicate rows — all refused", () => {
    const env = buildOracleStandingEnvelope(mockState(), "acct-1", T0);
    expect(sanitizeOracleStanding(env, "grays-world")).toBeNull();
    const v2 = { ...env, v: 2 };
    expect(sanitizeOracleStanding(v2, env.worldId)).toBeNull();
    const badRow = JSON.parse(JSON.stringify(env)) as Record<string, unknown>;
    (badRow.rows as Record<string, unknown>[])[0].oracleId = "nobody";
    expect(sanitizeOracleStanding(badRow, env.worldId)).toBeNull();
    const dup = JSON.parse(JSON.stringify(env)) as Record<string, unknown>;
    (dup.rows as Record<string, unknown>[])[1] = (dup.rows as Record<string, unknown>[])[0];
    expect(sanitizeOracleStanding(dup, env.worldId)).toBeNull();
    expect(sanitizeOracleStanding(null, env.worldId)).toBeNull();
    expect(sanitizeOracleStanding("standing", env.worldId)).toBeNull();
  });

  test("numbers are clamped to the sane band, never trusted", () => {
    const env = buildOracleStandingEnvelope(mockState(), "acct-1", T0);
    const hot = JSON.parse(JSON.stringify(env)) as Record<string, unknown>;
    (hot.rows as Record<string, unknown>[])[0].favor = 99999999;
    (hot.rows as Record<string, unknown>[])[0].level = 42;
    const back = sanitizeOracleStanding(hot, env.worldId);
    expect(back).not.toBeNull();
    expect(back!.rows[0].favor).toBe(100000);
    expect(back!.rows[0].level).toBe(5);
  });
});
