// THE AUTO-CLOSE LAW (owner, Nov 8 2026): order confirmations close
// themselves in about a second, never stack, and the burst collapses.
// These pins hold the arithmetic the CommsBubbles component pumps.

import { describe, expect, test } from "bun:test";
import {
  BUBBLE_MAX_STANDING,
  BUBBLE_MAX_STANDING_TUTORIAL,
  BUBBLE_TTL_MS,
  planBubbleDismissals,
} from "./bubble-lifetime";
import { TUTORIAL_DWELL_MS } from "../tutorial/framework";

const birthsOf = (ids: number[], at: (id: number) => number) =>
  new Map(ids.map((id) => [id, at(id)]));

describe("bubble lifetime — the auto-close law", () => {
  test("a fresh bubble stands; at the TTL it is dismissed", () => {
    const births = birthsOf([7], () => 1_000);
    expect(planBubbleDismissals([7], births, 1_000)).toEqual([]);
    expect(planBubbleDismissals([7], births, 1_000 + BUBBLE_TTL_MS - 1)).toEqual([]);
    expect(planBubbleDismissals([7], births, 1_000 + BUBBLE_TTL_MS)).toEqual([7]);
  });

  test("a bubble with no birth record is never dismissed by the plan", () => {
    expect(planBubbleDismissals([9], new Map(), 999_999)).toEqual([]);
  });

  test("a burst of 32 collapses to the newest two standing at once", () => {
    const ids = Array.from({ length: 32 }, (_, i) => i + 1);
    // All born inside the same second — none expired yet.
    const births = birthsOf(ids, (id) => 5_000 + id);
    const plan = planBubbleDismissals(ids, births, 5_500);
    expect(plan.length).toBe(32 - BUBBLE_MAX_STANDING);
    // The survivors are the two newest.
    const survivors = ids.filter((id) => !plan.includes(id));
    expect(survivors).toEqual([31, 32]);
  });

  test("after the burst ends, the last bubble is gone within the TTL", () => {
    const ids = Array.from({ length: 32 }, (_, i) => i + 1);
    const births = birthsOf(ids, (id) => 5_000 + id * 10);
    const lastBorn = 5_000 + 32 * 10;
    // Everything still standing at lastBorn + TTL must be dismissed.
    const standing = ids.filter(
      (id) => !planBubbleDismissals(ids, births, lastBorn).includes(id),
    );
    expect(standing.length <= BUBBLE_MAX_STANDING).toBe(true);
    const finalPlan = planBubbleDismissals(standing, births, lastBorn + BUBBLE_TTL_MS);
    expect(finalPlan).toEqual(standing);
  });

  test("expiry and the cap compose: old ones expire, the pile still caps", () => {
    const ids = [1, 2, 3, 4, 5];
    const births = new Map([
      [1, 0],
      [2, 0],
      [3, 900],
      [4, 950],
      [5, 990],
    ]);
    // At t=1000: ids 1,2 expired (age 1000); of 3,4,5 only newest 2 stand.
    expect(planBubbleDismissals(ids, births, 1_000)).toEqual([1, 2, 3]);
  });

  test("an empty queue plans nothing", () => {
    expect(planBubbleDismissals([], new Map(), 1_000)).toEqual([]);
  });
});

describe("bubble lifetime — the tutorial dwell (owner, Nov 13 2026)", () => {
  test("the dwell is thirty seconds — one constant, the owner's number", () => {
    expect(TUTORIAL_DWELL_MS).toBe(30_000);
  });

  test("a guided bubble survives the live-fire second and stands to the dwell", () => {
    const births = birthsOf([7], () => 1_000);
    // The old death: priced live, at +1 s this bubble was already gone.
    expect(planBubbleDismissals([7], births, 1_000 + BUBBLE_TTL_MS)).toEqual([7]);
    expect(planBubbleDismissals([7], births, 1_000 + 2_000, TUTORIAL_DWELL_MS)).toEqual([]);
    expect(planBubbleDismissals([7], births, 1_000 + TUTORIAL_DWELL_MS - 1, TUTORIAL_DWELL_MS)).toEqual([]);
    expect(planBubbleDismissals([7], births, 1_000 + TUTORIAL_DWELL_MS, TUTORIAL_DWELL_MS)).toEqual([7]);
  });

  test("the guided cap does not displace a fresh teaching line at birth", () => {
    const ids = [1, 2, 3, 4];
    const births = birthsOf(ids, (id) => 5_000 + id);
    // Live pricing would collapse these to the newest 2 at once.
    expect(planBubbleDismissals(ids, births, 5_500)).toEqual([1, 2]);
    expect(
      planBubbleDismissals(ids, births, 5_500, TUTORIAL_DWELL_MS, BUBBLE_MAX_STANDING_TUTORIAL),
    ).toEqual([]);
    expect(BUBBLE_MAX_STANDING_TUTORIAL).toBeGreaterThan(BUBBLE_MAX_STANDING);
  });
});
