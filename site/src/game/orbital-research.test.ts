// ORBITAL LINE BEGIN — the merge pins (merge train step 5, Nov 8 2026).
// The space branch shipped the Orbital tree, its readers, its resolve
// verb and its Lab section — but no begin verb and no route in
// beginResearch, so the Lab's Appoint button fell through to the
// generic tree and failed "Unknown research project." These pins hold
// the wiring the merge added (the Extraction shape): beginResearch
// routes orbital ids, the line is sequential, completions land in
// techsResearched and raise orbitalLevel.
import { describe, expect, test } from "bun:test";
import { advance, beginResearch, orbitalTechAvailable } from "./engine";
import { ORBITAL_TREE, orbitalLevel } from "./research";
import type { GameState } from "./types";
import { newGame } from "./engine";

const T0 = 1_700_000_000_000;
const TEN_MIN = 10 * 60_000;

function freshState(): GameState {
  const s = newGame("TestCommander", "draconians", T0);
  s.codices = 500;
  return s;
}
function freeLeader(s: GameState) {
  const l = s.leaders.find((x) => x.status === "active" && !x.assignment);
  if (!l) throw new Error("fixture: no free active leader");
  return l;
}

describe("the Orbital line can actually be begun (merge step 5 wiring)", () => {
  test("four nodes, ids orbital_1..orbital_4", () => {
    expect(ORBITAL_TREE.map((t) => t.id)).toEqual(["orbital_1", "orbital_2", "orbital_3", "orbital_4"]);
  });
  test("beginResearch routes orbital_1: job stands, codices charged", () => {
    const s = freshState();
    const before = s.codices;
    const r = beginResearch(s, "orbital_1", freeLeader(s).id, T0);
    expect(r.ok).toBe(true);
    expect(s.codices).toBe(before - ORBITAL_TREE[0].codicesCost);
    expect(s.researchJobs.some((j) => j.techId === "orbital_1" && j.status === "researching")).toBe(true);
  });
  test("sequential: orbital_2 refuses before orbital_1, naming the predecessor", () => {
    const s = freshState();
    expect(orbitalTechAvailable(s, "orbital_2")).toBe(false);
    const r = beginResearch(s, "orbital_2", freeLeader(s).id, T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("first")).toBe(true);
  });
  test("completion lands in techsResearched and raises the level", () => {
    const s = freshState();
    const r = beginResearch(s, "orbital_1", freeLeader(s).id, T0);
    expect(r.ok).toBe(true);
    advance(s, T0 + TEN_MIN);
    expect(s.techsResearched.includes("orbital_1")).toBe(true);
    expect(orbitalLevel(s.techsResearched)).toBe(1);
    expect(orbitalTechAvailable(s, "orbital_2")).toBe(true);
  });
});
