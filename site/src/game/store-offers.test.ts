// Tests for the store offers (game/store-offers.ts) — owner direction
// 2026-10-12: daily specials + war bundles + the extraction deal.
// The locked rules, asserted:
//   1. Rotation is a pure function of the UTC day: same day → same three
//      specials (for every player), exactly 3, no duplicates, all from the
//      pool; across a month of days the whole pool surfaces.
//   2. Rotation turns at the UTC dawn (msUntilNextUtcDay).
//   3. Purchases spend Votives through the ledger and grant contents; a
//      retried event can never double-spend or double-grant.
//   4. A daily special is claimable once per player per day — and only
//      while it is on today's board (server clock rules).
//   5. War bundles are repeatable and priced below their standalone sum;
//      the daily featured price undercuts the shelf price.
//   6. The extraction deal: passes/expedites are held counts; the recovery
//      consume hooks burn exactly one, idempotently, and refuse at zero.
//   7. Doctrine: no catalog entry grants a person — grants are goods only,
//      and the fairness assert passes over the whole catalog.
// Run: bun test site/src/game/store-offers.test.ts
import { describe, expect, test } from "bun:test";
import { CRAFT, newGame } from "./engine";
import { grantCurrency, utcDayKey } from "./monetization";
import {
  DAILY_SPECIAL_POOL,
  DAILY_SPECIALS_PER_DAY,
  EXTRACTION_CONTRACT,
  EXTRACTION_DEAL_HELD_NOTE,
  EXTRACTION_DEAL_ON_SALE,
  FEATURED_ELIGIBLE,
  RECOVERY_EXPEDITE,
  RESOURCE_EARN_VOTIVES,
  RESOURCE_UNIT_VOTIVES,
  TURRET_PACKS_ON_SALE,
  WAR_BUNDLES,
  WAR_BUNDLE_BY_ID,
  assertStoreOffersFair,
  bundleSeparateVotives,
  consumeExtractionPass,
  consumeRecoveryExpedite,
  dailySpecials,
  dailySpecialsForDay,
  ensureStoreOffers,
  extractionPassesHeld,
  featuredPriceFor,
  grantsEarnVotives,
  grantsSeparateVotives,
  msUntilNextUtcDay,
  purchaseDailySpecial,
  purchaseExtractionPass,
  purchaseRecoveryExpedite,
  purchaseWarBundle,
  recoveryExpeditesHeld,
} from "./store-offers";
import type { GameState } from "./types";

const DAY = 24 * 60 * 60 * 1000;
// A fixed Monday noon UTC — deterministic "now" for purchase tests.
const NOW = Date.UTC(2026, 9, 12, 12, 0, 0);

function richState(votives = 100000): GameState {
  const s = newGame("StoreTester", "draconians", NOW);
  grantCurrency(s, "votives", votives, "test-seed", "test seed", NOW, "grant");
  return s;
}

describe("daily rotation determinism", () => {
  test("same day key → identical specials, twice computed", () => {
    const a = dailySpecialsForDay("2026-10-12");
    const b = dailySpecialsForDay("2026-10-12");
    expect(a.map((o) => o.specialId)).toEqual(b.map((o) => o.specialId));
    expect(a.map((o) => o.priceVotives)).toEqual(b.map((o) => o.priceVotives));
  });

  test("exactly the daily count, no duplicates, all from the pool", () => {
    const poolIds = new Set(DAILY_SPECIAL_POOL.map((d) => d.id));
    for (let i = 0; i < 14; i++) {
      const dayKey = utcDayKey(Date.UTC(2026, 9, 1) + i * DAY);
      const offers = dailySpecialsForDay(dayKey);
      expect(offers.length).toBe(DAILY_SPECIALS_PER_DAY);
      expect(new Set(offers.map((o) => o.specialId)).size).toBe(DAILY_SPECIALS_PER_DAY);
      for (const o of offers) expect(poolIds.has(o.specialId)).toBe(true);
    }
  });

  test("the board actually turns across days and covers the pool in a month", () => {
    const seen = new Set<string>();
    const boards = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const dayKey = utcDayKey(Date.UTC(2026, 9, 1) + i * DAY);
      const offers = dailySpecialsForDay(dayKey);
      boards.add(offers.map((o) => o.specialId).join(","));
      for (const o of offers) seen.add(o.specialId);
    }
    expect(boards.size).toBeGreaterThan(10); // not the same board every day
    expect(seen.size).toBe(DAILY_SPECIAL_POOL.length); // everything surfaces
  });

  test("every offer is a real discount (price below standalone sum)", () => {
    for (let i = 0; i < 30; i++) {
      const dayKey = utcDayKey(Date.UTC(2026, 9, 1) + i * DAY);
      for (const o of dailySpecialsForDay(dayKey)) {
        expect(o.priceVotives).toBeGreaterThan(0);
        expect(o.priceVotives).toBeLessThan(o.separateVotives);
        expect(o.separateVotives).toBe(grantsSeparateVotives(o.grants));
      }
    }
  });

  test("msUntilNextUtcDay lands on the next UTC midnight", () => {
    const noon = Date.UTC(2026, 9, 12, 12, 0, 0);
    expect(msUntilNextUtcDay(noon)).toBe(12 * 60 * 60 * 1000);
    const justAfterMidnight = Date.UTC(2026, 9, 12, 0, 0, 1);
    expect(msUntilNextUtcDay(justAfterMidnight)).toBe(DAY - 1000);
    const { msLeft } = dailySpecials(noon);
    expect(msLeft).toBe(msUntilNextUtcDay(noon));
  });
});

describe("war bundles", () => {
  test("three tiers, each priced below its standalone sum, special below shelf", () => {
    expect(WAR_BUNDLES.map((b) => b.tier)).toEqual(["skirmish", "raid", "war"]);
    for (const b of WAR_BUNDLES) {
      const separate = bundleSeparateVotives(b);
      expect(b.priceVotives).toBeLessThan(separate);
      expect(b.specialPriceVotives).toBeLessThan(b.priceVotives);
    }
  });

  test("purchase spends Votives and lands every content line in stores", () => {
    const s = richState();
    const before = s.currency.votives;
    const bundle = WAR_BUNDLE_BY_ID["skirmish-crate"];
    const suppliesBefore = s.resources.supplies;
    const res = purchaseWarBundle(s, "skirmish-crate", "evt-bundle-1", NOW);
    expect(res.ok).toBe(true);
    expect(s.currency.votives).toBe(before - bundle.priceVotives);
    expect(s.resources.supplies).toBe(suppliesBefore + 120);
    expect(s.resources.gas > 23).toBe(true);
  });

  test("a retried purchase event never double-spends or double-grants", () => {
    const s = richState();
    const first = purchaseWarBundle(s, "raid-crate", "evt-bundle-retry", NOW);
    const vAfter = s.currency.votives;
    const suppliesAfter = s.resources.supplies;
    const second = purchaseWarBundle(s, "raid-crate", "evt-bundle-retry", NOW);
    expect(first.ok && second.ok).toBe(true);
    expect(second.idempotent).toBe(true);
    expect(s.currency.votives).toBe(vAfter);
    expect(s.resources.supplies).toBe(suppliesAfter);
  });

  test("bundles are repeatable under fresh events", () => {
    const s = richState();
    expect(purchaseWarBundle(s, "skirmish-crate", "evt-r1", NOW).ok).toBe(true);
    expect(purchaseWarBundle(s, "skirmish-crate", "evt-r2", NOW).ok).toBe(true);
  });

  test("insufficient Votives refuses and grants nothing", () => {
    const s = richState(10);
    const suppliesBefore = s.resources.supplies;
    const res = purchaseWarBundle(s, "war-crate", "evt-poor", NOW);
    expect(res.ok).toBe(false);
    expect(s.resources.supplies).toBe(suppliesBefore);
    expect(s.currency.votives).toBe(10);
  });

  test("unknown bundle refuses", () => {
    const s = richState();
    expect(purchaseWarBundle(s, "nope-crate", "evt-x", NOW).ok).toBe(false);
  });
});

describe("daily special purchases", () => {
  test("claiming an on-board special spends its price and grants contents", () => {
    const s = richState();
    const { offers } = dailySpecials(NOW);
    const offer = offers[0];
    const before = s.currency.votives;
    const suppliesBefore = s.resources.supplies;
    const grantSupplies = offer.grants
      .filter((g) => g.kind === "resource" && g.key === "supplies")
      .reduce((n, g) => n + (g.kind === "resource" ? g.amount : 0), 0);
    const res = purchaseDailySpecial(s, offer.specialId, "evt-special-1", NOW);
    expect(res.ok).toBe(true);
    expect(s.currency.votives).toBe(before - offer.priceVotives);
    expect(s.resources.supplies).toBe(suppliesBefore + grantSupplies);
    expect(s.storeOffers?.dailyBuys[utcDayKey(NOW)]?.includes(offer.specialId)).toBe(true);
  });

  test("once per day: a second claim under a fresh event is refused", () => {
    const s = richState();
    const { offers } = dailySpecials(NOW);
    const offer = offers[0];
    expect(purchaseDailySpecial(s, offer.specialId, "evt-s1", NOW).ok).toBe(true);
    const again = purchaseDailySpecial(s, offer.specialId, "evt-s2", NOW);
    expect(again.ok).toBe(false);
  });

  test("a retry of the same claim event is idempotent, not a refusal", () => {
    const s = richState();
    const { offers } = dailySpecials(NOW);
    const offer = offers[1];
    expect(purchaseDailySpecial(s, offer.specialId, "evt-same", NOW).ok).toBe(true);
    const retry = purchaseDailySpecial(s, offer.specialId, "evt-same", NOW);
    expect(retry.ok).toBe(true);
    expect(retry.idempotent).toBe(true);
  });

  test("an off-board special cannot be bought", () => {
    const s = richState();
    const onBoard = new Set(dailySpecials(NOW).offers.map((o) => o.specialId));
    const offBoard = DAILY_SPECIAL_POOL.find((d) => !onBoard.has(d.id));
    expect(offBoard != null).toBe(true);
    const res = purchaseDailySpecial(s, offBoard!.id, "evt-off", NOW);
    expect(res.ok).toBe(false);
  });

  test("tomorrow the same special may be claimed again (if it is on the board)", () => {
    const s = richState();
    const today = dailySpecials(NOW).offers[0];
    expect(purchaseDailySpecial(s, today.specialId, "evt-day1", NOW).ok).toBe(true);
    // Find a later day whose board carries the same special, claim it there.
    let claimed = false;
    for (let i = 1; i < 30 && !claimed; i++) {
      const t = NOW + i * DAY;
      if (dailySpecials(t).offers.some((o) => o.specialId === today.specialId)) {
        expect(purchaseDailySpecial(s, today.specialId, `evt-day${i}`, t).ok).toBe(true);
        claimed = true;
      }
    }
    expect(claimed).toBe(true);
  });
});

describe("the extraction deal", () => {
  // STORE PASS 2026-11-22 (rulings §9): the deal is HELD FROM SALE —
  // the recovery system it serves is not built yet. Buying refuses,
  // plainly, with nothing spent and nothing held. The stored prices
  // stand struck for the day recovery lands.
  test("buying is refused while the deal is held — no spend, no count", () => {
    expect(EXTRACTION_DEAL_ON_SALE).toBe(false);
    const s = richState();
    const before = s.currency.votives;
    const pass = purchaseExtractionPass(s, "evt-pass-1", NOW);
    const exp = purchaseRecoveryExpedite(s, "evt-exp-1", NOW);
    expect(pass.ok).toBe(false);
    expect(exp.ok).toBe(false);
    expect(pass.error).toBe(EXTRACTION_DEAL_HELD_NOTE);
    expect(exp.error).toBe(EXTRACTION_DEAL_HELD_NOTE);
    expect(extractionPassesHeld(s)).toBe(0);
    expect(recoveryExpeditesHeld(s)).toBe(0);
    expect(s.currency.votives).toBe(before);
  });

  test("the stored prices are struck for the day recovery lands", () => {
    expect(EXTRACTION_CONTRACT.priceVotives).toBe(450);
    // 24 h of time at the anchor (1,440 V) × the peg = 2,160 V.
    expect(RECOVERY_EXPEDITE.priceVotives).toBe(2160);
  });

  test("consume hooks burn exactly one, idempotently, and refuse at zero", () => {
    const s = richState();
    expect(consumeExtractionPass(s, "evt-use-0", NOW).ok).toBe(false); // none held
    // Counts are seeded directly: the sale door is held (above), and
    // the hooks serve counts a player already holds.
    ensureStoreOffers(s).extractionPasses = 1;
    expect(consumeExtractionPass(s, "evt-use-1", NOW).ok).toBe(true);
    expect(extractionPassesHeld(s)).toBe(0);
    const retry = consumeExtractionPass(s, "evt-use-1", NOW);
    expect(retry.ok).toBe(true);
    expect(retry.idempotent).toBe(true);
    expect(consumeExtractionPass(s, "evt-use-2", NOW).ok).toBe(false); // spent

    ensureStoreOffers(s).expediteCredits = 1;
    expect(consumeRecoveryExpedite(s, "evt-use-e1", NOW).ok).toBe(true);
    expect(recoveryExpeditesHeld(s)).toBe(0);
    expect(consumeRecoveryExpedite(s, "evt-use-e2", NOW).ok).toBe(false);
  });

  test("ensureStoreOffers migrates a bare state without wiping counts", () => {
    const bare = newGame("Bare", "grays", NOW);
    delete bare.storeOffers;
    const fresh = ensureStoreOffers(bare);
    expect(fresh).toEqual({ extractionPasses: 0, expediteCredits: 0, dailyBuys: {}, xpPacks: {} });
    fresh.extractionPasses = 3;
    expect(ensureStoreOffers(bare).extractionPasses).toBe(3);
  });
});

describe("doctrine + fairness", () => {
  test("the catalog fairness assert passes", () => {
    let threw = false;
    try {
      assertStoreOffersFair();
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
  });

  test("no grant anywhere in the catalog is a person or a non-goods kind", () => {
    // The grant vocabulary is goods-only by construction; assert it stays so:
    // every grant in bundles and goods specials is a resource line (the one
    // kind that can only ever be stores/fuel/kits).
    for (const b of WAR_BUNDLES) {
      for (const g of b.grants) expect(g.kind).toBe("resource");
    }
    for (const def of DAILY_SPECIAL_POOL) {
      if (def.kind === "goods") for (const g of def.grants) expect(g.kind).toBe("resource");
    }
  });

  test("the word for a person for sale appears nowhere in catalog copy", () => {
    const copy = [
      ...WAR_BUNDLES.map((b) => `${b.name} ${b.blurb}`),
      EXTRACTION_CONTRACT.name + EXTRACTION_CONTRACT.blurb,
      RECOVERY_EXPEDITE.name + RECOVERY_EXPEDITE.blurb,
    ].join(" ").toLowerCase();
    expect(/\bhero(es)?\b/.test(copy)).toBe(false);
    expect(/\bleader(s)? for sale\b/.test(copy)).toBe(false);
  });
});

// ----------------------------------------------------------------------
// THE STORE EXPANSION (owner order 2026-10-27) — turret packs, medpacks,
// the Field Surgeon Kit. The locked rules, asserted:
//   8. One shelf row per turret kind; each price IS its derivation from
//      the pack's Armory build cost (supplies at the store's rate,
//      warplate/plasma at the STRUCK EMBER BRIDGE — rulings §8, graded
//      2026-11-25), unlock level read from the Defense Systems contract.
//   9. A turret-pack purchase spends Votives and lands the pack in the
//      Armory's own inventory (state.turretPacks.packs) — idempotently.
//  10. The medpack's store id is the canonical "medpack"; its price is
//      its Workshop craft cost at the store's supplies rate × THE PEG
//      (60 V since the store pass, 2026-11-22); a bought pack is a
//      usable pack (medpacks.ts spends it).
//  11. The Field Surgeon Kit carries 1 standard medpack + 1 Strong
//      Medpack + 1 Supply Turret pack (contents restated in strengths —
//      owner's two-strength amendment, 2026-10-27), priced below the
//      parts and never deeper than half — and HELD FROM SALE on the
//      owner's word (first while the turret packs were held, store pass
//      2026-11-22; kept held until designed when the packs went on
//      sale, 2026-11-25).
//  12. The Strong Medpack (50% hero heal) costs exactly twice the
//      standard (25%) pack everywhere — the store row is 120 V against
//      the standard's 60 V, computed from its own 40-supply craft cost
//      at the peg; a bought strong pack lands in state.medpacksStrong.
//  13. THE PEG + THE FLOOR (store pass 2026-11-22, rulings §4/§5): the
//      unit table IS the craft table (earn = CRAFT × 2 V, shelf =
//      CRAFT × 3 V); every derived price — bundle, daily special,
//      featured — is at or above its contents' earn cost.
//  14. THE HOLDS (store pass 2026-11-22; turret hold LIFTED by the
//      bridge strike 2026-11-25): the extraction deal and the Field
//      Surgeon Kit refuse purchase, turret packs sell, and no held
//      kind stands in the featured rotation.
// ----------------------------------------------------------------------
import {
  FIELD_KIT,
  FIELD_KIT_HELD_NOTE,
  FIELD_KIT_ON_SALE,
  MEDPACK_STORE_ITEM,
  MEDPACK_STRONG_STORE_ITEM,
  STORE_PEG,
  DEEP_RUN_EMBERS_BY_TIER,
  DEEP_RUN_WARPLATE_BY_TIER,
  EMBER_SUPPLIES_VALUE,
  PLASMA_EMBERS,
  TURRET_PACK_EARN_RATES,
  TURRET_PACK_STORE_ITEMS,
  TURRET_PACK_STORE_BY_ID,
  TURRET_PACK_VOTIVE_RATES,
  WARPLATE_EMBERS,
  fieldKitSeparateVotives,
  purchaseFieldKit,
  purchaseMedpack,
  purchaseMedpackStrong,
  purchaseTurretPack,
  turretPackEarnVotives,
  turretPackStorePriceVotives,
  turretPacksHeld,
} from "./store-offers";
import { ARMORY_CONFIG } from "./armory";
import { FORGE_CONFIG } from "./forge";
import { TURRET_PACK_KINDS, turretPackSpec } from "./turret-packs";
import { MEDPACK_CONFIG, medpackCount, useMedpack } from "./medpacks";

describe("store expansion — turret packs", () => {
  test("one shelf row per pack kind, ids are turret-pack-<kind>", () => {
    expect(TURRET_PACK_STORE_ITEMS.length).toBe(TURRET_PACK_KINDS.length);
    for (const kind of TURRET_PACK_KINDS) {
      expect(TURRET_PACK_STORE_BY_ID[`turret-pack-${kind}`]?.kind).toBe(kind);
    }
  });

  test("prices are the derivation, pinned at three points", () => {
    for (const item of TURRET_PACK_STORE_ITEMS) {
      const spec = turretPackSpec(item.kind);
      expect(spec).not.toBeNull();
      expect(item.priceVotives).toBe(turretPackStorePriceVotives(spec!.cost));
    }
    // The derivation prices the war materials at the STRUCK EMBER
    // BRIDGE (2026-11-25; see the bridge test below): shelf warplate
    // ≈ 11,203.32 V, shelf plasma 1,125 V, supplies 2 V.
    // chaingun: 40 × 2 = 80. plasma-lance: 30 × 11,203.32 + 10 × 1,125
    // = 347,350 (round5). trebuchet: 80 × 2 + 20 × 11,203.32 = 224,225.
    expect(TURRET_PACK_STORE_BY_ID["turret-pack-chaingun"].priceVotives).toBe(80);
    expect(TURRET_PACK_STORE_BY_ID["turret-pack-plasma-lance"].priceVotives).toBe(347350);
    expect(TURRET_PACK_STORE_BY_ID["turret-pack-trebuchet"].priceVotives).toBe(224225);
    // The Beam pack rides the same derivation (30 / 25 / 20 bill).
    expect(TURRET_PACK_STORE_BY_ID["turret-pack-beam-turret"].priceVotives).toBe(302645);
  });

  test("the ember bridge rates are the struck constants, pinned to the game's own tables", () => {
    // Plasma = the Lab's refine cost, read off ARMORY_CONFIG itself.
    expect(PLASMA_EMBERS).toBe(ARMORY_CONFIG.plasmaRefineEmbers);
    expect(PLASMA_EMBERS).toBe(25);
    // Warplate expectation per tier = FORGE_CONFIG's drop chance ×
    // the mean of its drop lot, tiers 1..3 — the 6/18/35% ladder.
    for (const t of [1, 2, 3] as const) {
      const [lo, hi] = FORGE_CONFIG.dropQtyByTier[t];
      expect(DEEP_RUN_WARPLATE_BY_TIER[t - 1]).toBeCloseTo(FORGE_CONFIG.dropChanceByTier[t] * ((lo + hi) / 2), 10);
    }
    expect(DEEP_RUN_EMBERS_BY_TIER).toEqual([75, 90, 135]);
    expect(EMBER_SUPPLIES_VALUE).toBe(15);
    // 100 embers a run over 0.4017 plates a run ≈ 248.96 embers a plate.
    expect(WARPLATE_EMBERS).toBeCloseTo(248.96, 2);
    // Earn at the supplies rate; shelf at earn × THE PEG.
    expect(TURRET_PACK_EARN_RATES.supplies).toBe(2);
    expect(TURRET_PACK_EARN_RATES.plasma).toBe(750);
    expect(TURRET_PACK_EARN_RATES.warplate).toBeCloseTo(7468.88, 2);
    expect(TURRET_PACK_VOTIVE_RATES.plasma).toBe(1125);
    expect(TURRET_PACK_VOTIVE_RATES.warplate).toBeCloseTo(TURRET_PACK_EARN_RATES.warplate * STORE_PEG, 6);
    // Earn of a whole bill: the Supply Turret (50 supplies, 10 plates).
    const spec = turretPackSpec("supply-turret");
    expect(turretPackEarnVotives(spec!.cost)).toBeCloseTo(74788.8, 1);
  });

  test("unlock levels ride the Defense Systems contract", () => {
    expect(TURRET_PACK_STORE_BY_ID["turret-pack-chaingun"].unlockLevel).toBe(1);
    expect(TURRET_PACK_STORE_BY_ID["turret-pack-supply-turret"].unlockLevel).toBe(2);
    expect(TURRET_PACK_STORE_BY_ID["turret-pack-trebuchet"].unlockLevel).toBe(5);
  });

  test("the packs are ON SALE — a purchase spends the derived price and lands the pack", () => {
    // STRUCK 2026-11-25 (rulings §8): the owner graded the ember
    // bridge and ordered the turrets on sale. (The 2026-11-22 hold
    // this test used to pin is history — see the bridge test above.)
    expect(TURRET_PACKS_ON_SALE).toBe(true);
    const s = richState();
    const before = s.currency.votives;
    const r = purchaseTurretPack(s, "turret-pack-chaingun", "evt-tp-1", NOW);
    expect(r.ok).toBe(true);
    expect(s.currency.votives).toBe(before - 80);
    expect(turretPacksHeld(s, "chaingun")).toBe(1);
    // Idempotent: a retried event never spends or grants twice.
    const retry = purchaseTurretPack(s, "turret-pack-chaingun", "evt-tp-1", NOW);
    expect(retry.ok).toBe(true);
    expect(retry.idempotent).toBe(true);
    expect(s.currency.votives).toBe(before - 80);
    expect(turretPacksHeld(s, "chaingun")).toBe(1);
  });

  test("a war-material pack sells at its bridge price, to the digit", () => {
    const s = richState(200000);
    const before = s.currency.votives;
    const r = purchaseTurretPack(s, "turret-pack-supply-turret", "evt-tp-4", NOW);
    expect(r.ok).toBe(true);
    expect(s.currency.votives).toBe(before - 112135);
    expect(turretPacksHeld(s, "supply-turret")).toBe(1);
  });

  test("an unknown pack and an empty wallet are both refused, nothing granted", () => {
    const s = richState();
    expect(purchaseTurretPack(s, "turret-pack-nope", "evt-tp-2", NOW).ok).toBe(false);
    const broke = richState(10);
    const r = purchaseTurretPack(broke, "turret-pack-chaingun", "evt-tp-3", NOW);
    expect(r.ok).toBe(false);
    expect(turretPacksHeld(broke, "chaingun")).toBe(0);
  });
});

describe("store expansion — medpacks + the field kit", () => {
  test("the medpack's price is its craft cost at the store's supplies rate × the peg", () => {
    expect(MEDPACK_STORE_ITEM.id).toBe("medpack");
    expect(MEDPACK_STORE_ITEM.priceVotives).toBe(MEDPACK_CONFIG.craftSupplies * RESOURCE_UNIT_VOTIVES.supplies * STORE_PEG);
    expect(MEDPACK_STORE_ITEM.priceVotives).toBe(60);
  });

  test("a bought medpack lands in the one stack medpacks.ts spends", () => {
    const s = richState();
    expect(purchaseMedpack(s, "evt-mp-1", NOW).ok).toBe(true);
    expect(medpackCount(s)).toBe(1);
    // medpacks.ts reads the same holding: with nobody wounded it refuses
    // and the pack is NOT consumed — the store bought into the real stack,
    // not a store-side shadow count.
    const used = useMedpack(s);
    expect(used.ok).toBe(false);
    expect(medpackCount(s)).toBe(1);
  });

  test("the field kit's price is honest, and its purchase is refused while held", () => {
    // Parts at the current shelf: medpack 60 + strong 120 + the Supply
    // Turret pack's derivation at the struck bridge (50 supplies × 2 +
    // 10 warplate × ≈11,203.32 = 112,135).
    const separate = fieldKitSeparateVotives();
    expect(separate).toBe(60 + 120 + 112135);
    expect(FIELD_KIT.priceVotives).toBeLessThan(separate);
    expect(FIELD_KIT.priceVotives >= separate * 0.5).toBe(true);
    // HELD on the owner's own word (2026-11-25): the turret packs went
    // on sale, and the kit STAYS held until it is designed — held like
    // the Extraction Contract, not by the turret hold.
    expect(FIELD_KIT_ON_SALE).toBe(false);
    const s = richState();
    const before = s.currency.votives;
    const r = purchaseFieldKit(s, "evt-fk-1", NOW);
    expect(r.ok).toBe(false);
    expect(r.error).toBe(FIELD_KIT_HELD_NOTE);
    expect(s.currency.votives).toBe(before);
    expect(medpackCount(s)).toBe(0);
    expect(medpackCount(s, "strong")).toBe(0);
    expect(turretPacksHeld(s, "supply-turret")).toBe(0);
  });

  test("the strong medpack costs exactly twice the standard and lands in its own stack", () => {
    expect(MEDPACK_STRONG_STORE_ITEM.id).toBe("medpack-strong");
    expect(MEDPACK_STRONG_STORE_ITEM.priceVotives).toBe(2 * MEDPACK_STORE_ITEM.priceVotives);
    expect(MEDPACK_STRONG_STORE_ITEM.priceVotives).toBe(120);
    const s = richState();
    const before = s.currency.votives;
    expect(purchaseMedpackStrong(s, "evt-mps-1", NOW).ok).toBe(true);
    expect(s.currency.votives).toBe(before - 120);
    expect(medpackCount(s, "strong")).toBe(1);
    expect(medpackCount(s)).toBe(0);
    const retry = purchaseMedpackStrong(s, "evt-mps-1", NOW);
    expect(retry.ok).toBe(true);
    expect(retry.idempotent).toBe(true);
    expect(medpackCount(s, "strong")).toBe(1);
  });
});

// ----------------------------------------------------------------------
// THE STORE PASS (owner rulings 2026-11-22) — THE PEG, THE FLOOR, THE
// HOLDS. The locked rules, asserted:
//  13. The unit table is the craft table wearing prices: for every
//      craftable good, earn = CRAFT supplies × 2 V and shelf = CRAFT
//      supplies × 3 V (earn × 1.5). The tie lives here because
//      store-offers.ts cannot import engine.ts (engine imports it).
//  14. No derived price anywhere — war bundle shelf or special, daily
//      special on any day's board, featured price — sits below the
//      earn cost of what it grants.
//  15. The extraction + field-kit holds are ON, the turret hold is OFF
//      (bridge struck 2026-11-25), and the featured rotation carries
//      no held kind.
// ----------------------------------------------------------------------
describe("the store pass — the peg, the floor, the holds", () => {
  const CRAFT_KEY: Record<string, keyof typeof CRAFT> = {
    gas: "gas",
    battery: "battery",
    medkit: "medkit",
    mechkit: "mechkit",
    armorkit: "armorkit",
    skmech: "skmech",
    hazmat: "hazmat",
    shots: "shots",
    alloys: "alloy",
  };

  test("the unit table IS the craft table (earn ×2 V, shelf ×3 V)", () => {
    for (const [key, craft] of Object.entries(CRAFT_KEY)) {
      const supplies = CRAFT[craft].supplies;
      expect(RESOURCE_EARN_VOTIVES[key as keyof typeof RESOURCE_EARN_VOTIVES]).toBe(supplies * 2);
      expect(RESOURCE_UNIT_VOTIVES[key as keyof typeof RESOURCE_UNIT_VOTIVES]).toBe(supplies * 3);
    }
    // Supplies are the numeraire: 2 V on both sides of the peg.
    expect(RESOURCE_EARN_VOTIVES.supplies).toBe(2);
    expect(RESOURCE_UNIT_VOTIVES.supplies).toBe(2);
    // The pegged shelf, spelled out (rulings §5).
    expect(RESOURCE_UNIT_VOTIVES.gas).toBe(12);
    expect(RESOURCE_UNIT_VOTIVES.battery).toBe(15);
    expect(RESOURCE_UNIT_VOTIVES.medkit).toBe(15);
    expect(RESOURCE_UNIT_VOTIVES.mechkit).toBe(18);
    expect(RESOURCE_UNIT_VOTIVES.armorkit).toBe(21);
    expect(RESOURCE_UNIT_VOTIVES.hazmat).toBe(24);
    expect(RESOURCE_UNIT_VOTIVES.shots).toBe(18);
    expect(RESOURCE_UNIT_VOTIVES.skmech).toBe(42);
    expect(RESOURCE_UNIT_VOTIVES.alloys).toBe(60);
  });

  test("no derived price sits below its contents' earn cost", () => {
    for (const b of WAR_BUNDLES) {
      const earn = grantsEarnVotives(b.grants);
      expect(b.priceVotives >= earn).toBe(true);
      expect(b.specialPriceVotives).toBe(earn); // specials land ON earn
    }
    for (let i = 0; i < 30; i++) {
      const dayKey = utcDayKey(Date.UTC(2026, 9, 1) + i * DAY);
      for (const o of dailySpecialsForDay(dayKey)) {
        expect(o.priceVotives >= grantsEarnVotives(o.grants)).toBe(true);
      }
    }
    for (const item of FEATURED_ELIGIBLE) {
      expect(featuredPriceFor(item.earnVotives)).toBe(item.earnVotives);
      expect(item.earnVotives < item.listPriceVotives).toBe(true);
    }
  });

  test("the turret hold is OFF, the other holds are on, and no held kind stands in the featured rotation", () => {
    // Turret packs: on sale since the bridge strike (2026-11-25).
    expect(TURRET_PACKS_ON_SALE).toBe(true);
    expect(EXTRACTION_DEAL_ON_SALE).toBe(false);
    expect(FIELD_KIT_ON_SALE).toBe(false);
    for (const item of FEATURED_ELIGIBLE) {
      expect(["extraction", "expedite", "fieldkit"]).not.toContain(item.kind);
    }
  });
});
