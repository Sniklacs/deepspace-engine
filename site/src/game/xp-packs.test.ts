// Tests for the EXPERIENCE PACKS (game/store-offers.ts §4) — owner ruling
// 2026-10-22: three packs of bought seasoning for EARNED heroes.
// The locked rules, asserted:
//   1. THE ANCHOR: the full hero road (L1→L10 on hero-xp's own table)
//      costs $500 bought straight through; the tiers are the owner's
//      denominations ($5/$10/$50) at 1%/2%/10% of the road, priced in
//      Votives at the store's declared anchor rate (100 Votives ≈ $1).
//   2. Purchases spend Votives through the ledger into held counts; a
//      retried event can never double-spend or double-grant.
//   3. Applying burns exactly one pack, idempotently, and lands the full
//      experience on an EARNED hero through the seam — past the daily
//      earned caps, which bought seasoning never touches.
//   4. The gates explain themselves: unknown pack, unheld pack, a hero
//      not in service, and a hero already at the top of the road all
//      refuse WITHOUT consuming anything.
//   5. Doctrine holds: no pack carries a grant list, a person or a hero
//      conjuring path — the fairness assert passes over the whole
//      store-offers catalog with the packs in it.
// Run: bun test site/src/game/xp-packs.test.ts
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import { grantCurrency } from "./monetization";
import {
  XP_PACKS,
  XP_PACK_VOTIVES_PER_USD,
  HERO_XP_ROAD_TOTAL,
  HERO_XP_FULL_ROAD_USD,
  assertStoreOffersFair,
  ensureStoreOffers,
  purchaseXpPack,
  xpPacksHeld,
  applyXpPack,
  grantPackExperienceToHero,
} from "./store-offers";
import { HERO_BY_ID } from "./heroes-data";
import { newHeroUnit, heroLevel, heroXpForLevel, HERO_XP_CONFIG } from "./hero-xp";
import type { GameState } from "./types";

const NOW = Date.UTC(2026, 9, 22, 12, 0, 0);

function richState(votives = 100000): GameState {
  const s = newGame("PackTester", "draconians", NOW);
  if (votives > 0) grantCurrency(s, "votives", votives, "test-seed", "test seed", NOW, "grant");
  return s;
}

/** A state whose player has earned Azazel-3 (the anchor scenario: a new
 *  player, one hero, fresh at 0 XP) — plus any extra hero setup. */
function stateWithHero(xp = 0): GameState {
  const s = richState();
  const unit = newHeroUnit(HERO_BY_ID["azazel-3"], "hero_first_breach", NOW);
  unit.xp = xp;
  s.earnedHeroes = [unit];
  ensureStoreOffers(s);
  return s;
}

describe("the owner's $500 anchor", () => {
  test("the road is hero-xp's own L1→L10 total, and the tiers are 1/2/10% of it", () => {
    expect(HERO_XP_ROAD_TOTAL).toBe(heroXpForLevel(HERO_XP_CONFIG.maxLevel));
    expect(HERO_XP_ROAD_TOTAL).toBe(5000);
    expect(XP_PACKS.map((p) => p.id)).toEqual(["field-notes", "seasoned-tome", "a-life-at-war"]);
    for (const p of XP_PACKS) {
      // experience is exactly the denomination's share of the road
      expect(p.xp * HERO_XP_FULL_ROAD_USD).toBe(p.usdValue * HERO_XP_ROAD_TOTAL);
      expect(p.roadShare).toBeCloseTo(p.xp / HERO_XP_ROAD_TOTAL, 10);
    }
    expect(XP_PACKS.map((p) => p.roadShare)).toEqual([0.01, 0.02, 0.1]);
  });

  test("prices are the denominations at the declared Votives anchor rate", () => {
    // The anchor is the owner's flat law (2026-11-13): $1 = 200 Votives.
    // The packs are dollar denominations, so their Votive prices swept
    // with the anchor — the denominations themselves did not move.
    expect(XP_PACK_VOTIVES_PER_USD).toBe(200);
    expect(XP_PACKS.map((p) => [p.usdValue, p.priceVotives])).toEqual([
      [5, 1000],
      [10, 2000],
      [50, 10000],
    ]);
    // Buying the whole road in any single tier costs exactly $500.
    for (const p of XP_PACKS) {
      expect((HERO_XP_ROAD_TOTAL / p.xp) * p.usdValue).toBe(HERO_XP_FULL_ROAD_USD);
      expect((HERO_XP_ROAD_TOTAL / p.xp) * p.priceVotives).toBe(HERO_XP_FULL_ROAD_USD * XP_PACK_VOTIVES_PER_USD);
    }
  });

  test("the fairness assert passes over the catalog with the packs in it", () => {
    let threw = false;
    try {
      assertStoreOffersFair();
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
  });

  test("no pack carries a grant list — a person cannot ride in one", () => {
    for (const p of XP_PACKS) {
      expect(Object.keys(p).sort()).toEqual(
        ["blurb", "id", "name", "playEquivalent", "priceVotives", "roadShare", "usdValue", "xp"].sort(),
      );
    }
  });
});

describe("buying", () => {
  test("spends Votives and lands in the held count", () => {
    const s = richState();
    const before = s.currency.votives;
    const r = purchaseXpPack(s, "seasoned-tome", "buy-1", NOW);
    expect(r.ok).toBe(true);
    expect(s.currency.votives).toBe(before - 2000);
    expect(xpPacksHeld(s, "seasoned-tome")).toBe(1);
    expect(xpPacksHeld(s, "field-notes")).toBe(0);
  });

  test("a retried purchase event never double-spends or double-grants", () => {
    const s = richState();
    purchaseXpPack(s, "field-notes", "buy-dup", NOW);
    const v = s.currency.votives;
    const r2 = purchaseXpPack(s, "field-notes", "buy-dup", NOW);
    expect(r2.ok).toBe(true);
    expect(r2.idempotent).toBe(true);
    expect(s.currency.votives).toBe(v);
    expect(xpPacksHeld(s, "field-notes")).toBe(1);
    // a NEW event buys a second one — packs are repeatable consumables
    purchaseXpPack(s, "field-notes", "buy-dup-2", NOW);
    expect(xpPacksHeld(s, "field-notes")).toBe(2);
  });

  test("refuses unknown packs and empty wallets without touching state", () => {
    const s = richState(100);
    expect(purchaseXpPack(s, "no-such-pack", "buy-x", NOW).ok).toBe(false);
    const r = purchaseXpPack(s, "a-life-at-war", "buy-poor", NOW);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("Not enough")).toBe(true);
    expect(s.currency.votives).toBe(100);
    expect(xpPacksHeld(s, "a-life-at-war")).toBe(0);
  });

  test("pre-pack saves migrate: the held count defaults to empty", () => {
    const s = newGame("Legacy", "draconians", NOW);
    ensureStoreOffers(s); // a pre-pack save's offers block, struck before xpPacks existed
    delete (s.storeOffers as { xpPacks?: unknown }).xpPacks;
    expect(xpPacksHeld(s, "field-notes")).toBe(0);
    expect(ensureStoreOffers(s).xpPacks).toEqual({});
  });
});

describe("applying", () => {
  test("burns one pack and lands the full experience with a receipt", () => {
    const s = stateWithHero(0);
    s.storeOffers!.xpPacks["field-notes"] = 2;
    const r = applyXpPack(s, "field-notes", "azazel-3", "apply-1", NOW);
    expect(r.ok).toBe(true);
    expect(r.receipt?.packId).toBe("field-notes");
    expect(r.receipt?.heroId).toBe("azazel-3");
    expect(r.receipt?.heroName).toBe("Azazel-3, the Teacher");
    expect(r.receipt?.xpGranted).toBe(50);
    expect(r.receipt?.xpBefore).toBe(0);
    expect(r.receipt?.xpAfter).toBe(50);
    expect(r.receipt?.levelBefore).toBe(1);
    expect(r.receipt?.levelAfter).toBe(1);
    expect(r.receipt?.packsLeft).toBe(1);
    expect(s.earnedHeroes![0].xp).toBe(50);
    expect(xpPacksHeld(s, "field-notes")).toBe(1);
  });

  test("levels resolve through the seam: points = level − 1, as earned XP grants them", () => {
    const s = stateWithHero(0);
    s.storeOffers!.xpPacks["a-life-at-war"] = 1;
    const r = applyXpPack(s, "a-life-at-war", "azazel-3", "apply-lvl", NOW);
    expect(r.ok).toBe(true);
    // 500 XP: L3 (450) reached, L4 (800) not — the specialization milestone opens
    expect(r.receipt!.levelAfter).toBe(3);
    const hero = s.earnedHeroes![0];
    expect(heroLevel(hero)).toBe(3);
    expect(hero.unspentPoints).toBe(2);
    expect(hero.xpPointsGranted).toBe(2);
  });

  test("bought seasoning ignores the daily earned caps and leaves both ledgers untouched", () => {
    const s = stateWithHero(0);
    const hero = s.earnedHeroes![0];
    hero.dayXp = HERO_XP_CONFIG.dailyCap; // the hero has earned all they can today
    s.heroXpCaps = { [hero.day]: HERO_XP_CONFIG.dailyCap }; // the colony cap is spent too
    s.storeOffers!.xpPacks["seasoned-tome"] = 1;
    const r = applyXpPack(s, "seasoned-tome", "azazel-3", "apply-cap", NOW);
    expect(r.ok).toBe(true);
    expect(hero.xp).toBe(100);
    expect(hero.dayXp).toBe(HERO_XP_CONFIG.dailyCap); // unchanged — not earned XP
    expect(s.heroXpCaps[hero.day]).toBe(HERO_XP_CONFIG.dailyCap); // unchanged
  });

  test("a retried apply never burns a second pack or lands twice", () => {
    const s = stateWithHero(0);
    s.storeOffers!.xpPacks["field-notes"] = 2;
    applyXpPack(s, "field-notes", "azazel-3", "apply-dup", NOW);
    const r2 = applyXpPack(s, "field-notes", "azazel-3", "apply-dup", NOW);
    expect(r2.ok).toBe(true);
    expect(r2.idempotent).toBe(true);
    expect(s.earnedHeroes![0].xp).toBe(50);
    expect(xpPacksHeld(s, "field-notes")).toBe(1);
  });

  test("the gates refuse without consuming: unheld pack, stranger hero, topped-out hero", () => {
    const s = stateWithHero(0);
    expect(applyXpPack(s, "field-notes", "azazel-3", "apply-none", NOW).ok).toBe(false);
    s.storeOffers!.xpPacks["field-notes"] = 1;
    const stranger = applyXpPack(s, "field-notes", "gadreel", "apply-stranger", NOW);
    expect(stranger.ok).toBe(false);
    expect(stranger.error?.includes("earned by deeds")).toBe(true);
    expect(xpPacksHeld(s, "field-notes")).toBe(1);

    const topped = stateWithHero(HERO_XP_ROAD_TOTAL);
    topped.storeOffers!.xpPacks["field-notes"] = 1;
    const r = applyXpPack(topped, "field-notes", "azazel-3", "apply-top", NOW);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("top of the road")).toBe(true);
    expect(xpPacksHeld(topped, "field-notes")).toBe(1);
    expect(topped.earnedHeroes![0].xp).toBe(HERO_XP_ROAD_TOTAL);
  });

  test("a partial climb past the top still lands in full — the level caps, the record keeps the truth", () => {
    const s = stateWithHero(HERO_XP_ROAD_TOTAL - 100);
    s.storeOffers!.xpPacks["a-life-at-war"] = 1;
    const r = applyXpPack(s, "a-life-at-war", "azazel-3", "apply-over", NOW);
    expect(r.ok).toBe(true);
    expect(r.receipt!.levelAfter).toBe(HERO_XP_CONFIG.maxLevel);
    expect(heroLevel(s.earnedHeroes![0])).toBe(HERO_XP_CONFIG.maxLevel);
  });

  test("the anchor scenario end to end: one fresh hero, bought straight to the top for $500 of packs", () => {
    const s = stateWithHero(0);
    // Ten A Life at War = the whole road = $500 of denominations.
    for (let i = 0; i < 10; i++) {
      expect(purchaseXpPack(s, "a-life-at-war", `road-buy-${i}`, NOW).ok).toBe(true);
      expect(applyXpPack(s, "a-life-at-war", "azazel-3", `road-apply-${i}`, NOW).ok).toBe(true);
    }
    const hero = s.earnedHeroes![0];
    expect(hero.xp).toBe(HERO_XP_ROAD_TOTAL);
    expect(heroLevel(hero)).toBe(HERO_XP_CONFIG.maxLevel);
    expect(hero.unspentPoints).toBe(HERO_XP_CONFIG.maxLevel - 1);
    expect(s.currency.votives).toBe(100000 - 10 * 10000);
  });
});

describe("the seam itself", () => {
  test("grantPackExperienceToHero is the pure door: full grant, level-ups, no cap state needed", () => {
    const unit = newHeroUnit(HERO_BY_ID["azazel-3"], "hero_first_breach", NOW);
    const r = grantPackExperienceToHero(unit, 450);
    expect(r).toEqual({ granted: 450, leveled: true, levelBefore: 1, levelAfter: 3 });
    expect(unit.xp).toBe(450);
    expect(unit.dayXp).toBe(0);
    expect(grantPackExperienceToHero(unit, 0).granted).toBe(0);
  });

  test("MERGE COMPOSITION (2026-10-22): pack XP and escort seasoning share one record without touching each other", () => {
    const unit = newHeroUnit(HERO_BY_ID["azazel-3"], "hero_first_breach", NOW);
    unit.escortXp = 130;
    unit.escortLines = { battle: 80, exploration: 50 };
    const r = grantPackExperienceToHero(unit, 100);
    expect(r.granted).toBe(100);
    expect(unit.xp).toBe(100);
    // The escort track is a separate, locked-in field on the same record:
    // a pack application neither feeds it nor erases it.
    expect(unit.escortXp).toBe(130);
    expect(unit.escortLines).toEqual({ battle: 80, exploration: 50 });
  });
});
