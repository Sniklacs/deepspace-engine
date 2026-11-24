// MONETIZATION SEAMS — catalog, currency ledger, entitlements, payment provider.
//
// Spec: design/monetization.md (§1–§8). This module implements the SERVER-SIDE
// seams only, exactly as the spec defines them, so a real payment provider and
// storefront can plug in later without redesign:
//   1. Catalog (Wave-1: 9 purchasable + 7 deed-earned cosmetics, 3 head-start
//      packs, 4 Votive pack sizes, 28-tier Season 0 battle pass, and — since the
//      owner's signed ruling of 2026-09-27 — the 6 speed-up sizes the store
//      sells TIME with, `TIME_TOKEN_PACKS`).
//   2. Currency ledger (Scrip earned / Votives premium; append-only, eventId-
//      idempotent, no negative balances, NO conversion path — none exists).
//   3. Entitlement hooks (grant/revoke/check; packs grant their listed contents;
//      cosmetics equip onto colony visual state; all idempotent).
//   4. Stubbed PaymentProvider (single swap point in createPaymentProvider()).
//   5. Fairness guardrails (§5/§6): assertCatalogFair() throws on any
//      power-touching content; the catalog cannot grow a bad item silently.
//   6. §8 open decisions live in MONETIZATION_CONFIG (spec defaults) — flipping
//      them later is a config edit, not a code change.
//
// This file is PURE (no node imports) so the client bundle can import it; the
// client renders balances/ownership, the server owns the truth.

import type {
  BattlePassState,
  CosmeticSlot,
  CurrencyId,
  CurrencyLedgerEntry,
  CurrencyState,
  EntitlementsState,
  GameState,
} from "./types";
// THE SELL HALF'S OWN SIZES (owner ruling signed 2026-09-27). Type-only where it
// can be, plus the three predicates the catalogue and the sale referee read: which
// sizes EXIST, which two are EARNED (never sold) and which six are SELLABLE. The
// durations themselves stay in time-tokens.ts — this module owns the price and the
// product id, that one owns the mechanic. No cycle: time-tokens.ts imports nothing
// from here.
import {
  EARNED_TIME_TOKEN_SIZES,
  grantSoldTimeToken,
  isEarnedTimeTokenSize,
  isSellableTimeTokenSize,
  isTimeTokenSize,
  SELLABLE_TIME_TOKEN_SIZES,
  timeTokenMs,
  type SellableTimeTokenSizeId,
} from "./time-tokens";
// The real payment provider (Pay Station token minting + signature-verified
// webhook). Its imports back into this file are TYPE-ONLY, so there is no
// runtime cycle and this module stays pure for the client bundle.
import { createXsollaPaymentProvider, type XsollaProviderOptions } from "./payments/xsolla-provider";
// THE XSOLLA SKUs — the ONE place they are written is payments/xsolla-catalog.ts
// (the wiring table, read from there, never typed twice). This import direction
// is safe: xsolla-catalog.ts imports nothing but account-ref, so there is no
// cycle back into this module, and `xsollaSkuFor()` throws rather than
// returning an empty id, so a token whose catalog row is missing fails at load.
import { xsollaSkuFor } from "./payments/xsolla-catalog";

// ======================================================================
// §4.1 — SEASON 0's OBJECTIVE TABLES, and the tier price DERIVED from them.
//
// These live ABOVE MONETIZATION_CONFIG on purpose: the season's pacing is a
// CONSEQUENCE of them, never a hand-set number. A tier used to cost a flat 1,000
// XP — 28,000 XP for the ladder, against the ~3,450 XP the objective tables can
// actually grant inside an 84-day season (82 XP/day at most, measured
// 2026-09-26). A pass that cannot be completed inside its own season is not a
// tuning choice but a broken promise, so the tier price below is arithmetic over
// the season's own length and its own earnable rate. Change the objective XP,
// the weekly targets, or the season's length, and the pass follows automatically.
// ======================================================================
/** Season 0's length (§4.1/§8.5: the PvE-loop season, 12 weeks — the
 *  synchronized season model, seasons.md). The battle-pass tier price below
 *  derives from this, so lengthening the season lengthens the ladder's XP
 *  cost proportionally — the pass stays completable inside its own season. */
export const SEASON0_DURATION_MS = 12 * 7 * 24 * 60 * 60 * 1000;
/** §4.1 — weekly objective targets (spec names "N expeditions / M Codices").
 *  Named once, read by the objective descriptions below and by the config. */
const WEEKLY_EXPEDITION_TARGET = 10;
const WEEKLY_CODEX_TARGET = 8;
const WEEKLY_DAILY_LIST_TARGET = 5;
/** The pass has 28 tiers (spec §4). */
export const SEASON_TIER_COUNT = 28;

// ---- daily/weekly objectives (spec §4.1; values per spec, targets above) ----
export type SeasonEventId =
  | "launch_expedition" | "study" | "craft_item" | "deploy_program" | "daily_list"
  | "expedition_complete" | "deep_site" | "codex_recovered";

export interface SeasonObjectiveDef {
  id: string;
  xp: number; // Season XP granted when the objective completes
  description: string;
}
export const DAILY_OBJECTIVES: SeasonObjectiveDef[] = [
  { id: "launch_expedition", xp: 10, description: "Launch an exploration" },
  { id: "study", xp: 5, description: "Study an Ember/Chipset in the lab" },
  // THE RE-TIME (owner-ratified 2026-09-26) retired `complete_research` here.
  // The objective assumed a research project FINISHES every day; under the
  // ratified ladder a project runs for hours to days, so the objective was
  // unachievable and the daily ceiling silently fell 55 -> 40 XP. It is replaced
  // by an ACTIVITY — starting a programme — which costs Embers and insight and
  // completes the moment the player spends them. Same XP weight (15), so the
  // daily ceiling (and therefore the DERIVED tier price below) is unchanged.
  // STANDING RULE, asserted by retime-tests: **no season objective may require
  // completing a timed build.**
  { id: "deploy_program", xp: 15, description: "Deploy a recovered programme to the colony" },
  { id: "daily_list", xp: 20, description: "Finish the daily to-do list (fires when the daily module lands)" },
  { id: "craft_item", xp: 5, description: "Craft an item in the Workshop" },
];
export const WEEKLY_OBJECTIVES: SeasonObjectiveDef[] = [
  { id: "expedition_complete", xp: 40, description: `Complete ${WEEKLY_EXPEDITION_TARGET} explorations` },
  { id: "deep_site", xp: 60, description: "Complete any deep scientific site (rad ≥ 60)" },
  { id: "codex_recovered", xp: 40, description: `Recover ${WEEKLY_CODEX_TARGET} Codices` },
  { id: "daily_list", xp: 50, description: `Reach the daily to-do list ${WEEKLY_DAILY_LIST_TARGET}× in a week (fires when the daily module lands)` },
];

/**
 * THE STANDING RULE — a season objective may never be the completion of a TIMED
 * BUILD — is enforced in `./season-guard.ts` (2026-09-27). It moved next door
 * because this file is read word by word by another guard that forbids certain
 * war-hardware vocabulary here, and the watchlist has to name one of those
 * words to be complete. `season-guard.ts` carries the full list, a `complete_`
 * prefix rule so a re-added objective cannot slip past it, and the sweep
 * `timedBuildObjectiveViolations()` over the live objective set — which
 * `retime-tests` asserts is empty today and refuses a re-addition.
 */

// ---- the measured earnable rate, and the tier price derived from it ----
/** Every daily objective, once (55 today). */
const SEASON_DAILY_XP = DAILY_OBJECTIVES.reduce((sum, o) => sum + o.xp, 0);
/** Every weekly objective, once (190 today). */
const SEASON_WEEKLY_XP = WEEKLY_OBJECTIVES.reduce((sum, o) => sum + o.xp, 0);
/**
 * What the season's objectives can grant in one day, at most: every daily
 * objective plus the weeklies spread across the week. THE input the pacing is
 * derived from — 55 + 190/7 ≈ 82 XP/day today, and the number that must be
 * re-measured if a pacing change alters what a day of play can earn.
 */
export const SEASON_EARNABLE_XP_PER_DAY = SEASON_DAILY_XP + SEASON_WEEKLY_XP / 7;
/** The season expressed in days, read from its own declared length (84 today). */
export const SEASON_DURATION_DAYS = SEASON0_DURATION_MS / 86_400_000;
/**
 * Headroom policy — deliberately a SHARE, not an XP number: the whole ladder
 * costs this much of everything a perfect season could grant, so a player can
 * miss half the objectives (a week away, a bad run, a slower re-timed loop) and
 * still clear every tier.
 */
export const SEASON_LADDER_SHARE = 0.5;
/** XP the full ladder — tier 1 through tier 28 — costs. */
export const SEASON_FULL_LADDER_XP = Math.floor(
  SEASON_EARNABLE_XP_PER_DAY * SEASON_DURATION_DAYS * SEASON_LADDER_SHARE,
);
/**
 * XP per tier, DERIVED. `tierFromXp` reaches tier N at (N − 1) × this, so the
 * full ladder costs SEASON_FULL_LADDER_XP — inside the season by construction.
 * Never hand-set this again: a hard-coded tier price is what went stale here.
 */
export const SEASON_XP_PER_TIER = Math.max(
  1,
  Math.floor(SEASON_FULL_LADDER_XP / (SEASON_TIER_COUNT - 1)),
);

// ======================================================================
// §8 — OPEN DECISIONS AS CONFIG (spec defaults; owner confirmation pending).
// ======================================================================
export const MONETIZATION_CONFIG = {
  // §8.1 — currency display names (spec recommendation). Alternates for
  // Votives: Veritas / Lumen / Relics. Swapping is a strings change only.
  currencyNames: { scrip: "Scrip", votives: "Votives" } as const,
  votiveNameAlternates: ["Veritas", "Lumen", "Relics"] as const,
  // §2.1/§8.8 — pricing anchor. OWNER LAW 2026-11-13: 1 Votive = half a
  // cent, $1 = 200 Votives, FLAT — the same anchor as the time-token minute.
  // The pack sizes below are struck at it; USD-denominated spend prices
  // (the XP packs) are swept against it.
  votivesPerUsd: 200,
  // §1.3/§8.2 — NO premium↔earned conversion, ever. This flag documents the
  // locked recommendation (owner sign-off pending); there is deliberately NO
  // conversion code path in this module (a guardrail test asserts the absence).
  allowScripVotiveConversion: false,
  // §5/§8.3 — no randomized purchases at all (no cosmetic loot boxes either).
  allowRandomizedPurchases: false,
  // §4.1/§8.4 — purchased passes never expire (Halo principle); unclaimed
  // season items return (DRG). No expiry field exists on pass entitlements.
  passesNeverExpire: true,
  // §4.1/§8.5 — Season 0 runs the PvE loop. 12 weeks, the synchronized
  // season model — named once above, because the season's LENGTH is an input
  // to the tier price.
  season0Id: "s0_the_shattering",
  season0DurationMs: SEASON0_DURATION_MS,
  // §3.3/§8.6 — the single gray area: packs may carry at most ~2 days of casual
  // earned income as Scrip. Wave-1 packs carry ZERO Scrip (spec §3.1 lists
  // none); this is the hard server-side lifetime cap if a pack ever does.
  maxScripPerPack: 200,
  // §8.6 — the storefront went LIVE on 2026-10-01 at the owner's order
  // ("flipper on"): Xsolla Pay Station is wired, catalog/ledger/entitlements
  // were already running underneath.
  storefrontEnabled: true,
  // §2.2 — deed cosmetics may appear in the shop as commemorative DISPLAY
  // (viewable, never buyable).
  deedDisplayInShop: true,
  // §7.5 — Season pacing, DERIVED (never hand-set again): a tier costs
  // SEASON_XP_PER_TIER, computed above from the season's length and the XP its
  // own objective tables can grant. Re-time the economy (season length,
  // objective XP, weekly targets) and this follows, so the pass can never again
  // be uncompletable inside its own season.
  seasonXpPerTier: SEASON_XP_PER_TIER,
  // §4.1 — weekly objective targets (spec names "N expeditions / M Codices";
  // these are the values, calibratable). Named above; the tier price above is
  // derived from the XP they are worth.
  weeklyExpeditionTarget: WEEKLY_EXPEDITION_TARGET,
  weeklyCodexTarget: WEEKLY_CODEX_TARGET,
  weeklyDailyListTarget: WEEKLY_DAILY_LIST_TARGET,
  // §2.2 D4 — pre-Cradle-tiers threshold: total research completions ≥ N
  // ("N to balance"; owner/balance team calibrate).
  d4ResearchCompletions: 12,
} as const;

// ======================================================================
// CATALOG — Wave-1 cosmetics (spec §2).
// ======================================================================
export type CosmeticSource = "purchasable" | "deed";

export interface CosmeticDef {
  id: string;
  name: string;
  slot: CosmeticSlot;
  source: CosmeticSource;
  blurb: string;
  // Purchasable cosmetics carry a Votive price; deed cosmetics never do.
  priceVotives?: number;
  // Deed items name the deed that earns them (D1–D7; spec §2.2).
  deedId?: string;
  // The seam where a real provider SKU will live. Empty until payments are
  // wired (spec §7.3); the storefront maps skuId -> provider SKU at launch.
  providerSkuId?: string;
}

export const COSMETICS: CosmeticDef[] = [
  // ---- §2.1 Purchasable (9) — Votives only, pure appearance ----
  { id: "the-observatory-hull", name: "The Observatory Hull", slot: "cradleFacade", source: "purchasable", priceVotives: 850, providerSkuId: "", blurb: "Observatory brass-and-glass exterior; Grays-adjacent aesthetic, no faction lock." },
  { id: "basalt-citadel", name: "Basalt Citadel", slot: "cradleFacade", source: "purchasable", priceVotives: 750, providerSkuId: "", blurb: "Dark volcanic stone with fissure glow; pairs with site lighting." },
  { id: "the-long-vigil", name: "The Long Vigil", slot: "banner", source: "purchasable", priceVotives: 450, providerSkuId: "", blurb: "Banner flown on your exploration column — the most-seen cosmetic slot." },
  { id: "emberline", name: "Emberline", slot: "vehicleTrim", source: "purchasable", priceVotives: 350, providerSkuId: "", blurb: "Ember-orange racing trim + lamp pattern; per-vehicle cosmetic slot." },
  { id: "votive-bell", name: "Votive Bell", slot: "shrineMotif", source: "purchasable", priceVotives: 400, providerSkuId: "", blurb: "Shrine hanging-bell lighting; rings subtly on shrine daily resets." },
  { id: "the-archivists-duster", name: "The Archivist's Duster", slot: "leaderGarb", source: "purchasable", priceVotives: 800, providerSkuId: "", blurb: "Worn-leather-and-glass duster for your appointed Leader." },
  { id: "the-sundered-ring", name: "The Sundered Ring", slot: "sigilFrame", source: "purchasable", priceVotives: 300, providerSkuId: "", blurb: "Fragmented-ring frame around the colony emblem." },
  { id: "star-atlas-cloth", name: "Star Atlas Cloth", slot: "banner", source: "purchasable", priceVotives: 450, providerSkuId: "", blurb: "Star-chart appliqué banner; Nav-themed." },
  { id: "scaffold-bastion", name: "Scaffold Bastion", slot: "cradleFacade", source: "purchasable", priceVotives: 650, providerSkuId: "", blurb: "Builder-chic: structural beams, cranes, hazard striping." },
  // ---- §2.2 Deed-earned (7) — NEVER purchasable, ever ----
  { id: "first-light-sigil", name: "First Light Sigil", slot: "sigilFrame", source: "deed", deedId: "deed_first_clean", blurb: "First clean recovery — first exploration that returns with zero corrupted fragments gathered." },
  { id: "frontier-banner", name: "Frontier Banner", slot: "banner", source: "deed", deedId: "deed_frontier", blurb: "Pushed frontier — first colony on the server to reach the deepest scientific site zone." },
  { id: "cleansed-hull", name: "Cleansed Hull", slot: "cradleFacade", source: "deed", deedId: "deed_purify", blurb: "Purified a site/zone — first corrupted ruin cleared (tees up the Oracle purity layer)." },
  { id: "the-visionarys-robes", name: "The Visionary's Robes", slot: "leaderGarb", source: "deed", deedId: "deed_tier3_research", blurb: "Milestone — Cradle reaches Tier III (pre-Cradle-tiers: research completions ≥ N)." },
  { id: "wardens-livery", name: "Warden's Livery", slot: "vehicleTrim", source: "deed", deedId: "deed_l5_specialized", blurb: "A Leader reaches L5 with a specialization chosen." },
  { id: "wheel-of-years", name: "Wheel of Years", slot: "shrineMotif", source: "deed", deedId: "deed_30day_devotion", blurb: "30-day daily devotion streak — the retention loop's crown." },
  { id: "the-contribution-ring", name: "The Contribution Ring", slot: "sigilFrame", source: "deed", deedId: "deed_contribution_award", blurb: "Server Contribution Award — one per server per cycle." },
];

export const COSMETIC_BY_ID = Object.fromEntries(COSMETICS.map((c) => [c.id, c])) as Record<string, CosmeticDef>;

export const PURCHASABLE_COSMETICS = COSMETICS.filter((c) => c.source === "purchasable");
export const DEED_COSMETICS = COSMETICS.filter((c) => c.source === "deed");

/** §2.3 Votive pack sizes (Cradle Ledger) — the premium-currency IAP table.
 *  OWNER LAW 2026-11-13 (re-called live 2026-11-14): 1 Votive = half a cent,
 *  $1 = 200, FLAT — 1,000 / 2,000 / 4,000 / 8,000 at the four standing price
 *  points, and NO bonus amounts anywhere (the old trickle bonuses — +80 /
 *  +300 / +800 — are struck; `bonus` stays on the type at 0 so a pack can
 *  never quietly grow one back without a diff showing it). Pack names are
 *  unchanged: none of them ever named an amount. */
export interface VotivePackDef {
  id: string;
  name: string;
  votives: number; // base
  bonus: number; // trickle bonus — owner law 2026-11-13: always 0, no bonuses
  priceUsd: number;
  providerSkuId: string; // "" until payments are wired
}
export const VOTIVE_PACKS: VotivePackDef[] = [
  { id: "Votive-small", name: "Small Offering", votives: 1000, bonus: 0, priceUsd: 4.99, providerSkuId: "" },
  { id: "votive-steady", name: "Steady Devotion", votives: 2000, bonus: 0, priceUsd: 9.99, providerSkuId: "" },
  { id: "votive-grand", name: "Grand Vow", votives: 4000, bonus: 0, priceUsd: 19.99, providerSkuId: "" },
  { id: "votive-circuit", name: "The Complete Circuit", votives: 8000, bonus: 0, priceUsd: 39.99, providerSkuId: "" },
];

// ======================================================================
// HEAD-START PACKS (spec §3) — every grant is on the earnable curve.
// ======================================================================

// Resource keys packs may carry = exactly the craftable resource kinds (the
// "everything in a pack is also craftable with Scrip" rule, §1.1/§3.2.6).
export type PackResourceKey =
  | "supplies" | "gas" | "medkit" | "mechkit" | "armorkit" | "skmech" | "battery" | "hazmat" | "shots" | "alloys";

export type PackGrant =
  | { kind: "resource"; key: PackResourceKey; amount: number; note: string }
  | { kind: "currency"; currency: "votives"; amount: number; note: string }
  | { kind: "cosmetic"; itemId: string; note: string } // entitlement via cosmetic id
  | { kind: "vehicle"; vehicleId: string; note: string }; // ownership flag; model later

export interface HeadStartPackDef {
  id: string;
  name: string;
  priceUsd: number;
  providerSkuId: string; // "" until payments are wired
  blurb: string;
  playEquivalent: string; // a plain comparison to play, e.g. "≈ one week of steady explorations"
  scrip: number; // Scrip-in-pack supply grant (§3.3) — hard-capped; 0 for Wave-1
  grants: PackGrant[];
}

export const HEAD_START_PACKS: HeadStartPackDef[] = [
  {
    id: "scavengers-kit",
    name: "Scavenger's Kit",
    priceUsd: 4.99,
    providerSkuId: "",
    blurb: "Base supplies bundle, fuel for the first convoys, a basic gear set, battery packs and support shots, and a first offering of Votives.",
    playEquivalent: "≈ one week of steady explorations at a casual pace",
    scrip: 0, // §3.1 lists no Scrip for this pack (and §3.3 caps it at 200 anyway)
    grants: [
      { kind: "resource", key: "supplies", amount: 150, note: "base supplies bundle (materials for ~10 crafts)" },
      { kind: "resource", key: "gas", amount: 24, note: "fuel for ~6 explorations" },
      { kind: "resource", key: "medkit", amount: 1, note: "basic gear set (tier-1 schematics included)" },
      { kind: "resource", key: "mechkit", amount: 1, note: "basic gear set — mechanics kit" },
      { kind: "resource", key: "armorkit", amount: 1, note: "basic gear set — armor kit" },
      // STORE PASS 2026-11-22 (rulings §10): topped up to FULL tag value
      // at the pegged shelf prices (contents 1,014 V ≥ $4.99 × 200) with
      // sellable goods only — battery packs and support shots join.
      { kind: "resource", key: "battery", amount: 10, note: "battery packs — quiet running" },
      { kind: "resource", key: "shots", amount: 4, note: "radiation support shots" },
      { kind: "currency", currency: "votives", amount: 150, note: "Votives" },
    ],
  },
  {
    id: "expeditionary-kit",
    name: "Exploration Kit",
    priceUsd: 9.99,
    providerSkuId: "",
    blurb: "A crafted gear set, double fuel and supplies, battery packs, hazmat suits and support shots for the road out, and a deeper offering of Votives.",
    // COPY FIXED (store pass 2026-11-22, rulings §10): this line used to
    // promise "or Cradle Tier 2" — a step that costs warplate and
    // Codices, neither of which this kit carries or may carry. Copy may
    // never promise what the contents cannot pay.
    playEquivalent: "≈ two weeks of a deliberate player's stores and gear, in hand on day one",
    scrip: 0,
    grants: [
      // Spec §3.1: "crafted tier-2 gear set (armor + tool, no stat beyond craftable
      // tier-2)". Mapped to the current craft kinds armorkit (armor) + mechkit
      // (tool); re-mapped when the real gear tiering lands (IMPLEMENTATION-NOTES).
      { kind: "resource", key: "armorkit", amount: 2, note: "crafted tier-2 gear set — armor" },
      { kind: "resource", key: "mechkit", amount: 2, note: "crafted tier-2 gear set — tool" },
      { kind: "resource", key: "gas", amount: 48, note: "2× fuel (vs Scavenger's Kit base)" },
      { kind: "resource", key: "supplies", amount: 300, note: "2× supplies (vs Scavenger's Kit base)" },
      // STORE PASS 2026-11-22 (rulings §10): topped up to FULL tag value
      // at the pegged shelf prices (contents 2,022 V ≥ $9.99 × 200) with
      // sellable goods only — battery, hazmat and shots join; no war
      // materials, ever (rulings §6).
      { kind: "resource", key: "battery", amount: 20, note: "battery packs — quiet running" },
      { kind: "resource", key: "hazmat", amount: 4, note: "hazmat suits" },
      { kind: "resource", key: "shots", amount: 4, note: "radiation support shots" },
      { kind: "currency", currency: "votives", amount: 300, note: "Votives" },
    ],
  },
  {
    // HELD FROM SALE (store pass 2026-11-22, rulings §10): 69% of this
    // pack's $12.99 tag is the base_cart vehicle — unbuilt and carrying
    // no price anywhere — so its Xsolla row is enabled:false and the
    // storefront cannot offer it. The definition stays for the day the
    // vehicle is built and priced; nothing sells an unbuilt vehicle.
    id: "long-haul-cart",
    name: "Long-Haul Cart",
    priceUsd: 12.99,
    providerSkuId: "",
    blurb: "A base vehicle with the Emberline trim, plus Votives.",
    playEquivalent: "≈ what a colony reaches in its second week",
    scrip: 0,
    grants: [
      { kind: "vehicle", vehicleId: "base_cart", note: "base cart (the vehicle model arrives with the vehicle module)" },
      { kind: "cosmetic", itemId: "emberline", note: "Emberline trim — appearance" },
      { kind: "currency", currency: "votives", amount: 450, note: "Votives" },
    ],
  },
  {
    // THE QUARTERMASTER'S RESERVE (owner, 2026-11-22 — "put it in";
    // rulings §11): the luxury pack. Everyday goods, deep — the whole
    // working shelf in one crate — for the player who has money and no
    // time: everything in it earns cheaper in the game, and that is the
    // point. NO war materials (rulings §6) and NO fitted piece in v1
    // (fitting pricing is its own pencil). Contents at the pegged shelf
    // prices total 4,108 V against the $19.99 tag (3,998 V) — full
    // value, asserted in store-expansion.test.ts. Its Xsolla SKU was
    // registered in the Publisher catalog on 2026-11-24 ($19.99, status
    // Available) and its catalog row flipped enabled the same day.
    id: "quartermasters-reserve",
    name: "The Quartermaster's Reserve",
    priceUsd: 19.99,
    providerSkuId: "",
    blurb: "The working shelf, stocked deep in one crate: colony stores, fuel, battery packs, the field kits, hazmat suits, support shots and skilled mechanics — everything a colony burns through in a hard season. No war materials: those are earned, or picked up on the battlefield.",
    playEquivalent: "≈ a driven colony's gathering across a long season — without the gathering",
    scrip: 0,
    grants: [
      { kind: "resource", key: "supplies", amount: 500, note: "colony stores" },
      { kind: "resource", key: "gas", amount: 80, note: "fuel for the column" },
      { kind: "resource", key: "battery", amount: 60, note: "battery packs — quiet running" },
      { kind: "resource", key: "medkit", amount: 10, note: "field medicine kits" },
      { kind: "resource", key: "mechkit", amount: 10, note: "mechanics kits" },
      { kind: "resource", key: "armorkit", amount: 10, note: "armor kits" },
      { kind: "resource", key: "hazmat", amount: 8, note: "hazmat suits" },
      { kind: "resource", key: "shots", amount: 10, note: "radiation support shots" },
      { kind: "resource", key: "skmech", amount: 8, note: "skilled mechanics sets" },
    ],
  },
];

export const PACK_BY_ID = Object.fromEntries(HEAD_START_PACKS.map((p) => [p.id, p])) as Record<string, HeadStartPackDef>;
// ======================================================================
// SPEED-UP PACKS — THE SELL HALF OF TIME TOKENS (owner ruling SIGNED 2026-09-27).
// ======================================================================
// OWNER, VERBATIM (2026-09-27): "Yes — approve the speed-up sentence as written:
// speed-ups are sold, they compress one timer by at most 3.5×, and grant no
// resource, no strength, no scored currency and no season tier. That's my
// sign-off, go build it." And on what is NOT for sale: "don't sell the one minute
// or the 5 minutes speed UPS — we will let the player gain those through functions
// like daily rewards like in the devotion thing."
//
// WHAT THESE SEVEN ROWS ARE. One per SELLABLE size, shaped exactly like VOTIVE_PACKS
// and HEAD_START_PACKS above: an id, a name, a token count, a price and a product id. The
// durations and the earned/sellable split live in time-tokens.ts (`TIME_TOKEN_SIZES`,
// `SELLABLE_TIME_TOKEN_SIZES`); what a token does to a timer — one timer, at most
// 3.5×, floored at MIN_TIMER_FRACTION, and nothing else — lives there too. A pack
// row here can grant nothing at all, because it carries no `grants` payload: the
// speed-up's ENTIRE effect is time, and `time-token-tests` §A/§D assert that.
//
// THE PRODUCT ID AND WHERE IT LANDS: `TIME_TOKEN_PACKS[*].providerSkuId` below.
// WIRED 2026-09-27 as Stripe products, REWIRED 2026-09-30 as Xsolla catalog
// rows: each row's `providerSkuId` is filled from the one place the SKU is
// written, `payments/xsolla-catalog.ts`. `timeTokenSaleRefusal(sizeId)` still
// refuses a size whose SKU is missing, BY NAME: no sale, no default to a guess,
// no silent fall-through. A sellable size whose `providerSkuId` were left empty
// would STILL refuse, which is the property the six rows' absence used to carry
// and a test still asserts.
//
// AND THE SHOP IS OPEN: `MONETIZATION_CONFIG.storefrontEnabled` went true on
// 2026-10-01 (see the config above) and every purchase route stays gated on
// it (api.ts gates the handlers). These rows are the tokens' catalogue; the
// checkout half is the storefront's Time Tokens shelf (StorefrontOverlay.tsx),
// which renders each row with a buy control through the Xsolla seam, and the
// catalog rows' `enabled` flags (payments/xsolla-catalog.ts) are the sell
// switch the shelf and the mint both read.
export interface TimeTokenPackDef {
  id: string; // catalogue id: "time-token-<sizeId>"
  sizeId: SellableTimeTokenSizeId; // the SIZE this row sells
  name: string; // English PACK label ("20 × Half-Hour Tokens"); the store UI shows it as-is
  tokenName: string; // English label for ONE token of this size ("Half-Hour Token")
  count: number; // TOKENS ONE PURCHASE GRANTS (owner law 2026-11-24 — the $2.99 minimum buy)
  priceUsd: number; // PACK price: $2.99 under the minimum-buy law, else the unit price (asserted below)
  providerSkuId: string; // THE Xsolla SKU, read from payments/xsolla-catalog.ts
}
/** The empty product id, named once so a refusal can point at it. A row may still
 *  carry it — that is how "we have no Xsolla SKU for this size" is stated — and
 *  the sale referee refuses such a row by name. */
export const TIME_TOKEN_PRODUCT_ID_UNSET = "";
/** OWNER LAW 2026-11-13 — the UNIT value of time: half a penny per minute,
 *  flat. This rate never moved; what changed on 2026-11-24 is the SHELF —
 *  see TIME_TOKEN_MIN_PURCHASE_USD below. */
export const TIME_TOKEN_UNIT_USD_PER_MINUTE = 0.005;
/** OWNER LAW 2026-11-24 — THE $2.99 MINIMUM BUY. No token purchase rings
 *  under $2.99: a size whose unit price is below the minimum sells as a
 *  PACK of ceil($2.99 ÷ unit) tokens at $2.99; a size at or above the
 *  minimum sells singly at its unit price. The tokens themselves are
 *  unchanged — one token still compresses ONE timer; a pack just lands
 *  several of them in the player's stores. */
export const TIME_TOKEN_MIN_PURCHASE_USD = 2.99;
/** The unit price of ONE token of a size, at the flat Nov 13 rate. */
export function timeTokenUnitUsd(sizeId: string): number {
  return TIME_TOKEN_UNIT_USD_PER_MINUTE * (timeTokenMs(sizeId) / 60_000);
}
export const TIME_TOKEN_PACKS: TimeTokenPackDef[] = [
  // OWNER LAW 2026-11-13 — TIME COSTS HALF A PENNY PER MINUTE, FLAT. That
  // is the UNIT value of every token below, and it still is; the old
  // falling-$/hour ladder ($2.99 → $24.99) stays struck.
  // OWNER LAW 2026-11-24 — THE $2.99 MINIMUM BUY, laid over the flat rate:
  // sizes under $2.99 a token sell as packs of ceil($2.99 ÷ unit) at $2.99
  // (30m ×20 · 1h ×10 · 2h ×5 · 8h ×2); sizes at or over it sell singly at
  // unit price (12h $3.60 · 24h $7.20 · 48h $14.40). assertCatalogFair
  // pins both laws together so no rung can drift off either. The 2h row
  // (owner order 2026-10-27, the rung the shelf was missing) is on sale.
  { id: "time-token-30m", sizeId: "30m", name: "20 × Half-Hour Tokens", tokenName: "Half-Hour Token", count: 20, priceUsd: 2.99, providerSkuId: xsollaSkuFor("time-token-30m") },
  { id: "time-token-1h", sizeId: "1h", name: "10 × One-Hour Tokens", tokenName: "One-Hour Token", count: 10, priceUsd: 2.99, providerSkuId: xsollaSkuFor("time-token-1h") },
  { id: "time-token-2h", sizeId: "2h", name: "5 × Two-Hour Tokens", tokenName: "Two-Hour Token", count: 5, priceUsd: 2.99, providerSkuId: xsollaSkuFor("time-token-2h") },
  { id: "time-token-8h", sizeId: "8h", name: "2 × Eight-Hour Tokens", tokenName: "Eight-Hour Token", count: 2, priceUsd: 2.99, providerSkuId: xsollaSkuFor("time-token-8h") },
  { id: "time-token-12h", sizeId: "12h", name: "Twelve-Hour Token", tokenName: "Twelve-Hour Token", count: 1, priceUsd: 3.60, providerSkuId: xsollaSkuFor("time-token-12h") },
  { id: "time-token-24h", sizeId: "24h", name: "Day Token", tokenName: "Day Token", count: 1, priceUsd: 7.20, providerSkuId: xsollaSkuFor("time-token-24h") },
  { id: "time-token-48h", sizeId: "48h", name: "Two-Day Token", tokenName: "Two-Day Token", count: 1, priceUsd: 14.40, providerSkuId: xsollaSkuFor("time-token-48h") },
];
export const TIME_TOKEN_PACK_BY_ID = Object.fromEntries(TIME_TOKEN_PACKS.map((p) => [p.id, p])) as Record<string, TimeTokenPackDef>;
/** The catalogue id of a size's row — one formula, so a lookup cannot miss. */
export function timeTokenPackId(sizeId: string): string {
  return `time-token-${sizeId}`;
}
/** The catalogue row for a size, or undefined when nothing sells it
 *  (`1m`/`5m` — the earned sizes — never have a row). */
export function timeTokenPack(sizeId: string): TimeTokenPackDef | undefined {
  return TIME_TOKEN_PACK_BY_ID[timeTokenPackId(sizeId)];
}
/** The owner's PACK price for a size in USD — what one purchase of that
 *  size costs — or 0 when nothing sells it. (One TOKEN's value is
 *  `timeTokenUnitUsd`.) */
export function timeTokenPriceUsd(sizeId: string): number {
  return timeTokenPack(sizeId)?.priceUsd ?? 0;
}
export interface TimeTokenSaleRefusal {
  /** A catalogue key the UI renders in the player's own language. */
  errorKey: string;
  /** The same refusal, plainly, for the log and the operator. */
  error: string;
}
/**
 * WHY THIS SIZE CANNOT BE SOLD — `null` means the catalogue offers it.
 *
 * EVERY sell-side surface must consult this before it offers a size, and it is the
 * reason the six sizes could land in the build with no product id invented:
 *
 *   1. an id this build does not define        -> time.refusedSize
 *   2. the two EARNED sizes ("1m", "5m")       -> time.earnedOnly, never sold
 *   3. a sellable size with no catalogue row   -> store.notForSale
 *   4. a sellable size whose product id is
 *      still `TIME_TOKEN_PRODUCT_ID_UNSET`     -> store.notForSale, BY NAME
 *
 * A refusal here is a REFUSAL TO SELL, not a message: this function grants nothing
 * and has no purchase path behind it. Money still needs the Xsolla project, the
 * secret key and the `storefrontEnabled` flip — the owner's step, not this module's.
 */
export function timeTokenSaleRefusal(sizeId: string): TimeTokenSaleRefusal | null {
  if (!isTimeTokenSize(sizeId)) {
    return { errorKey: "time.refusedSize", error: `Unknown time-token size "${sizeId}" — nothing sells it.` };
  }
  if (isEarnedTimeTokenSize(sizeId)) {
    return {
      errorKey: "time.earnedOnly",
      error: `The ${sizeId} token is never sold — the daily Devotion pays it (owner, 2026-09-27).`,
    };
  }
  const row = timeTokenPack(sizeId);
  if (!row) {
    return { errorKey: "store.notForSale", error: `No catalogue row sells the ${sizeId} token.` };
  }
  if (!row.providerSkuId) {
    return {
      errorKey: "store.notForSale",
      error: `The ${sizeId} token has no Xsolla SKU yet (${row.id}.providerSkuId is empty) — refused by name rather than sold without one.`,
    };
  }
  return null;
}
/** Every size the catalogue offers with a price AND a product id. Empty today —
 *  all six product ids are unset — and it is read from the rows, never assumed. */
export function sellableTimeTokenSizes(): string[] {
  return TIME_TOKEN_PACKS.filter((p) => !!p.providerSkuId).map((p) => p.sizeId);
}

// ======================================================================
// TIME-TOKEN BUNDLES — SEVERAL TOKENS, ONE PURCHASE (owner order
// 2026-10-27: "do the bundles"). A bundle is a catalogue row like a pack
// row — an id, a name, a price, a product id — whose contents are COUNTS
// OF SELLABLE SIZES and nothing else: no grants payload, no resources, no
// strength. A verified purchase lands each token through the SAME
// purchase door a single token uses (`grantSoldTimeToken`, one call per
// token, each with its own ledger eventId under the purchase's), so a
// bundle token is indistinguishable from a singly-bought one once held.
//
// PRICES ARE PENCIL (owner grades before anything sells): each is struck
// at ≈75% of the contents' buy-separately sum — the store's own bundle
// rate, the one the War Bundles are priced at (store-offers.ts: shelf ≈
// 75% of standalone sum) — and both Xsolla rows are DRAFT
// (`enabled: false`) until graded: recognised by the webhook, never
// offered in the storefront, never minted.
// ======================================================================
export interface TimeTokenBundleDef {
  id: string; // catalogue id: "time-token-bundle-<slug>"
  name: string; // English label; the store UI keys it
  /** Tokens the purchase lands, by sellable size. TIME ONLY. */
  contents: Partial<Record<SellableTimeTokenSizeId, number>>;
  priceUsd: number; // PENCIL — ≈75% of the contents' separate sum (asserted)
  providerSkuId: string; // THE Xsolla SKU, read from payments/xsolla-catalog.ts
}

export const TIME_TOKEN_BUNDLES: TimeTokenBundleDef[] = [
  {
    id: "time-token-bundle-field-set",
    name: "Field Chronometer Set",
    // 30m + 1h + 2h + 8h = 11½ hours of token time.
    // Separate at UNIT value (flat law 2026-11-13): $0.15 + $0.30 + $0.60
    // + $2.40 = $3.45 → $2.59 = 75.1%.
    contents: { "30m": 1, "1h": 1, "2h": 1, "8h": 1 },
    priceUsd: 2.59,
    providerSkuId: xsollaSkuFor("time-token-bundle-field-set"),
  },
  {
    id: "time-token-bundle-campaign-vault",
    name: "Campaign Chronometer Vault",
    // 24h ×2 + 48h = 96 hours of token time.
    // Separate at UNIT value (flat law 2026-11-13): $7.20 ×2 + $14.40
    // = $28.80 → $21.60 = 75.0%.
    contents: { "24h": 2, "48h": 1 },
    priceUsd: 21.60,
    providerSkuId: xsollaSkuFor("time-token-bundle-campaign-vault"),
  },
];

export const TIME_TOKEN_BUNDLE_BY_ID = Object.fromEntries(TIME_TOKEN_BUNDLES.map((b) => [b.id, b])) as Record<string, TimeTokenBundleDef>;

/** The buy-separately total of a bundle's contents, in USD — the
 *  discount's denominator. Contents are valued at the UNIT price of one
 *  token (the flat Nov 13 rate, `timeTokenUnitUsd`), never retyped and
 *  never the pack shelf price: since the Nov 24 minimum-buy law a pack's
 *  price buys several tokens, so valuing contents by the pack price
 *  would count the minimum buy once per token. */
export function timeTokenBundleSeparateUsd(bundle: TimeTokenBundleDef): number {
  let total = 0;
  for (const [sizeId, count] of Object.entries(bundle.contents)) {
    total += timeTokenUnitUsd(sizeId) * (count ?? 0);
  }
  return total;
}

// ======================================================================
// BATTLE PASS — Season 0 "The Shattering" (spec §4). PvE-loop season: 28
// tiers, free + premium tracks side by side, no tier skips ever.
// ======================================================================

export type TrackRewardKind = "scrip" | "votives" | "cosmetic" | "sigil" | "convenience" | "capstone_deed" | "showcase";

export interface TrackReward {
  kind: TrackRewardKind;
  label: string;
  amount?: number; // scrip / votives / sigil count
  item?: SeasonalCosmetic; // cosmetic / capstone / showcase
  itemId?: string; // convenience item id
}

export interface SeasonalCosmetic {
  id: string;
  name: string;
  slot: CosmeticSlot;
}

export interface BattlePassTier {
  tier: number; // 1..28
  free: TrackReward;
  premium: TrackReward; // strictly cosmetic/convenience (spec §4.3)
}

// Season-earned cosmetics are NOT Wave-1 shop items — they live here so the
// pass can grant them through the same entitlement service. Unclaimed ones
// return to the shop after the season (FOMO guard, §4.3).
function seasonCosmetic(id: string, name: string, slot: CosmeticSlot): SeasonalCosmetic {
  return { id, name, slot };
}
const sc = seasonCosmetic;
export const SEASON_COSMETICS: SeasonalCosmetic[] = [
  sc("s0-facade-brass", "Season Sigil Brass Facade", "cradleFacade"),
  sc("s0-banner-shatterline", "Shatterline Banner", "banner"),
  sc("s0-facade-emberglass", "Emberglass Facade", "cradleFacade"),
  sc("s0-trim-chorusglass", "Chorus-Glass Trim", "vehicleTrim"),
  sc("s0-motif-stormglass", "Stormglass Shrine Motif", "shrineMotif"),
  sc("s0-garb-cartographer", "The Cartographer's Coat", "leaderGarb"),
  sc("s0-facade-refractory", "Refractory Veil Facade", "cradleFacade"),
  sc("s0-banner-longlight", "Long-Light Banner", "banner"),
  sc("s0-garb-trenchcrown", "Trench-Crown Garb", "leaderGarb"),
  sc("s0-facade-kilnhull", "Kiln-Hull Facade", "cradleFacade"),
  sc("s0-motif-watchtower", "Watch-Tower Motif", "shrineMotif"),
  sc("s0-banner-archive", "Archive Banner", "banner"),
  sc("s0-facade-foundrysaint", "Foundry-Saint Facade", "cradleFacade"),
  sc("s0-garb-farcall", "Far-Call Garb", "leaderGarb"),
  sc("s0-trim-lanternline", "Lantern-Line Trim", "vehicleTrim"),
  sc("s0-facade-oraclecourt", "Oracle Court Facade", "cradleFacade"),
  sc("s0-facade-lastlight", "Last-Light Facade", "cradleFacade"),
  sc("s0-motif-wardenswatch", "Warden's Watch Motif", "shrineMotif"),
  // Free-track earnable variants (never power; earnable-only).
  sc("s0-banner-ashenveil", "Ashen Veil Banner", "banner"),
  sc("s0-trim-dustfall", "Dustfall Trim", "vehicleTrim"),
  sc("s0-sigil-cinder", "Cinder Sigil Frame", "sigilFrame"),
  sc("s0-garb-shatterglass", "Shatterglass Garb", "leaderGarb"),
  sc("s0-palette-fieldash", "Field Ash Palette", "palette"),
  sc("s0-palette-rustline", "Rustline Palette", "palette"),
  sc("s0-banner-sunderedfield", "Sundered Field Banner", "banner"),
  sc("s0-sigil-bone", "Bone-Sigil Frame", "sigilFrame"),
  // Capstones.
  sc("s0-banner-shatterlands", "Shatterlands Banner", "banner"), // free capstone (deed-earned proof)
  sc("s0-facade-lastcandle", "The Last Candle Facade", "cradleFacade"), // premium showcase
];
export const SEASON_COSMETIC_BY_ID = Object.fromEntries(SEASON_COSMETICS.map((c) => [c.id, c])) as Record<string, SeasonalCosmetic>;

// Convenience items (premium track): zero gameplay effect.
export const CONVENIENCE_ITEMS: Record<string, { id: string; name: string; note: string }> = {
  "preset-slot-1": { id: "preset-slot-1", name: "Premium Cosmetic Preset Slot", note: "an extra saved cosmetic loadout — zero gameplay effect" },
  "preset-slot-2": { id: "preset-slot-2", name: "Premium Cosmetic Preset Slot II", note: "another saved cosmetic loadout — zero gameplay effect" },
  "archive-palette": { id: "archive-palette", name: "Archive Palette", note: "unlimited color palette usable only on PURCHASED skins; deed skins keep their symbolic palettes" },
  "relic-stand": { id: "relic-stand", name: "Relic Stand", note: "a display stand for earned relics in the Cradle view — purely cosmetic" },
};

// The 28 tiers. Free track: ~15 Scrip tiers (tapering up), 8 earnable
// cosmetics, 4 Season Sigils, capstone deed cosmetic at 28. Premium track:
// 17 cosmetics, 6 Votive grants, 4 conveniences, showcase capstone. NOTE the
// spec says "~14"/"~16"/"~6" — the counts landed at 15/17/6 so every other
// slot count is exact (13-year-old DRG-style "close enough" latitude, flagged
// in IMPLEMENTATION-NOTES).
export const SEASON_TIERS: BattlePassTier[] = [
  { tier: 1, free: { kind: "scrip", amount: 200, label: "200 Scrip" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-facade-brass"], label: "Season Sigil Brass Facade" } },
  { tier: 2, free: { kind: "scrip", amount: 220, label: "220 Scrip" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-banner-shatterline"], label: "Shatterline Banner" } },
  { tier: 3, free: { kind: "scrip", amount: 260, label: "260 Scrip" }, premium: { kind: "votives", amount: 50, label: "50 Votives" } },
  { tier: 4, free: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-banner-ashenveil"], label: "Ashen Veil Banner" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-facade-emberglass"], label: "Emberglass Facade" } },
  { tier: 5, free: { kind: "sigil", amount: 1, label: "Season Sigil ×1" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-trim-chorusglass"], label: "Chorus-Glass Trim" } },
  { tier: 6, free: { kind: "scrip", amount: 300, label: "300 Scrip" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-motif-stormglass"], label: "Stormglass Shrine Motif" } },
  { tier: 7, free: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-trim-dustfall"], label: "Dustfall Trim" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-garb-cartographer"], label: "The Cartographer's Coat" } },
  { tier: 8, free: { kind: "scrip", amount: 340, label: "340 Scrip" }, premium: { kind: "votives", amount: 50, label: "50 Votives" } },
  { tier: 9, free: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-sigil-cinder"], label: "Cinder Sigil Frame" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-facade-refractory"], label: "Refractory Veil Facade" } },
  { tier: 10, free: { kind: "sigil", amount: 1, label: "Season Sigil ×1" }, premium: { kind: "convenience", itemId: "preset-slot-1", label: "Premium Cosmetic Preset Slot" } },
  { tier: 11, free: { kind: "scrip", amount: 380, label: "380 Scrip" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-banner-longlight"], label: "Long-Light Banner" } },
  { tier: 12, free: { kind: "scrip", amount: 420, label: "420 Scrip" }, premium: { kind: "votives", amount: 50, label: "50 Votives" } },
  { tier: 13, free: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-garb-shatterglass"], label: "Shatterglass Garb" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-garb-trenchcrown"], label: "Trench-Crown Garb" } },
  { tier: 14, free: { kind: "scrip", amount: 460, label: "460 Scrip" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-facade-kilnhull"], label: "Kiln-Hull Facade" } },
  { tier: 15, free: { kind: "sigil", amount: 1, label: "Season Sigil ×1" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-motif-watchtower"], label: "Watch-Tower Motif" } },
  { tier: 16, free: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-palette-fieldash"], label: "Field Ash Palette" }, premium: { kind: "convenience", itemId: "preset-slot-2", label: "Premium Cosmetic Preset Slot II" } },
  { tier: 17, free: { kind: "scrip", amount: 480, label: "480 Scrip" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-banner-archive"], label: "Archive Banner" } },
  { tier: 18, free: { kind: "scrip", amount: 500, label: "500 Scrip" }, premium: { kind: "votives", amount: 75, label: "75 Votives" } },
  { tier: 19, free: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-palette-rustline"], label: "Rustline Palette" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-facade-foundrysaint"], label: "Foundry-Saint Facade" } },
  { tier: 20, free: { kind: "sigil", amount: 1, label: "Season Sigil ×1" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-garb-farcall"], label: "Far-Call Garb" } },
  { tier: 21, free: { kind: "scrip", amount: 520, label: "520 Scrip" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-trim-lanternline"], label: "Lantern-Line Trim" } },
  { tier: 22, free: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-banner-sunderedfield"], label: "Sundered Field Banner" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-facade-oraclecourt"], label: "Oracle Court Facade" } },
  { tier: 23, free: { kind: "scrip", amount: 540, label: "540 Scrip" }, premium: { kind: "votives", amount: 75, label: "75 Votives" } },
  { tier: 24, free: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-sigil-bone"], label: "Bone-Sigil Frame" }, premium: { kind: "convenience", itemId: "archive-palette", label: "Archive Palette" } },
  { tier: 25, free: { kind: "scrip", amount: 560, label: "560 Scrip" }, premium: { kind: "cosmetic", item: SEASON_COSMETIC_BY_ID["s0-facade-lastlight"], label: "Last-Light Facade" } },
  { tier: 26, free: { kind: "scrip", amount: 580, label: "580 Scrip" }, premium: { kind: "convenience", itemId: "relic-stand", label: "Relic Stand" } },
  { tier: 27, free: { kind: "scrip", amount: 600, label: "600 Scrip" }, premium: { kind: "votives", amount: 100, label: "100 Votives" } },
  { tier: 28, free: { kind: "capstone_deed", item: SEASON_COSMETIC_BY_ID["s0-banner-shatterlands"], label: "Shatterlands Banner — deed-earned proof you cleared the season" }, premium: { kind: "showcase", item: SEASON_COSMETIC_BY_ID["s0-facade-lastcandle"], label: "The Last Candle Facade — premium showcase" } },
];
// (SEASON_TIER_COUNT, the objective tables and the derived tier price all moved
// above MONETIZATION_CONFIG — the season's pacing is derived from them, so they
// have to be defined first. Same exports, same values: only the order changed.)
// ======================================================================
// STATE DEFAULTS + V5 MIGRATION (ensureMonetization — same style as
// ensureRevelation/ensureLeaderXp: idempotent, silent, legacy-safe).
// ======================================================================
export function freshCurrency(): CurrencyState {
  return { scrip: 0, votives: 0, ledger: [] };
}
export function freshEntitlements(): EntitlementsState {
  return { cosmetics: [], packs: [], passes: [], vehicles: [], conveniences: [], sigils: 0, scripFromPacks: 0, consumed: [], equips: {} };
}
/** THE GAME DAY (fix, Nov 24 2026): the day turns at
 *  GAME_DAY_RESET_UTC_HOUR — NOT at UTC midnight. UTC midnight is 19:00
 *  in Atlanta, mid-evening: an evening's play already belonged to
 *  "tomorrow", so the next morning's devotions stood finished from the
 *  night before — the owner's report: "my daily devotions are not
 *  resetting." At 10:00 UTC the turn falls at 05:00 EST / 06:00 EDT —
 *  after the night's play, before the morning's first look. This one
 *  derivation keys EVERY daily system (devotions, debrief, oracle rite,
 *  check-in, store day, season day) so they all turn together, as they
 *  were designed to. A pencil: strike a different hour here, nowhere
 *  else. (leader-xp's xpDayKey is a separate derivation for XP caps and
 *  does not turn with this one.) */
export const GAME_DAY_RESET_UTC_HOUR = 10;
const GAME_DAY_OFFSET_MS = GAME_DAY_RESET_UTC_HOUR * 3600_000;

/** The game-day key for an instant (format shared with leader-xp's
 *  xpDayKey: unpadded Y-M-D — of the game day, per the offset above). */
export function utcDayKey(now: number): string {
  const d = new Date(now - GAME_DAY_OFFSET_MS);
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}

/** The instant the game day named by `key` begins (its reset hour), or
 *  0 for a key that does not parse. The parse-back companion of
 *  utcDayKey: window math over a day key (the debrief's digest) must
 *  start at the reset hour, not at UTC midnight, or its day runs out
 *  of step with the key that named it. */
export function gameDayStartMs(key: string): number {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(key);
  if (!m) return 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) + GAME_DAY_OFFSET_MS;
}
/** UTC week key (ISO-ish week number). */
export function utcWeekKey(now: number): string {
  const d = new Date(now);
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${week}`;
}
export function freshBattlePass(now: number): BattlePassState {
  return {
    seasonId: MONETIZATION_CONFIG.season0Id,
    xp: 0,
    premium: false,
    claimed: [],
    day: utcDayKey(now),
    dayObjectives: [],
    week: utcWeekKey(now),
    weekCounts: {},
    weekCompleted: [],
  };
}

/** V5 migration: old saves without monetization fields behave as zero-owned. */
export function ensureMonetization(state: GameState) {
  if (!state.currency || typeof state.currency !== "object") {
    state.currency = freshCurrency();
  } else {
    if (typeof state.currency.scrip !== "number") state.currency.scrip = 0;
    if (typeof state.currency.votives !== "number") state.currency.votives = 0;
    if (!Array.isArray(state.currency.ledger)) state.currency.ledger = [];
  }
  if (!state.entitlements || typeof state.entitlements !== "object") {
    state.entitlements = freshEntitlements();
  } else {
    const e = state.entitlements;
    if (!Array.isArray(e.cosmetics)) e.cosmetics = [];
    if (!Array.isArray(e.packs)) e.packs = [];
    if (!Array.isArray(e.passes)) e.passes = [];
    if (!Array.isArray(e.vehicles)) e.vehicles = [];
    if (!Array.isArray(e.conveniences)) e.conveniences = [];
    if (typeof e.sigils !== "number") e.sigils = 0;
    if (typeof e.scripFromPacks !== "number") e.scripFromPacks = 0;
    if (!Array.isArray(e.consumed)) e.consumed = [];
    if (!e.equips || typeof e.equips !== "object") e.equips = {};
  }
  if (!state.battlePass || typeof state.battlePass !== "object") {
    state.battlePass = freshBattlePass(Date.now());
  } else {
    const bp = state.battlePass;
    if (typeof bp.seasonId !== "string") bp.seasonId = MONETIZATION_CONFIG.season0Id;
    if (typeof bp.xp !== "number") bp.xp = 0;
    if (typeof bp.premium !== "boolean") bp.premium = false;
    if (!Array.isArray(bp.claimed)) bp.claimed = [];
    if (typeof bp.day !== "string") bp.day = utcDayKey(Date.now());
    if (!Array.isArray(bp.dayObjectives)) bp.dayObjectives = [];
    if (typeof bp.week !== "string") bp.week = utcWeekKey(Date.now());
    if (!bp.weekCounts || typeof bp.weekCounts !== "object") bp.weekCounts = {};
    if (!Array.isArray(bp.weekCompleted)) bp.weekCompleted = [];
  }
}

/** Colony Chronicle append (mirrors engine's private log; keeps modules decoupled). */
function log(state: GameState, msg: string) {
  if (!Array.isArray(state.log)) state.log = [];
  state.log.unshift(msg);
  state.log = state.log.slice(0, 60);
}

function ledgerHas(state: GameState, eventId: string): boolean {
  return state.currency.ledger.some((e) => e.eventId === eventId);
}
function consumedHas(state: GameState, key: string): boolean {
  return state.entitlements.consumed.includes(key);
}

// ======================================================================
// CURRENCY LEDGER (spec §1.4) — server-authoritative, append-only.
// ======================================================================
export interface CurrencyResult {
  ok: boolean;
  error?: string;
  idempotent?: boolean; // true when the eventId was already applied (retry)
}

/** Grant Scrip or Votives from a server-side event. Idempotent by eventId.
 *  `kind` matches the spec's ledger kinds: earn (play events), grant (packs,
 *  pass rewards, promotions), purchase (payment-provider credit). */
export function grantCurrency(
  state: GameState,
  currency: CurrencyId,
  amount: number,
  eventId: string,
  reason: string,
  now = Date.now(),
  kind: "earn" | "grant" | "purchase" = "earn",
): CurrencyResult {
  ensureMonetization(state);
  if (amount <= 0 || !Number.isFinite(amount)) return { ok: false, error: "Grant amount must be a positive number." };
  if (!eventId) return { ok: false, error: "A grant requires an eventId (idempotency)." };
  if (ledgerHas(state, eventId)) return { ok: true, idempotent: true };
  state.currency[currency] += amount;
  const entry: CurrencyLedgerEntry = { eventId, kind, currency, amount, reason, ts: now };
  state.currency.ledger.push(entry);
  log(state, `💰 ${state.currency[currency] >= 0 ? "+" : ""}${amount} ${currencyName(currency)} — ${reason}.`);
  return { ok: true };
}

/** Spend Scrip or Votives. Never allows a negative balance; idempotent by
 *  eventId (a retried purchase cannot double-spend). */
export function spendCurrency(
  state: GameState,
  currency: CurrencyId,
  amount: number,
  eventId: string,
  reason: string,
  now = Date.now(),
): CurrencyResult {
  ensureMonetization(state);
  if (amount <= 0 || !Number.isFinite(amount)) return { ok: false, error: "Spend amount must be a positive number." };
  if (!eventId) return { ok: false, error: "A spend requires an eventId (idempotency)." };
  if (ledgerHas(state, eventId)) return { ok: true, idempotent: true };
  if (state.currency[currency] < amount) {
    return { ok: false, error: `Not enough ${currencyName(currency)}. Need ${amount}, have ${state.currency[currency]}.` };
  }
  state.currency[currency] -= amount;
  state.currency.ledger.push({ eventId, kind: "spend", currency, amount: -amount, reason, ts: now });
  log(state, `💸 −${amount} ${currencyName(currency)} — ${reason}.`);
  return { ok: true };
}

export function currencyName(c: CurrencyId): string {
  return MONETIZATION_CONFIG.currencyNames[c];
}

// ======================================================================
// ENTITLEMENTS (spec §7.4) — grant / revoke / check, all idempotent.
// ======================================================================
export function owns(state: GameState, cosmeticId: string): boolean {
  ensureMonetization(state);
  return state.entitlements.cosmetics.includes(cosmeticId);
}
export function ownsPack(state: GameState, packId: string): boolean {
  ensureMonetization(state);
  return state.entitlements.packs.includes(packId);
}
export function ownsPass(state: GameState, seasonId: string): boolean {
  ensureMonetization(state);
  return state.entitlements.passes.includes(seasonId);
}

export interface EntitlementResult {
  ok: boolean;
  error?: string;
  idempotent?: boolean;
  granted?: boolean;
}

/**
 * Grant one entitlement. `source` is one of the spec's grant sources
 * (purchase | deed | season | pack | grant). Idempotent by eventId AND by
 * membership: granting the same cosmetic twice (even under a second eventId)
 * still yields exactly one entitlement.
 */
export function grantEntitlement(
  state: GameState,
  itemId: string,
  source: "purchase" | "deed" | "season" | "pack" | "grant",
  eventId: string,
  _now = Date.now(),
): EntitlementResult {
  ensureMonetization(state);
  if (!eventId) return { ok: false, error: "An entitlement grant requires an eventId (idempotency)." };
  const e = state.entitlements;
  if (consumedHas(state, eventId)) return { ok: true, idempotent: true };
  if (e.cosmetics.includes(itemId)) return { ok: true, idempotent: true };

  // Item must exist in one of the catalogs (shop cosmetics or season cosmetics).
  if (!COSMETIC_BY_ID[itemId] && !SEASON_COSMETIC_BY_ID[itemId]) {
    return { ok: false, error: `Unknown cosmetic item: ${itemId}` };
  }
  // A deed item can ONLY be granted through the deed path — never purchased.
  const def = COSMETIC_BY_ID[itemId];
  if (def?.source === "deed" && source !== "deed") {
    return { ok: false, error: `${def.name} is deed-earned — it has no purchase path (fairness §2.2).` };
  }
  e.cosmetics.push(itemId);
  e.consumed.push(eventId);
  log(state, `✨ ${def?.name ?? SEASON_COSMETIC_BY_ID[itemId].name} added to the colony's holdings${def?.source === "deed" ? " — earned by deed" : ""}.`);
  return { ok: true, granted: true };
}

/** Revoke an entitlement (chargeback/refund rollback, spec §1.4). Idempotent. */
export function revokeEntitlement(state: GameState, itemId: string, eventId: string): EntitlementResult {
  ensureMonetization(state);
  const e = state.entitlements;
  if (!e.cosmetics.includes(itemId)) return { ok: true, idempotent: true };
  e.cosmetics = e.cosmetics.filter((id) => id !== itemId);
  if (!consumedHas(state, eventId)) e.consumed.push(eventId);
  // Unequip if it was the equipped item in its slot.
  for (const slot of Object.keys(e.equips) as CosmeticSlot[]) {
    if (e.equips[slot] === itemId) delete e.equips[slot];
  }
  log(state, `↩️ ${itemId} revoked (refund/rollback).`);
  return { ok: true, granted: false };
}

/** Equip an owned cosmetic onto the colony's visual state (rendering is the
 *  client's; ownership + equips are the server's truth). */
export function equipCosmetic(state: GameState, itemId: string, slot: CosmeticSlot, _now = Date.now()): EntitlementResult {
  ensureMonetization(state);
  const def = COSMETIC_BY_ID[itemId] ?? SEASON_COSMETIC_BY_ID[itemId];
  if (!def) return { ok: false, error: `Unknown cosmetic item: ${itemId}` };
  if (def.slot !== slot) return { ok: false, error: "That cosmetic does not fit this slot." };
  if (!state.entitlements.cosmetics.includes(itemId)) {
    return { ok: false, error: "You don't own that cosmetic yet." };
  }
  state.entitlements.equips[slot] = itemId;
  log(state, `🎨 ${def.name} equipped (${slot}).`);
  return { ok: true };
}

/** Unequip whatever a slot currently shows (skin-show build, Nov 15
 *  2026: equipping shipped with the entitlement service, but no door
 *  ever called it and no verb could take a piece back off — the show
 *  surfaces made both doors necessary). Idempotent: an empty slot is
 *  a quiet success, never an error. */
export function unequipCosmetic(state: GameState, slot: CosmeticSlot): EntitlementResult {
  ensureMonetization(state);
  const current = state.entitlements.equips[slot];
  if (!current) return { ok: true, idempotent: true };
  delete state.entitlements.equips[slot];
  const def = COSMETIC_BY_ID[current] ?? SEASON_COSMETIC_BY_ID[current];
  log(state, `🎨 ${def?.name ?? current} taken off (${slot}).`);
  return { ok: true };
}

// ======================================================================
// DEED COSMETICS (spec §2.2) — D1–D7 map to engine resolve points.
// `wired` lists which deeds already have an engine event to fire; the rest
// fire when their systems land (server-first tracking, purity, devotion,
// contribution award) — the helper below is the one call site they'll use.
// ======================================================================
export interface DeedCosmetic {
  deedId: string;
  cosmeticId: string;
  name: string;
  wired: boolean;
  note: string;
}
export const DEED_COSMETIC_MAP: DeedCosmetic[] = [
  { deedId: "deed_first_clean", cosmeticId: "first-light-sigil", name: "First Light Sigil", wired: true, note: "D1 — first clean recovery (engine: resolveExpedition)" },
  { deedId: "deed_frontier", cosmeticId: "frontier-banner", name: "Frontier Banner", wired: false, note: "D2 — first colony on the server to reach the deepest scientific site (server-first tracking pending)" },
  { deedId: "deed_purify", cosmeticId: "cleansed-hull", name: "Cleansed Hull", wired: false, note: "D3 — first corrupted ruin cleared/purified (Oracle purity layer pending)" },
  { deedId: "deed_tier3_research", cosmeticId: "the-visionarys-robes", name: "The Visionary's Robes", wired: true, note: "D4 — research completions ≥ N (engine: advance sweep)" },
  { deedId: "deed_l5_specialized", cosmeticId: "wardens-livery", name: "Warden's Livery", wired: true, note: "D5 — a Leader at L5 with a specialization chosen (engine: advance sweep)" },
  { deedId: "deed_30day_devotion", cosmeticId: "wheel-of-years", name: "Wheel of Years", wired: true, note: "D6 — 30-day daily devotion streak (engine: daily sweep, daily-devotion-spec §7)" },
  { deedId: "deed_contribution_award", cosmeticId: "the-contribution-ring", name: "The Contribution Ring", wired: false, note: "D7 — Server Contribution Award, one per server per cycle (award sweep pending)" },
];
const DEED_BY_ID = Object.fromEntries(DEED_COSMETIC_MAP.map((d) => [d.deedId, d])) as Record<string, DeedCosmetic>;

/** The single call site deed-earned cosmetics flow through: grant the deed's
 *  cosmetic if the deed id is real and the colony doesn't own it yet. */
export function awardDeedCosmetic(state: GameState, deedId: string, now = Date.now()): { ok: boolean; error?: string; idempotent?: boolean; itemId?: string } {
  ensureMonetization(state);
  const deed = DEED_BY_ID[deedId];
  if (!deed) return { ok: false, error: `Unknown deed: ${deedId}` };
  if (owns(state, deed.cosmeticId)) return { ok: true, idempotent: true, itemId: deed.cosmeticId };
  const res = grantEntitlement(state, deed.cosmeticId, "deed", `${deedId}:${utcDayKey(now)}`, now);
  return { ok: res.ok, idempotent: res.idempotent, itemId: deed.cosmeticId };
}

// ======================================================================
// HEAD-START PACKS — apply contents through the ledger + entitlement service
// (spec §3). Exact-once per pack id; Scrip grants hard-capped (§3.3).
// ======================================================================
export function applyPack(state: GameState, packId: string, eventId: string, now = Date.now()): { ok: boolean; error?: string; idempotent?: boolean; state: GameState } {
  ensureMonetization(state);
  const pack = PACK_BY_ID[packId];
  if (!pack) return { ok: false, error: `Unknown pack: ${packId}`, state };
  if (state.entitlements.packs.includes(packId)) return { ok: true, idempotent: true, state };
  if (!eventId) return { ok: false, error: "A pack claim requires an eventId (idempotency).", state };

  // §3.3 hard cap: lifetime Scrip from packs never exceeds ~2 days of earning.
  if (pack.scrip > 0) {
    if (state.entitlements.scripFromPacks + pack.scrip > MONETIZATION_CONFIG.maxScripPerPack) {
      return { ok: false, error: "Pack Scrip grant would exceed the §3.3 cap.", state };
    }
  }

  for (const g of pack.grants) {
    if (g.kind === "resource") {
      // PackResourceKey excludes `mats` by construction; the cast is the
      // sub-type boundary (resources also carries Record<RaceId, number>).
      (state.resources as unknown as Record<string, number>)[g.key] += g.amount;
    } else if (g.kind === "currency") {
      const r = grantCurrency(state, g.currency, g.amount, `${eventId}:votives`, `${pack.name} — ${g.note}`, now, "grant");
      if (!r.ok) return { ok: false, error: r.error, state };
    } else if (g.kind === "cosmetic") {
      const r = grantEntitlement(state, g.itemId, "pack", `${eventId}:cosmetic:${g.itemId}`, now);
      if (!r.ok) return { ok: false, error: r.error, state };
    } else if (g.kind === "vehicle") {
      if (!state.entitlements.vehicles.includes(g.vehicleId)) state.entitlements.vehicles.push(g.vehicleId);
      if (!consumedHas(state, `${eventId}:vehicle:${g.vehicleId}`)) state.entitlements.consumed.push(`${eventId}:vehicle:${g.vehicleId}`);
    }
  }
  if (pack.scrip > 0) {
    const r = grantCurrency(state, "scrip", pack.scrip, `${eventId}:scrip`, `${pack.name} — supply grant (head-start)`, now, "grant");
    if (!r.ok) return { ok: false, error: r.error, state };
    state.entitlements.scripFromPacks += pack.scrip;
  }
  state.entitlements.packs.push(packId);
  state.entitlements.consumed.push(eventId);
  log(state, `📦 ${pack.name} opened — ${pack.playEquivalent}.`);
  return { ok: true, state };
}

// ======================================================================
// BATTLE PASS — season state machine (spec §4, §7.5).
// ======================================================================
export function tierFromXp(xp: number): number {
  const per = MONETIZATION_CONFIG.seasonXpPerTier;
  return Math.max(1, Math.min(SEASON_TIER_COUNT, 1 + Math.floor(Math.max(0, xp) / per)));
}

/** Record a play event for Season XP. Daily objectives complete once per UTC
 *  day; weekly counters accumulate toward their target once per UTC week.
 *  All XP is server-verified (same event-sourced discipline as Leader XP). */
export function recordSeasonEvent(state: GameState, event: SeasonEventId, now = Date.now(), count = 1): void {
  ensureMonetization(state);
  const bp = state.battlePass;
  // Rolling day/week windows: a stale window means "nothing today/this week".
  const day = utcDayKey(now);
  if (bp.day !== day) {
    bp.day = day;
    bp.dayObjectives = [];
  }
  const week = utcWeekKey(now);
  if (bp.week !== week) {
    bp.week = week;
    bp.weekCounts = {};
    bp.weekCompleted = [];
  }

  // Daily objectives complete once per UTC day. `daily_list` fires when the
  // daily to-do module lands (it calls recordSeasonEvent("daily_list") once per
  // day) — the +20 daily AND the weekly 5× counter share that one call.
  const daily = DAILY_OBJECTIVES.find((o) => o.id === event);
  if (daily && !bp.dayObjectives.includes(daily.id)) {
    bp.dayObjectives.push(daily.id);
    bp.xp += daily.xp;
  }

  // Weekly: expedition_complete, deep_site and codex_recovered accumulate; the
  // "daily_list ×5" weekly rides the same daily-list event when it lands.
  const weekly = WEEKLY_OBJECTIVES.find((o) => o.id === event);
  if (weekly) {
    if (!bp.weekCompleted.includes(weekly.id)) {
      const target =
        weekly.id === "expedition_complete" ? MONETIZATION_CONFIG.weeklyExpeditionTarget
        : weekly.id === "codex_recovered" ? MONETIZATION_CONFIG.weeklyCodexTarget
        : weekly.id === "daily_list" ? MONETIZATION_CONFIG.weeklyDailyListTarget
        : 1;
      bp.weekCounts[weekly.id] = (bp.weekCounts[weekly.id] ?? 0) + count;
      if (bp.weekCounts[weekly.id] >= target) {
        bp.weekCompleted.push(weekly.id);
        bp.xp += weekly.xp;
      }
    }
  }
}

/** Claim a tier reward (idempotent). Claims are the ONLY way rewards land —
 *  they flow through the same ledger/entitlement primitives as everything else. */
export function claimTierReward(
  state: GameState,
  tier: number,
  track: "free" | "premium",
  now = Date.now(),
): { ok: boolean; error?: string; idempotent?: boolean; state: GameState } {
  ensureMonetization(state);
  const def = SEASON_TIERS[tier - 1];
  if (!def) return { ok: false, error: `No such tier: ${tier}`, state };
  if (tier > tierFromXp(state.battlePass.xp)) {
    return { ok: false, error: `Tier ${tier} is not unlocked yet (current tier ${tierFromXp(state.battlePass.xp)}).`, state };
  }
  if (track === "premium" && !state.battlePass.premium) {
    return { ok: false, error: "The premium track isn't owned. Purchase the pass first (Votives or payment provider).", state };
  }
  const key = `${tier}-${track}`;
  if (state.battlePass.claimed.includes(key)) return { ok: true, idempotent: true, state };
  const reward = track === "free" ? def.free : def.premium;
  const eventId = `bp:${state.battlePass.seasonId}:${key}`;

  if (reward.kind === "scrip") {
    const r = grantCurrency(state, "scrip", reward.amount!, eventId, `Season pass ${track} track — tier ${tier}`, now, "grant");
    if (!r.ok) return { ok: false, error: r.error, state };
  } else if (reward.kind === "votives") {
    const r = grantCurrency(state, "votives", reward.amount!, eventId, `Season pass ${track} track — tier ${tier}`, now, "grant");
    if (!r.ok) return { ok: false, error: r.error, state };
  } else if (reward.kind === "sigil") {
    state.entitlements.sigils += reward.amount ?? 1;
    if (!consumedHas(state, eventId)) state.entitlements.consumed.push(eventId);
  } else if (reward.kind === "cosmetic" || reward.kind === "capstone_deed" || reward.kind === "showcase") {
    const r = grantEntitlement(state, reward.item!.id, reward.kind === "capstone_deed" ? "deed" : "season", eventId, now);
    if (!r.ok) return { ok: false, error: r.error, state };
  } else if (reward.kind === "convenience") {
    if (!state.entitlements.conveniences.includes(reward.itemId!)) state.entitlements.conveniences.push(reward.itemId!);
    if (!consumedHas(state, eventId)) state.entitlements.consumed.push(eventId);
  }
  state.battlePass.claimed.push(key);
  return { ok: true, state };
}

/** The premium track's price in Votives (§4.3: ≈ $6.99–7.99 list) — named
 *  once so the engine's spend and the storefront's price tag can never
 *  disagree. The pass is THE GILT CHRONICLE (design/gilt-chronicle.md). */
export const PREMIUM_PASS_PRICE_VOTIVES = 750;

/** Purchase the premium track (idempotent): a Votives spend today, a payment-
 *  provider purchase later — the same entitlement path (spec §7.5). */
export function purchasePremiumPass(state: GameState, eventId: string, now = Date.now()): { ok: boolean; error?: string; idempotent?: boolean; state: GameState } {
  ensureMonetization(state);
  if (state.battlePass.premium) return { ok: true, idempotent: true, state };
  const price = PREMIUM_PASS_PRICE_VOTIVES;
  const spend = spendCurrency(state, "votives", price, eventId, "Season 0 premium track", now);
  if (!spend.ok) return { ok: false, error: spend.error, state };
  return grantPremiumPass(state, eventId, now);
}

/** Grant the premium track WITHOUT spending Votives — the payment-provider
 *  path (the player already paid at the provider; never double-charge). */
export function grantPremiumPass(state: GameState, eventId: string, _now = Date.now()): { ok: boolean; error?: string; idempotent?: boolean; state: GameState } {
  ensureMonetization(state);
  if (state.battlePass.premium) return { ok: true, idempotent: true, state };
  if (consumedHas(state, eventId)) return { ok: true, idempotent: true, state };
  state.battlePass.premium = true;
  if (!state.entitlements.passes.includes(state.battlePass.seasonId)) {
    state.entitlements.passes.push(state.battlePass.seasonId);
  }
  if (!consumedHas(state, eventId)) state.entitlements.consumed.push(eventId);
  log(state, `🎟️ Season 0 premium track unlocked — ${MONETIZATION_CONFIG.passesNeverExpire ? "never expires." : ""}`);
  return { ok: true, state };
}

// ======================================================================
// IN-GAME PURCHASES (storefront seam; gated by config until the owner flips
// the switch). purchaseWithVotives spends ALREADY-OWNED Votives; external
// payments flow through applyExternalPurchase after provider confirmation.
// ======================================================================
export function purchaseWithVotives(
  state: GameState,
  itemId: string,
  eventId: string,
  now = Date.now(),
): { ok: boolean; error?: string; idempotent?: boolean; state: GameState } {
  ensureMonetization(state);
  const def = COSMETIC_BY_ID[itemId];
  if (!def) return { ok: false, error: `Unknown item: ${itemId}`, state };
  if (def.source !== "purchasable" || !def.priceVotives) {
    return { ok: false, error: `${def.name} is not purchasable (deed-earned items have no buy path — fairness §2.2).`, state };
  }
  if (state.entitlements.cosmetics.includes(itemId)) return { ok: true, idempotent: true, state };
  // Spend first, then grant — never the reverse (a failed spend can't leave
  // a phantom entitlement).
  const spend = spendCurrency(state, "votives", def.priceVotives, eventId, `purchased ${def.name}`, now);
  if (!spend.ok) return { ok: false, error: spend.error, state };
  const grant = grantEntitlement(state, itemId, "purchase", eventId, now);
  if (!grant.ok) {
    // Extremely defensive: refund the spend so state stays consistent (the
    // entitlement grant can only fail on inputs validated above, but if it
    // ever does, the balance comes back and nothing is half-purchased).
    grantCurrency(state, "votives", def.priceVotives, `${eventId}:rollback`, "defensive rollback", now, "grant");
    return { ok: false, error: grant.error, state };
  }
  log(state, `🛒 ${def.name} purchased for ${def.priceVotives} Votives (cosmetic only — no power).`);
  return { ok: true, state };
}

/** Apply a payment-provider-confirmed purchase (spec §7.3/§7.4). Call ONLY
 *  after verifyWebhook() has confirmed it. Idempotent by purchaseId. */
export function applyExternalPurchase(
  state: GameState,
  purchase: { purchaseId: string; skuId: string; confirmedAt?: number },
  now = Date.now(),
): { ok: boolean; error?: string; idempotent?: boolean; state: GameState } {
  ensureMonetization(state);
  if (!purchase?.purchaseId || !purchase?.skuId) {
    return { ok: false, error: "A confirmed purchase needs purchaseId + skuId.", state };
  }
  if (consumedHas(state, `purch:${purchase.purchaseId}`)) {
    return { ok: true, idempotent: true, state };
  }
  const eventId = `purch:${purchase.purchaseId}`;

  // 1) Votive currency pack (Cradle Ledger, §2.3).
  const vp = VOTIVE_PACKS.find((p) => p.id === purchase.skuId);
  if (vp) {
    const r = grantCurrency(state, "votives", vp.votives + vp.bonus, eventId, `${vp.name} (${vp.votives}+${vp.bonus} bonus)`, now, "purchase");
    if (!r.ok) return { ok: false, error: r.error, state };
    state.entitlements.consumed.push(eventId);
    return { ok: true, state };
  }
  // 2) Head-start pack (§3).
  if (PACK_BY_ID[purchase.skuId]) {
    const r = applyPack(state, purchase.skuId, eventId, now);
    if (!r.ok) return { ok: false, error: r.error, state };
    return { ok: true, state };
  }
  // 2b) TIME TOKEN — THE PURCHASED TOKEN'S ENTITLEMENT DOOR (2026-09-27, the
  //     slice the sell half said would land "with the Xsolla catalog rows and the
  //     switch flip"). A verified purchase of `time-token-<size>` grants the
  //     pack's COUNT of held tokens of that size (owner law 2026-11-24: the
  //     $2.99 minimum buy made the small sizes packs — 20/10/5/2 tokens; the
  //     big three still grant one), through time-tokens.ts's own ledger door,
  //     and NOWHERE ELSE: the earned door still refuses a sold size outright,
  //     so this is the only way a sellable token can enter a colony.
  //
  //     IDEMPOTENT TWICE OVER, because a webhook is re-delivered by design:
  //       1. `purch:<session id>` at the top of this function, and
  //       2. the same id again as the time-token ledger's eventId
  //          (`grantSoldTimeToken`, which uses the ledger's own eventId-once rule).
  //     A pack grants one token per ledger entry, each under its own derived
  //     eventId (`<eventId>:<size>:<n>`, the bundle pattern of §2c), so a
  //     replay — or a retry after a mid-pack failure — lands nothing twice.
  //     The grant is RECORDED IN TWO PLACES: the colony's `timeTokenLedger`
  //     (kind "earn", sizeId, amount 1 per token, reason naming the Xsolla
  //     transaction — the append-only record of where a token came from) and
  //     `entitlements.consumed` (the purchase-id registry every SKU shares).
  //     A GRANTED TOKEN IS NOT A STRONGER TOKEN: it lands in the same held
  //     counts, is spent through the same `applyTimeToken`, and is bounded by
  //     the same MIN_TIMER_FRACTION floor as the Devotion's earned ones.
  const tokenPack = TIME_TOKEN_PACK_BY_ID[purchase.skuId];
  if (tokenPack) {
    if (tokenPack.count <= 1) {
      const r = grantSoldTimeToken(state, tokenPack.sizeId, eventId, `Purchased ${tokenPack.name} (Xsolla transaction ${purchase.purchaseId})`, now);
      if (!r.ok) return { ok: false, error: r.error, state };
      if (r.idempotent) return { ok: true, idempotent: true, state };
    } else {
      for (let i = 0; i < tokenPack.count; i++) {
        const r = grantSoldTimeToken(state, tokenPack.sizeId, `${eventId}:${tokenPack.sizeId}:${i}`, `Purchased ${tokenPack.name} (Xsolla transaction ${purchase.purchaseId})`, now);
        if (!r.ok) return { ok: false, error: r.error, state };
      }
    }
    if (!consumedHas(state, eventId)) state.entitlements.consumed.push(eventId);
    return { ok: true, state };
  }
  // 2c) TIME-TOKEN BUNDLE (2026-10-27) — a verified purchase of a bundle
  //     SKU lands EVERY token in its contents through the same purchase
  //     door, one grant per token, each under its own ledger eventId
  //     derived from the purchase's (`<eventId>:<size>:<n>`), so the
  //     bundle is idempotent as a whole AND per token: a re-delivered
  //     webhook replays every per-token eventId and lands nothing twice.
  const tokenBundle = TIME_TOKEN_BUNDLE_BY_ID[purchase.skuId];
  if (tokenBundle) {
    for (const [sizeId, count] of Object.entries(tokenBundle.contents)) {
      for (let i = 0; i < (count ?? 0); i++) {
        const r = grantSoldTimeToken(state, sizeId, `${eventId}:${sizeId}:${i}`, `Purchased ${tokenBundle.name} (Xsolla transaction ${purchase.purchaseId})`, now);
        if (!r.ok) return { ok: false, error: r.error, state };
      }
    }
    if (!consumedHas(state, eventId)) state.entitlements.consumed.push(eventId);
    return { ok: true, state };
  }
  // 3) Season pass (premium track, §4.3) — already paid at the provider, so
  //    granted WITHOUT a Votive spend (never double-charge).
  if (purchase.skuId === "season-pass-" + MONETIZATION_CONFIG.season0Id) {
    const r = grantPremiumPass(state, eventId, now);
    if (!r.ok) return { ok: false, error: r.error, state };
    return r.idempotent ? { ok: true, idempotent: true, state } : { ok: true, state };
  }
  // 4) Single cosmetic (§2.1) — direct grant (already paid at the provider).
  if (COSMETIC_BY_ID[purchase.skuId]?.source === "purchasable") {
    const r = grantEntitlement(state, purchase.skuId, "purchase", eventId, now);
    if (!r.ok) return { ok: false, error: r.error, state };
    return { ok: true, state };
  }
  return { ok: false, error: `Unknown purchasable SKU: ${purchase.skuId}`, state };
}

// ======================================================================
// PAYMENT PROVIDER (spec §7.3) — interface + STUB only. Real Xsolla/regional
// pricing/tax/refunds/legal are explicitly out of scope until the owner flips
// the switch. The single swap point is createPaymentProvider().
// ======================================================================
export interface PurchaseIntent {
  accountId: string;
  skuId: string;
  idempotencyKey: string;
  amountCents: number;
  currency: string; // "usd"
}

export interface VerifiedPurchase {
  purchaseId: string;
  accountId: string;
  skuId: string;
  idempotencyKey: string;
  confirmedAt: number;
  amountCents: number;
  currency: string;
}

export interface PaymentProvider {
  readonly name: string;
  /** createIntent mints the checkout (Pay Station token) and returns the URL
   *  the client should navigate to — `url` is empty for providers that have no
   *  hosted checkout. */
  createIntent(intent: PurchaseIntent): Promise<{ ok: boolean; intentId?: string; url?: string; error?: string }>;
  verifyWebhook(payload: unknown): Promise<{ ok: boolean; purchase?: VerifiedPurchase; error?: string }>;
  refund(opts: { purchaseId: string; reason: string }): Promise<{ ok: boolean; error?: string }>;
}

/**
 * Stubbed provider. Per the task brief it SIMULATES SUCCESS for testing and
 * logs intent; with `simulate: false` it rejects exactly like the spec's
 * wording ("no real payment provider configured"). Either way no real money
 * moves and every call is logged.
 */
export function createStubPaymentProvider(simulate = true): PaymentProvider {
  return {
    name: "StubPaymentProvider",
    async createIntent(intent) {
      console.log(`[PaymentProvider#createIntent] no real payment provider configured (stub). intent=${JSON.stringify(intent)}`);
      if (!simulate) return { ok: false, error: "no real payment provider configured" };
      return { ok: true, intentId: `intent-stub-${intent.idempotencyKey}` };
    },
    async verifyWebhook(payload) {
      console.log(`[PaymentProvider#verifyWebhook] no real payment provider configured (stub). payload=${JSON.stringify(payload)}`);
      if (!simulate) return { ok: false, error: "no real payment provider configured" };
      const p = (payload ?? {}) as Partial<VerifiedPurchase> & { id?: string };
      if (!p.skuId) return { ok: false, error: "stub webhook payload needs skuId" };
      return {
        ok: true,
        purchase: {
          purchaseId: p.purchaseId ?? p.id ?? `purch-stub-${Date.now().toString(36)}`,
          accountId: p.accountId ?? "stub-account",
          skuId: p.skuId,
          idempotencyKey: p.idempotencyKey ?? "stub-key",
          confirmedAt: p.confirmedAt ?? Date.now(),
          amountCents: p.amountCents ?? 0,
          currency: p.currency ?? "usd",
        },
      };
    },
    async refund(opts) {
      console.log(`[PaymentProvider#refund] no real payment provider configured (stub). purchase=${opts.purchaseId} reason=${opts.reason}`);
      if (!simulate) return { ok: false, error: "no real payment provider configured" };
      return { ok: true };
    },
  };
}

/**
 * THE single swap point — SWAPPED (2026-09-30). This returns the REAL provider
 * (payments/xsolla-provider.ts): the server mints an Xsolla Pay Station token
 * per purchase, and an entitlement is granted ONLY by a signature-verified
 * webhook. The stub above is kept for tests that exercise the interface, but no
 * code path reaches it any more: an unconfigured real provider REFUSES
 * everything (it has no "simulate" mode to fall back on), which is the honest
 * behaviour for money.
 *
 * The secret key is injected by the caller — the webhook route reads it from
 * the environment (`XSOLLA_WEBHOOK_SECRET`), so this pure module never touches
 * env or node APIs and stays importable by the client bundle.
 */
export function createPaymentProvider(options: XsollaProviderOptions = {}): PaymentProvider {
  return createXsollaPaymentProvider(options);
}

// ======================================================================
// FAIRNESS GUARDRAILS (spec §5/§6, §3.2, §4.3) — assertion layer.
// ======================================================================

// Vocabulary that must NEVER appear in PURCHASABLE content (names, labels,
// grant kinds, pack copy). Even a single hit means the catalog crossed a line.
// Deliberately excludes in-universe words that are NOT power signals ("sigil",
// "devotion", "power", "shield") — those appear legitimately in cosmetic names
// and flavor; the STRUCTURAL checks (no grant payload on cosmetics, reward
// `kind` enum, grant-key list) are the real guard, this list is the tripwire.
//
// THE RECORD CHANGED HERE, 2026-09-27, AND ONLY HERE. Until this slice the list
// began `"xp", "boost", "speed-up", "speedup", "skip", "rush", "timer", …`, and
// `assertCatalogFair()` therefore refused a purchasable key that so much as said
// "speed-up" — true while nothing sold time. The owner signed the sell-side
// sentence ("speed-ups are sold, they compress one timer by at most 3.5×, and
// grant no resource, no strength, no scored currency and no season tier"), so the
// TWO words for the thing we now sell were REMOVED from the list. Every other term
// stays, including the ones that would MISdescribe a speed-up by promising more
// than it does: "skip", "rush", "instant", "finish", "boost", "timer", "xp",
// "tier-skip". THE RECORD CHANGED A SECOND TIME, 2026-10-27, IN THE SAME
// PLACE: the owner put turret packs on the store shelf, so the two KIND
// NAMES that shelf must speak — "plasma" and "trebuchet" — were removed
// from the list below, with the amendment recorded at the list itself.
// "armory" and "weapon" stay banned. A pack may now describe the time it hands over; it may not claim
// to skip a timer, rush it, finish it or boost anything. `time-token-tests` §E
// plants all three cases (speed-up accepted, a misdescribing skip-timer refused,
// and a purchasable key that NAMES WAR HARDWARE refused — the word itself is
// deliberately not written before the tripwire that bans it)
// so the widening is proved, not asserted.
const FORBIDDEN_POWER_TERMS = [
  "xp", "boost", "skip", "rush", "timer", "instant", "finish",
  "repair", "heal", "stamina", "energy", "favor", "cleans", "riddle", "research",
  "codices", "tier-skip", "tierskip", "contribution", "unbound", "hero", "stat",
  "loot", "mystery", "random", "attack", "army", "troop", "refill", "diamond", "rebirth",
  // V6 armory vocabulary (weapons-system §6 "earn-only structural check"): NO
  // catalog item — cosmetic, pack, or premium tier — may so much as NAME plasma,
  // the armory, a weapon, or the trebuchet. A purchase path that grants war
  // hardware would have to reference it; the tripwire keeps the catalog clean.
  // THIS SENTENCE IS THE SURVIVING HALF of the record change of 2026-09-27: war
  // hardware, plasma, the Forge and the armory stay EARN-ONLY, and this list still
  // refuses a purchasable key that names any of them.
  //
  // AMENDED BY NAME (owner order, 2026-10-27): the owner put TURRET PACKS on
  // the store shelf (game/store-offers.ts §5) — the same packs the Armory
  // builds, sold for Votives. A shelf that sells a Plasma Lance pack and a
  // Trebuchet pack must be able to NAME them, so "plasma" and "trebuchet"
  // leave this list, the same way "speed-up" left it on the owner's signed
  // sentence of 2026-09-27. The amendment is exactly two words wide:
  // "armory" and "weapon" STAY refused (no catalog copy needs them — the
  // packs are named by their kinds), and no other war hardware gains a
  // purchase path: the grant vocabulary still cannot carry a weapon, and
  // every other term on this list still stands.
  "armory", "weapon",
];

function hitsForbidden(text: string): string | null {
  // Word-boundary match: "xp" must be the WORD "xp", not a substring of
  // "expedition"; "skip" must not trip on a benign word like "skips".
  const t = text.toLowerCase();
  for (const term of FORBIDDEN_POWER_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(t)) return term;
  }
  return null;
}

/** The purchasable-vocabulary tripwire, exported for sibling catalog modules
 *  (game/store-offers.ts runs its own fairness assert over the daily-special /
 *  war-bundle / extraction catalogues with the exact same list — one list, one
 *  meaning of "power content", wherever a price is attached). */
export function catalogForbiddenHit(text: string): string | null {
  return hitsForbidden(text);
}
/** Validates the ENTIRE catalog against the fairness rules and throws with a
 *  precise message on the first violation. Tests call this; the build's CI
 *  would too — power content cannot enter the catalog silently. */
export function assertCatalogFair(): void {
  // §2 hard rule: NO cosmetic grants any stat/speed/yield/chance. Purchasable
  // cosmetics carry only id/name/slot/source/price + display fields.
  for (const c of PURCHASABLE_COSMETICS) {
    if (!c.priceVotives || c.priceVotives <= 0) {
      throw new Error(`Purchasable cosmetic ${c.id} must carry a positive Votive price.`);
    }
    const hit = hitsForbidden(c.name + " " + c.blurb);
    if (hit) throw new Error(`Purchasable cosmetic ${c.id} touches forbidden power vocabulary ("${hit}").`);
  }
  // §2.2: deed cosmetics have NO price — never purchasable, ever.
  for (const c of DEED_COSMETICS) {
    if (c.priceVotives) throw new Error(`Deed cosmetic ${c.id} must never carry a price.`);
    if (!c.deedId) throw new Error(`Deed cosmetic ${c.id} must name its deed.`);
  }

  // §3.2 pack echo: no research/leaders/Oracle/advancement-currency/
  // outpacing-consumables/exclusive gear/pass-tiers/immunity/Unbound/
  // Contribution/one-per-server. Grants restricted to craftable resources,
  // Votives, cosmetics and vehicles.
  //
  // ONE ITEM LEFT THAT LIST ON 2026-09-27, AND ONLY ONE: "timers". The owner's
  // signed ruling sells TIME — six speed-up sizes, each compressing one timer by at
  // most 3.5× and granting nothing else — so a head-start PACK still grants no
  // timer (nothing in HEAD_START_PACKS does, asserted below), while the store has a
  // separate, grant-less catalogue of time (`TIME_TOKEN_PACKS`). The categorical
  // claim that loses is "nothing purchasable may touch time". THE CLAIM THAT
  // SURVIVES, unchanged and checkable, is the EARN-ONLY one below: plasma, the
  // armory, weapons, the Forge and war hardware are never purchasable in any shape.
  const allowedResources: PackResourceKey[] = ["supplies", "gas", "medkit", "mechkit", "armorkit", "skmech", "battery", "hazmat", "shots", "alloys"];
  // V6 earn-only structural check: the pack grant-key whitelist is the ONLY
  // resource a pack may grant — plasma is a war material and can never enter
  // it. Belt-and-braces with the forbidden-vocabulary tripwire above, and the
  // sentence that OUTLIVED the 2026-09-27 sell-side ruling: war hardware stays
  // earn-only however the store changes. The war-hardware tripwire is still
  // asserted to REFUSE a purchasable key that names it (`time-token-tests` §E
  // plants one), so "earn-only" cannot quietly become "sold" later.
  if (allowedResources.includes("plasma" as PackResourceKey)) {
    throw new Error("Plasma is a war material — a pack must never grant it (weapons-system §6).");
  }
  for (const p of HEAD_START_PACKS) {
    const hit = hitsForbidden(p.name + " " + p.blurb + " " + p.playEquivalent);
    if (hit) throw new Error(`Pack ${p.id} touches forbidden power vocabulary ("${hit}").`);
    if (p.scrip < 0 || p.scrip > MONETIZATION_CONFIG.maxScripPerPack) {
      throw new Error(`Pack ${p.id} Scrip ${p.scrip} exceeds the §3.3 cap (${MONETIZATION_CONFIG.maxScripPerPack}).`);
    }
    for (const g of p.grants) {
      if (g.kind === "resource") {
        if (!allowedResources.includes(g.key)) {
          throw new Error(`Pack ${p.id} grants resource "${g.key}" — not a craftable kind (§3.2.6).`);
        }
        if (g.amount <= 0 || g.amount > 500) {
          throw new Error(`Pack ${p.id} grant amount ${g.amount} out of head-start budget.`);
        }
      } else if (g.kind === "currency") {
        if (g.currency !== "votives") throw new Error(`Pack ${p.id} may only carry Votives as currency (§3.2.4).`);
      } else if (g.kind === "cosmetic") {
        const c = COSMETIC_BY_ID[g.itemId];
        if (!c || c.source !== "purchasable") {
          throw new Error(`Pack ${p.id} cosmetic grant ${g.itemId} must be a purchasable cosmetic (§3.2.6).`);
        }
      } else if (g.kind !== "vehicle") {
        throw new Error(`Pack ${p.id} has an unknown grant kind "${(g as { kind: string }).kind}".`);
      }
    }
  }

  // ---- THE VOTIVE PACKS (guard added 2026-11-22, rulings §14). The four
  // rows were right by hand and pinned by nothing — no assert looped over
  // them and the Xsolla tripwire skipped them. This loop is the pin:
  // OWNER LAW 2026-11-13 (flat, no bonuses) with the standing price-point
  // shape — exactly one cent under the flat value ($4.99 for 1,000
  // Votives, not $5.00). A reprice, a bonus, or a misshapen new row
  // fails here by name.
  const votiveIds = new Set<string>();
  for (const p of VOTIVE_PACKS) {
    if (votiveIds.has(p.id)) throw new Error(`Votive pack id "${p.id}" is in the catalogue twice.`);
    votiveIds.add(p.id);
    if (p.bonus !== 0) {
      throw new Error(`Votive pack ${p.id} carries a bonus of ${p.bonus} — the flat law allows none (owner 2026-11-13).`);
    }
    const expectedVotivePrice = p.votives * 0.005 - 0.01;
    if (Math.abs(p.priceUsd - expectedVotivePrice) > 1e-9) {
      throw new Error(`Votive pack ${p.id} is priced at $${p.priceUsd} — the flat law prices ${p.votives} Votives at $${expectedVotivePrice.toFixed(2)} (half a cent each, one cent under at the price point).`);
    }
    const hit = hitsForbidden(p.name);
    if (hit) throw new Error(`Votive pack ${p.id} touches forbidden power vocabulary ("${hit}").`);
  }

  // ---- THE SIX SPEED-UP ROWS (2026-09-27). The store sells TIME, so the guard
  // around it is STRUCTURAL, and this is where a catalogue that crossed a line
  // fails the build: exactly one row per sellable size, never a row for an earned
  // size, a pack count and price struck by the two price laws (the flat
  // half-penny-a-minute unit rate, 2026-11-13; the $2.99 minimum buy,
  // 2026-11-24), a
  // product id that is either unset or non-blank, and NO grant payload of any kind
  // (a speed-up grants time and nothing else — no resource, no strength, no scored
  // currency, no season tier). The war-hardware tripwire above is UNTOUCHED by all
  // of this and still applies to every name here.
  const sellableRows = TIME_TOKEN_PACKS.map((p) => p.sizeId);
  if (sellableRows.length !== SELLABLE_TIME_TOKEN_SIZES.length) {
    throw new Error(`The time-token catalogue must carry exactly one row per sellable size (${sellableRows.length} rows for ${SELLABLE_TIME_TOKEN_SIZES.length} sizes).`);
  }
  for (const p of TIME_TOKEN_PACKS) {
    if (!isSellableTimeTokenSize(p.sizeId)) {
      throw new Error(`Time-token row ${p.id} sells "${p.sizeId}", which is not a sellable size — the earned sizes are never sold (2026-09-27).`);
    }
    if (p.id !== timeTokenPackId(p.sizeId)) {
      throw new Error(`Time-token row ${p.id} must be named "${timeTokenPackId(p.sizeId)}" for its size.`);
    }
    if (sellableRows.filter((s) => s === p.sizeId).length !== 1) {
      throw new Error(`Time-token size "${p.sizeId}" is sold twice — one price per size.`);
    }
    const hit = hitsForbidden(p.name);
    if (hit) throw new Error(`Time-token row ${p.id} touches forbidden power vocabulary ("${hit}").`);
    const tokenHit = hitsForbidden(p.tokenName);
    if (tokenHit) throw new Error(`Time-token row ${p.id} touches forbidden power vocabulary ("${tokenHit}").`);
    if (!Number.isInteger(p.count) || p.count < 1) {
      throw new Error(`Time-token row ${p.id} grants a bad token count (${p.count}) — a purchase grants a whole number of tokens, at least one.`);
    }
    if (!(p.priceUsd > 0)) {
      throw new Error(`Time-token row ${p.id} must carry a real price (> 0) — a speed-up is sold, not given away.`);
    }
    if (typeof p.providerSkuId !== "string" || p.providerSkuId !== p.providerSkuId.trim()) {
      throw new Error(`Time-token row ${p.id} has a malformed SKU — it is either the empty string (unset) or a real Xsolla catalog SKU.`);
    }
    // A SET SKU must be the row's own Xsolla catalog SKU. This is the check that
    // keeps a placeholder ("TODO", a made-up id) from passing as wiring now that
    // the real SKUs are in: the referee already treats "" as "not sellable", and
    // this makes anything the catalog does not recognise fail the build instead.
    if (p.providerSkuId && p.providerSkuId !== xsollaSkuFor(p.id)) {
      throw new Error(`Time-token row ${p.id} carries "${p.providerSkuId}", which is not its Xsolla catalog SKU.`);
    }
    if ((p as { grants?: unknown }).grants !== undefined) {
      throw new Error(`Time-token row ${p.id} carries a grant payload — a speed-up grants TIME ONLY (owner ruling 2026-09-27).`);
    }
  }
  for (const id of SELLABLE_TIME_TOKEN_SIZES) {
    if (!TIME_TOKEN_PACKS.some((p) => (p.sizeId as string) === id)) {
      throw new Error(`Sellable size "${id}" has no catalogue row — a size with no price is not sellable.`);
    }
  }
  for (const id of EARNED_TIME_TOKEN_SIZES) {
    if (TIME_TOKEN_PACKS.some((p) => (p.sizeId as string) === id)) {
      throw new Error(`The earned size "${id}" has a price — 1m and 5m are never sold (owner, 2026-09-27).`);
    }
  }
  // HALF A PENNY PER MINUTE, FLAT (owner law 2026-11-13) — the UNIT value
  // of a token; it stands unchanged. THE $2.99 MINIMUM BUY (owner law
  // 2026-11-24) governs the SHELF over it: a size whose unit price is
  // under $2.99 sells as a pack of ceil($2.99 ÷ unit) tokens at $2.99 —
  // the SMALLEST count that reaches the minimum — and a size at or over
  // the minimum sells singly at its unit price. A row off either law
  // fails the build, by name. (This supersedes the Nov 13 shelf pin,
  // which priced every row at exactly its unit price; the Nov 13 unit
  // rate itself is untouched, and the falling-$/hour rule it replaced
  // stays struck.)
  for (const p of TIME_TOKEN_PACKS) {
    const unit = timeTokenUnitUsd(p.sizeId);
    const expectedCount = unit >= TIME_TOKEN_MIN_PURCHASE_USD
      ? 1
      : Math.ceil(TIME_TOKEN_MIN_PURCHASE_USD / unit - 1e-9);
    const expectedPrice = unit >= TIME_TOKEN_MIN_PURCHASE_USD ? unit : TIME_TOKEN_MIN_PURCHASE_USD;
    if (p.count !== expectedCount) {
      throw new Error(`Time-token row ${p.id} grants ${p.count} token(s) — off the minimum-buy law: at $${unit.toFixed(2)} a token, the $2.99 minimum buy is a pack of ${expectedCount} (owner law 2026-11-24).`);
    }
    if (Math.abs(p.priceUsd - expectedPrice) > 1e-9) {
      throw new Error(`Time-token row ${p.id} is priced at $${p.priceUsd} — off the minimum-buy law: this pack's price is $${expectedPrice.toFixed(2)} (owner laws 2026-11-13 + 2026-11-24).`);
    }
  }
  // And no head-start pack may smuggle a timer in through the pack path.
  if (HEAD_START_PACKS.some((p) => (p as { grants?: { kind?: string }[] }).grants?.some((g) => g?.kind === "time"))) {
    throw new Error("A head-start pack grants a timer — time is sold as a token, never inside a pack (§3.2).");
  }

  // ---- THE TOKEN BUNDLES (2026-10-27). Same structural guard as the rows
  // above, one shape over: contents are counts of SELLABLE sizes only (an
  // earned size in a bundle would be a priced 1m/5m through the back door),
  // the price is a real bundle price — positive, below the contents'
  // buy-separately sum, and never deeper than half that sum (the War
  // Bundles' misprint floor), the SKU is the row's own Xsolla catalog SKU,
  // and there is NO payload beyond the token counts themselves.
  const bundleIds = new Set<string>();
  for (const b of TIME_TOKEN_BUNDLES) {
    if (bundleIds.has(b.id)) throw new Error(`Time-token bundle id "${b.id}" is in the catalogue twice.`);
    bundleIds.add(b.id);
    if (TIME_TOKEN_PACK_BY_ID[b.id]) throw new Error(`Time-token bundle ${b.id} collides with a single-token row id.`);
    const hit = hitsForbidden(b.name);
    if (hit) throw new Error(`Time-token bundle ${b.id} touches forbidden power vocabulary ("${hit}").`);
    const entries = Object.entries(b.contents);
    if (entries.length === 0) throw new Error(`Time-token bundle ${b.id} carries no tokens.`);
    let tokenCount = 0;
    for (const [sizeId, count] of entries) {
      if (!isSellableTimeTokenSize(sizeId)) {
        throw new Error(`Time-token bundle ${b.id} carries "${sizeId}", which is not a sellable size — the earned sizes are never sold, bundled or not (2026-09-27).`);
      }
      if (!Number.isInteger(count) || (count ?? 0) < 1) {
        throw new Error(`Time-token bundle ${b.id} carries a bad count for "${sizeId}" (${count}).`);
      }
      tokenCount += count ?? 0;
    }
    if (tokenCount < 2) throw new Error(`Time-token bundle ${b.id} holds ${tokenCount} token(s) — a bundle is several tokens, or it is a pack row.`);
    const separate = timeTokenBundleSeparateUsd(b);
    if (!(b.priceUsd > 0) || b.priceUsd >= separate) {
      throw new Error(`Time-token bundle ${b.id} price ${b.priceUsd} must be positive and below its contents' separate sum ${separate}.`);
    }
    if (b.priceUsd < separate * 0.5) {
      throw new Error(`Time-token bundle ${b.id} price ${b.priceUsd} is deeper than half its contents' separate sum ${separate} — a misprint, not a bundle price.`);
    }
    if (typeof b.providerSkuId !== "string" || !b.providerSkuId || b.providerSkuId !== xsollaSkuFor(b.id)) {
      throw new Error(`Time-token bundle ${b.id} carries "${b.providerSkuId}", which is not its Xsolla catalog SKU.`);
    }
    if ((b as { grants?: unknown }).grants !== undefined) {
      throw new Error(`Time-token bundle ${b.id} carries a grant payload — a bundle grants TIME ONLY (owner ruling 2026-09-27).`);
    }
  }

  // §4.3: premium track contains NO Scrip, NO Season Sigils, NO XP, no
  // research, no devotion — strictly cosmetic/votive/convenience.
  for (const t of SEASON_TIERS) {
    const pr = t.premium;
    if (pr.kind === "scrip" || pr.kind === "sigil") {
      throw new Error(`Premium tier ${t.tier} must not grant ${pr.kind} (§4.3).`);
    }
    const hit = hitsForbidden(pr.label);
    if (hit) throw new Error(`Premium tier ${t.tier} label touches forbidden power vocabulary ("${hit}").`);
    if (pr.kind === "cosmetic" || pr.kind === "showcase") {
      if (!pr.item || !SEASON_COSMETIC_BY_ID[pr.item.id]) {
        throw new Error(`Premium tier ${t.tier} references an unknown seasonal cosmetic.`);
      }
    }
    if (pr.kind === "convenience" && !CONVENIENCE_ITEMS[pr.itemId!]) {
      throw new Error(`Premium tier ${t.tier} references an unknown convenience item.`);
    }
    // Free track: capstone at 28 must be the deed cosmetic.
    if (t.tier === SEASON_TIER_COUNT && t.free.kind !== "capstone_deed") {
      throw new Error(`Tier 28 free capstone must be the deed cosmetic (§4.2).`);
    }
  }

  // §5 leak list echoed: no randomized purchases exist in the catalog at all
  // (every purchase is a known, named item — "a store, not a lottery").
  if (MONETIZATION_CONFIG.allowRandomizedPurchases) {
    throw new Error("allowRandomizedPurchases is true — the spec locks this OFF (§8.3).");
  }
  if (MONETIZATION_CONFIG.allowScripVotiveConversion) {
    throw new Error("allowScripVotiveConversion is true — the spec locks conversion OFF (§1.3/§8.2).");
  }
}

/** Structural guardrail: this module must expose NO conversion/exchange path.
 *  The ledger has exactly one earn-side and one spend-side entry point; a
 *  "convert" function would change the export surface and this check fails. */
export function assertNoConversionPath(): void {
  const surface = Object.keys(monetizationSurface());
  for (const name of surface) {
    const hit = /convert|exchange|swap|fx/i.exec(name);
    if (hit) throw new Error(`The monetization module exposes ${name} — a conversion path must never exist (§1.3).`);
  }
}

/** Enumeration used by assertNoConversionPath (a plain import of * as m would
 *  create a circular self-reference in asserts; listing the seam surface here
 *  keeps the check honest and cheap). */
function monetizationSurface(): Record<string, unknown> {
  return {
    grantCurrency, spendCurrency, owns, ownsPack, ownsPass, grantEntitlement,
    revokeEntitlement, equipCosmetic, awardDeedCosmetic, applyPack,
    purchaseWithVotives, applyExternalPurchase, claimTierReward,
    purchasePremiumPass, grantPremiumPass, recordSeasonEvent,
    createPaymentProvider, createStubPaymentProvider, ensureMonetization,
    tierFromXp, walletView, assertCatalogFair, assertNoConversionPath,
  };
}

/** Non-secret wallet view used by the storefront seam (api getWalletFn). */
export function walletView(state: GameState) {
  ensureMonetization(state);
  return {
    currency: {
      scrip: Math.floor(state.currency.scrip * 100) / 100,
      votives: Math.floor(state.currency.votives * 100) / 100,
    },
    entitlements: {
      cosmetics: [...state.entitlements.cosmetics],
      packs: [...state.entitlements.packs],
      passes: [...state.entitlements.passes],
      vehicles: [...state.entitlements.vehicles],
      conveniences: [...state.entitlements.conveniences],
      sigils: state.entitlements.sigils,
      equips: { ...state.entitlements.equips },
    },
    battlePass: {
      seasonId: state.battlePass.seasonId,
      tier: tierFromXp(state.battlePass.xp),
      xp: Math.floor(state.battlePass.xp),
      xpToNextTier: MONETIZATION_CONFIG.seasonXpPerTier - (state.battlePass.xp % MONETIZATION_CONFIG.seasonXpPerTier),
      premium: state.battlePass.premium,
      claimed: [...state.battlePass.claimed],
      dayObjectives: [...state.battlePass.dayObjectives],
      weekCounts: { ...state.battlePass.weekCounts },
      weekCompleted: [...state.battlePass.weekCompleted],
    },
  };
}

/** Season XP needed for the next tier (0 when at the cap). */
export function xpToNextTier(xp: number): number {
  const per = MONETIZATION_CONFIG.seasonXpPerTier;
  return tierFromXp(xp) >= SEASON_TIER_COUNT ? 0 : per - (xp % per);
}
// ============================================================================
// i18n helpers — render-time key views over the monetization catalogues.
// Keys live in cfg.monet.*; the English literals above stay the source of
// truth per the DATA-file convention (t("<key>", <literal>) at render time).
// No logic changes: these are pure views over the same tables.
// ============================================================================
import type { T } from "./i18n/types";

/**
 * Catalogue id → key id: "the-observatory-hull" → "theObservatoryHull",
 * "votive-small" → "votiveSmall", "launch_expedition" → "launchExpedition",
 * "base_cart" → "baseCart". Keys allow no hyphens or underscores.
 */
export function catalogKeyId(id: string): string {
  return id
    .replace(/[-_]+([A-Za-z0-9])/g, (_m, c: string) => c.toUpperCase())
    .replace(/[-_]+/g, "");
}

/** Purchasable/deed cosmetic display name. */
export function cosmeticNameT(t: T, c: CosmeticDef): string {
  return t(`cfg.monet.cosmetic.${catalogKeyId(c.id)}.name`, c.name);
}

/** Purchasable/deed cosmetic blurb. */
export function cosmeticBlurbT(t: T, c: CosmeticDef): string {
  return t(`cfg.monet.cosmetic.${catalogKeyId(c.id)}.blurb`, c.blurb);
}

/** Votive pack display name ("votive-small" → cfg.monet.votivePack.votiveSmall.name). */
export function votivePackNameT(t: T, p: VotivePackDef): string {
  return t(`cfg.monet.votivePack.${catalogKeyId(p.id)}.name`, p.name);
}

/** Head-start pack display name / blurb / play-equivalent line. */
export function headStartPackNameT(t: T, p: HeadStartPackDef): string {
  return t(`cfg.monet.pack.${catalogKeyId(p.id)}.name`, p.name);
}
export function headStartPackBlurbT(t: T, p: HeadStartPackDef): string {
  return t(`cfg.monet.pack.${catalogKeyId(p.id)}.blurb`, p.blurb);
}
export function headStartPackPlayT(t: T, p: HeadStartPackDef): string {
  return t(`cfg.monet.pack.${catalogKeyId(p.id)}.play`, p.playEquivalent);
}

/** One grant row's player-facing note ("Votives", "base supplies bundle …", …). */
export function headStartPackGrantNoteT(t: T, packId: string, g: PackGrant): string {
  const what =
    g.kind === "resource" ? g.key
    : g.kind === "currency" ? g.currency
    : g.kind === "cosmetic" ? catalogKeyId(g.itemId)
    : catalogKeyId(g.vehicleId);
  return t(`cfg.monet.pack.${catalogKeyId(packId)}.grants.${g.kind}.${what}`, g.note);
}

/** Sellable size → key id ("30m" → "halfHour", "24h" → "day", …). */
const TIME_TOKEN_KEY_ID: Record<SellableTimeTokenSizeId, string> = {
  "30m": "halfHour",
  "1h": "oneHour",
  "2h": "twoHour",
  "8h": "eightHour",
  "12h": "twelveHour",
  "24h": "day",
  "48h": "twoDay",
};

/** Time-token pack display name (keyed by size, not catalogue row). */
export function timeTokenPackNameT(t: T, p: TimeTokenPackDef): string {
  const keyId = TIME_TOKEN_KEY_ID[p.sizeId] ?? catalogKeyId(p.sizeId);
  return t(`cfg.monet.timeToken.${keyId}.name`, p.name);
}

/** Season-0 cosmetic display name ("s0-facade-brass" → cfg.monet.seasonCosmetic.s0FacadeBrass.name). */
export function seasonCosmeticNameT(t: T, c: SeasonalCosmetic): string {
  return t(`cfg.monet.seasonCosmetic.${catalogKeyId(c.id)}.name`, c.name);
}

/** Battle-pass tier reward label for one track. */
export function battlePassTierLabelT(t: T, tier: BattlePassTier, track: "free" | "premium"): string {
  const reward = track === "free" ? tier.free : tier.premium;
  return t(`cfg.monet.pass.tier${tier.tier}.${track}`, reward.label);
}

/** Daily objective description (no interpolation). */
export function dailyObjectiveDescT(t: T, o: SeasonObjectiveDef): string {
  return t(`cfg.monet.objectives.daily.${catalogKeyId(o.id)}.desc`, o.description);
}

/** Weekly objective description (carries {target} where the table has one). The key
 *  template is inline so the i18n-verify key scan sees the family. */
export function weeklyObjectiveDescT(t: T, o: SeasonObjectiveDef): string {
  if (o.id === "expedition_complete") return t(`cfg.monet.objectives.weekly.${catalogKeyId(o.id)}.desc`, o.description, { target: WEEKLY_EXPEDITION_TARGET });
  if (o.id === "codex_recovered") return t(`cfg.monet.objectives.weekly.${catalogKeyId(o.id)}.desc`, o.description, { target: WEEKLY_CODEX_TARGET });
  if (o.id === "daily_list") return t(`cfg.monet.objectives.weekly.${catalogKeyId(o.id)}.desc`, o.description, { target: WEEKLY_DAILY_LIST_TARGET });
  return t(`cfg.monet.objectives.weekly.${catalogKeyId(o.id)}.desc`, o.description);
}

/** Currency display name ("Scrip" / "Votives"). */
export function currencyDisplayNameT(t: T, c: CurrencyId): string {
  return t(`cfg.monet.currency.${c}`, MONETIZATION_CONFIG.currencyNames[c]);
}

/** Convenience item display name / purchase note. */
export function convenienceNameT(t: T, item: { id: string; name: string }): string {
  return t(`cfg.monet.convenience.${catalogKeyId(item.id)}.name`, item.name);
}
export function convenienceNoteT(t: T, item: { id: string; note: string }): string {
  return t(`cfg.monet.convenience.${catalogKeyId(item.id)}.note`, item.note);
}
