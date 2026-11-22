// Tests for the FEATURED SPECIAL (game/store-offers.ts) — owner ruling
// 2026-10-27: one item knocked down hard, rotating, stockpiling intended.
// CADENCE (weekly) and the DISCOUNT RULE (40% of shelf, nearest 5) are
// PENCIL — the owner grades both; these suites pin the mechanics.
// The locked rules, asserted:
//   1. The featured item is a PURE function of the timestamp: same
//      instant → same item, same prices, twice computed, at any hour
//      of the week; the turn lands exactly on the week boundary.
//   2. The rotation covers the eligible shelf with NO repeats inside a
//      cycle and moves to a different item every week.
//   3. Every featured price is the pencil rule applied to the shelf
//      price — positive, below shelf, never a misprint-depth cut.
//   4. Buying the special charges the FEATURED price (never shelf),
//      grants through the item's own door, is repeatable (stockpiling),
//      idempotent per event, and refuses a stale item id once the
//      rotation has moved on.
// Run: bun test site/src/game/store-featured-special.test.ts
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import { grantCurrency } from "./monetization";
import {
  FEATURED_ELIGIBLE,
  FEATURED_EPOCH_MS,
  FEATURED_WEEK_MS,
  assertStoreOffersFair,
  extractionPassesHeld,
  featuredPriceFor,
  featuredSpecial,
  featuredSpecialForWeek,
  featuredWeekIndex,
  msUntilFeaturedTurn,
  purchaseFeaturedSpecial,
  recoveryExpeditesHeld,
  turretPacksHeld,
  type FeaturedSpecialOffer,
} from "./store-offers";
import { medpackCount } from "./medpacks";
import type { GameState } from "./types";

const NOW = Date.UTC(2026, 9, 27, 12, 0, 0); // Monday noon UTC, a featured week in progress

function richState(votives = 100000): GameState {
  const s = newGame("FeaturedTester", "draconians", NOW);
  grantCurrency(s, "votives", votives, "test-seed", "test seed", NOW, "grant");
  return s;
}

/** What "one more of the featured thing" reads as, per kind — the grant
 *  must land in the same place the standing purchase puts it. */
function heldOf(state: GameState, offer: FeaturedSpecialOffer): number {
  if (offer.kind === "turretpack") return turretPacksHeld(state, offer.turretKind ?? "");
  if (offer.kind === "medpack" || offer.kind === "fieldkit") return medpackCount(state);
  if (offer.kind === "extraction") return extractionPassesHeld(state);
  if (offer.kind === "expedite") return recoveryExpeditesHeld(state);
  const r = state.resources as unknown as Record<string, number>;
  return offer.grants.reduce((sum, g) => sum + (g.kind === "resource" ? (r[g.key] ?? 0) : 0), 0);
}

describe("featured determinism", () => {
  test("same week, twice computed → identical offer", () => {
    const w = featuredWeekIndex(NOW);
    const a = featuredSpecialForWeek(w);
    const b = featuredSpecialForWeek(w);
    expect(a).toEqual(b);
    expect(featuredSpecial(NOW).offer.itemId).toBe(a.itemId);
    // Any other hour of the same week resolves the same item.
    const later = featuredSpecial(NOW + 37 * 60 * 60 * 1000).offer;
    expect(later.itemId).toBe(a.itemId);
    expect(later.priceVotives).toBe(a.priceVotives);
  });

  test("the turn lands exactly on the week boundary", () => {
    const w = featuredWeekIndex(NOW);
    const boundary = FEATURED_EPOCH_MS + (w + 1) * FEATURED_WEEK_MS;
    expect(featuredWeekIndex(boundary - 1)).toBe(w);
    expect(featuredWeekIndex(boundary)).toBe(w + 1);
    expect(msUntilFeaturedTurn(boundary)).toBe(FEATURED_WEEK_MS);
    const left = msUntilFeaturedTurn(NOW);
    expect(left > 0).toBe(true);
    expect(left <= FEATURED_WEEK_MS).toBe(true);
  });
});

describe("featured rotation", () => {
  test("a full cycle covers the eligible shelf with no repeats", () => {
    const n = FEATURED_ELIGIBLE.length;
    for (const cycleStart of [0, n, 2 * n]) {
      const seen = new Set<string>();
      for (let w = cycleStart; w < cycleStart + n; w++) {
        seen.add(featuredSpecialForWeek(w).itemId);
      }
      expect(seen.size).toBe(n);
      for (const item of FEATURED_ELIGIBLE) expect(seen.has(item.itemId)).toBe(true);
    }
  });

  test("consecutive weeks never feature the same item twice running", () => {
    for (let w = 0; w < FEATURED_ELIGIBLE.length * 3; w++) {
      expect(featuredSpecialForWeek(w + 1).itemId === featuredSpecialForWeek(w).itemId).toBe(false);
    }
  });
});

describe("featured price rule (pencil)", () => {
  test("every eligible item's featured price is the rule applied to its shelf price", () => {
    for (const item of FEATURED_ELIGIBLE) {
      const featured = featuredPriceFor(item.listPriceVotives);
      expect(featured).toBe(Math.max(5, Math.round((item.listPriceVotives * 0.4) / 5) * 5));
      expect(featured > 0).toBe(true);
      expect(featured < item.listPriceVotives).toBe(true);
      expect(featured >= item.listPriceVotives * 0.25).toBe(true);
    }
    // The owner's example band: the two heaviest packs land near 200.
    expect(featuredPriceFor(640)).toBe(255);
    expect(featuredPriceFor(600)).toBe(240);
  });

  test("the fairness guard passes over the whole catalog, featured included", () => {
    let threw = false;
    try { assertStoreOffersFair(); } catch { threw = true; }
    expect(threw).toBe(false);
  });
});

describe("featured purchases", () => {
  test("charges the featured price, grants through the item's own door", () => {
    const s = richState();
    const { offer } = featuredSpecial(NOW);
    const vBefore = s.currency.votives;
    const heldBefore = heldOf(s, offer);
    const r = purchaseFeaturedSpecial(s, offer.itemId, "evt-feat-1", NOW);
    expect(r.ok).toBe(true);
    expect(s.currency.votives).toBe(vBefore - offer.priceVotives);
    expect(s.currency.votives > vBefore - offer.listPriceVotives).toBe(true);
    expect(heldOf(s, offer)).toBeGreaterThan(heldBefore);
    if (offer.kind === "fieldkit") expect(turretPacksHeld(s, "supply-turret")).toBe(1);
  });

  test("repeatable — stockpiling the special is the design", () => {
    const s = richState();
    const { offer } = featuredSpecial(NOW);
    expect(purchaseFeaturedSpecial(s, offer.itemId, "evt-feat-a", NOW).ok).toBe(true);
    expect(purchaseFeaturedSpecial(s, offer.itemId, "evt-feat-b", NOW).ok).toBe(true);
    if (offer.kind === "turretpack") expect(turretPacksHeld(s, offer.turretKind ?? "")).toBe(2);
  });

  test("a retried event can never double-spend or double-grant", () => {
    const s = richState();
    const { offer } = featuredSpecial(NOW);
    expect(purchaseFeaturedSpecial(s, offer.itemId, "evt-feat-x", NOW).ok).toBe(true);
    const v = s.currency.votives;
    const held = heldOf(s, offer);
    const replay = purchaseFeaturedSpecial(s, offer.itemId, "evt-feat-x", NOW);
    expect(replay.ok).toBe(true);
    expect(replay.idempotent).toBe(true);
    expect(s.currency.votives).toBe(v);
    expect(heldOf(s, offer)).toBe(held);
  });

  test("a stale item id is refused once the rotation has moved on", () => {
    const s = richState();
    const { offer } = featuredSpecial(NOW);
    const nextWeek = NOW + FEATURED_WEEK_MS;
    expect(featuredSpecial(nextWeek).offer.itemId === offer.itemId).toBe(false);
    const v = s.currency.votives;
    const r = purchaseFeaturedSpecial(s, offer.itemId, "evt-feat-stale", nextWeek);
    expect(r.ok).toBe(false);
    expect(s.currency.votives).toBe(v);
    // …and the new week's own item buys fine at the new week's price.
    const next = featuredSpecial(nextWeek).offer;
    expect(purchaseFeaturedSpecial(s, next.itemId, "evt-feat-next", nextWeek).ok).toBe(true);
    expect(s.currency.votives).toBe(v - next.priceVotives);
  });

  test("an empty wallet is refused with the balance untouched", () => {
    const s = richState(10);
    const { offer } = featuredSpecial(NOW);
    expect(offer.priceVotives > 10).toBe(true);
    const r = purchaseFeaturedSpecial(s, offer.itemId, "evt-feat-poor", NOW);
    expect(r.ok).toBe(false);
    expect(s.currency.votives).toBe(10);
  });
});
