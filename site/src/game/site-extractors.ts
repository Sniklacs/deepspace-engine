// ============================================================================
// SITE EXTRACTORS — the machine a hero plants on a deposit (Site Build
// Phase 2; design: files/extractor-design-2026-11-06/spec-sheet.md, hero
// plate heart-approved by Hans Nov 6 2026).
//
// THE MACHINE. A pump-tower rig on four skid legs: drill ram at center,
// ember hopper on one flank, an open SIX-CELL battery rack on the other.
// It pulls yield out of a deposit into its hopper; the hopper offloads
// to the SITE POOL when the colony works the site (any site verb — the
// hands carting the dig is the fiction), and the pool hauls home on
// supply runs. It is never a gun (spec): it stands inside the site's
// turret umbrella or it stands exposed — the player's problem, by design.
//
// POWER (Hans's lean, spec sheet): BATTERY PACKS, not supplies — one
// pack per 2 working hours at base (PENCIL), six cells in the rack
// (≈12 h on a full rack). Charge burns ONLY while the machine works
// (idle trickle ≈ 0, spec): the tick burns the feeding cell's span
// hour by hour and seats the next cell when one empties.
//
// WEAR (spec): climbs while working only. At half wear the machine
// pulls slower (×0.6, PENCIL). At full wear it stops BEFORE it breaks
// — seized. Routine service = one MECHANIC PACK, wear back to clean.
// A seized machine is too big for a routine pack: an ADVANCED MECHANIC
// PACK (skmech) covers it. One pack economy with vehicle field refits.
//
// THE SETUP GATE (Hans's amendment): no drain before the work's setup
// completes (works.setupUntil, stamped at the first visit). RIDE IT
// OUT: no forced run timer anywhere — a machine works until its cells,
// its hopper, its wear, or the site's own capacity stops it.
//
// EXTRACTION RESEARCH (Hans's doctrine): three gains — EFFICIENCY
// (hours per pack), PULL RATE, CAPACITY (hopper size) — as tiers of the
// Extraction line (research.ts EXTRACTION_TREE); the numbers live in
// EXTRACTION_GAINS below, one table for the tick and the Lab's NOW→NEXT.
//
// THE MODIFIER LINE (Hans's doctrine: modifiers attach to equipment,
// never heroes): each machine carries ONE fitted part from
// EXTRACTOR_MODIFIERS — a small first catalogue, PROPOSED (pencil).
// Fitting is a configuration, not a consumable (the EVE fit pattern of
// the vehicle loadouts): parts are not inventory in v1; whether they
// become lootable items is Hans's later call.
//
// THE TICK CONTRACT: the tick is LAZY (the advance pattern) and needs
// the world's remaining capacity, which only the API layer may read —
// so api.ts settles a site's extractors (tickExtractors with the
// ecology budget, then applySpend) BEFORE every extractor verb and on
// enter/leave. Verbs here act on settled state. The tick never pulls
// before setup, never past the site's remaining capacity, never past
// the hopper, and stops mid-window when the charge runs out.
// ============================================================================

import type { GameState, Zone } from "./types";
import { MODIFIER_CATALOGUE, extractorHostRef, looseParts, modifierDef, partFittedOn } from "./modifiers";
import { consumeCarriedExtractorPack } from "./extractor-pack";
import { extractionLevel } from "./research";
import type { SectionDepositKind } from "./site-sections";
import { siteGroundDeposits } from "./site-ground";
import {
  currentVisit,
  ensureSiteWorks,
  sitePoolCredit,
  siteWorksOf,
  type SiteExtractor,
  type SiteWorks,
} from "./site-works";

// ---- pencils (every number Hans's pen may settle) ---------------------------

/** Cells in the open rack (the design's six-cell rack). */
export const EXTRACTOR_RACK_CELLS = 6;
/** Base pull: site-capacity units per working hour (PENCIL — roughly a
 *  slow, steady expedition team that never sleeps). */
export const EXTRACTOR_PULL_PER_HOUR = 1.2;
/** Hopper size in pulled units at research level 0 (PENCIL — ~10
 *  working hours at base pull: a base machine fills its hopper just
 *  before its first full rack dies, so the emptying rhythm is learned
 *  on the first visit cycle; capacity research stretches it). */
export const EXTRACTOR_HOPPER_UNITS = 12;
/** Wear per working hour (PENCIL — 50 working hours to full wear). */
export const EXTRACTOR_WEAR_PER_HOUR = 2;
/** Pull multiplier at half wear or worse (spec: "pulls slower"). */
export const EXTRACTOR_WORN_PULL_MULT = 0.6;
/** How close the hero must stand to a deposit to plant (meters). */
export const EXTRACTOR_PLANT_RANGE_M = 14;

/** The three research gains by Extraction level (0..4) — ONE table for
 *  the tick and the Lab's NOW → NEXT (research.ts carries the line). */
export interface ExtractionGains {
  /** Working hours one battery pack carries. */
  hoursPerPack: number;
  /** Pull-rate multiplier. */
  pullMult: number;
  /** Hopper-size multiplier. */
  hopperMult: number;
}
export const EXTRACTION_GAINS: readonly ExtractionGains[] = [
  { hoursPerPack: 2, pullMult: 1, hopperMult: 1 },
  { hoursPerPack: 2.5, pullMult: 1, hopperMult: 1 },
  { hoursPerPack: 2.5, pullMult: 1.35, hopperMult: 1 },
  { hoursPerPack: 2.5, pullMult: 1.35, hopperMult: 1.6 },
  { hoursPerPack: 3, pullMult: 1.6, hopperMult: 2.2 },
];
export function extractionGains(level: number): ExtractionGains {
  return EXTRACTION_GAINS[Math.max(0, Math.min(EXTRACTION_GAINS.length - 1, level))];
}
export function extractorHopperUnits(level: number): number {
  return EXTRACTOR_HOPPER_UNITS * extractionGains(level).hopperMult;
}

/** Yield per pulled capacity unit, by deposit kind (PENCILS). Embers
 *  scale with the zone's own richness anchor (emberYield, the midpoint
 *  an expedition's scientist-share is priced off); the rare kinds pay
 *  in fractions that accumulate in the hopper/pool and floor at haul. */
export function extractorYieldPerUnit(zone: Zone, kind: SectionDepositKind): number {
  switch (kind) {
    case "embers":
      return zone.emberYield / 5;
    case "relic-dust":
      return 2;
    case "chipsets":
      return 0.03;
    case "warplate":
      return 0.06;
    case "relic-core":
      return 0.012;
  }
}

// ---- the modifier line (PROPOSED catalogue — pencil) -------------------------

export interface ExtractorModifier {
  id: string;
  name: string;
  blurb: string;
  /** Ember-deposit yield multiplier. */
  emberYieldMult: number;
  /** Pull-rate multiplier. */
  pullMult: number;
  /** Hours-per-pack multiplier (the cell rack's gift). */
  cellMult: number;
  /** Wear-rate multiplier. */
  wearMult: number;
}
/** The catalogue's extractor defs, in the machine engine's shape —
 *  DERIVED from game/modifiers.ts (Nov 21 2026): the modifier
 *  catalogue is the single source for these numbers; this table is
 *  its read for the tick. */
export const EXTRACTOR_MODIFIERS: readonly ExtractorModifier[] = MODIFIER_CATALOGUE
  .filter((d) => d.hosts.includes("extractor"))
  .map((d) => ({
    id: d.id,
    name: d.name,
    blurb: d.line,
    emberYieldMult: d.effect.emberYieldMult ?? 1,
    pullMult: d.effect.pullMult ?? 1,
    cellMult: d.effect.cellMult ?? 1,
    wearMult: d.effect.wearMult ?? 1,
  }));
export function extractorModifier(id: string | null): ExtractorModifier | null {
  if (!id) return null;
  return EXTRACTOR_MODIFIERS.find((m) => m.id === id) ?? null;
}

// ---- the read model -----------------------------------------------------------

export type ExtractorStatus = "working" | "idle" | "starved" | "seized";

/** The machine's state, in the design's words (working / idle /
 *  starved) plus the seized stop the spec's wear model implies. `siteSpent`
 *  is the caller's ecology read: a spent site idles its machines. */
export function extractorStatus(
  ex: SiteExtractor,
  works: SiteWorks,
  now: number,
  siteSpent = false,
): ExtractorStatus {
  if (ex.wear >= 100) return "seized";
  if (works.setupUntil != null && now < works.setupUntil) return "idle";
  if (ex.cells <= 0) return "starved";
  if (siteSpent) return "idle";
  // Hopper full: the caller passes the colony level via works? — the
  // hopper cap needs the research level; status reads it off the
  // buffer against the BASE cap only when level is unknown to this
  // pure read — the bench composes the level-aware read itself.
  return "working";
}

/** Level-aware hopper check (the bench and the tick share it). */
export function extractorHopperFull(ex: SiteExtractor, level: number): boolean {
  return ex.bufferUnits >= extractorHopperUnits(level) - 1e-9;
}

/** Working hours of charge left in the seated cells (derived: whole
 *  cells behind the feeding one, plus the feeding cell's unburned
 *  span — all at the colony's current efficiency + fitted rack part). */
export function extractorChargeHoursLeft(ex: SiteExtractor, level: number): number {
  if (ex.cells <= 0) return 0;
  const mod = extractorModifier(ex.modifier);
  const span = extractionGains(level).hoursPerPack * (mod?.cellMult ?? 1);
  return Math.max(0, (ex.cells - 1) * span + (span - ex.cellBurnH));
}

// ---- the tick ------------------------------------------------------------------

export interface ExtractorTickResult {
  /** Site-capacity units pulled across all machines (the API spends
   *  exactly this from the world ecology). */
  spentCapacity: number;
  /** True when any machine's state moved (yield, burn, wear, offload). */
  settled: boolean;
}

/** Offload one machine's hopper into the site pool. */
function offloadHopper(works: SiteWorks, ex: SiteExtractor, now: number): boolean {
  let moved = false;
  for (const [kind, qty] of Object.entries(ex.buffer)) {
    if (qty && qty > 0) {
      sitePoolCredit(works.pool, kind, qty, "extraction", now);
      moved = true;
    }
  }
  ex.buffer = {};
  ex.bufferUnits = 0;
  return moved;
}

/** Settle every extractor on a site from its watermark to `now`,
 *  against the site's remaining capacity budget. Mutates the works
 *  record. The API calls this inside the world-sites transaction's
 *  shadow (read budget → tick → applySpend) before extractor verbs. */
export function tickExtractors(
  state: GameState,
  zone: Zone,
  now: number,
  capacityBudget: number,
  opts?: {
    /** The ground's richness at this moment (living-sites'
     *  richnessNow — the life factor riding its fluctuation
     *  cycle); scales the EMBER line only, the expedition shape:
     *  pay scales, the capacity spend does not. Default 1. */
    richnessMult?: number;
    /** site-hazard's wear multiplier (2 on uncovered hazard
     *  ground, Phase 5). Default 1. */
    wearMult?: number;
  },
): ExtractorTickResult {
  const works = siteWorksOf(state, zone.id);
  if (!works || works.extractors.length === 0) return { spentCapacity: 0, settled: false };
  const level = extractionLevel(state.techsResearched ?? []);
  const gains = extractionGains(level);
  const deposits = siteGroundDeposits(zone);
  let budget = Math.max(0, capacityBudget);
  let spent = 0;
  let settled = false;

  for (const ex of works.extractors) {
    // The hopper offloads whenever the colony works the site (any tick
    // driven by an owner verb) — the hands cart the dig to the pool.
    if (offloadHopper(works, ex, now)) settled = true;

    const from = Math.max(ex.lastTickAt, ex.plantedAt, works.setupUntil ?? 0);
    ex.lastTickAt = Math.max(ex.lastTickAt, now);
    if (now <= from) continue;
    if (ex.wear >= 100) continue; // seized: stopped before it broke
    if (ex.cells <= 0) continue; // starved

    const mod = extractorModifier(ex.modifier);
    const pullRate =
      EXTRACTOR_PULL_PER_HOUR *
      gains.pullMult *
      (mod?.pullMult ?? 1) *
      (ex.wear >= 50 ? EXTRACTOR_WORN_PULL_MULT : 1);
    const span = gains.hoursPerPack * (mod?.cellMult ?? 1);
    const chargeLeftH = (ex.cells - 1) * span + Math.max(0, span - ex.cellBurnH);
    const windowH = (now - from) / 3_600_000;
    const chargeH = Math.min(windowH, chargeLeftH);
    const hopperRoom = Math.max(0, extractorHopperUnits(level) - ex.bufferUnits);
    const wanted = chargeH * pullRate;
    const pulled = Math.min(wanted, budget, hopperRoom);
    if (pulled <= 0) continue;

    const workedH = pulled / pullRate;
    // Burn the charge: the feeding cell empties span by span, the next
    // seats in — the pack count is physical, the burn is the fuel. A
    // remainder under a nanohour counts as emptied (float hygiene: a
    // hair of charge must not leave a phantom cell seated forever).
    let burn = workedH;
    while (burn > 0 && ex.cells > 0) {
      const roomInCell = span - ex.cellBurnH;
      if (burn < roomInCell - 1e-9) {
        ex.cellBurnH += burn;
        burn = 0;
      } else {
        burn -= roomInCell;
        ex.cells -= 1;
        ex.cellBurnH = 0;
      }
    }
    ex.wear = Math.min(
      100,
      ex.wear + workedH * EXTRACTOR_WEAR_PER_HOUR * (mod?.wearMult ?? 1) * (opts?.wearMult ?? 1),
    );
    const dep = deposits[ex.depositIdx];
    if (dep) {
      const yieldMult = dep.kind === "embers" ? (mod?.emberYieldMult ?? 1) : 1;
      const y =
        pulled *
        extractorYieldPerUnit(zone, dep.kind) *
        yieldMult *
        (dep.kind === "embers" ? (opts?.richnessMult ?? 1) : 1);
      if (y > 0) ex.buffer[dep.kind] = (ex.buffer[dep.kind] ?? 0) + y;
    }
    ex.bufferUnits += pulled;
    ex.pulledTotal += pulled;
    budget -= pulled;
    spent += pulled;
    settled = true;
  }
  return { spentCapacity: spent, settled };
}

// ---- the verbs (all hands-on: the open visit is the gate) ----------------------

export type ExtractorVerbResult =
  | { ok: true; extractor?: SiteExtractor }
  | { ok: false; error: string };

function visitWorks(state: GameState, zone: Zone, now: number): { works: SiteWorks } | { error: string } {
  const visit = currentVisit(state);
  if (!visit || visit.zoneId !== zone.id) {
    return { error: "You have to be standing on this site's ground to work its machines." };
  }
  return { works: ensureSiteWorks(state, zone.id, now) };
}

function findExtractor(state: GameState, zoneId: string, extractorId: string): SiteExtractor | null {
  return siteWorksOf(state, zoneId)?.extractors.find((e) => e.id === extractorId) ?? null;
}

/** Plant an extractor at a deposit, in person (the hero stands at the
 *  deposit — the verb checks the range). One machine per deposit. */
export function plantExtractor(
  state: GameState,
  zone: Zone,
  depositIdx: number,
  at: { x: number; z: number },
  now: number,
): ExtractorVerbResult {
  const gate = visitWorks(state, zone, now);
  if ("error" in gate) return { ok: false, error: gate.error };
  const deposits = siteGroundDeposits(zone);
  const dep = deposits[depositIdx];
  if (!dep) return { ok: false, error: "There is no deposit there to work." };
  if (gate.works.extractors.some((e) => e.depositIdx === depositIdx)) {
    return { ok: false, error: "That deposit already carries a machine — one extractor per deposit." };
  }
  const d = Math.hypot(at.x - dep.x, at.z - dep.z);
  if (d > EXTRACTOR_PLANT_RANGE_M) {
    return { ok: false, error: `Stand at the deposit to plant — you are ${Math.round(d)} m off it.` };
  }
  // THE PACK IS THE PRICE (owner, Nov 12 2026): a machine stands here
  // because a built EXTRACTOR PACK rode here on a vehicle's rack —
  // the pack is what he carries instead of magic. No carried pack, no
  // planting; the refusal names the whole road (build → load → fly).
  // The spend happens here, after every other gate has passed, so a
  // refused planting never eats a pack.
  if (!consumeCarriedExtractorPack(state)) {
    return {
      ok: false,
      error: "No extractor pack aboard — build one in the Armory, load it onto the ship's rack, and fly it out here.",
    };
  }
  const ex: SiteExtractor = {
    id: `ex-${zone.id}-${depositIdx}`,
    depositIdx,
    x: dep.x,
    z: dep.z,
    plantedAt: now,
    cells: 0,
    cellBurnH: 0,
    lastTickAt: now,
    wear: 0,
    modifier: null,
    buffer: {},
    bufferUnits: 0,
    pulledTotal: 0,
  };
  gate.works.extractors.push(ex);
  return { ok: true, extractor: ex };
}

/** Seat battery packs from the colony's stores into the rack. */
export function loadExtractorCells(
  state: GameState,
  zone: Zone,
  extractorId: string,
  count: number,
  now: number,
): ExtractorVerbResult {
  const gate = visitWorks(state, zone, now);
  if ("error" in gate) return { ok: false, error: gate.error };
  const ex = findExtractor(state, zone.id, extractorId);
  if (!ex) return { ok: false, error: "That machine is not standing here." };
  const want = Math.max(0, Math.floor(count));
  const room = EXTRACTOR_RACK_CELLS - ex.cells;
  if (room <= 0) return { ok: false, error: "The rack is full — six cells, no more seats." };
  const held = Math.floor(state.resources.battery ?? 0);
  const n = Math.min(want, room, held);
  if (n <= 0) {
    return {
      ok: false,
      error: `No battery packs to seat — the rack wants packs and home holds ${held}.`,
    };
  }
  state.resources.battery -= n;
  if (ex.cells === 0) ex.cellBurnH = 0; // a fresh rack starts on a fresh cell
  ex.cells += n;
  ex.lastTickAt = Math.max(ex.lastTickAt, now);
  return { ok: true, extractor: ex };
}

/** Service a machine with the pack economy: ROUTINE (mechkit) cleans
 *  any wear short of seized; a SEIZED machine needs the ADVANCED pack
 *  (skmech). Either way a spent pack brings wear back to clean (spec). */
export function serviceExtractor(
  state: GameState,
  zone: Zone,
  extractorId: string,
  grade: "routine" | "major",
  now: number,
): ExtractorVerbResult {
  const gate = visitWorks(state, zone, now);
  if ("error" in gate) return { ok: false, error: gate.error };
  const ex = findExtractor(state, zone.id, extractorId);
  if (!ex) return { ok: false, error: "That machine is not standing here." };
  if (ex.wear <= 0) return { ok: false, error: "The machine is clean — no service to spend a pack on." };
  if (grade === "routine" && ex.wear >= 100) {
    return { ok: false, error: "She's seized — too big for a routine pack. An advanced mechanic pack covers it." };
  }
  const key = grade === "routine" ? "mechkit" : "skmech";
  const held = Math.floor((state.resources as unknown as Record<string, number>)[key] ?? 0);
  if (held <= 0) {
    return {
      ok: false,
      error: grade === "routine"
        ? "No mechanic packs in stores — servicing draws one."
        : "No advanced mechanic packs in stores — a seized machine draws one.",
    };
  }
  (state.resources as unknown as Record<string, number>)[key] = held - 1;
  ex.wear = 0;
  ex.lastTickAt = Math.max(ex.lastTickAt, now);
  return { ok: true, extractor: ex };
}

/** Fit (or clear) the machine's modifier-line part. A configuration,
 *  not a consumable — fitting is free while you stand at the machine. */
export function fitExtractorModifier(
  state: GameState,
  zone: Zone,
  extractorId: string,
  modifierId: string | null,
  now: number,
): ExtractorVerbResult {
  const gate = visitWorks(state, zone, now);
  if ("error" in gate) return { ok: false, error: gate.error };
  const ex = findExtractor(state, zone.id, extractorId);
  if (!ex) return { ok: false, error: "That machine is not standing here." };
  if (modifierId !== null && !extractorModifier(modifierId)) {
    return { ok: false, error: "No such part on the modifier line." };
  }
  ex.modifier = modifierId;
  return { ok: true, extractor: ex };
}

/** Pick the machine up (spec: "moving it means picking it up and
 *  planting it again"). The hopper offloads to the pool first; whole
 *  unburned packs come back to stores, the partial pack is spent. */
export function uprootExtractor(
  state: GameState,
  zone: Zone,
  extractorId: string,
  now: number,
): ExtractorVerbResult {
  const gate = visitWorks(state, zone, now);
  if ("error" in gate) return { ok: false, error: gate.error };
  const works = gate.works;
  const idx = works.extractors.findIndex((e) => e.id === extractorId);
  if (idx < 0) return { ok: false, error: "That machine is not standing here." };
  const ex = works.extractors[idx];
  offloadHopper(works, ex, now);
  // Whole unburned packs come back; the feeding cell is spent.
  const wholeBack = Math.max(0, ex.cells - (ex.cellBurnH > 0 ? 1 : 0));
  if (wholeBack > 0) state.resources.battery += wholeBack;
  works.extractors.splice(idx, 1);
  return { ok: true };
}
/** Fit (or clear) an extractor's line FROM THE HOLD: the machine's
 *  standing verb (site-extractors) moves the slot; this door feeds it
 *  from the colony's parts. Fitting consumes the loose part carrying
 *  exactly that line; clearing returns any fitted part to cargo. A
 *  fit standing from the configuration era (no part record) clears
 *  clean — grandfathered, nothing is stranded. */
export function fitExtractorFromHold(
  state: GameState,
  zone: Zone,
  extractorId: string,
  modifierId: string | null,
  now: number,
): { ok: true } | { ok: false; error: string } {
  const host = extractorHostRef(zone.id, extractorId);
  if (modifierId === null) {
    const res = fitExtractorModifier(state, zone, extractorId, null, now);
    if (!res.ok) return res;
    const standing = partFittedOn(state, host);
    if (standing) standing.fittedTo = null;
    return { ok: true };
  }
  const def = modifierDef(modifierId);
  if (!def || !def.hosts.includes("extractor")) {
    return { ok: false, error: "No such part on the modifier line." };
  }
  const part = looseParts(state).find(
    (p) => p.lines.length === 1 && p.lines[0] === modifierId,
  );
  if (!part) {
    return {
      ok: false,
      error: `No ${def.name} in the hold — modifier parts come from salvage: Chorus sites and belt rocks.`,
    };
  }
  const res = fitExtractorModifier(state, zone, extractorId, modifierId, now);
  if (!res.ok) return res;
  const standing = partFittedOn(state, host);
  if (standing) standing.fittedTo = null;
  part.fittedTo = { ...host };
  return { ok: true };
}

