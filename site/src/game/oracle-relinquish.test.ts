// Tests for artifact relinquishment (site/src/game/oracle-relinquish.ts,
// design/unbound-ascension.md §7): a surrender, never a transfer — the
// relic leaves every player's hands, the Oracles keep the record, and
// NO favor is granted (earn-only; a faucet here would farm trust).
import { describe, expect, test } from "bun:test";
import { relinquishRelic, relinquishmentsOf } from "./oracle-relinquish";
import { freshOracles, favorOf, type OraclesState } from "./oracles";
import { ensureRelics, type RelicRecord, type RelicsState } from "./relics";
import type { GameState } from "./types";

const T0 = Date.UTC(2026, 10, 9, 12, 0, 0);

function relic(over: Partial<RelicRecord> = {}): RelicRecord {
  return {
    id: "relic-1",
    // New-law raw shape: barrel-stamped, unnamed (the dealt birth name
    // stands in its history) — ensureRelics' migration leaves it be.
    name: "",
    barrelId: "vault",
    nameHistory: ["Ashen Vow"],
    purseTier: "common",
    purse: 10,
    purseRecorded: 10,
    attributes: [],
    fedTally: 0,
    xp: 0,
    tributeHistory: [],
    rackedHeroId: null,
    bornAt: T0 - 1000,
    ...over,
  } as RelicRecord;
}

function mockState(relics: RelicRecord[], over: Record<string, unknown> = {}): GameState {
  const st = {
    race: "watchers",
    gameId: "game-laydown-1",
    playerName: "Layer Down",
    devotion: 0,
    seasonId: "s0_the_shattering",
    oracles: freshOracles(),
    ...over,
  } as unknown as GameState;
  const rs = ensureRelics(st);
  rs.relics = relics;
  const orc = (st as unknown as { oracles: OraclesState }).oracles;
  orc.oracles.watchers.met = true;
  orc.oracles.watchers.favor = 60;
  return st;
}

function relicsOf(st: GameState): RelicsState {
  return ensureRelics(st);
}

describe("the Laying Down (§7)", () => {
  test("a relic in the Vault is surrendered whole: gone from the record, ledgered, irreversible", () => {
    const st = mockState([relic()]);
    const res = relinquishRelic(st, "relic-1", "watchers", T0);
    expect(res.ok).toBe(true);
    expect(res.surrender?.name).toBe("Ashen Vow");
    expect(res.surrender?.cooked).toBe(false); // unnamed = raw
    expect(res.surrender?.oracleId).toBe("watchers");
    expect(relicsOf(st).relics.length).toBe(0);
    expect(relinquishmentsOf(st).length).toBe(1);
    expect(relinquishmentsOf(st)[0].relicId).toBe("relic-1");
    // Irreversible: a second surrender of the same id refuses.
    const again = relinquishRelic(st, "relic-1", "watchers", T0 + 1);
    expect(again.ok).toBe(false);
    expect(again.error).toContain("cannot be laid down twice");
  });

  test("a cooked relic surrenders under its keeper name, marked cooked — a surrender, not a sale", () => {
    const st = mockState([relic({ keeperName: "Ice Cold Steel", name: "Ice Cold Steel" })]);
    const res = relinquishRelic(st, "relic-1", "watchers", T0);
    expect(res.ok).toBe(true);
    expect(res.surrender?.cooked).toBe(true);
    expect(res.surrender?.name).toBe("Ice Cold Steel");
  });

  test("a racked relic is unracked by the act — no dangling carrier", () => {
    const st = mockState([relic({ rackedHeroId: "hero-9" })]);
    const res = relinquishRelic(st, "relic-1", "watchers", T0);
    expect(res.ok).toBe(true);
    expect(relicsOf(st).relics.find((r) => r.rackedHeroId === "hero-9")).toBeUndefined();
  });

  test("NO favor changes hands — earn-only holds at the surrender door", () => {
    const st = mockState([relic({ keeperName: "Kept Name" })]);
    const before = favorOf(st, "watchers");
    const res = relinquishRelic(st, "relic-1", "watchers", T0);
    expect(res.ok).toBe(true);
    expect(favorOf(st, "watchers")).toBe(before);
    const orc = (st as unknown as { oracles: OraclesState }).oracles;
    expect(orc.oracles.watchers.lifetimeFavor).toBe(0);
  });

  test("refusals name what is missing: an unmet Oracle cannot receive", () => {
    const st = mockState([relic()]);
    const res = relinquishRelic(st, "relic-1", "grays", T0);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("have not met");
    expect(relicsOf(st).relics.length).toBe(1); // nothing left the record
  });

  test("refusal: a relic sleeping in incubation is mid-ceremony", () => {
    const st = mockState([relic({ incubated: true })]);
    const res = relinquishRelic(st, "relic-1", "watchers", T0);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("incubation");
    expect(relicsOf(st).relics.length).toBe(1);
  });

  test("refusal: the Vault's live incubation deposit also gates its relic", () => {
    const st = mockState([relic()]);
    relicsOf(st).incubation = {
      seasonId: "s0_the_shattering",
      relicId: "relic-1",
      jobs: {},
      depositedAt: T0 - 10,
      dustStaked: 0,
    };
    const res = relinquishRelic(st, "relic-1", "watchers", T0);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("incubation");
  });

  test("refusal: no such Oracle, no such relic", () => {
    const st = mockState([relic()]);
    expect(relinquishRelic(st, "relic-1", "nobody" as never, T0).ok).toBe(false);
    expect(relinquishRelic(st, "relic-404", "watchers", T0).error).toContain("No such relic");
  });
});
