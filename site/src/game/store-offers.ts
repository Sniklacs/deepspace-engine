// ======================================================================
// STORE OFFERS — DAILY SPECIALS + WAR BUNDLES + THE EXTRACTION DEAL
// (owner direction, Hans, 2026-10-12).
// ======================================================================
//
// WHAT LIVES HERE. The store's selling systems beyond the Wave-1 catalog in
// monetization.ts:
//
//   1. DAILY SPECIALS — three offers a day, the SAME three for every player
//      on the world, rotating at the UTC dawn. The rotation is a pure
//      function of the UTC day key (a seeded hash of the date string), so
//      no server state decides it and every client agrees. Drawn from
//      DAILY_SPECIAL_POOL: featured war bundles at a deeper cut, plus
//      goods specials. Each special may be claimed ONCE per player per day.
//
//   2. WAR BUNDLES — crates of war goods (the craftable supplies / fuel /
//      gear-kit kinds a head-start pack may carry — the SAME grant
//      vocabulary, PackGrant) sold for Votives as their own store category.
//      A bundle's price sits below the standalone sum of its contents
//      (RESOURCE_UNIT_VOTIVES is the price list the discount is measured
//      against). Bundles are REPEATABLE purchases — they are consumable
//      goods, not one-time packs, so they never touch entitlements.packs.
//
//   3. THE EXTRACTION DEAL — two standing store items for the fallen-hero
//      recovery system (design/fallen-hero-recovery.md):
//        · EXTRACTION CONTRACT (450 Votives) — a hired extraction crew on
//          call. Held as a count in state.storeOffers.extractionPasses.
//        · RECOVERY EXPEDITE (2,160 Votives — the pegged 24-hour anchor
//          price, rulings 2026-11-22 §9) — contracted care that completes
//          a recovered leader's 24-hour recovery. Held as a count in
//          state.storeOffers.expediteCredits.
//      BOTH ARE HELD FROM SALE (2026-11-22): the recovery system they
//      serve is not built yet — see EXTRACTION_DEAL_ON_SALE.
//
//   5. THE STORE EXPANSION (owner order, Hans, 2026-10-27) — TURRET
//      PACKS, MEDPACKS and one FIELD KIT bundle join the shelf, sold for
//      Votives like everything in this module:
//        · TURRET PACKS — one standing item per turret kind, granting the
//          SAME pack the Armory builds (turret-packs.ts) into the SAME
//          inventory (`state.turretPacks.packs`). The store is a second
//          channel to the pack, never a second kind of pack: deployment
//          still runs through turret-packs.ts, on held ground, under the
//          Defense Systems unlock gate and the kind's standard clock.
//          Prices derive from the pack's own Armory build cost at this
//          module's unit rates (below) — and the packs are HELD FROM
//          SALE (2026-11-22) until the owner grades the war-material
//          ember bridge: see TURRET_PACKS_ON_SALE. THE BRIDGE WAS
//          STRUCK 2026-11-25 and the packs are ON SALE at the peg.
//        · MEDPACKS — the field healing consumable (medpacks.ts, ONE
//          canonical item id "medpack"), in the ruling's TWO STRENGTHS:
//          standard (25% of a hero's health, `state.medpacks`) and
//          strong (50%, `state.medpacksStrong`) at exactly twice the
//          price — the store price is the pack's own Workshop craft
//          cost (20 / 40 supplies) priced at the store's supplies
//          rate — computed from MEDPACK_STRENGTHS, never retyped.
//        · THE FIELD SURGEON KIT — the bundle: 1 standard medpack +
//          1 strong medpack + 1 Supply Turret pack at the War Bundles'
//          bundle rate (≈75% of the parts bought separately).
//
//   6. THE FEATURED SPECIAL (owner ruling, Hans, 2026-10-27) — ONE item
//      at a time knocked down HARD from its shelf price, storefront-top,
//      rotating on a weekly cycle (CADENCE IS PENCIL — owner grades).
//      The featured item is a pure function of the server clock: the same
//      item at the same price for every player on the world, all week.
//      The rotation walks the eligible shelf in a per-cycle seeded
//      shuffle, so no item repeats until the whole shelf has featured.
//      Eligible = the standing Votives stock of this module (turret
//      packs, the medpack, the Field Surgeon Kit, the war bundles, the
//      extraction deal) — Experience Packs are EXCLUDED on purpose:
//      their prices are pinned to the owner's $500-road anchor (§4) and
//      a rotating deep cut would break the anchor. Buying the special
//      grants through the SAME doors as a shelf purchase (stockpiling
//      is intended — the owner named it: buy the special cheap, hold it,
//      sell it at the Trading Post when the price is back up; deploy
//      gates never move). DISCOUNT RULE (owner ruling 2026-11-22,
//      replacing the old 40%-of-shelf pencil): the featured price is
//      the item's EARN cost — the deepest cut in the store, floored
//      there (see featuredPriceFor below). Items held from sale stand
//      OUT of the rotation while held. Real-money SKUs are never
//      featured — this module has no real-money path (see MONEY below),
//      so the draft discipline of the Xsolla shelf is untouched.
//
//   4. EXPERIENCE PACKS (owner ruling, Hans, 2026-10-22) — three standing
//      packs of bought seasoning for heroes the player has ALREADY EARNED.
//      The doctrine above does not bend: no pack grants, names or conjures
//      a person; a pack is applied BY HAND to one earned hero and lands as
//      experience on that hero's record through the one seam
//      (grantPackExperienceToHero below). The owner's pricing anchor,
//      verbatim in substance: a new player with one hero who wants that
//      hero at the top of the road, NOW, pays $500 for the whole climb.
//      So the road (HERO_XP_ROAD_TOTAL — the hero curve's L1→L10 total,
//      read from hero-xp, never re-derived) is $500 of packs end to end,
//      priced in Votives at the store's declared anchor rate
//      (MONETIZATION_CONFIG.votivesPerUsd — 200 Votives = $1 since the
//      owner's flat law of 2026-11-13; the denominations are dollars, so
//      the Votive prices swept with the anchor: 1000 / 2000 / 10000), in
//      the owner's denominations: $5 / $10 / $50 = 1% / 2% / 10% of the road.
//      Held as counts in state.storeOffers.xpPacks; a bought pack is a
//      paid good — it is never wiped, and experience it lands is locked
//      in (the escort-experience ruling: earned seasoning never washes
//      away). Bought experience is NOT the war ledger: it does not pass
//      through grantHeroXpTo's daily earned caps and touches neither
//      hero.dayXp nor the colony heroXpCaps ledger.
//
// DOCTRINE (owner, locked 2026-10-12): HEROES AND LEADERS ARE NEVER SOLD —
// "you can't buy legend." Heroes are earned via signature deeds or Oracle
// vouching. This catalog sells goods, bundles and contracts ONLY: the grant
// vocabulary (PackGrant) structurally cannot carry a person, and the
// war-reserve rule (battle-side §9/B4 — troops grow only from play) means no
// bundle grants troops either. The extraction contract sells a SERVICE — a
// crew for hire — never the fallen leader it flies to recover.
//
// WHERE RECOVERY CONSUMES THESE (the stub, stated exactly):
//   The fallen-hero recovery gameplay (the fall → 5-minute window → crew
//   launch → 24-hour recovery flow) is not built yet. When it lands, it
//   reads ownership through THIS module and nowhere else:
//     · At extraction launch, alongside the player's own garrison crew, the
//       contract option is offered iff extractionPassesHeld(state) > 0;
//       launching on the contract calls
//       consumeExtractionPass(state, eventId, now) — one pass per launch.
//     · While a recovered leader's 24-hour recovery timer runs, the
//       expedite action is offered iff recoveryExpeditesHeld(state) > 0;
//       applying it calls consumeRecoveryExpedite(state, eventId, now) and
//       completes the recovery.
//   Both consume functions are idempotent by eventId, so a retried recovery
//   action can never burn two passes.
//
// MONEY. Everything here is priced in VOTIVES the player already holds and
// flows through monetization.ts's ledger (spendCurrency / grantCurrency) —
// the same seam purchaseWithVotives uses. No real-money path exists in this
// module; if Hans later wants a bundle on the Xsolla shelf, it gets a USD
// row + an applyExternalPurchase branch then, not a second grant path now.
//
// FAIRNESS. assertStoreOffersFair() below runs the same guardrails as
// monetization.assertCatalogFair(): the shared forbidden-vocabulary
// tripwire (catalogForbiddenHit), craftable-resource grants only, bounded
// amounts, honest discounts (a "special" must actually be cheaper).
// ======================================================================

import type { GameState } from "./types";
import {
  ensureMonetization,
  grantCurrency,
  spendCurrency,
  grantEntitlement,
  utcDayKey,
  catalogForbiddenHit,
  MONETIZATION_CONFIG,
  COSMETIC_BY_ID,
  type PackGrant,
  type PackResourceKey,
} from "./monetization";
import {
  applyHeroLevelUps,
  heroLevel,
  heroXpForLevel,
  HERO_XP_CONFIG,
  type HeroUnit,
} from "./hero-xp";
import {
  TURRET_PACK_KINDS,
  emptyTurretPackState,
  turretPackSpec,
  type TurretPackCost,
} from "./turret-packs";
import { unlockLevelForKind } from "./defense-systems";
import { MEDPACK_CONFIG, MEDPACK_STRENGTHS, medpackCount } from "./medpacks";

// ----------------------------------------------------------------------
// STATE
// ----------------------------------------------------------------------

export interface StoreOffersState {
  /** Extraction Contracts held (the extraction deal — see header). */
  extractionPasses: number;
  /** Recovery Expedites held. */
  expediteCredits: number;
  /** UTC day key -> daily-special ids claimed that day (once per day each). */
  dailyBuys: Record<string, string[]>;
  /** Experience Packs held, by pack id (owner 2026-10-22 — see header §4).
   *  Paid goods: a held pack is never wiped; it leaves this count only by
   *  being applied to an earned hero. */
  xpPacks: Record<string, number>;
}

export function freshStoreOffers(): StoreOffersState {
  return { extractionPasses: 0, expediteCredits: 0, dailyBuys: {}, xpPacks: {} };
}

/** Idempotent migration: pre-offers saves get an empty offers block. */
export function ensureStoreOffers(state: GameState): StoreOffersState {
  if (!state.storeOffers || typeof state.storeOffers !== "object") {
    state.storeOffers = freshStoreOffers();
  }
  const s = state.storeOffers;
  if (typeof s.extractionPasses !== "number" || !(s.extractionPasses >= 0)) s.extractionPasses = 0;
  if (typeof s.expediteCredits !== "number" || !(s.expediteCredits >= 0)) s.expediteCredits = 0;
  if (!s.dailyBuys || typeof s.dailyBuys !== "object") s.dailyBuys = {};
  if (!s.xpPacks || typeof s.xpPacks !== "object") s.xpPacks = {};
  for (const k of Object.keys(s.xpPacks)) {
    if (typeof s.xpPacks[k] !== "number" || !(s.xpPacks[k] >= 0)) s.xpPacks[k] = 0;
  }
  return s;
}

/** Colony Chronicle append (mirrors monetization's private log helper). */
function logLine(state: GameState, msg: string) {
  if (!Array.isArray(state.log)) state.log = [];
  state.log.unshift(msg);
  state.log = state.log.slice(0, 60);
}

// ----------------------------------------------------------------------
// STANDALONE PRICES — what one unit of each craftable good costs alone.
// Bundle/special discounts are measured against these, never invented.
// ----------------------------------------------------------------------

/** THE PEG (owner ruling, Hans, 2026-11-22 — economy-rulings §4/§5):
 *  every store price is the good's EARN cost × 1.5, and no derived price
 *  (bundle, special, featured) may ever fall below earn cost. Earn cost
 *  is the Workshop craft cost (game/engine.ts CRAFT, in supplies) priced
 *  at the store's supplies rate — supplies are the numeraire at 2 V. */
export const STORE_PEG = 1.5;
export const SUPPLIES_VOTIVE_RATE = 2;

/** EARN cost per unit, in Votives: CRAFT supplies × the supplies rate.
 *  (medkit 5→10 · mechkit 6→12 · armorkit 7→14 · skmech 14→28 ·
 *  gas 4→8 · battery 5→10 · hazmat 8→16 · shots 6→12 · alloy 20→40.)
 *  ALLOYS: the 40 V counts the 20-supplies component ONLY — the alloy's
 *  5 unique race materials carry no Votive price (war materials are
 *  earn-only, rulings §6), so an alloy's true earn cost is HIGHER than
 *  this table says and every floor computed from it is conservative. */
export const RESOURCE_EARN_VOTIVES: Record<PackResourceKey, number> = {
  supplies: 2,
  gas: 8,
  battery: 10,
  medkit: 10,
  mechkit: 12,
  armorkit: 14,
  skmech: 28,
  hazmat: 16,
  shots: 12,
  alloys: 40,
};

/** SHELF price per unit, in Votives: earn × THE PEG — gas 12 · battery
 *  15 · medkit 15 · mechkit 18 · armorkit 21 · hazmat 24 · shots 18 ·
 *  skmech 42 · alloys 60 (supplies component only, as above). Supplies
 *  stay 2 V: they are the numeraire the peg is measured in, not a
 *  crafted good marked up against itself. The CRAFT tie (shelf = craft
 *  supplies × 3, earn = craft supplies × 2) is asserted in
 *  store-offers.test.ts — this module cannot import engine.ts (engine
 *  imports THIS module), so the table is literal here and pinned there. */
export const RESOURCE_UNIT_VOTIVES: Record<PackResourceKey, number> = {
  supplies: 2,
  gas: 12,
  battery: 15,
  medkit: 15,
  mechkit: 18,
  armorkit: 21,
  skmech: 42,
  hazmat: 24,
  shots: 18,
  alloys: 60,
};

/** The buy-separately total of a grant list, in Votives. Currency grants
 *  count at face value; cosmetic grants at their catalog price. */
export function grantsSeparateVotives(grants: PackGrant[]): number {
  let total = 0;
  for (const g of grants) {
    if (g.kind === "resource") total += RESOURCE_UNIT_VOTIVES[g.key] * g.amount;
    else if (g.kind === "currency") total += g.amount;
    else if (g.kind === "cosmetic") total += COSMETIC_BY_ID[g.itemId]?.priceVotives ?? 0;
    // vehicles carry no standalone Votive price — they are not sold by unit.
  }
  return total;
}

/** The EARN total of a grant list, in Votives — the floor every derived
 *  price is checked against (rulings §4). Currency counts at face;
 *  cosmetics at their catalog price (appearance has no earn path, so
 *  the catalog price is its only value measure); vehicles carry no
 *  price, as in grantsSeparateVotives. */
export function grantsEarnVotives(grants: PackGrant[]): number {
  let total = 0;
  for (const g of grants) {
    if (g.kind === "resource") total += RESOURCE_EARN_VOTIVES[g.key] * g.amount;
    else if (g.kind === "currency") total += g.amount;
    else if (g.kind === "cosmetic") total += COSMETIC_BY_ID[g.itemId]?.priceVotives ?? 0;
  }
  return total;
}

/** Round to the nearest 5 Votives (the shelf's price granularity). */
function roundTo5(v: number): number {
  return Math.round(v / 5) * 5;
}

/** THE BUNDLE PRICE (rulings §4): 75% of the contents' pegged separate
 *  sum — the standing bundle depth — FLOORED so it can never land below
 *  the contents' earn cost: where the 75% depth would cut through the
 *  floor (supplies-heavy crates, whose numeraire contents carry no
 *  markup to discount), the price rests at the rulings' own bundle
 *  landing, earn × 1.125 (+12.5% over earn). */
export function bundlePriceVotives(grants: PackGrant[]): number {
  const separate = grantsSeparateVotives(grants);
  const earn = grantsEarnVotives(grants);
  const at75 = roundTo5(separate * 0.75);
  return at75 > earn ? at75 : roundTo5(earn * 1.125);
}

/** THE SPECIAL PRICE (rulings §4): a special may not price below EARN —
 *  the special lands exactly ON the earn cost of its contents. (For
 *  goods-only contents that is the 2/3-of-shelf cap: ⅔ × 1.5 × earn.) */
export function specialPriceVotives(grants: PackGrant[]): number {
  return grantsEarnVotives(grants);
}

// ----------------------------------------------------------------------
// WAR BUNDLES — three tiers of war goods at a bundle price.
// ----------------------------------------------------------------------

export interface WarBundleDef {
  id: string;
  tier: "skirmish" | "raid" | "war";
  name: string;
  blurb: string;
  /** a plain comparison to play, in the packs' style */
  playEquivalent: string;
  grants: PackGrant[];
  /** the shelf price (Votives) — below the contents' standalone sum,
   *  and IS bundlePriceVotives(grants): derived, pinned in the assert */
  priceVotives: number;
  /** the deeper price when this bundle is a featured daily special —
   *  IS specialPriceVotives(grants): the contents' earn cost (the floor) */
  specialPriceVotives: number;
}

export const WAR_BUNDLES: WarBundleDef[] = [
  {
    id: "skirmish-crate",
    tier: "skirmish",
    name: "Skirmish Crate",
    blurb: "A light war crate: stores, fuel and field kits for a colony that expects trouble before the week is out.",
    playEquivalent: "≈ a few days of steady explorations",
    priceVotives: 525,
    specialPriceVotives: 466,
    grants: [
      { kind: "resource", key: "supplies", amount: 120, note: "war stores" },
      { kind: "resource", key: "gas", amount: 24, note: "fuel for the column" },
      { kind: "resource", key: "medkit", amount: 2, note: "field medicine kits" },
      { kind: "resource", key: "armorkit", amount: 1, note: "armor kit" },
    ],
  },
  {
    id: "raid-crate",
    tier: "raid",
    name: "Raid Crate",
    blurb: "A full expedition load: deep fuel, battery packs, machine and armor kits, and support shots for the column going out.",
    playEquivalent: "≈ a week of deliberate expeditions",
    priceVotives: 1555,
    specialPriceVotives: 1380,
    grants: [
      { kind: "resource", key: "supplies", amount: 300, note: "war stores" },
      { kind: "resource", key: "gas", amount: 60, note: "fuel for the column" },
      { kind: "resource", key: "battery", amount: 20, note: "battery packs — quiet running" },
      { kind: "resource", key: "mechkit", amount: 2, note: "mechanics kits" },
      { kind: "resource", key: "armorkit", amount: 2, note: "armor kits" },
      { kind: "resource", key: "shots", amount: 4, note: "radiation support shots" },
    ],
  },
  {
    id: "war-crate",
    tier: "war",
    name: "War Crate",
    blurb: "The heavy crate: everything a colony stages before a campaign — stores, fuel, deep kits, hazmat sets and forged alloys.",
    playEquivalent: "≈ two weeks of a driven colony's gathering",
    priceVotives: 3015,
    specialPriceVotives: 3012,
    grants: [
      { kind: "resource", key: "supplies", amount: 500, note: "war stores" },
      { kind: "resource", key: "gas", amount: 120, note: "fuel for the column" },
      { kind: "resource", key: "battery", amount: 40, note: "battery packs — quiet running" },
      { kind: "resource", key: "skmech", amount: 3, note: "skilled mechanics sets" },
      { kind: "resource", key: "hazmat", amount: 4, note: "hazmat suits" },
      { kind: "resource", key: "alloys", amount: 10, note: "forged alloys" },
      { kind: "resource", key: "armorkit", amount: 4, note: "armor kits" },
      { kind: "resource", key: "mechkit", amount: 4, note: "mechanics kits" },
    ],
  },
];

export const WAR_BUNDLE_BY_ID = Object.fromEntries(WAR_BUNDLES.map((b) => [b.id, b])) as Record<string, WarBundleDef>;

/** A bundle's buy-separately total (Votives) — the discount's denominator. */
export function bundleSeparateVotives(bundle: WarBundleDef): number {
  return grantsSeparateVotives(bundle.grants);
}

// ----------------------------------------------------------------------
// THE EXTRACTION DEAL — standing items (never in the daily rotation).
// ----------------------------------------------------------------------

export interface StoreServiceItemDef {
  id: string;
  name: string;
  blurb: string;
  priceVotives: number;
}

/** HELD FROM SALE (owner rulings 2026-11-22 §9): both halves of the
 *  extraction deal sell into the fallen-hero recovery system, which is
 *  NOT BUILT YET — nothing in the game can spend either item, and
 *  nothing sells a pass nothing can spend. Both purchase doors refuse
 *  (below) and neither item stands in the featured rotation until the
 *  recovery system exists. Counts a player already holds are untouched
 *  — the consume hooks at the bottom of this module still serve them,
 *  and the prices below are struck so each item is correct the day
 *  recovery lands. */
export const EXTRACTION_DEAL_ON_SALE = false;
export const EXTRACTION_DEAL_HELD_NOTE =
  "Held from sale — the recovery system this serves is not built yet, and nothing sells a pass nothing can spend. It returns when recovery lands.";

/** A hired extraction crew, on call (design/fallen-hero-recovery.md). */
export const EXTRACTION_CONTRACT: StoreServiceItemDef = {
  id: "extraction-contract",
  name: "Extraction Contract",
  blurb:
    "A hired extraction crew, held on call at the Cradle. When a leader falls in the field, spend this contract to send the crew in during the window — no garrison crew of your own needs to be standing ready.",
  priceVotives: 450,
};

/** Contracted care that completes a recovered leader's 24-hour recovery.
 *  STORED PRICE (rulings 2026-11-22 §9): completing a 24-hour timer is
 *  priced off the time anchor at THE PEG — 24 h × 60 min × 1 V/min of
 *  token time (1,440 V) × 1.5 = 2,160 V. The old 300 V completed for
 *  $1.50 a job the tokens themselves cannot finish at any price. */
export const RECOVERY_EXPEDITE: StoreServiceItemDef = {
  id: "recovery-expedite",
  name: "Recovery Expedite",
  blurb:
    "Contracted care for a leader in recovery. Spend it on a leader brought home by an extraction and their 24-hour recovery is completed under the surgeons' care.",
  priceVotives: 2160,
};

// ----------------------------------------------------------------------
// EXPERIENCE PACKS — three standing packs of bought seasoning (owner
// ruling 2026-10-22; header §4). NOT PackGrants: the grant vocabulary
// structurally cannot carry what these hold, so a pack is a held count
// the player applies by hand to one earned hero — the same shape as the
// extraction deal above.
// ----------------------------------------------------------------------

/** The whole hero road: total experience from a fresh hero (L1) to the
 *  top of the curve (L10), read from hero-xp's own threshold table —
 *  5000 today. The packs below are fractions of THIS number. */
export const HERO_XP_ROAD_TOTAL = heroXpForLevel(HERO_XP_CONFIG.maxLevel);

/** The owner's anchor: the ENTIRE bought climb for one hero costs this
 *  much real money, end to end (Hans, 2026-10-22). */
export const HERO_XP_FULL_ROAD_USD = 500;

/** The store's declared Votives-per-dollar anchor (§8.8) — the rate the
 *  pack prices are struck at. Named here so the table's math is auditable
 *  in one place: priceVotives === usdValue × XP_PACK_VOTIVES_PER_USD. */
export const XP_PACK_VOTIVES_PER_USD = MONETIZATION_CONFIG.votivesPerUsd;

export interface XpPackDef {
  id: string;
  name: string;
  blurb: string;
  /** a plain comparison to earned play, in the packs' style */
  playEquivalent: string;
  /** experience the pack lands on ONE earned hero when applied */
  xp: number;
  /** share of the whole road this pack covers (xp / HERO_XP_ROAD_TOTAL) */
  roadShare: number;
  /** the owner's denomination for this tier, in real-money value */
  usdValue: number;
  /** the shelf price (Votives) — usdValue at the anchor rate above */
  priceVotives: number;
}

export const XP_PACKS: XpPackDef[] = [
  {
    id: "field-notes",
    name: "Field Notes",
    blurb:
      "Notes taken from campaigns already fought, bound for study. Apply the pack to one of your earned legends and that legend's experience grows by 50.",
    playEquivalent: "≈ a day of the hardest earning, and a little more",
    xp: 50,
    roadShare: 0.01,
    usdValue: 5,
    priceVotives: 1000,
  },
  {
    id: "seasoned-tome",
    name: "Seasoned Tome",
    blurb:
      "A thick tome of hard seasons, written by those who lived them. Apply it to one of your earned legends and that legend's experience grows by 100.",
    playEquivalent: "≈ two and a half days at the earning limit",
    xp: 100,
    roadShare: 0.02,
    usdValue: 10,
    priceVotives: 2000,
  },
  {
    id: "a-life-at-war",
    name: "A Life at War",
    blurb:
      "A whole life between two covers: marches, sieges and long vigils. Apply it to one of your earned legends and that legend's experience grows by 500.",
    playEquivalent: "≈ twelve and a half days at the earning limit",
    xp: 500,
    roadShare: 0.1,
    usdValue: 50,
    priceVotives: 10000,
  },
];

export const XP_PACK_BY_ID = Object.fromEntries(XP_PACKS.map((p) => [p.id, p])) as Record<string, XpPackDef>;

/**
 * THE HERO-XP APPLICATION SEAM — the one door bought experience lands
 * through, and the door the Escort system feeds when it merges: escort
 * standing reads the same hero record this writes. Pure over the hero
 * record (hero-xp's own primitives): the XP lands in full — bought
 * seasoning is not the war ledger, so the daily earned caps
 * (hero.dayXp, the colony heroXpCaps ledger) neither gate it nor count
 * it — then level-ups and their attribute points resolve exactly as
 * earned XP resolves them (applyHeroLevelUps, the level − 1 invariant).
 */
export function grantPackExperienceToHero(
  hero: HeroUnit,
  amount: number,
): { granted: number; leveled: boolean; levelBefore: number; levelAfter: number } {
  const levelBefore = heroLevel(hero);
  if (amount <= 0) return { granted: 0, leveled: false, levelBefore, levelAfter: levelBefore };
  hero.xp = (typeof hero.xp === "number" ? hero.xp : 0) + amount;
  const leveled = applyHeroLevelUps(hero);
  return { granted: amount, leveled, levelBefore, levelAfter: heroLevel(hero) };
}

/** The receipt an application hands back — hero, amount, new standing. */
export interface XpPackReceipt {
  packId: string;
  heroId: string;
  heroName: string;
  xpGranted: number;
  xpBefore: number;
  xpAfter: number;
  levelBefore: number;
  levelAfter: number;
  /** packs of this kind still held after the application */
  packsLeft: number;
}

// ----------------------------------------------------------------------
// DAILY SPECIALS — the pool + the deterministic daily rotation.
// ----------------------------------------------------------------------

export type DailySpecialDef =
  | { id: string; kind: "bundle-feature"; bundleId: string }
  | { id: string; kind: "goods"; name: string; blurb: string; grants: PackGrant[]; priceVotives: number };

/** The pool the daily three are drawn from. Featured bundles ride the
 *  bundle's special price; goods specials carry their own grant lists.
 *  GOODS PRICES ARE AT EARN (rulings 2026-11-22 §4): each goods special
 *  is priced at specialPriceVotives(grants) — the contents' earn cost,
 *  the floor — pinned in the fairness assert.
 *  SUPPLY SURGE LEFT THE POOL in the same pass: it sold supplies alone,
 *  and supplies are the numeraire — their earn cost IS their standalone
 *  sum (400 supplies earn 800 V and list at 800 V), so no price can be
 *  both a discount and above the floor. A supplies "special" is a
 *  misprint by construction; the shelf sells no such thing. */
export const DAILY_SPECIAL_POOL: DailySpecialDef[] = [
  { id: "feat-skirmish-crate", kind: "bundle-feature", bundleId: "skirmish-crate" },
  { id: "feat-raid-crate", kind: "bundle-feature", bundleId: "raid-crate" },
  { id: "feat-war-crate", kind: "bundle-feature", bundleId: "war-crate" },
  {
    id: "fuel-reserve",
    kind: "goods",
    name: "Fuel Reserve",
    blurb: "A topped-off fuel reserve for the colony's vehicles, priced for today only.",
    priceVotives: 480,
    grants: [{ kind: "resource", key: "gas", amount: 60, note: "fuel reserve" }],
  },
  {
    id: "field-medicine",
    kind: "goods",
    name: "Field Medicine",
    blurb: "Medicine kits and support shots, bundled for the day's special.",
    priceVotives: 78,
    grants: [
      { kind: "resource", key: "medkit", amount: 3, note: "field medicine kits" },
      { kind: "resource", key: "shots", amount: 4, note: "radiation support shots" },
    ],
  },
  {
    id: "armor-works",
    kind: "goods",
    name: "Armor Works",
    blurb: "Armor kits with the alloys to fit them, at the day's price.",
    priceVotives: 282,
    grants: [
      { kind: "resource", key: "armorkit", amount: 3, note: "armor kits" },
      { kind: "resource", key: "alloys", amount: 6, note: "forged alloys" },
    ],
  },
  {
    id: "deep-kit",
    kind: "goods",
    name: "Deep Kit",
    blurb: "Hazmat suits and battery packs for the deep zones, bundled for today.",
    priceVotives: 248,
    grants: [
      { kind: "resource", key: "hazmat", amount: 3, note: "hazmat suits" },
      { kind: "resource", key: "battery", amount: 20, note: "battery packs — quiet running" },
    ],
  },
  {
    id: "machine-shop",
    kind: "goods",
    name: "Machine Shop",
    blurb: "Mechanics kits and skilled sets from the machine shop, bundled for today.",
    priceVotives: 92,
    grants: [
      { kind: "resource", key: "mechkit", amount: 3, note: "mechanics kits" },
      { kind: "resource", key: "skmech", amount: 2, note: "skilled mechanics sets" },
    ],
  },
];

export const DAILY_SPECIALS_PER_DAY = 3;

/** One day's special, resolved to everything a card or a purchase needs.
 *  For a bundle-feature, `noteKeyBase` points at the bundle's own i18n grant
 *  notes (the contents are the bundle's); for goods it is the special's. */
export interface DailySpecialOffer {
  specialId: string;
  kind: "bundle-feature" | "goods";
  bundleId?: string;
  name: string;
  blurb: string;
  grants: PackGrant[];
  priceVotives: number;
  separateVotives: number;
  noteKeyBase: string;
  dayKey: string;
}

/** FNV-1a — a small stable string hash (the rotation's seed source). */
function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32 — a tiny deterministic PRNG; same seed, same stream, anywhere. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function resolveSpecial(def: DailySpecialDef, dayKey: string): DailySpecialOffer {
  if (def.kind === "bundle-feature") {
    const bundle = WAR_BUNDLE_BY_ID[def.bundleId];
    return {
      specialId: def.id,
      kind: def.kind,
      bundleId: def.bundleId,
      name: bundle.name,
      blurb: bundle.blurb,
      grants: bundle.grants,
      priceVotives: bundle.specialPriceVotives,
      separateVotives: bundleSeparateVotives(bundle),
      noteKeyBase: `store.bundle.${bundle.id}`,
      dayKey,
    };
  }
  return {
    specialId: def.id,
    kind: def.kind,
    name: def.name,
    blurb: def.blurb,
    grants: def.grants,
    priceVotives: def.priceVotives,
    separateVotives: grantsSeparateVotives(def.grants),
    noteKeyBase: `store.special.${def.id}`,
    dayKey,
  };
}

/**
 * THE ROTATION. Pure in the UTC day key: hash the date, shuffle the pool
 * with the seeded stream, take the first DAILY_SPECIALS_PER_DAY. Every
 * player on every client computes the same three for the same day; the
 * server resolves purchases against its own clock, never the client's.
 */
export function dailySpecialsForDay(dayKey: string): DailySpecialOffer[] {
  const rand = seededRandom(hashString(`unbound-daily-specials:${dayKey}`));
  const order = DAILY_SPECIAL_POOL.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order
    .slice(0, DAILY_SPECIALS_PER_DAY)
    .map((i) => resolveSpecial(DAILY_SPECIAL_POOL[i], dayKey));
}

/** Today's specials + the ms until the rotation turns (next UTC midnight). */
export function dailySpecials(now = Date.now()): { dayKey: string; offers: DailySpecialOffer[]; msLeft: number } {
  const dayKey = utcDayKey(now);
  return { dayKey, offers: dailySpecialsForDay(dayKey), msLeft: msUntilNextUtcDay(now) };
}

/** Milliseconds from `now` to the next UTC midnight (the rotation moment). */
export function msUntilNextUtcDay(now = Date.now()): number {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return Math.max(0, next - now);
}

// ----------------------------------------------------------------------
// GRANT PLUMBING — the same primitives applyPack uses, so an offer's
// contents land exactly the way a head-start pack's contents land.
// ----------------------------------------------------------------------

function applyOfferGrants(
  state: GameState,
  grants: PackGrant[],
  eventId: string,
  label: string,
  now: number,
): { ok: boolean; error?: string } {
  for (const g of grants) {
    if (g.kind === "resource") {
      (state.resources as unknown as Record<string, number>)[g.key] += g.amount;
    } else if (g.kind === "currency") {
      const r = grantCurrency(state, g.currency, g.amount, `${eventId}:currency:${g.currency}`, `${label} — ${g.note}`, now, "grant");
      if (!r.ok) return { ok: false, error: r.error };
    } else if (g.kind === "cosmetic") {
      const r = grantEntitlement(state, g.itemId, "pack", `${eventId}:cosmetic:${g.itemId}`, now);
      if (!r.ok) return { ok: false, error: r.error };
    } else if (g.kind === "vehicle") {
      if (!state.entitlements.vehicles.includes(g.vehicleId)) state.entitlements.vehicles.push(g.vehicleId);
      if (!state.entitlements.consumed.includes(`${eventId}:vehicle:${g.vehicleId}`)) {
        state.entitlements.consumed.push(`${eventId}:vehicle:${g.vehicleId}`);
      }
    }
  }
  return { ok: true };
}

export interface StorePurchaseResult {
  ok: boolean;
  error?: string;
  idempotent?: boolean;
  state: GameState;
}

/**
 * Shared purchase spine: idempotency mark FIRST (the entitlements consumed
 * set is the store's processed-event registry), then spend, then the effect.
 * A failed spend unmarks nothing (the mark is only written after the spend
 * lands); a failed effect refunds the spend, mirroring purchaseWithVotives.
 */
function buyWithVotives(
  state: GameState,
  priceVotives: number,
  eventId: string,
  reason: string,
  now: number,
  effect: () => { ok: boolean; error?: string },
): StorePurchaseResult {
  ensureMonetization(state);
  ensureStoreOffers(state);
  if (!eventId) return { ok: false, error: "A purchase requires an eventId (idempotency).", state };
  const mark = `store-buy:${eventId}`;
  if (state.entitlements.consumed.includes(mark)) return { ok: true, idempotent: true, state };
  const spend = spendCurrency(state, "votives", priceVotives, `${mark}:spend`, reason, now);
  if (!spend.ok) return { ok: false, error: spend.error, state };
  const r = effect();
  if (!r.ok) {
    grantCurrency(state, "votives", priceVotives, `${mark}:rollback`, "defensive rollback", now, "grant");
    return { ok: false, error: r.error, state };
  }
  state.entitlements.consumed.push(mark);
  return { ok: true, state };
}

/** Buy a war bundle at its shelf price. Repeatable — goods, not a pack. */
export function purchaseWarBundle(
  state: GameState,
  bundleId: string,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  const bundle = WAR_BUNDLE_BY_ID[bundleId];
  if (!bundle) return { ok: false, error: `Unknown war bundle: ${bundleId}`, state };
  return buyWithVotives(state, bundle.priceVotives, eventId, `War bundle — ${bundle.name}`, now, () => {
    const r = applyOfferGrants(state, bundle.grants, `store-buy:${eventId}`, bundle.name, now);
    if (r.ok) logLine(state, `📦 ${bundle.name} opened — its goods are in your stores.`);
    return r;
  });
}

/** Claim one of today's daily specials. Once per player per special per
 *  day; the rotation is resolved against the SERVER's clock (`now` here),
 *  so a client can never buy yesterday's price or tomorrow's early. */
export function purchaseDailySpecial(
  state: GameState,
  specialId: string,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  const offersState = ensureStoreOffers(state);
  const { dayKey, offers } = dailySpecials(now);
  const offer = offers.find((o) => o.specialId === specialId);
  if (!offer) {
    return { ok: false, error: "That special isn't on today's board — the board turns at the dawn.", state };
  }
  const claimed = offersState.dailyBuys[dayKey] ?? [];
  // A retry of the SAME purchase event stays idempotent even though the
  // day-record would otherwise read as "already claimed".
  const mark = `store-buy:${eventId}`;
  if (!state.entitlements.consumed.includes(mark) && claimed.includes(specialId)) {
    return { ok: false, error: "You've claimed that special today — it returns on a later board.", state };
  }
  return buyWithVotives(state, offer.priceVotives, eventId, `Daily special — ${offer.name}`, now, () => {
    const r = applyOfferGrants(state, offer.grants, `store-buy:${eventId}`, offer.name, now);
    if (!r.ok) return r;
    const s = ensureStoreOffers(state);
    (s.dailyBuys[dayKey] ??= []).push(specialId);
    logLine(state, `🌅 Daily special claimed — ${offer.name}.`);
    return { ok: true };
  });
}

/** Buy an Extraction Contract (held in state.storeOffers.extractionPasses).
 *  REFUSES while the deal is held from sale (EXTRACTION_DEAL_ON_SALE). */
export function purchaseExtractionPass(
  state: GameState,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  if (!EXTRACTION_DEAL_ON_SALE) return { ok: false, error: EXTRACTION_DEAL_HELD_NOTE, state };
  return buyWithVotives(state, EXTRACTION_CONTRACT.priceVotives, eventId, EXTRACTION_CONTRACT.name, now, () => {
    ensureStoreOffers(state).extractionPasses += 1;
    logLine(state, `🛟 ${EXTRACTION_CONTRACT.name} signed — a hired extraction crew stands on call.`);
    return { ok: true };
  });
}

/** Buy a Recovery Expedite (held in state.storeOffers.expediteCredits).
 *  REFUSES while the deal is held from sale (EXTRACTION_DEAL_ON_SALE). */
export function purchaseRecoveryExpedite(
  state: GameState,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  if (!EXTRACTION_DEAL_ON_SALE) return { ok: false, error: EXTRACTION_DEAL_HELD_NOTE, state };
  return buyWithVotives(state, RECOVERY_EXPEDITE.priceVotives, eventId, RECOVERY_EXPEDITE.name, now, () => {
    ensureStoreOffers(state).expediteCredits += 1;
    logLine(state, `✚ ${RECOVERY_EXPEDITE.name} held — contracted care, ready when a leader comes home.`);
    return { ok: true };
  });
}

/** Buy an Experience Pack (held in state.storeOffers.xpPacks[packId]).
 *  Repeatable — seasoning is a consumable, never an entitlement. */
export function purchaseXpPack(
  state: GameState,
  packId: string,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  const pack = XP_PACK_BY_ID[packId];
  if (!pack) return { ok: false, error: `Unknown experience pack: ${packId}`, state };
  return buyWithVotives(state, pack.priceVotives, eventId, `Experience pack — ${pack.name}`, now, () => {
    const s = ensureStoreOffers(state);
    s.xpPacks[pack.id] = (s.xpPacks[pack.id] ?? 0) + 1;
    logLine(state, `📖 ${pack.name} bought — apply it to an earned hero from the Ledger or the Heroes Hall.`);
    return { ok: true };
  });
}

/** Experience Packs of one kind the player holds right now. */
export function xpPacksHeld(state: GameState, packId: string): number {
  return ensureStoreOffers(state).xpPacks[packId] ?? 0;
}

// ----------------------------------------------------------------------
// THE STORE EXPANSION — TURRET PACKS, MEDPACKS, THE FIELD KIT (owner
// order 2026-10-27; header §5). Standing items, repeatable, bought with
// held Votives through the same spine as everything above.
// ----------------------------------------------------------------------

/** HELD FROM SALE (owner rulings 2026-11-22 §8): turret packs are
 *  being repriced. The derivation below prices warplate and plasma at
 *  the unit table's alloy rate — but those two war materials have no
 *  Votive earn price of their own, and the ember bridge that would give
 *  them one is the owner's to grade (a PENCIL — rulings §15). No rate
 *  is invented in this pass: until the bridge is graded, the packs are
 *  NOT SOLD at any price. The definitions and the derivation stay
 *  intact for the bridge build; the purchase door refuses, and the
 *  packs stand out of the featured rotation. Packs a player already
 *  holds are untouched — deployment never ran through the store.
 *
 *  THE RECORD CHANGED, 2026-11-25: the owner graded the ember bridge
 *  and struck it (rulings §8, STRUCK ~19:02 EST) — plasma = 25 embers
 *  refined, warplate priced off the deep-drop rates 6/18/35% — and
 *  ordered the turrets ON SALE at the peg. The bridge stands as ruled
 *  constants in the derivation below (TURRET_PACK_EARN_RATES); this
 *  flag is TRUE and the purchase door is open. The held note under it
 *  is dormant text, kept for the day a hold ever returns. */
export const TURRET_PACKS_ON_SALE = true;
export const TURRET_PACKS_HELD_NOTE =
  "Turret packs are held from sale while their prices are re-struck — they return at the owner's graded rate.";

/**
 * THE EMBER BRIDGE (owner ruling 2026-11-22 §8, STRUCK by the owner
 * 2026-11-25) — the ruled rates that give the two war materials their
 * Votive earn prices, so a turret pack prices at the peg like
 * everything else on the shelf. Plasma and warplate carry no craft
 * cost in supplies; what they cost is embers and deep runs, so the
 * bridge walks from the deep run to the numeraire:
 *
 *   · PLASMA = 25 embers — the Lab's refine cost
 *     (ARMORY_CONFIG.plasmaRefineEmbers, game/armory.ts). The literal
 *     stands here and is pinned to the config by test — this module
 *     sits low in the import order, so its tables are literal and
 *     pinned, the same discipline as RESOURCE_UNIT_VOTIVES vs CRAFT.
 *   · WARPLATE is priced off the deep-drop rates (FORGE_CONFIG,
 *     game/forge.ts): warplate drops on 6% / 18% / 35% of deep runs
 *     by tier, in lots of 1 / 1–2 / 2–3 — an expected 0.06 / 0.27 /
 *     0.875 plates per run. A deep run pays 75 / 90 / 135 embers by
 *     tier (the canonical deep sites' yields — Shattered Academies
 *     50, Quantum Facility 60, Dark-Matter Observatory 90 — at the
 *     two-scientist factor the supply-burn sim prices runs at).
 *     Averaged over the three deep tiers the ruling names: 100
 *     embers a run against 0.4017 plates a run, so ONE PLATE stands
 *     for ≈ 248.96 EMBERS of deep running.
 *   · ONE EMBER = 15 SUPPLIES — the deep run's own exchange: its net
 *     supplies cost (entry + gear burned − scrap returned) over its
 *     ember yield, on the sim's run ledgers (tier 1 ≈ 1,127 / 75 ≈
 *     15.0; tier 3 ≈ 1,899 / 135 ≈ 14.1), rounded to 15.
 *
 * Earn prices follow at the supplies rate (SUPPLIES_VOTIVE_RATE —
 * supplies are the numeraire): plasma 25 × 15 × 2 = 750 V, warplate
 * ≈ 7,469 V. Shelf rates are earn × THE PEG. The two judgments
 * inside the bridge — the 15-supplies ember, and the equal weighting
 * of the three tiers — are the owner's to re-strike with a single
 * number each; the drop table and the refine cost are the game's own
 * constants, pinned by test so the bridge cannot drift from them.
 */
export const EMBER_SUPPLIES_VALUE = 15;
/** Embers a deep run pays, by forge depth tier 1..3 (see above). */
export const DEEP_RUN_EMBERS_BY_TIER: readonly number[] = [75, 90, 135];
/** Expected warplate per deep run, by tier 1..3 — FORGE_CONFIG's
 *  dropChanceByTier × the mean of its dropQtyByTier, pinned by test. */
export const DEEP_RUN_WARPLATE_BY_TIER: readonly number[] = [0.06, 0.27, 0.875];

const meanOf = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Embers of deep running one warplate stands for, over the deep tiers. */
export const WARPLATE_EMBERS = meanOf(DEEP_RUN_EMBERS_BY_TIER) / meanOf(DEEP_RUN_WARPLATE_BY_TIER);
/** Embers one plasma stands for — the refine cost (ARMORY_CONFIG, pinned by test). */
export const PLASMA_EMBERS = 25;

/** EARN price per unit of a turret pack's bill, in Votives: the
 *  bridge materials at their ember cost × the ember's supplies
 *  exchange × the supplies rate; supplies at the numeraire itself. */
export const TURRET_PACK_EARN_RATES = {
  supplies: SUPPLIES_VOTIVE_RATE,
  warplate: WARPLATE_EMBERS * EMBER_SUPPLIES_VALUE * SUPPLIES_VOTIVE_RATE,
  plasma: PLASMA_EMBERS * EMBER_SUPPLIES_VALUE * SUPPLIES_VOTIVE_RATE,
} as const;

/** SHELF price per unit of a turret pack's bill, in Votives — earn ×
 *  THE PEG, like everything else on the shelf. (Before the strike
 *  these two lines read the alloy rate; that rate was the defect —
 *  rulings §8.) */
export const TURRET_PACK_VOTIVE_RATES = {
  supplies: RESOURCE_UNIT_VOTIVES.supplies,
  warplate: TURRET_PACK_EARN_RATES.warplate * STORE_PEG,
  plasma: TURRET_PACK_EARN_RATES.plasma * STORE_PEG,
} as const;

/** The EARN cost of a pack's Armory bill, in Votives — the floor the
 *  shelf price is struck from (and the featured price's basis, when
 *  a pack features: featuredPriceFor reads earn, never shelf). */
export function turretPackEarnVotives(cost: TurretPackCost): number {
  return (
    cost.supplies * TURRET_PACK_EARN_RATES.supplies +
    cost.warplate * TURRET_PACK_EARN_RATES.warplate +
    cost.plasma * TURRET_PACK_EARN_RATES.plasma
  );
}

export function turretPackStorePriceVotives(cost: TurretPackCost): number {
  const raw =
    cost.supplies * TURRET_PACK_VOTIVE_RATES.supplies +
    cost.warplate * TURRET_PACK_VOTIVE_RATES.warplate +
    cost.plasma * TURRET_PACK_VOTIVE_RATES.plasma;
  return Math.max(5, Math.round(raw / 5) * 5);
}

export interface TurretPackStoreItem {
  /** Store item id: "turret-pack-<kind>" — the kind is the pack's own id. */
  id: string;
  kind: string;
  name: string;
  blurb: string;
  /** Defense Systems level that unlocks DEPLOYING this kind (the pack
   *  can be held before then; turret-packs.ts gates the deployment). */
  unlockLevel: number | null;
  /** Derived shelf price (Votives) — the derivation above, at the
   *  struck ember bridge (see TURRET_PACKS_ON_SALE). */
  priceVotives: number;
}

export const TURRET_PACK_STORE_ITEMS: TurretPackStoreItem[] = TURRET_PACK_KINDS.flatMap((kind) => {
  const spec = turretPackSpec(kind);
  if (!spec) return [];
  return [
    {
      id: `turret-pack-${kind}`,
      kind,
      name: `${spec.name} Pack`,
      blurb: `A built ${spec.name}, packed for the road. Carry it to any ground, set it, and it raises in 30 seconds flat, silent until it stands — and two hits while it builds will junk it. The same pack is built from resources at the bench; the store sells it for Votives.`,
      unlockLevel: unlockLevelForKind(kind),
      priceVotives: turretPackStorePriceVotives(spec.cost),
    },
  ];
});

export const TURRET_PACK_STORE_BY_ID = Object.fromEntries(TURRET_PACK_STORE_ITEMS.map((i) => [i.id, i])) as Record<string, TurretPackStoreItem>;
export const TURRET_PACK_STORE_BY_KIND = Object.fromEntries(TURRET_PACK_STORE_ITEMS.map((i) => [i.kind, i])) as Record<string, TurretPackStoreItem>;

/** Turret packs of one kind the player holds right now (the Armory's
 *  inventory — the store reads it, never a second count). */
export function turretPacksHeld(state: GameState, kind: string): number {
  return Math.max(0, Math.floor(state.turretPacks?.packs?.[kind] ?? 0));
}

function grantTurretPack(state: GameState, kind: string): void {
  if (!state.turretPacks) state.turretPacks = emptyTurretPackState();
  const tp = state.turretPacks;
  if (!tp.packs || typeof tp.packs !== "object") tp.packs = {};
  if (!Array.isArray(tp.building)) tp.building = [];
  if (!Array.isArray(tp.fielded)) tp.fielded = [];
  tp.packs[kind] = turretPacksHeld(state, kind) + 1;
}

/** Buy a Turret Pack (lands in the Armory pack inventory). Repeatable.
 *  REFUSES while the packs are held from sale (TURRET_PACKS_ON_SALE). */
export function purchaseTurretPack(
  state: GameState,
  itemId: string,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  if (!TURRET_PACKS_ON_SALE) return { ok: false, error: TURRET_PACKS_HELD_NOTE, state };
  const item = TURRET_PACK_STORE_BY_ID[itemId];
  if (!item) return { ok: false, error: `Unknown turret pack: ${itemId}`, state };
  return buyWithVotives(state, item.priceVotives, eventId, `Turret pack — ${item.name}`, now, () => {
    grantTurretPack(state, item.kind);
    logLine(state, `🎒 ${item.name} bought — the pack is in your stores, ready to carry out.`);
    return { ok: true };
  });
}

/**
 * THE MEDPACK, on the shelf. ONE canonical item id — "medpack", the
 * Trading Post's registry kind and medpacks.ts's item — held at
 * `state.medpacks`. The price is COMPUTED from the pack's own craft
 * cost at THE PEG (rulings 2026-11-22 §5): MEDPACK_CONFIG.craftSupplies
 * (20 supplies at the Workshop) at the store's supplies rate (2 V) ×
 * 1.5 = 60 Votives.
 */
export const MEDPACK_STORE_ITEM: StoreServiceItemDef = {
  id: "medpack",
  name: "Medpack",
  blurb:
    "The Sanctuary's care, carried. Use one from your stores and one of the wounded stands whole again — or one of your own, wounded and still standing, gets a quarter of their health back — now, in the field, no bed, no stay. The Workshop crafts the same pack from 20 supplies.",
  priceVotives: MEDPACK_CONFIG.craftSupplies * RESOURCE_UNIT_VOTIVES.supplies * STORE_PEG,
};

/** Buy a Medpack (lands in `state.medpacks`). Repeatable. */
export function purchaseMedpack(
  state: GameState,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  return buyWithVotives(state, MEDPACK_STORE_ITEM.priceVotives, eventId, MEDPACK_STORE_ITEM.name, now, () => {
    state.medpacks = medpackCount(state) + 1;
    logLine(state, `✚ Medpack bought — field care, in your stores.`);
    return { ok: true };
  });
}

/**
 * THE STRONG MEDPACK, on the shelf (owner Oct 27 2026): the 50%
 * denomination of the same canonical item, held at
 * `state.medpacksStrong`. Its price keeps the ruling's exact
 * relationship — twice the standard pack's, computed the same way:
 * its craft cost (40 supplies) at the store's supplies rate × THE PEG
 * = 120 V (rulings 2026-11-22 §5).
 */
export const MEDPACK_STRONG_STORE_ITEM: StoreServiceItemDef = {
  id: "medpack-strong",
  name: "Strong Medpack",
  blurb:
    "Twice the standard pack: half the health of one of your own, wounded and still standing, back in one use — or one of the wounded made whole, like any medpack. The Workshop crafts it from 40 supplies.",
  priceVotives: MEDPACK_STRENGTHS.strong.craftSupplies * RESOURCE_UNIT_VOTIVES.supplies * STORE_PEG,
};

/** Buy a Strong Medpack (lands in `state.medpacksStrong`). Repeatable. */
export function purchaseMedpackStrong(
  state: GameState,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  return buyWithVotives(state, MEDPACK_STRONG_STORE_ITEM.priceVotives, eventId, MEDPACK_STRONG_STORE_ITEM.name, now, () => {
    state.medpacksStrong = medpackCount(state, "strong") + 1;
    logLine(state, `✚ Strong Medpack bought — deep field care, in your stores.`);
    return { ok: true };
  });
}

export interface FieldKitDef {
  id: string;
  name: string;
  blurb: string;
  /** Standard (25%) medpacks in the crate. */
  medpacks: number;
  /** Strong (50%) medpacks in the crate. */
  medpacksStrong: number;
  turretPackKind: string;
  /** PENCIL shelf price (Votives) — the War Bundles' ≈75% bundle rate
   *  against the parts bought separately (asserted below). */
  priceVotives: number;
}

/** HELD FROM SALE — first because the kit carries a Supply Turret
 *  pack, and turret packs were held (selling the kit would have sold
 *  the pack through a side door). The packs went on sale 2026-11-25,
 *  and the owner ruled the same night that the kit STAYS held until
 *  it is designed — held like the Extraction Contract, on its own
 *  word, not the turret hold. Its price still derives from the shelf
 *  below, so it stands right the day it returns. */
export const FIELD_KIT_ON_SALE = false;
export const FIELD_KIT_HELD_NOTE =
  "Held from sale — the Field Surgeon Kit returns at the owner's word.";

/** THE FIELD SURGEON KIT — the expansion's bundle: field care in both
 *  strengths and the turret that feeds the line, in one crate.
 *  CONTENTS RESTATED IN STRENGTHS (owner's two-strength ruling, crew
 *  PENCIL): 1 standard + 1 strong medpack. */
export const FIELD_KIT: FieldKitDef = {
  id: "field-surgeon-kit",
  name: "Field Surgeon Kit",
  blurb:
    "A standard medpack, a strong medpack and a built Supply Turret pack in one crate — care for the wounded in both strengths and a feeder for the line, priced below the parts bought separately.",
  medpacks: 1,
  medpacksStrong: 1,
  turretPackKind: "supply-turret",
  // Computed, not typed: 75% of the parts at the nearest 5 (the parts
  // re-derive with the shelf — medpacks at the peg, the turret pack by
  // its own derivation).
  priceVotives:
    Math.round(
      ((MEDPACK_STORE_ITEM.priceVotives +
        MEDPACK_STRONG_STORE_ITEM.priceVotives +
        (TURRET_PACK_STORE_BY_KIND["supply-turret"]?.priceVotives ?? 0)) *
        0.75) /
        5,
    ) * 5,
};

/** The kit's buy-separately total (Votives) — the discount's denominator. */
export function fieldKitSeparateVotives(): number {
  return (
    FIELD_KIT.medpacks * MEDPACK_STORE_ITEM.priceVotives +
    FIELD_KIT.medpacksStrong * MEDPACK_STRONG_STORE_ITEM.priceVotives +
    (TURRET_PACK_STORE_BY_KIND[FIELD_KIT.turretPackKind]?.priceVotives ?? 0)
  );
}

/** Buy the Field Surgeon Kit (medpacks of both strengths + one Supply Turret pack).
 *  REFUSES while the kit is held from sale (FIELD_KIT_ON_SALE). */
export function purchaseFieldKit(
  state: GameState,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  if (!FIELD_KIT_ON_SALE) return { ok: false, error: FIELD_KIT_HELD_NOTE, state };
  return buyWithVotives(state, FIELD_KIT.priceVotives, eventId, `Field kit — ${FIELD_KIT.name}`, now, () => {
    state.medpacks = medpackCount(state) + FIELD_KIT.medpacks;
    state.medpacksStrong = medpackCount(state, "strong") + FIELD_KIT.medpacksStrong;
    grantTurretPack(state, FIELD_KIT.turretPackKind);
    logLine(state, `🧰 ${FIELD_KIT.name} opened — medpacks of both strengths and a Supply Turret pack are in your stores.`);
    return { ok: true };
  });
}

// ----------------------------------------------------------------------
// THE FEATURED SPECIAL — ONE item at a deep cut, rotating weekly
// (owner ruling 2026-10-27; header §6). CADENCE IS PENCIL; the DISCOUNT
// was ruled 2026-11-22 (featured = at earn — see featuredPriceFor).
// ----------------------------------------------------------------------

/** The rotation's tick (PENCIL — owner grades): one featured item per
 *  week, turning at the week's anchor below. */
export const FEATURED_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** The anchor the weeks are counted from: Monday 2026-01-05, 00:00 UTC.
 *  Week boundaries fall on Mondays 00:00 UTC from this epoch, forever —
 *  a pure function of the clock, identical on every client and server. */
export const FEATURED_EPOCH_MS = Date.UTC(2026, 0, 5);

/** THE FEATURED PRICE (owner ruling 2026-11-22 §4 — this REPLACES the
 *  old 40%-of-shelf pencil, which cut through the floor): the featured
 *  price is the item's EARN cost, exactly. It is still the deepest cut
 *  in the store — and it can go no deeper, because the floor binds
 *  even here: no price in this store ever sits below earn. */
export function featuredPriceFor(earnVotives: number): number {
  return Math.max(5, earnVotives);
}

export type FeaturedItemKind = "turretpack" | "medpack" | "fieldkit" | "bundle" | "extraction" | "expedite";

/** One eligible shelf item, resolved to everything the featured card and
 *  the featured purchase need. Built once from the standing defs — the
 *  shelf IS the eligibility list, so a new standing item joins the
 *  rotation by joining the shelf, never by a second registration. */
export interface FeaturedEligibleItem {
  itemId: string;
  kind: FeaturedItemKind;
  /** turret packs only: the pack kind the grant lands */
  turretKind?: string;
  name: string;
  blurb: string;
  /** the item's standing shelf price (Votives) */
  listPriceVotives: number;
  /** the item's EARN cost (Votives) — the featured price IS this number */
  earnVotives: number;
  /** the i18n base the item's own card uses (bundle grant lines) */
  noteKeyBase: string;
}

/** ELIGIBILITY (store pass 2026-11-22): only items actually ON SALE can
 *  feature. The turret packs, the extraction deal and the Field Surgeon
 *  Kit are HELD (above) and stand OUT of the rotation while held — a
 *  featured week must never sell what the shelf itself refuses to. When
 *  a held item returns to sale, it rejoins by re-entering this list. */
export const FEATURED_ELIGIBLE: FeaturedEligibleItem[] = [
  {
    itemId: MEDPACK_STORE_ITEM.id,
    kind: "medpack",
    name: MEDPACK_STORE_ITEM.name,
    blurb: MEDPACK_STORE_ITEM.blurb,
    listPriceVotives: MEDPACK_STORE_ITEM.priceVotives,
    earnVotives: MEDPACK_CONFIG.craftSupplies * SUPPLIES_VOTIVE_RATE,
    noteKeyBase: `store.item.${MEDPACK_STORE_ITEM.id}`,
  },
  ...WAR_BUNDLES.map(
    (b): FeaturedEligibleItem => ({
      itemId: b.id,
      kind: "bundle",
      name: b.name,
      blurb: b.blurb,
      listPriceVotives: b.priceVotives,
      earnVotives: grantsEarnVotives(b.grants),
      noteKeyBase: `store.bundle.${b.id}`,
    }),
  ),
];

export const FEATURED_ELIGIBLE_BY_ID = Object.fromEntries(FEATURED_ELIGIBLE.map((i) => [i.itemId, i])) as Record<string, FeaturedEligibleItem>;

/** The week's featured item, resolved to everything a card or a purchase
 *  needs — prices struck by the pencil rule, position named. */
export interface FeaturedSpecialOffer {
  itemId: string;
  kind: FeaturedItemKind;
  turretKind?: string;
  name: string;
  blurb: string;
  /** bundle contents (war bundles); empty for single items */
  grants: PackGrant[];
  noteKeyBase: string;
  listPriceVotives: number;
  priceVotives: number;
  weekIndex: number;
  /** which full pass over the shelf this week belongs to */
  cycle: number;
  /** this week's position within its cycle */
  slot: number;
  /** the Monday (UTC) the featured week opened, ISO date */
  weekKey: string;
}

/** The week a timestamp falls in, counted from the anchor. Pure. */
export function featuredWeekIndex(now = Date.now()): number {
  return Math.floor((now - FEATURED_EPOCH_MS) / FEATURED_WEEK_MS);
}

/** One cycle's walking order over the eligible shelf — a seeded shuffle
 *  of the shelf indices, seeded BY THE CYCLE, so each pass visits every
 *  item exactly once in an order that differs from the pass before. */
function featuredOrderForCycle(cycle: number): number[] {
  const rand = seededRandom(hashString(`unbound-featured-special:cycle:${cycle}`));
  const order = FEATURED_ELIGIBLE.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** The featured special of one week index. Pure: same week, same item,
 *  same prices — for every player, on every client, forever. */
export function featuredSpecialForWeek(weekIndex: number): FeaturedSpecialOffer {
  const n = FEATURED_ELIGIBLE.length;
  const cycle = Math.floor(weekIndex / n);
  const slot = ((weekIndex % n) + n) % n;
  const item = FEATURED_ELIGIBLE[featuredOrderForCycle(cycle)[slot]];
  const bundle = item.kind === "bundle" ? WAR_BUNDLE_BY_ID[item.itemId] : undefined;
  return {
    itemId: item.itemId,
    kind: item.kind,
    turretKind: item.turretKind,
    name: item.name,
    blurb: item.blurb,
    grants: bundle ? bundle.grants : [],
    noteKeyBase: item.noteKeyBase,
    listPriceVotives: item.listPriceVotives,
    priceVotives: featuredPriceFor(item.earnVotives),
    weekIndex,
    cycle,
    slot,
    weekKey: new Date(FEATURED_EPOCH_MS + weekIndex * FEATURED_WEEK_MS).toISOString().slice(0, 10),
  };
}

/** Milliseconds from `now` until the featured special moves on. */
export function msUntilFeaturedTurn(now = Date.now()): number {
  const next = FEATURED_EPOCH_MS + (featuredWeekIndex(now) + 1) * FEATURED_WEEK_MS;
  return Math.max(0, next - now);
}

/** The featured special right now + the ms until it moves. */
export function featuredSpecial(now = Date.now()): { offer: FeaturedSpecialOffer; msLeft: number; weekIndex: number } {
  const weekIndex = featuredWeekIndex(now);
  return { offer: featuredSpecialForWeek(weekIndex), msLeft: msUntilFeaturedTurn(now), weekIndex };
}

/**
 * BUY THE FEATURED SPECIAL at the featured price. Repeatable — buying
 * and stockpiling the special is the owner's stated design ("a piece
 * of pie" for every player, in turn). The grant lands through the same
 * doors as the item's standing purchase: turret packs into the Armory
 * inventory, medpacks to `state.medpacks`, bundles as goods, contracts
 * as held counts — deployment gates (turret-packs.ts) never move.
 * Resolved against the SERVER's clock (`now` here): a client naming a
 * stale item is refused, never charged yesterday's price.
 */
export function purchaseFeaturedSpecial(
  state: GameState,
  offerId: string,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  const { offer } = featuredSpecial(now);
  if (offerId && offerId !== offer.itemId) {
    return { ok: false, error: "That special has moved on — the board at the top of the store shows this week's.", state };
  }
  return buyWithVotives(state, offer.priceVotives, eventId, `Featured special — ${offer.name}`, now, () => {
    let r: { ok: boolean; error?: string } = { ok: true };
    if (offer.kind === "turretpack") {
      grantTurretPack(state, offer.turretKind ?? "");
    } else if (offer.kind === "medpack") {
      state.medpacks = medpackCount(state) + 1;
    } else if (offer.kind === "fieldkit") {
      state.medpacks = medpackCount(state) + FIELD_KIT.medpacks;
      grantTurretPack(state, FIELD_KIT.turretPackKind);
    } else if (offer.kind === "bundle") {
      r = applyOfferGrants(state, offer.grants, `store-buy:${eventId}`, offer.name, now);
    } else if (offer.kind === "extraction") {
      ensureStoreOffers(state).extractionPasses += 1;
    } else if (offer.kind === "expedite") {
      ensureStoreOffers(state).expediteCredits += 1;
    }
    if (r.ok) {
      logLine(state, `🔥 Featured special — ${offer.name} at ${offer.priceVotives} Votives (shelf ${offer.listPriceVotives}).`);
    }
    return r;
  });
}

/**
 * APPLY one held pack to one EARNED hero. The hero must stand in
 * state.earnedHeroes — the live, earned roster; nothing here can create,
 * name or conjure a hero, and a hero already at the top of the road
 * refuses the pack (it is not consumed — the gate explains itself).
 * Burns exactly one pack; idempotent by eventId, so a retried apply can
 * never burn two or land the experience twice. The experience lands
 * through the seam above; the receipt reports the new standing.
 */
export function applyXpPack(
  state: GameState,
  packId: string,
  heroId: string,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult & { receipt?: XpPackReceipt } {
  void now;
  ensureMonetization(state);
  const s = ensureStoreOffers(state);
  const pack = XP_PACK_BY_ID[packId];
  if (!pack) return { ok: false, error: `Unknown experience pack: ${packId}`, state };
  if (!eventId) return { ok: false, error: "An application requires an eventId (idempotency).", state };
  const mark = `store-use:xppack:${eventId}`;
  if (state.entitlements.consumed.includes(mark)) return { ok: true, idempotent: true, state };
  const hero = (state.earnedHeroes ?? []).find((h) => h.id === heroId);
  if (!hero) {
    return { ok: false, error: "That hero isn't in your service — heroes are earned by deeds and Oracle vouching, never bought.", state };
  }
  if ((s.xpPacks[pack.id] ?? 0) <= 0) {
    return { ok: false, error: `No ${pack.name} held — the Ledger sells them.`, state };
  }
  const xpBefore = typeof hero.xp === "number" ? hero.xp : 0;
  if (xpBefore >= HERO_XP_ROAD_TOTAL) {
    return { ok: false, error: `${hero.name} already stands at the top of the road — a pack would be wasted on them.`, state };
  }
  s.xpPacks[pack.id] -= 1;
  state.entitlements.consumed.push(mark);
  const r = grantPackExperienceToHero(hero, pack.xp);
  const receipt: XpPackReceipt = {
    packId: pack.id,
    heroId: hero.id,
    heroName: hero.name,
    xpGranted: r.granted,
    xpBefore,
    xpAfter: hero.xp,
    levelBefore: r.levelBefore,
    levelAfter: r.levelAfter,
    packsLeft: s.xpPacks[pack.id] ?? 0,
  };
  logLine(
    state,
    `📖 ${pack.name} applied — ${hero.name} gained ${r.granted} experience${r.leveled ? ` and reached Level ${r.levelAfter}` : ""} (now ${hero.xp} of ${HERO_XP_ROAD_TOTAL}).`,
  );
  return { ok: true, state, receipt };
}

// ----------------------------------------------------------------------
// RECOVERY READ POINTS — where the fallen-hero recovery system (not yet
// built) checks ownership and spends what the store sold. See the header.
// ----------------------------------------------------------------------

/** Extraction Contracts the player holds right now. */
export function extractionPassesHeld(state: GameState): number {
  return ensureStoreOffers(state).extractionPasses;
}

/** Recovery Expedites the player holds right now. */
export function recoveryExpeditesHeld(state: GameState): number {
  return ensureStoreOffers(state).expediteCredits;
}

/**
 * RECOVERY HOOK — extraction launch. The recovery flow calls this when a
 * player launches an extraction on the store's contract (instead of their
 * own garrison crew) inside the 5-minute window. Burns exactly one pass;
 * idempotent by eventId so a retried launch can't burn two.
 */
export function consumeExtractionPass(
  state: GameState,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  void now;
  ensureMonetization(state);
  const s = ensureStoreOffers(state);
  if (!eventId) return { ok: false, error: "A consume requires an eventId (idempotency).", state };
  const mark = `store-use:extraction:${eventId}`;
  if (state.entitlements.consumed.includes(mark)) return { ok: true, idempotent: true, state };
  if (s.extractionPasses <= 0) {
    return { ok: false, error: "No Extraction Contract held — the store sells them, or send your own garrison crew.", state };
  }
  s.extractionPasses -= 1;
  state.entitlements.consumed.push(mark);
  logLine(state, `🛟 Extraction Contract spent — the hired crew is away to the field.`);
  return { ok: true, state };
}

/**
 * RECOVERY HOOK — recovery completion. The recovery flow calls this when a
 * player spends an expedite on a leader in the 24-hour recovery; the timer
 * completes. Burns exactly one credit; idempotent by eventId.
 */
export function consumeRecoveryExpedite(
  state: GameState,
  eventId: string,
  now = Date.now(),
): StorePurchaseResult {
  void now;
  ensureMonetization(state);
  const s = ensureStoreOffers(state);
  if (!eventId) return { ok: false, error: "A consume requires an eventId (idempotency).", state };
  const mark = `store-use:expedite:${eventId}`;
  if (state.entitlements.consumed.includes(mark)) return { ok: true, idempotent: true, state };
  if (s.expediteCredits <= 0) {
    return { ok: false, error: "No Recovery Expedite held — the store sells them.", state };
  }
  s.expediteCredits -= 1;
  state.entitlements.consumed.push(mark);
  logLine(state, `✚ Recovery Expedite spent — the surgeons take over the recovery.`);
  return { ok: true, state };
}

// ----------------------------------------------------------------------
// FAIRNESS GUARDRAILS for this catalog (mirrors assertCatalogFair).
// ----------------------------------------------------------------------

const ALLOWED_GRANT_RESOURCES: PackResourceKey[] = [
  "supplies", "gas", "medkit", "mechkit", "armorkit", "skmech", "battery", "hazmat", "shots", "alloys",
];
const MAX_GRANT_PER_LINE = 600;

function assertGrantsFair(owner: string, grants: PackGrant[]): void {
  for (const g of grants) {
    if (g.kind === "resource") {
      if (!ALLOWED_GRANT_RESOURCES.includes(g.key)) {
        throw new Error(`${owner} grants resource "${g.key}" — not a craftable kind (packs §3.2.6).`);
      }
      if (g.amount <= 0 || g.amount > MAX_GRANT_PER_LINE) {
        throw new Error(`${owner} grant amount ${g.amount} out of budget (1–${MAX_GRANT_PER_LINE}).`);
      }
    } else if (g.kind === "currency") {
      if (g.currency !== "votives") throw new Error(`${owner} may only carry Votives as currency.`);
    } else if (g.kind === "cosmetic") {
      const c = COSMETIC_BY_ID[g.itemId];
      if (!c || c.source !== "purchasable") {
        throw new Error(`${owner} cosmetic grant ${g.itemId} must be a purchasable cosmetic.`);
      }
    } else if (g.kind !== "vehicle") {
      throw new Error(`${owner} has an unknown grant kind "${(g as { kind: string }).kind}".`);
    }
    const hit = catalogForbiddenHit(g.note);
    if (hit) throw new Error(`${owner} grant note touches forbidden power vocabulary ("${hit}").`);
  }
}

function assertCopyFair(owner: string, text: string): void {
  const hit = catalogForbiddenHit(text);
  if (hit) throw new Error(`${owner} touches forbidden power vocabulary ("${hit}").`);
}

/** Validates the store-offers catalog against the fairness rules and throws
 *  with a precise message on the first violation. Tests call this. */
export function assertStoreOffersFair(): void {
  // War bundles: honest discount, bounded contents, clean copy.
  for (const b of WAR_BUNDLES) {
    assertCopyFair(`War bundle ${b.id}`, `${b.name} ${b.blurb} ${b.playEquivalent}`);
    assertGrantsFair(`War bundle ${b.id}`, b.grants);
    const separate = bundleSeparateVotives(b);
    if (!(b.priceVotives > 0) || b.priceVotives >= separate) {
      throw new Error(`War bundle ${b.id} price ${b.priceVotives} must be positive and below its standalone sum ${separate}.`);
    }
    if (!(b.specialPriceVotives > 0) || b.specialPriceVotives >= b.priceVotives) {
      throw new Error(`War bundle ${b.id} special price ${b.specialPriceVotives} must undercut its shelf price ${b.priceVotives}.`);
    }
    // THE FLOOR (rulings 2026-11-22 §4): no derived price below the
    // contents' EARN cost — discounts eat the margin, never the earn.
    // Both prices are DERIVED (bundlePriceVotives / specialPriceVotives),
    // pinned here the way the turret derivation is pinned below: a
    // retyped price fails.
    const earn = grantsEarnVotives(b.grants);
    if (b.priceVotives < earn) {
      throw new Error(`War bundle ${b.id} price ${b.priceVotives} is below its contents' earn cost ${earn} — through the floor.`);
    }
    if (b.specialPriceVotives < earn) {
      throw new Error(`War bundle ${b.id} special price ${b.specialPriceVotives} is below its contents' earn cost ${earn} — through the floor.`);
    }
    if (b.priceVotives !== bundlePriceVotives(b.grants)) {
      throw new Error(`War bundle ${b.id} price ${b.priceVotives} is not its derived bundle price ${bundlePriceVotives(b.grants)}.`);
    }
    if (b.specialPriceVotives !== specialPriceVotives(b.grants)) {
      throw new Error(`War bundle ${b.id} special price ${b.specialPriceVotives} is not its derived special price ${specialPriceVotives(b.grants)} (the earn cost).`);
    }
  }
  // Daily pool: bundle features must name real bundles; goods specials must
  // be real discounts with bounded contents and clean copy.
  const seen = new Set<string>();
  for (const def of DAILY_SPECIAL_POOL) {
    if (seen.has(def.id)) throw new Error(`Daily special id "${def.id}" is in the pool twice.`);
    seen.add(def.id);
    if (def.kind === "bundle-feature") {
      if (!WAR_BUNDLE_BY_ID[def.bundleId]) {
        throw new Error(`Daily special ${def.id} features unknown bundle "${def.bundleId}".`);
      }
    } else {
      assertCopyFair(`Daily special ${def.id}`, `${def.name} ${def.blurb}`);
      assertGrantsFair(`Daily special ${def.id}`, def.grants);
      const separate = grantsSeparateVotives(def.grants);
      if (!(def.priceVotives > 0) || def.priceVotives >= separate) {
        throw new Error(`Daily special ${def.id} price ${def.priceVotives} must be positive and below its standalone sum ${separate}.`);
      }
      // THE FLOOR (rulings 2026-11-22 §4): a goods special is priced AT
      // its contents' earn cost — never below it, and derived, not typed.
      const earn = grantsEarnVotives(def.grants);
      if (def.priceVotives < earn) {
        throw new Error(`Daily special ${def.id} price ${def.priceVotives} is below its contents' earn cost ${earn} — through the floor.`);
      }
      if (def.priceVotives !== specialPriceVotives(def.grants)) {
        throw new Error(`Daily special ${def.id} price ${def.priceVotives} is not its derived special price ${specialPriceVotives(def.grants)} (the earn cost).`);
      }
    }
  }
  if (DAILY_SPECIAL_POOL.length < DAILY_SPECIALS_PER_DAY) {
    throw new Error("The daily pool must hold at least as many specials as a day shows.");
  }
  // The extraction deal: a service contract and a care contract. Neither
  // grants a person, a stat or a good — they are held counts, nothing more.
  for (const item of [EXTRACTION_CONTRACT, RECOVERY_EXPEDITE]) {
    assertCopyFair(`Store item ${item.id}`, `${item.name} ${item.blurb}`);
    if (!(item.priceVotives > 0)) throw new Error(`Store item ${item.id} must carry a real price.`);
  }
  // Experience packs (owner ruling 2026-10-22): held counts like the
  // extraction deal — a pack carries NO grant list at all, so it
  // structurally cannot carry a person, a good or a currency. Its copy
  // passes the same tripwire, and its numbers must stay ON THE OWNER'S
  // ANCHOR: the price is the denomination at the declared Votives rate,
  // and the experience is exactly that denomination's share of the
  // $500 full road — reprice a pack or fatten its experience and this
  // assert refuses it, because the road would no longer cost $500.
  const xpSeen = new Set<string>();
  for (const p of XP_PACKS) {
    if (xpSeen.has(p.id)) throw new Error(`Experience pack id "${p.id}" is in the catalog twice.`);
    xpSeen.add(p.id);
    assertCopyFair(`Experience pack ${p.id}`, `${p.name} ${p.blurb} ${p.playEquivalent}`);
    if (!(p.xp > 0)) throw new Error(`Experience pack ${p.id} must carry real experience.`);
    if (p.priceVotives !== p.usdValue * XP_PACK_VOTIVES_PER_USD) {
      throw new Error(
        `Experience pack ${p.id} price ${p.priceVotives} is not its $${p.usdValue} denomination at the ${XP_PACK_VOTIVES_PER_USD} Votives/$ anchor.`,
      );
    }
    if (p.xp * HERO_XP_FULL_ROAD_USD !== p.usdValue * HERO_XP_ROAD_TOTAL) {
      throw new Error(
        `Experience pack ${p.id} carries ${p.xp} experience for $${p.usdValue} — off the owner's anchor (the full ${HERO_XP_ROAD_TOTAL}-experience road costs $${HERO_XP_FULL_ROAD_USD}).`,
      );
    }
    if (Math.abs(p.roadShare - p.xp / HERO_XP_ROAD_TOTAL) > 1e-9) {
      throw new Error(`Experience pack ${p.id} roadShare ${p.roadShare} disagrees with its experience share.`);
    }
  }
  if (XP_PACKS.length !== 3) throw new Error("The experience packs are three tiers — no more, no fewer (owner 2026-10-22).");
  // The store expansion (owner 2026-10-27): turret packs are priced BY
  // THE DERIVATION (a retyped price fails here), every kind the packs
  // engine knows has exactly one shelf row, the unlock level on the card
  // is the Defense Systems contract's own number, and the copy is clean.
  const tpSeen = new Set<string>();
  for (const item of TURRET_PACK_STORE_ITEMS) {
    if (tpSeen.has(item.id)) throw new Error(`Turret pack store id "${item.id}" is on the shelf twice.`);
    tpSeen.add(item.id);
    assertCopyFair(`Turret pack ${item.id}`, `${item.name} ${item.blurb}`);
    const spec = turretPackSpec(item.kind);
    if (!spec) throw new Error(`Turret pack ${item.id} names kind "${item.kind}" — the packs engine knows no such kind.`);
    const derived = turretPackStorePriceVotives(spec.cost);
    if (item.priceVotives !== derived) {
      throw new Error(`Turret pack ${item.id} price ${item.priceVotives} is not its derived price ${derived} — pencil prices come from the derivation, not a retype.`);
    }
    if (!(item.priceVotives > 0)) throw new Error(`Turret pack ${item.id} must carry a real price.`);
    if (item.unlockLevel !== unlockLevelForKind(item.kind)) {
      throw new Error(`Turret pack ${item.id} shows unlock level ${item.unlockLevel} — the Defense Systems contract says ${unlockLevelForKind(item.kind)}.`);
    }
  }
  if (tpSeen.size !== TURRET_PACK_KINDS.length) {
    throw new Error(`The shelf carries ${tpSeen.size} turret packs for ${TURRET_PACK_KINDS.length} pack kinds — one row per kind.`);
  }
  // The medpack: the canonical id, and a price that IS its craft cost at
  // the store's supplies rate — computed in the def, pinned here.
  assertCopyFair(`Store item ${MEDPACK_STORE_ITEM.id}`, `${MEDPACK_STORE_ITEM.name} ${MEDPACK_STORE_ITEM.blurb}`);
  if (MEDPACK_STORE_ITEM.id !== "medpack") {
    throw new Error(`The medpack's store id is "${MEDPACK_STORE_ITEM.id}" — the canonical item id is "medpack" (medpacks.ts / the Trading Post registry).`);
  }
  if (MEDPACK_STORE_ITEM.priceVotives !== MEDPACK_CONFIG.craftSupplies * RESOURCE_UNIT_VOTIVES.supplies * STORE_PEG) {
    throw new Error(`The medpack's price ${MEDPACK_STORE_ITEM.priceVotives} is not its craft cost at the store's supplies rate × the peg.`);
  }
  // The strong medpack (owner's two-strength ruling): its own id, and
  // the ruling's exact relationship — twice the standard pack's price,
  // computed from its own craft cost the same way.
  assertCopyFair(`Store item ${MEDPACK_STRONG_STORE_ITEM.id}`, `${MEDPACK_STRONG_STORE_ITEM.name} ${MEDPACK_STRONG_STORE_ITEM.blurb}`);
  if (MEDPACK_STRONG_STORE_ITEM.id !== "medpack-strong") {
    throw new Error(`The strong medpack's store id is "${MEDPACK_STRONG_STORE_ITEM.id}" — the shelf names it "medpack-strong".`);
  }
  if (MEDPACK_STRONG_STORE_ITEM.priceVotives !== MEDPACK_STRENGTHS.strong.craftSupplies * RESOURCE_UNIT_VOTIVES.supplies * STORE_PEG) {
    throw new Error(`The strong medpack's price ${MEDPACK_STRONG_STORE_ITEM.priceVotives} is not its craft cost at the store's supplies rate × the peg.`);
  }
  if (MEDPACK_STRONG_STORE_ITEM.priceVotives !== 2 * MEDPACK_STORE_ITEM.priceVotives) {
    throw new Error(`The strong medpack must cost exactly twice the standard (${MEDPACK_STORE_ITEM.priceVotives}) — the ruling's relationship, everywhere.`);
  }
  // The Field Surgeon Kit: real contents, an honest bundle price.
  assertCopyFair(`Field kit ${FIELD_KIT.id}`, `${FIELD_KIT.name} ${FIELD_KIT.blurb}`);
  if (!(FIELD_KIT.medpacks >= 1)) throw new Error("The Field Surgeon Kit must carry medpacks.");
  if (!TURRET_PACK_STORE_BY_KIND[FIELD_KIT.turretPackKind]) {
    throw new Error(`The Field Surgeon Kit names turret pack kind "${FIELD_KIT.turretPackKind}" — not on the shelf.`);
  }
  const kitSeparate = fieldKitSeparateVotives();
  if (!(FIELD_KIT.priceVotives > 0) || FIELD_KIT.priceVotives >= kitSeparate) {
    throw new Error(`Field kit price ${FIELD_KIT.priceVotives} must be positive and below its separate sum ${kitSeparate}.`);
  }
  if (FIELD_KIT.priceVotives < kitSeparate * 0.5) {
    throw new Error(`Field kit price ${FIELD_KIT.priceVotives} is deeper than half its separate sum ${kitSeparate} — a misprint, not a bundle price.`);
  }
  // The featured special (owner 2026-10-27; price rule REPLACED by the
  // rulings of 2026-11-22 §4): eligibility is exactly a set of real,
  // ON-SALE standing items — a held item standing in this list fails
  // here, because the rotation would sell what the shelf refuses to.
  // Every featured price IS the item's earn cost (featuredPriceFor) —
  // positive, below shelf, and never, ever below earn: THE FLOOR.
  if (FEATURED_ELIGIBLE.length < 2) {
    throw new Error("The featured rotation needs at least two eligible items — a special that cannot move is not a rotation.");
  }
  const featSeen = new Set<string>();
  for (const item of FEATURED_ELIGIBLE) {
    if (featSeen.has(item.itemId)) throw new Error(`Featured eligibility lists "${item.itemId}" twice.`);
    featSeen.add(item.itemId);
    assertCopyFair(`Featured item ${item.itemId}`, `${item.name} ${item.blurb}`);
    if (item.kind === "turretpack" && !TURRET_PACKS_ON_SALE) {
      throw new Error(`Featured item ${item.itemId} is a turret pack — held from sale, so it cannot feature.`);
    }
    if ((item.kind === "extraction" || item.kind === "expedite") && !EXTRACTION_DEAL_ON_SALE) {
      throw new Error(`Featured item ${item.itemId} is part of the extraction deal — held from sale, so it cannot feature.`);
    }
    if (item.kind === "fieldkit" && !FIELD_KIT_ON_SALE) {
      throw new Error(`Featured item ${item.itemId} is the Field Surgeon Kit — held from sale, so it cannot feature.`);
    }
    const standing: number | undefined =
      item.kind === "medpack"
        ? MEDPACK_STORE_ITEM.priceVotives
        : item.kind === "bundle"
          ? WAR_BUNDLE_BY_ID[item.itemId]?.priceVotives
          : undefined;
    if (standing === undefined || standing !== item.listPriceVotives) {
      throw new Error(`Featured item ${item.itemId} lists ${item.listPriceVotives} — the shelf says ${standing}. Eligibility reads the shelf, never a second price.`);
    }
    const featured = featuredPriceFor(item.earnVotives);
    if (!(featured > 0) || featured >= item.listPriceVotives) {
      throw new Error(`Featured price for ${item.itemId} (${featured}) must be positive and below its shelf price ${item.listPriceVotives}.`);
    }
    if (featured < item.earnVotives) {
      throw new Error(`Featured price for ${item.itemId} (${featured}) is below its earn cost ${item.earnVotives} — through the floor.`);
    }
  }
}
