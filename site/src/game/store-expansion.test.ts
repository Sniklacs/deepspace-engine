// Tests for the store expansion's money side (owner order 2026-10-27):
// the 2-HOUR time token and the two TIME-TOKEN BUNDLES — as amended by
// the owner's FLAT LAW of 2026-11-13 (half a penny per minute, flat) and
// the MINIMUM-BUY LAW of 2026-11-24 (no token purchase under $2.99).
//
// The locked rules, asserted:
//   1. The shelf carries seven sellable sizes. The UNIT value of every
//      token is exactly $0.005 × its minutes (the flat law REPLACES the
//      old falling-$/hour ladder); over it, the minimum-buy law sets the
//      shelf: sizes under $2.99 a token sell as packs of
//      ceil($2.99 ÷ unit) at $2.99 (30m ×20 · 1h ×10 · 2h ×5 · 8h ×2),
//      sizes at or over it sell singly at unit price — and
//      assertCatalogFair passes over the whole catalogue, bundles
//      included.
//   2. The two bundle Xsolla SKUs are RECOGNISED (the webhook can name
//      them) but NOT SELLABLE — draft rows, enabled: false, until the
//      owner grades their prices. The sellable list is fourteen
//      (store pass 2026-11-22: the Long-Haul Cart is HELD — its
//      vehicle is unbuilt, enabled: false; the Quartermaster's Reserve
//      was registered in the Publisher catalog and flipped on sale
//      2026-11-24).
//   5. THE XSOLLA TRIPWIRE COVERS EVERY ROW (store pass 2026-11-22,
//      rulings §14): every catalogued SKU's amount equals the game's
//      own price for it — Votive packs and head-start packs included,
//      the two tables the tripwire used to skip.
//   6. The on-sale head-start packs carry FULL tag value (rulings §10):
//      contents at the pegged shelf prices ≥ price × 200 V.
//   3. A verified bundle purchase lands every token in its contents
//      through the purchase door (held counts rise by the contents),
//      and a replayed webhook lands nothing twice.
//   4. The earned door still refuses every sellable size, 2h included —
//      no earned path can hand out what the store sells.
// Run: bun test site/src/game/store-expansion.test.ts
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import {
  HEAD_START_PACKS,
  PACK_BY_ID,
  TIME_TOKEN_BUNDLES,
  TIME_TOKEN_BUNDLE_BY_ID,
  TIME_TOKEN_PACKS,
  VOTIVE_PACKS,
  applyExternalPurchase,
  assertCatalogFair,
  timeTokenBundleSeparateUsd,
  timeTokenPack,
  timeTokenPriceUsd,
  timeTokenSaleRefusal,
  timeTokenUnitUsd,
} from "./monetization";
import { grantsSeparateVotives } from "./store-offers";
import { XSOLLA_CATALOG, isSellable, sellableSkus, skuForXsollaSku } from "./payments/xsolla-catalog";
import { grantTimeToken, heldTimeTokens, timeTokenMs } from "./time-tokens";
import type { GameState } from "./types";

const NOW = Date.UTC(2026, 9, 27, 12, 0, 0);

function freshState(): GameState {
  return newGame("ExpansionTester", "draconians", NOW);
}

describe("the 2-hour token", () => {
  test("the row sells as a pack of five at $2.99, and the whole ladder obeys both price laws", () => {
    const row = timeTokenPack("2h");
    expect(row?.id).toBe("time-token-2h");
    expect(row?.count).toBe(5);
    expect(row?.priceUsd).toBe(2.99);
    expect(timeTokenPriceUsd("2h")).toBe(2.99);
    // THE FLAT LAW (owner 2026-11-13): half a penny per minute is the
    // UNIT value of every token — it never moved.
    // THE MINIMUM-BUY LAW (owner 2026-11-24): under $2.99 a token, the
    // size sells as the smallest pack reaching $2.99, at $2.99; at or
    // over it, singly at unit price.
    for (const p of TIME_TOKEN_PACKS) {
      const unit = timeTokenUnitUsd(p.sizeId);
      expect(unit).toBeCloseTo(0.005 * (timeTokenMs(p.sizeId) / 60_000), 9);
      if (unit >= 2.99) {
        expect(p.count).toBe(1);
        expect(p.priceUsd).toBeCloseTo(unit, 9);
      } else {
        expect(p.count).toBe(Math.ceil(2.99 / unit - 1e-9));
        expect(p.priceUsd).toBe(2.99);
        // The pack reaches the minimum, and one token fewer would not.
        expect(p.count * unit >= 2.99).toBe(true);
        expect((p.count - 1) * unit < 2.99).toBe(true);
      }
    }
    // The ladder, spelled out (Hans's strike, 2026-11-24).
    const ladder = Object.fromEntries(TIME_TOKEN_PACKS.map((p) => [p.sizeId, [p.count, p.priceUsd]]));
    expect(ladder).toEqual({
      "30m": [20, 2.99],
      "1h": [10, 2.99],
      "2h": [5, 2.99],
      "8h": [2, 2.99],
      "12h": [1, 3.60],
      "24h": [1, 7.20],
      "48h": [1, 14.40],
    });
    expect(TIME_TOKEN_PACKS.length).toBe(7);
    expect(timeTokenSaleRefusal("2h")).toBeNull();
    // …and the 2h row is ON SALE (its Xsolla row is enabled).
    expect(isSellable("time-token-2h")).toBe(true);
  });

  test("the earned door refuses the 2h like every sellable size", () => {
    const s = freshState();
    const r = grantTimeToken(s, "2h", "evt-earn-2h", "test", NOW);
    expect(r.ok).toBe(false);
    expect(heldTimeTokens(s, "2h")).toBe(0);
  });
});

describe("the draft Xsolla rows", () => {
  test("seventeen rows: fourteen sellable, three recognised-but-not-offered", () => {
    expect(XSOLLA_CATALOG.length).toBe(17);
    expect(sellableSkus().length).toBe(14);
    for (const sku of ["time-token-bundle-field-set", "time-token-bundle-campaign-vault"]) {
      expect(skuForXsollaSku(sku)).toBe(sku);
      expect(isSellable(sku)).toBe(false);
    }
    // Store pass 2026-11-22: the Long-Haul Cart is HELD (its vehicle
    // is unbuilt and unpriced) — recognised, not offered.
    expect(skuForXsollaSku("long-haul-cart")).toBe("long-haul-cart");
    expect(isSellable("long-haul-cart")).toBe(false);
    // The Quartermaster's Reserve was registered in the Publisher
    // catalog on 2026-11-24 ($19.99, status Available) and flipped on
    // sale the same day — recognised AND offered now.
    expect(skuForXsollaSku("quartermasters-reserve")).toBe("quartermasters-reserve");
    expect(isSellable("quartermasters-reserve")).toBe(true);
    // The standing sellable rows are untouched, and the 2h token
    // joined them when the flat law put it on sale.
    expect(isSellable("time-token-24h")).toBe(true);
    expect(isSellable("time-token-8h")).toBe(true);
    expect(isSellable("time-token-2h")).toBe(true);
    expect(isSellable("scavengers-kit")).toBe(true);
    expect(isSellable("expeditionary-kit")).toBe(true);
  });

  test("every Xsolla row's amount matches the game's own catalogue price", () => {
    // The tripwire contract: xsolla-catalog amountUsd === monetization
    // price. STORE PASS 2026-11-22 (rulings §14): the map now covers
    // VOTIVE_PACKS and HEAD_START_PACKS too — the two tables this test
    // used to skip — and EVERY row must have a game price: a row the
    // game cannot price is a wiring fault, not a pass.
    const priceById = new Map<string, number>();
    for (const p of TIME_TOKEN_PACKS) priceById.set(p.id, p.priceUsd);
    for (const b of TIME_TOKEN_BUNDLES) priceById.set(b.id, b.priceUsd);
    for (const p of VOTIVE_PACKS) priceById.set(p.id, p.priceUsd);
    for (const p of HEAD_START_PACKS) priceById.set(p.id, p.priceUsd);
    for (const row of XSOLLA_CATALOG) {
      const price = priceById.get(row.skuId);
      expect(price).toBeDefined();
      expect(row.amountUsd).toBeCloseTo(price!, 9);
    }
  });
});

describe("the store pass — pack value (2026-11-22)", () => {
  test("the on-sale head-start packs carry full tag value in sellable goods", () => {
    // Rulings §10: contents at the pegged shelf prices ≥ the tag
    // (price × 200 V). The Long-Haul Cart is exempt BY HOLD — it is
    // not on sale at all (asserted above); its tag rides an unbuilt
    // vehicle, which is exactly why it is held.
    for (const id of ["scavengers-kit", "expeditionary-kit", "quartermasters-reserve"]) {
      const pack = PACK_BY_ID[id];
      expect(pack).toBeDefined();
      const contents = grantsSeparateVotives(pack.grants);
      expect(contents >= pack.priceUsd * 200).toBe(true);
    }
  });

  test("the Quartermaster's Reserve carries everyday goods only — no war materials", () => {
    const pack = PACK_BY_ID["quartermasters-reserve"];
    expect(pack.priceUsd).toBe(19.99);
    const sellable = new Set(["supplies", "gas", "battery", "medkit", "mechkit", "armorkit", "hazmat", "shots", "skmech"]);
    for (const g of pack.grants) {
      expect(g.kind).toBe("resource");
      if (g.kind === "resource") expect(sellable.has(g.key)).toBe(true);
    }
    // Spelled out (rulings §6): never alloys, never anything earn-only.
    const keys = pack.grants.map((g) => (g.kind === "resource" ? g.key : g.kind));
    expect(keys).not.toContain("alloys");
  });
});

describe("time-token bundles", () => {
  test("compositions and pencil prices sit at the store's bundle rate", () => {
    expect(TIME_TOKEN_BUNDLES.length).toBe(2);
    const field = TIME_TOKEN_BUNDLE_BY_ID["time-token-bundle-field-set"];
    const vault = TIME_TOKEN_BUNDLE_BY_ID["time-token-bundle-campaign-vault"];
    expect(field.contents).toEqual({ "30m": 1, "1h": 1, "2h": 1, "8h": 1 });
    expect(vault.contents).toEqual({ "24h": 2, "48h": 1 });
    expect(timeTokenBundleSeparateUsd(field)).toBeCloseTo(3.45, 2);
    expect(timeTokenBundleSeparateUsd(vault)).toBeCloseTo(28.80, 2);
    for (const b of TIME_TOKEN_BUNDLES) {
      const separate = timeTokenBundleSeparateUsd(b);
      expect(b.priceUsd).toBeLessThan(separate);
      expect(b.priceUsd >= separate * 0.5).toBe(true);
    }
    expect(field.priceUsd).toBe(2.59);
    expect(vault.priceUsd).toBe(21.60);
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

  test("a verified 2h purchase lands the pack — five tokens — through the same purchase door", () => {
    const s = freshState();
    const r = applyExternalPurchase(s, { purchaseId: "tx-2h-1", skuId: "time-token-2h" }, NOW);
    expect(r.ok).toBe(true);
    expect(heldTimeTokens(s, "2h")).toBe(5);
    const replay = applyExternalPurchase(s, { purchaseId: "tx-2h-1", skuId: "time-token-2h" }, NOW);
    expect(replay.ok).toBe(true);
    expect(replay.idempotent).toBe(true);
    expect(heldTimeTokens(s, "2h")).toBe(5);
  });

  test("the whole catalogue, bundles included, passes the fairness guard", () => {
    let threw = false;
    try { assertCatalogFair(); } catch { threw = true; }
    expect(threw).toBe(false);
  });
});

describe("time-token packs — the $2.99 minimum buy (2026-11-24)", () => {
  test("a verified 30m purchase lands twenty tokens, once", () => {
    const s = freshState();
    const r = applyExternalPurchase(s, { purchaseId: "tx-30m-pack", skuId: "time-token-30m" }, NOW);
    expect(r.ok).toBe(true);
    expect(heldTimeTokens(s, "30m")).toBe(20);
    const replay = applyExternalPurchase(s, { purchaseId: "tx-30m-pack", skuId: "time-token-30m" }, NOW);
    expect(replay.ok).toBe(true);
    expect(replay.idempotent).toBe(true);
    expect(heldTimeTokens(s, "30m")).toBe(20);
  });

  test("every pack SKU grants exactly its pack count", () => {
    for (const p of TIME_TOKEN_PACKS) {
      const s = freshState();
      const r = applyExternalPurchase(s, { purchaseId: `tx-pack-${p.sizeId}`, skuId: p.id }, NOW);
      expect(r.ok).toBe(true);
      expect(heldTimeTokens(s, p.sizeId)).toBe(p.count);
    }
  });

  test("a verified 12h purchase still lands a single token", () => {
    const s = freshState();
    const r = applyExternalPurchase(s, { purchaseId: "tx-12h-1", skuId: "time-token-12h" }, NOW);
    expect(r.ok).toBe(true);
    expect(heldTimeTokens(s, "12h")).toBe(1);
  });
});
