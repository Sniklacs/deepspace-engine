// ============================================================================
// BUNKER PRESETS — a bunker's turret setup, saved (owner, Nov 26 2026:
// "And bunkers." — the preset family extends to bunkers: the mounts a
// bunker carries, saved as one pickable paper setup and offered where
// a bunker stands empty).
//
// THE SHAPE (the preset family's law, written once in
// vehicle-loadouts.ts and mirrored here): a named entry in an ACCOUNT
// book; a PAPER payload — an ORDERED list of turret kinds (mount
// order feeds the feed-plan alignment, beachheads.ts) — never the
// physical guns; an apply pre-flighted WHOLE against the target
// bunker and the holder's stores, refusing with NEED / HAVE / SHORT
// and nothing moved; one discipline (PRESET_NAME_MAX / PRESET_CAP
// imported from vehicle-loadouts.ts, rename, sanitizer).
//
// THE BOOK'S HOME — NOT the beachhead. state.beachheads is contested
// war state: a bunker and its kit PASS TO THE TAKER at conversion, so
// a book stored there would change hands with the ground. The book
// lives on the account record (state.bunkerPresets), beside
// state.squadPresets, on the ensure/sanitize pattern.
//
// THE SWAP, judged whole in this file (the dismantle split): the
// standing guns come down as PACKS — the credit itself lives in the
// API handler (the turret-pack model's standing home), so apply
// returns the dismantled kinds as `packsBack` and the handler
// credits them, exactly as dismantleEmplacedTurret returns its one
// kind. The new set is built fresh at the SUMMED emplace cost from
// home stores — a preset never conjures a gun. And a wreck never
// enters the paper in either direction: a wreck standing on the
// target refuses the swap outright (CLEAR WRECK is its own door — a
// ruin leaves on its own order, never as a swap's side effect), and
// a saved setup records kinds only, so a stamped gun stands at full
// hull, paid in full.
//
// SAVE carries no holder gate: the emplaced list is satellite-visible
// by design (beachheads.ts §4 — the plan is legible from orbit), so
// the paper may be taken from any bunker the front shows. APPLY is
// workbench work and keeps the workbench's gate (holdsForWork).
// ============================================================================

import type { GameState } from "../types";
import {
  BEACHHEAD_CONFIG,
  SIZE_RANK,
  TURRETS,
  bunkerDefenses,
  bunkerSize,
  holdsForWork,
  isTurretKind,
  kitWrecked,
  type Beachhead,
  type ControllerRef,
  type TurretKind,
  type TurretStores,
} from "./beachheads";
import { PRESET_CAP, PRESET_NAME_MAX, type LedgerLine } from "../vehicle-loadouts";

/** One saved bunker setup: the mounts it fills, in mount order. */
export interface BunkerPreset {
  kinds: TurretKind[];
}

export interface BunkerPresetBook {
  presets: Record<string, BunkerPreset>;
}

export type BunkerPresetResult =
  | { ok: true; note?: string; packsBack?: TurretKind[] }
  | { ok: false; error: string; ledger?: LedgerLine[] };

const MOUNT_MAX = Math.max(...Object.values(BEACHHEAD_CONFIG.mountsBySize));

// ---- the book: get-or-create, sanitized --------------------------------------

function cleanKinds(raw: unknown): TurretKind[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((k): k is TurretKind => typeof k === "string" && isTurretKind(k))
    .slice(0, MOUNT_MAX);
}

/** Normalize any stored value into a well-formed book (migration-
 *  safe: over-long names dropped, the book trimmed to its cap,
 *  unknown kinds shed — the family sanitizer's discipline). Pure. */
export function sanitizeBunkerPresetBook(raw: unknown): BunkerPresetBook {
  const book: BunkerPresetBook = { presets: {} };
  if (!raw || typeof raw !== "object") return book;
  const rec = (raw as { presets?: unknown }).presets;
  if (!rec || typeof rec !== "object" || Array.isArray(rec)) return book;
  for (const [name, payload] of Object.entries(rec as Record<string, unknown>)) {
    if (Object.keys(book.presets).length >= PRESET_CAP) break;
    const clean = name.trim();
    if (!clean || clean.length > PRESET_NAME_MAX) continue;
    if (!payload || typeof payload !== "object") continue;
    book.presets[clean] = { kinds: cleanKinds((payload as { kinds?: unknown }).kinds) };
  }
  return book;
}

type PresetHolder = { bunkerPresets?: BunkerPresetBook };

/** The account's bunker preset book — get-or-create, sanitized (the
 *  ensureVehicleFits posture, on the account record). */
export function ensureBunkerPresets(state: GameState): BunkerPresetBook {
  const holder = state as unknown as PresetHolder;
  holder.bunkerPresets = sanitizeBunkerPresetBook(holder.bunkerPresets);
  return holder.bunkerPresets;
}

// ---- save / delete / rename ----------------------------------------------------

/** SAVE A BUNKER PRESET: snapshot one bunker's standing setup — its
 *  emplaced kinds in mount order — under a name. The guns themselves
 *  never enter the book (the instance law); a wreck's kind is paper
 *  like any other, and stamping it later builds a fresh gun. */
export function saveBunkerPreset(
  state: GameState,
  bh: Beachhead,
  bunkerId: string,
  name: string,
): BunkerPresetResult {
  const clean = name.trim();
  if (!clean) return { ok: false, error: "Name the preset first." };
  if (clean.length > PRESET_NAME_MAX) {
    return { ok: false, error: `Preset names run to ${PRESET_NAME_MAX} characters.` };
  }
  const b = bh.bunkers.find((x) => x.id === bunkerId);
  if (!b) return { ok: false, error: "No such bunker on this beachhead." };
  const kinds: TurretKind[] = [];
  for (const kit of bunkerDefenses(b)) {
    if (!isTurretKind(kit.kind)) {
      return { ok: false, error: `That bunker carries a gun the array doesn't know (${kit.kind}) — its setup can't be saved as paper.` };
    }
    kinds.push(kit.kind);
  }
  const presets = ensureBunkerPresets(state);
  if (!presets.presets[clean] && Object.keys(presets.presets).length >= PRESET_CAP) {
    return { ok: false, error: `The book holds ${PRESET_CAP} presets — strike one to save another.` };
  }
  presets.presets[clean] = { kinds };
  return { ok: true, note: `Preset “${clean}” saved — ${kinds.length} gun${kinds.length === 1 ? "" : "s"} on the paper.` };
}

export function deleteBunkerPreset(state: GameState, name: string): BunkerPresetResult {
  const presets = ensureBunkerPresets(state);
  const clean = name.trim();
  if (!presets.presets[clean]) return { ok: false, error: `No preset named “${clean}”.` };
  delete presets.presets[clean];
  return { ok: true, note: `Preset “${clean}” struck.` };
}

export function renameBunkerPreset(state: GameState, name: string, to: string): BunkerPresetResult {
  const presets = ensureBunkerPresets(state);
  const from = name.trim();
  const dest = to.trim();
  if (!presets.presets[from]) return { ok: false, error: `No preset named “${from}”.` };
  if (!dest) return { ok: false, error: "Name the preset first." };
  if (dest.length > PRESET_NAME_MAX) {
    return { ok: false, error: `Preset names run to ${PRESET_NAME_MAX} characters.` };
  }
  if (dest === from) return { ok: true, note: "Standing name kept." };
  if (presets.presets[dest]) return { ok: false, error: `A preset named “${dest}” already stands.` };
  // Rebuild in place so the book's order stands (the vehicle law).
  const next: Record<string, BunkerPreset> = {};
  for (const [k, v] of Object.entries(presets.presets)) next[k === from ? dest : k] = v;
  presets.presets = next;
  return { ok: true, note: `Preset “${from}” is “${dest}” now.` };
}

// ---- apply ----------------------------------------------------------------------

const RESOURCE_LABELS: Record<keyof TurretStores, string> = {
  supplies: "Supplies",
  warplate: "Warplate",
  plasma: "Plasma",
};
const RESOURCE_KINDS = Object.keys(RESOURCE_LABELS) as (keyof TurretStores)[];

/** APPLY A BUNKER PRESET onto a held bunker, whole or not at all.
 *  Pre-flight, all before anything moves: the holder gate, the
 *  wreck bar, every kind's size gate, the mount cap, and the summed
 *  build cost against home stores (NEED / HAVE / SHORT). On success
 *  the stores are debited, the bunker's mounts carry the preset's
 *  set at full hull, and the dismantled kinds come back as
 *  `packsBack` for the caller to credit (the dismantle split). */
export function applyBunkerPreset(
  state: GameState,
  bh: Beachhead,
  bunkerId: string,
  actor: ControllerRef,
  name: string,
  stores: TurretStores,
): BunkerPresetResult {
  const presets = ensureBunkerPresets(state);
  const clean = name.trim();
  const preset = presets.presets[clean];
  if (!preset) return { ok: false, error: `No preset named “${clean}”.` };
  const b = bh.bunkers.find((x) => x.id === bunkerId);
  if (!b) return { ok: false, error: "No such bunker on this beachhead." };
  if (!holdsForWork(b, actor)) {
    return { ok: false, error: "Only the bunker's holder can rebuild its defenses." };
  }
  const standing = bunkerDefenses(b);
  const wreck = standing.find((k) => kitWrecked(k));
  if (wreck) {
    return {
      ok: false,
      error: `The ${wreck.name} on ${b.id} is a wreck — clear the wreck first; a ruin leaves on its own order, never as a swap's side effect.`,
    };
  }
  for (const kit of standing) {
    if (!isTurretKind(kit.kind)) {
      return { ok: false, error: `That bunker carries a gun the array doesn't know (${kit.kind}) — it can't come down as a pack, so the swap can't start.` };
    }
  }
  const size = bunkerSize(b);
  for (const kind of preset.kinds) {
    const spec = TURRETS[kind];
    if (spec.minSize && SIZE_RANK[size] < SIZE_RANK[spec.minSize]) {
      return { ok: false, error: `The ${spec.name} needs a ${spec.minSize} or fortress mount — this ${size} has none.` };
    }
  }
  const max = BEACHHEAD_CONFIG.mountsBySize[size];
  if (preset.kinds.length > max) {
    return {
      ok: false,
      error: `Preset “${clean}” carries ${preset.kinds.length} guns — a ${size} bunker's mounts hold ${max}.`,
    };
  }
  const summed: TurretStores = { supplies: 0, warplate: 0, plasma: 0 };
  for (const kind of preset.kinds) {
    const build = TURRETS[kind].build;
    for (const r of RESOURCE_KINDS) summed[r] += build[r];
  }
  const ledger: LedgerLine[] = RESOURCE_KINDS
    .filter((r) => summed[r] > 0)
    .map((r) => ({
      label: RESOURCE_LABELS[r],
      need: Math.ceil(summed[r]),
      have: Math.floor(stores[r]),
      short: Math.max(0, Math.ceil(summed[r] - stores[r])),
    }));
  const shorts = ledger.filter((l) => l.short > 0);
  if (shorts.length > 0) {
    const prose = shorts
      .map((l) => `${l.short} ${l.label.toLowerCase()}`)
      .join(" + ");
    return { ok: false, error: `Preset “${clean}” build — short ${prose}.`, ledger };
  }

  // Land it: the standing guns come down whole (their kinds ride
  // back as packsBack), the stores are debited the summed cost, and
  // the preset's set stands in mount order at full hull.
  const packsBack = standing.map((k) => k.kind as TurretKind);
  for (const r of RESOURCE_KINDS) stores[r] -= summed[r];
  b.emplaced = preset.kinds.map((kind) => ({ kind, name: TURRETS[kind].name }));
  return {
    ok: true,
    packsBack,
    note:
      `Preset “${clean}” stamped on ${b.id} — ${preset.kinds.length} gun${preset.kinds.length === 1 ? "" : "s"} up` +
      (packsBack.length > 0
        ? `, ${packsBack.length} packed back into inventory.`
        : "."),
  };
}

// ---- the one change door ---------------------------------------------------------

export type BunkerPresetChange =
  | { type: "save-preset"; bunkerId: string; name: string }
  | { type: "apply-preset"; bunkerId: string; name: string }
  | { type: "delete-preset"; name: string }
  | { type: "rename-preset"; name: string; to: string };

/** The family's one door for the bunker book (applyVehicleFit's
 *  posture): only an apply moves a bunker, and its `packsBack` is
 *  the caller's to credit — the pack credit lives in the handler. */
export function applyBunkerPresetChange(
  state: GameState,
  bh: Beachhead,
  actor: ControllerRef,
  change: BunkerPresetChange,
  stores: TurretStores,
): BunkerPresetResult {
  switch (change.type) {
    case "save-preset": return saveBunkerPreset(state, bh, change.bunkerId, change.name);
    case "apply-preset": return applyBunkerPreset(state, bh, change.bunkerId, actor, change.name, stores);
    case "delete-preset": return deleteBunkerPreset(state, change.name);
    case "rename-preset": return renameBunkerPreset(state, change.name, change.to);
  }
}
