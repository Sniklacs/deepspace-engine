// Tests for the store expansion's money side (owner order 2026-10-27):
// the 2-HOUR time token and the two TIME-TOKEN BUNDLES.
//
// The locked rules, asserted:
//   1. The shelf carries seven sellable sizes; the 2h row exists at its
//      PENCIL price ($4.99 — the ladder's $/hour falls strictly between
//      the 1h and 8h rows), and assertCatalogFair passes over the whole
//      catalogue, bundles included.
//   2. The three new Xsolla SKUs are RECOGNISED (the webhook can name
//      them) but NOT SELLABLE — draft rows, enabled: false, until the
//      owner grades their prices. The sellable list is still exactly
//      the original thirteen.
//   3. A verified bundle purchase lands every token in its contents
//      through the purchase door (held counts rise by the contents),
//      and a replayed webhook lands nothing twice.
//   4. The earned door still refuses every sellable size, 2h included —
//      no earned path can hand out what the store sells.
// Run: bun test site/src/game/store-expansion.test.ts
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import {
  TIME_TOKEN_BUNDLES,
  TIME_TOKEN_BUNDLE_BY_ID,
  TIME_TOKEN_PACKS,
  applyExternalPurchase,
  assertCatalogFair,
  timeTokenBundleSeparateUsd,
  timeTokenPack,
  timeTokenPriceUsd,
  timeTokenSaleRefusal,
} from "./monetization";
import { XSOLLA_CATALOG, isSellable, sellableSkus, skuForXsollaSku } from "./payments/xsolla-catalog";
import { grantTimeToken, heldTimeTokens } from "./time-tokens";
import type { GameState } from "./types";

const NOW = Date.UTC(2026, 9, 27, 12, 0, 0);

function freshState(): GameState {
  return newGame("ExpansionTester", "draconians", NOW);
}

describe("the 2-hour token", () => {
  test("the row exists at its pencil price, between its neighbours per hour", () => {
    const row = timeTokenPack("2h");
    expect(row?.id).toBe("time-token-2h");
    expect(row?.priceUsd).toBe(4.99);
    expect(timeTokenPriceUsd("2h")).toBe(4.99);
    const perHour = (usd: number, hours: number) => usd / hours;
    expect(perHour(4.99, 2)).toBeLessThan(perHour(3.99, 1));
    expect(perHour(4.99, 2)).toBeGreaterThan(perHour(7.99, 8));
    expect(TIME_TOKEN_PACKS.length).toBe(7);
    expect(timeTokenSaleRefusal("2h")).toBeNull();
  });

  test("the earned door refuses the 2h like every sellable size", () => {
    const s = freshState();
    const r = grantTimeToken(s, "2h", "evt-earn-2h", "test", NOW);
    expect(r.ok).toBe(false);
    expect(heldTimeTokens(s, "2h")).toBe(0);
  });
});

describe("the draft Xsolla rows", () => {
  test("sixteen rows: thirteen sellable, three recognised drafts", () => {
    expect(XSOLLA_CATALOG.length).toBe(16);
    expect(sellableSkus().length).toBe(13);
    for (const sku of ["time-token-2h", "time-token-bundle-field-set", "time-token-bundle-campaign-vault"]) {
      expect(skuForXsollaSku(sku)).toBe(sku);
      expect(isSellable(sku)).toBe(false);
    }
    // The original thirteen are untouched and still sellable.
    expect(isSellable("time-token-24h")).toBe(true);
    expect(isSellable("time-token-8h")).toBe(true);
  });
});

describe("time-token bundles", () => {
  test("compositions and pencil prices sit at the store's bundle rate", () => {
    expect(TIME_TOKEN_BUNDLES.length).toBe(2);
    const field = TIME_TOKEN_BUNDLE_BY_ID["time-token-bundle-field-set"];
    const vault = TIME_TOKEN_BUNDLE_BY_ID["time-token-bundle-campaign-vault"];
    expect(field.contents).toEqual({ "30m": 1, "1h": 1, "2h": 1, "8h": 1 });
    expect(vault.contents).toEqual({ "24h": 2, "48h": 1 });
    expect(timeTokenBundleSeparateUsd(field)).toBeCloseTo(19.96, 2);
    expect(timeTokenBundleSeparateUsd(vault)).toBeCloseTo(54.97, 2);
    for (const b of TIME_TOKEN_BUNDLES) {
      const separate = timeTokenBundleSeparateUsd(b);
      expect(b.priceUsd).toBeLessThan(separate);
      expect(b.priceUsd >= separate * 0.5).toBe(true);
    }
    expect(field.priceUsd).toBe(14.99);
    expect(vault.priceUsd).toBe(39.99);
  });

  test("a verified field-set purchase lands one of each token, once", () => {
    const s = freshState();
    const r = applyExternalPurchase(s, { purchaseId: "tx-field-1", skuId: "time-token-bundle-field-set" }, NOW);
    expect(r.ok).toBe(true);
    for (const size of ["30m", "1h", "2h", "8h"]) expect(heldTimeTokens(s, size)).toBe(1);
    const replay = applyExternalPurchase(s, { purchaseId: "tx-field-1", skuId: "time-token-bundle-field-set" }, NOW);
    expect(replay.ok).toBe(true);
    expect(replay.idempotent).toBe(true);
    for (const size of ["30m", "1h", "2h", "8h"]) expect(heldTimeTokens(s, size)).toBe(1);
  });

  test("a verified campaign-vault purchase lands two days and a two-day", () => {
    const s = freshState();
    const r = applyExternalPurchase(s, { purchaseId: "tx-vault-1", skuId: "time-token-bundle-campaign-vault" }, NOW);
    expect(r.ok).toBe(true);
    expect(heldTimeTokens(s, "24h")).toBe(2);
    expect(heldTimeTokens(s, "48h")).toBe(1);
  });

  test("a verified 2h purchase lands through the same purchase door", () => {
    const s = freshState();
    const r = applyExternalPurchase(s, { purchaseId: "tx-2h-1", skuId: "time-token-2h" }, NOW);
    expect(r.ok).toBe(true);
    expect(heldTimeTokens(s, "2h")).toBe(1);
  });

  test("the whole catalogue, bundles included, passes the fairness guard", () => {
    let threw = false;
    try { assertCatalogFair(); } catch { threw = true; }
    expect(threw).toBe(false);
  });
});
