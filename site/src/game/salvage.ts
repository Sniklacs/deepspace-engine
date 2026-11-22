// ============================================================================
// SALVAGE — the wreck law (owner, Nov 21 2026 — his shape, verbatim):
//
//   · A ship shot down with her pilot killed is SCUTTLED — she stays
//     in the world where she fell as a wreck. A ship whose pilot
//     survives is not a wreck (the standing escape/death rules rule).
//   · ANYBODY can salvage ANYBODY's wreck — find a wreck, it's fair
//     game — IF their ship carries a fitted SALVAGE MODULE (the tool
//     seat's module, game/ship-tool-seam.ts). No module, no salvage:
//     the door stands and says so, with a road to the loadout.
//   · FATES, per item, fitted gear AND cargo alike (the Nov 21 loot
//     law: ALL fittings are lootable): 40% destroyed / 40% REMNANT /
//     20% whole. A REMNANT works at clean HALF strength by kind —
//     a weapon loses half its RATE OF FIRE (damage untouched),
//     armor protects at half, a modifier line bends at half. Repair
//     is the production line's business (a later wave), not this one.
//   · CHORUS wrecks are the richest salvage in the world: their gear
//     drops INTACT more often (the fate shift below, a pencil).
//   · GROUND SALVAGE: fallen troops' gear lies where it fell. A ship
//     flying the field LOW with a salvage module fitted works it;
//     the HOLD is the limit. NO CLOAKING ON THE GROUND — the ground
//     vulture is visible; no cloak benefit is wired here, ever.
//   · PERSISTENCE: a battlefield keeps its dead and a space wreck
//     keeps her gear for 48 HOURS, then the field clears (server
//     UTC, lazy settle — the wormhole's clock shape). After the
//     clear, the gear is gone: no ghost salvage.
//   · RELICS / ARTIFACTS are NEVER in a fate roll: their standing
//     law (destroyed when their bearer falls to the Chorus, never
//     captured, never sold) stands untouched — no manifest source
//     in this module can carry one (ship fits, racks, holds and
//     squad gear hold none), and the builders below refuse the
//     kinds outright.
//
// This module is the pure half: the records, the fate judge, the
// manifest builders, the work verbs, the hold and the locker. The
// world file lives in wreck-ledger.ts (store.ts persists it); the
// doors in api.ts; the faces in GroundView + the loadout window.
// ============================================================================

import { armorKindDef, type ArmorKind } from "./armor";
import { shieldGeneratorDef } from "./shields";
import { raceHoldCapacity } from "./race-hulls";
import { turretPackSpec, turretPackStateOf, type TurretPackState } from "./turret-packs";
import { grantModifierPart, halfBend, modifierDef, remnantIntervalS, type ModifierState } from "./modifiers";
import { ensureCrates, type Crate, type CrateContentsEntry } from "./crates";
import type { ShipFrame } from "./ship-positions";
import type { ShipToolKind } from "./ship-tool-seam";
import type { ShipClass } from "./worldmap";

// ---- the clock + the reaches (owner's numbers; the rest are pencils) --------

/** A wreck / a battlefield's dead persist this long, then clear. */
export const SALVAGE_LIFE_MS = 48 * 3600_000;
/** Working reach in space (PENCIL — the mining range's number). */
export const SALVAGE_RANGE_M = 120;
/** Ground salvage ceiling: at or under this altitude the ship is
 *  "flying the field low" (PENCIL — the autopilot cruise altitude). */
export const GROUND_SALVAGE_MAX_ALT_M = 60;
/** Working reach over a ground field (PENCIL — the space reach). */
export const GROUND_SALVAGE_RANGE_M = 120;

// ---- the fates (owner's split, ruled Nov 21 2026) ------------------------------

/** The ruled fate split: 40 destroyed / 40 remnant / 20 whole. */
export const FATE_STANDARD = { destroyed: 0.4, remnant: 0.4, whole: 0.2 } as const;
/** CHORUS PENCIL: her gear drops intact more often — the whole
 *  share doubles, taken off the destroyed share first. */
export const FATE_CHORUS = { destroyed: 0.25, remnant: 0.35, whole: 0.4 } as const;

export type ItemFate = "destroyed" | "remnant" | "whole";

/** One fate roll. `r` is a uniform 0..1 draw (the builders seed it
 *  deterministically per wreck + item, so a manifest is stable). */
export function fateOf(r: number, chorus: boolean): ItemFate {
  const t = chorus ? FATE_CHORUS : FATE_STANDARD;
  if (r < t.destroyed) return "destroyed";
  if (r < t.destroyed + t.remnant) return "remnant";
  return "whole";
}

// ---- deterministic rng (a manifest must be the same on every read) -----------

/** FNV-1a over the seed key, full 32-bit (hash01's family). */
export function salvageSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32 — small, deterministic, good enough for fate dice. */
export function salvageRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- items ---------------------------------------------------------------------

/** What a piece of salvage IS. "gun" = a turret-kind weapon (fitted
 *  or a rack pack — the same kind of thing in this economy);
 *  "armor" = a plating piece carrying a tier; "modifier" = a part's
 *  lines; "resource" = a counted stack; "crate" = a sealed crate
 *  (contents ride inside, unseen until opened — the crate law);
 *  "tool" = a tool-seat module instance. Relics have NO kind here —
 *  by construction they can never enter a manifest. */
export type SalvageItemKind = "gun" | "armor" | "modifier" | "resource" | "crate" | "tool" | "shield";

export interface SalvageItem {
  /** Stable instance id — identity survives wreck → hold → locker →
   *  fitted (the fit record names it while it rides a machine). */
  id: string;
  kind: SalvageItemKind;
  /** gun: the turret kind. tool: the ShipToolKind. resource: the
   *  resource key. armor: "plating". modifier/crate: "" (their
   *  payload fields carry the truth). */
  ref: string;
  /** armor only: the plating tier this piece carries. shield only:
   *  the generator tier it carries (shields.ts saneShieldTier). */
  tier?: number;
  /** armor only: the plating KIND — carried ONLY by pieces the
   *  production line made (wave 3, decision D4): a produced piece
   *  knows its kind. A SALVAGED piece names no kind and wears plate
   *  (wave-2 pencil 9 stands untouched for salvage). */
  armorKind?: ArmorKind;
  /** Counted stacks (resources); 1 for instances. */
  qty: number;
  /** modifier only: the part's catalogue lines. */
  lines?: string[];
  /** crate only: the sealed contents. */
  contents?: CrateContentsEntry[];
  /** The remnant flag: fittable, at clean half strength by kind.
   *  (Tool modules record the flag but work whole — the remnant
   *  law names weapons, armor and modifier lines; a tool is none
   *  of the three. PENCIL, named for the owner's strike.) */
  remnant: boolean;
}

/** Hold units an item takes: one per item instance / stack (PENCIL). */
export function salvageItemUnits(_item: SalvageItem): number {
  return 1;
}

/** The item's display name — plain words, one line. */
export function salvageItemName(item: SalvageItem): string {
  switch (item.kind) {
    case "gun":
      return turretPackSpec(item.ref)?.name ?? item.ref;
    case "armor":
      return item.armorKind
        ? `${armorKindDef(item.armorKind).name} plating — Tier ${item.tier ?? 0}`
        : `Tier ${item.tier ?? 0} plating`;
    case "modifier":
      return (item.lines ?? []).map((id) => modifierDef(id)?.name ?? id).join(" + ") || "Modifier part";
    case "resource":
      return item.ref;
    case "crate":
      return "Sealed crate";
    case "tool":
      return item.ref === "salvage" ? "Salvage module" : item.ref === "mining" ? "Mining module" : `${item.ref} module`;
    case "shield":
      return `${shieldGeneratorDef(item.ref)?.name ?? "Shield generator"} — Tier ${item.tier ?? 0}`;
  }
}

/** The item's state line — the remnant law in one plain fact. */
export function salvageItemStateLine(item: SalvageItem): string {
  if (!item.remnant) return "whole";
  switch (item.kind) {
    case "gun":
      return "REMNANT — half rate of fire, full damage";
    case "armor":
      return "REMNANT — protects at half";
    case "modifier":
      return "REMNANT — bends at half";
    case "shield":
      return "REMNANT — half pool";
    default:
      return "REMNANT";
  }
}

/** One manifest line per surviving item (the spelled-out read). */
export function salvageItemLine(item: SalvageItem): string {
  const qty = item.kind === "resource" && item.qty !== 1 ? ` × ${item.qty}` : "";
  return `${salvageItemName(item)}${qty} — ${salvageItemStateLine(item)}`;
}

// ---- remnant arithmetic -----------------------------------------------------------

/** The remnant arithmetic lives in modifiers.ts (halfBend +
 *  remnantIntervalS — a leaf module the ground judges can import
 *  without a cycle) — re-exported here so salvage consumers read
 *  one door. */
export { halfBend, remnantIntervalS };

// ---- the records ------------------------------------------------------------------

export interface WreckRecord {
  id: string;
  /** The ship she was (her name reads on the scan contact). */
  shipName: string;
  /** Her class line (a ShipClass for player hulls; the Chorus
   *  line's names for hers). */
  cls: string;
  chorus: boolean;
  /** The colony that lost her — INFORMATIONAL ONLY. Salvage has no
   *  ownership gate; this names the manifest's provenance. */
  ownerId: string | null;
  frame: ShipFrame;
  beltIndex: number | null;
  x: number;
  z: number;
  bornAt: number;
  /** What survived the fates — shrinks as she is worked. */
  items: SalvageItem[];
  /** How many of her things the fates destroyed outright. */
  destroyedCount: number;
}

export interface FieldGearRecord {
  id: string;
  /** The ground the field stands on (the ground view's own id). */
  groundId: string;
  /** The field's name for the read ("Fallen gear — …"). */
  label: string;
  x: number;
  z: number;
  bornAt: number;
  items: SalvageItem[];
  destroyedCount: number;
}

export function salvageExpired(bornAt: number, now: number): boolean {
  return now - bornAt >= SALVAGE_LIFE_MS;
}

export function wreckLive(w: WreckRecord, now: number): boolean {
  return !salvageExpired(w.bornAt, now);
}

export function fieldLive(f: FieldGearRecord, now: number): boolean {
  return !salvageExpired(f.bornAt, now);
}

// ---- manifest builders --------------------------------------------------------------

/** Everything a dying ship carries that the fates may touch — the
 *  snapshot the scuttle seam gathers (server-side, from the owner's
 *  own colony record + the session's hold truth). */
export interface ShipSalvageSnapshot {
  shipName: string;
  cls: string;
  chorus: boolean;
  /** Her mass (ship-mass.ts) — the hull herself salvages as scrap. */
  mass: number;
  /** The fitted gun kind (pack-backed kinds only; her integral hull
   *  gun is part of the hull and yields no gun item). */
  gunKind: string | null;
  /** The fitted plating tier (0 = bare → no armor item). */
  tier: number;
  /** The fitted tool module, if any. */
  toolKind: ShipToolKind | null;
  /** Rack entries: packs (turret kinds), resources, sealed crates. */
  rack: readonly { type: "pack" | "resource" | "crate"; id: string; qty: number; contents?: CrateContentsEntry[] }[];
  /** Modifier parts fitted to her (each part's lines). */
  modifierLines: readonly (readonly string[])[];
  /** Her mining hold's contents (belt truth, passed by the caller). */
  holdEmbers: number;
  holdAlloys: number;
  /** Plasma traces in her hold (wave 3 — the deep belt's kind). */
  holdPlasma?: number;
  /** FITTED INSTANCE PIECES (the gear locker's instances standing
   *  on her when she fell): when one stands it REPLACES the plain
   *  gunKind/tier/toolKind entry — the piece itself is what the
   *  fates roll on, and a piece already remnant stays remnant if
   *  it survives (dying does not heal a crack). */
  gunInstance?: { ref: string; remnant: boolean } | null;
  platingInstance?: { tier: number; remnant: boolean } | null;
  toolInstance?: { ref: string; remnant: boolean } | null;
  /** The fitted SHIELD GENERATOR (loadout-stage build): a fitted
   *  piece like the others — the fates roll on the piece itself. */
  shieldInstance?: { ref: string; tier: number; remnant: boolean } | null;
}

interface RawItem {
  kind: SalvageItemKind;
  ref: string;
  tier?: number;
  qty: number;
  lines?: string[];
  contents?: CrateContentsEntry[];
  /** The piece was ALREADY a remnant when she fell — survival
   *  keeps the crack (the fate roll can still destroy it). */
  preRemnant?: boolean;
}

function shipRawItems(snap: ShipSalvageSnapshot): RawItem[] {
  const raw: RawItem[] = [];
  if (snap.gunInstance) raw.push({ kind: "gun", ref: snap.gunInstance.ref, qty: 1, preRemnant: snap.gunInstance.remnant });
  else if (snap.gunKind) raw.push({ kind: "gun", ref: snap.gunKind, qty: 1 });
  if (snap.platingInstance) raw.push({ kind: "armor", ref: "plating", tier: Math.floor(snap.platingInstance.tier), qty: 1, preRemnant: snap.platingInstance.remnant });
  else if (snap.tier > 0) raw.push({ kind: "armor", ref: "plating", tier: Math.floor(snap.tier), qty: 1 });
  if (snap.toolInstance) raw.push({ kind: "tool", ref: snap.toolInstance.ref, qty: 1, preRemnant: snap.toolInstance.remnant });
  else if (snap.toolKind) raw.push({ kind: "tool", ref: snap.toolKind, qty: 1 });
  if (snap.shieldInstance) raw.push({ kind: "shield", ref: snap.shieldInstance.ref, tier: Math.floor(snap.shieldInstance.tier), qty: 1, preRemnant: snap.shieldInstance.remnant });
  for (const lines of snap.modifierLines) {
    if (lines.length > 0) raw.push({ kind: "modifier", ref: "", qty: 1, lines: [...lines] });
  }
  for (const e of snap.rack) {
    if (e.type === "pack") {
      for (let i = 0; i < Math.floor(e.qty); i++) raw.push({ kind: "gun", ref: e.id, qty: 1 });
    } else if (e.type === "resource") {
      raw.push({ kind: "resource", ref: e.id, qty: Math.max(1, Math.floor(e.qty)) });
    } else {
      raw.push({ kind: "crate", ref: "", qty: 1, contents: e.contents ? e.contents.map((c) => ({ ...c })) : [] });
    }
  }
  if (snap.holdEmbers >= 1) raw.push({ kind: "resource", ref: "embers", qty: Math.floor(snap.holdEmbers) });
  if (snap.holdAlloys >= 1) raw.push({ kind: "resource", ref: "alloys", qty: Math.floor(snap.holdAlloys) });
  if ((snap.holdPlasma ?? 0) >= 1) raw.push({ kind: "resource", ref: "plasma", qty: Math.floor(snap.holdPlasma ?? 0) });
  // The hull herself: scrap alloy, priced off her mass (PENCIL).
  const scrap = Math.round(Math.max(0, snap.mass) / 10);
  if (scrap >= 1) raw.push({ kind: "resource", ref: "alloys", qty: scrap });
  return raw;
}

function rollRawItems(idPrefix: string, raw: RawItem[], chorus: boolean, seedKey: string): { items: SalvageItem[]; destroyedCount: number } {
  const rng = salvageRng(salvageSeed(seedKey));
  const items: SalvageItem[] = [];
  let destroyedCount = 0;
  raw.forEach((r, i) => {
    const fate = fateOf(rng(), chorus);
    if (fate === "destroyed") {
      destroyedCount += 1;
      return;
    }
    items.push({
      id: `${idPrefix}:${i}`,
      kind: r.kind,
      ref: r.ref,
      tier: r.tier,
      qty: r.qty,
      lines: r.lines,
      contents: r.contents,
      remnant: r.preRemnant === true || fate === "remnant",
    });
  });
  return { items, destroyedCount };
}

/** BUILD A WRECK from a dead ship's snapshot — the scuttle seam's
 *  product. Deterministic in (id, snapshot): the same death reads
 *  the same manifest on every client. */
export function buildWreck(
  id: string,
  snap: ShipSalvageSnapshot,
  at: { frame: ShipFrame; beltIndex: number | null; x: number; z: number; ownerId: string | null },
  now: number,
): WreckRecord {
  const { items, destroyedCount } = rollRawItems(id, shipRawItems(snap), snap.chorus, `wreck:${id}`);
  return {
    id,
    shipName: snap.shipName,
    cls: snap.cls,
    chorus: snap.chorus,
    ownerId: at.ownerId,
    frame: at.frame,
    beltIndex: at.beltIndex,
    x: at.x,
    z: at.z,
    bornAt: now,
    items,
    destroyedCount,
  };
}

/** A Chorus wreck (her line's hulls — Verse / Chant / Requiem / the
 *  Cantor): the same builder, the Chorus fate table. The seam the
 *  Chorus-bodies build calls when her ships can die in the world. */
export function buildChorusWreck(
  id: string,
  snap: Omit<ShipSalvageSnapshot, "chorus">,
  at: { frame: ShipFrame; beltIndex: number | null; x: number; z: number },
  now: number,
): WreckRecord {
  return buildWreck(id, { ...snap, chorus: true }, { ...at, ownerId: null }, now);
}

/** BUILD A FIELD-GEAR RECORD from a fallen squad's gear: their
 *  weapon kinds + their fitted modifier parts' lines. Heroes' gear
 *  and relics are NOT squad gear and never enter here. */
export function buildFieldGear(
  id: string,
  gear: { weaponKinds: readonly string[]; modifierLines: readonly (readonly string[])[] },
  at: { groundId: string; label: string; x: number; z: number },
  now: number,
): FieldGearRecord {
  const raw: RawItem[] = [];
  for (const kind of gear.weaponKinds) raw.push({ kind: "gun", ref: kind, qty: 1 });
  for (const lines of gear.modifierLines) {
    if (lines.length > 0) raw.push({ kind: "modifier", ref: "", qty: 1, lines: [...lines] });
  }
  const { items, destroyedCount } = rollRawItems(id, raw, false, `field:${id}`);
  return { id, groundId: at.groundId, label: at.label, x: at.x, z: at.z, bornAt: now, items, destroyedCount };
}

// ---- the colony's salvage state: the hold + the locker ------------------------------

export interface SalvageState {
  /** Aboard the ship, not yet brought home — rides against the
   *  hold's capacity like ore does. */
  hold: SalvageItem[];
  /** The recovered-gear locker at home: fittable instances —
   *  remnant guns and armor, tool modules (whole and remnant
   *  alike), and whole guns/armor a commander would rather fit
   *  as an instance than break into the pack pool... (whole guns
   *  and armor convert at unload; see unloadSalvageHold). */
  gear: SalvageItem[];
  seq: number;
}

export interface SalvageHolder {
  salvage?: SalvageState | null;
}

/** Tolerantly read one item off an untrusted record (the fit
 *  record's sanitizer uses it too — an item that won't read is
 *  dropped, never resurrected bent). */
export function saneSalvageItem(raw: unknown): SalvageItem | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.ref !== "string") return null;
  if (o.kind !== "gun" && o.kind !== "armor" && o.kind !== "modifier" && o.kind !== "resource" && o.kind !== "crate" && o.kind !== "tool" && o.kind !== "shield") return null;
  return {
    id: o.id,
    kind: o.kind,
    ref: o.ref,
    tier: typeof o.tier === "number" && Number.isFinite(o.tier) ? Math.max(0, Math.floor(o.tier)) : undefined,
    armorKind:
      o.armorKind === "plate" || o.armorKind === "ablative" || o.armorKind === "reactive"
        ? (o.armorKind as ArmorKind)
        : undefined,
    qty: typeof o.qty === "number" && Number.isFinite(o.qty) ? Math.max(1, Math.floor(o.qty)) : 1,
    lines: Array.isArray(o.lines) ? o.lines.filter((l): l is string => typeof l === "string") : undefined,
    contents: Array.isArray(o.contents) ? (o.contents as CrateContentsEntry[]) : undefined,
    remnant: o.remnant === true,
  };
}

export function ensureSalvage(holder: SalvageHolder): SalvageState {
  const raw = holder.salvage;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.hold) || !Array.isArray(raw.gear)) {
    const fresh: SalvageState = { hold: [], gear: [], seq: 1 };
    holder.salvage = fresh;
    return fresh;
  }
  raw.hold = raw.hold.map(saneSalvageItem).filter((i): i is SalvageItem => i !== null);
  raw.gear = raw.gear.map(saneSalvageItem).filter((i): i is SalvageItem => i !== null);
  if (typeof raw.seq !== "number" || !(raw.seq >= 1)) raw.seq = 1;
  return raw;
}

/** Grant a piece of gear straight to the locker (drops, rewards,
 *  the module's road in until the production line lands). Returns
 *  the instance as stored (a fresh id rides it). */
export function grantSalvageGear(
  holder: SalvageHolder,
  item: Omit<SalvageItem, "id">,
): SalvageItem {
  const st = ensureSalvage(holder);
  const stored: SalvageItem = { ...item, id: `salv-${st.seq}` };
  st.seq += 1;
  st.gear.push(stored);
  return stored;
}

export function holdUnitsOf(holder: SalvageHolder): number {
  return ensureSalvage(holder).hold.reduce((sum, i) => sum + salvageItemUnits(i), 0);
}

/** The hold's room for a ship class — the mining hold's own number
 *  (space-belts holdCapacity: the fatcat hauls because she was
 *  built to), with her race's capacity bend when the caller's race
 *  rides along (ships-program wave 1: raceHoldCapacity — an Annunaki
 *  hull's deep hold is real room here). Salvage rides the same hold
 *  truth. */
export function salvageHoldRoom(holder: SalvageHolder, cls: ShipClass, orbitalLvl = 0, raceId?: string | null): number {
  return Math.max(0, raceHoldCapacity(raceId, cls, orbitalLvl) - holdUnitsOf(holder));
}

// ---- the work verbs ------------------------------------------------------------------

export type SalvageStop =
  | "no-module"
  | "out-of-range"
  | "too-high"
  | "expired"
  | "empty"
  | "hold-full";

export interface SalvageWorkResult {
  ok: boolean;
  /** Why the work stopped/refused, when it did. */
  stop?: SalvageStop;
  /** The items that came aboard, in manifest order. */
  moved: SalvageItem[];
  /** The plain line the receipt speaks. */
  note: string;
}

const NO_MODULE_NOTE = "No salvage module fitted — she can't work a wreck. Fit one in her loadout (the tool seat).";

/** The module gate, shared by every work door: the caller's ship
 *  must carry the SALVAGE module in her tool seat. (Ground work
 *  reads the same gate — and takes NO cloak benefit, ever: this
 *  function knows nothing of cloaks, by design.) */
export function salvageModuleFitted(toolKind: ShipToolKind | null | undefined): boolean {
  return toolKind === "salvage";
}

/** WORK A SPACE WRECK: move her surviving items into the caller's
 *  hold, in manifest order, until she is worked out or the hold is
 *  full. Mutates the wreck (her items shrink) and the hold. */
export function workWreck(
  holder: SalvageHolder,
  wreck: WreckRecord,
  opts: { toolKind: ShipToolKind | null; distanceM: number; cls: ShipClass; orbitalLvl?: number; raceId?: string | null; now: number },
): SalvageWorkResult {
  if (!salvageModuleFitted(opts.toolKind)) return { ok: false, stop: "no-module", moved: [], note: NO_MODULE_NOTE };
  if (!wreckLive(wreck, opts.now)) return { ok: false, stop: "expired", moved: [], note: "She's gone — the field cleared. Nothing left to work." };
  if (opts.distanceM > SALVAGE_RANGE_M) return { ok: false, stop: "out-of-range", moved: [], note: `Too far — close to within ${SALVAGE_RANGE_M} m to work her.` };
  if (wreck.items.length === 0) return { ok: false, stop: "empty", moved: [], note: "Worked out — nothing left aboard her." };
  const st = ensureSalvage(holder);
  const moved: SalvageItem[] = [];
  while (wreck.items.length > 0) {
    if (salvageHoldRoom(holder, opts.cls, opts.orbitalLvl, opts.raceId) < salvageItemUnits(wreck.items[0])) break;
    const item = wreck.items.shift()!;
    st.hold.push(item);
    moved.push(item);
  }
  if (moved.length === 0) {
    return { ok: false, stop: "hold-full", moved, note: "Your hold is full — bring what you have home first." };
  }
  const left = wreck.items.length;
  return {
    ok: true,
    stop: left > 0 ? "hold-full" : undefined,
    moved,
    note: left > 0
      ? `Took ${moved.length} — the hold filled with ${left} still aboard her.`
      : `Took ${moved.length} — she's worked out.`,
  };
}

/** WORK A GROUND FIELD: the same verb over a battlefield's dead,
 *  from a ship flying LOW. The altitude gate is the ground law's
 *  own — above the ceiling she may not work, and no cloak reading
 *  exists here to soften anything. */
export function workFieldGear(
  holder: SalvageHolder,
  field: FieldGearRecord,
  opts: { toolKind: ShipToolKind | null; distanceM: number; altitudeM: number; cls: ShipClass; orbitalLvl?: number; raceId?: string | null; now: number },
): SalvageWorkResult {
  if (!salvageModuleFitted(opts.toolKind)) return { ok: false, stop: "no-module", moved: [], note: NO_MODULE_NOTE };
  if (!fieldLive(field, opts.now)) return { ok: false, stop: "expired", moved: [], note: "The field has cleared — the dead are gone." };
  if (opts.altitudeM > GROUND_SALVAGE_MAX_ALT_M) {
    return { ok: false, stop: "too-high", moved: [], note: `Too high — drop to ${GROUND_SALVAGE_MAX_ALT_M} m or under to work the field.` };
  }
  if (opts.distanceM > GROUND_SALVAGE_RANGE_M) return { ok: false, stop: "out-of-range", moved: [], note: `Too far — close to within ${GROUND_SALVAGE_RANGE_M} m of the gear.` };
  if (field.items.length === 0) return { ok: false, stop: "empty", moved: [], note: "Gathered — nothing left on the field." };
  const st = ensureSalvage(holder);
  const moved: SalvageItem[] = [];
  while (field.items.length > 0) {
    if (salvageHoldRoom(holder, opts.cls, opts.orbitalLvl, opts.raceId) < salvageItemUnits(field.items[0])) break;
    const item = field.items.shift()!;
    st.hold.push(item);
    moved.push(item);
  }
  if (moved.length === 0) {
    return { ok: false, stop: "hold-full", moved, note: "Your hold is full — bring what you have home first." };
  }
  const left = field.items.length;
  return {
    ok: true,
    stop: left > 0 ? "hold-full" : undefined,
    moved,
    note: left > 0
      ? `Gathered ${moved.length} — the hold filled with ${left} still on the field.`
      : `Gathered ${moved.length} — the field is clean.`,
  };
}

// ---- the keeping: unload at home -------------------------------------------------------

/** A flat count out of the colony's resource map (a per-race
 *  record value reads as 0 — salvage credits flat counts only). */
function flatCount(v: number | Record<string, number> | undefined): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

export interface SalvageUnloadReceipt {
  /** One fact per line — what landed where. */
  lines: string[];
  moved: number;
}

/** The holder shape the unload credits — the colony's real ledgers.
 *  Structurally a CrateHolder where the crate case needs one (the
 *  fields are declared here rather than extending CrateHolder,
 *  whose resources shape is wider than a flat count map reads). */
export interface SalvageUnloadHolder extends SalvageHolder {
  resources: Record<string, number | Record<string, number>>;
  turretPacks?: TurretPackState | Partial<TurretPackState> | null;
  modifiers?: ModifierState | null;
  crates?: Crate[];
  gameId?: string;
  playerName?: string;
  log?: string[];
  techsResearched?: readonly string[];
  medpacks?: number;
  medpacksStrong?: number;
}

/** UNLOAD THE SALVAGE HOLD AT HOME: the keeping. Whole guns join
 *  the pack pool (a whole gun IS a pack in this economy); remnant
 *  guns stay instances in the locker (a pack count cannot carry
 *  the remnant flag). Whole armor breaks back into the armor kits
 *  it was built from (its tier in kits); remnant armor stays an
 *  instance. Modifier pieces become real parts (remnant flag
 *  riding). Resources credit their counts. Crates land sealed.
 *  Tools go to the locker, whole or remnant alike. */
export function unloadSalvageHold(holder: SalvageUnloadHolder, now: number): SalvageUnloadReceipt {
  const st = ensureSalvage(holder);
  const lines: string[] = [];
  let moved = 0;
  const packs = turretPackStateOf(holder);
  let packsTouched = false;
  const kept: SalvageItem[] = [];
  for (const item of st.hold) {
    switch (item.kind) {
      case "resource": {
        const key = item.ref;
        holder.resources[key] = flatCount(holder.resources[key]) + item.qty;
        lines.push(`${item.ref} × ${item.qty} — to stores.`);
        moved += 1;
        break;
      }
      case "gun": {
        if (item.remnant) {
          st.gear.push(item);
          lines.push(`${salvageItemName(item)} — REMNANT, to the gear locker (fits at half rate of fire).`);
        } else {
          packs.packs[item.ref] = (packs.packs[item.ref] ?? 0) + 1;
          packsTouched = true;
          lines.push(`${salvageItemName(item)} — whole, to the pack pool.`);
        }
        moved += 1;
        break;
      }
      case "armor": {
        if (item.remnant) {
          st.gear.push(item);
          lines.push(`${salvageItemName(item)} — REMNANT, to the gear locker (protects at half).`);
        } else {
          const kits = Math.max(0, item.tier ?? 0);
          holder.resources.armorkit = flatCount(holder.resources.armorkit) + kits;
          lines.push(`${salvageItemName(item)} — whole, broke down to ${kits} armor kits.`);
        }
        moved += 1;
        break;
      }
      case "modifier": {
        const part = grantModifierPart(
          holder as unknown as Parameters<typeof grantModifierPart>[0],
          item.lines ?? [],
          { remnant: item.remnant },
        );
        if (part) {
          lines.push(`${salvageItemName(item)} — ${item.remnant ? "REMNANT part" : "part"}, to the modifier stores.`);
          moved += 1;
        } else {
          // A piece whose lines no longer read (a struck catalogue
          // line) cannot land as a part — it stays aboard, named.
          lines.push(`${salvageItemName(item)} — its lines would not read; left aboard.`);
          kept.push(item);
        }
        break;
      }
      case "crate": {
        // NOT packCrate: that verb packs the holder's OWN stores
        // and debits them. A salvaged crate's contents were never
        // in the salvager's stores — the crate record is minted
        // whole, sealed, exactly as packCrate shapes it.
        const crate: Crate = {
          id: `cr-salv-${item.id}`,
          ownerId: typeof holder.gameId === "string" ? holder.gameId : "",
          ownerName: typeof holder.playerName === "string" ? holder.playerName : "",
          contents: (item.contents ?? []).map((c) => ({ ...c })),
          lock: null,
          location: "stores",
          ground: null,
          createdAt: now,
          hackAttempts: 0,
          hack: null,
          vault: null,
        };
        ensureCrates(holder).push(crate);
        lines.push("Sealed crate — to the crate stores, unopened.");
        moved += 1;
        break;
      }
      case "tool": {
        st.gear.push(item);
        lines.push(`${salvageItemName(item)} — to the gear locker.`);
        moved += 1;
        break;
      }
      case "shield": {
        // A generator is an instance, whole or remnant — it fits
        // as itself from the locker (loadout-stage build). There
        // is no pack pool to break it into.
        st.gear.push(item);
        lines.push(`${salvageItemName(item)} — to the gear locker${item.remnant ? " (REMNANT — half pool)" : ""}.`);
        moved += 1;
        break;
      }
    }
  }
  st.hold = kept;
  if (packsTouched) holder.turretPacks = packs;
  return { lines, moved };
}

// ---- reads ---------------------------------------------------------------------------------

/** The wreck's manifest read — one fact per line (the tap read). */
export function wreckManifestLines(wreck: WreckRecord): { label: string; value: string }[] {
  const lines = wreck.items.map((item) => ({ label: salvageItemName(item), value: salvageItemStateLine(item) + (item.kind === "resource" ? ` · × ${item.qty}` : "") }));
  if (wreck.destroyedCount > 0) lines.push({ label: "Destroyed outright", value: `${wreck.destroyedCount}` });
  if (wreck.items.length === 0) lines.push({ label: "Salvage", value: "Worked out — nothing left" });
  return lines;
}

/** The field's manifest read — one fact per line. */
export function fieldManifestLines(field: FieldGearRecord): { label: string; value: string }[] {
  const lines = field.items.map((item) => ({ label: salvageItemName(item), value: salvageItemStateLine(item) + (item.kind === "resource" ? ` · × ${item.qty}` : "") }));
  if (field.destroyedCount > 0) lines.push({ label: "Destroyed outright", value: `${field.destroyedCount}` });
  if (field.items.length === 0) lines.push({ label: "Salvage", value: "Gathered — nothing left" });
  return lines;
}
