// ============================================================================
// THE CROSSING MANIFEST — what's aboard (owner-live, Nov 14 2026, mid-
// crossing to The Shattered Academies: "What the hell am I taking?").
//
// The transit line says WHERE a crossing goes and HOW LONG is left.
// This read says WHAT'S ABOARD, from the same state the crossing
// itself flies on — never a second book:
//
//   · SOLO — the solo-flight kernel's own words (game/solo-flight.ts):
//     a man and his machines. The carriage is carryMachinesWithJump's
//     predicate judged from the record's departure stand (machines
//     parked on that ground; a down ship and a destroyed buggy do not
//     fly); the ship's rack rides by construction (fits are colony
//     records). Troops and cargo do NOT cross — the manifest says so
//     in plain words rather than dressing an empty hold. The price is
//     the rally's: none.
//   · RAID — the raid record IS the manifest: its ships (named from
//     the yard), its troops by type, its supplies and chipsets, and
//     the jump charge its own formula prices (raidJumpCharge — paid
//     at launch, nothing burns in transit).
//   · RALLY — the muster is the manifest: every pledge's troops (the
//     crossings read only lists crossings the player calls or has
//     troops pledged into), the caller's own command ship, and his
//     machines standing at the muster ground — carryMachinesWithJump
//     will judge exactly that set when his jump lands. No supplies or
//     chipsets ride a pledge; none are claimed.
//
// Pure, no React, no clock of its own — components pass `now`.
// Corrupt records degrade to fewer lines, never a throw.
// ============================================================================

import type { GameState } from "./types";
import type { CrossingRead } from "./crossings";
import { soloFlightOf } from "./solo-flight";
import { raidJumpCharge, type RaidParty } from "./raids";
import { HOME_GROUND_ID } from "./home-ground";

export interface ManifestShip {
  /** The hull's proper name (a shipyard record's name) — never translated. */
  name: string | null;
  /** The hull's class id ("scout", "herald", …) — a proper game term. */
  classId: string | null;
}

export interface CrossingManifestFacts {
  /** The flown hull (solo/rally: his command ship; raid: the party's
   *  first hull — `shipCount` says how many fly in all). */
  ship: ManifestShip | null;
  /** Hulls flying, when the crossing is a fleet (raids). */
  shipCount: number;
  /** Troop groups aboard, in the crossing's own book-keeping: by
   *  type for a raid, by member colony for a rally. `name` is a
   *  proper name (a colony) or a troop-type id — the component
   *  localizes type ids via the comms kind names. */
  troops: { name: string; count: number; byType: boolean }[];
  /** True when the kernel carries NO troops — the manifest says
   *  "No troops aboard" in plain words (the solo truth). */
  noTroops: boolean;
  /** Supplies in the hold (0 when the crossing carries none). */
  supplies: number;
  chipsets: number;
  /** True when this crossing's kernel carries no cargo at all (solo,
   *  rally) — the manifest names the empty hold honestly instead of
   *  printing two bare zeroes. */
  noCargo: boolean;
  /** A buggy parked at the departure ground crosses with her. */
  buggyCrosses: boolean;
  /** The buggy is LOADED ABOARD the command ship (recovery's
   *  buggyAboardShip) — she rides inside the flown hull itself, so she
   *  crosses wherever the ship crosses, from any ground. Distinct
   *  from `buggyCrosses` (parked carriage): the manifest names the
   *  aboard ride in its own words, and the aboard line wins when both
   *  could be read (a standing record beside an aboard snapshot is
   *  the two-truths state — the ship's hold is the one that flies). */
  buggyAboard: boolean;
  /** The command ship's rack entries riding by construction (solo /
   *  rally — the flown hull is his). Raids carry no single rack. */
  rack: { id: string; qty: number }[];
  /** The crossing's price: "none" (solo, rally — the kernel takes
   *  nothing), or the raid's jump charge, paid at launch. */
  charge: { kind: "none" } | { kind: "raid"; fuel: number; supplies: number };
}

/** The command ship's yard record — the starter scout every colony
 *  flies (ensureStarterScout): id "starter-scout". Falls back to the
 *  yard's first scout-class hull; null when the yard holds neither
 *  (the manifest then names her by role alone). */
function commandShipOf(state: GameState): ManifestShip | null {
  const ships = state.worldMap?.shipyard?.ships;
  if (!Array.isArray(ships) || ships.length === 0) return null;
  const cmd =
    ships.find((s) => s && s.id === "starter-scout") ??
    ships.find((s) => s && s.class === "scout");
  if (!cmd) return null;
  return {
    name: typeof cmd.name === "string" && cmd.name ? cmd.name : null,
    classId: typeof cmd.class === "string" && cmd.class ? cmd.class : null,
  };
}

/** carryMachinesWithJump's predicate, read-only: the machines that
 *  will cross from `fromGroundId` when the jump lands — a buggy that
 *  stands there and is not destroyed, a ship parked there. */
function carriageFrom(state: GameState, fromGroundId: string): { buggy: boolean; shipParked: boolean } {
  const vm = state.vehicleMachines;
  if (!vm) return { buggy: false, shipParked: false };
  return {
    buggy: !!vm.buggy && vm.buggy.groundId === fromGroundId && !vm.buggy.destroyed,
    shipParked: !!vm.ship && vm.ship.groundId === fromGroundId && vm.ship.mode === "parked",
  };
}

/** The loaded-aboard read: recovery's buggyAboardShip snapshot,
 *  read tolerantly (an absent recovery book is simply "not aboard") —
 *  the manifest never ensures state into being. */
function buggyAboardOf(state: GameState): boolean {
  const rec = (state as { recovery?: { buggyAboardShip?: unknown } }).recovery;
  return !!rec && typeof rec === "object" && rec.buggyAboardShip != null;
}

/** The flown command ship's rack — fits are colony records and ride
 *  by construction (the solo kernel's own header). Read-only: an
 *  absent fit book is an empty rack, never an ensure. */
function shipRackOf(state: GameState): { id: string; qty: number }[] {
  const rack = state.vehicleFits?.ship?.rack;
  if (!Array.isArray(rack)) return [];
  const out: { id: string; qty: number }[] = [];
  for (const e of rack) {
    if (!e || typeof e.id !== "string" || !e.id) continue;
    const qty = Number.isFinite(e.qty) ? Math.max(0, Math.trunc(e.qty)) : 0;
    if (qty > 0) out.push({ id: e.id, qty });
  }
  return out;
}

function raidManifest(state: GameState, raid: RaidParty): CrossingManifestFacts {
  const yard = new Map<string, { name: string | null; classId: string | null }>();
  const ships = state.worldMap?.shipyard?.ships;
  if (Array.isArray(ships)) {
    for (const s of ships) {
      if (s && typeof s.id === "string") {
        yard.set(s.id, {
          name: typeof s.name === "string" && s.name ? s.name : null,
          classId: typeof s.class === "string" && s.class ? s.class : null,
        });
      }
    }
  }
  const shipIds = Array.isArray(raid.shipIds) ? raid.shipIds : [];
  const first = shipIds.length > 0 ? yard.get(shipIds[0]) : undefined;
  const ship: ManifestShip | null =
    shipIds.length > 0
      ? {
          name: first?.name ?? null,
          classId: first?.classId ?? raid.shipClasses?.[0] ?? null,
        }
      : null;

  const byType = new Map<string, number>();
  const troopsRec = raid.troops && typeof raid.troops === "object" ? raid.troops : {};
  for (const per of Object.values(troopsRec)) {
    if (!per || typeof per !== "object") continue;
    for (const [type, n] of Object.entries(per)) {
      const c = Number.isFinite(n as number) ? Math.max(0, Math.trunc(n as number)) : 0;
      if (c > 0) byType.set(type, (byType.get(type) ?? 0) + c);
    }
  }
  const charge = raidJumpCharge(raid);
  return {
    ship,
    shipCount: shipIds.length,
    troops: [...byType.entries()].map(([name, count]) => ({ name, count, byType: true })),
    noTroops: byType.size === 0,
    supplies: Number.isFinite(raid.supplies) ? Math.max(0, Math.trunc(raid.supplies)) : 0,
    chipsets: Number.isFinite(raid.chipsets) ? Math.max(0, Math.trunc(raid.chipsets as number)) : 0,
    noCargo: false,
    buggyCrosses: false,
    buggyAboard: false, // a raid party's hulls are not his command ship — no recovery aboard rides one
    rack: [],
    charge: { kind: "raid", fuel: charge.fuel, supplies: charge.supplies },
  };
}

/** The manifest for one crossing row, read from the crossing's own
 *  state. Null when the underlying record is gone (the row is stale). */
export function crossingManifest(
  state: GameState,
  crossing: CrossingRead,
): CrossingManifestFacts | null {
  if (crossing.kind === "raid-out") {
    const raid = (state.worldMap?.raids ?? []).find((r) => r && r.id === crossing.raidId);
    return raid ? raidManifest(state, raid) : null;
  }
  if (crossing.kind === "solo") {
    const rec = soloFlightOf(state);
    if (!rec) return null;
    const carriage = carriageFrom(state, rec.fromStand.groundId);
    return {
      ship: commandShipOf(state),
      shipCount: 1,
      troops: [],
      noTroops: true, // the kernel: troops do NOT cross — a man and his machines
      supplies: 0,
      chipsets: 0,
      noCargo: true, // the kernel: cargo does NOT cross
      buggyCrosses: carriage.buggy,
      buggyAboard: buggyAboardOf(state),
      rack: shipRackOf(state),
      charge: { kind: "none" },
    };
  }
  if (crossing.kind === "rally") {
    // state.rallies is a record keyed by id (the crossings read's own
    // access) — tolerate an array shape too, never throw.
    const rallies = state.rallies ?? {};
    const list = Array.isArray(rallies) ? rallies : Object.values(rallies);
    const rally = list.find((r) => r && r.id === crossing.rallyId);
    if (!rally) return null;
    const fromGroundId = rally.muster?.muster?.groundId ?? HOME_GROUND_ID;
    const carriage = carriageFrom(state, fromGroundId);
    const troops: CrossingManifestFacts["troops"] = [];
    for (const p of Array.isArray(rally.pledges) ? rally.pledges : []) {
      if (!p) continue;
      const count = Number.isFinite(p.troops) ? Math.max(0, Math.trunc(p.troops)) : 0;
      if (count > 0) {
        troops.push({
          name: typeof p.colonyName === "string" && p.colonyName ? p.colonyName : p.colonyId,
          count,
          byType: false,
        });
      }
    }
    return {
      ship: commandShipOf(state),
      shipCount: 1,
      troops,
      noTroops: troops.length === 0,
      supplies: 0,
      chipsets: 0,
      noCargo: true, // no pledge book carries supplies or chipsets
      buggyCrosses: carriage.buggy,
      buggyAboard: buggyAboardOf(state),
      rack: shipRackOf(state),
      charge: { kind: "none" },
    };
  }
  // raid-back: the party flies home — its manifest is its loot hold
  // and its surviving ships; the raid record still carries both.
  const raid = (state.worldMap?.raids ?? []).find((r) => r && r.id === crossing.raidId);
  if (!raid) return null;
  const facts = raidManifest(state, raid);
  const loot = raid.lootTaken;
  return {
    ...facts,
    supplies: loot && Number.isFinite(loot.supplies) ? Math.max(0, Math.trunc(loot.supplies)) : facts.supplies,
    charge: { kind: "none" }, // the way home burns nothing more
  };
}
