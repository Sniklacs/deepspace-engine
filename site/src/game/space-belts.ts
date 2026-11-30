// ============================================================================
// SPACE BELTS — the asteroid fields of the sealed system (space chapter,
// Phases 2–3, owner Nov 8 2026: "Go ahead and put the belts in — the
// mining asteroids — in right now… Let's take it all FULL BORE").
//
// GEOGRAPHY, NOT CONTENT: a belt is a deterministic seeded field off
// its (worldId, beltIndex) — the same belt, with the same rocks in the
// same places, for every player who ever climbs to orbit over that
// world (satellite honesty: belts are public geography, like sites).
// Nothing here is stored per-player except the WORK: a rock's remaining
// yield is shared world truth the way a site's life is (living-sites),
// and it rides the same wear mathematics — richnessNow's breathing
// cycle and the spent floor — so a belt and a site are one economy
// wearing two skies.
//
// TWO ROCK CLASSES, the owner's shape:
//   · MINING ROCKS — the many small ones. Worked by a ship in place
//     (Phase 3), never landed on.
//   · VICTOR ROCKS — the few large ones (owner's exact words, Nov 8
//     2026: "Victor Rocks"). LANDABLE GROUND (Phase 4): a battlefield
//     with a far side. This module names and places them; the ground
//     itself is Phase 4's build.
//
// THE FLEET IS THE MANUFACTURED ROSTER (owner's constraint): a mining
// run's hold is SHIP_LOOT_CAP of the class flown (raids.ts) — the
// fatcat's 25,000 is the ore truck it was already built to be. No
// parallel space fleet, no new currency: yields pay in the economy's
// own kinds (embers + alloys, the ship-cost ledger's own appetite).
// ============================================================================

import { hash01 } from "./ground/ground-model";
import { cycleFactor, RICHNESS_FLOOR } from "./living-sites";
import { SHIP_LOOT_CAP, SHIP_TROOP_CAP } from "./raids";
import type { ShipClass } from "./worldmap";
import type { ShipState } from "./ground/ship-flight";

// ---- the fields ---------------------------------------------------------------

/** Belts per world (PENCIL — "a damn few", his words). */
export const BELTS_PER_WORLD = 3;
/** Rocks per belt: mining rocks are the many, Victors the few. */
export const MINING_ROCKS_PER_BELT = 24;
export const VICTOR_ROCKS_PER_BELT = 3;
/** A belt's working radius in the belt frame, meters (PENCIL). A
 *  ship "at" a rock works it from inside MINING_RANGE_M. */
export const BELT_RADIUS_M = 2600;
export const MINING_RANGE_M = 120;

/** A rock's yield kinds — the economy's own, no parallel currency.
 *  Plasma rides as a TRACE kind in the deep belt only (wave 3). */
export type RockYieldKind = "embers" | "alloys" | "plasma";

/** THE BELT LEANS (wave 3, spec §4: belts differentiate — spread, but
 *  each kind best at its signature). The metal (alloys) share of a
 *  belt's mining rocks, by belt index: the NEAR belt leans EMBERS
 *  (30% metal), the MID belt is the WARPLATE FEED (65% metal — metal
 *  rocks refine to warplate), the DEEP belt runs mixed (50%) and
 *  carries the plasma traces. PENCILS — the thresholds below are
 *  1 − share, read against the rock's own kind hash. */
export const BELT_METAL_THRESHOLD: readonly number[] = [0.7, 0.35, 0.5];
/** The deep belt's plasma trace: this share of its mining rocks are
 *  plasma-veined (spec §5 item 23's pencil: 1 rock in 12, thin). */
export const DEEP_PLASMA_TRACE_SHARE = 1 / 12;

export interface SpaceRock {
  /** Stable id: beltId + index. */
  id: string;
  kind: "mining" | "victor";
  /** Position in the belt frame (meters from the belt's heart). */
  x: number;
  z: number;
  /** The rock's whole yield when fresh, in hold units (PENCIL scale). */
  yieldTotal: number;
  /** What a worked unit pays in — embers for ember-veined rock,
   *  alloys for metal rock. One kind per rock: a rock is one dig. */
  yieldKind: RockYieldKind;
  /** Display name (belt name + designation). */
  name: string;
}

export interface SpaceBelt {
  id: string;
  worldId: string;
  index: number;
  name: string;
  rocks: SpaceRock[];
}

const BELT_NAME_A = ["Ember", "Ash", "Rust", "Cinder", "Thorn", "Gale", "Iron", "Sable"];
const BELT_NAME_B = ["Reach", "Drift", "Scatter", "Field", "Shoal", "Veil", "Teeth", "Crown"];

/** One belt, whole — deterministic off (worldId, index): every
 *  player over this world reads the same field. */
export function spaceBelt(worldId: string, index: number): SpaceBelt {
  const id = `belt-${worldId}-${index}`;
  const name = `${BELT_NAME_A[Math.floor(hash01(`${id}:na`) * BELT_NAME_A.length)]} ${BELT_NAME_B[Math.floor(hash01(`${id}:nb`) * BELT_NAME_B.length)]}`;
  const rocks: SpaceRock[] = [];
  const metalThreshold = BELT_METAL_THRESHOLD[Math.max(0, Math.min(BELTS_PER_WORLD - 1, index))] ?? 0.5;
  const deep = index === BELTS_PER_WORLD - 1;
  for (let i = 0; i < MINING_ROCKS_PER_BELT; i++) {
    const a = hash01(`${id}:m${i}:a`) * Math.PI * 2;
    const r = 300 + hash01(`${id}:m${i}:r`) * (BELT_RADIUS_M - 300);
    const metal = hash01(`${id}:m${i}:k`) > metalThreshold;
    // THE PLASMA TRACE (wave 3): in the deep belt alone, a thin share
    // of rocks are plasma-veined — the Arkonor-class trace outside
    // the pocket. Yield follows danger: the deep belt is the far one.
    const plasmaTrace = deep && hash01(`${id}:m${i}:p`) < DEEP_PLASMA_TRACE_SHARE;
    rocks.push({
      id: `${id}-m${i}`,
      kind: "mining",
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      yieldTotal: 900 + Math.floor(hash01(`${id}:m${i}:y`) * 2600),
      yieldKind: plasmaTrace ? "plasma" : metal ? "alloys" : "embers",
      name: `${name} ${i + 1}`,
    });
  }
  for (let i = 0; i < VICTOR_ROCKS_PER_BELT; i++) {
    const a = hash01(`${id}:v${i}:a`) * Math.PI * 2;
    const r = 500 + hash01(`${id}:v${i}:r`) * (BELT_RADIUS_M - 700);
    rocks.push({
      id: `${id}-v${i}`,
      kind: "victor",
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      yieldTotal: 6000 + Math.floor(hash01(`${id}:v${i}:y`) * 6000),
      yieldKind: hash01(`${id}:v${i}:k`) > 0.5 ? "alloys" : "embers",
      name: `Victor ${name} ${["I", "II", "III"][i]}`,
    });
  }
  return { id, worldId, index, name, rocks };
}

/** Every belt over a world, in order. */
export function beltsOfWorld(worldId: string): SpaceBelt[] {
  return Array.from({ length: BELTS_PER_WORLD }, (_, i) => spaceBelt(worldId, i));
}

// ---- the wear: one economy, two skies -----------------------------------------

/** A rock's life in the site pattern: worked units against its whole,
 *  on the living-sites wear clock. Rocks carry no birth/death of their
 *  own in v1 — the wear fraction is the life (named seam: site lives
 *  retire; a rock at the floor is "spent" until the owner's recovery
 *  word — richnessNow's FLOOR is its read meanwhile). */
export interface RockLife {
  workedUnits: number;
}

/** The rock's richness RIGHT NOW: the wear factor riding the same
 *  ±25% / 6 h breathing cycle richnessNow reads for sites — the same
 *  math, imported, never re-derived: one economy, two skies. */
export function rockRichnessNow(rock: SpaceRock, life: RockLife | null | undefined, now: number): number {
  const remaining = life ? Math.max(0, 1 - life.workedUnits / Math.max(1, rock.yieldTotal)) : 1;
  if (life && remaining <= 0) return RICHNESS_FLOOR;
  return rockWearFactor(remaining) * cycleFactor(rock.id, now);
}

/** The wear curve for rocks, on the site pattern's own constants:
 *  richnessFactor's line — FLOOR + (CEILING − FLOOR) × remaining,
 *  with the same 0.6 floor living-sites rules (RICHNESS_FLOOR). A
 *  fresh rock reads 1; a worked-out one reads the floor. */
export function rockWearFactor(remainingFraction: number): number {
  const f = Math.max(0, Math.min(1, remainingFraction));
  return RICHNESS_FLOOR + (1 - RICHNESS_FLOOR) * f;
}

/** Units of yield left in the rock. */
export function rockRemaining(rock: SpaceRock, life: RockLife | null | undefined): number {
  if (!life) return rock.yieldTotal;
  return Math.max(0, rock.yieldTotal - life.workedUnits);
}

// ---- the work (Phase 3) --------------------------------------------------------

/** Cutting rate, hold-units per second at richness 1 (PENCIL — the
 *  owner's table when he rules space numbers; the fitted-gun weight
 *  multiplier hangs here when he rules cutting heads). */
export const MINING_PULL_PER_S = 6;

/** The Orbital research gains by level (0..4) — ONE table for the
 *  cutting judge and the Lab's NOW → NEXT (research.ts carries the
 *  line; extractionGains is the pattern). */
export interface OrbitalGains {
  /** Cutting-rate multiplier. */
  pullMult: number;
  /** Hold-size multiplier on belt runs. */
  holdMult: number;
}
export const ORBITAL_GAINS: readonly OrbitalGains[] = [
  { pullMult: 1, holdMult: 1 },
  { pullMult: 1.35, holdMult: 1 },
  { pullMult: 1.8, holdMult: 1 },
  { pullMult: 1.8, holdMult: 1.4 },
  { pullMult: 2.0, holdMult: 1.4 },
];
export function orbitalGains(level: number): OrbitalGains {
  return ORBITAL_GAINS[Math.max(0, Math.min(ORBITAL_GAINS.length - 1, level))];
}
/** The burn of working: supplies per second of cutting (PENCIL) —
 *  the ship eats from her own stores ledger like every machine. */
export const MINING_SUPPLIES_PER_S = 0.05;

export interface MiningHold {
  /** Hold units aboard, against the class cap. */
  units: number;
  /** The hold's contents by kind — what unloading credits at home. */
  embers: number;
  alloys: number;
  /** Plasma traces cut in the deep belt (wave 3). Absent on records
   *  written before the trace existed — readers floor it at 0. */
  plasma?: number;
}

/** The hold a class flies with: SHIP_LOOT_CAP, the roster's own
 *  number — the fatcat hauls 25,000 because it was built to — grown
 *  by the Orbital line's hold bracing at the colony's level. */
export function holdCapacity(shipClass: ShipClass, orbitalLvl = 0): number {
  return Math.floor((SHIP_LOOT_CAP[shipClass] ?? 0) * orbitalGains(orbitalLvl).holdMult);
}

export function emptyHold(): MiningHold {
  return { units: 0, embers: 0, alloys: 0, plasma: 0 };
}

/** Distance from a ship (belt frame) to a rock. */
export function rockDistance(shipX: number, shipZ: number, rock: SpaceRock): number {
  return Math.hypot(shipX - rock.x, shipZ - rock.z);
}

/** The rock this ship can work right now: the nearest MINING rock
 *  inside working range with yield left. Victor rocks are never
 *  "worked" from a ship — they are landed on (Phase 4). */
export function workableRock(
  belt: SpaceBelt,
  shipX: number,
  shipZ: number,
  lives: ReadonlyMap<string, RockLife> | Record<string, RockLife>,
): SpaceRock | null {
  let best: SpaceRock | null = null;
  let bestD = Infinity;
  for (const rock of belt.rocks) {
    if (rock.kind !== "mining") continue;
    const life = lives instanceof Map ? lives.get(rock.id) : (lives as Record<string, RockLife>)[rock.id];
    if (rockRemaining(rock, life) <= 0) continue;
    const d = rockDistance(shipX, shipZ, rock);
    if (d <= MINING_RANGE_M && d < bestD) {
      best = rock;
      bestD = d;
    }
  }
  return best;
}

export interface MiningStep {
  /** Units cut this step (0 when nothing could be cut). */
  cut: number;
  /** Why nothing was cut, when cut is 0 (the Button Law in data). */
  reason?: "hold-full" | "rock-spent" | "out-of-range" | "no-rock" | "not-holder";
}

/** The cut itself, once a rock is workable: richness prices it the
 *  way the site tick prices a pull — the same breathing number.
 *  Mutates the hold and the rock's life; the caller owns the clock
 *  and the stores. Shared by stepMining and stepVictorMining so the
 *  two skies price a cut identically. */
function cutStep(
  rock: SpaceRock,
  life: RockLife,
  hold: MiningHold,
  shipClass: ShipClass,
  dt: number,
  now: number,
  orbitalLvl: number,
): MiningStep {
  const room = holdCapacity(shipClass, orbitalLvl) - hold.units;
  if (room <= 0) return { cut: 0, reason: "hold-full" };
  const left = rockRemaining(rock, life);
  if (left <= 0) return { cut: 0, reason: "rock-spent" };
  const richness = rockRichnessNow(rock, life, now);
  const want = MINING_PULL_PER_S * orbitalGains(orbitalLvl).pullMult * richness * Math.max(0, dt);
  const cut = Math.min(want, room, left);
  life.workedUnits += cut;
  hold.units += cut;
  if (rock.yieldKind === "embers") hold.embers += cut;
  else if (rock.yieldKind === "plasma") hold.plasma = (hold.plasma ?? 0) + cut;
  else hold.alloys += cut;
  return { cut };
}

/** One step of cutting a MINING rock from a ship in place. */
export function stepMining(
  _belt: SpaceBelt,
  rock: SpaceRock,
  life: RockLife,
  hold: MiningHold,
  shipClass: ShipClass,
  shipX: number,
  shipZ: number,
  dt: number,
  now: number,
  orbitalLvl = 0,
): MiningStep {
  if (rock.kind !== "mining") return { cut: 0, reason: "no-rock" };
  if (rockDistance(shipX, shipZ, rock) > MINING_RANGE_M) return { cut: 0, reason: "out-of-range" };
  return cutStep(rock, life, hold, shipClass, dt, now, orbitalLvl);
}

/** Arrival/departure bookkeeping for a ship in a belt (the belt
 *  frame's read of a ShipState — x/z are belt-frame meters while she
 *  works the field; the view translates). */
export function shipAtRock(s: ShipState, rock: SpaceRock): boolean {
  return rockDistance(s.x, s.z, rock) <= MINING_RANGE_M;
}

// ---- the unload (the keeping) --------------------------------------------------

/** UNLOAD AT HOME — the supply pattern's credit (haulSitePool's
 *  shape): a hold's whole contents land in the colony's REAL stores,
 *  floored like every haul (fractions are the cutting's dust, they
 *  don't survive the trip), and the hold empties. Ore is spendable
 *  only when it's HOME — this verb is the moment it becomes so.
 *  Returns what moved, for the receipt. */
export function unloadHold(
  resources: { embers: number; alloys: number; plasma?: number },
  hold: MiningHold,
): { embers: number; alloys: number; plasma: number } {
  const embers = Math.floor(hold.embers);
  const alloys = Math.floor(hold.alloys);
  const plasma = Math.floor(hold.plasma ?? 0);
  resources.embers += embers;
  resources.alloys += alloys;
  if (plasma > 0 && typeof resources.plasma === "number") resources.plasma += plasma;
  hold.embers = 0;
  hold.alloys = 0;
  hold.plasma = 0;
  hold.units = 0;
  return { embers, alloys, plasma };
}

// ---- the claim (Phase 4) --------------------------------------------------------

/** A Victor rock's claim record — who HOLDs it. The ground engine
 *  decides fights; this ledger is the consequence: the holder's
 *  working ships may cut the rock's field, and the claim moves only
 *  when a landing fight takes it (resolveVictorClaim). */
export interface VictorClaim {
  rockId: string;
  /** The holding colony, or null while unclaimed. */
  holderId: string | null;
  claimedAt: number;
}

/** THE CLAIM JUDGE — pure and deterministic: the rock changes hands
 *  when an ATTACKER's landing party stands as the fight's winner and
 *  the DEFENDER (the current holder's party, or nobody) does not.
 *  One holder walks away with the claim or it stays — never both,
 *  never ambiguous. phase "won" is the ground engine's own word for
 *  the attacker's side prevailing (ground-fight FightPhase). */
export function resolveVictorClaim(
  claim: VictorClaim,
  attackerId: string,
  fightPhase: "fighting" | "won" | "fallen",
  now: number,
): VictorClaim {
  if (fightPhase !== "won") return claim;
  if (claim.holderId === attackerId) return claim;
  return { rockId: claim.rockId, holderId: attackerId, claimedAt: now };
}

/** May this colony's ships cut the rock's field? Mining rights ride
 *  the claim: an unclaimed rock is open water; a claimed rock pays
 *  only its holder. (Phase 3's stepMining works a mining rock; the
 *  Victor rock's OWN field is worked through this gate — the view
 *  and any future server settle read it, one rule.) */
export function mayCutVictor(claim: VictorClaim, colonyId: string): boolean {
  return claim.holderId === null || claim.holderId === colonyId;
}

/** One step of working a VICTOR rock's own field — the on-foot twin
 *  of stepMining, standing on the rock (space follow-ons, Nov 9
 *  2026): the same cut math (cutStep), gated by the claim — mining
 *  rights ride it, so a rock another colony holds refuses with
 *  "not-holder" and an unclaimed rock is open water. Positions read
 *  in the caller's frame (the rock scene's ground frame: the landed
 *  ship at her apron against the rock's heart), against the same
 *  MINING_RANGE_M every cutting read uses. */
export function stepVictorMining(
  _belt: SpaceBelt,
  rock: SpaceRock,
  life: RockLife,
  hold: MiningHold,
  shipClass: ShipClass,
  shipX: number,
  shipZ: number,
  dt: number,
  now: number,
  orbitalLvl: number,
  claim: VictorClaim,
  colonyId: string,
): MiningStep {
  if (rock.kind !== "victor") return { cut: 0, reason: "no-rock" };
  if (!mayCutVictor(claim, colonyId)) return { cut: 0, reason: "not-holder" };
  if (rockDistance(shipX, shipZ, rock) > MINING_RANGE_M) return { cut: 0, reason: "out-of-range" };
  return cutStep(rock, life, hold, shipClass, dt, now, orbitalLvl);
}

/** TROOP LIFT for a landing: the class's SHIP_TROOP_CAP is the
 *  landing party's ceiling — the bulwark's 2,000 is why it exists.
 *  (raids' table, read through space-belts so the landing reads one
 *  door like the hold does.) */
export function troopLift(shipClass: ShipClass): number {
  return SHIP_TROOP_CAP[shipClass] ?? 0;
}

// ---- the rock ground (Phase 4 scene truth) -------------------------------------

/** A Victor rock AS A GROUND: the scene record the ground view
 *  stands on — the war Beachhead shape site-ground's
 *  siteBeachheadRecord proves (bare: no bunkers invented on a rock),
 *  seeded by the rock's own id so the height truth and the fight read
 *  the same hills the belt drew. The far side is real because the
 *  field is the whole field: a landing party spawns on one shore,
 *  raiders on the other, and the ground between is walked, not
 *  diorama'd. Typed structurally (no war import): the fields are the
 *  record's own contract. */
export function victorRockGround(rock: SpaceRock): {
  id: string;
  name: string;
  worldId: string;
  sectors: never[];
  bunkers: never[];
  columns: never[];
  columnSeq: number;
  createdAt: number;
  lastAdvanceAt: number;
  bareGround: true;
} {
  return {
    id: `victor-${rock.id}`,
    name: rock.id,
    worldId: "belt",
    sectors: [],
    bunkers: [],
    columns: [],
    columnSeq: 0,
    createdAt: 0,
    lastAdvanceAt: 0,
    bareGround: true,
  };
}

/** LANDING SPOTS on a rock: two shores, near and FAR — the owner's
 *  picture (raiders land on the far side for the covered approach).
 *  Belt-frame meters around the rock's heart, inside the field the
 *  ground scene draws (FIELD_W × FIELD_D about the spawn). */
export function victorLandingSpots(rock: SpaceRock): { near: { x: number; z: number }; far: { x: number; z: number } } {
  return {
    near: { x: rock.x, z: rock.z + 120 },
    far: { x: rock.x, z: rock.z - 120 },
  };
}

/** The nearest VICTOR rock in landing reach (the Phase 4 door's
 *  read — workableRock's twin for the landable class). */
export function landableRock(belt: SpaceBelt, shipX: number, shipZ: number): SpaceRock | null {
  let best: SpaceRock | null = null;
  let bestD = Infinity;
  for (const rock of belt.rocks) {
    if (rock.kind !== "victor") continue;
    const d = rockDistance(shipX, shipZ, rock);
    if (d <= MINING_RANGE_M && d < bestD) {
      best = rock;
      bestD = d;
    }
  }
  return best;
}
