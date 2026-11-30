// ============================================================================
// THE PRODUCTION LINE — Hans's chain (spec §4, approved whole Nov 21 2026;
// wave 3, Nov 22 2026): GATHER → REFINE → COMPONENTS → BUILD → FIT.
//
// This module is the middle of the chain: REFINE (alloys → warplate),
// COMPONENTS (the five parts), BUILD (hulls, weapons, armor, modules —
// queued jobs that land as packs or locker instances under the salvage
// discipline), and REMNANT REPAIR at 40% of the item's build bill.
// FIT stays the existing loadout surfaces — the line delivers pieces
// to the locker and never grows a second fitting system.
//
// THE PRICE LAW (wave doctrine): no verified standing curve moves.
// Every weapon's charge EXPANDS to its wave-2 catalogue bill exactly —
// components underneath, raw remainder on top (test-pinned). The
// Armory's pack prices, the shipyard's hull prices, and the Lab's
// plasma refinement all stand untouched beside the line's own doors.
//
// DUST: the keystone is earned-only (relics.ts) and is never an input
// the line can source — the two exotic bills that name it (Kiln,
// Eclipse) debit the colony's earned dust stock and no other.
//
// PENCILS are labelled where they sit (Hans's strike list lives in
// PRODUCTION-LINE-CHECKPOINT.md).
// ============================================================================

import type { GameState, RaceId } from "./types";
import { weaponDef, WEAPONS, type MaterialBill, type MaterialId } from "./weapons";
import { ARMOR_KIND_DEFS, armorKindDef, type ArmorKind } from "./armor";
import { turretPackStateOf, TURRET_PACK_KINDS } from "./turret-packs";
import { ensureSalvage, grantSalvageGear, saneSalvageItem, type SalvageItem } from "./salvage";
import { ensureRelics } from "./relics";
import { SHIP_BUILD_MS, SHIP_COST, ensureWorldMap, type ShipClass } from "./worldmap";
import { ensurePersonalShipyard, shipFromBuild } from "./shipyard";

const MIN = 60_000;

// ---- the five materials ---------------------------------------------------------

export const PROD_MATERIALS: readonly MaterialId[] = ["warplate", "embers", "chipsets", "plasma", "dust"];

export const MATERIAL_NAMES: Record<MaterialId, string> = {
  warplate: "Warplate",
  embers: "Embers",
  chipsets: "Chipsets",
  plasma: "Plasma",
  dust: "Relic dust",
};

/** How much of one material the colony holds. Dust reads the relic
 *  stock (it is not a resource — relics.ts is its one home). */
export function materialCount(st: GameState, m: MaterialId): number {
  if (m === "dust") return Math.max(0, Math.floor(ensureRelics(st).dust));
  const v = (st.resources as unknown as Record<string, unknown>)[m];
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

function debitMaterial(st: GameState, m: MaterialId, n: number): void {
  if (n <= 0) return;
  if (m === "dust") {
    const r = ensureRelics(st);
    r.dust = Math.max(0, r.dust - n);
    return;
  }
  const res = st.resources as unknown as Record<string, number>;
  res[m] = Math.max(0, Math.floor(res[m] ?? 0) - n);
}

function creditMaterial(st: GameState, m: MaterialId, n: number): void {
  if (n <= 0) return;
  if (m === "dust") {
    ensureRelics(st).dust += n;
    return;
  }
  const res = st.resources as unknown as Record<string, number>;
  res[m] = Math.max(0, Math.floor(res[m] ?? 0)) + n;
}

// ---- bill arithmetic --------------------------------------------------------------

export function billSum(...bills: readonly MaterialBill[]): MaterialBill {
  const out: MaterialBill = {};
  for (const b of bills) {
    for (const m of PROD_MATERIALS) {
      const v = b[m] ?? 0;
      if (v > 0) out[m] = (out[m] ?? 0) + v;
    }
  }
  return out;
}

export function billScale(bill: MaterialBill, factor: number, ceil = false): MaterialBill {
  const out: MaterialBill = {};
  for (const m of PROD_MATERIALS) {
    const v = (bill[m] ?? 0) * factor;
    if (v > 0) out[m] = ceil ? Math.ceil(v) : v;
  }
  return out;
}

/** A bill as plain ledger text: "4 warplate · 1 chipsets". */
export function billText(bill: MaterialBill): string {
  const parts = PROD_MATERIALS.filter((m) => (bill[m] ?? 0) > 0).map(
    (m) => `${bill[m]} ${MATERIAL_NAMES[m].toLowerCase()}`,
  );
  return parts.length > 0 ? parts.join(" · ") : "nothing";
}

// ---- components (spec §4, verbatim) -------------------------------------------------

export type ComponentId = "hull-frame" | "power-cell" | "weapon-mount" | "sensor-core" | "drive-coil";

export interface ComponentDef {
  id: ComponentId;
  name: string;
  /** The raw bill the part is refined from (spec §4). */
  bill: MaterialBill;
  minutes: number;
}

export const COMPONENT_DEFS: Record<ComponentId, ComponentDef> = {
  "hull-frame": { id: "hull-frame", name: "Hull Frame", bill: { warplate: 6, embers: 2 }, minutes: 6 },
  "power-cell": { id: "power-cell", name: "Power Cell", bill: { embers: 4, chipsets: 1 }, minutes: 3 },
  "weapon-mount": { id: "weapon-mount", name: "Weapon Mount", bill: { warplate: 3, chipsets: 1 }, minutes: 4 },
  "sensor-core": { id: "sensor-core", name: "Sensor Core", bill: { chipsets: 3, plasma: 1 }, minutes: 5 },
  "drive-coil": { id: "drive-coil", name: "Drive Coil", bill: { warplate: 2, chipsets: 2, plasma: 1 }, minutes: 8 },
};

export const COMPONENT_IDS: readonly ComponentId[] = [
  "hull-frame",
  "power-cell",
  "weapon-mount",
  "sensor-core",
  "drive-coil",
];

export type PartsBill = Partial<Record<ComponentId, number>>;

/** What a parts bill expands to in raw materials (the §4 arithmetic). */
export function expandParts(parts: PartsBill): MaterialBill {
  const bills: MaterialBill[] = [];
  for (const id of COMPONENT_IDS) {
    const n = parts[id] ?? 0;
    if (n > 0) bills.push(billScale(COMPONENT_DEFS[id].bill, n));
  }
  return billSum(...bills);
}

export function partsText(parts: PartsBill): string {
  const bits = COMPONENT_IDS.filter((id) => (parts[id] ?? 0) > 0).map(
    (id) => `${parts[id]} ${COMPONENT_DEFS[id].name.toLowerCase()}`,
  );
  return bits.length > 0 ? bits.join(" · ") : "no parts";
}

// ---- recipes ---------------------------------------------------------------------------

/** One buildable thing's price on the line: components + raw on top.
 *  `total` (the raw equivalent) is what the wave-2 bills pin. */
export interface ItemRecipe {
  components: PartsBill;
  raw: MaterialBill;
  minutes: number;
  total: MaterialBill;
}

function recipe(components: PartsBill, raw: MaterialBill, minutes: number): ItemRecipe {
  return { components, raw, minutes, total: billSum(expandParts(components), raw) };
}

/** WEAPON RECIPES — one per catalogue weapon the line builds. The
 *  compositions are spec §4's own where the spec works them (chaingun,
 *  thresher, plasma lance, graviton); the rest are composed by the
 *  same arithmetic (PENCIL) so expansion + raw == the wave-2 bill
 *  EXACTLY for every row (test-pinned). Minutes ride the turret
 *  ladder for pack kinds; ship-seat and exotic minutes are PENCILS.
 *  hero-gun is NOT here: the hero's own gun is Armory territory. */
export const WEAPON_RECIPES: Record<string, ItemRecipe> = {
  chaingun: recipe({ "weapon-mount": 1 }, { warplate: 1 }, 2),
  needle: recipe({ "weapon-mount": 1 }, { embers: 2 }, 4),
  "needle-battery": recipe({ "weapon-mount": 1 }, { embers: 2 }, 4),
  "light-turret": recipe({ "weapon-mount": 1 }, { warplate: 1 }, 2),
  "chain-gun-battery": recipe({ "weapon-mount": 1 }, { warplate: 3 }, 3),
  "rocket-turret": recipe({ "weapon-mount": 1 }, { warplate: 1, embers: 2 }, 7),
  "plasma-lance": recipe({ "weapon-mount": 1, "power-cell": 1 }, { plasma: 2 }, 4),
  // The Beam Turret (Nov 23 2026): the Sunlance's composition at the
  // turret ladder's top rung — mount + cell, plasma-dear.
  "beam-turret": recipe({ "weapon-mount": 1, "power-cell": 1 }, { plasma: 4 }, 10),
  "flak-turret": recipe({ "weapon-mount": 1 }, { warplate: 2 }, 5),
  "emp-turret": recipe({ "weapon-mount": 1, "power-cell": 1 }, {}, 5),
  "thunder-turret": recipe({ "weapon-mount": 1, "hull-frame": 1 }, {}, 7),
  "siege-cannon": recipe({ "weapon-mount": 1, "hull-frame": 1 }, {}, 7),
  trebuchet: recipe({ "hull-frame": 1, "weapon-mount": 1 }, { warplate: 2, chipsets: 2, plasma: 1 }, 10),
  "longeye-post": recipe({ "sensor-core": 1 }, { warplate: 3, chipsets: 1 }, 3),
  "supply-turret": recipe({ "hull-frame": 1 }, { warplate: 1 }, 3),
  "targeting-array": recipe({ "power-cell": 1, "sensor-core": 1 }, {}, 8),
  "radar-tower": recipe({ "hull-frame": 1, "sensor-core": 1 }, {}, 10),
  // The Small Radar (Hans, Nov 26 2026): the level-1 ear — a bare
  // sensor-core on a post, lighter than the tower's hull-frame +
  // sensor-core, on the longeye-post's quick clock.
  "small-radar": recipe({ "sensor-core": 1 }, {}, 3),
  "aegis-interceptor": recipe({ "hull-frame": 1, "power-cell": 1 }, {}, 9),
  "aegis-grid": recipe({ "hull-frame": 1, "power-cell": 1 }, {}, 9),
  "war-drum-array": recipe({ "power-cell": 1, "sensor-core": 1 }, {}, 8),
  "mend-array": recipe({ "hull-frame": 1, "power-cell": 1 }, {}, 9),
  "graviton-turret": recipe({ "hull-frame": 1, "drive-coil": 1 }, { plasma: 4 }, 10),
  resonator: recipe({ "power-cell": 1, "sensor-core": 1 }, { plasma: 2 }, 8),
  sunlance: recipe({ "weapon-mount": 1, "power-cell": 1 }, { plasma: 4 }, 10),
  kiln: recipe({ "weapon-mount": 1, "power-cell": 1 }, { plasma: 2, dust: 1 }, 8),
  shear: recipe({ "hull-frame": 1, "drive-coil": 1 }, { plasma: 4 }, 10),
  eclipse: recipe({ "sensor-core": 2 }, { dust: 1 }, 10),
};

/** MODULE RECIPES (spec §4): the tool-seat modules and the extractor
 *  pack, restated on the line. The Armory keeps its standing supplies
 *  price for the extractor pack — two doors, two prices, both stand. */
export type ModuleBuildId = "mining" | "salvage" | "extractor";
export const MODULE_RECIPES: Record<ModuleBuildId, ItemRecipe & { name: string }> = {
  mining: { name: "Mining module", ...recipe({ "weapon-mount": 1, "power-cell": 1 }, { warplate: 2 }, 6) },
  salvage: { name: "Salvage module", ...recipe({ "weapon-mount": 1, "sensor-core": 1 }, { warplate: 2 }, 6) },
  extractor: { name: "Extractor Pack", ...recipe({ "hull-frame": 1, "power-cell": 1 }, { warplate: 1 }, 6) },
};

/** ARMOR RECIPES (spec §4): raw only — billPerTier × tier off armor.ts.
 *  Minutes: 3 per tier (PENCIL). */
export function armorRecipe(kind: ArmorKind, tier: number): ItemRecipe {
  const t = Math.max(1, Math.min(3, Math.floor(tier) || 1));
  const raw = billScale(ARMOR_KIND_DEFS[kind].billPerTier, t);
  return { components: {}, raw, minutes: 3 * t, total: raw };
}

/** HULL RECIPES (spec §1): parts bill + raw warplate + the race
 *  material KEPT (wave-1 law, read off SHIP_COST). The frigate's row
 *  is the spec's worked example verbatim (raw equivalent warplate 36 ·
 *  embers 20 · chipsets 8 · plasma 2 — test-pinned); the other classes
 *  are composed by the same arithmetic scaled to the class (PENCIL).
 *  The clock is the standing SHIP_BUILD_MS. */
export const HULL_RECIPES: Record<ShipClass, ItemRecipe> = {
  scout: recipe({ "hull-frame": 2, "power-cell": 2, "sensor-core": 1 }, { warplate: 4 }, SHIP_BUILD_MS.scout / MIN),
  frigate: recipe(
    { "hull-frame": 4, "power-cell": 3, "drive-coil": 1, "sensor-core": 1 },
    { warplate: 10 },
    SHIP_BUILD_MS.frigate / MIN,
  ),
  herald: recipe(
    { "hull-frame": 3, "power-cell": 3, "drive-coil": 1, "sensor-core": 1 },
    { warplate: 6 },
    SHIP_BUILD_MS.herald / MIN,
  ),
  vanguard: recipe(
    { "hull-frame": 5, "power-cell": 4, "drive-coil": 2, "sensor-core": 1 },
    { warplate: 12 },
    SHIP_BUILD_MS.vanguard / MIN,
  ),
  bulwark: recipe(
    { "hull-frame": 6, "power-cell": 5, "drive-coil": 2, "sensor-core": 2 },
    { warplate: 16 },
    SHIP_BUILD_MS.bulwark / MIN,
  ),
  fatcat: recipe(
    { "hull-frame": 6, "power-cell": 4, "drive-coil": 2, "sensor-core": 1 },
    { warplate: 18 },
    SHIP_BUILD_MS.fatcat / MIN,
  ),
  tender: recipe(
    { "hull-frame": 4, "power-cell": 4, "drive-coil": 1, "sensor-core": 1 },
    { warplate: 10 },
    SHIP_BUILD_MS.tender / MIN,
  ),
};

// ---- the colony's production state ------------------------------------------------------

export type ProdJobKind = "component" | "weapon" | "armor" | "module" | "hull" | "repair";

export interface ProdJob {
  id: string;
  kind: ProdJobKind;
  /** component: ComponentId · weapon: weapon id · armor: ArmorKind ·
   *  module: ModuleBuildId · hull: ShipClass · repair: the locker
   *  item's id (the piece itself rides `item` while it is benched). */
  ref: string;
  /** armor: the tier being built. repair: the piece's tier. */
  tier?: number;
  /** Display name stamped at start — receipts never re-derive it. */
  name: string;
  startedAt: number;
  readyAt: number;
  /** repair only: the benched piece, out of the locker until the
   *  job lands and it returns whole. */
  item?: SalvageItem;
  /** Fired from the Forge room's furnace (Nov 23 2026): the burn is
   *  paced by the forge's heat — held in the band it runs full pace,
   *  let the heat fall and it crawls. Jobs ordered at the bench desk
   *  carry no flag and run the line's standard pace. One queue, one
   *  set of stores, one landing path either way. */
  forgeBurn?: boolean;
}

export interface ProductionState {
  /** Component stock, by ComponentId. */
  parts: Record<string, number>;
  jobs: ProdJob[];
  seq: number;
  /** The forge's heat (the Lab Forge's temperature, restored
   *  Nov 23 2026): `level` 60..1000 as of timestamp `at`. Settled
   *  forward on every production read — see settleForgeHeat. */
  heat?: { level: number; at: number };
}

export function emptyProduction(): ProductionState {
  // A fresh line's furnace stands cold (the Lab's start); at = 0
  // until the first settle stamps the clock.
  return { parts: {}, jobs: [], seq: 1, heat: { level: FORGE_HEAT_START, at: 0 } };
}

/** Tolerantly read the colony's production state (the salvage /
 *  turret-pack pattern: an unreadable record reads as a fresh line,
 *  never a crash and never a bent resurrection). */
export function ensureProduction(holder: { production?: ProductionState | Partial<ProductionState> | null }): ProductionState {
  const raw = holder.production;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.jobs)) {
    const fresh = emptyProduction();
    holder.production = fresh;
    return fresh;
  }
  const st = raw as ProductionState;
  if (!st.parts || typeof st.parts !== "object") st.parts = {};
  for (const k of Object.keys(st.parts)) {
    const v = st.parts[k];
    st.parts[k] = typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  }
  st.jobs = st.jobs.filter(
    (j): j is ProdJob =>
      !!j &&
      typeof j === "object" &&
      typeof j.id === "string" &&
      typeof j.ref === "string" &&
      typeof j.readyAt === "number" &&
      (j.kind === "component" || j.kind === "weapon" || j.kind === "armor" || j.kind === "module" || j.kind === "hull" || j.kind === "repair"),
  );
  for (const j of st.jobs) {
    if (j.kind === "repair" && j.item) {
      const sane = saneSalvageItem(j.item);
      if (sane) j.item = sane;
      else delete j.item;
    }
  }
  if (typeof st.seq !== "number" || !(st.seq >= 1)) st.seq = 1;
  const h = st.heat;
  if (!h || typeof h !== "object" || typeof h.level !== "number" || !Number.isFinite(h.level) || typeof h.at !== "number" || !Number.isFinite(h.at)) {
    // at = 0: the first settle stamps the clock and applies no decay
    // or pace shift for time that predates the record.
    st.heat = { level: FORGE_HEAT_START, at: 0 };
  } else {
    h.level = Math.max(FORGE_HEAT_MIN, Math.min(FORGE_HEAT_MAX, h.level));
    if (h.at < 0) h.at = 0;
  }
  return st;
}

// ---- THE FORGE'S HEAT — the Lab Forge's temperature, restored ---------------
// The approved Lab Forge (Nov 23 2026) ran on one heat: 60..1000,
// raised by hand — STOKE +70 a tap, PUMP +46 a second held — always
// cooling, with a working band (540..860) that governed the burn's
// pace: in the band ×1.0, above it ×1.12, below it the job crawls at
// ×0.35. The gauge reads degrees (90 + level × 1.15). The integrated
// room shipped the needle without the heat; this is the heat, kept in
// the production state itself — one truth, settled on the same reads
// that land jobs.
//
// DISSIPATION (Hans's ruling, Nov 23 2026, 23:02 EST): the cooling
// runs at the Lab's own rate, verbatim — "just leave it alone burning
// in the room; the dissipation — what you had there in the original
// was just fine." An earlier pass slowed the drain ×8 for line-length
// burns (FORGE_DRAIN_SCALE); Hans struck the pencil the same night.
// The furnace falls fast when nobody tends it: that IS the tending
// game. Every number here is the Lab's own, verbatim.

export const FORGE_HEAT_MIN = 60;
export const FORGE_HEAT_MAX = 1000;
export const FORGE_HEAT_START = 170;
export const FORGE_BAND_LO = 540;
export const FORGE_BAND_HI = 860;
export const FORGE_STOKE_GAIN = 70;
export const FORGE_PUMP_GAIN = 46;
export const FORGE_PRIME_GAIN = 120;

/** The gauge's degrees for a heat level (the Lab's own read). */
export function forgeTempOf(level: number): number {
  return Math.round(90 + level * 1.15);
}

/** The pace a heat level gives a burn (the Lab's own rates). */
export function forgeHeatRate(level: number): number {
  if (level < FORGE_BAND_LO) return 0.35;
  if (level <= FORGE_BAND_HI) return 1;
  return 1.12;
}

export function forgeInBand(level: number): boolean {
  return level >= FORGE_BAND_LO && level <= FORGE_BAND_HI;
}

/** Cooling, the Lab's drain verbatim, in closed form: drain/sec =
 *  4 + (level−150)×0.006 + 5.5 while a burn runs (the Lab tick's own
 *  line) — an exponential slide toward the floor. Pure: the server
 *  settles with it and the room displays with it, one math. */
export function forgeHeatDecay(level: number, elapsedMs: number, burning: boolean): number {
  if (!(elapsedMs > 0)) return Math.max(FORGE_HEAT_MIN, Math.min(FORGE_HEAT_MAX, level));
  const k = 0.006;
  const c = 4 - 150 * 0.006 + (burning ? 5.5 : 0);
  const eq = c / k;
  const t = elapsedMs / 1000;
  const v = (level + eq) * Math.exp(-k * t) - eq;
  return Math.max(FORGE_HEAT_MIN, Math.min(FORGE_HEAT_MAX, v));
}

/** The heat as of `now`, read off the settled record (no mutation). */
export function forgeHeatNow(st: GameState, now: number): number {
  const prod = ensureProduction(st);
  const h = prod.heat!;
  if (h.at <= 0 || now <= h.at) return h.level;
  const burning = prod.jobs.some((j) => j.forgeBurn);
  return forgeHeatDecay(h.level, now - h.at, burning);
}

/** Settle the heat forward to `now`: cool it by the elapsed span and
 *  pace every running forge burn by the heat the span STARTED at —
 *  its readyAt stretches (cold crawl) or draws in (above the band).
 *  Desk jobs (no forgeBurn flag) are never touched. Runs at the head
 *  of resolveProductionJobs, so every production read settles it. */
export function settleForgeHeat(st: GameState, now: number): void {
  const prod = ensureProduction(st);
  const h = prod.heat!;
  if (h.at <= 0) {
    h.at = now;
    return;
  }
  const elapsed = now - h.at;
  if (elapsed <= 0) return;
  const rate = forgeHeatRate(h.level);
  if (rate !== 1) {
    for (const j of prod.jobs) {
      if (j.forgeBurn && j.startedAt <= h.at && j.readyAt > h.at) {
        j.readyAt = Math.round(j.readyAt + elapsed * (1 - rate));
      }
    }
  }
  const burning = prod.jobs.some((j) => j.forgeBurn);
  h.level = forgeHeatDecay(h.level, elapsed, burning);
  h.at = now;
}

export type ForgeTendAction = "stoke" | "pump" | "prime";

/** WORK THE HEAT — the room's hands on the furnace. Settles first,
 *  then: stoke +70 (the coal iron), pump +46 (one second of the
 *  bellows — the room sends a pulse a second while held), prime +120
 *  (the Lab's own courtesy: firing a burn from cold banks the coals
 *  up first — refused once the heat already stands at the band). */
export function tendForge(st: GameState, now: number, action: ForgeTendAction): { ok: boolean; level: number; note: string } {
  settleForgeHeat(st, now);
  const prod = ensureProduction(st);
  const h = prod.heat!;
  if (action === "stoke") {
    h.level = Math.min(FORGE_HEAT_MAX, h.level + FORGE_STOKE_GAIN);
    return { ok: true, level: h.level, note: `Stoked — the furnace stands at ${forgeTempOf(h.level)}°.` };
  }
  if (action === "pump") {
    h.level = Math.min(FORGE_HEAT_MAX, h.level + FORGE_PUMP_GAIN);
    return { ok: true, level: h.level, note: `The bellows breathe — ${forgeTempOf(h.level)}°.` };
  }
  if (h.level >= FORGE_BAND_LO) {
    return { ok: true, level: h.level, note: `The heat already stands in the band at ${forgeTempOf(h.level)}° — no priming needed.` };
  }
  h.level = Math.min(FORGE_HEAT_MAX, h.level + FORGE_PRIME_GAIN);
  return { ok: true, level: h.level, note: `Banked up for the burn — ${forgeTempOf(h.level)}°.` };
}

export function partCount(st: GameState, id: ComponentId): number {
  return ensureProduction(st).parts[id] ?? 0;
}

// ---- ledgers (NEED / HAVE / LEFT — one fact per line) --------------------------------------

export interface ProdCost {
  bill: MaterialBill;
  parts: PartsBill;
  /** Race material (hulls only) — read off the colony's own race stock. */
  raceMat: number;
}

export interface LedgerLine {
  key: string;
  name: string;
  need: number;
  have: number;
  /** have − need; negative = SHORT by that much. */
  left: number;
}

/** The spelled-out ledger for one price: every part, every material,
 *  and the race-material line when the price carries one. */
export function productionLedger(st: GameState, cost: ProdCost): LedgerLine[] {
  const lines: LedgerLine[] = [];
  const prod = ensureProduction(st);
  for (const id of COMPONENT_IDS) {
    const need = cost.parts[id] ?? 0;
    if (need > 0) {
      const have = prod.parts[id] ?? 0;
      lines.push({ key: `part:${id}`, name: COMPONENT_DEFS[id].name, need, have, left: have - need });
    }
  }
  for (const m of PROD_MATERIALS) {
    const need = cost.bill[m] ?? 0;
    if (need > 0) {
      const have = materialCount(st, m);
      lines.push({ key: `mat:${m}`, name: MATERIAL_NAMES[m], need, have, left: have - need });
    }
  }
  if (cost.raceMat > 0) {
    const have = st.race ? Math.max(0, Math.floor(st.resources.mats[st.race as RaceId] ?? 0)) : 0;
    lines.push({ key: "mat:race", name: "Race material", need: cost.raceMat, have, left: have - cost.raceMat });
  }
  return lines;
}

/** The first short line as one plain sentence (the Button Law's gate
 *  line), or null when the price is covered. */
export function firstShortLine(st: GameState, cost: ProdCost): string | null {
  const short = productionLedger(st, cost).find((l) => l.left < 0);
  if (!short) return null;
  return `Short ${-short.left} ${short.name.toLowerCase()} — the ledger above says what is missing.`;
}

function payCost(st: GameState, cost: ProdCost): void {
  const prod = ensureProduction(st);
  for (const id of COMPONENT_IDS) {
    const n = cost.parts[id] ?? 0;
    if (n > 0) prod.parts[id] = Math.max(0, (prod.parts[id] ?? 0) - n);
  }
  for (const m of PROD_MATERIALS) {
    const n = cost.bill[m] ?? 0;
    if (n > 0) debitMaterial(st, m, n);
  }
  if (cost.raceMat > 0 && st.race) {
    const mats = st.resources.mats as unknown as Record<string, number>;
    mats[st.race] = Math.max(0, Math.floor(mats[st.race] ?? 0) - cost.raceMat);
  }
}

// ---- REFINE (spec §4: refine.alloys) ---------------------------------------------------------

/** The refine rate: 2 alloys → 1 warplate (spec §4). Instant — the
 *  refinery is a conversion, not a queue (the spec times components
 *  and items, never the refine). refine.units (100 hold units → 1
 *  material) is a §5 pencil NOT adopted: the standing belt unload
 *  credits 1:1 and the standing economy is priced on it (decision D1
 *  in the checkpoint — one constant at the unload door if struck). */
export const REFINE_ALLOYS_PER_WARPLATE = 2;

export interface ProdResult {
  ok: boolean;
  error?: string;
  note?: string;
  job?: ProdJob;
}

export function refineAlloys(st: GameState, batches: number): ProdResult {
  const n = Math.max(0, Math.floor(batches) || 0);
  if (n < 1) return { ok: false, error: "Name at least one batch to refine." };
  const need = n * REFINE_ALLOYS_PER_WARPLATE;
  const alloysHave = Math.max(0, Math.floor(st.resources.alloys ?? 0));
  if (alloysHave < need) {
    return { ok: false, error: `Short ${need - alloysHave} alloys — refining ${n} warplate takes ${need} alloys; you have ${alloysHave}.` };
  }
  st.resources.alloys = alloysHave - need;
  creditMaterial(st, "warplate", n);
  return { ok: true, note: `Refined ${need} alloys into ${n} warplate.` };
}

// ---- the queue ----------------------------------------------------------------------------------

/** Jobs building at once on the line (PENCIL — Armory parity). */
export const PRODUCTION_SLOTS = 2;

function startJob(
  st: GameState,
  kind: ProdJobKind,
  ref: string,
  name: string,
  cost: ProdCost,
  minutes: number,
  now: number,
  extra?: { tier?: number; item?: SalvageItem; forgeBurn?: boolean },
): ProdResult {
  const prod = ensureProduction(st);
  resolveProductionJobs(st, now);
  if (prod.jobs.length >= PRODUCTION_SLOTS) {
    return { ok: false, error: `The line's build slots are full (${PRODUCTION_SLOTS} working) — a job has to land before another can start.` };
  }
  const short = firstShortLine(st, cost);
  if (short) return { ok: false, error: `${name} — ${short}` };
  payCost(st, cost);
  const job: ProdJob = {
    id: `prod-${prod.seq}`,
    kind,
    ref,
    name,
    startedAt: now,
    readyAt: now + Math.max(1, Math.round(minutes)) * MIN,
    ...(extra?.tier !== undefined ? { tier: extra.tier } : {}),
    ...(extra?.item ? { item: extra.item } : {}),
    ...(extra?.forgeBurn ? { forgeBurn: true } : {}),
  };
  prod.seq += 1;
  prod.jobs.push(job);
  return { ok: true, job, note: `${name} is on the line — ready in ${Math.max(1, Math.round(minutes))} minutes.` };
}

/** BUILD A COMPONENT (spec §4 bills + clocks, verbatim). */
export function startComponentJob(st: GameState, id: ComponentId, now: number, forgeBurn = false): ProdResult {
  const def = COMPONENT_DEFS[id];
  if (!def) return { ok: false, error: "No such component on the line." };
  return startJob(st, "component", id, def.name, { bill: def.bill, parts: {}, raceMat: 0 }, def.minutes, now, { forgeBurn });
}

/** BUILD A WEAPON at its wave-2 bill (components + raw, expanding to
 *  the catalogue bill exactly). Output routing (decision D3): a pack
 *  kind lands in the pack pool; any other weapon lands as a locker
 *  instance the fit doors can seat. */
export function startWeaponJob(st: GameState, weaponId: string, now: number, forgeBurn = false): ProdResult {
  const def = weaponDef(weaponId);
  const rec = WEAPON_RECIPES[weaponId];
  if (!def || !rec) return { ok: false, error: "That weapon is not built on the line." };
  return startJob(
    st,
    "weapon",
    weaponId,
    def.name,
    { bill: rec.raw, parts: rec.components, raceMat: 0 },
    rec.minutes,
    now,
    { forgeBurn },
  );
}

/** BUILD PLATING of one kind at one tier (armor.ts billPerTier × tier). */
export function startArmorJob(st: GameState, kind: ArmorKind, tier: number, now: number, forgeBurn = false): ProdResult {
  const def = armorKindDef(kind);
  const t = Math.max(1, Math.min(3, Math.floor(tier) || 0));
  if (t < 1) return { ok: false, error: "Name a plating tier — 1, 2 or 3." };
  const rec = armorRecipe(def.kind, t);
  return startJob(
    st,
    "armor",
    def.kind,
    `${def.name} plating — Tier ${t}`,
    { bill: rec.raw, parts: {}, raceMat: 0 },
    rec.minutes,
    now,
    { tier: t, forgeBurn },
  );
}

/** BUILD A MODULE: a tool-seat module (mining / salvage) or an
 *  extractor pack, at the spec's restated bills. */
export function startModuleJob(st: GameState, moduleId: ModuleBuildId, now: number, forgeBurn = false): ProdResult {
  const rec = MODULE_RECIPES[moduleId];
  if (!rec) return { ok: false, error: "That module is not built on the line." };
  return startJob(
    st,
    "module",
    moduleId,
    rec.name,
    { bill: rec.raw, parts: rec.components, raceMat: 0 },
    rec.minutes,
    now,
    { forgeBurn },
  );
}

/** BUILD A HULL on the line (spec §1 parts bill + race material kept;
 *  decision D2: she lands in the personal roster beside the yard's
 *  own builds, named by shipFromBuild as every hull is). */
export function startHullJob(st: GameState, shipClass: ShipClass, now: number, forgeBurn = false): ProdResult {
  const rec = HULL_RECIPES[shipClass];
  if (!rec) return { ok: false, error: "No such hull on the line." };
  const raceMat = SHIP_COST[shipClass]?.raceMaterial ?? 0;
  return startJob(
    st,
    "hull",
    shipClass,
    `Hull — ${shipClass}`,
    { bill: rec.raw, parts: rec.components, raceMat },
    rec.minutes,
    now,
    { forgeBurn },
  );
}

// ---- REMNANT REPAIR (40% of the build bill — salvage's law, this line's verb) ---------------------

/** The build bill a locker piece was made for (raw equivalent), or
 *  null when the line never builds its kind (a modifier part carries
 *  no build bill — lines are never built, so there is nothing to take
 *  40% of; the repair desk refuses it in plain words). */
export function buildBillForItem(item: SalvageItem): MaterialBill | null {
  switch (item.kind) {
    case "gun":
      return WEAPON_RECIPES[item.ref]?.total ?? weaponDef(item.ref)?.bill ?? null;
    case "armor": {
      const kind = armorKindDef(item.armorKind);
      return billScale(ARMOR_KIND_DEFS[kind.kind].billPerTier, Math.max(1, Math.floor(item.tier ?? 1)));
    }
    case "tool":
      if (item.ref === "mining" || item.ref === "salvage") return MODULE_RECIPES[item.ref].total;
      return null;
    default:
      return null;
  }
}

/** The repair price: 40% of the build bill, rounded up per material
 *  (spec §4: repair.remnant = 40% — the half is clean on the split,
 *  the rounding is the line's pencil). */
export const REPAIR_BILL_FRACTION = 0.4;
export function repairBillForItem(item: SalvageItem): MaterialBill | null {
  const bill = buildBillForItem(item);
  if (!bill) return null;
  return billScale(bill, REPAIR_BILL_FRACTION, true);
}

/** The repair clock: half the item's build minutes, at least one
 *  (PENCIL). */
export function repairMinutesForItem(item: SalvageItem): number {
  let build = 6;
  if (item.kind === "gun") build = WEAPON_RECIPES[item.ref]?.minutes ?? 6;
  else if (item.kind === "armor") build = 3 * Math.max(1, Math.floor(item.tier ?? 1));
  else if (item.kind === "tool") build = MODULE_RECIPES[item.ref as ModuleBuildId]?.minutes ?? 6;
  return Math.max(1, Math.round(build / 2));
}

export function itemDisplayName(item: SalvageItem): string {
  if (item.kind === "gun") return weaponDef(item.ref)?.name ?? item.ref;
  if (item.kind === "armor") return `${armorKindDef(item.armorKind).name} plating — Tier ${Math.max(0, Math.floor(item.tier ?? 0))}`;
  if (item.kind === "tool") return MODULE_RECIPES[item.ref as ModuleBuildId]?.name ?? `${item.ref} module`;
  return item.ref;
}

/** SEND A REMNANT TO THE BENCH: the piece leaves the locker (it is
 *  on the bench, not fittable) and returns WHOLE when the job lands.
 *  Gates, in order: the piece stands in the locker · it is a remnant
 *  (a whole piece needs no repair) · the line builds its kind (a
 *  price exists) · a slot is free · the stores cover 40%. */
export function startRepairJob(st: GameState, itemId: string, now: number, forgeBurn = false): ProdResult {
  const salvage = ensureSalvage(st);
  const idx = salvage.gear.findIndex((g) => g.id === itemId);
  if (idx < 0) {
    return { ok: false, error: "That piece is not in the gear locker — a fitted piece must come off her first, at the loadout." };
  }
  const item = salvage.gear[idx];
  if (!item.remnant) return { ok: false, error: `${itemDisplayName(item)} is whole — there is nothing to repair.` };
  const bill = repairBillForItem(item);
  if (!bill) {
    return { ok: false, error: `${itemDisplayName(item)} carries no build bill — the line never built its kind, so there is no 40% to charge. It works at half, as it is.` };
  }
  const name = `Repair — ${itemDisplayName(item)}`;
  const res = startJob(st, "repair", item.id, name, { bill, parts: {}, raceMat: 0 }, repairMinutesForItem(item), now, {
    tier: item.tier,
    item: { ...item },
    forgeBurn,
  });
  if (!res.ok) return res;
  // The piece is on the bench now — out of the locker until it lands.
  const after = ensureSalvage(st);
  const at = after.gear.findIndex((g) => g.id === itemId);
  if (at >= 0) after.gear.splice(at, 1);
  return res;
}

// ---- landing (resolve-on-read, the pack pattern) ---------------------------------------------------

/** Land every finished job. Idempotent; safe on any read. Returns
 *  the landed jobs' names, for receipts. The forge's heat settles at
 *  the head of the same read (settleForgeHeat), so a burn's pace is
 *  applied before its landing is judged. */
export function resolveProductionJobs(st: GameState, now: number): string[] {
  settleForgeHeat(st, now);
  const prod = ensureProduction(st);
  const landed: string[] = [];
  const still: ProdJob[] = [];
  for (const job of prod.jobs) {
    if (job.readyAt > now) {
      still.push(job);
      continue;
    }
    landed.push(job.name);
    switch (job.kind) {
      case "component": {
        prod.parts[job.ref] = (prod.parts[job.ref] ?? 0) + 1;
        break;
      }
      case "weapon": {
        if ((TURRET_PACK_KINDS as readonly string[]).includes(job.ref)) {
          const packs = turretPackStateOf(st);
          packs.packs[job.ref] = (packs.packs[job.ref] ?? 0) + 1;
          st.turretPacks = packs;
        } else {
          grantSalvageGear(st, { kind: "gun", ref: job.ref, qty: 1, remnant: false });
        }
        break;
      }
      case "armor": {
        grantSalvageGear(st, {
          kind: "armor",
          ref: "plating",
          tier: job.tier ?? 1,
          armorKind: armorKindDef(job.ref).kind,
          qty: 1,
          remnant: false,
        });
        break;
      }
      case "module": {
        if (job.ref === "extractor") {
          const packs = turretPackStateOf(st);
          packs.packs["extractor"] = (packs.packs["extractor"] ?? 0) + 1;
          st.turretPacks = packs;
        } else {
          grantSalvageGear(st, { kind: "tool", ref: job.ref, qty: 1, remnant: false });
        }
        break;
      }
      case "hull": {
        const raceId = (st.race ?? "draconians") as RaceId;
        const ship = shipFromBuild(
          {
            id: job.id,
            shipClass: job.ref as ShipClass,
            raceId,
            startedAt: job.startedAt,
            doneAt: job.readyAt,
            contributors: [],
            orderedBy: "",
            orderedByName: "",
          },
          now,
        );
        ensurePersonalShipyard(ensureWorldMap(st)).ships.push(ship);
        break;
      }
      case "repair": {
        if (job.item) {
          ensureSalvage(st).gear.push({ ...job.item, remnant: false });
        }
        break;
      }
    }
  }
  prod.jobs = still;
  return landed;
}

/** The desk's one read: parts stock + the standing queue, resolved. */
export function productionRead(st: GameState, now: number): {
  parts: { id: ComponentId; name: string; count: number }[];
  jobs: ProdJob[];
  slotsUsed: number;
  slots: number;
} {
  resolveProductionJobs(st, now);
  const prod = ensureProduction(st);
  return {
    parts: COMPONENT_IDS.map((id) => ({ id, name: COMPONENT_DEFS[id].name, count: prod.parts[id] ?? 0 })),
    jobs: prod.jobs.map((j) => ({ ...j })),
    slotsUsed: prod.jobs.length,
    slots: PRODUCTION_SLOTS,
  };
}

/** Every weapon the line builds (the catalogue minus the hero's gun). */
export function buildableWeapons(): { id: string; name: string }[] {
  return WEAPONS.filter((w) => WEAPON_RECIPES[w.id]).map((w) => ({ id: w.id, name: w.name }));
}
