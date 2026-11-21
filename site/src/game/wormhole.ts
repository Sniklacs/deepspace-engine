// ============================================================================
// THE WORMHOLE — one per world, on a clock and a budget (owner,
// Nov 21 2026 — the specs are his, verbatim in the crew checkpoint):
//
//   · She holds a MASS CAPACITY. Every pass through her spends
//     the passing ship's whole mass against it.
//   · Ships carry a MASS stat — hull + fitted modules + cargo —
//     part of their specs, read wherever ship specs read.
//   · When the budget is spent she CLOSES. She also closes on
//     her TIMER: 48 hours of life from spawn, then gone.
//   · After closing (either way): 12 hours dark. Then she
//     RESPAWNS at a different spot in the system, and the new
//     spot must be SCANNED for — she is found only by the
//     gravimetric sector scan (the negative anomaly: she
//     pushes), never on radar, never on the star map.
//   · THE STUCK RULE: if she closes with a player's ships or
//     goods inside her pocket, those ASSETS wait inside until
//     she respawns. The PLAYER is never stuck — he gets out
//     and plays on; only asset transit waits on the wormhole.
//
//   · NO NUMBERS, EVER (owner's correction, same day): players
//     see her CLASS only — Light / Heavy / Great, a spawn-scale
//     hint. Her remaining capacity and remaining life are
//     unknowable by design; the numbers in this module are
//     server truth and never ride a read.
//
// This module is the pure half: constants, generation, the ship
// mass judge, the pocket field, the marooned-ship record. The
// world file and its judges live in wormhole-ledger.ts (the
// belt-ledger pattern); persistence in store.ts; the doors in
// api.ts; the face in GroundView.
// ============================================================================

import { hash01 } from "./ground/ground-model";
import { BELT_RADIUS_M, type MiningHold, type SpaceBelt, type SpaceRock } from "./space-belts";
import { SHIP_MASS } from "./raids";
import { SECTION_M } from "./world-grid";
import type { ShipClass } from "./worldmap";
import type { ChorusGradeId } from "./war/chorus-sites";

// ---- the clock (owner's numbers) ---------------------------------------------

/** Her life from spawn: 48 hours, then she's gone. */
export const WORMHOLE_LIFE_MS = 48 * 3600_000;
/** The dark between wormholes: 12 hours. */
export const WORMHOLE_DARK_MS = 12 * 3600_000;
/** How close a ship must stand to the mouth to pass (PENCIL —
 *  the mining range is 120 m; the mouth is a big object). */
export const WORMHOLE_REACH_M = 150;

// ---- her classes (spawn scale — the ONLY number a player reads) ---------------

export type WormholeClass = "Light" | "Heavy" | "Great";

/** Her starting budget by class, in ship-mass units (PENCIL —
 *  rolled in-band per cycle, server-side only): a Light passes
 *  a few empty scouts, or ONE anything (burned whole, by the
 *  owner's pass rule); a Heavy is a working crossing; a Great
 *  is a fleet event. */
export const WORMHOLE_CLASS_BUDGET: Record<WormholeClass, { min: number; max: number }> = {
  Light: { min: 120, max: 200 },
  Heavy: { min: 500, max: 800 },
  Great: { min: 1800, max: 2600 },
};

// ---- her spots -----------------------------------------------------------------

/** Where her outside mouth stands this cycle: in one of the
 *  world's belt fields, or in the planet frame (home-anchored
 *  coords — the only frame the ground flies; a planet spot
 *  stands within ring 2 of the anchor section, findable by a
 *  scanning flight out from home). */
export type WormholeSpot =
  | { frame: "belt"; beltIndex: number; x: number; z: number }
  | { frame: "planet"; x: number; z: number };

export interface WormholeCycle {
  cycleIndex: number;
  phase: "open" | "dark";
  cls: WormholeClass;
  /** Server truth only — never read by a client surface. */
  capacityTotal: number;
  capacityLeft: number;
  spawnedAt: number;
  closesAt: number;
  darkUntil: number;
  outside: WormholeSpot;
  /** Her inside mouth, in the pocket frame. */
  inside: { x: number; z: number };
}

const wh = (worldId: string, cycleIndex: number, key: string) => hash01(`wormhole-${worldId}-${cycleIndex}:${key}`);

/** One cycle, whole — deterministic off (worldId, cycleIndex):
 *  every reader who derives her derives the same wormhole; the
 *  world file stores only the mutable truth (what's left, the
 *  phase the clock has reached). */
export function generateCycle(worldId: string, cycleIndex: number, spawnedAt: number): WormholeCycle {
  const roll = wh(worldId, cycleIndex, "cls");
  const cls: WormholeClass = roll < 0.45 ? "Light" : roll < 0.8 ? "Heavy" : "Great";
  const band = WORMHOLE_CLASS_BUDGET[cls];
  const capacityTotal = Math.round(band.min + wh(worldId, cycleIndex, "cap") * (band.max - band.min));
  let outside: WormholeSpot;
  if (wh(worldId, cycleIndex, "frame") < 0.7) {
    const beltIndex = Math.min(2, Math.floor(wh(worldId, cycleIndex, "belt") * 3));
    const a = wh(worldId, cycleIndex, "oa") * Math.PI * 2;
    const r = 500 + wh(worldId, cycleIndex, "or") * 1900;
    outside = { frame: "belt", beltIndex, x: Math.cos(a) * r, z: Math.sin(a) * r };
  } else {
    // A planet-frame spot: a section in ring 1–2 of the anchor,
    // jittered inside it (planet-frame coords: +x east, +z north;
    // a section row north of the anchor stands at negative z —
    // sectionAtPoint's own convention).
    let dc = Math.floor(wh(worldId, cycleIndex, "dc") * 5) - 2;
    let dr = Math.floor(wh(worldId, cycleIndex, "dr") * 5) - 2;
    if (dc === 0 && dr === 0) dc = 1;
    const jx = (wh(worldId, cycleIndex, "jx") - 0.5) * SECTION_M * 0.6;
    const jz = (wh(worldId, cycleIndex, "jz") - 0.5) * SECTION_M * 0.6;
    outside = { frame: "planet", x: dc * SECTION_M + jx, z: -dr * SECTION_M + jz };
  }
  const ia = wh(worldId, cycleIndex, "ia") * Math.PI * 2;
  const ir = 400 + wh(worldId, cycleIndex, "ir") * 1800;
  return {
    cycleIndex,
    phase: "open",
    cls,
    capacityTotal,
    capacityLeft: capacityTotal,
    spawnedAt,
    closesAt: spawnedAt + WORMHOLE_LIFE_MS,
    darkUntil: 0,
    outside,
    inside: { x: Math.cos(ia) * ir, z: Math.sin(ia) * ir },
  };
}

// ---- ship mass (the spec every hull carries) -----------------------------------

/** A fitted gun's mass (PENCIL). */
export const SHIP_GUN_MASS = 8;
/** Mass per fitted plating/hull tier (PENCIL). */
export const SHIP_PLATING_MASS_PER_TIER = 6;
/** Mass per unit of hold cargo (PENCIL): a full fatcat hold
 *  (25,000 units) masses 500 — a loaded fatcat is the heaviest
 *  thing that flies, hull and all. */
export const CARGO_MASS_PER_UNIT = 0.02;
/** The Doom Buggy's mass when she rides aboard (PENCIL). */
export const BUGGY_MASS = 25;

export interface ShipMassInput {
  cls: ShipClass;
  gunFitted: boolean;
  platingTier: number;
  holdUnits: number;
  buggyAboard: boolean;
}

/** A ship's mass as she stands: hull (raids' SHIP_MASS — the
 *  spec table) + her fit + her cargo + the buggy when it rides
 *  aboard. This is the number a wormhole pass spends. */
export function shipMassOf(input: ShipMassInput): number {
  const hull = SHIP_MASS[input.cls] ?? SHIP_MASS.scout;
  const fit = (input.gunFitted ? SHIP_GUN_MASS : 0) + Math.max(0, Math.floor(input.platingTier)) * SHIP_PLATING_MASS_PER_TIER;
  const cargo = Math.max(0, input.holdUnits) * CARGO_MASS_PER_UNIT;
  return Math.round(hull + fit + cargo + (input.buggyAboard ? BUGGY_MASS : 0));
}

// ---- the pocket ------------------------------------------------------------------

/** THE POCKET FIELD'S COMPOSITION — CONTENTS: PENCIL, AWAITING
 *  HANS (Nov 21 2026: the pocket's contents are under his
 *  active deliberation — "special, valuable, worth fighting
 *  over, but not the whole game"). This table is the ONE place
 *  the placeholder composition lives: derelict fields in the
 *  current belt/salvage grain (embers/alloys, the standard
 *  hold), so his ruling swaps the contents in a single edit.
 *  No special prize, no new resource stands here. */
/** THE POCKET'S SALVAGE TIER (owner, Nov 21 2026 ~12:22 EST):
 *  the TOP tier. His words: wormholes "carry the richest material,
 *  they carry the rarest drops of modules and equipment" — the
 *  pocket's salvage is the rarest tier in the game, and this flag
 *  is where that truth lives: the modifier crew's pocket
 *  drop-table hook plugs into POCKET_SALVAGE_TIER. The composition
 *  numbers in POCKET_FIELD_SPEC stay placeholder (existing belt
 *  grain) until that table lands — the TIER is ruled, the table
 *  is the follow-on. */
export const POCKET_SALVAGE_TIER = "rarest" as const;

/** THE POCKET'S CHORUS (owner, Nov 21 2026 ~12:22 EST): the
 *  strongest the game's Chorus roster supports — the top grade
 *  of CHORUS_GRADES (war/chorus-sites.ts), the devil's price for
 *  the devil's playground. NAMED GAP: this build spawns no pocket
 *  defenders — the pocket today is a derelict field flown on the
 *  belt machinery, with no combat in it. Chorus defense of the
 *  pocket is a follow-on build; it reads this constant, and the
 *  balance shape is already the owner's: the riches are NOT
 *  thinned — the balance is the danger itself (this grade), the
 *  mass capacity, the 48 h close, and marooning. */
export const POCKET_CHORUS_GRADE: ChorusGradeId = 5;

export const POCKET_FIELD_SPEC = {
  salvageTier: POCKET_SALVAGE_TIER,
  chorusGrade: POCKET_CHORUS_GRADE,
  rockCount: 18,
  yieldMin: 900,
  yieldMax: 3500,
  radiusMin: 300,
  radiusMax: 2400,
} as const;

const DERELICT_A = ["Chorus Derelict", "Dead Hauler", "Drift Hulk", "Cold Wreck", "Silent Freighter", "Choir Hulk"];

/** The pocket beyond the wormhole: one persistent field per
 *  world — a SpaceBelt-shaped salvage field, flown with the
 *  belt machinery (the existing engine, no new one). Its rocks
 *  are derelicts (kind "mining": worked from a ship in place);
 *  their wear is shared world truth in the wormhole file. */
export function pocketField(worldId: string): SpaceBelt {
  const id = `pocket-${worldId}`;
  const rocks: SpaceRock[] = [];
  for (let i = 0; i < POCKET_FIELD_SPEC.rockCount; i++) {
    const a = hash01(`${id}:d${i}:a`) * Math.PI * 2;
    const r = POCKET_FIELD_SPEC.radiusMin + hash01(`${id}:d${i}:r`) * (POCKET_FIELD_SPEC.radiusMax - POCKET_FIELD_SPEC.radiusMin);
    rocks.push({
      id: `${id}-d${i}`,
      kind: "mining",
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      yieldTotal: POCKET_FIELD_SPEC.yieldMin + Math.floor(hash01(`${id}:d${i}:y`) * (POCKET_FIELD_SPEC.yieldMax - POCKET_FIELD_SPEC.yieldMin)),
      yieldKind: hash01(`${id}:d${i}:k`) > 0.45 ? "alloys" : "embers",
      name: `${DERELICT_A[i % DERELICT_A.length]} ${i + 1}`,
    });
  }
  return { id, worldId, index: -1, name: "The Pocket", rocks };
}

/** Is this belt session the pocket? (The pocket rides the belt
 *  machinery under its own belt id.) */
export function isPocketBelt(belt: SpaceBelt | null | undefined): boolean {
  return !!belt && belt.id.startsWith("pocket-");
}

// ---- the marooned ship's record (his save's truth) -------------------------------

/** A player's ship standing inside the pocket — written on the
 *  pass in, kept current while she works inside, cleared on the
 *  pass out. It rides his save (GameState.wormholePocketShip,
 *  the vehicleMachines pattern: sanitized at the write and at
 *  every read). While it stands, the ship is IN — marooned
 *  when the wormhole is dark, working when she's open. */
export interface PocketShipRecord {
  shipClass: ShipClass;
  /** Her stand in the pocket frame. */
  x: number;
  z: number;
  /** What she carries — the goods are inside with her. */
  hold: MiningHold;
  enteredAt: number;
  /** The cycle she entered on (the record's age, not a clock
   *  any surface reads as a countdown). */
  cycleIndex: number;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function sanitizePocketShip(raw: unknown): PocketShipRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.shipClass !== "string" || !isNum(o.x) || !isNum(o.z)) return null;
  const holdRaw = (o.hold ?? {}) as Record<string, unknown>;
  const hold: MiningHold = {
    units: isNum(holdRaw.units) ? Math.max(0, holdRaw.units) : 0,
    embers: isNum(holdRaw.embers) ? Math.max(0, holdRaw.embers) : 0,
    alloys: isNum(holdRaw.alloys) ? Math.max(0, holdRaw.alloys) : 0,
  };
  return {
    shipClass: o.shipClass as ShipClass,
    x: Math.max(-BELT_RADIUS_M, Math.min(BELT_RADIUS_M, o.x)),
    z: Math.max(-BELT_RADIUS_M, Math.min(BELT_RADIUS_M, o.z)),
    hold,
    enteredAt: isNum(o.enteredAt) ? o.enteredAt : 0,
    cycleIndex: isNum(o.cycleIndex) ? Math.floor(o.cycleIndex) : 0,
  };
}
