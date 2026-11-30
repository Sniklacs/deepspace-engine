// forge.test.ts — the Forge press path's standing pins (flow reds 6.1/6.2,
// 2026-10-22 fix wave). The Click Law half lives in the UI (ActionButton's
// knock + reason, act()'s busy gate); these pin the ENGINE half a hammered
// or replayed press can never cross:
//
//  6.2  one requestId = one roll = one charge. A replayed press (double-
//       fire, retry, hammered re-send of the same request) returns the
//       FIRST item and charges NOTHING again.
//  6.1  a refused roll charges nothing and names the hold in its refusal
//       (the Ledger Rule's other side: the answer states what you hold).
import { describe, expect, test } from "bun:test";
import { advance, forgeRoll, newGame } from "./engine";

const NOW = 1_700_000_000_000;

function stockedState() {
  const s = newGame("Forgehand", "draconians", NOW);
  advance(s, NOW);
  s.deployedDomains.industry = 1; // the assault pattern's gate
  s.resources.warplate = 20;
  s.resources.supplies = 1_000;
  s.resources.embers = 200;
  return s;
}

describe("flow red 6.2 — a hammered/replayed forge press executes once", () => {
  test("the same requestId returns the first item as a replay and charges once", () => {
    const s = stockedState();
    const first = forgeRoll(s, "assault", "req-hammer-0001", "", NOW);
    expect(first.ok).toBe(true);
    expect(first.replay).toBe(undefined);
    const afterFirst = {
      warplate: s.resources.warplate,
      supplies: Math.floor(s.resources.supplies),
      embers: Math.floor(s.resources.embers),
      items: (s.forgeItems ?? []).length,
    };
    // assault costs 6 warplate / 150 supplies / 40 embers — charged once.
    expect(afterFirst.warplate).toBe(14);
    expect(afterFirst.supplies).toBe(850);
    expect(afterFirst.embers).toBe(160);
    expect(afterFirst.items).toBe(1);

    const replay = forgeRoll(s, "assault", "req-hammer-0001", "", NOW);
    expect(replay.ok).toBe(true);
    expect(replay.replay).toBe(true);
    expect(replay.item?.id).toBe(first.item?.id);
    expect(s.resources.warplate).toBe(afterFirst.warplate);
    expect(Math.floor(s.resources.supplies)).toBe(afterFirst.supplies);
    expect(Math.floor(s.resources.embers)).toBe(afterFirst.embers);
    expect((s.forgeItems ?? []).length).toBe(1);
  });

  test("a roll with no usable request id is refused and charges nothing", () => {
    const s = stockedState();
    const res = forgeRoll(s, "assault", "", "", NOW);
    expect(res.ok).toBe(false);
    expect((s.forgeItems ?? []).length).toBe(0);
    expect(s.resources.warplate).toBe(20);
    expect(Math.floor(s.resources.supplies)).toBe(1_000);
  });
});

describe("flow red 6.1 — a refused forge press answers and charges nothing", () => {
  test("insufficient warplate: the refusal names the hold, nothing is charged", () => {
    const s = stockedState();
    s.resources.warplate = 2; // assault needs 6
    const res = forgeRoll(s, "assault", "req-refused-0001", "", NOW);
    expect(res.ok).toBe(false);
    expect((res.error ?? "").includes("you hold 2")).toBe(true);
    expect((s.forgeItems ?? []).length).toBe(0);
    expect(s.resources.warplate).toBe(2);
    expect(Math.floor(s.resources.supplies)).toBe(1_000);
    expect(Math.floor(s.resources.embers)).toBe(200);
  });
});
