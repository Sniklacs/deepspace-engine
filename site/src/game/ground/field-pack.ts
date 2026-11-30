// field-pack.ts — THE BACKPACK IS THE PLAYER'S HANDS (owner,
// Nov 26 2026). The hero-pack (hero-pack.ts) is the ground
// session's gun ledger: supplies on the back, one number, born
// and settled inside a session. This module is the pack OF
// RECORD — the carried inventory that persists on the colony:
//
//   • EVERYTHING LOADABLE applies to the pack: anything the
//     colony can hold (the flat resource family — the same list
//     crates carry, CRATE_RESOURCE_IDS) can ride in the pack.
//   • From the pack you can FEED anything (FEED SUPPLIES is the
//     owner's named verb: pack → turret depot, pack → buggy) and
//     USE anything where you stand (medpacks work straight from
//     the pack — the heal verbs themselves live in medpacks.ts;
//     this ledger only carries and debits).
//   • Modules ride in the pack as ITEM IDENTITIES (ModuleItem
//     ids — the items themselves live in state.modules; the pack
//     holds which ones are on your back, the field-placement
//     door equips from here).
//
// THE SNAPSHOT SEAM (for the saved-presets crew): a FieldPack is
// a plain JSON record. snapshotFieldPack() hands back a deep,
// detached copy; restoreFieldPack() sanitizes any raw value
// back into a valid pack. A backpack preset IS a snapshot of
// this record (supplies + goods + medpack counts + module ids)
// — snapshot it, name it, restore it through the load verbs so
// NEED / HAVE / SHORT is judged at the door, never minted.
//
// Pure and testable: no DOM, no server. Mutate-on-success, the
// house discipline — a refused verb moves nothing.

import { CRATE_RESOURCE_IDS } from "../crates";
import { useMedpack, useMedpackOnHero, type MedpackResult, type MedpackStrength } from "../medpacks";
import type { GameState } from "../types";
import { GUN_FEED_CAP, buggyFeedSupplies, type BuggyState } from "./vehicles";

/** A good the pack can carry: any flat ledger resource. Supplies
 *  ride as their own number (the gun's feed — hero-pack's truth),
 *  so the goods pockets hold the REST of the family. */
export type PackGoodId = (typeof CRATE_RESOURCE_IDS)[number];
export const PACK_GOOD_IDS: readonly PackGoodId[] = CRATE_RESOURCE_IDS.filter(
  (id) => id !== "supplies",
) as readonly PackGoodId[];

export interface FieldPack {
  /** Supplies on the hero's back — the gun's feed, the FEED
   *  SUPPLIES source. The ground session seeds its hero-pack
   *  ledger from this number. */
  supplies: number;
  /** Carried goods by ledger id (flat resources except supplies). */
  goods: Partial<Record<PackGoodId, number>>;
  /** Medpacks carried, by strength — usable where you stand. */
  medpacks: Record<MedpackStrength, number>;
  /** ModuleItem ids riding in the pack (identity references —
   *  the items live in the colony's module rack record). */
  modules: string[];
}

export function createFieldPack(): FieldPack {
  return { supplies: 0, goods: {}, medpacks: { standard: 0, strong: 0 }, modules: [] };
}

function cleanCount(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

/** Tolerantly read any raw value into a valid FieldPack — the
 *  get-or-create discipline (ensureCrates' shape): a corrupt
 *  entry is dropped, never resurrected, never fatal. */
export function sanitizeFieldPack(raw: unknown): FieldPack {
  const pack = createFieldPack();
  if (!raw || typeof raw !== "object") return pack;
  const r = raw as Record<string, unknown>;
  pack.supplies = cleanCount(r.supplies);
  if (r.goods && typeof r.goods === "object") {
    const g = r.goods as Record<string, unknown>;
    for (const id of PACK_GOOD_IDS) {
      const n = cleanCount(g[id]);
      if (n > 0) pack.goods[id] = n;
    }
  }
  if (r.medpacks && typeof r.medpacks === "object") {
    const m = r.medpacks as Record<string, unknown>;
    pack.medpacks.standard = cleanCount(m.standard);
    pack.medpacks.strong = cleanCount(m.strong);
  }
  if (Array.isArray(r.modules)) {
    const seen = new Set<string>();
    for (const id of r.modules) {
      if (typeof id === "string" && id.length > 0 && !seen.has(id)) {
        seen.add(id);
        pack.modules.push(id);
      }
    }
  }
  return pack;
}

/** Get-or-create the pack of record on any state-shaped holder. */
export function ensureFieldPack(holder: { fieldPack?: unknown }): FieldPack {
  const pack = sanitizeFieldPack(holder.fieldPack);
  holder.fieldPack = pack;
  return pack;
}

/** THE SNAPSHOT SEAM: a deep, detached, JSON-safe copy of the
 *  pack — what a saved backpack preset stores. */
export function snapshotFieldPack(pack: FieldPack): FieldPack {
  return sanitizeFieldPack(JSON.parse(JSON.stringify(pack)) as unknown);
}

/** Restore a snapshot (or any raw value) into a valid pack —
 *  the preset-apply door sanitizes through here, then loads
 *  through the ordinary load verbs against real stores. */
export function restoreFieldPack(raw: unknown): FieldPack {
  return sanitizeFieldPack(raw);
}

/** NEED / HAVE / SHORT — the Supply Law's ledger shape, one
 *  quote for every feed door. */
export interface FeedQuote {
  need: number;
  have: number;
  short: number;
}

export function feedQuote(need: number, have: number): FeedQuote {
  const n = Math.max(0, Math.floor(need));
  const h = Math.max(0, Math.floor(have));
  return { need: n, have: h, short: Math.max(0, n - h) };
}

/** The quote as one spoken line, in the player's words. */
export function feedQuoteLine(what: string, q: FeedQuote): string {
  return q.short > 0
    ? `${what} — NEED ${q.need} · HAVE ${q.have} · SHORT ${q.short}.`
    : `${what} — NEED ${q.need} · HAVE ${q.have}.`;
}

// ---- load / unload (colony stores ⇄ pack) -----------------------------------

/** The colony's flat resource ledger, structurally — the pack
 *  verbs move numbers between this and the pack, nothing else. */
export type ResourceLedger = Partial<Record<PackGoodId | "supplies", number>>;

function ledgerCount(stores: ResourceLedger, id: PackGoodId | "supplies"): number {
  return cleanCount(stores[id]);
}

/** Load supplies from colony stores onto the back. Returns what
 *  actually moved (never more than stores hold). */
export function packLoadSupplies(pack: FieldPack, stores: ResourceLedger, amount: number): number {
  const want = Math.max(0, Math.floor(amount));
  const moved = Math.min(want, ledgerCount(stores, "supplies"));
  if (moved <= 0) return 0;
  stores.supplies = ledgerCount(stores, "supplies") - moved;
  pack.supplies += moved;
  return moved;
}

/** Put carried supplies back into colony stores. */
export function packUnloadSupplies(pack: FieldPack, stores: ResourceLedger, amount: number): number {
  const want = Math.max(0, Math.floor(amount));
  const moved = Math.min(want, pack.supplies);
  if (moved <= 0) return 0;
  pack.supplies -= moved;
  stores.supplies = ledgerCount(stores, "supplies") + moved;
  return moved;
}

/** Load a carried good from colony stores. EVERYTHING LOADABLE:
 *  any id in the flat family loads; an unknown id refuses. */
export function packLoadGood(pack: FieldPack, stores: ResourceLedger, good: PackGoodId, amount: number): number {
  if (!(PACK_GOOD_IDS as readonly string[]).includes(good)) return 0;
  const want = Math.max(0, Math.floor(amount));
  const moved = Math.min(want, ledgerCount(stores, good));
  if (moved <= 0) return 0;
  stores[good] = ledgerCount(stores, good) - moved;
  pack.goods[good] = (pack.goods[good] ?? 0) + moved;
  return moved;
}

/** Put a carried good back into colony stores. */
export function packUnloadGood(pack: FieldPack, stores: ResourceLedger, good: PackGoodId, amount: number): number {
  if (!(PACK_GOOD_IDS as readonly string[]).includes(good)) return 0;
  const want = Math.max(0, Math.floor(amount));
  const moved = Math.min(want, pack.goods[good] ?? 0);
  if (moved <= 0) return 0;
  const left = (pack.goods[good] ?? 0) - moved;
  if (left > 0) pack.goods[good] = left;
  else delete pack.goods[good];
  stores[good] = ledgerCount(stores, good) + moved;
  return moved;
}

// ---- FEED (the owner's verb) -------------------------------------------------

/** Debit carried supplies for a feed. The feed doors (turret
 *  depot, buggy) quote first, then debit through here — a feed
 *  never takes more than the pack holds. */
export function packDebitSupplies(pack: FieldPack, amount: number): number {
  const want = Math.max(0, Math.floor(amount));
  const moved = Math.min(want, pack.supplies);
  pack.supplies -= moved;
  return moved;
}

/**
 * FEED SUPPLIES — PACK → BUGGY (owner, Nov 26 2026: "seed from
 * my backpack to the buggy so I can keep supplies on the buggy
 * for the gun"). Until today the buggy's feed could only be
 * topped AT HOME by the keeper — vehicles.ts' own header says
 * "afield she shoots what she carries." This is the afield
 * door: on foot, beside your own buggy, move pack supplies
 * into her feed, up to GUN_FEED_CAP. The quote states NEED
 * (the room aboard her) / HAVE (the pack) / SHORT. A destroyed
 * buggy refuses — a wreck eats nothing. Returns what moved.
 */
export function seedBuggyFromPack(
  pack: FieldPack,
  buggy: BuggyState,
  amount: number,
): { moved: number; quote: FeedQuote; error?: string } {
  if (buggy.destroyed) return { moved: 0, quote: feedQuote(0, pack.supplies), error: "She's a wreck — a wreck eats nothing." };
  const room = Math.max(0, GUN_FEED_CAP - buggyFeedSupplies(buggy));
  const want = Math.max(0, Math.floor(amount));
  const need = Math.min(want, room);
  const quote = feedQuote(need, pack.supplies);
  if (room < 1) return { moved: 0, quote, error: `Her feed is full — ${GUN_FEED_CAP} aboard.` };
  if (want <= 0) return { moved: 0, quote, error: "Name how many supplies to seed into the buggy." };
  const moved = packDebitSupplies(pack, need);
  if (moved <= 0) {
    return { moved: 0, quote, error: `FEED SUPPLIES — your pack is empty. ${feedQuoteLine("Buggy feed", quote)} Load the pack first.` };
  }
  buggy.feedSupplies = buggyFeedSupplies(buggy) + moved;
  return { moved, quote };
}

// ---- USE from the pack --------------------------------------------------------

/** Take a medpack out of the pack to use where you stand. The
 *  heal itself is medpacks.ts' verb — this only carries. False
 *  when the pack holds none of that strength. */
export function packTakeMedpack(pack: FieldPack, strength: MedpackStrength): boolean {
  if (pack.medpacks[strength] < 1) return false;
  pack.medpacks[strength] -= 1;
  return true;
}

/** Put a medpack into the pack (the load door for the colony's
 *  medpack stacks — the caller debits the colony stack). */
export function packStowMedpack(pack: FieldPack, strength: MedpackStrength, count = 1): void {
  pack.medpacks[strength] += Math.max(0, Math.floor(count));
}

/**
 * USE A MEDPACK FROM THE PACK, where you stand (owner, Nov 26
 * 2026: "use anything from my backpack"). The heal is judged by
 * the ONE medpack judge (medpacks.ts — wounded-standing only,
 * no resurrection, whole refuses): the carried pack is passed
 * through the colony stack for the duration of the call so the
 * judge spends from it, and a refusal refunds the pack whole —
 * the pack is debited only when the heal lands.
 */
export function usePackMedpack(
  st: GameState,
  pack: FieldPack,
  target: { cohortId?: string; heroId?: string },
  strength: MedpackStrength = "standard",
): MedpackResult {
  if (!packTakeMedpack(pack, strength)) {
    return { ok: false, error: `No ${strength} medpack in your pack — load one before you head out.` };
  }
  const key = strength === "strong" ? "medpacksStrong" : "medpacks";
  st[key] = (st[key] ?? 0) + 1;
  const res = target.heroId
    ? useMedpackOnHero(st, target.heroId, strength)
    : useMedpack(st, target.cohortId, strength);
  if (!res.ok) {
    // The judge refused (and so spent nothing): the pack keeps its medpack.
    st[key] = (st[key] ?? 0) - 1;
    packStowMedpack(pack, strength);
  }
  return res;
}

// ---- modules ride in the pack --------------------------------------------------

/** Stow a module item in the pack by identity. False if it
 *  already rides there. */
export function packStowModule(pack: FieldPack, moduleId: string): boolean {
  if (!moduleId || pack.modules.includes(moduleId)) return false;
  pack.modules.push(moduleId);
  return true;
}

/** Draw a module out of the pack (the field-placement door
 *  equips what this returns). False if it doesn't ride there. */
export function packDrawModule(pack: FieldPack, moduleId: string): boolean {
  const i = pack.modules.indexOf(moduleId);
  if (i < 0) return false;
  pack.modules.splice(i, 1);
  return true;
}

export function packCarriesModule(pack: FieldPack, moduleId: string): boolean {
  return pack.modules.includes(moduleId);
}
