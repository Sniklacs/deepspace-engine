// ============================================================================
// RACE-DESIGNED HULLS — one spine, six faces (owner, Nov 21 2026;
// ships-program wave 1, Nov 22 2026).
//
// The seven roles and their mass/balance spine are the system's grammar
// (worldmap.ts / ship-mass.ts / raids.ts / jump-drive.ts — the tables
// stay THERE; this module keeps no second copy of any spine number).
// Each race designs its own hulls inside that grammar: her own name
// (SHIP_RACE_NAMES, standing), her own silhouette (shipArtUrl, standing
// where art exists), and ONE racial bend — a single tilt true to the
// race's nature, ~10–15% (PENCIL — every multiplier below is the
// owner's to strike, in this one table).
//
// At visual range a hull is known by her shape: the scan gives a
// contact, the eyes give the race (the scan intel law — presence-grade
// reads in ship-positions.ts never carry race or class, and this
// module changes none of that; it is the read a surface calls when
// the truth is lawfully in hand: your own hull, your own shipyard,
// a hull your eyes are on).
//
// WHERE THE BENDS ARE JUDGED (wave 1, honest list):
//   · MASS — ship-mass.ts hullMult, wired at the wormhole pass judge,
//     the scuttle snapshot, and the ship loadout read (the judges that
//     already hold the colony's race in hand).
//   · HOLD — the loadout read, the salvage hold room, and the server
//     hold clamps ride raceHoldCapacity below.
//   · THE REST (speed, soak, firepower, range, signal, regen, troops)
//     stand in this read and on the race's own shipyard/guide surfaces
//     today; their combat/flight judges take no race in hand yet —
//     they land with the weapons and flight waves, from THIS table.
//     Named here so nobody mistakes the read for the whole wiring.
// ============================================================================

import { SHIP_MASS } from "./ship-mass";
import { SHIP_FIREPOWER, SHIP_HULL, SHIP_LOOT_CAP, SHIP_TROOP_CAP } from "./raids";
import { holdCapacity } from "./space-belts";
import { shipName, type ShipClass } from "./worldmap";
import type { RaceId } from "./types";

/** One race's bend — every field a multiplier on the spine (1 = the
 *  spine itself). ALL VALUES PENCIL (owner, Nov 21 2026: the bend is
 *  ~10–15%, a single tilt true to the race's nature). */
export interface RaceHullBend {
  /** The bend in one plain line — the read a player sees. */
  line: string;
  /** Hull mass vs spine (Grays light / Nephilim heavy). Judged. */
  massMult: number;
  /** Hold (loot) capacity vs spine (Annunaki deep holds). Judged. */
  holdMult: number;
  /** Troop capacity vs spine. Read-standing (raid judges follow). */
  troopsMult: number;
  /** Hull soak vs spine (Draconian plate / Ashtar defense / Nephilim hull). */
  soakMult: number;
  /** Kinetic-kind damage vs spine (Draconian bite). Weapons wave judges it. */
  kineticDmgMult: number;
  /** Weapon range vs spine (Watchers reach). Weapons wave judges it. */
  weaponRangeMult: number;
  /** Sensor / gravimetric reach vs spine (Watchers long sight). */
  sensorRangeMult: number;
  /** Fitted top speed vs spine (Grays quick). Flight wave judges it. */
  topSpeedMult: number;
  /** Signal / energy systems vs spine (Grays bright minds). */
  signalMult: number;
  /** Hull regen / field-repair rate vs spine (Ashtar shield-lean). */
  regenMult: number;
}

const NEUTRAL: RaceHullBend = {
  line: "The spine, untilted.",
  massMult: 1,
  holdMult: 1,
  troopsMult: 1,
  soakMult: 1,
  kineticDmgMult: 1,
  weaponRangeMult: 1,
  sensorRangeMult: 1,
  topSpeedMult: 1,
  signalMult: 1,
  regenMult: 1,
};

/** THE BENDS — one per race, PENCIL ~10–15% (spec §1 addendum).
 *  Keyed by race id string: the six playable RaceIds, plus "unbound" —
 *  the ascended fly their own radiant designs on the same spine when
 *  the gates open (Step Three); their row stands ready, unjudged
 *  until then. */
export const RACE_HULL_BENDS: Record<string, RaceHullBend> = {
  watchers: {
    ...NEUTRAL,
    line: "Range and sensors — she sees first, and reaches farthest.",
    weaponRangeMult: 1.15,
    sensorRangeMult: 1.15,
  },
  draconians: {
    ...NEUTRAL,
    line: "Kinetic bite and plate — heavier guns, heavier skin.",
    kineticDmgMult: 1.15,
    soakMult: 1.12,
  },
  grays: {
    ...NEUTRAL,
    line: "Light, fast, bright-minded — her armor is not being there.",
    massMult: 0.88,
    topSpeedMult: 1.12,
    signalMult: 1.15,
  },
  ashtar: {
    ...NEUTRAL,
    line: "Defense — shield-lean hulls that endure, and mend.",
    soakMult: 1.12,
    regenMult: 1.15,
  },
  anunnaki: {
    ...NEUTRAL,
    line: "Capacity and balance — deep holds, no weak face.",
    holdMult: 1.15,
    troopsMult: 1.1,
  },
  nephilim: {
    ...NEUTRAL,
    line: "Mass and hull — the most structure on the spine; the wormhole feels every pound.",
    massMult: 1.15,
    soakMult: 1.15,
  },
  unbound: {
    ...NEUTRAL,
    line: "Radiant balance — no face weak, no face first. (Step Three — the gates.)",
    sensorRangeMult: 1.1,
    soakMult: 1.1,
  },
};

/** A race's bend (neutral for an unknown race — a malformed record
 *  flies the spine, never a crash). */
export function raceBendOf(raceId: string | null | undefined): RaceHullBend {
  if (!raceId) return NEUTRAL;
  return RACE_HULL_BENDS[raceId] ?? NEUTRAL;
}

/** A race's hold capacity for a class — the spine's holdCapacity with
 *  her capacity bend applied (Annunaki deep holds). The judged hold
 *  number wherever the colony's race is in hand. */
export function raceHoldCapacity(raceId: string | null | undefined, cls: ShipClass, orbitalLvl = 0): number {
  return Math.floor(holdCapacity(cls, orbitalLvl) * raceBendOf(raceId).holdMult);
}

/** One race-designed hull, spelled out — the spine's numbers with her
 *  bend applied, and the bend's own line. The read the shipyard, the
 *  guide, and any visual-range surface calls. */
export interface RaceHullRead {
  raceId: string;
  cls: ShipClass;
  /** Her own name (SHIP_RACE_NAMES — the standing per-race names). */
  name: string;
  /** The bend in one plain line. */
  bendLine: string;
  /** Hull mass with her bend (the judged hull line of ship-mass). */
  mass: number;
  /** Hold capacity with her bend (before orbital gains — the raw
   *  design number the guide reads; judged holds go through
   *  raceHoldCapacity with the reader's orbital level). */
  hold: number;
  troops: number;
  firepower: number;
  /** Hull soak with her bend. */
  soak: number;
  bend: RaceHullBend;
}

export function raceHullOf(raceId: string, cls: ShipClass): RaceHullRead {
  const bend = raceBendOf(raceId);
  return {
    raceId,
    cls,
    name: shipName(raceId, cls),
    bendLine: bend.line,
    mass: Math.round(SHIP_MASS[cls] * bend.massMult),
    // Rounded, not floored: this is the DESIGN read (the judged hold
    // room — raceHoldCapacity — floors conservatively off the spine's
    // own floored capacity, so a design line never promises room the
    // judge won't grant beyond a rounding whisker).
    hold: Math.round(SHIP_LOOT_CAP[cls] * bend.holdMult),
    troops: Math.round(SHIP_TROOP_CAP[cls] * bend.troopsMult),
    firepower: SHIP_FIREPOWER[cls],
    soak: Math.round(SHIP_HULL[cls] * bend.soakMult),
    bend,
  };
}

/** The playable races, in the order the shipyard reads them. */
export const HULL_RACES: RaceId[] = ["watchers", "draconians", "grays", "ashtar", "anunnaki", "nephilim"];
