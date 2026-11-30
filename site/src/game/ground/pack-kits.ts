// ============================================================================
// BACKPACK PRESETS — pack kits (owner, Nov 26 2026: "And bunkers.
// And backpack." — LOADOUTS AND RACKS ARE SAVED presets, the family
// extends to the pack: what the hero carries, saved under a name and
// loaded back in one tap).
//
// THE SHAPE (the preset family's law, written once in
// vehicle-loadouts.ts and mirrored across squad-presets.ts and
// war/bunker-presets.ts): a named entry in an ACCOUNT book; a PAPER
// payload — here a snapshot of the pack of record (field-pack.ts'
// snapshotFieldPack: supplies + goods + medpack counts + module
// ids) — never minted goods; an apply pre-flighted WHOLE against
// what the player holds, refusing with NEED / HAVE / SHORT and
// nothing moved; one discipline (PRESET_NAME_MAX / PRESET_CAP
// imported from vehicle-loadouts.ts, rename, sanitizer).
//
// THE APPLY IS A WHOLE SWAP, judged like the vehicle presets: the
// standing pack comes back into colony stores, then the kit's
// contents load through the ORDINARY load verbs (packLoadSupplies /
// packLoadGood / the medpack stow) against real stores — the seam
// field-pack.ts names ("restore it through the load verbs so
// NEED / HAVE / SHORT is judged at the door, never minted"). The
// pre-flight counts stores + what the standing pack gives back, so
// a kit never refuses over goods already on the hero's back.
//
// MODULES ARE IDENTITIES, not paper: a kit records module ids (the
// items live in state.modules). Apply pre-flights each one — it
// must still be the colony's, unworn, unlisted, and either on the
// racks or already riding in the pack; a module that fails any of
// that refuses the WHOLE swap in plain words (nothing moves). On
// the swap, pack modules return to the racks and the kit's modules
// ride (location "field"), the same moves the stow/draw doors make.
//
// THE BOOK'S HOME: the account record (state.packKits), beside
// state.fieldPack — never in the ground session (the session's
// hero-pack is a ledger view, not a home for a book).
// ============================================================================

import type { GameState } from "../types";
import { PRESET_CAP, PRESET_NAME_MAX, type LedgerLine } from "../vehicle-loadouts";
import {
  PACK_GOOD_IDS,
  ensureFieldPack,
  packLoadGood,
  packLoadSupplies,
  packStowMedpack,
  packStowModule,
  packTakeMedpack,
  packUnloadGood,
  packUnloadSupplies,
  restoreFieldPack,
  snapshotFieldPack,
  type FieldPack,
  type PackGoodId,
} from "./field-pack";

/** One saved pack kit: a named snapshot of the pack of record. */
export interface PackKit {
  pack: FieldPack;
}

export interface PackKitBook {
  presets: Record<string, PackKit>;
}

export type PackKitResult =
  | { ok: true; note?: string }
  | { ok: false; error: string; ledger?: LedgerLine[] };

/** Ledger labels for the flat family + the medpack stacks — the
 *  game's own names where the family has them (gas reads "Fuel",
 *  as the rack widening ruled). */
const RESOURCE_LABELS: Record<string, string> = {
  supplies: "Supplies",
  embers: "Embers",
  chipsets: "Chipsets",
  hazmat: "Hazmat",
  shots: "Shots",
  alloys: "Alloys",
  medkit: "Medkit",
  mechkit: "Mech kit",
  armorkit: "Armor kit",
  skmech: "Sk-mech",
  gas: "Fuel",
  battery: "Battery",
  plasma: "Plasma",
  warplate: "Warplate",
  medpacks: "Medpacks",
  medpacksStrong: "Strong medpacks",
};

// ---- the book: get-or-create, sanitized --------------------------------------

/** Normalize any stored value into a well-formed book (migration-
 *  safe: over-long names dropped, the book trimmed to its cap,
 *  each kit's snapshot run through the pack's own sanitizer —
 *  the family sanitizer's discipline). Pure. */
export function sanitizePackKitBook(raw: unknown): PackKitBook {
  const book: PackKitBook = { presets: {} };
  if (!raw || typeof raw !== "object") return book;
  const rec = (raw as { presets?: unknown }).presets;
  if (!rec || typeof rec !== "object" || Array.isArray(rec)) return book;
  for (const [name, payload] of Object.entries(rec as Record<string, unknown>)) {
    if (Object.keys(book.presets).length >= PRESET_CAP) break;
    const clean = name.trim();
    if (!clean || clean.length > PRESET_NAME_MAX) continue;
    if (!payload || typeof payload !== "object") continue;
    book.presets[clean] = { pack: restoreFieldPack((payload as { pack?: unknown }).pack) };
  }
  return book;
}

type KitHolder = { packKits?: PackKitBook };

/** The account's pack kit book — get-or-create, sanitized (the
 *  ensureBunkerPresets posture, on the account record). */
export function ensurePackKits(state: GameState): PackKitBook {
  const holder = state as unknown as KitHolder;
  holder.packKits = sanitizePackKitBook(holder.packKits);
  return holder.packKits;
}

// ---- save / delete / rename ----------------------------------------------------

/** SAVE A PACK KIT: snapshot the standing pack of record under a
 *  name (snapshotFieldPack — the seam field-pack.ts built for
 *  this). The goods themselves never enter the book; the paper is
 *  counts + module ids. */
export function savePackKit(state: GameState, name: string): PackKitResult {
  const clean = name.trim();
  if (!clean) return { ok: false, error: "Name the kit first." };
  if (clean.length > PRESET_NAME_MAX) {
    return { ok: false, error: `Preset names run to ${PRESET_NAME_MAX} characters.` };
  }
  const book = ensurePackKits(state);
  if (!book.presets[clean] && Object.keys(book.presets).length >= PRESET_CAP) {
    return { ok: false, error: `The book holds ${PRESET_CAP} presets — strike one to save another.` };
  }
  book.presets[clean] = { pack: snapshotFieldPack(ensureFieldPack(state)) };
  return { ok: true, note: `Kit “${clean}” saved — the pack as it stands.` };
}

export function deletePackKit(state: GameState, name: string): PackKitResult {
  const book = ensurePackKits(state);
  const clean = name.trim();
  if (!book.presets[clean]) return { ok: false, error: `No kit named “${clean}”.` };
  delete book.presets[clean];
  return { ok: true, note: `Kit “${clean}” struck.` };
}

export function renamePackKit(state: GameState, name: string, to: string): PackKitResult {
  const book = ensurePackKits(state);
  const from = name.trim();
  const dest = to.trim();
  if (!book.presets[from]) return { ok: false, error: `No kit named “${from}”.` };
  if (!dest) return { ok: false, error: "Name the kit first." };
  if (dest.length > PRESET_NAME_MAX) {
    return { ok: false, error: `Preset names run to ${PRESET_NAME_MAX} characters.` };
  }
  if (dest === from) return { ok: true, note: "Standing name kept." };
  if (book.presets[dest]) return { ok: false, error: `A kit named “${dest}” already stands.` };
  // Rebuild in place so the book's order stands (the vehicle law).
  const next: Record<string, PackKit> = {};
  for (const [k, v] of Object.entries(book.presets)) next[k === from ? dest : k] = v;
  book.presets = next;
  return { ok: true, note: `Kit “${from}” is “${dest}” now.` };
}

// ---- apply ----------------------------------------------------------------------

/** APPLY A PACK KIT: the standing pack returns to stores whole,
 *  then the kit loads through the ordinary load verbs. Pre-flighted
 *  whole, all before anything moves: every count line (NEED = the
 *  kit's count, HAVE = colony stores + what the standing pack gives
 *  back) and every module on the paper (still the colony's, unworn,
 *  unlisted, on the racks or already riding). Any refusal = nothing
 *  moves. `now` stamps the module location moves, as the stow/draw
 *  doors stamp theirs. */
export function applyPackKit(state: GameState, name: string, now: number): PackKitResult {
  const book = ensurePackKits(state);
  const clean = name.trim();
  const kit = book.presets[clean];
  if (!kit) return { ok: false, error: `No kit named “${clean}”.` };
  const target = restoreFieldPack(kit.pack);
  const pack = ensureFieldPack(state);
  const stores = state.resources as unknown as Record<string, number>;
  const held = (id: string) => Math.max(0, Math.floor(stores[id] ?? 0));
  // The medpack stacks are their own state fields, NOT resources —
  // they are read and settled directly, as fieldPackFn reads them.
  const stackHeld = (key: "medpacks" | "medpacksStrong") =>
    Math.max(0, Math.floor(state[key] ?? 0));

  // Module pre-flight — identities are judged by name, in words.
  const items = state.modules ?? [];
  for (const id of target.modules) {
    const item = items.find((i) => i.id === id);
    if (!item) {
      return { ok: false, error: `Kit “${clean}” names a module the colony no longer holds — strike the kit or re-save it.` };
    }
    if (item.equippedBy) {
      return { ok: false, error: `${item.name} is worn — take it off before the kit can load it into the pack.` };
    }
    if (item.listedId) {
      return { ok: false, error: `${item.name} is listed on the market — delist it before the kit can load it.` };
    }
    if (item.location !== "cradle" && item.location !== "field") {
      return { ok: false, error: `${item.name} is in transit — the kit loads when it stands on the racks.` };
    }
  }

  // Count pre-flight — NEED / HAVE / SHORT over stores + give-back.
  const ledger: LedgerLine[] = [];
  const line = (id: string, need: number, have: number) => {
    if (need > have) ledger.push({ label: RESOURCE_LABELS[id] ?? id, need, have, short: need - have });
  };
  line("supplies", target.supplies, held("supplies") + pack.supplies);
  for (const id of PACK_GOOD_IDS) {
    line(id, target.goods[id] ?? 0, held(id) + (pack.goods[id] ?? 0));
  }
  line("medpacks", target.medpacks.standard, stackHeld("medpacks") + pack.medpacks.standard);
  line("medpacksStrong", target.medpacks.strong, stackHeld("medpacksStrong") + pack.medpacks.strong);
  if (ledger.length > 0) {
    return {
      ok: false,
      error: `The colony can't fill kit “${clean}” — nothing moved.`,
      ledger,
    };
  }

  // The swap. 1) The standing pack returns to stores whole —
  // modules to the racks, counts to the ledger.
  for (const id of [...pack.modules]) {
    const item = items.find((i) => i.id === id);
    if (item && item.location === "field") {
      item.location = "cradle";
      item.locationSince = now;
    }
  }
  pack.modules = [];
  packUnloadSupplies(pack, state.resources, pack.supplies);
  for (const id of PACK_GOOD_IDS) {
    const n = pack.goods[id] ?? 0;
    if (n > 0) packUnloadGood(pack, state.resources, id as PackGoodId, n);
  }
  for (const strength of ["standard", "strong"] as const) {
    const key = strength === "strong" ? "medpacksStrong" : "medpacks";
    let moved = 0;
    while (packTakeMedpack(pack, strength)) moved++;
    if (moved > 0) state[key] = stackHeld(key) + moved;
  }

  // 2) The kit loads through the ordinary doors — pre-flight
  // proved every count, so each verb moves its full amount.
  packLoadSupplies(pack, state.resources, target.supplies);
  for (const id of PACK_GOOD_IDS) {
    const n = target.goods[id] ?? 0;
    if (n > 0) packLoadGood(pack, state.resources, id as PackGoodId, n);
  }
  for (const strength of ["standard", "strong"] as const) {
    const key = strength === "strong" ? "medpacksStrong" : "medpacks";
    const n = target.medpacks[strength];
    if (n > 0) {
      state[key] = stackHeld(key) - n;
      packStowMedpack(pack, strength, n);
    }
  }
  for (const id of target.modules) {
    const item = items.find((i) => i.id === id);
    if (item && packStowModule(pack, id)) {
      item.location = "field";
      item.locationSince = now;
    }
  }
  return { ok: true, note: `Kit “${clean}” loaded — the pack stands as the paper says.` };
}

// ---- the change door (the family's one dispatch, dry-runnable) ------------------

export type PackKitChange =
  | { type: "save-kit"; name: string }
  | { type: "apply-kit"; name: string }
  | { type: "delete-kit"; name: string }
  | { type: "rename-kit"; name: string; to: string };

/** One change door for the whole kit family — the API routes here,
 *  and a client dry-run can judge an apply against a clone through
 *  the same code (the preset family's dry-run law). */
export function applyPackKitChange(state: GameState, change: PackKitChange, now: number): PackKitResult {
  switch (change.type) {
    case "save-kit":
      return savePackKit(state, change.name);
    case "apply-kit":
      return applyPackKit(state, change.name, now);
    case "delete-kit":
      return deletePackKit(state, change.name);
    case "rename-kit":
      return renamePackKit(state, change.name, change.to);
  }
}
