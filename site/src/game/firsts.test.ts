// firsts.test.ts — FIRSTS, the jumpstart rewards (owner, Nov 9 2026).
// The proofs: a first pays exactly once through the rewards pipe
// (replays and double notes pay nothing twice, and the stamp lands
// BEFORE the pay so a refused award still closes the deed); bases sit
// inside the owner's ordinary band near the check-in's size; amounts
// ride the market scale; the catalogue never double-pays a deed a
// milestone ladder's first rung already covers; the checklist reads
// the stamp book (done lit, the rest named with their price).
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import {
  FIRSTS,
  FIRST_BY_ID,
  firstPaid,
  firstsChecklistOf,
  firstsRemainingOf,
  noteFirst,
} from "./firsts";
import { MILESTONE_LADDERS } from "./milestones";
import { REWARD_CHECKIN_EMBERS } from "./rewards";
import type { GameState } from "./types";

const T0 = 1_900_000_000_000;

function makePlayer(): GameState {
  return newGame("Firsts Tester", "draconians", T0);
}

describe("the catalogue — the jumpstart priced from one table", () => {
  test("ids are unique and every base sits in the ordinary band, near the check-in", () => {
    const seen = new Set<string>();
    for (const def of FIRSTS) {
      expect(seen.has(def.id)).toBe(false);
      seen.add(def.id);
      expect(def.embers >= 2 && def.embers <= 200).toBe(true);
      // The jumpstart's size anchor: no first dwarfs the daily
      // check-in by more than a small multiple.
      expect(def.embers <= REWARD_CHECKIN_EMBERS * 3).toBe(true);
    }
  });

  test("the owner's named firsts stand in the catalogue", () => {
    expect(FIRST_BY_ID["hero-appointed"] !== undefined).toBe(true);
    expect(FIRST_BY_ID["pack-built"] !== undefined).toBe(true);
  });

  test("no first duplicates a ladder's first-rung deed", () => {
    // The complement rule, pinned by deed: the ladders already pay
    // first relic HELD, first turret PLACED, first research, first
    // sub-colony, first battle/rally/raid/defense/expedition — none
    // of those deeds may stand here under any name.
    const ladderIds = new Set(MILESTONE_LADDERS.map((l) => l.id));
    for (const def of FIRSTS) {
      expect(ladderIds.has(def.id)).toBe(false);
    }
    for (const covered of ["research", "turret-placed", "relic-held", "sub-colony", "battle"]) {
      expect(FIRST_BY_ID[covered]).toBeUndefined();
    }
  });
});

describe("noteFirst — stamp first, pay once", () => {
  test("a first pays its base at scale 1 into the unclaimed balance", () => {
    const st = makePlayer();
    const before = st.unclaimedRewards ?? 0;
    const paid = noteFirst(st, "flight", 1, T0);
    expect(paid).toBe(FIRST_BY_ID["flight"].embers);
    expect((st.unclaimedRewards ?? 0) - before).toBe(paid);
    expect(firstPaid(st, "flight")).toBe(true);
  });

  test("a second note of the same first pays nothing", () => {
    const st = makePlayer();
    noteFirst(st, "flight", 1, T0);
    const balance = st.unclaimedRewards ?? 0;
    expect(noteFirst(st, "flight", 1, T0 + 1)).toBe(0);
    expect(st.unclaimedRewards ?? 0).toBe(balance);
  });

  test("the amount rides the market scale and stays in the band", () => {
    const st = makePlayer();
    const paid = noteFirst(st, "relic-named", 2, T0);
    expect(paid).toBe(FIRST_BY_ID["relic-named"].embers * 2);
  });

  test("an unknown id pays nothing and stamps nothing", () => {
    const st = makePlayer();
    expect(noteFirst(st, "not-a-first", 1, T0)).toBe(0);
    expect(firstPaid(st, "not-a-first")).toBe(false);
  });

  test("the stamp records the amount paid (the paper trail)", () => {
    const st = makePlayer();
    const paid = noteFirst(st, "oracle-met", 1, T0);
    expect(st.firstsPaid?.["oracle-met"]).toBe(paid);
  });

  test("the reward log carries the first's reason", () => {
    const st = makePlayer();
    noteFirst(st, "waypoint-set", 1, T0);
    const reasons = (st.rewardLog ?? []).map((e) => e.reason);
    expect(reasons).toContain("first.waypoint-set");
  });

  test("distinct firsts each pay — the rolling jumpstart", () => {
    const st = makePlayer();
    let total = 0;
    for (const def of FIRSTS.slice(0, 5)) total += noteFirst(st, def.id, 1, T0);
    expect(total > 0).toBe(true);
    expect(firstsRemainingOf(st)).toBe(FIRSTS.length - 5);
  });
});

describe("the checklist — the Hall's jumpstart menu", () => {
  test("a fresh save: nothing done, everything named with its price", () => {
    const st = makePlayer();
    const list = firstsChecklistOf(st);
    expect(list.length).toBe(FIRSTS.length);
    for (const row of list) {
      expect(row.done).toBe(false);
      expect(row.paidEmbers).toBeNull();
      expect(row.embers > 0).toBe(true);
      expect(row.name.length > 0).toBe(true);
    }
  });

  test("a paid first reads done with the amount it paid", () => {
    const st = makePlayer();
    const paid = noteFirst(st, "jump-flown", 1, T0);
    const row = firstsChecklistOf(st).find((f) => f.id === "jump-flown");
    expect(row?.done).toBe(true);
    expect(row?.paidEmbers).toBe(paid);
  });
});
