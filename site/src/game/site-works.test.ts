// SITE WORKS — pool + visit pins (The Site Build, Phase 1).
// The pool is the kitty pattern on a site: uncapped credit,
// all-or-nothing debit, capped ledger. The visit is one body on one
// ground. The haul moves everything home, dust and cores to the
// Vault's own grants.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import type { GameState } from "./types";
import { getZone } from "./zones";

function freshState(): GameState {
  return newGame("TestCommander", "draconians", T0);
}
import {
  SITE_POOL_LEDGER_MAX,
  beginSiteVisit,
  endSiteVisit,
  ensureSiteWorks,
  haulSitePool,
  sitePoolBalance,
  sitePoolCredit,
  sitePoolDebit,
  stockSitePool,
} from "./site-works";

const zone = getZone("shard-fields");
const T0 = 1_700_000_000_000;

describe("site pool — the kitty pattern", () => {
  test("credit is uncapped; debit is all-or-nothing and never negative", () => {
    const s = freshState();
    const w = ensureSiteWorks(s, zone.id, T0);
    sitePoolCredit(w.pool, "embers", 500, "extraction", T0);
    expect(sitePoolBalance(w.pool, "embers")).toBe(500);
    expect(sitePoolDebit(w.pool, "embers", 501, "haul", T0)).toBe(false);
    expect(sitePoolBalance(w.pool, "embers")).toBe(500);
    expect(sitePoolDebit(w.pool, "embers", 500, "haul", T0)).toBe(true);
    expect(sitePoolBalance(w.pool, "embers")).toBe(0);
    // The refused debit wrote no ledger line: credit + paid debit = 2.
    expect(w.pool.ledger.length).toBe(2);
  });

  test("the ledger caps at its history max, newest kept", () => {
    const s = freshState();
    const w = ensureSiteWorks(s, zone.id, T0);
    for (let i = 0; i < SITE_POOL_LEDGER_MAX + 25; i++) {
      sitePoolCredit(w.pool, "embers", 1, "extraction", T0 + i);
    }
    expect(w.pool.ledger.length).toBe(SITE_POOL_LEDGER_MAX);
    expect(w.pool.ledger[w.pool.ledger.length - 1].at).toBe(T0 + SITE_POOL_LEDGER_MAX + 24);
  });
});

describe("site visit — one body, one ground", () => {
  test("enter opens the visit + the works record; leave closes it", () => {
    const s = freshState();
    expect(beginSiteVisit(s, zone, null, T0).ok).toBe(true);
    expect(s.siteVisit?.zoneId).toBe(zone.id);
    expect(s.siteWorks?.[zone.id]).toBeDefined();
    expect(endSiteVisit(s).ok).toBe(true);
    expect(s.siteVisit).toBeNull();
    // Idempotent: leaving at home is a clean no-op.
    expect(endSiteVisit(s).ok).toBe(true);
  });

  test("a second site refuses while a visit stands anywhere", () => {
    const s = freshState();
    const other = getZone("outer-ruins");
    expect(beginSiteVisit(s, zone, null, T0).ok).toBe(true);
    const again = beginSiteVisit(s, other, null, T0);
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.error.includes("pickup point")).toBe(true);
    expect(s.siteVisit?.zoneId).toBe(zone.id);
  });
});

describe("site pool — stock + haul", () => {
  test("stock moves supplies home → pool, refused whole when short", () => {
    const s = freshState();
    s.resources.supplies = 250;
    expect(stockSitePool(s, zone.id, 100, T0).ok).toBe(true);
    expect(s.resources.supplies).toBe(150);
    expect(sitePoolBalance(ensureSiteWorks(s, zone.id, T0).pool, "supplies")).toBe(100);
    const short = stockSitePool(s, zone.id, 151, T0);
    expect(short.ok).toBe(false);
    expect(s.resources.supplies).toBe(150);
  });

  test("haul moves every balance home and empties the pool", () => {
    const s = freshState();
    const w = ensureSiteWorks(s, zone.id, T0);
    sitePoolCredit(w.pool, "embers", 40, "extraction", T0);
    sitePoolCredit(w.pool, "chipsets", 3, "extraction", T0);
    sitePoolCredit(w.pool, "supplies", 25, "stock", T0);
    const embers0 = s.resources.embers;
    const chipsets0 = s.resources.chipsets;
    const supplies0 = s.resources.supplies;
    const moved = haulSitePool(s, zone.id, T0 + 1);
    expect(moved).toEqual({ embers: 40, chipsets: 3, supplies: 25 });
    expect(s.resources.embers).toBe(embers0 + 40);
    expect(s.resources.chipsets).toBe(chipsets0 + 3);
    expect(s.resources.supplies).toBe(supplies0 + 25);
    expect(sitePoolBalance(w.pool, "embers")).toBe(0);
    // A second haul moves nothing and writes nothing.
    const lines = w.pool.ledger.length;
    expect(haulSitePool(s, zone.id, T0 + 2)).toEqual({});
    expect(w.pool.ledger.length).toBe(lines);
  });
});
