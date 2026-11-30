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
  SITE_VISIT_STRAND_GRACE_MS,
  beginSiteVisit,
  endSiteVisit,
  ensureSiteWorks,
  haulSitePool,
  reconcileSiteVisit,
  sitePoolBalance,
  sitePoolCredit,
  sitePoolDebit,
  siteWorksOf,
  stockSitePool,
  visitSiteName,
} from "./site-works";
import { recordStand } from "./presence";
import { advance } from "./engine";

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

  test("entry stamps the site's name and the world it was entered from", () => {
    const s = freshState();
    const where = { worldId: "grays-world", worldName: "The Gray Enclaves" };
    expect(beginSiteVisit(s, zone, null, T0, where).ok).toBe(true);
    expect(s.siteVisit?.zoneName).toBe(zone.name);
    expect(s.siteVisit?.worldId).toBe("grays-world");
    expect(s.siteVisit?.worldName).toBe("The Gray Enclaves");
    expect(visitSiteName(s, s.siteVisit!)).toBe(zone.name);
  });

  test("THE SITE DOOR: the refusal NAMES the occupying site and its world", () => {
    const s = freshState();
    const other = getZone("outer-ruins");
    const where = { worldId: "grays-world", worldName: "The Gray Enclaves" };
    expect(beginSiteVisit(s, zone, null, T0, where).ok).toBe(true);
    const again = beginSiteVisit(s, other, null, T0);
    expect(again.ok).toBe(false);
    if (!again.ok) {
      expect(again.error.includes(zone.name)).toBe(true);
      expect(again.error.includes("The Gray Enclaves")).toBe(true);
      expect(again.error.includes("pickup point")).toBe(true);
    }
  });
});

describe("site visit — the reconcile (THE SITE DOOR, Nov 14 2026)", () => {
  const WHERE = { worldId: "watchers-beta", worldName: "The Shattered Academies" };
  const standOn = (s: GameState, groundId: string, at: number) =>
    recordStand(s, { groundId, groundLabel: groundId, x: 0, z: 0, yaw: 0 }, at);

  test("no visit open — nothing to reconcile", () => {
    const s = freshState();
    expect(reconcileSiteVisit(s, T0)).toBeNull();
  });

  test("a stand ON the visit's own ground keeps it, however old", () => {
    const s = freshState();
    expect(beginSiteVisit(s, zone, null, T0, WHERE).ok).toBe(true);
    standOn(s, `site:${zone.id}`, T0 + 1000);
    expect(reconcileSiteVisit(s, T0 + SITE_VISIT_STRAND_GRACE_MS * 10)).toBeNull();
    expect(s.siteVisit?.zoneId).toBe(zone.id);
  });

  test("a FRESH stand on another ground closes it, with a receipt naming site + world", () => {
    const s = freshState();
    expect(beginSiteVisit(s, zone, null, T0, WHERE).ok).toBe(true);
    // He stood on the site, then stood at home AFTER arriving there.
    standOn(s, `site:${zone.id}`, T0 + 1000);
    standOn(s, "bh-home", T0 + 5000);
    const receipt = reconcileSiteVisit(s, T0 + 6000);
    expect(receipt).not.toBeNull();
    expect(receipt!.includes(zone.name)).toBe(true);
    expect(receipt!.includes("The Shattered Academies")).toBe(true);
    expect(receipt!.includes("Nothing was lost")).toBe(true);
    expect(s.siteVisit).toBeNull();
    // Idempotent: a second pass has nothing to close or say.
    expect(reconcileSiteVisit(s, T0 + 7000)).toBeNull();
  });

  test("a crossing landing (fresh stand on an arrival ground) closes it", () => {
    const s = freshState();
    expect(beginSiteVisit(s, zone, null, T0, WHERE).ok).toBe(true);
    standOn(s, "xw:grays-world", T0 + 2000);
    const receipt = reconcileSiteVisit(s, T0 + 3000);
    expect(receipt).not.toBeNull();
    expect(s.siteVisit).toBeNull();
  });

  test("a young visit with only a STALE stand elsewhere is kept (the entry race)", () => {
    const s = freshState();
    // The home stand was stamped BEFORE he entered the site; no
    // fresh stand contradicts the visit yet.
    standOn(s, "bh-home", T0 - 60_000);
    expect(beginSiteVisit(s, zone, null, T0, WHERE).ok).toBe(true);
    expect(reconcileSiteVisit(s, T0 + 30_000)).toBeNull();
    expect(s.siteVisit?.zoneId).toBe(zone.id);
  });

  test("an aged visit with no stand anywhere closes (presence reads him home)", () => {
    const s = freshState();
    expect(beginSiteVisit(s, zone, null, T0, WHERE).ok).toBe(true);
    const receipt = reconcileSiteVisit(s, T0 + SITE_VISIT_STRAND_GRACE_MS + 1000);
    expect(receipt).not.toBeNull();
    expect(s.siteVisit).toBeNull();
  });

  test("closing loses nothing: works, pool and machines stand as left", () => {
    const s = freshState();
    expect(beginSiteVisit(s, zone, null, T0, WHERE).ok).toBe(true);
    const w = ensureSiteWorks(s, zone.id, T0);
    sitePoolCredit(w.pool, "embers", 77, "extraction", T0);
    standOn(s, "bh-home", T0 + 5000);
    expect(reconcileSiteVisit(s, T0 + 6000)).not.toBeNull();
    expect(sitePoolBalance(siteWorksOf(s, zone.id)!.pool, "embers")).toBe(77);
  });

  test("advance() reconciles a stranded visit and logs the receipt", () => {
    const s = freshState();
    expect(beginSiteVisit(s, zone, null, T0, WHERE).ok).toBe(true);
    standOn(s, "xw:grays-world", T0 + 2000);
    const logBefore = s.log.length;
    advance(s, T0 + 3000);
    expect(s.siteVisit).toBeNull();
    expect(s.log.length).toBeGreaterThan(logBefore);
    expect(s.log.some((l) => l.includes(zone.name) && l.includes("was closed"))).toBe(true);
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
