// ============================================================================
// CREW SEATS — the ranking + staging truth behind the crew window
// (owner, Nov 12 2026: "I click on a seat. It pulls up the heroes
// that are most skilled or best fit for that position. And I select
// one, then I select another one. Then, when I'm done selecting all
// of them, there's a save button right there in the same window").
//
// This module is the window's brain, pure over the colony state:
//   · FIT = the game's own numbers, nothing invented: the station's
//     LINE LEVEL first (pilot line / mech line / gunner line /
//     logistics line — the same level reads the fit window has
//     always shown), then the APTITUDE LAW's bonus (stationAptitude
//     — talent is a bonus multiplier, never a penalty; an untalented
//     hero's mul is exactly 1.00 and sorts no lower for it beyond
//     the gifted hero's earned edge).
//   · STAGING = a local assignment the player edits freely; the SAVE
//     turns the diff into the standing seat verbs (seat /
//     seat-station) and proves the whole sequence against a clone
//     BEFORE anything posts — the verbs' own one-hero-one-seat law
//     (clearShipStations) makes any order safe, swaps included.
// The buggy's seats ride the same pattern: the driver's line is
// the mech line (the read the window has always shown for him) and
// his gift read is the engineer station's (his work IS the
// machine's keeping — the refit-hands gate stands on the same
// fact); the GUNNER (owner, Nov 26 2026 — the seat beside the
// driver) reads on the gunner line and the gunner station's gift,
// exactly as the ship's gunner does.
// ============================================================================

import type { GameState } from "./types";
import { pilotMultipliersOf } from "./pilot-skills";
import { mechLevelOf } from "./mech-skills";
import { gunnerLevelOf } from "./gunner-skills";
import { logisticsLevelOf } from "./logistics-skills";
import { stationAptitude, type StationAptitude, type StationId } from "./station-aptitude";
import {
  applyVehicleFit,
  ensureVehicleFits,
  SHIP_STATIONS,
  type FitContext,
  type FitResult,
  type ShipStation,
  type VehicleFitChange,
  type VehicleFitHolder,
  type VehicleId,
} from "./vehicle-loadouts";

/** A seat the crew window fills: the ship's four stations, or the
 *  buggy's two seats — driver and gunner. */
export type CrewSeatId = ShipStation | "driver";

/** The seats a vehicle asks the window to fill, in standing order. */
export function crewSeatsFor(vehicle: VehicleId): CrewSeatId[] {
  return vehicle === "ship" ? [...SHIP_STATIONS] : ["driver", "gunner"];
}

/** The station whose aptitude read speaks for a seat (the driver's
 *  gift is read on the engineer station — see the header). */
export function crewAptitudeStation(seat: CrewSeatId): StationId {
  return seat === "driver" ? "engineer" : seat;
}

/** A seat assignment: seat → hero id (null = the seat stands empty). */
export type CrewAssignment = Partial<Record<CrewSeatId, string | null>>;

/** The saved assignment, read off the fit record — the one truth
 *  every other reader (officers' effects, XP splits, the Logistics
 *  spoke) already reads. */
export function savedCrewAssignment(state: GameState, vehicle: VehicleId): CrewAssignment {
  const fits = ensureVehicleFits(state);
  if (vehicle === "buggy") return { driver: fits.buggy.driverId, gunner: fits.buggy.gunnerId };
  return {
    pilot: fits.ship.pilotId,
    engineer: fits.ship.engineerId,
    gunner: fits.ship.gunnerId,
    logistics: fits.ship.logisticsId,
  };
}

/** The station line level the game itself reads for a hero at a seat. */
export function crewSeatLevelOf(state: GameState, heroId: string, seat: CrewSeatId): number {
  switch (seat) {
    case "pilot":
      return pilotMultipliersOf(state, heroId).level;
    case "engineer":
    case "driver":
      return mechLevelOf(state, heroId);
    case "gunner":
      return gunnerLevelOf(state, heroId);
    case "logistics":
      return logisticsLevelOf(state, heroId);
  }
}

export interface CrewCandidate {
  id: string;
  name: string;
  /** The station line level — the ranking's first key. */
  level: number;
  /** The Aptitude Law's read for this hero at this seat. */
  aptitude: StationAptitude;
}

/**
 * THE RANKING — best fit first: line level desc, then the aptitude
 * multiplier desc (the gifted hero's bonus is the tiebreak he
 * earned), then name, so the order is stable and explainable. Every
 * roster member is ranked; the window pages through this list.
 */
export function rankCrewCandidates(
  state: GameState,
  roster: readonly { id: string; name: string }[],
  seat: CrewSeatId,
): CrewCandidate[] {
  const aptStation = crewAptitudeStation(seat);
  return roster
    .map((p) => ({
      id: p.id,
      name: p.name,
      level: crewSeatLevelOf(state, p.id, seat),
      aptitude: stationAptitude(state, p.id, aptStation),
    }))
    .sort((a, b) => b.level - a.level || b.aptitude.mul - a.aptitude.mul || a.name.localeCompare(b.name));
}

/** Where a hero sits in an assignment (staged or saved), if anywhere. */
export function seatOfHeroIn(assignment: CrewAssignment, heroId: string): CrewSeatId | null {
  for (const seat of Object.keys(assignment) as CrewSeatId[]) {
    if (assignment[seat] === heroId) return seat;
  }
  return null;
}

/**
 * Stage a pick: the hero takes the seat; if he held another seat in
 * the staged picture, that seat empties — one hero, one seat, in the
 * staging exactly as in the verb. Returns a NEW assignment (the
 * input is never mutated, so the window can diff against the saved).
 */
export function stageCrewPick(assignment: CrewAssignment, seat: CrewSeatId, heroId: string | null): CrewAssignment {
  const next: CrewAssignment = { ...assignment };
  if (heroId !== null) {
    const held = seatOfHeroIn(next, heroId);
    if (held && held !== seat) next[held] = null;
  }
  next[seat] = heroId;
  return next;
}

/** True when the staged assignment differs from the saved one. */
export function crewAssignmentDirty(saved: CrewAssignment, staged: CrewAssignment, vehicle: VehicleId): boolean {
  return crewSeatsFor(vehicle).some((seat) => (saved[seat] ?? null) !== (staged[seat] ?? null));
}

/** The diff as standing fit changes, in seat order — the SAVE's post
 *  list. Pilot and the buggy's driver ride the plain seat verb; the
 *  buggy's gunner rides seat-gunner; the ship's officers ride
 *  seat-station (the server schema's own split, matched exactly). */
export function crewChangesFor(saved: CrewAssignment, staged: CrewAssignment, vehicle: VehicleId): VehicleFitChange[] {
  const changes: VehicleFitChange[] = [];
  for (const seat of crewSeatsFor(vehicle)) {
    const want = staged[seat] ?? null;
    if (want === (saved[seat] ?? null)) continue;
    if (vehicle === "buggy" && seat === "gunner") {
      changes.push({ type: "seat-gunner", heroId: want });
    } else if (vehicle === "buggy" || seat === "pilot" || seat === "driver") {
      changes.push({ type: "seat", heroId: want });
    } else {
      changes.push({ type: "seat-station", station: seat, heroId: want });
    }
  }
  return changes;
}

/**
 * Prove a change sequence before anything posts: run it against a
 * clone of the colony's fitting-relevant state through the standing
 * verb, in order — the verdict is exactly the server's, because the
 * verb is deterministic and the server re-runs the same code. Any
 * refusal stops the sequence and is the answer; nothing posts.
 */
export function simulateFitChanges(
  state: GameState,
  vehicle: VehicleId,
  changes: readonly VehicleFitChange[],
  ctx: FitContext,
): FitResult {
  const slice: VehicleFitHolder = {
    vehicleFits: state.vehicleFits,
    resources: { ...state.resources },
    turretPacks: state.turretPacks,
    leaders: state.leaders,
    earnedHeroes: state.earnedHeroes,
    prologue: state.prologue,
    pilotSkills: state.pilotSkills,
    mechSkills: state.mechSkills,
  };
  const clone = structuredClone(slice) as VehicleFitHolder;
  let last: FitResult = { ok: true, note: "Saved." };
  for (const change of changes) {
    last = applyVehicleFit(clone, vehicle, change, ctx);
    if (!last.ok) return last;
  }
  return last;
}
