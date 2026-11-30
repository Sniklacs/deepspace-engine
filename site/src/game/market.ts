// THE TRADING POST — the player marketplace (owner order Oct 27 2026;
// design/arena-market.md Part II + the Oct 21 live-market addendum, as
// ruled Oct 27 2026).
//
// WHAT IT IS. Players list goods for EMBERS and buy each other's work.
// Embers were loot with nowhere to go; the Post is the circulation engine —
// the currency only becomes real when it moves. Prices are set by
// players; the game sets nothing, takes no cut in v1, and is never a
// vendor.
//
// THE FULL-SHELF PRINCIPLE (owner ruling Oct 27 2026, 00:37 EDT):
// ANYTHING a player owns is listable for Embers — supplies, materials,
// gear, relics, Codices, medpacks, turret packs, and everything bought
// from the store, speed-ups (time tokens of every denomination) named
// explicitly. A player buying in the store and reselling for Embers is
// not a loophole; it's the economy. So the registry is DEFAULT-LISTABLE
// with an explicit refusal core, and a future store good joins the shelf
// by gaining a registry entry, not by asking permission.
//
// THE REFUSAL CORE (locked — the only things that never trade):
//   · ARTIFACTS — never sold, traded, or wagered (locked 2026-09-30:
//     "you can't buy legend"). Refused by name, and by id: a soul
//     artifact id can never become a listing under any claimed kind.
//   · Heroes and Oracle trust/favor — not items; they can never appear
//     on the shelf (named refusals guard the door anyway).
//   · Account entitlements (the season pass, claimed head-start packs) —
//     account records, not inventory items; no registry entry exists.
//   · RAW relics list; COOKED relics never do (owner law, Nov 3
//     2026 — forge doc §9): a named relic is its keeper's, personal,
//     and changes hands only by theft in war. An unnamed (raw) relic
//     is nobody's — sealed, unreadable, and exactly what the Post is
//     for. The relic guard enforces the split by the keeper's mark.
//   · Relics stay listable (Oct 21 addendum). Codices stay listable
//     (Oct 27 ruling): trading TRANSFERS them, never mints them —
//     totalCodicesEarned never moves on a trade.
//
// THE RULES (owner-locked):
//   · Prices are in EMBERS. Never Votives, never real money.
//   · ESCROW: a listed item leaves the seller's usable inventory and is
//     held by the Post until it sells, is cancelled, expires, or the
//     season turns — every exit path returns or delivers the real item.
//   · LEDGER RULE: every op computes hold / cost / remainder BEFORE the
//     confirm tap, on both currencies where two move.
//   · ATOMIC BUY: the sale converts the listing into a delivery + seller
//     proceeds inside ONE market-file transaction; the buyer's debit and
//     the item grant land together in settleMarket, or not at all.
//     Deliveries and proceeds are claimed through the settle sweep
//     (the kitty pattern), idempotently, so a crashed request can never
//     dupe an item or lose a payment — at-least-once delivery,
//     exactly-once effect (ids recorded on the player's own state).
//   · THE TOKEN LOCK still governs: while a player's time tokens are
//     locked in the Stash, they cannot be listed (the lock governs
//     spending, and escrow is a spend-side move).
//
// THE FILE. Listings live in ONE shared document per server (store.ts
// transactMarket — the same singleton discipline as the world sites).
// Per-server by construction (arena-market §9 Q4: you don't know the
// prices until you land).

import type { GameState, RaceId } from "./types";
import { noteMilestoneEvent } from "./milestones";
import { waitingRewardCount } from "./rewards";
import { noteFirst } from "./firsts";
import { ensureRelics, barrelLabel, type RelicRecord } from "./relics";
import { turretPackStateOf, TURRET_PACK_KINDS } from "./turret-packs";
import { FORGE_CONFIG, transferForgeItem, type ForgeItem } from "./forge";
import { MODULE_CONFIG, type ModuleItem } from "./modules";
import type { HeroGearItem } from "./hero-gear";
import { isTimeTokenSize } from "./time-tokens";

// ======================================================================
// CONFIG — every proposed number lives here (arena-market §8 tunables
// are PROPOSED, not locked; flagged for the owner's pen in the report).
// ======================================================================
export const MARKET_CONFIG = {
  /** Listing lifetime before an unsold item returns (spec §7: 7 days). */
  expiryMs: 7 * 24 * 3600_000,
  /** Anti-spam cap on open listings per seller (CREW PENCIL). The spec's
   *  proposed supplies listing fee is NOT charged in v1 — unruled. */
  maxOpenListingsPerSeller: 24,
  /** The game's cut: 0 in v1. The spec proposes 5% destroyed (a sink);
   *  unruled — no Embers are destroyed by the Post until the owner says. */
  feeFraction: 0,
} as const;

// ======================================================================
// THE REGISTRY — one entry per tradable category, with its transfer
// rules (balance / guard / escrow / grant). A category joins or leaves
// the shelf by editing this table alone.
// ======================================================================

export type MarketKind =
  | "supplies" | "chipsets" | "plasma" | "warplate" | "alloys"
  | "hazmat" | "shots" | "medkit" | "mechkit" | "armorkit" | "skmech"
  | "gas" | "battery" | "mats"
  | "relic-dust" | "relic-core" | "codices" | "medpack"
  | "turret-pack" | "time-token"
  | "relic" | "forge-item" | "module" | "hero-gear";

export interface ListRequest {
  kind: string; // validated against the registry (string in, kind out)
  amount?: number; // stack kinds
  sub?: string; // sub-key: turret kind · race id (mats) · token size
  itemId?: string; // unique kinds: the record id
  priceEmbers: number;
}

/** The escrowed snapshot the Post holds. Self-contained: a return or a
 *  delivery never needs the seller's save to reconstruct the item. */
export interface MarketPayload {
  amount?: number;
  sub?: string;
  relic?: RelicRecord;
  forgeItem?: ForgeItem;
  module?: ModuleItem;
  heroGear?: HeroGearItem;
  /** Display snapshot resolved at list time (never re-derived). */
  label: string;
}

interface TradableDef {
  kind: MarketKind;
  labelKey: string;
  unique: boolean;
  /** What the seller holds of this kind (ledger + validation). */
  balance(st: GameState, req: ListRequest): number;
  /** Kind-specific refusals beyond balance (racking, locks, transit…). */
  guard(st: GameState, req: ListRequest): string | null;
  /** Remove the item from the seller's usable inventory; return the
   *  escrow payload. Caller has already validated via balance+guard. */
  escrow(st: GameState, req: ListRequest): MarketPayload;
  /** False when the receiver cannot take the item right now (a full
   *  rack) — the delivery then stays pending instead of overflowing. */
  canGrant?(st: GameState, payload: MarketPayload): boolean;
  /** Give the payload to a player's inventory (buyer / returning seller). */
  grant(st: GameState, payload: MarketPayload, now: number): void;
  label(payload: MarketPayload): string;
}

type ResourceKey = keyof GameState["resources"];

function resourceStack(kind: MarketKind, key: ResourceKey, word: string): TradableDef {
  return {
    kind,
    labelKey: `market.kind.${kind}`,
    unique: false,
    balance: (st) => Math.max(0, Math.floor((st.resources[key] as number) || 0)),
    guard: () => null,
    escrow: (st, req) => {
      const amount = Math.floor(req.amount ?? 0);
      (st.resources as unknown as Record<string, number>)[key] -= amount;
      return { amount, label: `${word} ×${amount}` };
    },
    grant: (st, payload) => {
      (st.resources as unknown as Record<string, number>)[key] += Math.max(0, Math.floor(payload.amount ?? 0));
    },
    label: (payload) => payload.label,
  };
}

function vaultStack(kind: MarketKind, read: (st: GameState) => number, write: (st: GameState, next: number) => void, word: string): TradableDef {
  return {
    kind,
    labelKey: `market.kind.${kind}`,
    unique: false,
    balance: (st) => Math.max(0, Math.floor(read(st) || 0)),
    guard: () => null,
    escrow: (st, req) => {
      const amount = Math.floor(req.amount ?? 0);
      write(st, read(st) - amount);
      return { amount, label: `${word} ×${amount}` };
    },
    grant: (st, payload) => {
      write(st, read(st) + Math.max(0, Math.floor(payload.amount ?? 0)));
    },
    label: (payload) => payload.label,
  };
}

export const TRADABLES: Readonly<Record<MarketKind, TradableDef>> = {
  // ---- bulk resources + materials (state.resources) -------------------
  supplies: resourceStack("supplies", "supplies", "Supplies"),
  chipsets: resourceStack("chipsets", "chipsets", "Chipsets"),
  plasma: resourceStack("plasma", "plasma", "Plasma"),
  warplate: resourceStack("warplate", "warplate", "Warplate"),
  alloys: resourceStack("alloys", "alloys", "Alloys"),
  hazmat: resourceStack("hazmat", "hazmat", "Hazmat Suits"),
  shots: resourceStack("shots", "shots", "Rad Shots"),
  medkit: resourceStack("medkit", "medkit", "Medical Kits"),
  mechkit: resourceStack("mechkit", "mechkit", "Mechanics Kits"),
  armorkit: resourceStack("armorkit", "armorkit", "Armor Kits"),
  skmech: resourceStack("skmech", "skmech", "Skilled Mechanics"),
  gas: resourceStack("gas", "gas", "Fuel"),
  battery: resourceStack("battery", "battery", "Battery Packs"),
  // Per-race territory materials — sub is the race id.
  mats: {
    kind: "mats",
    labelKey: "market.kind.mats",
    unique: false,
    balance: (st, req) => Math.max(0, Math.floor(st.resources.mats?.[req.sub as RaceId] ?? 0)),
    guard: (_st, req) => (req.sub ? null : "Pick which race's material."),
    escrow: (st, req) => {
      const amount = Math.floor(req.amount ?? 0);
      const race = req.sub as RaceId;
      st.resources.mats[race] -= amount;
      return { amount, sub: race, label: `Territory Material — ${race} ×${amount}` };
    },
    grant: (st, payload) => {
      const race = payload.sub as RaceId;
      st.resources.mats[race] = (st.resources.mats[race] ?? 0) + Math.max(0, Math.floor(payload.amount ?? 0));
    },
    label: (payload) => payload.label,
  },
  // ---- the Vault's stacks ---------------------------------------------
  "relic-dust": vaultStack("relic-dust", (st) => ensureRelics(st).dust, (st, next) => { ensureRelics(st).dust = next; }, "Relic Dust"),
  "relic-core": vaultStack("relic-core", (st) => ensureRelics(st).cores ?? 0, (st, next) => { ensureRelics(st).cores = next; }, "Relic Core"),
  // ---- knowledge -------------------------------------------------------
  // CODICES: a trade moves the BALANCE only — totalCodicesEarned (the
  // lifetime earned tally) never moves, so trading can never mint them.
  codices: vaultStack("codices", (st) => st.codices, (st, next) => { st.codices = next; }, "Codex"),
  // ---- consumables ------------------------------------------------------
  // MEDPACKS, both denominations (sub = the strength, like token sizes):
  // "standard" (25%) lives at state.medpacks, "strong" (50%) at
  // state.medpacksStrong; an absent sub is the standard pack, so
  // listings written before the strengths landed still settle true.
  medpack: {
    kind: "medpack",
    labelKey: "market.kind.medpack",
    unique: false,
    balance: (st, req) =>
      Math.max(0, Math.floor((req.sub === "strong" ? st.medpacksStrong : st.medpacks) ?? 0)),
    guard: (_st, req) =>
      req.sub && req.sub !== "standard" && req.sub !== "strong" ? "That isn't a medpack strength." : null,
    escrow: (st, req) => {
      const strong = req.sub === "strong";
      const amount = Math.floor(req.amount ?? 0);
      if (strong) st.medpacksStrong = (st.medpacksStrong ?? 0) - amount;
      else st.medpacks = (st.medpacks ?? 0) - amount;
      return {
        amount,
        sub: strong ? "strong" : "standard",
        label: strong ? `Strong Medpack ×${amount}` : `Medpack ×${amount}`,
      };
    },
    grant: (st, payload) => {
      const amount = Math.max(0, Math.floor(payload.amount ?? 0));
      if (payload.sub === "strong") st.medpacksStrong = (st.medpacksStrong ?? 0) + amount;
      else st.medpacks = (st.medpacks ?? 0) + amount;
    },
    label: (payload) => payload.label,
  },
  // ---- finished Armory work --------------------------------------------
  // TURRET PACKS: a built turret in a box (turret-packs.ts), sub = kind.
  // The buyer is buying another player's Armory work and sets the pack
  // on his own held ground — deployment rules live in turret-packs.ts.
  "turret-pack": {
    kind: "turret-pack",
    labelKey: "market.kind.turret-pack",
    unique: false,
    balance: (st, req) => Math.max(0, Math.floor(turretPackStateOf(st).packs[req.sub ?? ""] ?? 0)),
    guard: (_st, req) => {
      if (!req.sub || !TURRET_PACK_KINDS.includes(req.sub)) return "That pack kind isn't built at the Armory.";
      return null;
    },
    escrow: (st, req) => {
      const tp = turretPackStateOf(st);
      const amount = Math.floor(req.amount ?? 0);
      tp.packs[req.sub!] = (tp.packs[req.sub!] ?? 0) - amount;
      st.turretPacks = tp;
      return { amount, sub: req.sub, label: `Turret Pack — ${req.sub} ×${amount}` };
    },
    grant: (st, payload) => {
      const tp = turretPackStateOf(st);
      tp.packs[payload.sub!] = (tp.packs[payload.sub!] ?? 0) + Math.max(0, Math.floor(payload.amount ?? 0));
      st.turretPacks = tp;
    },
    label: (payload) => payload.label,
  },
  // ---- store speed-ups ---------------------------------------------------
  // TIME TOKENS, every denomination (sub = size id: 1m, 5m, 30m, … 48h).
  // Bought in the store or earned by Devotion — owned either way, and
  // owned means listable. The TOKEN LOCK still governs: locked tokens
  // cannot move (the lock is the owner's own promise to himself).
  "time-token": {
    kind: "time-token",
    labelKey: "market.kind.time-token",
    unique: false,
    balance: (st, req) => Math.max(0, Math.floor(st.timeTokens?.[req.sub ?? ""] ?? 0)),
    guard: (st, req) => {
      if (!req.sub || !isTimeTokenSize(req.sub)) return "That isn't a time token size.";
      if (st.timeTokensLocked) {
        return "Your time tokens are locked in the Stash — unlock them before they can move.";
      }
      return null;
    },
    escrow: (st, req) => {
      const amount = Math.floor(req.amount ?? 0);
      const held = { ...(st.timeTokens ?? {}) };
      held[req.sub!] = (held[req.sub!] ?? 0) - amount;
      st.timeTokens = held;
      return { amount, sub: req.sub, label: `Time Token — ${req.sub} ×${amount}` };
    },
    grant: (st, payload) => {
      const held = { ...(st.timeTokens ?? {}) };
      held[payload.sub!] = (held[payload.sub!] ?? 0) + Math.max(0, Math.floor(payload.amount ?? 0));
      st.timeTokens = held;
    },
    label: (payload) => payload.label,
  },
  // ---- uniques -----------------------------------------------------------
  // RELICS — whole records out of the Vault. THE SPLIT (forge doc §9):
  // RAW relics only — sealed, unnamed, nobody's, priced by the seller
  // like the gamble they are. A COOKED relic is refused by the guard:
  // named and personal, it leaves its keeper only in war. Must be IN
  // the Vault — not racked on a hero, not locked in incubation.
  relic: {
    kind: "relic",
    labelKey: "market.kind.relic",
    unique: true,
    balance: (st, req) => (ensureRelics(st).relics.some((r) => r.id === req.itemId) ? 1 : 0),
    guard: (st, req) => {
      const vault = ensureRelics(st);
      const rec = vault.relics.find((r) => r.id === req.itemId);
      if (!rec) return "That relic isn't in your Vault.";
      if (rec.keeperName) return "It is cooked — named, and yours. A cooked relic cannot be sold, traded, or given away. It changes hands only in war.";
      if (rec.rackedHeroId) return "That relic is on a hero's rack — it trades from the Vault, not off a back.";
      if (rec.incubated) return "That relic is locked in incubation — it can't trade until the dead week resolves it.";
      if (vault.incubation && vault.incubation.relicId === rec.id) {
        return "That relic is staked in incubation — it can't trade until the dead week resolves it.";
      }
      return null;
    },
    escrow: (st, req) => {
      const vault = ensureRelics(st);
      const idx = vault.relics.findIndex((r) => r.id === req.itemId);
      const [rec] = vault.relics.splice(idx, 1);
      // A raw relic has no name to label it by — the listing speaks
      // the gamble's shape: its barrel and its purse, sealed.
      return { relic: rec, label: rec.keeperName ?? `Sealed raw relic — ${barrelLabel(rec.barrelId)} · purse ${rec.purse}` };
    },
    grant: (st, payload) => {
      if (!payload.relic) return;
      const vault = ensureRelics(st);
      const rec = { ...payload.relic };
      // Ids are minted per-Vault from a local sequence, so two Vaults can
      // hold the same id. On collision the incoming record is re-stamped
      // from the buyer's own sequence — the relic itself is untouched.
      if (vault.relics.some((r) => r.id === rec.id)) {
        vault.pullSeq += 1;
        rec.id = `${rec.id}~${vault.pullSeq}`;
      }
      rec.rackedHeroId = null;
      vault.relics.push(rec);
    },
    label: (payload) => payload.label,
  },
  // FORGED WEAPONS — the racks (forge.ts). A piece trades from the
  // Cradle stores only: not worn, not in transit, not in the field.
  "forge-item": {
    kind: "forge-item",
    labelKey: "market.kind.forge-item",
    unique: true,
    balance: (st, req) => ((st.forgeItems ?? []).some((i) => i.id === req.itemId) ? 1 : 0),
    guard: (st, req) => {
      const item = (st.forgeItems ?? []).find((i) => i.id === req.itemId);
      if (!item) return "That piece isn't on your racks.";
      if (item.equippedBy) return "That piece is being worn — it trades from the racks, not off a back.";
      if (item.location !== "cradle") return "That piece isn't in the Cradle stores — only stored pieces trade.";
      return null;
    },
    escrow: (st, req) => {
      const idx = (st.forgeItems ?? []).findIndex((i) => i.id === req.itemId);
      const [item] = st.forgeItems.splice(idx, 1);
      return { forgeItem: item, label: item.name };
    },
    canGrant: (st) => (st.forgeItems ?? []).length < FORGE_CONFIG.maxItems,
    grant: (st, payload, now) => {
      if (!payload.forgeItem) return;
      const moved = transferForgeItem(payload.forgeItem, colonyIdOf(st), st.playerName ?? "Commander", now);
      (st.forgeItems ??= []).push(moved);
    },
    label: (payload) => payload.label,
  },
  // MODULES — the commodity tier (modules.ts): fixed-attribute gear,
  // built to be sold. A listed module carries its listing id (the field
  // was minted for this); broken modules are scrap and don't trade.
  module: {
    kind: "module",
    labelKey: "market.kind.module",
    unique: true,
    balance: (st, req) => ((st.modules ?? []).some((m) => m.id === req.itemId) ? 1 : 0),
    guard: (st, req) => {
      const m = (st.modules ?? []).find((x) => x.id === req.itemId);
      if (!m) return "That module isn't in your stores.";
      if (m.equippedBy) return "That module is worn — it trades from stores, not off a bearer.";
      if (m.location !== "cradle") return "That module isn't in the Cradle stores — only stored modules trade.";
      if (m.listedId) return "That module is already listed at the Post.";
      if (m.condition <= 0) return "That module is broken — scrap doesn't trade.";
      return null;
    },
    escrow: (st, req) => {
      const idx = (st.modules ?? []).findIndex((m) => m.id === req.itemId);
      const [m] = st.modules!.splice(idx, 1);
      return { module: m, label: m.name };
    },
    canGrant: (st) => (st.modules ?? []).length < MODULE_CONFIG.maxModules,
    grant: (st, payload) => {
      if (!payload.module) return;
      const m = { ...payload.module, listedId: null };
      (st.modules ??= []).push(m);
    },
    label: (payload) => payload.label,
  },
  // HERO GEAR — signature armor + modifiers off the racks (hero-gear.ts).
  "hero-gear": {
    kind: "hero-gear",
    labelKey: "market.kind.hero-gear",
    unique: true,
    balance: (st, req) => ((st.heroGear ?? []).some((g) => g.id === req.itemId) ? 1 : 0),
    guard: (st, req) => {
      const g = (st.heroGear ?? []).find((x) => x.id === req.itemId);
      if (!g) return "That piece isn't on your racks.";
      if (g.equippedHeroId) return "That piece is being worn by a hero — it trades from the racks.";
      return null;
    },
    escrow: (st, req) => {
      const idx = (st.heroGear ?? []).findIndex((g) => g.id === req.itemId);
      const [g] = st.heroGear!.splice(idx, 1);
      return { heroGear: g, label: `${g.defId} (${g.grade})` };
    },
    grant: (st, payload) => {
      if (!payload.heroGear) return;
      (st.heroGear ??= []).push({ ...payload.heroGear, equippedHeroId: null });
    },
    label: (payload) => payload.label,
  },
};

export const MARKET_KINDS = Object.keys(TRADABLES) as MarketKind[];

export function tradableDef(kind: string): TradableDef | null {
  return (TRADABLES as Record<string, TradableDef>)[kind] ?? null;
}

// ======================================================================
// THE REFUSAL CORE — kinds that can be NAMED at the door and are turned
// away with the reason spoken plainly. Anything else unknown doesn't
// trade either; these get their locked-rule words.
// ======================================================================
const REFUSAL_MESSAGES: Record<string, string> = {
  artifact:
    "Artifacts never trade. Not here, not as stakes, not anywhere — legend is earned, never bought. The Post refuses it.",
  hero: "Heroes aren't merchandise. The Post refuses it.",
  "oracle-favor": "Oracle trust isn't merchandise. The Post refuses it.",
  favor: "Oracle trust isn't merchandise. The Post refuses it.",
  entitlement: "That's an account entitlement, not an item in your stores — it doesn't trade.",
  "season-pass": "The season pass is an account entitlement, not an item — it doesn't trade.",
};

// ======================================================================
// THE MARKET FILE — one per server, held by the Post.
// ======================================================================

export interface MarketListing {
  id: string;
  sellerColonyId: string;
  sellerName: string;
  kind: MarketKind;
  payload: MarketPayload;
  priceEmbers: number;
  listedAt: number;
  expiresAt: number;
  seasonId: string;
}

export interface MarketDelivery {
  id: string;
  toColonyId: string;
  kind: MarketKind;
  payload: MarketPayload;
  /** Embers the claim debits (sales). 0 for returns — the item was
   *  always the owner's; a return never charges. */
  priceEmbers: number;
  reason: "sale" | "cancel" | "expiry" | "season";
  at: number;
}

export interface MarketFile {
  version: 1;
  seq: number;
  /** When the one-time commodities-board population was planted (ms
   *  epoch). Absent = never planted. Once set, the seed NEVER runs
   *  again — the population is a first shelf, not a restock (owner
   *  ruling Nov 5 2026). */
  boardSeededAt?: number;
  listings: MarketListing[];
  /** Embers owed to sellers, claimed by the settle sweep. */
  proceeds: Record<string, number>;
  deliveries: MarketDelivery[];
  returns: MarketDelivery[];
}

export function emptyMarket(): MarketFile {
  return { version: 1, seq: 0, listings: [], proceeds: {}, deliveries: [], returns: [] };
}

/** Tolerantly normalize a loaded file (either backend) into shape. */
export function normalizeMarket(raw: Partial<MarketFile> | null | undefined): MarketFile {
  const out = emptyMarket();
  if (!raw || typeof raw !== "object") return out;
  if (typeof raw.seq === "number" && isFinite(raw.seq)) out.seq = Math.max(0, Math.floor(raw.seq));
  if (typeof raw.boardSeededAt === "number" && isFinite(raw.boardSeededAt) && raw.boardSeededAt > 0) {
    out.boardSeededAt = Math.floor(raw.boardSeededAt);
  }
  if (Array.isArray(raw.listings)) out.listings = raw.listings.filter((l) => l && typeof l.id === "string");
  if (Array.isArray(raw.deliveries)) out.deliveries = raw.deliveries.filter((d) => d && typeof d.id === "string");
  if (Array.isArray(raw.returns)) out.returns = raw.returns.filter((d) => d && typeof d.id === "string");
  if (raw.proceeds && typeof raw.proceeds === "object") {
    for (const [k, v] of Object.entries(raw.proceeds)) {
      if (typeof v === "number" && isFinite(v) && v > 0) out.proceeds[k] = Math.floor(v);
    }
  }
  return out;
}

// ======================================================================
// THE COMMODITIES BOARD + THE ONE-TIME POPULATION (owner directive
// Nov 5 2026): the marketplace's front face is a standing list of
// everything that trades here — the board IS the explanation. EMBERS
// head the board: they are the Post's currency-commodity, the one
// thing that changes hands in every trade (prices are Embers, sales
// pay out in Embers), and the board says so on its face. Embers are
// not a stack kind — a good cannot be priced in itself — they are the
// medium every other commodity trades against.
//
// The shelf starts EMPTY on a fresh server, which teaches nobody
// anything. So the first market transaction on a server plants a
// one-time population of real, fillable house listings across the
// commodity kinds — ordinary listings in every mechanical respect
// (same payload shapes the registry grants from, same 7-day expiry,
// same atomic buy), sold by the house shelf. Once planted
// (boardSeededAt), it is NEVER replanted: what sells or expires is
// gone, and the market belongs to the players from then on.
// ======================================================================

/** The house shelf's colony id. Not a player: it never claims
 *  proceeds or returns (the sweep drops its expired listings). */
export const HOUSE_SELLER_ID = "post-house";
export const HOUSE_SELLER_NAME = "The House Shelf";

/** The board's groups, in display order. EMBERS are rendered by the
 *  client as the board's head row (the currency) and are not a
 *  MarketKind, so they do not appear here. Every registry kind appears
 *  in exactly one group (pinned by test). */
export const BOARD_GROUPS: ReadonlyArray<{ id: string; kinds: readonly MarketKind[] }> = [
  { id: "resources", kinds: ["supplies", "chipsets", "plasma", "warplate", "alloys", "hazmat", "shots", "medkit", "mechkit", "armorkit", "skmech", "gas", "battery"] },
  { id: "territory", kinds: ["mats"] },
  { id: "vault", kinds: ["relic-dust", "relic-core", "codices"] },
  { id: "consumables", kinds: ["medpack"] },
  { id: "armory", kinds: ["turret-pack"] },
  { id: "store", kinds: ["time-token"] },
  { id: "uniques", kinds: ["relic", "forge-item", "module", "hero-gear"] },
] as const;

interface BoardSeed {
  kind: MarketKind;
  sub?: string;
  amount: number;
  priceEmbers: number;
  /** The exact label shape the kind's own escrow writes. */
  label: string;
}

/** The one-time population. Prices are small on purpose: a fresh
 *  colony founds with 8 Embers and earns more a day at a time, so the
 *  staples sit within early reach and the shelf's dear end is a goal,
 *  not a wall. CREW PENCIL — the owner rules market magnitudes. */
export const BOARD_SEED: readonly BoardSeed[] = [
  { kind: "gas", amount: 40, priceEmbers: 4, label: "Fuel ×40" },
  { kind: "shots", amount: 10, priceEmbers: 5, label: "Rad Shots ×10" },
  { kind: "battery", amount: 10, priceEmbers: 6, label: "Battery Packs ×10" },
  { kind: "hazmat", amount: 5, priceEmbers: 8, label: "Hazmat Suits ×5" },
  { kind: "mats", sub: "draconians", amount: 20, priceEmbers: 8, label: "Territory Material — draconians ×20" },
  { kind: "mats", sub: "watchers", amount: 20, priceEmbers: 8, label: "Territory Material — watchers ×20" },
  { kind: "mats", sub: "grays", amount: 20, priceEmbers: 8, label: "Territory Material — grays ×20" },
  { kind: "alloys", amount: 30, priceEmbers: 9, label: "Alloys ×30" },
  { kind: "medkit", amount: 5, priceEmbers: 9, label: "Medical Kits ×5" },
  { kind: "supplies", amount: 100, priceEmbers: 10, label: "Supplies ×100" },
  { kind: "mechkit", amount: 3, priceEmbers: 10, label: "Mechanics Kits ×3" },
  { kind: "armorkit", amount: 3, priceEmbers: 10, label: "Armor Kits ×3" },
  { kind: "plasma", amount: 20, priceEmbers: 11, label: "Plasma ×20" },
  { kind: "chipsets", amount: 25, priceEmbers: 12, label: "Chipsets ×25" },
  { kind: "time-token", sub: "30m", amount: 1, priceEmbers: 12, label: "Time Token — 30m ×1" },
  { kind: "warplate", amount: 20, priceEmbers: 14, label: "Warplate ×20" },
  { kind: "medpack", sub: "standard", amount: 2, priceEmbers: 14, label: "Medpack ×2" },
  { kind: "skmech", amount: 2, priceEmbers: 15, label: "Skilled Mechanics ×2" },
  { kind: "relic-dust", amount: 10, priceEmbers: 18, label: "Relic Dust ×10" },
  { kind: "time-token", sub: "1h", amount: 1, priceEmbers: 20, label: "Time Token — 1h ×1" },
  { kind: "medpack", sub: "strong", amount: 1, priceEmbers: 24, label: "Strong Medpack ×1" },
  { kind: "turret-pack", sub: "chaingun", amount: 1, priceEmbers: 28, label: "Turret Pack — chaingun ×1" },
  { kind: "turret-pack", sub: "supply-turret", amount: 1, priceEmbers: 28, label: "Turret Pack — supply-turret ×1" },
  { kind: "relic-core", amount: 1, priceEmbers: 35, label: "Relic Core ×1" },
  { kind: "codices", amount: 1, priceEmbers: 45, label: "Codex ×1" },
] as const;

/** Plant the one-time population. Idempotent: a file whose
 *  boardSeededAt is set is returned untouched, whatever the shelf
 *  looks like now. Returns how many listings were planted. */
export function seedMarketBoard(file: MarketFile, now: number): { planted: number } {
  if (file.boardSeededAt) return { planted: 0 };
  file.boardSeededAt = now;
  let planted = 0;
  BOARD_SEED.forEach((seed, i) => {
    file.seq += 1;
    file.listings.push({
      id: `board-seed-${i + 1}`,
      sellerColonyId: HOUSE_SELLER_ID,
      sellerName: HOUSE_SELLER_NAME,
      kind: seed.kind,
      payload: { amount: seed.amount, sub: seed.sub, label: seed.label },
      priceEmbers: seed.priceEmbers,
      listedAt: now,
      expiresAt: now + MARKET_CONFIG.expiryMs,
      seasonId: "",
    });
    planted += 1;
  });
  return { planted };
}

// ======================================================================
// IDENTITY + LEDGER
// ======================================================================

/** The player's colony id — the same fallback chain engine.myColonyId
 *  uses (colonyId, then gameId, then the legacy literal). */
export function colonyIdOf(st: GameState): string {
  const s = st as unknown as { colonyId?: string; gameId?: string };
  return s.colonyId ?? s.gameId ?? "colony";
}

/** The Ledger Rule's numbers, computed BEFORE any confirm tap. Where
 *  two currencies move (a Codices listing), both sides are spelled out:
 *  the item ledger (hold/cost/remainder of the goods) and the Ember
 *  ledger (hold/cost/remainder of the price). */
export interface MarketLedger {
  itemLabel: string;
  itemHold: number;
  itemCost: number;
  itemRemainder: number;
  embersHold: number;
  embersCost: number;
  embersRemainder: number;
}

export interface MarketOpResult {
  ok: boolean;
  error?: string;
  replay?: boolean;
  ledger?: MarketLedger;
  listing?: MarketListing;
  saleId?: string;
}

// ======================================================================
// THE SWEEP — expiries and the season turn move listings to returns.
// Runs inside every market transaction before the op itself, so no
// caller can ever act on a stale listing.
// ======================================================================

export function sweepMarketFile(file: MarketFile, currentSeasonId: string, now: number): { returned: number } {
  let returned = 0;
  const keep: MarketListing[] = [];
  for (const l of file.listings) {
    const expired = now >= l.expiresAt;
    const staleSeason = !!currentSeasonId && !!l.seasonId && l.seasonId !== currentSeasonId;
    if (expired || staleSeason) {
      // House-shelf listings (the one-time board population) have no
      // colony to return to — the goods simply leave the shelf instead
      // of piling up as unclaimable returns addressed to the Post.
      if (l.sellerColonyId === HOUSE_SELLER_ID) {
        returned += 1;
        continue;
      }
      file.returns.push({
        id: `ret-${l.id}`,
        toColonyId: l.sellerColonyId,
        kind: l.kind,
        payload: l.payload,
        priceEmbers: 0,
        reason: staleSeason ? "season" : "expiry",
        at: now,
      });
      returned += 1;
    } else {
      keep.push(l);
    }
  }
  file.listings = keep;
  return { returned };
}

// ======================================================================
// LIST — escrow the item out of the seller's inventory into the Post.
// ======================================================================

function rememberEvent(st: GameState, eventId: string): boolean {
  if (!eventId) return false;
  const seen = (st.marketEvents ??= []);
  if (seen.includes(eventId)) return true;
  seen.push(eventId);
  if (seen.length > 64) seen.splice(0, seen.length - 64);
  return false;
}

function validateList(st: GameState, req: ListRequest): MarketOpResult | null {
  const named = REFUSAL_MESSAGES[req.kind as string];
  if (named) return { ok: false, error: named };
  // Defense in depth: a soul artifact id can never be a listing, whatever
  // kind the caller claims — artifacts live in the soul record only.
  const soul = (st as unknown as { soul?: { artifacts?: { id: string }[] } }).soul;
  if (req.itemId && Array.isArray(soul?.artifacts) && soul.artifacts.some((a) => a.id === req.itemId)) {
    return { ok: false, error: REFUSAL_MESSAGES.artifact };
  }
  const def = tradableDef(req.kind);
  if (!def) return { ok: false, error: "That doesn't trade at the Post." };
  const price = Math.floor(req.priceEmbers ?? 0);
  if (!isFinite(price) || price < 1) return { ok: false, error: "Name a price of at least 1 Ember." };
  if (def.unique) {
    if (!req.itemId) return { ok: false, error: "Pick the piece first." };
    if (def.balance(st, req) < 1) return { ok: false, error: "You don't hold that piece." };
  } else {
    const amount = Math.floor(req.amount ?? 0);
    if (!isFinite(amount) || amount < 1) return { ok: false, error: "List at least 1." };
    if (amount > def.balance(st, req)) return { ok: false, error: "You don't hold that much." };
  }
  const guardError = def.guard(st, req);
  if (guardError) return { ok: false, error: guardError };
  return null;
}

export function previewList(st: GameState, req: ListRequest): MarketOpResult {
  const refusal = validateList(st, req);
  if (refusal) return refusal;
  const def = tradableDef(req.kind)!;
  const amount = def.unique ? 1 : Math.floor(req.amount ?? 0);
  const hold = def.balance(st, req);
  return {
    ok: true,
    ledger: {
      itemLabel: def.labelKey,
      itemHold: hold,
      itemCost: amount,
      itemRemainder: hold - amount,
      embersHold: st.resources.embers,
      embersCost: 0, // listing is free in v1 — no fee is charged
      embersRemainder: st.resources.embers,
    },
  };
}

function sanitizeEvent(eventId: string): string {
  return eventId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
}

function listItemImpl(
  st: GameState,
  file: MarketFile,
  req: ListRequest,
  eventId: string,
  now: number,
): MarketOpResult {
  if (rememberEvent(st, eventId)) return { ok: true, replay: true };
  // Crash-retry discipline: the listing id is derived from the event id,
  // so a retry after a lost save finds the listing that already landed
  // and re-escrows against it instead of doubling the shelf.
  const derivedId = eventId ? `mkt-${colonyIdOf(st)}-${sanitizeEvent(eventId)}` : null;
  if (derivedId) {
    const existing = file.listings.find((l) => l.id === derivedId);
    if (existing) {
      if (!validateList(st, req)) tradableDef(req.kind)!.escrow(st, req);
      return { ok: true, replay: true, listing: existing };
    }
  }
  const preview = previewList(st, req);
  if (!preview.ok) return preview;
  const mine = file.listings.filter((l) => l.sellerColonyId === colonyIdOf(st)).length;
  if (mine >= MARKET_CONFIG.maxOpenListingsPerSeller) {
    return { ok: false, error: `The Post holds at most ${MARKET_CONFIG.maxOpenListingsPerSeller} open listings per seller — pull one down first.` };
  }
  const def = tradableDef(req.kind)!;
  file.seq += 1;
  const id = derivedId ?? `mkt-${file.seq}-${colonyIdOf(st)}`;
  const payload = def.escrow(st, req);
  // A module carries its listing id while listed (modules.ts) — stamp it
  // now the id exists; grant clears it on the other side.
  if (payload.module) payload.module = { ...payload.module, listedId: id };
  const listing: MarketListing = {
    id,
    sellerColonyId: colonyIdOf(st),
    sellerName: st.playerName ?? "Commander",
    kind: def.kind,
    payload,
    priceEmbers: Math.floor(req.priceEmbers),
    listedAt: now,
    expiresAt: now + MARKET_CONFIG.expiryMs,
    seasonId: st.seasonId ?? "",
  };
  file.listings.push(listing);
  return { ok: true, ledger: preview.ledger, listing };
}

/** LIST — the public door (the impl above stays the crash-retry core).
 *  FIRSTS (Nov 9 2026): the first listing a colony ever POSTS pays
 *  its first — the market ladder counts trades CLOSED, never this.
 *  The caller persists the state with its market transaction. */
export function listItem(
  st: GameState,
  file: MarketFile,
  req: ListRequest,
  eventId: string,
  now: number,
): MarketOpResult {
  const res = listItemImpl(st, file, req, eventId, now);
  if (res.ok && !res.replay) noteFirst(st, "listing-posted", 1, now);
  return res;
}

// ======================================================================
// BUY — convert a listing into a delivery + proceeds (one transaction),
// then settle claims the delivery against the buyer's own state.
// ======================================================================

export function previewBuy(st: GameState, file: MarketFile, listingId: string): MarketOpResult {
  const listing = file.listings.find((l) => l.id === listingId);
  if (!listing) return { ok: false, error: "That listing is gone — sold or pulled down." };
  if (listing.sellerColonyId === colonyIdOf(st)) {
    return { ok: false, error: "That's your own listing — pull it down if you want it back." };
  }
  const def = tradableDef(listing.kind)!;
  const probe: ListRequest = { kind: listing.kind, sub: listing.payload.sub, itemId: undefined, priceEmbers: listing.priceEmbers };
  const heldNow = def.unique ? 0 : def.balance(st, probe);
  const itemAmount = def.unique ? 1 : Math.max(0, Math.floor(listing.payload.amount ?? 0));
  return {
    ok: true,
    listing,
    ledger: {
      itemLabel: def.labelKey,
      itemHold: heldNow,
      itemCost: -itemAmount, // a gain, spelled as negative cost
      itemRemainder: heldNow + itemAmount,
      embersHold: st.resources.embers,
      embersCost: listing.priceEmbers,
      embersRemainder: st.resources.embers - listing.priceEmbers,
    },
  };
}

export function buyListing(
  st: GameState,
  file: MarketFile,
  listingId: string,
  eventId: string,
  now: number,
): MarketOpResult {
  if (rememberEvent(st, eventId)) return { ok: true, replay: true };
  // Retry after a lost save: the sale already converted — the delivery
  // with this sale's deterministic id is the receipt. Never sell twice.
  const priorSaleId = `sale-${listingId}-${colonyIdOf(st)}`;
  if (file.deliveries.some((d) => d.id === priorSaleId)) {
    return { ok: true, replay: true, saleId: priorSaleId };
  }
  const preview = previewBuy(st, file, listingId);
  if (!preview.ok) return preview;
  const listing = preview.listing!;
  // Funds are judged HERE, before anything moves: insufficient Embers
  // refuses the whole sale — no debit, no delivery, no proceeds.
  if (st.resources.embers < listing.priceEmbers) {
    return { ok: false, error: `Not enough Embers — the price is ${listing.priceEmbers}, you hold ${st.resources.embers}.` };
  }
  file.listings = file.listings.filter((l) => l.id !== listing.id);
  const fee = Math.floor(listing.priceEmbers * MARKET_CONFIG.feeFraction);
  const sellerTake = listing.priceEmbers - fee;
  if (sellerTake > 0) {
    file.proceeds[listing.sellerColonyId] = (file.proceeds[listing.sellerColonyId] ?? 0) + sellerTake;
  }
  const saleId = `sale-${listing.id}-${colonyIdOf(st)}`;
  file.deliveries.push({
    id: saleId,
    toColonyId: colonyIdOf(st),
    kind: listing.kind,
    payload: listing.payload,
    priceEmbers: listing.priceEmbers,
    reason: "sale",
    at: now,
  });
  // MILESTONE (Nov 6 2026): a trade closed at the Post — counted here,
  // past both replay doors, exactly once per sale. The buyer's price
  // joins their traded volume (the seller's side lands at settle).
  noteMilestoneEvent(st, "marketTrades");
  noteMilestoneEvent(st, "marketVolumeEmbers", listing.priceEmbers);
  return { ok: true, ledger: preview.ledger, saleId };
}

// ======================================================================
// CANCEL — the seller pulls a listing down; the item goes to returns
// and settle hands it straight back.
// ======================================================================

export function cancelListing(
  st: GameState,
  file: MarketFile,
  listingId: string,
  eventId: string,
  now: number,
): MarketOpResult {
  if (rememberEvent(st, eventId)) return { ok: true, replay: true };
  // Retry after a lost save: the return for this listing already exists.
  if (file.returns.some((d) => d.id === `ret-${listingId}`)) return { ok: true, replay: true };
  const listing = file.listings.find((l) => l.id === listingId);
  if (!listing) return { ok: false, error: "That listing is already gone." };
  if (listing.sellerColonyId !== colonyIdOf(st)) {
    return { ok: false, error: "Only the seller can pull a listing down." };
  }
  file.listings = file.listings.filter((l) => l.id !== listing.id);
  file.returns.push({
    id: `ret-${listing.id}`,
    toColonyId: listing.sellerColonyId,
    kind: listing.kind,
    payload: listing.payload,
    priceEmbers: 0,
    reason: "cancel",
    at: now,
  });
  return { ok: true };
}

// ======================================================================
// SETTLE — claim everything the Post owes THIS colony: sale proceeds
// (Embers in), deliveries (debit + item, together or not at all), and
// returns (item back, never charged). Idempotent: every claimed id is
// recorded on the player's own state (marketSettled), so a replayed
// sweep is a no-op.
// ======================================================================

export interface SettleSummary {
  proceedsEmbers: number;
  delivered: string[];
  returned: string[];
  /** Deliveries left pending (debit uncoverable, or the rack is full). */
  pending: number;
}

export function settleMarket(st: GameState, file: MarketFile, now: number): SettleSummary {
  const colonyId = colonyIdOf(st);
  const settled = (st.marketSettled ??= []);
  const has = (id: string) => settled.includes(id);
  const mark = (id: string) => {
    settled.push(id);
    if (settled.length > 256) settled.splice(0, settled.length - 256);
  };
  const summary: SettleSummary = { proceedsEmbers: 0, delivered: [], returned: [], pending: 0 };

  const owed = file.proceeds[colonyId] ?? 0;
  if (owed > 0) {
    st.resources.embers += owed;
    summary.proceedsEmbers += owed;
    delete file.proceeds[colonyId];
    // MILESTONE (Nov 6 2026): the seller's side of the volume — sale
    // proceeds are an aggregated Ember figure (the file keeps no
    // per-sale count), so the seller's volume is exact here while
    // their sale COUNT is not stamped anywhere: named seam.
    noteMilestoneEvent(st, "marketVolumeEmbers", owed);
  }

  const claim = (d: MarketDelivery, isReturn: boolean): boolean => {
    if (has(d.id)) return true; // already claimed — drop the queue entry
    const def = tradableDef(d.kind);
    if (!def) return true; // a kind that no longer trades: drop, never wedge
    if (def.canGrant && !def.canGrant(st, d.payload)) return false; // rack full — stays pending
    if (!isReturn && d.priceEmbers > 0) {
      if (st.resources.embers < d.priceEmbers) return false; // stays pending
      st.resources.embers -= d.priceEmbers;
    }
    def.grant(st, d.payload, now);
    mark(d.id);
    (isReturn ? summary.returned : summary.delivered).push(d.id);
    return true;
  };

  file.deliveries = file.deliveries.filter((d) => {
    if (d.toColonyId !== colonyId) return true;
    const done = claim(d, false);
    if (!done) summary.pending += 1;
    return !done;
  });
  file.returns = file.returns.filter((d) => {
    if (d.toColonyId !== colonyId) return true;
    return !claim(d, true);
  });
  return summary;
}

// ======================================================================
// PUBLIC VIEW — what the browse page may see. Relic payloads ship with
// their hidden fields stripped (xp + readings never leave the Vault's
// own view discipline — relics.ts relicsPublicView).
// ======================================================================

export function publicPayload(payload: MarketPayload): MarketPayload {
  if (!payload.relic) return payload;
  const { xp: _xp, readings: _readings, hidden: _hidden, ...rest } = payload.relic;
  void _xp;
  void _readings;
  void _hidden;
  return { ...payload, relic: rest as RelicRecord };
}

export interface MarketView {
  listings: MarketListing[];
  myListings: MarketListing[];
  embers: number;
  pendingDeliveries: number;
  /** Reward Embers accrued and waiting to be claimed HERE (game/
   *  rewards.ts — the marketplace is the rewards program's counter). */
  unclaimedRewards: number;
  /** How many reward ACCRUALS are waiting inside that balance (the
   *  presence count — game/rewards.ts waitingRewardCount). */
  unclaimedRewardCount: number;
}

export function marketViewFor(st: GameState, file: MarketFile): MarketView {
  const colonyId = colonyIdOf(st);
  const pub = (l: MarketListing): MarketListing => ({ ...l, payload: publicPayload(l.payload) });
  return {
    listings: file.listings.filter((l) => l.sellerColonyId !== colonyId).map(pub),
    myListings: file.listings.filter((l) => l.sellerColonyId === colonyId).map(pub),
    embers: st.resources.embers,
    pendingDeliveries: file.deliveries.filter((d) => d.toColonyId === colonyId).length,
    unclaimedRewards: Math.max(0, Math.floor(st.unclaimedRewards ?? 0)),
    unclaimedRewardCount: waitingRewardCount(st),
  };
}
