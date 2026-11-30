// portal-relations.test.ts — the public war/pacts feed (Hans, Nov 26
// 2026): declared wars + standing pacts + alliance names, aggregated
// from per-commander diplomacy books. Public facts only: names, pairs —
// no ids, no counts, no timestamps.
import { describe, expect, test } from "bun:test";
import { relationsFromSaves } from "./portal-relations";

function game(partial: Record<string, unknown>): Record<string, unknown> {
  return { playerName: "Alpha", ...partial };
}

function book(worldId: string, entries: Record<string, { stance: string; name: string }>) {
  return { diplomacy: { diplomatHeroId: null, stances: { [worldId]: entries }, lastChangeAt: 1 } };
}

describe("relationsFromSaves", () => {
  test("an enemy stance stands as a declared war between the pair (names sorted)", () => {
    const rel = relationsFromSaves([
      game({ playerName: "Zulu", ...book("draconians-world", { c1: { stance: "enemy", name: "Alpha" } }) }),
    ]);
    expect(rel).not.toBeNull();
    expect(rel!.wars).toEqual([{ a: "Alpha", b: "Zulu" }]);
    expect(rel!.pacts).toEqual([]);
  });

  test("both directions written → ONE war (the pair collapses)", () => {
    const rel = relationsFromSaves([
      game({ playerName: "Alpha", ...book("w", { c2: { stance: "enemy", name: "Beta" } }) }),
      game({ playerName: "Beta", ...book("w", { c1: { stance: "enemy", name: "Alpha" } }) }),
    ]);
    expect(rel!.wars).toEqual([{ a: "Alpha", b: "Beta" }]);
  });

  test("an aligned stance stands as a pact; neutral writes nothing", () => {
    const rel = relationsFromSaves([
      game({
        playerName: "Alpha",
        ...book("w", {
          c2: { stance: "aligned", name: "Beta" },
          c3: { stance: "neutral", name: "Gamma" },
        }),
      }),
    ]);
    expect(rel!.pacts).toEqual([{ a: "Alpha", b: "Beta" }]);
    expect(rel!.wars).toEqual([]);
  });

  test("alliance names standing in the world are listed once across mirrored saves", () => {
    const alliance = { id: "al-1", name: "The Ember Pact", homeServerId: "draconians-world", members: [] };
    const rel = relationsFromSaves([
      game({ playerName: "Alpha", alliances: { "al-1": alliance } }),
      game({ playerName: "Beta", alliances: { "al-1": alliance } }),
    ]);
    expect(rel!.alliances).toEqual(["The Ember Pact"]);
  });

  test("a quiet world — no stances, no alliances — reads null", () => {
    expect(relationsFromSaves([game({}), game({ playerName: "Beta" })])).toBeNull();
    expect(relationsFromSaves([])).toBeNull();
  });

  test("junk is skipped, never trusted: unnamed writer, self-pair, malformed books", () => {
    const rel = relationsFromSaves([
      { diplomacy: { stances: { w: { c1: { stance: "enemy", name: "Beta" } } } } }, // no playerName
      game({ playerName: "Alpha", ...book("w", { me: { stance: "enemy", name: "Alpha" } }) }), // self
      game({ playerName: "Beta", diplomacy: { stances: "garbage" } }),
      null,
      "not a game",
      game({ playerName: "Beta", ...book("w", { c9: { stance: "enemy", name: "Alpha" } }) }),
    ]);
    expect(rel!.wars).toEqual([{ a: "Alpha", b: "Beta" }]);
  });

  test("no ids or timestamps ride the feed — pairs carry names only", () => {
    const rel = relationsFromSaves([
      game({ playerName: "Alpha", ...book("w", { "secret-colony-id": { stance: "enemy", name: "Beta" } }) }),
    ]);
    expect(Object.keys(rel!.wars[0]).sort()).toEqual(["a", "b"]);
    expect(JSON.stringify(rel)).not.toContain("secret-colony-id");
  });
});
