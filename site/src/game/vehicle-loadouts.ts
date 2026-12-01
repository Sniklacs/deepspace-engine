// ============================================================================
// VEHICLE LOADOUTS — the fitting of the Doom Buggy and the ship
// (owner-designed Nov 6 2026; brief: hidden_files/vehicle-loadout-brief).
//
// THE OWNER'S SHAPE: the vehicles are interactive where they stand —
// tap the machine, a round wheel opens, LOADOUT opens a window with
// the fitting choices and an INVENTORY BOX you put things into from
// what you own, "just like EVE." The same window seats the pilot and
// loads the rack. The Loadout page is the second door to the SAME
// fits — one truth, two doors. This module is that truth: the fit
// records, the verbs, the gates. The judges (ground/vehicles.ts,
// ground/ship-flight.ts) READ the fits through applyBuggyFit /
// applyShipFit — a fitted gun changes what the model fires, a fitted
// plate changes how it drives, a seated pilot is the pilot whose
// skill line the flight model flies on. Nothing here is display-only.
//
// THE RACK IS THE EXPEDITION KIT (owner, Nov 6): swap guns (as pack
// intents — the turret-packs doctrine: a pack leaves inventory only
// through deployPack, so the rack names what's aboard, it is not a
// second inventory), mechanic packs (really moved gear — resources
// are counts, and loading one moves it), hazard suits. What you HAVE
// decides what you can DO; every refusal in this module carries the
// ledger (NEED / HAVE / SHORT) so the window can spell it out.
//
// FIELD REFIT (owner, Nov 6): stop anywhere and swap from the rack —
// gated by mechanical skill (game/mech-skills.ts) and a mechanics
// pack aboard. At base the Armory's cranes do the lifting and the
// gates sleep. Presets swap AT BASE only, all-or-nothing.
//
// THE APPOINTED KEEPER (owner, Nov 6): the vehicle's appointed hero
// (the buggy's driver, the ship's pilot) owns its readiness. He asks
// twice; if disregarded, he DRAWS from the colony's stocks to cover
// the shortfall — ledgered, attributed, capped at the short itself.
// "The hero is there to save your ass." keeperAttend is the verb; the
// daily cycle is its natural caller (the interval between asks is
// the owner's pencil — this verb enforces none).
//
// PENCILS STOOD UP ONLY WHERE A GATE NEEDS A NUMBER (all flagged in
// the crew report): rack capacities, crew sizes, the pack-per-job
// split. Plating tiers + factors live in the judges. Fit visibility
// to other players is NOT built (owner's call, default private).
// ============================================================================

import {
  EXTRACTOR_PACK_KIND,
  EXTRACTOR_PACK_SPEC,
  packCount,
  turretPackSpec,
  turretPackStateOf,
  type TurretPackSpec,
  type TurretPackState,
} from "./turret-packs";

/** The rack's pack-spec read: a turret kind's spec, or the EXTRACTOR
 *  PACK's (owner, Nov 12 2026) — the one non-turret pack the rack
 *  carries. Gun paths keep reading turretPackSpec alone: an extractor
 *  is not a gun and can never be fitted as one. */
export function rackPackSpec(id: string): TurretPackSpec | null {
  if (id === EXTRACTOR_PACK_KIND) return EXTRACTOR_PACK_SPEC;
  return turretPackSpec(id);
}
import {
  BUGGY_GUN_KIND,
  BUGGY_PLATING_MAX_TIER,
  GUN_FEED_CAP,
  GUN_FEED_FACTORY,
  mountProfileFor,
  type BuggyState,
} from "./ground/vehicles";
import {
  SHIP_HULL,
  SHIP_HULL_MAX_TIER,
  SHIP_HULL_PER_TIER,
  SHIP_INTERNAL_REPAIR_PER_MIN,
  shipGunProfileFor,
  type ShipState,
} from "./ground/ship-flight";
import {
  awardPilotXp,
  pilotGunneryMul,
  pilotHandlingMul,
  pilotMultipliersOf,
  pilotSpeedMul,
  type PilotMultipliers,
  type PilotSkillHolder,
  type PilotXpAward,
  type PilotXpSource,
} from "./pilot-skills";
import { awardMechXp, hasMechanicalSkill } from "./mech-skills";
import { hostEffectOfParts } from "./modifiers";
import { aptitudeMul } from "./station-aptitude";
import {
  BUGGY_TANK,
  SHIP_TANK,
  createMachinePower,
  loadMachinePower,
  settleActiveSource,
} from "./vehicle-power";
import { ensureVehicleMachines, type VehicleMachinesHolder } from "./vehicle-persistence";
import { ensureSalvage, saneSalvageItem, type SalvageItem, type SalvageState } from "./salvage";
import type { ShipToolKind } from "./ship-tool-seam";
import { gunClassAllowed, gunClassGateLine } from "./weapons";
import { armorPoolMax, saneArmorKind, type ArmorKind } from "./armor";
import type { ShipClass } from "./worldmap";

// ---- constants (PENCIL — one place, the owner's pen settles them) ----------

/** Rack capacity in ITEMS (sum of quantities) — stood up because the
 *  capacity refusal needs a number; the weight/climb tax curve is
 *  the owner's unruled pencil and is NOT built here. */
export const BUGGY_RACK_CAPACITY = 8;
export const SHIP_RACK_CAPACITY = 16;
/** Crew the hazard ledger dresses: the buggy runs a driver + gunner
 *  (vehicles.ts's own crew), the ship a pilot + two hands. */
export const BUGGY_CREW = 2;
export const SHIP_CREW = 3;
/** Keeper log retention — the paper trail caps like rewardLog. */
export const KEEPER_LOG_CAP = 50;

/** Gear resources a rack can carry (ids are GameState.resources keys;
 *  labels are the stores' own names for them). EVERYTHING LOADABLE
 *  (owner law, Nov 26 2026): the full flat resource set — the same
 *  family crates.ts names CRATE_RESOURCE_IDS. crates.ts imports THIS
 *  module, so the list is declared here; the two lists must move
 *  together (a test pins them equal). A curated whitelist here once
 *  silently barred supplies from every rack in the game. */
export const RACK_RESOURCE_IDS = [
  "embers", "chipsets", "supplies", "hazmat", "shots", "alloys",
  "medkit", "mechkit", "armorkit", "skmech", "gas", "battery",
  "plasma", "warplate",
] as const;
export type RackResourceId = (typeof RACK_RESOURCE_IDS)[number];
export const RACK_RESOURCE_LABELS: Record<RackResourceId, string> = {
  embers: "Embers",
  chipsets: "Chipsets",
  supplies: "Supplies",
  hazmat: "Hazmat suits",
  shots: "Radiation shots",
  alloys: "Alloys",
  medkit: "Medical kit",
  mechkit: "Mechanics kit",
  armorkit: "Armor kit",
  skmech: "Skilled mechanics",
  gas: "Fuel",
  battery: "Battery packs",
  plasma: "Plasma",
  warplate: "Warplate",
};

// ---- state -------------------------------------------------------------------

export type VehicleId = "buggy" | "ship";
export const VEHICLE_IDS: readonly VehicleId[] = ["buggy", "ship"];

export interface RackEntry {
  type: "pack" | "resource" | "crate";
  /** pack: a turret kind. resource: a RackResourceId. crate: a sealed
   *  crate's id (crates.ts) — qty is always 1; a crate rides whole or
   *  not at all, and no rack verb but crates' haul/unload moves it. */
  id: string;
  qty: number;
}

/** The fittable core both machines share: a gun, armor tiers, a rack,
 *  a hazard duty. (The buggy's gun is its MOUNT, the ship's its GUNS;
 *  tiers are PLATING on the buggy, HULL on the ship.) */
export interface VehicleFitCore {
  gunKind: string | null;
  tier: number;
  rack: RackEntry[];
  hazardDuty: "radiation" | null;
  /** THE FITTED GUN IS A GEAR-LOCKER INSTANCE (salvage build,
   *  Nov 22 2026): the salvaged piece the mount IS — gunKind names
   *  its kind (null when the piece is the machine's integral kind,
   *  the record's standing convention), and this record IS the
   *  piece: it left the locker when fitted and returns when the
   *  mount changes hands or it is unfitted. Null = the gun is
   *  pack-backed or integral, exactly as before. */
  gunInstance: SalvageItem | null;
  /** THE FITTED PLATING IS A GEAR-LOCKER INSTANCE (salvage build):
   *  the salvaged plating piece on the hull — tier names its
   *  tiers, this record is the piece. Null = kit-built plating
   *  (armorkits committed by fitPlating), exactly as before. */
  platingInstance: SalvageItem | null;
  /** THE ARMOR'S KIND (weapons & armor wave, Nov 22 2026 — spec §3):
   *  plate / ablative / reactive. A fit wears ONE kind (mixing is an
   *  open pencil). Legacy records name none and read plate — the
   *  standing skin, so every old fit judges exactly as it did. */
  platingKind: ArmorKind;
  /** THE SOAK POOL'S REFIT VALUE (spec §3): the pool a fresh fit of
   *  this kind+tier carries (armorPoolMax). The LIVE machine's pool
   *  is spent by hits on its own state; applyFit restores this value
   *  only when the kind or tier actually changed (a refit IS the
   *  repair — pools never refill in flight). */
  armorPoolPts: number;
}

export interface BuggyFit extends VehicleFitCore {
  /** The appointed driver — the buggy's keeper, and the hands the
   *  field-refit gate reads. */
  driverId: string | null;
  /** THE GUNNER (owner, Nov 26 2026 — a repeat order from days ago:
   *  "I want a gunner on the buggy"; the line-113 note above said
   *  "the buggy runs a driver + gunner" while the stations build
   *  fenced the seat out). The gunner works the cage gun — the
   *  pintle traverses the full circle (ground/vehicles.ts
   *  buggyGunTarget: "the gunner is not the driver, and the mount
   *  turns where the driver can't look"). He STAYS POSTED when the
   *  driver steps off: nothing in the seat verbs unseats him when
   *  the driver stands down — the gun stays manned and live while
   *  the driver is out on foot. Any hero may sit the seat (the
   *  FREEDOM law: no role-locking); one hero, one seat aboard the
   *  buggy — seating him at either seat stands him down from the
   *  other (seatBuggyGunner / seatPerson judge it). His line is the
   *  gunner line (gunner-skills.ts: the buggy kill share). Like
   *  every seat, he never rides a preset — people are not cargo. */
  gunnerId: string | null;
  presets: Record<string, VehicleFitCore>;
}

export interface ShipFit extends VehicleFitCore {
  /** The seated pilot — part of the loadout (the Pilot Clause): his
   *  ship-skills line is what the flight model flies on. Also the
   *  ship's keeper. */
  pilotId: string | null;
  /** THE CREW STATIONS (owner, Nov 9 2026): the command ship carries
   *  PILOT · ENGINEER · GUNNER · LOGISTICS OFFICER. The pilot's seat
   *  is pilotId above (the standing truth, extended — never a
   *  parallel record); these three are the new stations' seats. One
   *  hero per station, one station per hero (seatStation judges
   *  both). The engineer station is the ship's refit hands + her
   *  internal-repair trickle (Part B); the gunner and logistics
   *  stations carry their own lines (gunner-skills.ts,
   *  logistics-skills.ts). */
  engineerId: string | null;
  gunnerId: string | null;
  logisticsId: string | null;
  /** THE TOOL SEAT (game/ship-tool-seam.ts — its contract, landed
   *  by the salvage build): the fitted tool module's kind, and the
   *  gear-locker instance it is (modules are instances — fitting
   *  moves the piece from the locker to the seat). */
  toolKind: ShipToolKind | null;
  toolInstance: SalvageItem | null;
  presets: Record<string, VehicleFitCore>;
}

/** The command ship's four stations (Part C). */
export type ShipStation = "pilot" | "engineer" | "gunner" | "logistics";
export const SHIP_STATIONS: readonly ShipStation[] = ["pilot", "engineer", "gunner", "logistics"];

export interface KeeperLogEntry {
  at: number;
  vehicle: VehicleId;
  /** The keeper who acted (null = the post stood keeperless). */
  heroId: string | null;
  stage: "ask" | "draw" | "fuel" | "feed";
  /** Which ask this was (1 or 2) when stage is "ask". */
  askNumber?: number;
  /** One plain line, fit for the daily report. */
  detail: string;
  /** What a draw moved, when stage is "draw". */
  items?: { type: "pack" | "resource"; id: string; qty: number }[];
}

export interface VehicleLoadoutsState {
  buggy: BuggyFit;
  ship: ShipFit;
  /** Asks issued since the last draw/reset, per vehicle (0..2). */
  keeperAsks: Record<VehicleId, number>;
  keeperLog: KeeperLogEntry[];
}

function emptyCore(): VehicleFitCore {
  return { gunKind: null, tier: 0, rack: [], hazardDuty: null, gunInstance: null, platingInstance: null, platingKind: "plate", armorPoolPts: 0 };
}

export function emptyVehicleLoadouts(): VehicleLoadoutsState {
  return {
    buggy: { ...emptyCore(), driverId: null, gunnerId: null, presets: {} },
    ship: { ...emptyCore(), pilotId: null, engineerId: null, gunnerId: null, logisticsId: null, toolKind: null, toolInstance: null, presets: {} },
    keeperAsks: { buggy: 0, ship: 0 },
    keeperLog: [],
  };
}

// ---- the holder ----------------------------------------------------------------

/** The colony shape these verbs work on — structural, the
 *  pilot-skills pattern: this module never imports GameState. */
export interface VehicleFitHolder {
  vehicleFits?: VehicleLoadoutsState;
  resources: {
    embers?: number;
    chipsets?: number;
    supplies?: number;
    hazmat?: number;
    shots?: number;
    alloys?: number;
    medkit?: number;
    mechkit?: number;
    armorkit?: number;
    skmech?: number;
    gas?: number;
    battery?: number;
    plasma?: number;
    warplate?: number;
  };
  turretPacks?: TurretPackState | Partial<TurretPackState> | null;
  /** The modifier parts ledger (modifiers.ts) — read for rack lines. */
  modifiers?: import("./modifiers").ModifierState | null;
  /** The salvage ledger (salvage.ts) — the gear locker the
   *  instance-fitting verbs draw from and return to. */
  salvage?: SalvageState | null;
  leaders?: { id: string; specialty?: string | null }[];
  earnedHeroes?: { id: string }[];
  prologue?: { heroes?: { id: string; fate?: string | null }[] } | null;
  pilotSkills?: Record<string, { xp: number }>;
  mechSkills?: Record<string, { xp: number }>;
  /** The yard record (weapons & armor wave): holderShipClass reads
   *  the command ship's class from it structurally — the gun-class
   *  gate's input. Absent = scout, the standing class. */
  worldMap?: { shipyard?: { ships?: readonly { class?: string }[] } } | null;
}

function res(holder: VehicleFitHolder, id: RackResourceId): number {
  const v = holder.resources?.[id];
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

function setRes(holder: VehicleFitHolder, id: RackResourceId, value: number): void {
  holder.resources[id] = Math.max(0, Math.floor(value));
}

function packsOf(holder: VehicleFitHolder): TurretPackState {
  return turretPackStateOf(holder as { turretPacks?: Partial<TurretPackState> | null });
}

/** A person on the colony's roster: a Leader (his specialty is his
 *  trade) or a standing hero (prologue or earned; the fallen are
 *  remembered, not appointed — the escort rule). */
export function vehiclePersonOf(
  holder: VehicleFitHolder,
  heroId: string,
): { id: string; specialty?: string | null } | null {
  const leader = (holder.leaders ?? []).find((l) => l.id === heroId);
  if (leader) return { id: leader.id, specialty: leader.specialty ?? null };
  const earned = (holder.earnedHeroes ?? []).some((h) => h.id === heroId);
  if (earned) return { id: heroId };
  const pro = (holder.prologue?.heroes ?? []).find((h) => h.id === heroId);
  if (pro && pro.fate !== "fallen") return { id: heroId };
  return null;
}

// ---- get-or-create + tolerant sanitize ------------------------------------------

function sanitizeCore(raw: Partial<VehicleFitCore> | undefined): VehicleFitCore {
  const core = emptyCore();
  if (!raw || typeof raw !== "object") return core;
  core.gunKind = typeof raw.gunKind === "string" ? raw.gunKind : null;
  core.tier = typeof raw.tier === "number" && Number.isFinite(raw.tier) ? Math.max(0, Math.floor(raw.tier)) : 0;
  core.hazardDuty = raw.hazardDuty === "radiation" ? "radiation" : null;
  // Locker instances ride the fit only in their own slots — a gun
  // instance that isn't a gun, or a plating instance that isn't
  // armor, is a bent record and drops (never resurrected bent).
  const gi = saneSalvageItem(raw.gunInstance);
  core.gunInstance = gi && gi.kind === "gun" ? gi : null;
  const pi = saneSalvageItem(raw.platingInstance);
  core.platingInstance = pi && pi.kind === "armor" ? pi : null;
  core.platingKind = saneArmorKind(raw.platingKind);
  core.armorPoolPts = Math.max(
    0,
    Math.min(
      armorPoolMax(core.platingKind, core.tier),
      typeof raw.armorPoolPts === "number" && Number.isFinite(raw.armorPoolPts) ? Math.floor(raw.armorPoolPts) : armorPoolMax(core.platingKind, core.tier),
    ),
  );
  if (Array.isArray(raw.rack)) {
    for (const e of raw.rack) {
      if (!e || typeof e !== "object") continue;
      const qty = typeof e.qty === "number" && Number.isFinite(e.qty) ? Math.floor(e.qty) : 0;
      if (qty <= 0 || typeof e.id !== "string") continue;
      if (e.type === "crate") core.rack.push({ type: "crate", id: e.id, qty: 1 });
      else if (e.type === "pack" || e.type === "resource") core.rack.push({ type: e.type, id: e.id, qty });
    }
  }
  return core;
}

function sanitizePresets(raw: Record<string, Partial<VehicleFitCore>> | undefined): Record<string, VehicleFitCore> {
  const out: Record<string, VehicleFitCore> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [name, core] of Object.entries(raw)) {
    // The book's discipline holds on the read too: an over-long name
    // or a book past its cap sheds its tail, first-kept in order.
    if (name.length > PRESET_NAME_MAX) continue;
    if (Object.keys(out).length >= PRESET_CAP) break;
    const clean = sanitizeCore(core);
    // A preset never carries a locker instance (savePreset refuses
    // to record one) — a bent legacy record reads instance-free.
    clean.gunInstance = null;
    clean.platingInstance = null;
    out[name] = clean;
  }
  return out;
}

/** States this module has already sanitized — ensure returns the
 *  SAME object once a state is clean, so a caller's mutations are
 *  never stranded on a detached copy by the next ensure. */
const sanitizedFits = new WeakSet<object>();

/** The colony's fit records — get-or-create, sanitized. */
export function ensureVehicleFits(holder: VehicleFitHolder): VehicleLoadoutsState {
  const raw = holder.vehicleFits;
  if (!raw || typeof raw !== "object") {
    holder.vehicleFits = emptyVehicleLoadouts();
    sanitizedFits.add(holder.vehicleFits);
    return holder.vehicleFits;
  }
  if (sanitizedFits.has(raw)) return raw;
  const fits = emptyVehicleLoadouts();
  fits.buggy = { ...sanitizeCore(raw.buggy), driverId: typeof raw.buggy?.driverId === "string" ? raw.buggy.driverId : null, gunnerId: typeof raw.buggy?.gunnerId === "string" ? raw.buggy.gunnerId : null, presets: sanitizePresets(raw.buggy?.presets) };
  const shipToolInstance = saneSalvageItem(raw.ship?.toolInstance);
  fits.ship = {
    ...sanitizeCore(raw.ship),
    pilotId: typeof raw.ship?.pilotId === "string" ? raw.ship.pilotId : null,
    engineerId: typeof raw.ship?.engineerId === "string" ? raw.ship.engineerId : null,
    gunnerId: typeof raw.ship?.gunnerId === "string" ? raw.ship.gunnerId : null,
    logisticsId: typeof raw.ship?.logisticsId === "string" ? raw.ship.logisticsId : null,
    toolKind: raw.ship?.toolKind === "mining" || raw.ship?.toolKind === "salvage" ? raw.ship.toolKind : null,
    toolInstance: shipToolInstance && shipToolInstance.kind === "tool" ? shipToolInstance : null,
    presets: sanitizePresets(raw.ship?.presets),
  };
  fits.keeperAsks = {
    buggy: Math.max(0, Math.min(2, Math.floor(raw.keeperAsks?.buggy ?? 0) || 0)),
    ship: Math.max(0, Math.min(2, Math.floor(raw.keeperAsks?.ship ?? 0) || 0)),
  };
  fits.keeperLog = Array.isArray(raw.keeperLog) ? raw.keeperLog.slice(-KEEPER_LOG_CAP) : [];
  holder.vehicleFits = fits;
  sanitizedFits.add(fits);
  return fits;
}

export function fitOf(holder: VehicleFitHolder, vehicle: VehicleId): BuggyFit | ShipFit {
  const fits = ensureVehicleFits(holder);
  return vehicle === "buggy" ? fits.buggy : fits.ship;
}

/** How many of one rack resource sit loaded across BOTH vehicles'
 *  racks — suits on a rack have LEFT colony stores, and the deep-site
 *  gate reads stores only, so a lock line that cannot see the racks
 *  lies by omission (owner walk, Nov 25 2026: ten suits built, the
 *  Observatory still "locked" with no word of where they were). */
export function rackResourceCount(holder: VehicleFitHolder, id: RackResourceId): number {
  let n = 0;
  for (const vehicle of ["buggy", "ship"] as VehicleId[]) {
    for (const e of fitOf(holder, vehicle).rack) {
      if (e.type === "resource" && e.id === id) n += e.qty;
    }
  }
  return n;
}

/** Hazmat suits currently riding in vehicle racks (not in stores). */
export function hazmatInRacks(holder: VehicleFitHolder): number {
  return rackResourceCount(holder, "hazmat");
}

function coreOf(holder: VehicleFitHolder, vehicle: VehicleId): VehicleFitCore {
  return fitOf(holder, vehicle);
}

// ---- results + ledger -------------------------------------------------------------

/** One NEED / HAVE / SHORT line — the spelled-out ledger every
 *  refusal carries (Button-Is-Always-There + the Ledger Rule). */
export interface LedgerLine {
  label: string;
  need: number;
  have: number;
  short: number;
}

export interface FitResult {
  ok: boolean;
  /** One plain refusal line (present when ok is false). */
  error?: string;
  /** One plain success line. */
  note?: string;
  /** The spelled-out ledger behind the verdict, when amounts rule it. */
  ledger?: LedgerLine[];
}

function ledgerLine(label: string, need: number, have: number): LedgerLine {
  return { label, need, have, short: Math.max(0, need - have) };
}

// ---- the rack -----------------------------------------------------------------------

export function rackCount(fit: VehicleFitCore, type: RackEntry["type"], id: string): number {
  const e = fit.rack.find((r) => r.type === type && r.id === id);
  return e ? e.qty : 0;
}

export function rackItems(fit: VehicleFitCore): number {
  return fit.rack.reduce((sum, e) => sum + e.qty, 0);
}

export function rackCapacityFor(vehicle: VehicleId): number {
  return vehicle === "buggy" ? BUGGY_RACK_CAPACITY : SHIP_RACK_CAPACITY;
}

/** Rack capacity for a HOLDER — the base plus a fitted Deep Racks
 *  line's gift (modifiers.ts capacityAdd, Nov 21 2026). Every room
 *  computation reads capacity through here so the line's number is
 *  the rack's real number, not a card promise. */
export function rackCapacityForHolder(holder: VehicleFitHolder, vehicle: VehicleId): number {
  const add = holder.modifiers
    ? hostEffectOfParts(holder.modifiers.parts, { kind: "vehicle", ref: vehicle }).capacityAdd
    : 0;
  return rackCapacityFor(vehicle) + add;
}

export function crewFor(vehicle: VehicleId): number {
  return vehicle === "buggy" ? BUGGY_CREW : SHIP_CREW;
}

function rackAdd(fit: VehicleFitCore, type: "pack" | "resource", id: string, qty: number): void {
  const e = fit.rack.find((r) => r.type === type && r.id === id);
  if (e) e.qty += qty;
  else fit.rack.push({ type, id, qty });
}

function rackRemove(fit: VehicleFitCore, type: "pack" | "resource", id: string, qty: number): void {
  const i = fit.rack.findIndex((r) => r.type === type && r.id === id);
  if (i < 0) return;
  fit.rack[i].qty -= qty;
  if (fit.rack[i].qty <= 0) fit.rack.splice(i, 1);
}

function isRackResource(id: string): id is RackResourceId {
  return (RACK_RESOURCE_IDS as readonly string[]).includes(id);
}

/** LOAD THE RACK: put a thing aboard. Gear resources MOVE (the count
 *  leaves the colony stores — one truth, the ledger shows where it
 *  sits); turret packs ride as INTENTS (the turret-packs doctrine: a
 *  pack leaves inventory only at deploy, so loading names it — the
 *  deploy gate re-checks the count when it's spent). Capacity is the
 *  hard wall, and every refusal names its ledger. */
export function loadRack(
  holder: VehicleFitHolder,
  vehicle: VehicleId,
  item: { type: "pack" | "resource"; id: string },
  qty: number,
): FitResult {
  const fit = coreOf(holder, vehicle);
  const n = Math.floor(qty);
  if (!Number.isFinite(n) || n < 1) return { ok: false, error: "Load at least one." };
  if (item.type === "pack") {
    const spec = rackPackSpec(item.id);
    if (!spec) return { ok: false, error: "No such turret in the array." };
    const have = packCount(packsOf(holder), item.id);
    if (have < n) {
      return { ok: false, error: `Not enough ${spec.name} packs in inventory.`, ledger: [ledgerLine(`${spec.name} packs`, n, have)] };
    }
  } else {
    if (!isRackResource(item.id)) return { ok: false, error: "That doesn't ride a rack." };
    const have = res(holder, item.id);
    if (have < n) {
      return { ok: false, error: `Not enough ${RACK_RESOURCE_LABELS[item.id]} in stores.`, ledger: [ledgerLine(RACK_RESOURCE_LABELS[item.id], n, have)] };
    }
  }
  const room = rackCapacityForHolder(holder, vehicle) - rackItems(fit);
  if (n > room) {
    return { ok: false, error: "The rack is full — that won't ride.", ledger: [ledgerLine("Rack room (items)", n, Math.max(0, room))] };
  }
  if (item.type === "resource") setRes(holder, item.id as RackResourceId, res(holder, item.id as RackResourceId) - n);
  rackAdd(fit, item.type, item.id, n);
  return { ok: true, note: item.type === "pack" ? `Loaded on the rack.` : `Loaded on the rack — out of stores, aboard now.` };
}

/** UNLOAD THE RACK: take a thing back off. Gear returns to stores;
 *  a pack intent simply comes off the manifest. */
export function unloadRack(
  holder: VehicleFitHolder,
  vehicle: VehicleId,
  item: { type: "pack" | "resource"; id: string },
  qty: number,
): FitResult {
  const fit = coreOf(holder, vehicle);
  const n = Math.floor(qty);
  if (!Number.isFinite(n) || n < 1) return { ok: false, error: "Unload at least one." };
  const have = rackCount(fit, item.type, item.id);
  if (have < n) {
    const label = item.type === "pack" ? (rackPackSpec(item.id)?.name ?? item.id) : isRackResource(item.id) ? RACK_RESOURCE_LABELS[item.id] : item.id;
    return { ok: false, error: "The rack doesn't carry that many.", ledger: [ledgerLine(label, n, have)] };
  }
  rackRemove(fit, item.type, item.id, n);
  if (item.type === "resource" && isRackResource(item.id)) {
    setRes(holder, item.id, res(holder, item.id) + n);
  }
  return { ok: true, note: "Off the rack." };
}

// ---- the mount's backing --------------------------------------------------------------

/** The integral gun a machine carries with no pack behind it: the
 *  buggy's factory chaingun (pencil (a)'s "the buggy's own gun"), the
 *  ship's hull gun. Every other fitted kind is backed by ONE pack of
 *  its kind riding the rack — and the backing is LIVE truth: if that
 *  pack is spent elsewhere (a deploy consumed the count), the gun's
 *  backing is gone and this answers false, so the window reads SHORT
 *  and applyFit falls the judge back to the integral gun. */
export function integralGunKind(vehicle: VehicleId): string | null {
  return vehicle === "buggy" ? BUGGY_GUN_KIND : null;
}

/** THE SCOUT'S ONE GUN (owner ruling, Nov 12 2026): the command ship
 *  is a Scout — "a paper bag with eyes": little crew, a full rack,
 *  a radar for waypoints and hunting, and ONE gun, chaingun class,
 *  nothing heavier. Her own hull gun (the record's null) always
 *  stands; the only kind that may be FITTED to her is the chaingun.
 *  Every other kind is refused at the fitting door in plain words,
 *  and applyShipFit falls a legacy record naming one back to her
 *  hull gun — the judge never fires what the law forbids. */
export const SCOUT_GUN_KIND = BUGGY_GUN_KIND;
export function scoutGunAllowed(kind: string | null | undefined): boolean {
  return kind === null || kind === undefined || kind === SCOUT_GUN_KIND;
}

export function mountBacked(holder: VehicleFitHolder, vehicle: VehicleId): boolean {
  const fit = coreOf(holder, vehicle);
  // A locker instance IS its own backing — the piece is bolted on,
  // no pack stands behind it.
  if (fit.gunInstance) return true;
  if (!fit.gunKind || fit.gunKind === integralGunKind(vehicle)) return true;
  if (rackCount(fit, "pack", fit.gunKind) < 1) return false;
  return packCount(packsOf(holder), fit.gunKind) >= 1;
}

/** Return a fit's standing locker instances to the gear locker —
 *  the one motion every gun/plating change makes first, so a piece
 *  is never in two places and never eaten by a swap. */
function returnInstances(holder: VehicleFitHolder, fit: VehicleFitCore, which: { gun?: boolean; plating?: boolean }): void {
  const st = ensureSalvage(holder);
  if (which.gun && fit.gunInstance) {
    st.gear.push(fit.gunInstance);
    fit.gunInstance = null;
  }
  if (which.plating && fit.platingInstance) {
    st.gear.push(fit.platingInstance);
    fit.platingInstance = null;
  }
}

// ---- the field-refit gate -----------------------------------------------------------------

/** Which pack a field job needs aboard (the provisional split — one
 *  named place for the owner's pen): a mount swap is standard work
 *  (a mechanics kit, or skilled mechanics); plate work in the field
 *  is the advanced job (skilled mechanics aboard). */
export function fieldJobNeeds(job: "mount" | "plating"): { anyOf: RackResourceId[]; label: string } {
  return job === "mount"
    ? { anyOf: ["mechkit", "skmech"], label: "Mechanics pack in the rack" }
    : { anyOf: ["skmech"], label: "Advanced mechanics pack (skilled mechanics) in the rack" };
}

/** The hands question, answered for the window: who drives, and does
 *  he carry the skill (his own trade/seasoning, or skilled mechanics
 *  riding the rack — mech-skills.ts path 3). THE SHIP'S ENGINEER
 *  (Part B, crew-lines build): a hero seated at the ship's engineer
 *  station WITH the standing (his trade, or his seasoning on the
 *  wrench line) is the ship's refit hands before the pilot is
 *  asked — he is aboard for exactly this work, and seasonDriver
 *  pays the deed to the hands that did it. An engineer without the
 *  standing changes nothing: the pilot's path answers as before. */
export function refitHands(holder: VehicleFitHolder, vehicle: VehicleId): { driverId: string | null; skilled: boolean; via: "trade" | "seasoning" | "rack" | null } {
  const fit = fitOf(holder, vehicle);
  if (vehicle === "ship") {
    const engineerId = (fit as ShipFit).engineerId;
    if (engineerId) {
      const person = vehiclePersonOf(holder, engineerId);
      if (person?.specialty === "engineer") return { driverId: engineerId, skilled: true, via: "trade" };
      if (hasMechanicalSkill(holder, person ?? { id: engineerId })) return { driverId: engineerId, skilled: true, via: "seasoning" };
    }
  }
  const driverId = vehicle === "buggy" ? (fit as BuggyFit).driverId : (fit as ShipFit).pilotId;
  if (!driverId) return { driverId: null, skilled: false, via: null };
  const person = vehiclePersonOf(holder, driverId);
  if (person?.specialty === "engineer") return { driverId, skilled: true, via: "trade" };
  if (hasMechanicalSkill(holder, person ?? { id: driverId })) return { driverId, skilled: true, via: "seasoning" };
  if (rackCount(fit, "resource", "skmech") >= 1) return { driverId, skilled: true, via: "rack" };
  return { driverId, skilled: false, via: null };
}

export interface FitContext {
  /** At base, the Armory's cranes do the work: gates sleep, presets
   *  may swap. In the field, the refit gates stand. */
  atBase: boolean;
  /** The vehicle is under way — no field work happens at speed. */
  moving?: boolean;
  /** THE SHIP'S HULL CLASS (weapons & armor wave): the gun-class
   *  gate reads it (spec §1 fit shape). Absent = scout — the
   *  command ship's standing class, so every caller that never
   *  learned classes judges exactly as before. The fit doors pass
   *  the class the yard record names (commandShipClassOf). */
  shipClass?: ShipClass;
}

/** The hull class a holder's yard record names for its command ship
 *  — read STRUCTURALLY from worldMap (this module cannot import the
 *  ship-loadout read: it imports this one). An absent or bent record
 *  reads scout, the standing class. */
const SHIP_CLASS_WORDS: readonly string[] = ["scout", "herald", "frigate", "vanguard", "bulwark", "fatcat", "tender"];
export function holderShipClass(holder: VehicleFitHolder): ShipClass {
  const wm = (holder as { worldMap?: unknown }).worldMap;
  if (wm && typeof wm === "object") {
    const ships = (wm as { shipyard?: { ships?: unknown } }).shipyard?.ships;
    if (Array.isArray(ships) && ships.length > 0) {
      const cls = (ships[0] as { class?: unknown } | null)?.class;
      if (typeof cls === "string" && SHIP_CLASS_WORDS.includes(cls)) return cls as ShipClass;
    }
  }
  return "scout";
}

/** The field-refit gate: returns a refusal, or null when the work may
 *  proceed. Order matters — the window voices the FIRST refusal:
 *  stopped, then hands, then skill, then the pack the job needs. */
function fieldRefitGate(
  holder: VehicleFitHolder,
  vehicle: VehicleId,
  job: "mount" | "plating",
  ctx: FitContext,
): FitResult | null {
  if (ctx.atBase) return null;
  if (ctx.moving) return { ok: false, error: "Not at speed — stop her first, then work." };
  const fit = coreOf(holder, vehicle);
  const hands = refitHands(holder, vehicle);
  if (!hands.driverId) {
    return { ok: false, error: vehicle === "buggy" ? "No driver appointed — nobody's hands are on her." : "No pilot seated — nobody's hands are on her." };
  }
  if (!hands.skilled) {
    return {
      ok: false,
      error: "No mechanical skill aboard — the work needs an engineer, a seasoned wrench, or skilled mechanics in the rack.",
      ledger: [ledgerLine("Mechanical skill aboard", 1, 0)],
    };
  }
  const need = fieldJobNeeds(job);
  const have = need.anyOf.reduce((sum, id) => sum + rackCount(fit, "resource", id), 0);
  if (have < 1) {
    return { ok: false, error: `No ${job === "mount" ? "mechanics pack" : "advanced mechanics pack"} aboard — field work runs on packs.`, ledger: [ledgerLine(need.label, 1, have)] };
  }
  return null;
}

function seasonDriver(holder: VehicleFitHolder, vehicle: VehicleId): void {
  const hands = refitHands(holder, vehicle);
  if (hands.driverId) awardMechXp(holder as { mechSkills?: Record<string, { xp: number }> }, hands.driverId, "fieldRefit");
}

// ---- fitting verbs ---------------------------------------------------------------------------

/** FIT THE GUN (the buggy's MOUNT / the ship's GUNS). kind null (or
 *  the integral kind) strips back to the machine's own gun. Any other
 *  kind comes FROM THE RACK: its pack rides there first — one path,
 *  no hidden moves; the old gun's pack stays aboard as cargo. */
export function fitGun(
  holder: VehicleFitHolder,
  vehicle: VehicleId,
  kind: string | null,
  ctx: FitContext,
): FitResult {
  const fit = coreOf(holder, vehicle);
  const integral = integralGunKind(vehicle);
  const target = kind === integral ? null : kind;
  if (vehicle === "ship" && target !== null) {
    // THE GUN-CLASS GATE (weapons & armor wave — spec §1 fit shape):
    // the scout's one-gun law, extended per hull class. The class
    // comes from the caller's context (the doors read the yard
    // record); absent, she is the Scout and the standing law stands.
    const cls = ctx.shipClass ?? "scout";
    if (!gunClassAllowed(cls, target)) {
      return { ok: false, error: gunClassGateLine(cls, target) ?? "That gun can't ride this hull." };
    }
  }
  if (target !== null) {
    const profile = vehicle === "buggy" ? mountProfileFor(target) : shipGunProfileFor(target);
    if (!profile) {
      const spec = (turretPackSpec(target)?.name ?? target);
      return { ok: false, error: `${spec} has no gun that shoots at figures — it can't ride ${vehicle === "buggy" ? "the mount" : "the mounts"}.` };
    }
  }
  if (!ctx.atBase) {
    const gate = fieldRefitGate(holder, vehicle, "mount", ctx);
    if (gate) return gate;
  }
  if (target !== null && rackCount(fit, "pack", target) < 1) {
    const spec = turretPackSpec(target);
    const inInventory = packCount(packsOf(holder), target);
    return {
      ok: false,
      error: inInventory > 0
        ? `The ${spec?.name ?? target} rides from the rack — a pack stands in inventory; load it on the rack first.`
        : `No ${spec?.name ?? target} pack owned — build one in the Armory first.`,
      ledger: [ledgerLine(`${spec?.name ?? target} pack on the rack`, 1, 0), ledgerLine(`${spec?.name ?? target} packs in inventory`, 0, inInventory)],
    };
  }
  // The record stores null for the integral gun (the buggy's factory
  // chaingun, the ship's hull gun) — a fitted kind is always a
  // pack-backed kind. (The `integral` binding documents the mapping.)
  void integral;
  // A standing locker-instance gun comes off first — back to the
  // locker, never eaten by the swap.
  returnInstances(holder, fit, { gun: true });
  fit.gunKind = target;
  if (!ctx.atBase) seasonDriver(holder, vehicle);
  return { ok: true, note: target === null ? "Back to her own gun." : `${turretPackSpec(target)?.name ?? target} fitted.` };
}

/** FIT THE ARMOR (the buggy's PLATING / the ship's HULL), tier by
 *  tier: one armor kit per tier, committed while the tier stands and
 *  returned when it comes off. At base the kits draw from stores; in
 *  the field they draw from the rack — the expedition kit is what
 *  you HAVE out there. */
export function fitPlating(
  holder: VehicleFitHolder,
  vehicle: VehicleId,
  tier: number,
  ctx: FitContext,
  kind?: ArmorKind | null,
): FitResult {
  const fit = coreOf(holder, vehicle);
  // Kit work and instance plating never mix on one hull: a salvaged
  // piece comes off through its own door first.
  if (fit.platingInstance) {
    return { ok: false, error: `Her plating is a salvaged piece (Tier ${Math.floor(fit.tier) || 0}) — unfit it before kit work.` };
  }
  const max = vehicle === "buggy" ? BUGGY_PLATING_MAX_TIER : SHIP_HULL_MAX_TIER;
  const want = Math.max(0, Math.min(max, Math.floor(tier) || 0));
  const cur = Math.max(0, Math.min(max, Math.floor(fit.tier) || 0));
  // THE KIND (weapons & armor wave — spec §3): a fit wears ONE kind.
  // Changing the kind is yard work (the tier's kits are re-laid, not
  // re-bought — the fit keeps the standing armorkit price; wave 3's
  // line prices the kinds' own bills). The pool refills on any
  // refit: fresh plate IS the repair (spec §3: pools restore by
  // repair, never in flight — and a refit never happens in flight).
  const wantKind: ArmorKind = kind ? saneArmorKind(kind) : fit.platingKind;
  const kindChange = wantKind !== fit.platingKind;
  if (kindChange && !ctx.atBase) {
    return { ok: false, error: "Armor kind is yard work — she wears one kind at a time. Change it at base, where the cranes are." };
  }
  if (want === cur && !kindChange) return { ok: true, note: "Already wearing that." };
  if (!ctx.atBase) {
    const gate = fieldRefitGate(holder, vehicle, "plating", ctx);
    if (gate) return gate;
  }
  const delta = want - cur;
  if (delta > 0) {
    // Kits come aboard: from the rack in the field, from stores at base.
    if (ctx.atBase) {
      const have = res(holder, "armorkit");
      if (have < delta) return { ok: false, error: "Not enough armor kits in stores.", ledger: [ledgerLine("Armor kits", delta, have)] };
      setRes(holder, "armorkit", have - delta);
    } else {
      const have = rackCount(fit, "resource", "armorkit");
      if (have < delta) return { ok: false, error: "Not enough armor kits on the rack.", ledger: [ledgerLine("Armor kits on the rack", delta, have)] };
      rackRemove(fit, "resource", "armorkit", delta);
    }
  } else {
    // Kits come off: back aboard the rack in the field, back to stores at base.
    if (ctx.atBase) setRes(holder, "armorkit", res(holder, "armorkit") + (-delta));
    else rackAdd(fit, "resource", "armorkit", -delta);
  }
  fit.tier = want;
  fit.platingKind = wantKind;
  fit.armorPoolPts = armorPoolMax(wantKind, want);
  if (!ctx.atBase) seasonDriver(holder, vehicle);
  return {
    ok: true,
    note: want === 0
      ? "Plate stripped — bare and fast."
      : `Tier ${want} ${wantKind} on.${armorPoolMax(wantKind, want) > 0 ? ` Soak pool full: ${armorPoolMax(wantKind, want)}.` : ""}`,
  };
}

// ---- the tool seat + the gear-locker instances (salvage build, Nov 22 2026) ---------

/** The tool module's plain name for the fitting lines. */
function toolName(kind: ShipToolKind): string {
  return kind === "salvage" ? "Salvage module" : "Mining module";
}

/** FIT THE TOOL (the command ship's tool seat — ship-tool-seam.ts's
 *  contract): a module is a gear-locker INSTANCE; fitting moves the
 *  piece from the locker to the seat, unfitting returns it. Whole
 *  pieces are fitted before remnants when the locker holds both.
 *  NO field-refit gate stands here (a crew call, named in the
 *  salvage checkpoint): a tool module is a plug-in the seated
 *  pilot swaps from his own chair — the recovery verbs' class of
 *  work, not a mount refit — so the scan gate's GO door can land
 *  a seated pilot on a working seat without sending him through
 *  the crew tab first. Gun/plating instance fits keep the
 *  standing field-refit law; the module's OWN gate is judged at
 *  work time, where it belongs. */
export function fitTool(
  holder: VehicleFitHolder,
  kind: ShipToolKind | null,
  ctx: FitContext,
): FitResult {
  const fit = fitOf(holder, "ship") as ShipFit;
  if (kind === null) {
    if (!fit.toolInstance && !fit.toolKind) return { ok: true, note: "The tool seat stands empty." };
    if (fit.toolInstance) ensureSalvage(holder).gear.push(fit.toolInstance);
    fit.toolInstance = null;
    fit.toolKind = null;
    return { ok: true, note: "Tool seat emptied — the module is back in the gear locker." };
  }
  if (fit.toolKind === kind && fit.toolInstance) return { ok: true, note: `${toolName(kind)} already fitted.` };
  const st = ensureSalvage(holder);
  const candidates = st.gear
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item.kind === "tool" && item.ref === kind);
  if (candidates.length === 0) {
    return {
      ok: false,
      error: `No ${toolName(kind)} in the gear locker — modules come off wrecks and the production line.`,
      ledger: [ledgerLine(`${toolName(kind)} in the gear locker`, 1, 0)],
    };
  }
  void ctx;
  // Whole before remnant — a commander fits his best piece first.
  const pick = candidates.find(({ item }) => !item.remnant) ?? candidates[0];
  st.gear.splice(pick.idx, 1);
  if (fit.toolInstance) st.gear.push(fit.toolInstance);
  fit.toolInstance = pick.item;
  fit.toolKind = kind;
  if (!ctx.atBase) seasonDriver(holder, "ship");
  return { ok: true, note: `${toolName(kind)} fitted in the tool seat${pick.item.remnant ? " (a remnant piece — she works whole; the remnant law does not name tools)" : ""}.` };
}

/** FIT A GEAR-LOCKER GUN — a salvaged weapon as an INSTANCE: the
 *  piece itself bolts to the mount (no pack stands behind it), and
 *  a remnant piece fires at half rate in the judge (applyFit writes
 *  the flag; the profile readers price it). itemId null unfits the
 *  standing instance gun back to the locker. The same lawfulness
 *  gates as fitGun stand: the Scout's one gun, a real profile. */
export function fitGearGun(
  holder: VehicleFitHolder,
  vehicle: VehicleId,
  itemId: string | null,
  ctx: FitContext,
): FitResult {
  const fit = coreOf(holder, vehicle);
  if (itemId === null) {
    if (!fit.gunInstance) return { ok: true, note: "No salvaged gun stands fitted." };
    if (!ctx.atBase) {
      const gate = fieldRefitGate(holder, vehicle, "mount", ctx);
      if (gate) return gate;
    }
    returnInstances(holder, fit, { gun: true });
    fit.gunKind = null;
    if (!ctx.atBase) seasonDriver(holder, vehicle);
    return { ok: true, note: "Salvaged gun off — back in the gear locker. Her own gun stands." };
  }
  const st = ensureSalvage(holder);
  const idx = st.gear.findIndex((i) => i.id === itemId && i.kind === "gun");
  if (idx < 0) return { ok: false, error: "That piece isn't in the gear locker." };
  const item = st.gear[idx];
  if (vehicle === "ship") {
    // The same gun-class gate as fitGun (weapons & armor wave).
    const cls = ctx.shipClass ?? "scout";
    if (!gunClassAllowed(cls, item.ref)) {
      return { ok: false, error: gunClassGateLine(cls, item.ref) ?? "That gun can't ride this hull." };
    }
  }
  const profile = vehicle === "buggy" ? mountProfileFor(item.ref) : shipGunProfileFor(item.ref);
  if (!profile) {
    const spec = turretPackSpec(item.ref)?.name ?? item.ref;
    return { ok: false, error: `${spec} has no gun that shoots at figures — it can't ride ${vehicle === "buggy" ? "the mount" : "the mounts"}.` };
  }
  if (!ctx.atBase) {
    const gate = fieldRefitGate(holder, vehicle, "mount", ctx);
    if (gate) return gate;
  }
  returnInstances(holder, fit, { gun: true });
  st.gear.splice(idx, 1);
  fit.gunInstance = item;
  // The record's convention: the integral kind stores as null —
  // the instance record itself names the piece.
  fit.gunKind = item.ref === integralGunKind(vehicle) ? null : item.ref;
  if (!ctx.atBase) seasonDriver(holder, vehicle);
  const spec = turretPackSpec(item.ref)?.name ?? item.ref;
  return { ok: true, note: item.remnant ? `${spec} fitted — a REMNANT: half rate of fire, full damage.` : `${spec} fitted — whole.` };
}

/** FIT A GEAR-LOCKER PLATING PIECE — a salvaged armor instance:
 *  its tier goes on whole (a remnant protects at half in the
 *  judges). Kit-built plating and an instance never mix: kit work
 *  strips first (its own door), and fitting an instance over
 *  standing kits is refused in plain words. itemId null unfits. */
export function fitGearPlating(
  holder: VehicleFitHolder,
  vehicle: VehicleId,
  itemId: string | null,
  ctx: FitContext,
): FitResult {
  const fit = coreOf(holder, vehicle);
  const max = vehicle === "buggy" ? BUGGY_PLATING_MAX_TIER : SHIP_HULL_MAX_TIER;
  if (itemId === null) {
    if (!fit.platingInstance) return { ok: true, note: "No salvaged plating stands fitted." };
    if (!ctx.atBase) {
      const gate = fieldRefitGate(holder, vehicle, "plating", ctx);
      if (gate) return gate;
    }
    returnInstances(holder, fit, { plating: true });
    fit.tier = 0;
    fit.armorPoolPts = 0;
    if (!ctx.atBase) seasonDriver(holder, vehicle);
    return { ok: true, note: "Salvaged plating off — back in the gear locker. Bare hull." };
  }
  const st = ensureSalvage(holder);
  const idx = st.gear.findIndex((i) => i.id === itemId && i.kind === "armor");
  if (idx < 0) return { ok: false, error: "That piece isn't in the gear locker." };
  const item = st.gear[idx];
  const tier = Math.max(0, Math.floor(item.tier ?? 0));
  if (tier < 1) return { ok: false, error: "That piece carries no plating tier." };
  if (tier > max) return { ok: false, error: `Tier ${tier} plating is more than ${vehicle === "buggy" ? "the cage" : "her frame"} can wear (max Tier ${max}).` };
  if (!fit.platingInstance && fit.tier > 0) {
    return { ok: false, error: "Kit plating stands on her — strip it before a salvaged piece goes on." };
  }
  if (!ctx.atBase) {
    const gate = fieldRefitGate(holder, vehicle, "plating", ctx);
    if (gate) return gate;
  }
  returnInstances(holder, fit, { plating: true });
  st.gear.splice(idx, 1);
  fit.platingInstance = item;
  fit.tier = tier;
  // A salvaged piece wears PLATE (weapons & armor wave): the salvage
  // record names no armor kind — the scuttle's kind roll is the
  // salvage module's own pencil, not this wave's. Plate = no pool.
  // A PRODUCED piece (production line, wave 3) carries its kind on
  // the record: it fits AS its kind, pool and all — a remnant's pool
  // stands at half, like its protection (PENCIL).
  fit.platingKind = item.armorKind ? saneArmorKind(item.armorKind) : "plate";
  fit.armorPoolPts = item.armorKind
    ? Math.floor(armorPoolMax(fit.platingKind, tier) * (item.remnant ? 0.5 : 1))
    : 0;
  if (!ctx.atBase) seasonDriver(holder, vehicle);
  return { ok: true, note: item.remnant ? `Tier ${tier} plating on — a REMNANT: protects at half.` : `Tier ${tier} plating on — whole.` };
}

/** SEAT THE PILOT / APPOINT THE DRIVER — the person is part of the
 *  loadout. Only a standing member of the roster can be seated. */
export function seatPerson(holder: VehicleFitHolder, vehicle: VehicleId, heroId: string | null): FitResult {
  const fit = fitOf(holder, vehicle);
  if (heroId !== null && !vehiclePersonOf(holder, heroId)) {
    return { ok: false, error: "That hero is not among your standing heroes." };
  }
  if (vehicle === "buggy") {
    const bf = fit as BuggyFit;
    // One hero, one seat aboard the buggy: appointing the seated
    // gunner as driver stands him down from the gun.
    if (heroId !== null && bf.gunnerId === heroId) bf.gunnerId = null;
    bf.driverId = heroId;
  }
  else {
    // The pilot's seat is one of the ship's four stations: seating
    // him there stands him down from any other station he held
    // (one hero, one station — seatStation's law, kept here too).
    if (heroId !== null) clearShipStations(holder, heroId);
    (fit as ShipFit).pilotId = heroId;
  }
  return { ok: true, note: heroId === null ? "Seat emptied." : "Seated." };
}

// ---- the crew stations (Part C, owner Nov 9 2026) ------------------------------

/** Who sits in a ship station, by the fit record's own truth. */
export function stationHeroOf(holder: VehicleFitHolder, station: ShipStation): string | null {
  const fit = fitOf(holder, "ship") as ShipFit;
  switch (station) {
    case "pilot": return fit.pilotId;
    case "engineer": return fit.engineerId;
    case "gunner": return fit.gunnerId;
    case "logistics": return fit.logisticsId;
  }
}

/** The station a hero currently holds aboard the ship, if any. */
export function stationOfHero(holder: VehicleFitHolder, heroId: string): ShipStation | null {
  for (const station of SHIP_STATIONS) if (stationHeroOf(holder, station) === heroId) return station;
  return null;
}

/** Stand a hero down from every ship station he holds. */
function clearShipStations(holder: VehicleFitHolder, heroId: string): void {
  const fit = fitOf(holder, "ship") as ShipFit;
  if (fit.pilotId === heroId) fit.pilotId = null;
  if (fit.engineerId === heroId) fit.engineerId = null;
  if (fit.gunnerId === heroId) fit.gunnerId = null;
  if (fit.logisticsId === heroId) fit.logisticsId = null;
}

/** SEAT A STATION (Part C): one hero per station, one station per
 *  hero — seating a hero anywhere stands him down everywhere else
 *  aboard the ship first. The pilot's station routes through the
 *  standing pilot seat (pilotId — the one truth, extended). Only a
 *  standing member of the roster can be seated. */
export function seatStation(holder: VehicleFitHolder, station: ShipStation, heroId: string | null): FitResult {
  if (heroId !== null && !vehiclePersonOf(holder, heroId)) {
    return { ok: false, error: "That hero is not among your standing heroes." };
  }
  if (station === "pilot") return seatPerson(holder, "ship", heroId);
  const fit = fitOf(holder, "ship") as ShipFit;
  if (heroId !== null) clearShipStations(holder, heroId);
  if (station === "engineer") fit.engineerId = heroId;
  else if (station === "gunner") fit.gunnerId = heroId;
  else fit.logisticsId = heroId;
  return { ok: true, note: heroId === null ? "Station emptied." : "Stationed." };
}

/** The buggy's crew, by the fit record's own truth. */
export function buggyCrewOf(holder: VehicleFitHolder): { driverId: string | null; gunnerId: string | null } {
  const fit = fitOf(holder, "buggy") as BuggyFit;
  return { driverId: fit.driverId, gunnerId: fit.gunnerId };
}

/** SEAT THE BUGGY'S GUNNER (owner, Nov 26 2026): any standing hero
 *  may work the cage gun — no role-lock (the FREEDOM law). One hero,
 *  one seat aboard the buggy: seating the driver at the gun stands
 *  him down from the wheel (seatPerson judges the reverse). Standing
 *  the gunner down is free, and NOTHING else unseats him — least of
 *  all the driver stepping off: the seat is the posted truth the
 *  ground layer reads while the driver is out on foot. */
export function seatBuggyGunner(holder: VehicleFitHolder, heroId: string | null): FitResult {
  if (heroId !== null && !vehiclePersonOf(holder, heroId)) {
    return { ok: false, error: "That hero is not among your standing heroes." };
  }
  const fit = fitOf(holder, "buggy") as BuggyFit;
  if (heroId !== null && fit.driverId === heroId) fit.driverId = null;
  fit.gunnerId = heroId;
  return { ok: true, note: heroId === null ? "Gunner stood down." : "Gunner seated." };
}

/** Set the vehicle's hazard duty — the site/scene builds own the
 *  call in play; the window carries the switch so a commander can
 *  ready a machine for the ground it's headed to. */
export function setHazardDuty(holder: VehicleFitHolder, vehicle: VehicleId, duty: "radiation" | null): FitResult {
  coreOf(holder, vehicle).hazardDuty = duty;
  return { ok: true, note: duty === "radiation" ? "Readied for radiation ground." : "Hazard duty cleared." };
}

// ---- presets -------------------------------------------------------------------------------------

/** Preset discipline — the formation book's own law, mirrored (the war
 *  room caps names at 40 and the book at 25): a preset name runs to 40
 *  characters, and a machine's book holds 25 presets. */
export const PRESET_NAME_MAX = 40;
export const PRESET_CAP = 25;

/** SAVE A PRESET: the whole fit — gun, tiers, rack — under a name.
 *  People are not cargo: the seated pilot/driver is NOT in a preset. */
export function savePreset(holder: VehicleFitHolder, vehicle: VehicleId, name: string): FitResult {
  const fit = fitOf(holder, vehicle);
  const clean = name.trim();
  if (!clean) return { ok: false, error: "Name the preset first." };
  if (clean.length > PRESET_NAME_MAX) {
    return { ok: false, error: `Preset names run to ${PRESET_NAME_MAX} characters.` };
  }
  if (!fit.presets[clean] && Object.keys(fit.presets).length >= PRESET_CAP) {
    return { ok: false, error: `Her book holds ${PRESET_CAP} presets — strike one to save another.` };
  }
  // A preset is a paper fit — gun kind, tiers, rack. A locker
  // INSTANCE is a physical piece; a preset cannot hold it (the
  // same piece would stand in two fits at once).
  if (fit.gunInstance || fit.platingInstance) {
    return { ok: false, error: "A salvaged piece stands fitted — presets can't hold salvaged pieces. Unfit it first." };
  }
  fit.presets[clean] = {
    gunKind: fit.gunKind,
    tier: fit.tier,
    rack: fit.rack.map((e) => ({ ...e })),
    hazardDuty: fit.hazardDuty,
    gunInstance: null,
    platingInstance: null,
    platingKind: fit.platingKind,
    armorPoolPts: fit.armorPoolPts,
  };
  return { ok: true, note: `Preset “${clean}” saved.` };
}

export function deletePreset(holder: VehicleFitHolder, vehicle: VehicleId, name: string): FitResult {
  const fit = fitOf(holder, vehicle);
  if (!fit.presets[name]) return { ok: false, error: "No preset by that name." };
  delete fit.presets[name];
  return { ok: true, note: `Preset “${name}” struck.` };
}

/** RENAME A PRESET: the fit doesn't move — only its name in the book.
 *  The book's order stands (the renamed preset keeps its place), and a
 *  name another preset already carries is refused, never merged. */
export function renamePreset(holder: VehicleFitHolder, vehicle: VehicleId, name: string, to: string): FitResult {
  const fit = fitOf(holder, vehicle);
  const preset = fit.presets[name];
  if (!preset) return { ok: false, error: "No preset by that name." };
  const clean = to.trim();
  if (!clean) return { ok: false, error: "Name the preset first." };
  if (clean.length > PRESET_NAME_MAX) {
    return { ok: false, error: `Preset names run to ${PRESET_NAME_MAX} characters.` };
  }
  if (clean === name) return { ok: true, note: `Preset “${name}” — same name, nothing moved.` };
  if (fit.presets[clean]) return { ok: false, error: `A preset named “${clean}” already stands in her book.` };
  const rebuilt: Record<string, VehicleFitCore> = {};
  for (const [k, v] of Object.entries(fit.presets)) rebuilt[k === name ? clean : k] = v;
  fit.presets = rebuilt;
  return { ok: true, note: `Preset “${name}” is now “${clean}”.` };
}

/** APPLY A PRESET — AT BASE ONLY, and all-or-nothing: the whole fit
 *  swaps in one motion, or nothing moves and the ledger names the
 *  short. (The field path is the refit gate, piece by piece — a
 *  preset is a base crane job.) */
export function applyPreset(holder: VehicleFitHolder, vehicle: VehicleId, name: string, ctx: FitContext): FitResult {
  const fit = fitOf(holder, vehicle);
  const preset = fit.presets[name];
  if (!preset) return { ok: false, error: "No preset by that name." };
  if (!ctx.atBase) return { ok: false, error: "Presets swap at base — in the field, the rack and the wrench do it piece by piece." };
  // A sealed crate rides whole or not at all (crates.ts): the swap below
  // rebuilds the rack from the preset and would strand the crate's
  // record aboard a rack that no longer lists it. Refuse, by name.
  if (fit.rack.some((e) => e.type === "crate")) {
    return { ok: false, error: "A sealed crate rides her rack — unload it before a preset swap." };
  }
  // Simulate against everything the swap can draw on: stores + what
  // the current fit gives back (its rack gear + its committed kits).
  const avail = new Map<string, number>();
  for (const id of RACK_RESOURCE_IDS) avail.set(id, res(holder, id) + rackCount(fit, "resource", id));
  avail.set("armorkit", (avail.get("armorkit") ?? 0) + Math.max(0, Math.floor(fit.tier) || 0));
  const lines: LedgerLine[] = [];
  for (const e of preset.rack) {
    if (e.type !== "resource") continue;
    const have = avail.get(e.id) ?? 0;
    if (e.qty > have) lines.push(ledgerLine(isRackResource(e.id) ? RACK_RESOURCE_LABELS[e.id] : e.id, e.qty, have));
  }
  const max = vehicle === "buggy" ? BUGGY_PLATING_MAX_TIER : SHIP_HULL_MAX_TIER;
  const presetTier = Math.max(0, Math.min(max, Math.floor(preset.tier) || 0));
  if (presetTier > (avail.get("armorkit") ?? 0)) lines.push(ledgerLine("Armor kits (plate tiers)", presetTier, avail.get("armorkit") ?? 0));
  if (lines.length > 0) return { ok: false, error: "The preset can't be made whole from what you hold — nothing was swapped.", ledger: lines };
  // Standing locker instances return to the locker first — the
  // swap rebuilds the fit from the preset and must not eat a piece.
  returnInstances(holder, fit, { gun: true, plating: true });
  // Execute: current rack gear returns to stores, plate kits return,
  // then the preset is built from stores.
  for (const e of [...fit.rack]) {
    if (e.type === "resource" && isRackResource(e.id)) {
      setRes(holder, e.id, res(holder, e.id) + e.qty);
      rackRemove(fit, "resource", e.id, e.qty);
    }
  }
  if (fit.tier > 0) setRes(holder, "armorkit", res(holder, "armorkit") + Math.floor(fit.tier));
  // Pack intents swap whole (intents move no counts).
  fit.rack = preset.rack.filter((e) => e.type === "pack").map((e) => ({ ...e }));
  for (const e of preset.rack) {
    if (e.type !== "resource" || !isRackResource(e.id)) continue;
    setRes(holder, e.id, res(holder, e.id) - e.qty);
    rackAdd(fit, "resource", e.id, e.qty);
  }
  if (presetTier > 0) setRes(holder, "armorkit", res(holder, "armorkit") - presetTier);
  fit.tier = presetTier;
  fit.gunKind = preset.gunKind;
  fit.hazardDuty = preset.hazardDuty;
  // The preset's armor kind rides the swap (weapons & armor wave):
  // a preset is a whole fit, kind included — and a swap is a refit,
  // so the pool stands at the preset's recorded value.
  fit.platingKind = preset.platingKind;
  fit.armorPoolPts = Math.min(preset.armorPoolPts, armorPoolMax(preset.platingKind, presetTier));
  return { ok: true, note: `Preset “${name}” on her.` };
}

// ---- the one change door (API + both UI doors speak this) ------------------------------------------

export type VehicleFitChange =
  | { type: "fit-gun"; kind: string | null }
  | { type: "fit-plating"; tier: number; kind?: ArmorKind }
  | { type: "fit-tool"; kind: ShipToolKind | null }
  | { type: "fit-gear-gun"; itemId: string | null }
  | { type: "fit-gear-plating"; itemId: string | null }
  | { type: "load-rack"; item: { type: "pack" | "resource"; id: string }; qty: number }
  | { type: "unload-rack"; item: { type: "pack" | "resource"; id: string }; qty: number }
  | { type: "seat"; heroId: string | null }
  | { type: "seat-gunner"; heroId: string | null }
  | { type: "seat-station"; station: Exclude<ShipStation, "pilot">; heroId: string | null }
  | { type: "hazard-duty"; duty: "radiation" | null }
  | { type: "save-preset"; name: string }
  | { type: "apply-preset"; name: string }
  | { type: "delete-preset"; name: string }
  | { type: "rename-preset"; name: string; to: string };

export function applyVehicleFit(
  holder: VehicleFitHolder,
  vehicle: VehicleId,
  change: VehicleFitChange,
  ctx: FitContext,
): FitResult {
  // The gun-class gate reads the hull's class: the caller's context
  // may name it; else it reads the holder's own yard record (the
  // server's state IS the holder — its worldMap names the class).
  const ctx2: FitContext =
    vehicle === "ship" && !ctx.shipClass ? { ...ctx, shipClass: holderShipClass(holder) } : ctx;
  switch (change.type) {
    case "fit-gun": return fitGun(holder, vehicle, change.kind, ctx2);
    case "fit-plating": return fitPlating(holder, vehicle, change.tier, ctx2, change.kind);
    case "fit-tool":
      // The tool seat is the command ship's alone.
      return vehicle === "ship"
        ? fitTool(holder, change.kind, ctx)
        : { ok: false, error: "The tool seat is the command ship's — the buggy has no tool seat." };
    case "fit-gear-gun": return fitGearGun(holder, vehicle, change.itemId, ctx2);
    case "fit-gear-plating": return fitGearPlating(holder, vehicle, change.itemId, ctx2);
    case "load-rack": return loadRack(holder, vehicle, change.item, change.qty);
    case "unload-rack": return unloadRack(holder, vehicle, change.item, change.qty);
    case "seat": return seatPerson(holder, vehicle, change.heroId);
    case "seat-gunner":
      // The buggy's own seat verb (the driver's "seat" pattern, not
      // a ship station): the ship stations HER gunner through
      // seat-station, and this door says so in plain words.
      return vehicle === "buggy"
        ? seatBuggyGunner(holder, change.heroId)
        : { ok: false, error: "The buggy's gunner seat is hers alone — the command ship stations her gunner." };
    case "seat-station":
      // THE FENCE REMOVED (owner, Nov 30 2026 — the buggy gunner,
      // full completion): this door once refused EVERY station
      // change on the buggy ("Stations are the command ship's
      // crew"), so a gunner appointment that arrived station-named
      // bounced off a buggy whose own fit record runs driver +
      // gunner. The buggy's GUNNER is the same seat whichever door
      // names him: a station-named gunner appointment lands on her
      // gunner seat through seatBuggyGunner, judged by the same
      // one-hero-one-seat law. The other stations stay the ship's
      // shape — the buggy carries no engineer or logistics post to
      // appoint to, and that refusal names the buggy's own crew.
      if (vehicle === "buggy" && change.station === "gunner") {
        return seatBuggyGunner(holder, change.heroId);
      }
      return vehicle === "ship"
        ? seatStation(holder, change.station, change.heroId)
        : { ok: false, error: `The buggy has no ${change.station} station — her crew is a driver and a gunner.` };
    case "hazard-duty": return setHazardDuty(holder, vehicle, change.duty);
    case "save-preset": return savePreset(holder, vehicle, change.name);
    case "apply-preset": return applyPreset(holder, vehicle, change.name, ctx);
    case "delete-preset": return deletePreset(holder, vehicle, change.name);
    case "rename-preset": return renamePreset(holder, vehicle, change.name, change.to);
  }
}

// ---- readiness: is the rack RACKED for proper transport? ----------------------------------------------

/** What a rack must hold to roll ready (the Travel Principle, made a
 *  ledger): a mechanics pack aboard — a machine that can't be field-
 *  serviced isn't ready — and, on radiation duty, suits for the crew. */
export function rackRequirements(holder: VehicleFitHolder, vehicle: VehicleId): LedgerLine[] {
  const fit = coreOf(holder, vehicle);
  const mechHave = rackCount(fit, "resource", "mechkit") + rackCount(fit, "resource", "skmech");
  const lines = [ledgerLine("Mechanics pack aboard", 1, mechHave)];
  if (fit.hazardDuty === "radiation") {
    lines.push(ledgerLine("Radiation suits aboard (hazmat)", crewFor(vehicle), rackCount(fit, "resource", "hazmat")));
  }
  return lines;
}

export interface RackReadiness {
  vehicle: VehicleId;
  status: "racked" | "missing";
  /** Every requirement, with its NEED / HAVE / SHORT. */
  lines: LedgerLine[];
  /** Only the short lines — what the daily report names. */
  missing: LedgerLine[];
  /** The appointed keeper who owns this readiness (null = nobody). */
  keeperId: string | null;
  /** Asks the keeper has already issued in the current shortfall. */
  asks: number;
}

export function rackReadiness(holder: VehicleFitHolder, vehicle: VehicleId): RackReadiness {
  const lines = rackRequirements(holder, vehicle);
  const missing = lines.filter((l) => l.short > 0);
  const fits = ensureVehicleFits(holder);
  return {
    vehicle,
    status: missing.length === 0 ? "racked" : "missing",
    lines,
    missing,
    keeperId: keeperOf(holder, vehicle),
    asks: fits.keeperAsks[vehicle] ?? 0,
  };
}

/** The daily-report read (the debrief's seam — this build delivers
 *  the state; the report page renders it when its build calls). */
export function dailyRackReport(holder: VehicleFitHolder): RackReadiness[] {
  return VEHICLE_IDS.map((v) => rackReadiness(holder, v));
}

// ---- the Appointed Keeper ------------------------------------------------------------------------------

export function keeperOf(holder: VehicleFitHolder, vehicle: VehicleId): string | null {
  const fit = fitOf(holder, vehicle);
  return vehicle === "buggy" ? (fit as BuggyFit).driverId : (fit as ShipFit).pilotId;
}

export type KeeperAttendResult =
  | { stage: "ready" }
  | { stage: "no-keeper"; readiness: RackReadiness }
  | { stage: "ask"; askNumber: number; readiness: RackReadiness }
  | { stage: "draw"; drawn: { type: "pack" | "resource"; id: string; qty: number }[]; stillShort: LedgerLine[]; readiness: RackReadiness };

function missingSummary(missing: LedgerLine[]): string {
  return missing.map((l) => `${l.label} — short ${l.short}`).join("; ");
}

/**
 * THE KEEPER ATTENDS TO HIS CHARGE. One call = one step of the ruled
 * escalation: a short rack draws ASK #1, then ASK #2, and on the
 * third call — both asks disregarded — the keeper DRAWS the shortfall
 * from the colony's stocks himself, up to what the stocks hold. The
 * draw is capped at the shortfall, ledgered, and attributed to the
 * hero. A rack that reads RACKED resets the asks. No interval is
 * enforced between asks (the owner's pencil — callers pace it; the
 * daily roll is the natural caller).
 */
export function keeperAttend(holder: VehicleFitHolder, vehicle: VehicleId, now: number): KeeperAttendResult {
  const fits = ensureVehicleFits(holder);
  const readiness = rackReadiness(holder, vehicle);
  if (readiness.status === "racked") {
    fits.keeperAsks[vehicle] = 0;
    return { stage: "ready" };
  }
  const keeperId = readiness.keeperId;
  if (!keeperId) return { stage: "no-keeper", readiness };
  const asks = fits.keeperAsks[vehicle] ?? 0;
  if (asks < 2) {
    const askNumber = asks + 1;
    fits.keeperAsks[vehicle] = askNumber;
    fits.keeperLog.push({
      at: now,
      vehicle,
      heroId: keeperId,
      stage: "ask",
      askNumber,
      detail: `${vehicle === "buggy" ? "Buggy" : "Ship"} rack short — ask ${askNumber} of 2: ${missingSummary(readiness.missing)}`,
    });
    fits.keeperLog = fits.keeperLog.slice(-KEEPER_LOG_CAP);
    return { stage: "ask", askNumber, readiness: rackReadiness(holder, vehicle) };
  }
  // Both asks disregarded — he draws. Scope: the shortfall itself,
  // drawn from stores into the rack. (Requirements are resource-kind
  // by construction, so every line maps to a store the keeper can
  // draw on; the mechanics line accepts either pack kind.)
  const fit = coreOf(holder, vehicle);
  const drawn: { type: "pack" | "resource"; id: string; qty: number }[] = [];
  for (const line of readiness.missing) {
    if (line.label.startsWith("Mechanics pack")) {
      let needLeft = line.short;
      for (const id of ["mechkit", "skmech"] as RackResourceId[]) {
        if (needLeft <= 0) break;
        const take = Math.min(needLeft, res(holder, id));
        if (take > 0) {
          setRes(holder, id, res(holder, id) - take);
          rackAdd(fit, "resource", id, take);
          drawn.push({ type: "resource", id, qty: take });
          needLeft -= take;
        }
      }
    } else if (line.label.startsWith("Radiation suits")) {
      const take = Math.min(line.short, res(holder, "hazmat"));
      if (take > 0) {
        setRes(holder, "hazmat", res(holder, "hazmat") - take);
        rackAdd(fit, "resource", "hazmat", take);
        drawn.push({ type: "resource", id: "hazmat", qty: take });
      }
    }
  }
  fits.keeperAsks[vehicle] = 0;
  const after = rackReadiness(holder, vehicle);
  if (drawn.length > 0) {
    fits.keeperLog.push({
      at: now,
      vehicle,
      heroId: keeperId,
      stage: "draw",
      detail: `Drew from stocks after two asks: ${drawn.map((d) => `${d.qty} × ${d.id}`).join(", ")}${after.missing.length > 0 ? ` — still short: ${missingSummary(after.missing)} (stocks held no more)` : " — rack made whole"}.`,
      items: drawn,
    });
    fits.keeperLog = fits.keeperLog.slice(-KEEPER_LOG_CAP);
  }
  return { stage: "draw", drawn, stillShort: after.missing, readiness: after };
}

export type KeeperFuelResult =
  | { stage: "no-keeper" }
  | { stage: "no-record"; keeperId: string }
  | { stage: "loaded" | "full"; keeperId: string; moved: { battery: number; fuel: number } };

/** THE KEEPER LOADS HER TANKS (the recovery arc, Nov 9 2026 — the
 *  burn build's named seam): on the same rounds as keeperAttend, the
 *  appointed keeper tops a STANDING machine's tanks from the colony
 *  stores — whole packs, tank-capped, the stores debited — riding
 *  loadMachinePower, the machineRefuelFn judge, so the ledger has
 *  exactly one truth. It is NOT part of the ask/draw escalation:
 *  fuel is a consumable, not a fit requirement — a keeper simply
 *  keeps his charge fed, the way he keeps her racked, and the load
 *  is ledgered in his log (stage "fuel"). No keeper, no service; a
 *  machine with no standing record has never been driven and fields
 *  at the factory fill on her first spawn instead. Callers pace it
 *  exactly as they pace keeperAttend (the daily roll, the manual
 *  keeper door). */
export function keeperFuel(
  holder: VehicleFitHolder & VehicleMachinesHolder & { race?: string | null },
  vehicle: VehicleId,
  now: number,
): KeeperFuelResult {
  const fits = ensureVehicleFits(holder);
  const keeperId = keeperOf(holder, vehicle);
  if (!keeperId) return { stage: "no-keeper" };
  const machines = ensureVehicleMachines(holder);
  const rec = machines[vehicle];
  if (!rec) return { stage: "no-record", keeperId };
  const tank = vehicle === "buggy" ? BUGGY_TANK : SHIP_TANK;
  // A record with no power block predates the burn: she still holds
  // her as-delivered factory fill (the refuel door's own read — one
  // truth at both doors).
  const power = rec.power ?? createMachinePower(holder.race);
  const moved = loadMachinePower(
    // The fit holder's resource type names only the rack's kinds;
    // the colony ledger it rides on holds gas/battery as numbers
    // (types.ts Resources) — the cast is contained to this call.
    { resources: holder.resources as unknown as { gas: number; battery: number } },
    power,
    tank,
    { fuel: tank.fuel, battery: tank.battery },
  );
  settleActiveSource(power, holder.race);
  rec.power = power;
  if (moved.fuel + moved.battery <= 0) return { stage: "full", keeperId, moved };
  const items: { type: "pack" | "resource"; id: string; qty: number }[] = [];
  if (moved.fuel > 0) items.push({ type: "resource", id: "gas", qty: moved.fuel });
  if (moved.battery > 0) items.push({ type: "resource", id: "battery", qty: moved.battery });
  fits.keeperLog.push({
    at: now,
    vehicle,
    heroId: keeperId,
    stage: "fuel",
    detail: `Loaded her tanks from the stores: ${items.map((d) => `${d.qty} × ${d.id === "gas" ? "fuel pack" : "battery cell"}`).join(", ")}.`,
    items,
  });
  fits.keeperLog = fits.keeperLog.slice(-KEEPER_LOG_CAP);
  return { stage: "loaded", keeperId, moved };
}

export type KeeperFeedResult =
  | { stage: "no-keeper" }
  | { stage: "no-record"; keeperId: string }
  | { stage: "loaded" | "full" | "no-stores"; keeperId: string; moved: number };

/** THE KEEPER LOADS HER GUN FEED (camera build — owner correction,
 *  Nov 9 2026): on the same rounds as keeperFuel, the appointed
 *  keeper tops a standing machine's gun feed from the colony
 *  stores — the colony-stores ledger pays AT HOME, the machine
 *  carries the feed afield and her gun eats it shot by shot (the
 *  burn build's home/afield split, the gun's version; the judges'
 *  debit is buggyGunFire / shipFireAtFigure). Capped at
 *  GUN_FEED_CAP, debited from resources.supplies, ledgered in his
 *  log (stage "feed"). No keeper, no service; a machine with no
 *  standing record fields at the factory load on her first spawn. */
export function keeperFeed(
  holder: VehicleFitHolder & VehicleMachinesHolder,
  vehicle: VehicleId,
  now: number,
): KeeperFeedResult {
  const fits = ensureVehicleFits(holder);
  const keeperId = keeperOf(holder, vehicle);
  if (!keeperId) return { stage: "no-keeper" };
  const machines = ensureVehicleMachines(holder);
  const rec = machines[vehicle];
  if (!rec) return { stage: "no-record", keeperId };
  // A record with no feed block predates the feed: she still holds
  // her as-delivered factory load (the one-truth read, both doors).
  const have =
    typeof rec.feed === "number" && Number.isFinite(rec.feed)
      ? Math.max(0, Math.floor(rec.feed))
      : GUN_FEED_FACTORY;
  const want = GUN_FEED_CAP - have;
  if (want <= 0) return { stage: "full", keeperId, moved: 0 };
  const avail = Math.max(0, Math.floor(holder.resources.supplies ?? 0));
  const moved = Math.min(want, avail);
  if (moved <= 0) return { stage: "no-stores", keeperId, moved: 0 };
  holder.resources.supplies = avail - moved;
  rec.feed = have + moved;
  fits.keeperLog.push({
    at: now,
    vehicle,
    heroId: keeperId,
    stage: "feed",
    detail: `Loaded her gun feed from the stores: ${moved} supplies (she holds ${rec.feed}).`,
    items: [{ type: "resource", id: "supplies", qty: moved }],
  });
  fits.keeperLog = fits.keeperLog.slice(-KEEPER_LOG_CAP);
  return { stage: "loaded", keeperId, moved };
}

/** The fitted kind the record NAMES vs the mount that can BEAR
 *  (owner correction, Nov 9 2026): a SPECIAL kind stands in the fit
 *  record, but its pack is not aboard the rack — the mount falls
 *  back to her own gun (the judge fires what's true), and the fire
 *  pad SPEAKS the missing pack by kind while the main gun fires on.
 *  Returns the unbacked special kind, or null when the mount that
 *  stands is the gun the record means (her integral gun, or a
 *  special whose pack IS aboard). */
export function unbackedFittedKind(holder: VehicleFitHolder, vehicle: VehicleId): string | null {
  const fit = coreOf(holder, vehicle);
  if (!fit.gunKind || fit.gunKind === integralGunKind(vehicle)) return null;
  return mountBacked(holder, vehicle) ? null : fit.gunKind;
}

// ---- pushing a fit into a live judge state -------------------------------------------------------------

/** Write the colony's buggy fit into a live BuggyState — the seam
 *  the scene build calls when it mounts the machine. The mount falls
 *  back to the factory gun when its backing pack is gone (the fit
 *  record keeps the kind; the judge fires what's TRUE). carriedKind
 *  mirrors the rack's first pack — the haul manifest's head. */
export function applyBuggyFit(b: BuggyState, holder: VehicleFitHolder): void {
  const fit = coreOf(holder, "buggy");
  const backed = mountBacked(holder, "buggy");
  // The mount's kind: the record's gunKind, or — when the fitted
  // gun is a locker instance of the integral kind (gunKind stores
  // null by convention) — the instance's own ref.
  const namedKind = fit.gunKind ?? fit.gunInstance?.ref ?? null;
  b.mountKind = backed && namedKind && namedKind !== BUGGY_GUN_KIND ? namedKind : null;
  b.mountRemnant = fit.gunInstance?.remnant === true;
  const newTier = Math.max(0, Math.min(BUGGY_PLATING_MAX_TIER, Math.floor(fit.tier) || 0));
  // THE KIND + POOL (weapons & armor wave): the live pool is spent by
  // hits on the state itself; it restores only when the fit's kind
  // or tier actually changed (a refit is the repair).
  if (b.platingKind !== fit.platingKind || b.platingTier !== newTier) {
    b.armorPoolPts = armorPoolMax(fit.platingKind, newTier);
  }
  b.platingTier = newTier;
  b.platingKind = fit.platingKind;
  b.platingRemnant = fit.platingInstance?.remnant === true;
  const firstPack = fit.rack.find((e) => e.type === "pack");
  b.carriedKind = firstPack ? firstPack.id : null;
}

/** Write the colony's ship fit into a live ShipState. Seating the
 *  pilot writes pilotHeroId — the field the flight model's
 *  multipliers are read from (fittedShipPilotMultipliers). A hull
 *  fitted at rest tops an undamaged hull to its new whole; stripping
 *  plate caps the hull at the new whole (the extra WAS the plate). */
export function applyShipFit(s: ShipState, holder: VehicleFitHolder): void {
  const fit = fitOf(holder, "ship") as ShipFit;
  const oldMax = s.hullMax01 ?? SHIP_HULL * (1 + SHIP_HULL_PER_TIER * (s.hullTier ?? 0));
  const backed = mountBacked(holder, "ship");
  // THE GUN-CLASS GATE (weapons & armor wave; the scout's one-gun law
  // of Nov 12 2026 is its floor): a record naming a kind this hull
  // may not carry (a legacy fit from before the table) falls back to
  // her hull gun — the judge fires what's lawful, the record keeps
  // its words. The class reads the holder's yard record structurally.
  const cls = holderShipClass(holder);
  s.gunKind = backed && gunClassAllowed(cls, fit.gunKind) ? fit.gunKind : null;
  s.gunRemnant = fit.gunInstance?.remnant === true;
  const newHullTier = Math.max(0, Math.min(SHIP_HULL_MAX_TIER, Math.floor(fit.tier) || 0));
  // THE KIND + POOL ride the same refit rule as the buggy's.
  if (s.platingKind !== fit.platingKind || (s.hullTier ?? 0) !== newHullTier) {
    s.armorPoolPts = armorPoolMax(fit.platingKind, newHullTier);
  }
  s.platingKind = fit.platingKind;
  s.platingRemnant = fit.platingInstance?.remnant === true;
  s.hullTier = newHullTier;
  // A REMNANT plating piece (salvage law) protects at half: its
  // per-tier hull bonus halves. Its pace tax stands whole — the
  // piece weighs what it weighs (stepShip reads hullTier as ever).
  const perTier = fit.platingInstance?.remnant ? SHIP_HULL_PER_TIER / 2 : SHIP_HULL_PER_TIER;
  s.hullMax01 = SHIP_HULL * (1 + perTier * s.hullTier);
  if (s.mode === "parked" && s.hull01 >= oldMax) s.hull01 = s.hullMax01;
  if (s.hull01 > s.hullMax01) s.hull01 = s.hullMax01;
  if (fit.pilotId) s.pilotHeroId = fit.pilotId;
}

/** THE PILOT CLAUSE, WIRED: the multipliers the flight model flies
 *  on, read from the SEATED pilot in the fit — change the seat and
 *  this read changes, so the ship flies on the new man's line. */
export function fittedShipPilotMultipliers(holder: VehicleFitHolder): PilotMultipliers {
  const fit = fitOf(holder, "ship") as ShipFit;
  return pilotMultipliersOf(holder as { pilotSkills?: Record<string, { xp: number }> }, fit.pilotId ?? "");
}

/** ONE SEAT READ (Nov 6 2026, the one-truth mop-up): the ONLY way the
 *  ground view reads the ship's multipliers — for the flight step AND
 *  the gun alike. They used to be two reads: the step flew on the
 *  seated pilot's fitted multipliers while the fight block built its
 *  fire multipliers from the HELM hero's level, so when the fit
 *  seated a pilot who was not the helm hero the ship flew on one
 *  man's handling and shot on another's gunnery (field log, pilot-xp
 *  crew). Now: a seated pilot in the fit flies AND shoots her — the
 *  same numbers pilot XP pays for the kill. Unseated, the helm
 *  escort's level stands as the fallback, exactly as before (and the
 *  fallback never earns XP — the gate's rule, unchanged). */
export function shipSeatMultipliers(
  holder: VehicleFitHolder | null | undefined,
  helmLevel: number,
): PilotMultipliers {
  const fit = holder ? (fitOf(holder, "ship") as ShipFit) : null;
  if (holder && fit?.pilotId) return fittedShipPilotMultipliers(holder);
  const level = Math.max(1, Math.floor(helmLevel) || 1);
  return {
    level,
    handling: pilotHandlingMul(level),
    gunnery: pilotGunneryMul(level),
    speed: pilotSpeedMul(level),
  };
}

/** Per-call award caps for the pilot-XP gate — anti-forgery bounds,
 *  not design numbers: the view's flush runs on the loop's 4 Hz
 *  heartbeat, so an honest call carries a deed or two; the caps sit
 *  far above any real flush and far below a forged mint. */
export const PILOT_XP_CALL_CAPS: Record<PilotXpSource, number> = {
  flightMinute: 30,
  shipKill: 40,
  touchdown: 10,
  buggyKill: 40,
};

/** THE PILOT XP GATE (Nov 6 2026): the server-side judge of the
 *  view's flight-deed batches (api.ts awardPilotXpFn). The one rule
 *  that matters: XP lands ONLY on the hero the fit seats — judged
 *  against THIS holder's own record, never the caller's claim. No
 *  seat, or a different name, refuses the whole batch (the helm
 *  escort fallback never earns; the seat is the earner). Each
 *  award's count clamps to its per-call cap before awardPilotXp
 *  pays it. This is the verb the flight surface was missing: deeds
 *  the view witnessed, paid to the pilot who flew them.
 *
 *  THE BUGGY DOOR (ground-gunner build, Nov 26 2026): a batch may
 *  also carry buggyKill deeds — the buggy gun's kills. Those judge
 *  against the BUGGY's own seat: the appointed DRIVER is their
 *  earner, under the identical law (no seat, or a different name,
 *  refuses the whole batch). The two families judge independently —
 *  a batch with only buggy deeds never needs a ship pilot, and a
 *  hero who holds both seats settles both families in one batch. */
export function applyPilotXpAwards(
  holder: VehicleFitHolder & PilotSkillHolder,
  heroId: string,
  awards: readonly PilotXpAward[],
): { ok: boolean; error?: string; xp?: number; level?: number; leveledUp?: boolean } {
  if (!awards || awards.length === 0) return { ok: false, error: "No flight deeds to pay." };
  const hasShipDeeds = awards.some((a) => a.source !== "buggyKill");
  const hasBuggyDeeds = awards.some((a) => a.source === "buggyKill");
  if (hasShipDeeds) {
    const fit = fitOf(holder, "ship") as ShipFit;
    if (!fit.pilotId) return { ok: false, error: "No pilot sits in the ship's seat — flight deeds earn for the seated pilot alone." };
    if (heroId !== fit.pilotId) return { ok: false, error: "Those deeds belong to the seated pilot — the seat is the earner." };
  }
  if (hasBuggyDeeds) {
    const fit = fitOf(holder, "buggy") as BuggyFit;
    if (!fit.driverId) return { ok: false, error: "No driver is appointed to the buggy — gun deeds earn for the appointed driver alone." };
    if (heroId !== fit.driverId) return { ok: false, error: "Those deeds belong to the appointed driver — the seat is the earner." };
  }
  let last: { xp: number; level: number; leveledUp: boolean } | null = null;
  let any = false;
  for (const a of awards) {
    const times = Math.max(0, Math.min(PILOT_XP_CALL_CAPS[a.source] ?? 0, Math.floor(a.times) || 0));
    if (times <= 0) continue;
    last = awardPilotXp(holder, heroId, a.source, times);
    any = true;
  }
  if (!any || !last) return { ok: false, error: "No flight deeds to pay." };
  return { ok: true, xp: last.xp, level: last.level, leveledUp: last.leveledUp };
}

// ---- the engineer's seat gates (crew-lines build, Nov 9 2026) -----------------

/** Per-call cap for the buggy seat-minute gate — the pilot gate's
 *  flightMinute bound, mirrored (anti-forgery, not design). */
export const MECH_SEAT_CALL_CAP = 30;

/** THE BUGGY SEAT GATE (Part A): the server-side judge of the
 *  view's driven-minute flushes (api.ts awardMechSeatXpFn). The one
 *  rule that matters, the pilot gate's own: minutes land ONLY on
 *  the hero the buggy fit appoints as driver — judged against THIS
 *  holder's record, never the caller's claim. The count clamps to
 *  the per-call cap before awardMechXp pays it. */
export function applyMechSeatAwards(
  holder: VehicleFitHolder,
  heroId: string,
  minutes: number,
): { ok: boolean; error?: string; xp?: number; level?: number; leveledUp?: boolean } {
  const fit = fitOf(holder, "buggy") as BuggyFit;
  if (!fit.driverId) return { ok: false, error: "No driver is appointed to the buggy — seat minutes earn for the appointed driver alone." };
  if (heroId !== fit.driverId) return { ok: false, error: "Those minutes belong to the appointed driver — the seat is the earner." };
  const times = Math.max(0, Math.min(MECH_SEAT_CALL_CAP, Math.floor(minutes) || 0));
  if (times <= 0) return { ok: false, error: "No driven minutes to pay." };
  const res = awardMechXp(holder as { mechSkills?: Record<string, { xp: number }> }, heroId, "buggySeatMinute", times);
  return { ok: true, xp: res.xp, level: res.level, leveledUp: res.leveledUp };
}

/** THE SHIP'S INTERNAL-REPAIR RATE (Part B): hull per minute the
 *  ship mends while her engineer rides — priced off the seated
 *  engineer station: the hero must hold the engineer STANDING (his
 *  trade, or his seasoning — mech-skills' gate, paths 1 + 2), and
 *  the rate is ship-flight's pencil stretched by his APTITUDE for
 *  the engineer seat (the Aptitude Law rides the trickle). No
 *  engineer, or an engineer without the standing: 0 — the ship
 *  mends at base, not in the field. */
export function shipEngineerRepairRate(holder: VehicleFitHolder): number {
  const fit = fitOf(holder, "ship") as ShipFit;
  if (!fit.engineerId) return 0;
  const person = vehiclePersonOf(holder, fit.engineerId);
  if (!hasMechanicalSkill(holder as { mechSkills?: Record<string, { xp: number }> }, person ?? { id: fit.engineerId })) return 0;
  return SHIP_INTERNAL_REPAIR_PER_MIN * aptitudeMul(holder, fit.engineerId, "engineer");
}
