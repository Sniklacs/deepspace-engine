// STANDING SQUADS (owner Oct 22 2026) — names, compositions, the book
// scene, and the Dream gate's Barracks-hero half (revision Oct 22).
import { describe, expect, test } from "bun:test";
import {
  bookSquadNames,
  defaultSquadName,
  dreamGateForSquad,
  emptySquadBook,
  renameSquadInBook,
  sanitizeSquadBook,
  sanitizeSquadName,
  setSquadPicksInBook,
  squadDisplayName,
  squadNameCollision,
  squadOf,
  validateBook,
} from "./squads";
import { buildSquadBookScene } from "./deploy-loadout";
import { buildSquads } from "./scene-orders";
import { addCohort, emptyRoster, type TroopRoster } from "./troops";
import { ELITE_RANK } from "./troop-ranks";
import { TROOP_XP_THRESHOLDS } from "./troop-xp";
import { BARRACKS_DREAM_XP } from "./barracks-hero";
import type { GameState } from "../types";

function rosterWith(spec: [string, number, number][]): TroopRoster {
  const r = emptyRoster();
  for (const [type, tier, count] of spec) {
    addCohort(r, type as never, count, 1000, 0, tier as never);
  }
  return r;
}

describe("names", () => {
  test("sanitize trims, collapses, caps, and rejects empties", () => {
    expect(sanitizeSquadName("  Hans's   Hammers ")).toBe("Hans's Hammers");
    expect(sanitizeSquadName("   ")).toBeNull();
    expect(sanitizeSquadName("x".repeat(60))!.length).toBe(28);
    expect(sanitizeSquadName("ab")).toBe("a b");
  });

  test("default labels match buildSquads' historic strings", () => {
    expect(defaultSquadName("MAIN")).toBe("Squad 1 — Main");
    expect(defaultSquadName("RESERVE")).toBe("Squad 5 — Reserve");
  });

  test("rename sets and clears; display name falls back to the default", () => {
    const b = emptySquadBook();
    const r = renameSquadInBook(b, "MAIN", "Tempest");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(squadDisplayName(squadOf(r.book, "MAIN"))).toBe("Tempest");
      const cleared = renameSquadInBook(r.book, "MAIN", "");
      expect(cleared.ok).toBe(true);
      if (cleared.ok) expect(squadDisplayName(squadOf(cleared.book, "MAIN"))).toBe("Squad 1 — Main");
    }
  });

  test("duplicates are allowed but the collision is detectable (voice ambiguity note)", () => {
    let b = emptySquadBook();
    const r1 = renameSquadInBook(b, "MAIN", "Wolves");
    if (r1.ok) b = r1.book;
    const r2 = renameSquadInBook(b, "REAR", "wolves");
    expect(r2.ok).toBe(true); // not a block
    expect(squadNameCollision(b, "REAR", "Wolves")?.vector).toBe("MAIN");
    expect(squadNameCollision(b, "REAR", "Hawks")).toBeNull();
  });

  test("sanitizeSquadBook migrates junk to a well-formed book", () => {
    const book = sanitizeSquadBook({ squads: [{ vector: "MAIN", name: "A", picks: [] }, { vector: "NOPE" }, null] });
    expect(book.squads).toHaveLength(5);
    expect(squadOf(book, "MAIN").name).toBe("A");
    expect(sanitizeSquadBook(undefined).squads).toHaveLength(5);
  });
});

describe("compositions — joint roster honesty", () => {
  const roster = rosterWith([["bulwark", 1, 10], ["reaver", 2, 4]]);

  test("a legal assignment validates clean", () => {
    let b = emptySquadBook();
    const r = setSquadPicksInBook(b, "MAIN", [{ type: "bulwark", tier: 1, count: 6 }], roster);
    expect(r.ok).toBe(true);
    if (r.ok) {
      b = r.book;
      expect(validateBook(b, roster)).toEqual([]);
    }
  });

  test("no soldier rides two buses: the second squad can't take what's spoken for", () => {
    let b = emptySquadBook();
    const r1 = setSquadPicksInBook(b, "MAIN", [{ type: "bulwark", tier: 1, count: 8 }], roster);
    if (r1.ok) b = r1.book;
    const r2 = setSquadPicksInBook(b, "REAR", [{ type: "bulwark", tier: 1, count: 5 }], roster);
    expect(r2.ok).toBe(false); // 8 + 5 > 10 owned
  });

  test("no conjuring: counts above the roster are refused", () => {
    const r = setSquadPicksInBook(emptySquadBook(), "MAIN", [{ type: "reaver", tier: 2, count: 9 }], roster);
    expect(r.ok).toBe(false);
  });
});

describe("the book scene — names and compositions reach the battle", () => {
  const roster = rosterWith([["bulwark", 1, 12], ["reaver", 1, 8], ["longeye", 1, 4]]);

  test("a renamed squad answers under its custom name in the roster", () => {
    let b = emptySquadBook();
    const rn = renameSquadInBook(b, "MAIN", "Tempest");
    if (rn.ok) b = rn.book;
    const sp = setSquadPicksInBook(b, "MAIN", [{ type: "bulwark", tier: 1, count: 5 }], roster);
    if (sp.ok) b = sp.book;
    const scene = buildSquadBookScene(b, roster, { attackerName: "Hans", nowMs: 5000 });
    const squads = buildSquads(scene.units);
    const main = squads.find((s) => s.id === "A0");
    expect(main?.name).toBe("Tempest");
    // Only the assigned squad fields — an unassigned bus isn't on the field.
    expect(squads.find((s) => s.id === "A3")).toBeUndefined();
    expect(bookSquadNames(b)).toEqual({ A0: "Tempest" });
  });

  test("assigned composition fields exactly those troops on that vector", () => {
    let b = emptySquadBook();
    const sp = setSquadPicksInBook(b, "MAIN", [{ type: "bulwark", tier: 1, count: 5 }], roster);
    if (sp.ok) b = sp.book;
    const scene = buildSquadBookScene(b, roster, { attackerName: "Hans", nowMs: 5000 });
    const mine = scene.units.filter((u) => u.side === "attacker");
    expect(mine).toHaveLength(5);
    expect(mine.every((u) => u.vector === "MAIN" && u.kind === "bulwark")).toBe(true);
  });

  test("an unnamed, unassigned book deploys the whole roster under doctrine, names default", () => {
    const scene = buildSquadBookScene(emptySquadBook(), roster, { attackerName: "Hans", nowMs: 5000 });
    const mine = scene.units.filter((u) => u.side === "attacker");
    expect(mine.length).toBe(24);
    const squads = buildSquads(scene.units);
    expect(squads.find((s) => s.id === "A0")?.name).toBe("Squad 1 — Main");
  });

  test("deploy clamps assignments to the roster as it stands NOW", () => {
    let b = emptySquadBook();
    const sp = setSquadPicksInBook(b, "MAIN", [{ type: "bulwark", tier: 1, count: 10 }], roster);
    if (sp.ok) b = sp.book;
    const shrunk = rosterWith([["bulwark", 1, 3]]);
    const scene = buildSquadBookScene(b, shrunk, { attackerName: "Hans", nowMs: 5000 });
    expect(scene.units.filter((u) => u.side === "attacker")).toHaveLength(3);
  });
});

describe("the Dream gate — ranks AND a seasoned Barracks hero", () => {
  const roster = rosterWith([["bulwark", 1, 6]]);
  const elitePicks = [{ type: "bulwark" as const, tier: 1 as const, count: 4, rank: ELITE_RANK }];

  function bookWithEliteMain(): ReturnType<typeof emptySquadBook> {
    let b = emptySquadBook();
    const r = setSquadPicksInBook(b, "MAIN", elitePicks, roster);
    if (r.ok) b = r.book;
    return b;
  }
  /** xp = null → the post stands empty; a number → hero-1 holds the
   *  Barracks (the escort assignment, since the merge) with that much
   *  locked-in training experience. */
  function barracksWith(xp: number | null): GameState {
    return {
      escortAssignments: xp === null ? {} : { barracks: "hero-1" },
      barracksHero: { trainXp: xp === null ? {} : { "hero-1": xp } },
    } as unknown as GameState;
  }

  test("all-Elite + Barracks hero seasoned past the bar → Dream", () => {
    const gate = dreamGateForSquad(bookWithEliteMain(), "MAIN", barracksWith(BARRACKS_DREAM_XP));
    expect(gate.ranksDream).toBe(true);
    expect(gate.barracksHeroAssigned).toBe(true);
    expect(gate.barracksHeroOk).toBe(true);
    expect(gate.dream).toBe(true);
  });

  test("all-Elite + Barracks hero short of the bar → gate shut", () => {
    const gate = dreamGateForSquad(bookWithEliteMain(), "MAIN", barracksWith(BARRACKS_DREAM_XP - 1));
    expect(gate.ranksDream).toBe(true);
    expect(gate.barracksHeroAssigned).toBe(true);
    expect(gate.barracksHeroOk).toBe(false);
    expect(gate.barracksTrainXp).toBe(BARRACKS_DREAM_XP - 1);
    expect(gate.dream).toBe(false);
  });

  test("all-Elite + no Barracks hero → gate shut, and the scene strips the flag", () => {
    const gate = dreamGateForSquad(bookWithEliteMain(), "MAIN", barracksWith(null));
    expect(gate.barracksHeroAssigned).toBe(false);
    expect(gate.dream).toBe(false);
    // The scene resolves ranks from the roster's REAL cohort records
    // (troop-xp build): the Elite standing lives on the cohort's xp,
    // never on a pick's say-so — so the scene half of this test fields
    // a roster whose bulwarks have actually earned Elite.
    const eliteRoster = emptyRoster();
    addCohort(eliteRoster, "bulwark", 6, 1000, 0, 1, TROOP_XP_THRESHOLDS[ELITE_RANK]);
    const scene = buildSquadBookScene(bookWithEliteMain(), eliteRoster, { attackerName: "Hans", nowMs: 5000 }, barracksWith(null));
    expect(scene.units.some((u) => u.dream)).toBe(false);
    const scene2 = buildSquadBookScene(bookWithEliteMain(), eliteRoster, { attackerName: "Hans", nowMs: 5000 }, barracksWith(BARRACKS_DREAM_XP));
    const main = scene2.units.filter((u) => u.side === "attacker");
    expect(main.length).toBe(4);
    expect(main.every((u) => u.dream === true)).toBe(true);
  });

  test("one Private in the picks kills the gate even with a seasoned Barracks hero", () => {
    let b = emptySquadBook();
    const r = setSquadPicksInBook(b, "MAIN", [...elitePicks, { type: "bulwark" as const, tier: 1 as const, count: 1, rank: 2 }], roster);
    if (r.ok) b = r.book;
    const gate = dreamGateForSquad(b, "MAIN", barracksWith(BARRACKS_DREAM_XP));
    expect(gate.ranksDream).toBe(false);
    expect(gate.belowElite).toBe(1);
    expect(gate.dream).toBe(false);
  });
});
