// STOREFRONT OVERLAY — Rung 1b (visual-pass-1-storefront.md §2–§5,
// design-system-rung1-spec §D).
//
// The storefront is LIVE: MONETIZATION_CONFIG.storefrontEnabled has been true
// since 2026-10-01, and this overlay is the store — Votive packs, head-start
// packs, time tokens and offers through the Xsolla seam, cosmetics and the
// Gilt Chronicle season pass through the Votives rail. A purchase control
// locks (75% + lock glyph) only for the honest reasons the card itself names:
// the ledger shut, the player signed out, or that SKU not for sale. No badge
// dots, no countdowns, no urgency theater — permanent spec locks.
//
// COPY — OWNER RULING 2026-09-13: the player-facing store PRESENTS the packs and
// lets people buy. It carries NO pay-to-win and NO limitation language — no G1–G4
// footer, no "no solo win", no "earnable in play / a head start within the earned
// cap" framing, no "no tier skips", no what-you-can't-do framing. Those guardrails
// are INTERNAL and stay internal: assertCatalogFair() in game/monetization.ts, the
// fairness checks in monetization-verify.ts, and design/*.md. This surface renders
// the copy the PLAYER reads, in the player's own language (the catalogue keys
// below), and nothing else.
//
// Design locks still enforced here (asserted by wcag-tests):
//   · EARNED badge = black #11161d on bg-purity (✓ EARNED, server ownership)
//   · gold CTA = the ONLY gold CTA in the app: bg-purity text-[#11161d]
//     (white-on-gold is banned, 1.44:1)
//   · price chips = text-1 on surf-4, 12px bold
//   · play-equivalent tag = ember-soft 11px on surf-0 inset
//   · no emoji anywhere in this markup — the 16px line-icon family (icons.tsx)
//   · wallet renders server state only; .num on every balance/value
import { Icon, type IconName } from "./icons";
import { Sheet, SheetHeader } from "./Sheet";
import PageBanner from "./PageBanner";
import { Bdi } from "./ui/Bdi";
import { useLang, useT } from "./i18n/I18n";
import { formatNumber, formatUsd } from "../game/i18n/format";
import { openMaterialSheet, type MaterialSheetId } from "../game/material-sheet";
import { SplitValue } from "./i18n/SplitValue";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { createPressGate, receiptHeadline, receiptTotalsLine, spendReceipt } from "../game/click-law";
import { isCheckoutTimeout, withCheckoutTimeout } from "../game/checkout-timeout";
import { playAction } from "../game/audio/action-sounds";
import { sound } from "../game/sound";
import {
  MONETIZATION_CONFIG,
  HEAD_START_PACKS,
  VOTIVE_PACKS,
  TIME_TOKEN_PACKS,
  TIME_TOKEN_BUNDLES,
  timeTokenBundleSeparateUsd,
  PREMIUM_PASS_PRICE_VOTIVES,
  PURCHASABLE_COSMETICS,
  DEED_COSMETICS,
  COSMETICS,
  SEASON_COSMETICS,
  SEASON_TIERS,
  tierFromXp,
  type PackGrant,
  type HeadStartPackDef,
  type VotivePackDef,
  type TimeTokenPackDef,
  type TimeTokenBundleDef,
} from "../game/monetization";
import { isSellable } from "../game/payments/xsolla-catalog";
import { applyXpPackFn, equipCosmeticFn, purchasePremiumPassFn, purchaseStoreOfferFn, purchaseWithVotivesFn, unequipCosmeticFn, xsollaCheckoutFn } from "../game/api";
import { COSMETIC_ART } from "../game/cosmetic-art";
import {
  EXTRACTION_CONTRACT,
  EXTRACTION_DEAL_HELD_NOTE,
  EXTRACTION_DEAL_ON_SALE,
  RECOVERY_EXPEDITE,
  FIELD_KIT_HELD_NOTE,
  FIELD_KIT_ON_SALE,
  TURRET_PACKS_HELD_NOTE,
  TURRET_PACKS_ON_SALE,
  WAR_BUNDLES,
  XP_PACKS,
  XP_PACK_BY_ID,
  HERO_XP_ROAD_TOTAL,
  HERO_XP_FULL_ROAD_USD,
  TURRET_PACK_STORE_ITEMS,
  TURRET_PACK_STORE_BY_ID,
  MEDPACK_STORE_ITEM,
  MEDPACK_STRONG_STORE_ITEM,
  FIELD_KIT,
  fieldKitSeparateVotives,
  bundleSeparateVotives,
  dailySpecials,
  featuredSpecial,
  FEATURED_WEEK_MS,
  type DailySpecialOffer,
  type FeaturedSpecialOffer,
  type WarBundleDef,
  type XpPackDef,
  type TurretPackStoreItem,
} from "../game/store-offers";
import { TURRET_BUILD_MINUTES } from "../game/turret-packs";
import { turretPaintingUrl } from "../game/turret-art";
import { heroLevel, type HeroUnit } from "../game/hero-xp";
import { savePurchaseIntent, walletSignature } from "../game/payments/purchase-intent";
import type { GameState, CosmeticSlot } from "../game/types";

// ---- the store's own copy -------------------------------------------------

/**
 * The catalogue key for one grant bullet — `store.pack.<pack>.g.<kind>.<what>`.
 * The pack's blurb / play-equivalent lines are written as inline templates at the
 * call site (`store.pack.${pack.id}.blurb`) on purpose: that is the shape the i18n
 * suite recognises as a dynamic key family, so a store line cannot quietly go
 * missing from the catalogue.
 */
function grantNoteKey(packId: string, g: PackGrant): string {
  const what =
    g.kind === "resource" ? g.key
    : g.kind === "currency" ? g.currency
    : g.kind === "cosmetic" ? g.itemId
    : g.vehicleId;
  return `store.pack.${packId}.g.${g.kind}.${what}`;
}

const SLOT_ICON: Record<CosmeticSlot, IconName> = {
  cradleFacade: "building",
  banner: "emblem",
  vehicleTrim: "cart",
  shrineMotif: "bell",
  leaderGarb: "person",
  sigilFrame: "star",
  palette: "palette",
};

/** Per-cosmetic shelf PICTURES (owner 2026-11-13: every cosmetic row
 *  carries a picture and one plain line). The table itself now lives
 *  in game/cosmetic-art.ts — the ONE seam every show surface reads
 *  (skin-show build, Nov 15 2026): the shelf, the public face, the
 *  Cradle facade, the arena showroom and the ground flags all dress
 *  from the same pictures. An id with no art yet stands on its slot
 *  icon rather than a faked picture. */

/** The plain line's second half, per slot: where the piece shows, and
 *  that it is looks-only. The catalogue keys are
 *  `store.cosmetic.where.<slot>`; these literals are the English fallback
 *  in the component's own convention. The blurb (what the piece IS) is
 *  the first half, rendered from the cosmetic catalogue as before.
 *  SKIN SHOW (Nov 15 2026): the lines now name the surfaces that
 *  actually render the piece — the flagpole and whip antenna for
 *  banners, the public face and arena showroom for garb (the ground
 *  hero's painted skin cannot wear a coat overlay; that gap is named
 *  in the build report, never papered over here). */
const COSMETIC_WHERE: Record<CosmeticSlot, string> = {
  cradleFacade: "Shows on your Cradle's outside, and on your colony's public face for visitors. Looks only — nothing in play changes.",
  banner: "Flies on your home-ground flagpole and your buggy's whip antenna, and on your colony's public face. Looks only — nothing in play changes.",
  vehicleTrim: "Shows on your vehicles in the field. Looks only — nothing in play changes.",
  shrineMotif: "Shows at your shrine in the Cradle. Looks only — nothing in play changes.",
  leaderGarb: "Your Leader wears it in the arena showroom, and it dresses your colony's public face. Looks only — nothing in play changes.",
  sigilFrame: "Shows as the frame around your colony emblem. Looks only — nothing in play changes.",
  palette: "Shows in the colours of your purchased skins. Looks only — nothing in play changes.",
};

/** A cosmetic row's face: its picture when the art table has one, the
 *  slot icon until then. */
function CosmeticFace({ id, slot }: { id: string; slot: CosmeticSlot }) {
  const art = COSMETIC_ART[id];
  if (art) {
    return <img src={art} alt="" className="h-11 w-11 shrink-0 rounded border border-line object-cover" />;
  }
  return <Icon name={SLOT_ICON[slot]} size={20} className="shrink-0 text-text-3" />;
}

const PACK_GRANT_ICON: Record<string, IconName> = {
  supplies: "crate",
  gas: "fuel",
  medkit: "aegis",
  mechkit: "gear",
  armorkit: "armor",
  skmech: "gear",
  battery: "coin",
  hazmat: "shield",
  shots: "gear",
  alloys: "gear",
  currency: "coin",
  cosmetic: "emblem",
  vehicle: "cart",
};

function WalletNum({ value, tone }: { value: number; tone: string }) {
  const lang = useLang();
  const v = Math.floor(value);
  return (
    <b key={v} className={`wallet-num ${tone}`}>
      <Bdi dir="ltr" className="num">{formatNumber(lang, v)}</Bdi>
    </b>
  );
}

function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-text-3">{children}</h3>
  );
}

/** ✓ EARNED — black on bg-purity, server-owned entitlement only (12.59:1). */
function EarnedBadge() {
  const t = useT();
  return (
    <span className="chip bg-purity font-semibold text-[#11161d]">
      <Icon name="check" size={12} className="mr-1 shrink-0" />
      {t("store.earned", "EARNED")}
    </span>
  );
}

/** DEED · LOCKED — text-2 on surf-4 (6.14:1; NEVER text-3 here — 4.3:1 < AA). */
function DeedLockedChip() {
  const t = useT();
  return (
    <span className="chip bg-surf-4 text-text-2">
      <Icon name="lock" size={12} className="mr-1 shrink-0" />
      {t("store.deedLocked", "DEED · LOCKED")}
    </span>
  );
}

/** A resource grant's explanation-sheet id (owner 2026-10-14): a buyer
 *  deciding on a pack can tap what it grants and read what the thing IS,
 *  what it's for, and how it's earned — before money moves. */
const GRANT_SHEET_IDS: Record<string, MaterialSheetId> = {
  supplies: "supplies",
  gas: "gas",
  medkit: "medkit",
  mechkit: "mechkit",
  armorkit: "armorkit",
  skmech: "skmech",
  battery: "battery",
  hazmat: "hazmat",
  shots: "shots",
  alloys: "alloy",
};

function grantSheetId(g: PackGrant): MaterialSheetId | null {
  return g.kind === "resource" ? (GRANT_SHEET_IDS[g.key] ?? null) : null;
}

function GrantLine({ g, packId }: { g: PackGrant; packId: string }) {
  const t = useT();
  const icon: IconName =
    (g.kind === "resource" && PACK_GRANT_ICON[g.key]) ||
    (g.kind === "currency" ? "coin" : g.kind === "cosmetic" ? "emblem" : "cart");
  const sheetId = grantSheetId(g);
  return (
    <li className="flex items-start gap-2 text-xs text-text-2">
      <Icon name={icon} size={14} className="mt-px shrink-0 text-text-3" />
      {/* The English source stays the catalog literal in game/monetization.ts (so
          assertCatalogFair keeps policing the wording); the catalogue carries it in
          all five languages. */}
      {sheetId ? (
        <button
          type="button"
          onClick={() => openMaterialSheet({ id: sheetId })}
          className="py-0.5 text-left underline decoration-dotted decoration-gray-500 underline-offset-2 hover:text-text-1"
        >
          {t(grantNoteKey(packId, g), g.note)} <span aria-hidden="true" className="text-text-3">ⓘ</span>
        </button>
      ) : (
        <span>{t(grantNoteKey(packId, g), g.note)}</span>
      )}
    </li>
  );
}

function PackCard({
  pack,
  storeOpen,
  signedIn,
  onBuy,
  buying,
}: {
  pack: HeadStartPackDef;
  storeOpen: boolean;
  signedIn: boolean;
  onBuy: (skuId: string) => void;
  buying: boolean;
}) {
  const t = useT();
  // A SKU with no Xsolla catalog row configured is NEVER presented as buyable, and a
  // signed-out player has no account to attach to a purchase — so the control
  // stays locked and says why.
  const buyable = storeOpen && signedIn && isSellable(pack.id);
  return (
    <article className="rounded-lg border border-line bg-surf-2 p-3">
      <div className="flex items-center gap-2.5">
        <Icon name="crate" size={24} className="shrink-0 text-ember-soft" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text-1">{pack.name}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-text-3">
            {t(`store.pack.${pack.id}.blurb`, pack.blurb)}
          </div>
        </div>
        <span className="chip shrink-0 bg-surf-4 text-xs font-bold text-text-1">
          <Bdi dir="ltr" className="num">{"$" + formatUsd(pack.priceUsd)}</Bdi>
        </span>
      </div>
      <ul className="mt-2 space-y-1">
        {pack.grants.map((g, i) => (
          <GrantLine key={i} g={g} packId={pack.id} />
        ))}
      </ul>
      {/* Play-equivalent tag — a plain comparison to play, in the player's language. */}
      <div className="mt-2 rounded bg-surf-0 px-2 py-1.5 text-[11px] leading-snug text-ember-soft">
        {t(`store.pack.${pack.id}.play`, pack.playEquivalent)}
      </div>
      {buyable ? (
        <button
          type="button"
          onClick={() => { playAction("buy"); onBuy(pack.id); }}
          disabled={buying}
          aria-disabled={buying}
          data-testid={buying ? "store-buy-busy" : "store-buy"}
          data-primary-action="buy"
          className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-semibold text-text-1 disabled:opacity-70"
        >
          <Icon name="card" size={14} className="shrink-0 text-ember-soft" />
          {buying
            ? t("store.buyOpening", "Opening checkout…")
            : (<>{t("store.buy", "Buy")} ·{" "}<Bdi dir="ltr" className="num">{"$" + formatUsd(pack.priceUsd)}</Bdi></>)}
        </button>
      ) : (
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="storef-disabled mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-medium text-text-2"
        >
          <Icon name="lock" size={14} className="shrink-0" />
          {!storeOpen
            ? t("store.ledgerOpens", "The ledger opens when the world is ready")
            : !signedIn
              ? t("store.signInToBuy", "Sign in to purchase")
              : t("store.notForSale", "Not for sale yet")}
        </button>
      )}
    </article>
  );
}

/** Votive packs — real money, bought through Xsolla Pay Station. Rendered as
 *  part of the seam whether or not the store is open (consistent with the rest
 *  of the ledger); the buy control appears only when the store is open, the
 *  player is signed in, and that SKU's link is configured. */
function VotiveCard({
  pack,
  storeOpen,
  signedIn,
  onBuy,
  buying,
}: {
  pack: VotivePackDef;
  storeOpen: boolean;
  signedIn: boolean;
  onBuy: (skuId: string) => void;
  buying: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const buyable = storeOpen && signedIn && isSellable(pack.id);
  return (
    <article className="flex items-center gap-2.5 rounded-lg border border-line bg-surf-2 p-3">
      <Icon name="coin" size={22} className="shrink-0 text-ember-soft" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-text-1">{pack.name}</div>
        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-text-3">
          <span>
            <SplitValue
              k="store.votivesAmount"
              params={{ votives: formatNumber(lang, pack.votives) }}
            />
          </span>
          {pack.bonus > 0 && (
            <span className="text-ember-soft">
              {t("store.votivesBonus", { bonus: formatNumber(lang, pack.bonus) })}
            </span>
          )}
        </div>
      </div>
      <span className="chip shrink-0 bg-surf-4 text-xs font-bold text-text-1">
        <Bdi dir="ltr" className="num">{"$" + formatUsd(pack.priceUsd)}</Bdi>
      </span>
      {buyable ? (
        <button
          type="button"
          onClick={() => { playAction("buy"); onBuy(pack.id); }}
          disabled={buying}
          aria-disabled={buying}
          data-testid={buying ? "store-buy-busy" : "store-buy"}
          data-primary-action="buy"
          className="flex min-h-[44px] shrink-0 items-center rounded-md border border-line bg-surf-3 px-3 text-xs font-semibold text-text-1 disabled:opacity-70"
        >
          {buying ? t("store.buyOpening", "Opening checkout…") : t("store.buy", "Buy")}
        </button>
      ) : (
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="storef-disabled shrink-0 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-medium text-text-2"
        >
          <Icon name="lock" size={13} className="mx-auto" />
        </button>
      )}
    </article>
  );
}

/** The token shelf's per-size line — what the token IS, in the player's
 *  language (catalogue key family `store.token.<id>.blurb`). */
const TOKEN_BLURBS: Record<string, string> = {
  "time-token-30m": "Thirty minutes off a single running timer.",
  "time-token-1h": "One hour off a single running timer.",
  "time-token-2h": "Two hours off a single running timer.",
  "time-token-8h": "Eight hours off a single running timer — a working day, gone.",
  "time-token-12h": "Twelve hours off a single running timer.",
  "time-token-24h": "A full day off a single running timer.",
  "time-token-48h": "Two full days off a single running timer.",
};

/** Time tokens — real money, bought through Xsolla Pay Station like the
 *  packs (owner ruling 2026-10-15: tokens GO ON SALE — compressing the
 *  12-week season is intended). The card follows PackCard's shape exactly:
 *  the same isSellable gate, the same buy handler, the same Click Law busy
 *  state. The held count is the server's (`state.timeTokens`), so a buyer
 *  sees the shelf and their stock in one place. */
function TokenCard({
  pack,
  held,
  storeOpen,
  signedIn,
  onBuy,
  buying,
}: {
  pack: TimeTokenPackDef;
  held: number;
  storeOpen: boolean;
  signedIn: boolean;
  onBuy: (skuId: string) => void;
  buying: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const buyable = storeOpen && signedIn && isSellable(pack.id);
  return (
    <article className="rounded-lg border border-line bg-surf-2 p-3">
      <div className="flex items-center gap-2.5">
        <Icon name="spark" size={24} className="shrink-0 text-ember-soft" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text-1">{pack.name}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-text-3">
            {t(`store.token.${pack.id}.blurb`, TOKEN_BLURBS[pack.id] ?? "")}
          </div>
        </div>
        <span className="chip shrink-0 bg-surf-4 text-xs font-bold text-text-1">
          <Bdi dir="ltr" className="num">{"$" + formatUsd(pack.priceUsd)}</Bdi>
        </span>
      </div>
      <div className="mt-2 text-[11px] text-text-3">
        {t("store.tokens.held", "Held: {n}", { n: formatNumber(lang, held) })}
      </div>
      {buyable ? (
        <button
          type="button"
          onClick={() => { playAction("buy"); onBuy(pack.id); }}
          disabled={buying}
          aria-disabled={buying}
          data-testid={buying ? "store-buy-busy" : "store-buy"}
          data-primary-action="buy"
          className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-semibold text-text-1 disabled:opacity-70"
        >
          <Icon name="card" size={14} className="shrink-0 text-ember-soft" />
          {buying
            ? t("store.buyOpening", "Opening checkout…")
            : (<>{t("store.buy", "Buy")} ·{" "}<Bdi dir="ltr" className="num">{"$" + formatUsd(pack.priceUsd)}</Bdi></>)}
        </button>
      ) : (
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="storef-disabled mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-medium text-text-2"
        >
          <Icon name="lock" size={14} className="shrink-0" />
          {!storeOpen
            ? t("store.ledgerOpens", "The ledger opens when the world is ready")
            : !signedIn
              ? t("store.signInToBuy", "Sign in to purchase")
              : t("store.notForSale", "Not for sale yet")}
        </button>
      )}
    </article>
  );
}

/** A TURRET PACK card (store expansion, owner 2026-10-27) — one per kind,
 *  bought with held Votives through the store-offers door. The turret's
 *  name rides the canonical `beachhead.turret.<kind>` key; the blurb is
 *  one shared line with the kind's name and build clock in it. The card
 *  names the Defense Systems level that unlocks DEPLOYING the pack —
 *  the gate itself lives in turret-packs.ts, at deployment, not here. */
function TurretPackCard({
  item,
  held,
  storeOpen,
  signedIn,
  busy,
  onBuy,
  saleHeld,
}: {
  item: TurretPackStoreItem;
  held: number;
  storeOpen: boolean;
  signedIn: boolean;
  busy: boolean;
  onBuy: () => void;
  /** held from sale (store pass 2026-11-22) — the buy door stays shut */
  saleHeld?: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const buyable = storeOpen && signedIn && !saleHeld;
  const baseName = item.name.replace(/ Pack$/, "");
  const kindName = t(`beachhead.turret.${item.kind}`, baseName);
  const minutes = TURRET_BUILD_MINUTES[item.kind] ?? 0;
  return (
    <article className="rounded-lg border border-line bg-surf-2 p-3" data-testid={`store-turretpack-${item.kind}`}>
      <div className="flex items-center gap-2.5">
        <img src={turretPaintingUrl(item.kind)} alt={kindName} className="h-11 w-11 shrink-0 rounded border border-line object-cover" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text-1">
            {kindName} · {t("store.turretPacks.packWord", "Pack")}
          </div>
          <div className="mt-0.5 text-[11px] leading-snug text-text-3">
            {t("store.turretPacks.blurb", item.blurb, { name: kindName, minutes: formatNumber(lang, minutes) })}
          </div>
        </div>
        <VotivePrice amount={item.priceVotives} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-3">
        <span>{t("store.extraction.held", "Held: {n}", { n: formatNumber(lang, held) })}</span>
        {item.unlockLevel ? (
          <span>{t("store.turretPacks.unlock", "Deploys at Defense Systems {level}", { level: formatNumber(lang, item.unlockLevel) })}</span>
        ) : null}
      </div>
      <OfferBuyButton
        buyable={buyable}
        storeOpen={storeOpen}
        signedIn={signedIn}
        busy={busy}
        price={item.priceVotives}
        onBuy={onBuy}
      />
    </article>
  );
}

/** A TIME-TOKEN BUNDLE card (store expansion, owner 2026-10-27) — several
 *  tokens, one Xsolla purchase, priced below the parts. Same shape and
 *  gates as TokenCard. The bundle rows were DRAFT until the owner struck
 *  the prices (2026-11-24) and ordered them live (2026-11-25); if a row
 *  is ever held again (`enabled: false`) the card falls back to the
 *  honest "Not for sale yet" button. */
function TokenBundleCard({
  bundle,
  storeOpen,
  signedIn,
  onBuy,
  buying,
}: {
  bundle: TimeTokenBundleDef;
  storeOpen: boolean;
  signedIn: boolean;
  onBuy: (skuId: string) => void;
  buying: boolean;
}) {
  const t = useT();
  const buyable = storeOpen && signedIn && isSellable(bundle.id);
  const contents = Object.entries(bundle.contents)
    .map(([sizeId, count]) => `${count ?? 0}× ${TIME_TOKEN_PACKS.find((p) => p.sizeId === sizeId)?.name ?? sizeId}`)
    .join(" · ");
  const separate = timeTokenBundleSeparateUsd(bundle);
  return (
    <article className="rounded-lg border border-line bg-surf-2 p-3" data-testid={`store-tokenbundle-${bundle.id}`}>
      <div className="flex items-center gap-2.5">
        <Icon name="spark" size={24} className="shrink-0 text-ember-soft" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text-1">{t(`store.tokenBundle.${bundle.id}.name`, bundle.name)}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-text-3">
            {t(`store.tokenBundle.${bundle.id}.contents`, contents)}
          </div>
        </div>
        <span className="chip shrink-0 bg-surf-4 text-xs font-bold text-text-1">
          <Bdi dir="ltr" className="num">{"$" + formatUsd(bundle.priceUsd)}</Bdi>
        </span>
      </div>
      <div className="mt-2 text-[11px] text-text-3">
        {t("store.tokenBundle.separate", "Bought separately: {usd}", { usd: "$" + formatUsd(separate) })}
      </div>
      {buyable ? (
        <button
          type="button"
          onClick={() => { playAction("buy"); onBuy(bundle.id); }}
          disabled={buying}
          aria-disabled={buying}
          data-testid={buying ? "store-buy-busy" : "store-buy"}
          data-primary-action="buy"
          className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-semibold text-text-1 disabled:opacity-70"
        >
          <Icon name="card" size={14} className="shrink-0 text-ember-soft" />
          {buying
            ? t("store.buyOpening", "Opening checkout…")
            : (<>{t("store.buy", "Buy")} ·{" "}<Bdi dir="ltr" className="num">{"$" + formatUsd(bundle.priceUsd)}</Bdi></>)}
        </button>
      ) : (
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="storef-disabled mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-medium text-text-2"
        >
          <Icon name="lock" size={14} className="shrink-0" />
          {!storeOpen
            ? t("store.ledgerOpens", "The ledger opens when the world is ready")
            : !signedIn
              ? t("store.signInToBuy", "Sign in to purchase")
              : t("store.notForSale", "Not for sale yet")}
        </button>
      )}
    </article>
  );
}

/** The post-purchase return state. It NEVER grants anything: the entitlement
 *  arrives from the Xsolla webhook, and this panel only re-reads the wallet the
 *  server already holds. A forged return URL therefore buys nothing — the worst
 *  it can do is show "not confirmed yet". */
function PurchaseReturnPanel({ view }: { view: PurchaseReturnView }) {
  const t = useT();
  const line =
    view.status === "confirmed"
      ? t("store.return.confirmed", "Payment confirmed — your purchase is in your wallet.")
      : view.status === "checking"
        ? t("store.return.checking", "Checking with the server…")
        : t("store.return.pending", "Not confirmed yet. If you were charged, it lands within a minute — this screen grants nothing by itself.");
  return (
    <div className="mt-3 rounded-md border border-line bg-surf-2 px-2.5 py-2.5">
      <div className="flex items-center gap-2">
        <Icon
          name={view.status === "confirmed" ? "check" : "card"}
          size={14}
          className={`shrink-0 ${view.status === "confirmed" ? "text-purity" : "text-ember-soft"}`}
        />
        <span className="text-sm font-semibold text-text-1">
          {t("store.return.title", "Confirming your purchase")}
        </span>
      </div>
      <p className="mt-1.5 text-xs leading-snug text-text-2">{line}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={view.onCheckAgain}
          className="flex min-h-[44px] items-center rounded-md border border-line bg-surf-3 px-3 text-xs font-semibold text-text-1"
        >
          {t("store.return.checkAgain", "Check again")}
        </button>
        <button
          type="button"
          onClick={view.onDismiss}
          className="flex min-h-[44px] items-center rounded-md border border-line bg-surf-3 px-3 text-xs font-medium text-text-2"
        >
          {t("store.return.dismiss", "Dismiss")}
        </button>
      </div>
    </div>
  );
}


function PassRail({ state }: { state: GameState }) {
  const lang = useLang();
  const bp = state.battlePass;
  const tier = tierFromXp(bp.xp);
  const claimed = new Set(bp.claimed);
  const ownedCapstone = state.entitlements.cosmetics.includes("s0-banner-shatterlands");
  return (
    <div className="space-y-1.5">
      {SEASON_TIERS.map((t) => {
        const isCurrent = t.tier === tier;
        const freeClaimed = claimed.has(`${t.tier}-free`);
        const premClaimed = claimed.has(`${t.tier}-premium`);
        const isCapstone = t.free.kind === "capstone_deed";
        return (
          <div
            key={t.tier}
            className={`rounded-md border bg-surf-2 px-2 py-1.5 ${
              isCurrent ? "border-ember/70" : "border-line"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-end text-xs text-text-3">
                <Bdi dir="ltr" className="num">{formatNumber(lang, t.tier)}</Bdi>
              </span>
              {/* FREE lane — ember family */}
              <div className="pass-lane-node min-w-0 flex-1 bg-ember/10 text-ember-soft">
                {isCapstone ? (
                  ownedCapstone ? <EarnedBadge /> : <DeedLockedChip />
                ) : (
                  <>
                    {freeClaimed && <Icon name="check" size={12} className="shrink-0" />}
                    <span className="truncate">{t.free.label}</span>
                  </>
                )}
              </div>
              {/* PREMIUM lane — purity gold */}
              <div className="pass-lane-node min-w-0 flex-1 bg-purity/10 text-purity">
                {premClaimed && <Icon name="check" size={12} className="shrink-0" />}
                <span className="truncate">{t.premium.label}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The post-purchase state the play route hands down. `status` is derived from
 *  the SERVER's wallet, never from the URL the player came back on. */
export interface PurchaseReturnView {
  status: "checking" | "confirmed" | "pending";
  onCheckAgain: () => void;
  onDismiss: () => void;
}

/** h:mm:ss for the daily-specials rotation line. */
function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

/** One content line of a store offer (bundle / special) — the packs'
 *  GrantLine with the offer's own i18n note base (`store.bundle.<id>` or
 *  `store.special.<id>`); the English note stays the catalog literal. */
function OfferGrantLine({ g, noteKeyBase }: { g: PackGrant; noteKeyBase: string }) {
  const t = useT();
  const icon: IconName =
    (g.kind === "resource" && PACK_GRANT_ICON[g.key]) ||
    (g.kind === "currency" ? "coin" : g.kind === "cosmetic" ? "emblem" : "cart");
  const what =
    g.kind === "resource" ? g.key
    : g.kind === "currency" ? g.currency
    : g.kind === "cosmetic" ? g.itemId
    : g.vehicleId;
  const sheetId = grantSheetId(g);
  return (
    <li className="flex items-start gap-2 text-xs text-text-2">
      <Icon name={icon} size={14} className="mt-px shrink-0 text-text-3" />
      {sheetId ? (
        <button
          type="button"
          onClick={() => openMaterialSheet({ id: sheetId })}
          className="py-0.5 text-left underline decoration-dotted decoration-gray-500 underline-offset-2 hover:text-text-1"
        >
          {t(`${noteKeyBase}.g.${g.kind}.${what}`, g.note)} <span aria-hidden="true" className="text-text-3">ⓘ</span>
        </button>
      ) : (
        <span>{t(`${noteKeyBase}.g.${g.kind}.${what}`, g.note)}</span>
      )}
    </li>
  );
}

/** "−25%" against the buy-separately sum — a plain fact, no urgency theater. */
function DiscountChip({ price, separate }: { price: number; separate: number }) {
  const lang = useLang();
  const t = useT();
  const pct = separate > price ? Math.round((1 - price / separate) * 100) : 0;
  if (pct <= 0) return null;
  return (
    <span className="chip shrink-0 bg-surf-4 text-xs font-bold text-ember-soft">
      {t("store.bundles.off", "−{pct}%", { pct: formatNumber(lang, pct) })}
    </span>
  );
}

function VotivePrice({ amount }: { amount: number }) {
  const lang = useLang();
  const t = useT();
  return (
    <span className="chip shrink-0 bg-surf-4 text-xs font-bold text-text-1">
      <Bdi dir="ltr" className="num">{formatNumber(lang, amount)}</Bdi>
      <span className="ml-1 font-medium text-text-3">{t("store.votivesName", "Votives")}</span>
    </span>
  );
}

/** The buy control shared by every in-game (Votives) offer card: the packs'
 *  lock discipline — never presented as buyable while the ledger is shut or
 *  the player is signed out. */
function OfferBuyButton({
  buyable,
  storeOpen,
  signedIn,
  busy,
  price,
  onBuy,
}: {
  buyable: boolean;
  storeOpen: boolean;
  signedIn: boolean;
  busy: boolean;
  price: number;
  onBuy: () => void;
}) {
  const t = useT();
  const lang = useLang();
  if (buyable) {
    return (
      <button
        type="button"
        onClick={() => { playAction("buy"); onBuy(); }}
        disabled={busy}
        aria-disabled={busy}
        data-testid={busy ? "store-buy-busy" : "store-buy"}
        data-primary-action="buy"
        className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-semibold text-text-1 transition-transform active:scale-[0.98] active:brightness-90 disabled:opacity-70"
      >
        <Icon name="coin" size={14} className={`shrink-0 text-ember-soft ${busy ? "animate-pulse" : ""}`} />
        {busy
          ? t("store.buyOpening", "Opening checkout…")
          : t("store.offer.buyFor", "Buy · {n} Votives", { n: formatNumber(lang, price) })}
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      className="storef-disabled mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-medium text-text-2"
    >
      <Icon name="lock" size={14} className="shrink-0" />
      {!storeOpen
        ? t("store.ledgerOpens", "The ledger opens when the world is ready")
        : !signedIn
          ? t("store.signInToBuy", "Sign in to purchase")
          : t("store.notForSale", "Not for sale yet")}
    </button>
  );
}

function DailySpecialCard({
  offer,
  claimed,
  storeOpen,
  signedIn,
  busy,
  onBuy,
}: {
  offer: DailySpecialOffer;
  claimed: boolean;
  storeOpen: boolean;
  signedIn: boolean;
  busy: boolean;
  onBuy: () => void;
}) {
  const t = useT();
  const buyable = storeOpen && signedIn && !claimed;
  return (
    <article className="rounded-lg border border-ember/50 bg-surf-2 p-3">
      <div className="flex items-center gap-2.5">
        <Icon name="star" size={24} className="shrink-0 text-ember-soft" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text-1">
            {t(`${offer.noteKeyBase}.name`, offer.name)}
          </div>
          <div className="mt-0.5 text-[11px] leading-snug text-text-3">
            {t(`${offer.noteKeyBase}.blurb`, offer.blurb)}
          </div>
        </div>
        <DiscountChip price={offer.priceVotives} separate={offer.separateVotives} />
        <VotivePrice amount={offer.priceVotives} />
      </div>
      <ul className="mt-2 space-y-1">
        {offer.grants.map((g, i) => (
          <OfferGrantLine key={i} g={g} noteKeyBase={offer.noteKeyBase} />
        ))}
      </ul>
      {claimed ? (
        <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-purity">
          <Icon name="check" size={13} className="shrink-0" />
          {t("store.specials.claimed", "Claimed today")}
        </div>
      ) : (
        <OfferBuyButton
          buyable={buyable}
          storeOpen={storeOpen}
          signedIn={signedIn}
          busy={busy}
          price={offer.priceVotives}
          onBuy={onBuy}
        />
      )}
    </article>
  );
}

/** THE FEATURED SPECIAL card (owner 2026-10-27) — the week's one deep
 *  cut, at the TOP of the store: the item, its shelf price struck
 *  through, the featured price, and the week's progress bar with the
 *  time left before the special moves on. The rotation is the pure
 *  weekly function in store-offers.ts; the server re-resolves it at
 *  purchase time, so this card can never sell last week's price. */
function FeaturedSpecialCard({
  offer,
  msLeft,
  held,
  storeOpen,
  signedIn,
  busy,
  onBuy,
}: {
  offer: FeaturedSpecialOffer;
  msLeft: number;
  /** held count for the kinds that hold one (packs, medpacks, contracts) */
  held?: number;
  storeOpen: boolean;
  signedIn: boolean;
  busy: boolean;
  onBuy: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const buyable = storeOpen && signedIn;
  const isTurret = offer.kind === "turretpack" && !!offer.turretKind;
  const kindName = isTurret
    ? t(`beachhead.turret.${offer.turretKind}`, offer.name.replace(/ Pack$/, ""))
    : null;
  const displayName = isTurret
    ? `${kindName} · ${t("store.turretPacks.packWord", "Pack")}`
    : t(`${offer.noteKeyBase}.name`, offer.name);
  const minutes = isTurret ? (TURRET_BUILD_MINUTES[offer.turretKind ?? ""] ?? 0) : 0;
  const blurb = isTurret
    ? t("store.turretPacks.blurb", offer.blurb, { name: kindName ?? offer.name, minutes: formatNumber(lang, minutes) })
    : t(`${offer.noteKeyBase}.blurb`, offer.blurb);
  const pct = Math.min(100, Math.max(0, Math.round((1 - msLeft / FEATURED_WEEK_MS) * 100)));
  return (
    <article className="rounded-lg border border-ember bg-surf-2 p-3" data-testid="store-featured-special">
      <div className="flex items-center gap-2.5">
        {isTurret ? (
          <img src={turretPaintingUrl(offer.turretKind ?? "")} alt={displayName} className="h-11 w-11 shrink-0 rounded border border-line object-cover" />
        ) : (
          <Icon name="star" size={24} className="shrink-0 text-ember-soft" />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text-1">{displayName}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-text-3">{blurb}</div>
        </div>
        <DiscountChip price={offer.priceVotives} separate={offer.listPriceVotives} />
        <span className="shrink-0 text-xs text-text-3 line-through">
          <Bdi dir="ltr" className="num">{formatNumber(lang, offer.listPriceVotives)}</Bdi>
        </span>
        <VotivePrice amount={offer.priceVotives} />
      </div>
      {offer.grants.length > 0 && (
        <ul className="mt-2 space-y-1">
          {offer.grants.map((g, i) => (
            <OfferGrantLine key={i} g={g} noteKeyBase={offer.noteKeyBase} />
          ))}
        </ul>
      )}
      {held !== undefined && (
        <div className="mt-2 text-[11px] text-text-3">
          {t("store.extraction.held", "Held: {n}", { n: formatNumber(lang, held) })}
        </div>
      )}
      {/* The week's clock — a progress bar, not a hurry: how much of the
          featured week has run, and when the special moves on. */}
      <div className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-3">
          <span>
            {t("store.featured.movesIn", "The special moves on in {time}", { time: formatCountdown(msLeft) })}
          </span>
          <span>{t("store.featured.weekOf", "Week of {date}", { date: offer.weekKey })}</span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={t("store.featured.progressLabel", "Featured week progress")}
          className="mt-1 h-1.5 overflow-hidden rounded bg-surf-4"
        >
          <div className="h-full bg-ember" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <OfferBuyButton
        buyable={buyable}
        storeOpen={storeOpen}
        signedIn={signedIn}
        busy={busy}
        price={offer.priceVotives}
        onBuy={onBuy}
      />
    </article>
  );
}

function WarBundleCard({
  bundle,
  storeOpen,
  signedIn,
  busy,
  onBuy,
}: {
  bundle: WarBundleDef;
  storeOpen: boolean;
  signedIn: boolean;
  busy: boolean;
  onBuy: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const separate = bundleSeparateVotives(bundle);
  const buyable = storeOpen && signedIn;
  return (
    <article className="rounded-lg border border-line bg-surf-2 p-3">
      <div className="flex items-center gap-2.5">
        <Icon name="crate" size={24} className="shrink-0 text-ember-soft" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text-1">
            {t(`store.bundle.${bundle.id}.name`, bundle.name)}
          </div>
          <div className="mt-0.5 text-[11px] leading-snug text-text-3">
            {t(`store.bundle.${bundle.id}.blurb`, bundle.blurb)}
          </div>
        </div>
        <DiscountChip price={bundle.priceVotives} separate={separate} />
        <VotivePrice amount={bundle.priceVotives} />
      </div>
      <ul className="mt-2 space-y-1">
        {bundle.grants.map((g, i) => (
          <OfferGrantLine key={i} g={g} noteKeyBase={`store.bundle.${bundle.id}`} />
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-text-3">
        <span>
          {t("store.bundles.separate", "Separately {n} Votives", { n: formatNumber(lang, separate) })}
        </span>
        <span className="text-ember-soft">{t(`store.bundle.${bundle.id}.play`, bundle.playEquivalent)}</span>
      </div>
      <OfferBuyButton
        buyable={buyable}
        storeOpen={storeOpen}
        signedIn={signedIn}
        busy={busy}
        price={bundle.priceVotives}
        onBuy={onBuy}
      />
    </article>
  );
}

/** A standing store service item (the extraction deal): the card shows how
 *  many the player already holds — the count the recovery system reads. */
function ServiceItemCard({
  itemId,
  name,
  blurb,
  price,
  held,
  icon,
  storeOpen,
  signedIn,
  busy,
  onBuy,
  saleHeldNote,
}: {
  itemId: string;
  name: string;
  blurb: string;
  price: number;
  /** Held count to show; omit for a bundle whose contents land as goods
   *  (the Field Surgeon Kit) — there is no kit count to hold. */
  held?: number;
  icon: IconName;
  storeOpen: boolean;
  signedIn: boolean;
  busy: boolean;
  onBuy: () => void;
  /** set while the item is held from sale (store pass 2026-11-22): the
   *  plain reason, shown on the card, and the buy door stays shut */
  saleHeldNote?: string;
}) {
  const t = useT();
  const lang = useLang();
  const buyable = storeOpen && signedIn && !saleHeldNote;
  return (
    <article className="rounded-lg border border-line bg-surf-2 p-3">
      <div className="flex items-center gap-2.5">
        <Icon name={icon} size={24} className="shrink-0 text-ember-soft" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text-1">{t(`store.item.${itemId}.name`, name)}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-text-3">
            {t(`store.item.${itemId}.blurb`, blurb)}
          </div>
        </div>
        <VotivePrice amount={price} />
      </div>
      {held !== undefined ? (
        <div className="mt-2 text-[11px] text-text-3">
          {t("store.extraction.held", "Held: {n}", { n: formatNumber(lang, held) })}
        </div>
      ) : null}
      {saleHeldNote ? (
        <p className="mt-2 rounded bg-surf-0 px-2 py-1.5 text-[11px] leading-snug text-ember-soft">{saleHeldNote}</p>
      ) : null}
      <OfferBuyButton
        buyable={buyable}
        storeOpen={storeOpen}
        signedIn={signedIn}
        busy={busy}
        price={price}
        onBuy={onBuy}
      />
    </article>
  );
}

/**
 * An EXPERIENCE PACK card (owner 2026-10-22) — the breakdown the owner
 * ordered, on the card: how much experience, what share of the whole road,
 * which size of the road it is, and what it compares to in earned play.
 * When the player HOLDS packs, the card grows the apply half: pick one
 * earned hero, read the Ledger line (gain, levels, held after), then apply
 * — one pack burns, the experience lands through the server's seam, and
 * the receipt names the new standing. Heroes are never sold here: with no
 * earned hero the card says so in one line and offers nothing to buy a
 * person with.
 */
function XpPackCard({
  pack,
  held,
  heroes,
  selectedHeroId,
  onSelectHero,
  storeOpen,
  signedIn,
  busy,
  applying,
  onBuy,
  onApply,
}: {
  pack: XpPackDef;
  held: number;
  heroes: HeroUnit[];
  selectedHeroId: string | null;
  onSelectHero: (heroId: string) => void;
  storeOpen: boolean;
  signedIn: boolean;
  busy: boolean;
  applying: boolean;
  onBuy: () => void;
  onApply: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const buyable = storeOpen && signedIn;
  const hero = heroes.find((h) => h.id === selectedHeroId) ?? heroes[0] ?? null;
  const heroXp = hero ? hero.xp : 0;
  const heroMaxed = hero !== null && heroXp >= HERO_XP_ROAD_TOTAL;
  const levelFrom = hero ? heroLevel(hero) : 1;
  const levelTo = hero ? heroLevel({ ...hero, xp: heroXp + pack.xp }) : 1;
  return (
    <article className="rounded-lg border border-line bg-surf-2 p-3" data-testid={`store-xppack-${pack.id}`}>
      <div className="flex items-center gap-2.5">
        <Icon name="scroll" size={24} className="shrink-0 text-ember-soft" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-text-1">{t(`store.xppack.${pack.id}.name`, pack.name)}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-text-3">
            {t(`store.xppack.${pack.id}.blurb`, pack.blurb)}
          </div>
        </div>
        <VotivePrice amount={pack.priceVotives} />
      </div>
      {/* The breakdown: experience, share of the road, the size it is. */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-2">
        <span className="num font-semibold text-text-1">
          {t("store.xp.xpLine", "+{n} experience · for one hero", { n: formatNumber(lang, pack.xp) })}
        </span>
        <span className="num">
          {t("store.xp.shareLine", "{pct}% of the full road", { pct: formatNumber(lang, Math.round(pack.roadShare * 100)) })}
        </span>
        <span>{t("store.xp.usdLine", "the ${usd} size", { usd: pack.usdValue })}</span>
      </div>
      <div className="mt-2 rounded bg-surf-0 px-2 py-1.5 text-[11px] leading-snug text-ember-soft">
        {t(`store.xppack.${pack.id}.play`, pack.playEquivalent)}
      </div>
      <div className="mt-2 text-[11px] text-text-3">
        {t("store.extraction.held", "Held: {n}", { n: formatNumber(lang, held) })}
      </div>
      <OfferBuyButton
        buyable={buyable}
        storeOpen={storeOpen}
        signedIn={signedIn}
        busy={busy}
        price={pack.priceVotives}
        onBuy={onBuy}
      />
      {held > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          {heroes.length === 0 ? (
            <p className="text-[11px] leading-snug text-text-3">
              {t(
                "store.xp.noHeroes",
                "No earned heroes yet — heroes are won by deeds and Oracle vouching, never bought. Earn one, then season them here.",
              )}
            </p>
          ) : (
            <>
              <label className="block text-[11px] font-semibold text-text-2" htmlFor={`xppack-hero-${pack.id}`}>
                {t("store.xp.applyTo", "Apply to a hero")}
              </label>
              <select
                id={`xppack-hero-${pack.id}`}
                data-testid={`store-xppack-hero-${pack.id}`}
                value={hero?.id ?? ""}
                onChange={(e) => onSelectHero(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-surf-3 px-2 text-sm text-text-1"
              >
                {heroes.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} — {t("rviews.levelShort", "Lv {n}", { n: formatNumber(lang, heroLevel(h)) })} · {formatNumber(lang, h.xp)} XP
                  </option>
                ))}
              </select>
              {hero && heroMaxed ? (
                <p className="mt-2 text-[11px] leading-snug text-text-3">
                  {t("store.xp.maxed", "Already at the top of the road — a pack would be wasted on them.")}
                </p>
              ) : hero ? (
                <p className="mt-2 text-[11px] leading-snug text-text-2">
                  {t("store.xp.ledger", "{hero} gains {xp} experience · Level {from} → {to} · {left} held after", {
                    hero: hero.name,
                    xp: formatNumber(lang, pack.xp),
                    from: formatNumber(lang, levelFrom),
                    to: formatNumber(lang, levelTo),
                    left: formatNumber(lang, held - 1),
                  })}
                </p>
              ) : null}
              <button
                type="button"
                data-testid={`store-xppack-apply-${pack.id}`}
                disabled={applying || !storeOpen || !signedIn}
                aria-disabled={applying || !storeOpen || !signedIn}
                onClick={() => { playAction("press"); onApply(); }}
                className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surf-3 px-3 py-2 text-xs font-semibold text-text-1 disabled:opacity-70"
              >
                <Icon name="scroll" size={14} className="shrink-0 text-ember-soft" />
                {applying ? t("store.buying", "Buying…") : t("store.xp.apply", "Apply pack")}
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

export function StorefrontOverlay({
  state,
  open,
  onClose,
  accountId = null,
  token = null,
  purchaseReturn = null,
  onError,
  onPurchaseState,
}: {
  state: GameState;
  open: boolean;
  onClose: () => void;
  /** The signed-in account id — the value a purchase is attached to. Absent
   *  means signed out, and a signed-out player cannot start a purchase (there
   *  would be nobody to grant it to). */
  accountId?: string | null;
  /** The session token — the server mints the Xsolla checkout token for the
   *  account this token resolves to, so checkout needs it, not just the id. */
  token?: string | null;
  purchaseReturn?: PurchaseReturnView | null;
  /**
   * Called with a human-readable message when checkout cannot start or fails.
   * The buy flow used to fail silently (console.warn only) — the player tapped
   * Buy and nothing happened. Every refusal now surfaces here.
   */
  onError?: (msg: string) => void;
  /**
   * Called with the fresh server state after an in-game (Votives) offer
   * purchase lands — the play route applies it so the wallet, stores and held
   * contract counts the player sees are the server's, never a local guess.
   */
  onPurchaseState?: (state: GameState) => void;
}) {
  const t = useT();
  const lang = useLang();
  const enabled = MONETIZATION_CONFIG.storefrontEnabled;
  const signedIn = typeof accountId === "string" && accountId.trim().length >= 2;
  const ownedCosmetics = new Set(state.entitlements.cosmetics);
  const passOwned = state.battlePass.premium || state.entitlements.passes.includes(MONETIZATION_CONFIG.season0Id);
  const hasWallet = !!state.currency;

  /**
   * Which SKU is mid-checkout (the async Xsolla token mint is in flight).
   * While set: that card's button reads "Opening checkout…", is disabled, and
   * further taps are ignored — no double-submits, no dead-feeling silence.
   */
  const [buyingSku, setBuyingSku] = useState<string | null>(null);
  /** The Gilt Chronicle purchase in flight (a Votives spend, like the offers). */
  const [buyingPremium, setBuyingPremium] = useState(false);
  /** Which cosmetic's Votives purchase is in flight, if any. */
  const [buyingCosmetic, setBuyingCosmetic] = useState<string | null>(null);
  /**
   * The last checkout failure, kept VISIBLE in the sheet until dismissed.
   * The buy flow used to fail into a toast that was easy to miss — the player
   * tapped Buy and the button just sat there. Now the reason stays on screen.
   */
  const [buyError, setBuyError] = useState<string | null>(null);

  /**
   * OPEN CHECKOUT — the entire client half of the money path.
   *
   * The server mints an Xsolla Pay Station token bound to this account and
   * hands back the URL; the client navigates there in the SAME tab so Xsolla's
   * return URL brings the player back into /play carrying the purchase-return
   * marker. Nothing is granted here: the entitlement is applied by the
   * signature-verified webhook, which is the only writer. If the SKU is not
   * sellable, or there is no session to mint for, this refuses rather than
   * starting a checkout that would take money for nobody.
   */
  // THE CLICK LAW (owner 2026-10-14): synchronous press gates behind the
  // busy state. State alone can be beaten by two taps inside one render
  // batch — both read the stale "not buying" value and both fire. The ref
  // gate's check-and-set is atomic within the tap, so a second press while
  // a buy is in flight executes NOTHING. (The server's eventId dedupe on
  // offer purchases is the second wall.)
  const buyGateRef = useRef(createPressGate());
  const offerGateRef = useRef(createPressGate());
  const buy = async (skuId: string) => {
    const fail = (msg: string) => {
      console.warn(`[storefront] checkout failed for ${skuId}: ${msg}`);
      setBuyError(msg);
      sound.error();
      onError?.(msg);
    };
    // No double-submits: the gate refuses a second press while one is in
    // flight — idempotent execution, not just a disabled look.
    if (!buyGateRef.current.tryAcquire()) return;
    if (buyingSku) { buyGateRef.current.release(); return; }
    if (!isSellable(skuId)) {
      fail(t("store.buyNotSellable", "That item isn't for sale right now."));
      buyGateRef.current.release();
      return;
    }
    if (!token) {
      fail(t("store.buySignIn", "Sign in to purchase."));
      buyGateRef.current.release();
      return;
    }
    setBuyingSku(skuId);
    setBuyError(null);
    // A private note to self about what the wallet looked like at the click, so
    // the return panel can tell "it landed" from "we haven't seen it" honestly.
    // Granting happens in the webhook; this changes nothing on the server.
    savePurchaseIntent(typeof window === "undefined" ? null : window.localStorage, {
      skuId,
      signature: walletSignature(state),
      at: Date.now(),
    });
    try {
      // THE BOUNDED WAIT (Nov 9 2026): the mint call used to hang the
      // button on "Opening checkout…" forever when the server or the
      // upstream stalled. At the bound the wait ends, the timeout copy
      // below answers honestly, and the finally re-opens the button.
      const res = await withCheckoutTimeout(xsollaCheckoutFn({
        data: {
          token,
          skuId,
          origin: typeof window === "undefined" ? undefined : window.location.origin,
        },
      }));
      if (res.ok && res.url) {
        window.location.assign(res.url);
      } else if (res.signedOut) {
        fail(t("store.buySignedOut", "Your session expired — sign in again to purchase."));
      } else {
        fail(res.error ?? t("store.buyFailed", "Checkout failed — try again in a moment."));
      }
    } catch (err) {
      if (isCheckoutTimeout(err)) {
        fail(t("store.buyTooSlow", "Checkout took too long — nothing was charged; try again."));
      } else {
        fail(`${t("store.buyFailed", "Checkout failed — try again in a moment.")} (${(err as Error)?.message ?? err})`);
      }
    } finally {
      setBuyingSku(null);
      buyGateRef.current.release();
    }
  };

  // ---- Store offers (owner 2026-10-12): daily specials, war bundles, the
  // extraction deal — and the weekly Featured Special (owner 2026-10-27).
  // All spend Votives the player already holds through
  // purchaseStoreOfferFn; the server resolves prices, contents and the daily
  // rotation — the client only names the offer. The returned server state is
  // handed up via onPurchaseState so every number on screen stays the
  // server's.
  const [buyingOffer, setBuyingOffer] = useState<string | null>(null);
  const [offerNotice, setOfferNotice] = useState<string | null>(null);
  const buyOffer = async (kind: "special" | "featured" | "bundle" | "extraction" | "expedite" | "xppack" | "turretpack" | "medpack" | "fieldkit", offerId?: string) => {
    const fail = (msg: string) => {
      console.warn(`[storefront] offer purchase failed (${kind}/${offerId ?? "-"}): ${msg}`);
      setBuyError(msg);
      sound.error();
      onError?.(msg);
    };
    // THE CLICK LAW: the gate refuses repeat presses while a buy is in
    // flight (the busy state below is the visible half; the gate is the
    // enforcement half, immune to same-batch double taps and re-renders).
    if (!offerGateRef.current.tryAcquire()) return;
    if (buyingOffer) { offerGateRef.current.release(); return; }
    if (!token) {
      fail(t("store.buySignIn", "Sign in to purchase."));
      offerGateRef.current.release();
      return;
    }
    setBuyingOffer(offerId ?? kind);
    setBuyError(null);
    setOfferNotice(null);
    const eventId = `store-${kind}-${offerId ?? "x"}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      // Same bounded wait as the checkout (the shared client leg): a
      // stalled ledger call must not spin "Opening checkout…" forever.
      // The offer copy differs from the checkout's on purpose — a late
      // Votives spend CAN still land, so it says check the wallet first.
      const res = await withCheckoutTimeout(purchaseStoreOfferFn({ data: { token, kind, offerId, eventId } }));
      if (res.ok && res.state) {
        onPurchaseState?.(res.state);
        // THE RECEIPT (Click Law receipt vocabulary): the fiction's verb —
        // buy → "Loaded" — naming the thing and the running total after
        // the spend. Not a generic "success".
        const itemLabel =
          kind === "featured"
            ? (featured.offer.itemId === offerId ? featured.offer.name : t("store.receiptFeatured", "Featured Special"))
            : kind === "special"
              ? (specials.offers.find((o) => o.specialId === offerId)?.name ?? t("store.receiptSpecial", "Daily Special"))
            : kind === "bundle"
              ? (WAR_BUNDLES.find((b) => b.id === offerId)?.name ?? t("store.receiptBundle", "War Bundle"))
              : kind === "extraction"
                ? EXTRACTION_CONTRACT.name
                : kind === "expedite"
                  ? RECOVERY_EXPEDITE.name
                  : kind === "turretpack"
                    ? (TURRET_PACK_STORE_BY_ID[offerId ?? ""]?.name ?? t("store.receiptTurretPack", "Turret Pack"))
                    : kind === "medpack"
                      ? offerId === "medpack-strong"
                        ? MEDPACK_STRONG_STORE_ITEM.name
                        : MEDPACK_STORE_ITEM.name
                      : kind === "fieldkit"
                        ? FIELD_KIT.name
                        : (XP_PACK_BY_ID[offerId ?? ""]?.name ?? t("store.receiptXpPack", "Experience Pack"));
        const receipt = spendReceipt({
          verb: "loaded",
          itemLabel,
          amount: 1,
          totals: [{ label: t("store.receiptVotivesLeft", "Votives left"), value: res.state.currency.votives }],
        });
        setOfferNotice(`${receiptHeadline(receipt)} — ${receiptTotalsLine(receipt)}`);
        sound.success();
      } else if (res.signedOut) {
        fail(t("store.buySignedOut", "Your session expired — sign in again to purchase."));
      } else {
        fail(res.error ?? t("store.buyFailed", "Checkout failed — try again in a moment."));
      }
    } catch (err) {
      if (isCheckoutTimeout(err)) {
        fail(t("store.offerTooSlow", "That took too long — the purchase may still land, so check your wallet before trying again."));
      } else {
        fail(`${t("store.buyFailed", "Checkout failed — try again in a moment.")} (${(err as Error)?.message ?? err})`);
      }
    } finally {
      setBuyingOffer(null);
      offerGateRef.current.release();
    }
  };

  // ---- EXPERIENCE PACK application (owner 2026-10-22): burn one held
  // pack onto one earned hero through applyXpPackFn. Same Click Law
  // discipline as every Votives spend here — the shared press gate refuses
  // repeat presses in flight — and the receipt names the hero, the amount
  // and the NEW standing (level + packs left), from the server's own
  // receipt when it rides back.
  const [applyingPack, setApplyingPack] = useState<string | null>(null);
  const [xpHeroSel, setXpHeroSel] = useState<Record<string, string>>({});
  const applyPack = async (packId: string) => {
    const fail = (msg: string) => {
      console.warn(`[storefront] xp pack apply failed (${packId}): ${msg}`);
      setBuyError(msg);
      sound.error();
      onError?.(msg);
    };
    if (!offerGateRef.current.tryAcquire()) return;
    if (buyingOffer || applyingPack) { offerGateRef.current.release(); return; }
    if (!token) {
      fail(t("store.buySignIn", "Sign in to purchase."));
      offerGateRef.current.release();
      return;
    }
    const heroes = state.earnedHeroes ?? [];
    const heroId = heroes.some((h) => h.id === xpHeroSel[packId]) ? xpHeroSel[packId] : heroes[0]?.id;
    if (!heroId) { offerGateRef.current.release(); return; }
    setApplyingPack(packId);
    setBuyError(null);
    setOfferNotice(null);
    const eventId = `xppack-apply-${packId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await withCheckoutTimeout(applyXpPackFn({ data: { token, packId, heroId, eventId } }));
      if (res.ok && res.state) {
        onPurchaseState?.(res.state);
        const pack = XP_PACK_BY_ID[packId];
        const heroAfter = (res.state.earnedHeroes ?? []).find((h) => h.id === heroId);
        const r = res.xpReceipt;
        setOfferNotice(
          t("store.xp.receipt", "Applied — {hero} gained {xp} experience, now Level {level} · {left} left", {
            hero: r?.heroName ?? heroAfter?.name ?? "",
            xp: formatNumber(lang, r?.xpGranted ?? pack?.xp ?? 0),
            level: formatNumber(lang, r?.levelAfter ?? (heroAfter ? heroLevel(heroAfter) : 1)),
            left: formatNumber(lang, r?.packsLeft ?? res.state.storeOffers?.xpPacks?.[packId] ?? 0),
          }),
        );
        sound.success();
      } else if (res.signedOut) {
        fail(t("store.buySignedOut", "Your session expired — sign in again to purchase."));
      } else {
        fail(res.error ?? t("store.buyFailed", "Checkout failed — try again in a moment."));
      }
    } catch (err) {
      if (isCheckoutTimeout(err)) {
        fail(t("store.offerTooSlow", "That took too long — the purchase may still land, so check your wallet before trying again."));
      } else {
        fail(`${t("store.buyFailed", "Checkout failed — try again in a moment.")} (${(err as Error)?.message ?? err})`);
      }
    } finally {
      setApplyingPack(null);
      offerGateRef.current.release();
    }
  };

  // ---- THE GILT CHRONICLE (owner ruling 2026-10-15; design/gilt-chronicle.md)
  // The premium season track, bought with Votives the player already holds
  // through purchasePremiumPassFn. Same Click Law discipline as the offers:
  // the shared press gate refuses repeat presses in flight, the busy state is
  // the visible half, success lands as a receipt naming the running Votives
  // total, and a refusal (e.g. not enough Votives) stays on screen in the
  // buy-error banner — out loud, with the server's own numbers.
  const buyPremium = async () => {
    const fail = (msg: string) => {
      console.warn(`[storefront] Gilt Chronicle purchase failed: ${msg}`);
      setBuyError(msg);
      sound.error();
      onError?.(msg);
    };
    if (!offerGateRef.current.tryAcquire()) return;
    if (buyingPremium) { offerGateRef.current.release(); return; }
    if (!token) {
      fail(t("store.buySignIn", "Sign in to purchase."));
      offerGateRef.current.release();
      return;
    }
    setBuyingPremium(true);
    setBuyError(null);
    setOfferNotice(null);
    const eventId = `store-gilt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await withCheckoutTimeout(purchasePremiumPassFn({ data: { token, eventId } }));
      if (res.ok && res.state) {
        onPurchaseState?.(res.state);
        const receipt = spendReceipt({
          verb: "loaded",
          itemLabel: t("store.gilt.name", "The Gilt Chronicle — Season Pass"),
          amount: 1,
          totals: [{ label: t("store.receiptVotivesLeft", "Votives left"), value: res.state.currency.votives }],
        });
        setOfferNotice(`${receiptHeadline(receipt)} — ${receiptTotalsLine(receipt)}`);
        sound.success();
      } else if (res.signedOut) {
        fail(t("store.buySignedOut", "Your session expired — sign in again to purchase."));
      } else {
        fail(res.error ?? t("store.buyFailed", "Checkout failed — try again in a moment."));
      }
    } catch (err) {
      if (isCheckoutTimeout(err)) {
        fail(t("store.offerTooSlow", "That took too long — the purchase may still land, so check your wallet before trying again."));
      } else {
        fail(`${t("store.buyFailed", "Checkout failed — try again in a moment.")} (${(err as Error)?.message ?? err})`);
      }
    } finally {
      setBuyingPremium(false);
      offerGateRef.current.release();
    }
  };

  // ---- Cosmetic purchases (the Cradle Cosmetics shelf): the Votives door
  // (purchaseWithVotivesFn) existed server-side; this is its first UI caller.
  // Same gate, same receipt, same out-loud refusals as every other spend.
  const buyCosmetic = async (itemId: string, name: string) => {
    const fail = (msg: string) => {
      console.warn(`[storefront] cosmetic purchase failed (${itemId}): ${msg}`);
      setBuyError(msg);
      sound.error();
      onError?.(msg);
    };
    if (!offerGateRef.current.tryAcquire()) return;
    if (buyingCosmetic) { offerGateRef.current.release(); return; }
    if (!token) {
      fail(t("store.buySignIn", "Sign in to purchase."));
      offerGateRef.current.release();
      return;
    }
    setBuyingCosmetic(itemId);
    setBuyError(null);
    setOfferNotice(null);
    const eventId = `store-cosmetic-${itemId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await withCheckoutTimeout(purchaseWithVotivesFn({ data: { token, itemId, eventId } }));
      if (res.ok && res.state) {
        onPurchaseState?.(res.state);
        const receipt = spendReceipt({
          verb: "loaded",
          itemLabel: name,
          amount: 1,
          totals: [{ label: t("store.receiptVotivesLeft", "Votives left"), value: res.state.currency.votives }],
        });
        setOfferNotice(`${receiptHeadline(receipt)} — ${receiptTotalsLine(receipt)}`);
        sound.success();
      } else if (res.signedOut) {
        fail(t("store.buySignedOut", "Your session expired — sign in again to purchase."));
      } else {
        fail(res.error ?? t("store.buyFailed", "Checkout failed — try again in a moment."));
      }
    } catch (err) {
      if (isCheckoutTimeout(err)) {
        fail(t("store.offerTooSlow", "That took too long — the purchase may still land, so check your wallet before trying again."));
      } else {
        fail(`${t("store.buyFailed", "Checkout failed — try again in a moment.")} (${(err as Error)?.message ?? err})`);
      }
    } finally {
      setBuyingCosmetic(null);
      offerGateRef.current.release();
    }
  };

  // ---- SKIN SHOW equip doors (owner order Nov 13 2026; built Nov 15
  // 2026): the equip verb shipped with the entitlement service but no
  // door ever called it — a player could own a banner and never fly
  // it. Putting a piece on (or taking it off) is a server write like
  // any other: same press gate, same out-loud refusals, fresh state
  // handed up through onPurchaseState so every surface re-dresses
  // from the server's truth.
  const equips = state.entitlements.equips;
  const [equippingKey, setEquippingKey] = useState<string | null>(null);
  const equipGateRef = useRef(createPressGate());
  const setEquip = async (itemId: string | null, slot: CosmeticSlot, name: string) => {
    const fail = (msg: string) => {
      console.warn(`[storefront] equip failed (${itemId ?? slot}): ${msg}`);
      setBuyError(msg);
      sound.error();
      onError?.(msg);
    };
    if (!equipGateRef.current.tryAcquire()) return;
    if (equippingKey) { equipGateRef.current.release(); return; }
    if (!token) {
      fail(t("store.buySignIn", "Sign in to purchase."));
      equipGateRef.current.release();
      return;
    }
    const key = itemId ?? `off:${slot}`;
    setEquippingKey(key);
    setBuyError(null);
    setOfferNotice(null);
    try {
      const res = await withCheckoutTimeout(
        itemId
          ? equipCosmeticFn({ data: { token, itemId, slot } })
          : unequipCosmeticFn({ data: { token, slot } }),
      );
      if (res.ok && res.state) {
        onPurchaseState?.(res.state);
        setOfferNotice(
          itemId
            ? t("store.showcase.equippedNotice", "Put on: {name} — the world can see it now.", { name })
            : t("store.showcase.removedNotice", "Taken off: {name}.", { name }),
        );
        sound.success();
      } else if (res.signedOut) {
        fail(t("store.buySignedOut", "Your session expired — sign in again to purchase."));
      } else {
        fail(res.error ?? t("store.buyFailed", "Checkout failed — try again in a moment."));
      }
    } catch (err) {
      fail(`${t("store.buyFailed", "Checkout failed — try again in a moment.")} (${(err as Error)?.message ?? err})`);
    } finally {
      setEquippingKey(null);
      equipGateRef.current.release();
    }
  };

  /** The Put on / Take off control for one OWNED cosmetic — rendered
   *  on its catalogue row and on its showcase card. A piece already
   *  on show carries the ON SHOW chip; the button stays present in
   *  every state (the Button Law), and a press always answers. */
  const equipControl = (c: { id: string; slot: CosmeticSlot; name: string }) => {
    if (!signedIn || !token) return null;
    const isOn = equips[c.slot] === c.id;
    const busy = equippingKey === c.id || equippingKey === `off:${c.slot}`;
    const btnCls =
      "flex min-h-[36px] shrink-0 items-center rounded-md border border-line bg-surf-3 px-2.5 text-[11px] font-semibold text-text-1 transition-transform active:scale-[0.97] active:brightness-90 disabled:opacity-70";
    if (isOn) {
      return (
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="chip bg-purity font-semibold text-[#11161d]">
            <Icon name="check" size={12} className="mr-1" />
            {t("store.showcase.on", "ON SHOW")}
          </span>
          <button
            type="button"
            onClick={() => { playAction("press"); void setEquip(null, c.slot, c.name); }}
            disabled={busy}
            aria-disabled={busy}
            data-testid={`store-unequip-${c.slot}`}
            className={btnCls}
          >
            {busy ? "…" : t("store.showcase.takeOff", "Take off")}
          </button>
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => { playAction("press"); void setEquip(c.id, c.slot, c.name); }}
        disabled={busy}
        aria-disabled={busy}
        data-testid={`store-equip-${c.id}`}
        className={btnCls}
      >
        {busy ? t("store.showcase.puttingOn", "Putting on…") : t("store.showcase.putOn", "Put on")}
      </button>
    );
  };

  /** Every cosmetic the colony owns, both catalogues — the showcase's stock. */
  const ownedShowcase = [...COSMETICS, ...SEASON_COSMETICS].filter((c) => ownedCosmetics.has(c.id));

  // The specials board + its rotation clock. Recomputed from the pure
  // rotation on a 1s tick while the sheet is open; the server re-resolves
  // the same board at purchase time, so a stale render can never buy
  // yesterday's price.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open ]);
  const specials = dailySpecials(nowMs);
  const featured = featuredSpecial(nowMs);
  const featuredHeld =
    featured.offer.kind === "turretpack"
      ? (state.turretPacks?.packs?.[featured.offer.turretKind ?? ""] ?? 0)
      : featured.offer.kind === "medpack"
        ? Math.max(0, Math.floor(state.medpacks ?? 0))
        : featured.offer.kind === "extraction"
          ? (state.storeOffers?.extractionPasses ?? 0)
          : featured.offer.kind === "expedite"
            ? (state.storeOffers?.expediteCredits ?? 0)
            : undefined;
  const claimedToday = new Set(state.storeOffers?.dailyBuys?.[specials.dayKey] ?? []);
  const passesHeld = state.storeOffers?.extractionPasses ?? 0;
  const expeditesHeld = state.storeOffers?.expediteCredits ?? 0;
  const medpacksHeld = Math.max(0, Math.floor(state.medpacks ?? 0));
  const medpacksStrongHeld = Math.max(0, Math.floor(state.medpacksStrong ?? 0));

  return (
    <Sheet open={open} onClose={onClose} labelledBy="ledger-title" title={t("store.title", "The Cradle Ledger")}>
      <SheetHeader
        id="ledger-title"
        title={t("store.title", "The Cradle Ledger")}
        subtitle={t("store.subtitle", "earned Scrip, premium Votives, and everything the world has trusted you with")}
        onClose={onClose}
      />
      <div className="sheet-body px-4 pb-8 md:px-5" data-testid="storefront-overlay">
        {/* market vault art behind the ledger (owner 2026-10-01: every page
            gets a background picture) */}
        <div className="-mx-4 md:-mx-5">
          <PageBanner image="/art/pages/store-banner.webp" raceId={state.race} skinDir="store" className="rounded-none" focal="center 40%" />
        </div>
        {/* ---- Wallet (server state only; .num everywhere) ---- */}
        <div className="flex flex-wrap items-center gap-2 pt-4">
          <span className="chip gap-1 bg-surf-2 text-text-2">
            <Icon name="coin" size={13} className="text-ember-soft" />
            {t("store.scrip", "Scrip")}
            <WalletNum value={hasWallet ? state.currency.scrip : 0} tone="text-ember-soft" />
          </span>
          <span className="chip gap-1 bg-surf-2 text-text-2">
            <Icon name="star" size={13} className="text-purity" />
            {t("store.votivesName", "Votives")}
            <WalletNum value={hasWallet ? state.currency.votives : 0} tone="text-purity" />
          </span>
          {!enabled && (
            <span className="ml-auto text-[11px] text-text-3">{t("store.ledgerWait", "The Cradle Market isn't open yet — the ledger opens when the world is ready.")}</span>
          )}
        </div>

        {/* ---- Back from a purchase: the webhook decides, this only re-reads ---- */}
        {purchaseReturn && <PurchaseReturnPanel view={purchaseReturn} />}

        {/* ---- Checkout failure: stays on screen until dismissed. The tap-to-buy
            used to die into a toast; now the reason is impossible to miss. ---- */}
        {buyError && (
          <div
            role="alert"
            data-testid="store-buy-error"
            className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/50 bg-red-950/50 px-3 py-2.5"
          >
            <Icon name="bell" size={16} className="mt-0.5 shrink-0 text-red-300" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-[13px] leading-snug text-red-100">{buyError}</p>
            <button
              type="button"
              onClick={() => setBuyError(null)}
              aria-label={t("store.dismissError", "Dismiss")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-red-300 hover:bg-red-900/50"
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        )}

        {/* ---- Store-offer purchase confirmation (in-game Votives buys) ---- */}
        {offerNotice && (
          <div
            role="status"
            data-testid="store-offer-notice"
            className="mt-3 flex items-start gap-2 rounded-lg border border-purity/50 bg-surf-2 px-3 py-2.5"
          >
            <Icon name="check" size={16} className="mt-0.5 shrink-0 text-purity" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-[13px] leading-snug text-text-1">{offerNotice}</p>
            <button
              type="button"
              onClick={() => setOfferNotice(null)}
              aria-label={t("store.dismissError", "Dismiss")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-text-3 hover:bg-surf-3"
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        )}

        {/* ---- Time Tokens — THE VERY TOP OF THE PAGE (owner ruling
            2026-11-25: the tokens stand first, and anything that
            involves money stands at the top of the store). Real money,
            Xsolla Pay Station; tokens on sale since 2026-10-15. Pure
            time, held in the player's stores and spent on running
            timers from the Cradle. ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.tokensHeading", "Time Tokens")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.tokensSub",
              "Pure time, held in your stores. Spend a token on any running timer — research, a build, a voyage — and its hours come off the wait.",
            )}
          </p>
          <div className="mt-2 space-y-2">
            {TIME_TOKEN_PACKS.map((p) => (
              <TokenCard
                key={p.id}
                pack={p}
                held={state.timeTokens?.[p.sizeId] ?? 0}
                storeOpen={enabled}
                signedIn={signedIn}
                onBuy={buy}
                buying={buyingSku === p.id}
              />
            ))}
          </div>
        </div>

        {/* ---- Token Bundles (store expansion, owner 2026-10-27):
            several tokens, one purchase, below the parts. Prices struck
            by the owner 2026-11-24 (Field Chronometer Set $2.59 ·
            Campaign Chronometer Vault $21.60) and the rows flipped live
            2026-11-25 — the cards sell. ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.tokenBundle.heading", "Token Bundles")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.tokenBundle.sub",
              "Several time tokens in one purchase, priced below the parts bought separately. Every token lands in your stores, spendable on any running timer.",
            )}
          </p>
          <div className="mt-2 space-y-2">
            {TIME_TOKEN_BUNDLES.map((b) => (
              <TokenBundleCard
                key={b.id}
                bundle={b}
                storeOpen={enabled}
                signedIn={signedIn}
                onBuy={buy}
                buying={buyingSku === b.id}
              />
            ))}
          </div>
        </div>

        {/* ---- VOTIVES FOR SALE — in the money zone at the top of the
            ledger, directly under the token shelves (owner law
            2026-11-13 put the packs at the top; the owner's ruling
            2026-11-25 moved the tokens above them — money first, tokens
            first of all). The packs render above every spend shelf.
            Prices and amounts are the flat law: $1 = 200, no bonuses. ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.votivesHeading", "Votives")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.votivesSub",
              "Votives are the Cradle's premium currency — appearance and the premium season track. Bought here, they land in your wallet.",
            )}
          </p>
          <div className="mt-2 space-y-2">
            {VOTIVE_PACKS.map((p) => (
              <VotiveCard key={p.id} pack={p} storeOpen={enabled} signedIn={signedIn} onBuy={buy} buying={buyingSku === p.id} />
            ))}
          </div>
        </div>

        {/* ---- Head-Start Packs ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.headingsPacks", "Head-Start Packs")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.packsSub",
              "Supplies, fuel, gear and Votives to open a colony. Each pack lists everything it carries.",
            )}
          </p>
          <div className="mt-2 space-y-2">
            {HEAD_START_PACKS.map((p) => (
              <PackCard key={p.id} pack={p} storeOpen={enabled} signedIn={signedIn} onBuy={buy} buying={buyingSku === p.id} />
            ))}
          </div>
        </div>

        {/* ---- THE FEATURED SPECIAL (owner 2026-10-27): ONE item knocked
            down hard, standing first under the Votives shelf (the packs
            took the top by the owner's 2026-11-13 law). The same item at
            the same price for every colony on the world, all week; when
            the week turns, the special moves to a different item. Buying
            it stockpiles like any purchase here. ---- */}
        <div className="pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <SectionHeading>{t("store.featured.heading", "The Featured Special")}</SectionHeading>
            <span className="chip shrink-0 bg-ember/15 font-semibold text-ember-soft">
              {t("store.featured.badge", "FEATURED SPECIAL")}
            </span>
          </div>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.featured.sub",
              "One item at a deep cut, all week — the same for every colony on the world. When the week turns, the special moves to a different item.",
            )}
          </p>
          <div className="mt-2">
            <FeaturedSpecialCard
              offer={featured.offer}
              msLeft={featured.msLeft}
              held={featuredHeld}
              storeOpen={enabled}
              signedIn={signedIn && !!token}
              busy={buyingOffer === featured.offer.itemId}
              onBuy={() => void buyOffer("featured", featured.offer.itemId)}
            />
          </div>
        </div>

        {/* ---- Daily Specials (owner 2026-10-12): three offers, the same for
            every colony on the world, turning at the UTC dawn. The rotation
            clock is a plain fact line — when the board turns, not a hurry. ---- */}
        <div className="pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <SectionHeading>{t("store.specials.heading", "Daily Specials")}</SectionHeading>
            <span className="ml-auto text-[11px] text-text-3">
              {t("store.specials.rotatesIn", "New specials in {time}", { time: formatCountdown(specials.msLeft) })}
            </span>
          </div>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.specials.sub",
              "Three offers a day, the same for every colony on the world. Each may be claimed once a day.",
            )}
          </p>
          <div className="mt-2 space-y-2">
            {specials.offers.map((offer) => (
              <DailySpecialCard
                key={offer.specialId}
                offer={offer}
                claimed={claimedToday.has(offer.specialId)}
                storeOpen={enabled}
                signedIn={signedIn && !!token}
                busy={buyingOffer === offer.specialId}
                onBuy={() => void buyOffer("special", offer.specialId)}
              />
            ))}
          </div>
        </div>

        {/* ---- War Bundles (owner 2026-10-12): crates of war goods at a
            bundle price, contents listed, discount against the parts. ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.bundles.heading", "War Bundles")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.bundles.sub",
              "Crates of war goods priced below the sum of their parts. Buy one and everything in it lands in your stores.",
            )}
          </p>
          <div className="mt-2 space-y-2">
            {WAR_BUNDLES.map((b) => (
              <WarBundleCard
                key={b.id}
                bundle={b}
                storeOpen={enabled}
                signedIn={signedIn && !!token}
                busy={buyingOffer === b.id}
                onBuy={() => void buyOffer("bundle", b.id)}
              />
            ))}
          </div>
        </div>

        {/* ---- The Extraction Deal (owner 2026-10-12): standing contracts
            for the fallen-hero recovery system — a hired extraction crew on
            call, and contracted care that completes a 24-hour recovery. ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.extraction.heading", "Extraction & Recovery")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.extraction.sub",
              "Contracts held at the Cradle, ready before the day they are needed.",
            )}
          </p>
          <div className="mt-2 space-y-2">
            <ServiceItemCard
              itemId={EXTRACTION_CONTRACT.id}
              name={EXTRACTION_CONTRACT.name}
              blurb={EXTRACTION_CONTRACT.blurb}
              price={EXTRACTION_CONTRACT.priceVotives}
              held={passesHeld}
              icon="aegis"
              storeOpen={enabled}
              signedIn={signedIn && !!token}
              busy={buyingOffer === "extraction"}
              onBuy={() => void buyOffer("extraction")}
              saleHeldNote={EXTRACTION_DEAL_ON_SALE ? undefined : t("store.extraction.heldNote", EXTRACTION_DEAL_HELD_NOTE)}
            />
            <ServiceItemCard
              itemId={RECOVERY_EXPEDITE.id}
              name={RECOVERY_EXPEDITE.name}
              blurb={RECOVERY_EXPEDITE.blurb}
              price={RECOVERY_EXPEDITE.priceVotives}
              held={expeditesHeld}
              icon="shield"
              storeOpen={enabled}
              signedIn={signedIn && !!token}
              busy={buyingOffer === "expedite"}
              onBuy={() => void buyOffer("expedite")}
              saleHeldNote={EXTRACTION_DEAL_ON_SALE ? undefined : t("store.extraction.heldNote", EXTRACTION_DEAL_HELD_NOTE)}
            />
          </div>
        </div>

        {/* ---- Experience Packs (owner 2026-10-22): three standing packs
            of bought seasoning for EARNED heroes, priced on the owner's
            anchor — the whole road for one hero costs $500 bought straight
            through; these are its $5 / $10 / $50 sizes. Bought with held
            Votives like every offer here; applied by hand, here or in the
            Heroes Hall. ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.xp.heading", "Experience Packs")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.xp.sub",
              "Seasoning for heroes you have already earned — heroes themselves are never sold. Buy a pack, hold it, and apply it to one hero when you choose; the experience lands at once and is locked in for good.",
            )}
          </p>
          <p className="mt-1 text-[11px] text-text-3">
            {t("store.xp.road", "The whole road — a fresh hero to the top of the ladder — is {road} experience: ${usd} bought straight through.", {
              road: formatNumber(lang, HERO_XP_ROAD_TOTAL),
              usd: HERO_XP_FULL_ROAD_USD,
            })}
          </p>
          <div className="mt-2 space-y-2">
            {XP_PACKS.map((p) => (
              <XpPackCard
                key={p.id}
                pack={p}
                held={state.storeOffers?.xpPacks?.[p.id] ?? 0}
                heroes={state.earnedHeroes ?? []}
                selectedHeroId={xpHeroSel[p.id] ?? null}
                onSelectHero={(heroId) => setXpHeroSel((s) => ({ ...s, [p.id]: heroId }))}
                storeOpen={enabled}
                signedIn={signedIn && !!token}
                busy={buyingOffer === p.id}
                applying={applyingPack === p.id}
                onBuy={() => void buyOffer("xppack", p.id)}
                onApply={() => void applyPack(p.id)}
              />
            ))}
          </div>
        </div>

        {/* ---- Turret Packs (store expansion, owner 2026-10-27): one
            standing item per turret kind, sold for Votives. The pack that
            lands is the Armory's own pack (turret-packs.ts) — carry it to
            held ground and set it; deployment keeps its unlock gate and
            its standard clock. ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.turretPacks.heading", "Turret Packs")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.turretPacks.sub",
              "Built turrets, packed for the road — the same packs built at the bench from resources, sold here for Votives. Carry one to any ground, set it, and it raises on its standard clock.",
            )}
          </p>
          {!TURRET_PACKS_ON_SALE ? (
            <p className="mt-2 rounded bg-surf-0 px-2 py-1.5 text-[11px] leading-snug text-ember-soft">
              {t("store.turretPacks.heldNote", TURRET_PACKS_HELD_NOTE)}
            </p>
          ) : null}
          <div className="mt-2 space-y-2">
            {TURRET_PACK_STORE_ITEMS.map((item) => (
              <TurretPackCard
                key={item.id}
                item={item}
                held={state.turretPacks?.packs?.[item.kind] ?? 0}
                storeOpen={enabled}
                signedIn={signedIn && !!token}
                busy={buyingOffer === item.id}
                onBuy={() => void buyOffer("turretpack", item.id)}
                saleHeld={!TURRET_PACKS_ON_SALE}
              />
            ))}
          </div>
        </div>

        {/* ---- Medpacks & the Field Surgeon Kit (store expansion, owner
            2026-10-27): the field healing consumable, and the bundle —
            medpacks + a Supply Turret pack below the parts. ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.medpacks.heading", "Medpacks")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.medpacks.sub",
              "Field care, carried, in two strengths: a medpack makes one of the wounded whole again, and puts health back into one of your own who is wounded and still standing — a quarter for the standard pack, half for the strong, at twice the price. One who has fallen is beyond packs; extraction brings them home. The Workshop crafts them from supplies; the store sells them for Votives.",
            )}
          </p>
          <div className="mt-2 space-y-2">
            <ServiceItemCard
              itemId={MEDPACK_STORE_ITEM.id}
              name={MEDPACK_STORE_ITEM.name}
              blurb={MEDPACK_STORE_ITEM.blurb}
              price={MEDPACK_STORE_ITEM.priceVotives}
              held={medpacksHeld}
              icon="flask"
              storeOpen={enabled}
              signedIn={signedIn && !!token}
              busy={buyingOffer === "medpack"}
              onBuy={() => void buyOffer("medpack")}
            />
            <ServiceItemCard
              itemId={MEDPACK_STRONG_STORE_ITEM.id}
              name={MEDPACK_STRONG_STORE_ITEM.name}
              blurb={MEDPACK_STRONG_STORE_ITEM.blurb}
              price={MEDPACK_STRONG_STORE_ITEM.priceVotives}
              held={medpacksStrongHeld}
              icon="flask"
              storeOpen={enabled}
              signedIn={signedIn && !!token}
              busy={buyingOffer === "medpack-strong"}
              onBuy={() => void buyOffer("medpack", "medpack-strong")}
            />
            <ServiceItemCard
              itemId={FIELD_KIT.id}
              name={FIELD_KIT.name}
              blurb={FIELD_KIT.blurb}
              price={FIELD_KIT.priceVotives}
              icon="crate"
              storeOpen={enabled}
              signedIn={signedIn && !!token}
              busy={buyingOffer === "fieldkit"}
              onBuy={() => void buyOffer("fieldkit")}
              saleHeldNote={FIELD_KIT_ON_SALE ? undefined : t("store.fieldKit.heldNote", FIELD_KIT_HELD_NOTE)}
            />
            <p className="text-[11px] text-text-3">
              {t("store.fieldKit.separate", "The kit's parts bought separately: {n} Votives", { n: formatNumber(lang, fieldKitSeparateVotives()) })}
            </p>
          </div>
        </div>

        {/* ---- Season Pass (two-lane rail) ---- */}
        <div className="pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <SectionHeading>{t("store.passHeading", "Season 0 · The Shattering — 28 tiers")}</SectionHeading>
            <span className="ml-auto text-xs text-text-3">
              {t("store.tierLabel", "Tier")}{" "}
              <b className="text-text-2">
                <Bdi dir="ltr" className="num">{formatNumber(lang, tierFromXp(state.battlePass.xp))}</Bdi>
              </b>
              <span className="text-text-3">{t("store.passOfTiers", " / {n}", { n: 28 })}</span>
            </span>
          </div>
          {passOwned ? (
            <span className="chip mt-1.5 bg-surf-4 text-text-2">
              <Icon name="check" size={12} className="mr-1" />
              {t("store.gilt.owned", "THE GILT CHRONICLE · OWNED")}
            </span>
          ) : enabled && signedIn && !!token ? (
            <button
              type="button"
              onClick={() => { playAction("buy"); void buyPremium(); }}
              disabled={buyingPremium}
              aria-disabled={buyingPremium}
              data-testid={buyingPremium ? "store-buy-busy" : "store-buy"}
              data-primary-action="buy"
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md bg-purity px-3 py-2.5 text-sm font-bold text-[#11161d] transition-transform active:scale-[0.98] active:brightness-90 disabled:opacity-70"
            >
              <Icon name="coin" size={14} className={`shrink-0 ${buyingPremium ? "animate-pulse" : ""}`} />
              {buyingPremium
                ? t("store.buyOpening", "Opening checkout…")
                : t("store.gilt.buy", "The Gilt Chronicle · {n} Votives", { n: formatNumber(lang, PREMIUM_PASS_PRICE_VOTIVES) })}
            </button>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="storef-disabled mt-2 flex w-full items-center justify-center gap-1.5 rounded-md bg-purity px-3 py-2.5 text-sm font-bold text-[#11161d]"
            >
              <Icon name="lock" size={14} className="shrink-0" />
              {!enabled
                ? t("store.ledgerOpens", "The ledger opens when the world is ready")
                : t("store.signInToBuy", "Sign in to purchase")}
            </button>
          )}
          {!passOwned && (
            <p className="mt-1.5 text-[11px] leading-snug text-text-3">
              {t(
                "store.gilt.sub",
                "The season's premium track: the gilt side of every tier on the rail below, all season long. Passes never expire, and everything it pays out is yours to keep.",
              )}
            </p>
          )}
          <div className="mt-3">
            <PassRail state={state} />
          </div>
          {/* Pass footer */}
          <p className="mt-2 flex items-start gap-2 text-[11px] leading-snug text-text-3">
            <Icon name="card" size={13} className="mt-px shrink-0 text-text-3" />
            <span>
              {t("store.passFooter", "Passes never expire. Unclaimed items return next season.")}
            </span>
          </p>
        </div>

        {/* ---- SKIN SHOW: the showcase (Nov 15 2026) — what the colony
            has put ON, and the door to change it. Stands above the
            shelves: a returning player finds their dress first, the
            shop second (Findability: the picker stands where the
            player already looks for their pieces). ---- */}
        <div className="pt-5" data-testid="store-showcase">
          <SectionHeading>{t("store.showcase.heading", "Your Showcase — what the world sees")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.showcase.sub",
              "Put a piece on and it shows: your banner flies on the home-ground flagpole and the buggy's whip antenna, your facade dresses the Cradle and your colony's public face, your Leader's garb stands in the arena showroom, your trim rides your vehicles. Looks only — nothing in play ever changes.",
            )}
          </p>
          {ownedShowcase.length === 0 ? (
            <p className="mt-2 text-xs text-text-3">
              {t("store.showcase.empty", "Nothing owned yet. Pieces you buy or earn will stand here, ready to put on.")}
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {ownedShowcase.map((c) => {
                const art = COSMETIC_ART[c.id];
                const isOn = equips[c.slot] === c.id;
                return (
                  <div
                    key={c.id}
                    className={`rounded-md border bg-surf-2 p-2 ${isOn ? "border-purity" : "border-line"}`}
                    data-testid={`store-showcase-${c.id}`}
                  >
                    {art ? (
                      <img src={art} alt="" className="h-20 w-full rounded object-cover" />
                    ) : (
                      <div className="flex h-20 w-full items-center justify-center rounded bg-surf-3">
                        <Icon name={SLOT_ICON[c.slot]} size={26} className="text-text-3" />
                      </div>
                    )}
                    <div className="mt-1.5 text-xs font-semibold text-text-1">{c.name}</div>
                    <div className="text-[11px] leading-snug text-text-3">
                      {t(`store.cosmetic.where.${c.slot}`, COSMETIC_WHERE[c.slot])}
                    </div>
                    <div className="mt-1.5">{equipControl(c)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ---- Cosmetic catalog (purchasable) ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.headingsCosmetics", "Cradle Cosmetics")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.cosmeticsSub",
              "Cradle facades, banners, vehicle trim, shrine motifs and Leader garb. Owned items show their server-recorded check; deed items live below in the commemorative section.",
            )}
          </p>
          <div className="mt-2 space-y-1.5">
            {PURCHASABLE_COSMETICS.map((c) => {
              const owned = ownedCosmetics.has(c.id);
              return (
                <div
                  key={c.id}
                  className="flex items-center gap-2.5 rounded-md border border-line bg-surf-2 px-2.5 py-2"
                >
                  <CosmeticFace id={c.id} slot={c.slot} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-text-1">{c.name}</div>
                    {/* ONE plain line (owner 2026-11-13): what it is, where
                        it shows, looks-only — never truncated away. */}
                    <div className="text-[11px] leading-snug text-text-3">
                      {t(`store.cosmetic.${c.id}.blurb`, c.blurb)}{" "}
                      {t(`store.cosmetic.where.${c.slot}`, COSMETIC_WHERE[c.slot])}
                    </div>
                  </div>
                  {owned ? (
                    equipControl(c) ?? (
                      <span className="chip shrink-0 bg-surf-4 text-text-3">
                        <Icon name="check" size={12} className="mr-1" />
                        {t("store.owned", "OWNED")}
                      </span>
                    )
                  ) : c.priceVotives != null && enabled && signedIn && !!token ? (
                    <button
                      type="button"
                      onClick={() => { playAction("buy"); void buyCosmetic(c.id, c.name); }}
                      disabled={buyingCosmetic === c.id}
                      aria-disabled={buyingCosmetic === c.id}
                      data-testid={buyingCosmetic === c.id ? "store-buy-busy" : "store-buy"}
                      data-primary-action="buy"
                      className="flex min-h-[44px] shrink-0 items-center rounded-md border border-line bg-surf-3 px-3 text-[11px] font-semibold text-text-1 transition-transform active:scale-[0.97] active:brightness-90 disabled:opacity-70"
                    >
                      {buyingCosmetic === c.id
                        ? t("store.buyingShort", "Buying…")
                        : t("store.offer.buyFor", "Buy · {n} Votives", { n: formatNumber(lang, c.priceVotives) })}
                    </button>
                  ) : (
                    <span className="chip shrink-0 bg-surf-4 text-xs font-bold text-text-1">
                      {/* `priceVotives` is optional on the cosmetic type: a piece with
                          no price renders nothing — never an invented 0. */}
                      {c.priceVotives == null ? null : (
                        <Bdi dir="ltr" className="num">{formatNumber(lang, c.priceVotives)}</Bdi>
                      )}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ---- Commemorative: deed-earned + never-for-sale ---- */}
        <div className="pt-5">
          <SectionHeading>{t("store.headingsDeed", "Earned by Deed — commemorative")}</SectionHeading>
          <p className="mt-1 text-xs text-text-2">
            {t(
              "store.deedSub",
              "Commemorative pieces earned in the world. They appear here so their deeds stay visible.",
            )}
          </p>
          <div className="mt-2 space-y-1.5">
            {DEED_COSMETICS.map((c) => {
              const owned = ownedCosmetics.has(c.id);
              return (
                <div
                  key={c.id}
                  className="flex items-center gap-2.5 rounded-md border border-line bg-surf-2 px-2.5 py-2"
                >
                  <CosmeticFace id={c.id} slot={c.slot} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-text-1">{c.name}</div>
                    <div className="text-[11px] leading-snug text-text-3">
                      {t(`store.cosmetic.${c.id}.blurb`, c.blurb)}{" "}
                      {t(`store.cosmetic.where.${c.slot}`, COSMETIC_WHERE[c.slot])}
                    </div>
                  </div>
                  {owned ? (
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <EarnedBadge />
                      {equipControl(c)}
                    </span>
                  ) : (
                    <DeedLockedChip />
                  )}
                </div>
              );
            })}
          </div>
          {/* Callings/Oracle block — commemorative (no for-sale framing) */}
          <div className="mt-2 rounded-md bg-surf-0 px-2.5 py-2.5">
            <span className="chip bg-surf-4 text-text-2">
              <Icon name="star" size={12} className="mr-1" />
              {t("store.commemorative", "Commemorative")}
            </span>
            <p className="mt-2 text-xs leading-snug text-text-2">
              {t(
                "store.oracleNote",
                "Oracle trust grows from purity — clean recoveries, carried Codices, shielded allies. Feeding recovered AI turns them cold.",
              )}
            </p>
            <p className="mt-1.5 text-xs leading-snug text-text-2">
              {t("store.contributionNote", "Contribution is measured by the server's watch.")}
            </p>
          </div>
        </div>
      </div>
    </Sheet>
  );
}