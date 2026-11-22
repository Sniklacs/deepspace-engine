// RECOVERY — the carrier, the tow, extraction, and the spill
// (owner doctrine Nov 6–8 2026; built Nov 9 2026 on his "build and
// pour it all", the recovery arc's second half — the burn build's
// named seams, filled).
//
// THE DOCTRINE, as ruled:
//  1. THE CARRIER. A player out in his buggy calls his command ship —
//     she comes TO HIM from her recorded park, sets down NEAR him;
//     the buggy loads, travels, unloads. The flight is a timed transit
//     on the server record (the engine's lazy-settle shape: the
//     arrival lands the next time any recovery door is touched after
//     the clock runs out). The descent the player SEES on the ground
//     stays the live view's telegraphed landing (LANDING_WARN_S) —
//     this module moves the RECORD; the ground view renders machines
//     from the record on entry, so a settled call is where she stands.
//  2. THE TOW. The carrier is also the tow: a DESTROYED buggy is
//     retrieved by the command ship, machine and driver together —
//     flown out to the wreck, winched aboard, carried home to the
//     door park. She comes home STILL A WRECK: repairable-or-salvage
//     is the owner's pencil, unbuilt here (named at the bottom).
//     A down SHIP cannot tow herself — her recovery is a salvage
//     crew's work, also named below, not built.
//  3. EXTRACTION + THE SPILL. When a hero falls in the field, an
//     extraction is dispatched (crew composition is a pencil; the
//     default rides below). On arrival his machine is carried home
//     with him. THE SPILL IS IMMEDIATE: the cargo the machine carried
//     lies on the ground AS CRATES the moment he falls — contents
//     unseen, no remote preview, no radar readout — and recovery is a
//     RACE: the owner hauls his back, a stranger standing over one
//     takes it under the same lock law as any found crate (hack it
//     where it lies via his own record's doors, or haul it whole →
//     the unlock vault). LOOT RULE: only the rack spills — the rack
//     IS cargo; the fit (gun, plating) is equipment and never spills.
//  4. Server-held truth throughout: transits, the extraction, the
//     aboard snapshot and the ground crates all live on the colony
//     record (GameState.recovery + GameState.crates), judged here.
//
// EVERY NUMBER IS A PENCIL — one table below, the owner's pen
// settles the true rates.
import { DEFAULT_WORLD_SIZE, worldPeriodM, wrappedDeltaM } from "./world-grid";
import {
  ensureCrates,
  crateOf,
  haulCrate,
  openCrate,
  refreshCrate,
  type Crate,
  type CrateContentsEntry,
  type CrateHolder,
  type CrateResult,
} from "./crates";
import { ensurePresence, recordStand, type PresenceHolder } from "./presence";
import {
  ensureVehicleMachines,
  type ParkedBuggyRecord,
  type ParkedShipRecord,
  type VehicleMachinesState,
} from "./vehicle-persistence";
import { fitOf, type VehicleId } from "./vehicle-loadouts";
import { createMachinePower, machineCanMove, type MachinePower } from "./vehicle-power";
import { SHIP_TOP_SPEED_MS } from "./ground/ship-flight";
import { DOOR_Z } from "./ground/ground-model";

// ---- pencils -------------------------------------------------------------------

/** Her flight pace on a call or a tow leg — the flight model's own
 *  top speed (ship-flight.ts SHIP_TOP_SPEED_MS). Not a new number:
 *  the record flies her no faster than the view does. */
export const CARRIER_SPEED_MPS = SHIP_TOP_SPEED_MS;
/** Even a call across the field takes this long — climb out, cross,
 *  come down (PENCIL). */
export const CARRIER_MIN_FLIGHT_MS = 20_000;
/** A leg that crosses grounds — a hop between fields — prices at
 *  the drop-ship hop's own beat (PENCIL; the site build's 5 minutes). */
export const CARRIER_CROSS_GROUND_MS = 5 * 60_000;
/** She sets down this far from the machine she came for (PENCIL) —
 *  clear of the hull, clear of the crush circle, in arm's reach. */
export const CARRIER_LANDING_OFFSET_M = 18;
/** The ship must stand within this of the buggy to take her aboard
 *  (PENCIL). */
export const CARRIER_LOAD_RADIUS_M = 25;
/** The tow's price in supplies (PENCIL — stands at 0 until the owner
 *  prices a rescue; the debit path is real, so pricing it is one line). */
export const TOW_COST_SUPPLIES = 0;
/** Winching a wreck aboard, priced into the tow's clock (PENCIL). */
export const TOW_LOAD_MS = 30_000;
/** Extraction's roll time (PENCIL): dispatched at the fall, home in
 *  five minutes — the raid clock's beat. */
export const EXTRACTION_ETA_MS = 5 * 60_000;
/** Who an extraction sends (PENCIL): his own heroes are the default;
 *  alliance mates and a called service are the owner's to rule. */
export const EXTRACTION_CREWS = ["own-heroes", "alliance", "service"] as const;
export type ExtractionCrewId = (typeof EXTRACTION_CREWS)[number];
export const EXTRACTION_CREW_DEFAULT: ExtractionCrewId = "own-heroes";
/** The machine he fell from is the one standing within this of the
 *  fall (PENCIL). */
export const SPILL_MACHINE_RADIUS_M = 60;
/** Ground crates scatter this far around the fall (PENCIL). */
export const SPILL_SCATTER_M = 3;
/** Standing over a ground crate: the extractor's own reach, the
 *  site build's number (PENCIL). Judged from the taker's presence
 *  stand — server truth, not a client's claim. */
export const GROUND_CRATE_REACH_M = 14;
/** The home door parks, mirroring the ground view's own no-record
 *  parks (GroundView: buggy at spawn + (6, 6), ship at spawn +
 *  (−9, 6), the spawn being the door threshold). A tow delivers the
 *  wreck to the buggy's park. */
export const HOME_PARK_BUGGY = { x: 6, z: DOOR_Z + 6 } as const;

// ---- the record ------------------------------------------------------------------

export interface CarrierTransit {
  kind: "carrier" | "tow";
  startedAt: number;
  /** Carrier: the landing moment. Tow: arrival at the wreck. */
  arriveAt: number;
  /** Tow only: when the wreck stands at the home park (carrier:
   *  equals arriveAt). */
  settleAt: number;
  /** Destination ground + pose (carrier: the landing spot; tow: the
   *  home park). */
  groundId: string;
  x: number;
  z: number;
  /** Tow only: the wreck has been winched aboard. */
  pickedUp: boolean;
}

export interface ExtractionRecord {
  dispatchedAt: number;
  arriveAt: number;
  crew: ExtractionCrewId;
  groundId: string;
  x: number;
  z: number;
  /** The machine that stood at the fall and rides home on settle. */
  machineVehicle: "buggy" | null;
  /** What the spill left on the ground (crate ids, his record). */
  spilledCrateIds: string[];
}

/** The buggy's snapshot while she rides aboard the ship — her hull
 *  and tanks ride with her; her position IS the ship's. */
export interface AboardBuggy {
  hull01: number;
  power: MachinePower | null;
}

export interface RecoveryState {
  transit: CarrierTransit | null;
  extraction: ExtractionRecord | null;
  buggyAboardShip: AboardBuggy | null;
}

/** The colony shape these verbs work on — structural, the crates
 *  holder pattern: this module never imports GameState. */
export interface RecoveryHolder extends CrateHolder, PresenceHolder {
  race?: string | null;
  vehicleMachines?: VehicleMachinesState | null;
  recovery?: RecoveryState | null;
  homeGround?: { id: string } | null;
}

export interface RecoveryResult {
  ok: boolean;
  error?: string;
  note?: string;
  /** Milliseconds until the called thing lands, when one was set rolling. */
  etaMs?: number;
}

export function emptyRecovery(): RecoveryState {
  return { transit: null, extraction: null, buggyAboardShip: null };
}

// ---- sanitize (tolerant: anything untrue reads as absent) -------------------------

function finiteOr(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function sanitizeTransit(raw: unknown): CarrierTransit | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<CarrierTransit>;
  if (r.kind !== "carrier" && r.kind !== "tow") return null;
  if (typeof r.groundId !== "string" || r.groundId.length === 0) return null;
  if (typeof r.x !== "number" || !Number.isFinite(r.x)) return null;
  if (typeof r.z !== "number" || !Number.isFinite(r.z)) return null;
  return {
    kind: r.kind,
    startedAt: Math.max(0, finiteOr(r.startedAt, 0)),
    arriveAt: Math.max(0, finiteOr(r.arriveAt, 0)),
    settleAt: Math.max(0, finiteOr(r.settleAt, finiteOr(r.arriveAt, 0))),
    groundId: r.groundId,
    x: r.x,
    z: r.z,
    pickedUp: r.pickedUp === true,
  };
}

function sanitizeExtraction(raw: unknown): ExtractionRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<ExtractionRecord>;
  if (typeof r.groundId !== "string" || r.groundId.length === 0) return null;
  if (typeof r.x !== "number" || !Number.isFinite(r.x)) return null;
  if (typeof r.z !== "number" || !Number.isFinite(r.z)) return null;
  return {
    dispatchedAt: Math.max(0, finiteOr(r.dispatchedAt, 0)),
    arriveAt: Math.max(0, finiteOr(r.arriveAt, 0)),
    crew: (EXTRACTION_CREWS as readonly string[]).includes(r.crew as string)
      ? (r.crew as ExtractionCrewId)
      : EXTRACTION_CREW_DEFAULT,
    groundId: r.groundId,
    x: r.x,
    z: r.z,
    machineVehicle: r.machineVehicle === "buggy" ? "buggy" : null,
    spilledCrateIds: Array.isArray(r.spilledCrateIds)
      ? r.spilledCrateIds.filter((id): id is string => typeof id === "string")
      : [],
  };
}

function sanitizeAboard(raw: unknown): AboardBuggy | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<AboardBuggy>;
  return {
    hull01: Math.max(0, Math.min(1, finiteOr(r.hull01, 1))),
    power:
      r.power && typeof r.power === "object"
        ? {
            battery: Math.max(0, finiteOr(r.power.battery, 0)),
            fuel: Math.max(0, finiteOr(r.power.fuel, 0)),
            active: r.power.active === "battery" ? "battery" : "fuel",
          }
        : null,
  };
}

/** States this module has already sanitized — the ensureVehicleFits
 *  WeakSet pattern, so a caller's mutations are never stranded. */
const sanitizedRecovery = new WeakSet<object>();

export function ensureRecovery(holder: RecoveryHolder): RecoveryState {
  const raw = holder.recovery;
  if (!raw || typeof raw !== "object") {
    holder.recovery = emptyRecovery();
    sanitizedRecovery.add(holder.recovery);
    return holder.recovery;
  }
  if (sanitizedRecovery.has(raw)) return raw as RecoveryState;
  const clean: RecoveryState = {
    transit: sanitizeTransit(raw.transit),
    extraction: sanitizeExtraction(raw.extraction),
    buggyAboardShip: sanitizeAboard(raw.buggyAboardShip),
  };
  holder.recovery = clean;
  sanitizedRecovery.add(clean);
  return clean;
}

// ---- small truths ------------------------------------------------------------------

function logLine(holder: RecoveryHolder, msg: string): void {
  if (Array.isArray(holder.log)) {
    holder.log.unshift(msg);
    holder.log = holder.log.slice(0, 60);
  }
}

// OPEN BORDERS (Nov 9 2026): there is NO ground clamp in this module
// any more. The old clampGround held every landing, unload and spill
// inside the settled tile (+ the retired roam margin) — a carrier
// called to a buggy two sections out would have set down at the tile's
// edge, hundreds of metres from the machine she came for. Positions
// here are RELATIVE to the body they serve (the buggy, the ship, the
// fall), so they follow it across section lines as written; the only
// bound a record answers is its own sanitizer's sanity bound.

function dist(ax: number, az: number, bx: number, bz: number): number {
  // THE WRAP (Nov 10 2026): the carrier flies the SHORT way around —
  // a fall just across the wrap line is a short flight, priced by the
  // hourly time the short way takes.
  const p = worldPeriodM(DEFAULT_WORLD_SIZE);
  return Math.hypot(wrappedDeltaM(ax, bx, p), wrappedDeltaM(az, bz, p));
}

/** One flight leg's clock: same ground, she flies the distance at
 *  her own top speed with the minimum climb-out; across grounds, the
 *  hop price. */
export function carrierFlightMs(from: { groundId: string; x: number; z: number }, to: { groundId: string; x: number; z: number }): number {
  if (from.groundId !== to.groundId) return CARRIER_CROSS_GROUND_MS;
  const m = (dist(from.x, from.z, to.x, to.z) / CARRIER_SPEED_MPS) * 1000;
  return Math.max(CARRIER_MIN_FLIGHT_MS, Math.round(m));
}

/** "4m 12s" / "38s" — the remaining-time words the status lines speak. */
export function recoveryEtaWords(ms: number): string {
  const s = Math.max(1, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${s - m * 60}s` : `${s}s`;
}

function shipPower(holder: RecoveryHolder, rec: ParkedShipRecord): MachinePower {
  return rec.power ?? createMachinePower(holder.race);
}

/** The ship-side gates every call shares (Button Law: the refusal
 *  names what's missing and the fix). Returns the ship record when
 *  she can answer, or the refusal line. */
function shipGate(holder: RecoveryHolder): { ship: ParkedShipRecord } | { error: string } {
  const machines = ensureVehicleMachines(holder);
  const ship = machines.ship;
  if (!ship) {
    return { error: "No command ship stands in the record — fly her out once and park her, and she can be called from where she stands." };
  }
  if (ship.mode === "down") {
    return { error: "The command ship is down — a wreck can't answer a call. Her own recovery is a salvage crew's work (not yet in the game)." };
  }
  if (!machineCanMove(shipPower(holder, ship))) {
    return { error: "She's dry where she stands — no fuel, no charge. Load her tanks first (Machines → Load packs), then call her." };
  }
  return { ship };
}

function homeGroundId(holder: RecoveryHolder): string | null {
  const id = holder.homeGround?.id;
  return typeof id === "string" && id.length > 0 ? id : null;
}

// ---- the settle (lazy, the engine's offline shape) ---------------------------------

/** Apply everything whose clock has run out: a carrier landing, a
 *  tow's pickup and delivery, an extraction coming home. Every
 *  recovery door refreshes first; settlements log their lines.
 *  Returns what settled, for the caller's note. */
export function refreshRecovery(holder: RecoveryHolder, now = Date.now()): string[] {
  const settled: string[] = [];
  const rec = ensureRecovery(holder);
  const machines = ensureVehicleMachines(holder);

  const tr = rec.transit;
  if (tr && tr.kind === "carrier" && now >= tr.arriveAt) {
    const ship = machines.ship;
    if (ship) {
      machines.ship = { ...ship, groundId: tr.groundId, x: tr.x, z: tr.z, mode: "parked" };
      logLine(holder, "🛩️ The command ship answers the call — down and parked where she was called to.");
      settled.push("carrier");
    }
    rec.transit = null;
  }

  const tw = rec.transit;
  if (tw && tw.kind === "tow") {
    if (!tw.pickedUp && now >= tw.arriveAt) {
      // At the wreck: winch her aboard. The buggy record goes aboard
      // (null standing) — her snapshot already rides in the transit's
      // delivery, rebuilt at the home park on settle.
      machines.buggy = null;
      tw.pickedUp = true;
      logLine(holder, "🚁 The ship is at the wreck — winching the buggy aboard.");
      settled.push("tow-pickup");
    }
    if (tw.pickedUp && now >= tw.settleAt) {
      machines.buggy = {
        groundId: tw.groundId,
        x: tw.x,
        z: tw.z,
        heading: 0,
        hull01: 0,
        destroyed: true,
      };
      // Machine and driver together: his stand comes home too — the
      // field stand clears, and drop-back-in starts at the door (the
      // Fall's own pattern).
      if (ensurePresence(holder).stand) recordStand(holder, null, now);
      logLine(holder, "🚁 The tow is home — the wreck stands by the door, waiting on the repair question.");
      settled.push("tow-home");
      rec.transit = null;
    }
  }

  const ex = rec.extraction;
  if (ex && now >= ex.arriveAt) {
    if (ex.machineVehicle === "buggy") {
      const buggy = machines.buggy;
      const home = homeGroundId(holder);
      if (buggy && buggy.groundId === ex.groundId && home) {
        machines.buggy = { ...buggy, groundId: home, x: HOME_PARK_BUGGY.x, z: HOME_PARK_BUGGY.z, heading: 0 };
        logLine(holder, "⛑️ Extraction's home — and his machine stands by the door.");
      } else {
        logLine(holder, "⛑️ Extraction's home.");
      }
    } else {
      logLine(holder, "⛑️ Extraction's home.");
    }
    settled.push("extraction");
    rec.extraction = null;
  }

  return settled;
}

// ---- THE CARRIER: call the ship ------------------------------------------------------

export function callCarrier(holder: RecoveryHolder, now = Date.now()): RecoveryResult {
  refreshRecovery(holder, now);
  const rec = ensureRecovery(holder);
  if (rec.transit) {
    const left = rec.transit.kind === "tow" ? rec.transit.settleAt - now : rec.transit.arriveAt - now;
    return { ok: false, error: `The ship is already rolling — ${recoveryEtaWords(Math.max(0, left))} out. One run at a time.` };
  }
  const gate = shipGate(holder);
  if ("error" in gate) return { ok: false, error: gate.error };
  const ship = gate.ship;
  const machines = ensureVehicleMachines(holder);

  // Where she is called TO: the buggy she serves, or the commander's
  // own stand when no buggy record stands.
  const buggy = machines.buggy;
  const stand = ensurePresence(holder).stand;
  const dest = buggy
    ? { groundId: buggy.groundId, x: buggy.x, z: buggy.z }
    : stand
      ? { groundId: stand.groundId, x: stand.x, z: stand.z }
      : null;
  if (!dest) {
    return { ok: false, error: "Call her from the field — take the buggy out, or stand on a ground, and she'll know where to come." };
  }
  const landing = {
    groundId: dest.groundId,
    x: dest.x + CARRIER_LANDING_OFFSET_M,
    z: dest.z,
  };
  if (ship.groundId === landing.groundId && dist(ship.x, ship.z, landing.x, landing.z) < CARRIER_LANDING_OFFSET_M) {
    return { ok: false, error: "She's already here — standing by, engines warm." };
  }
  const eta = carrierFlightMs(ship, landing);
  rec.transit = {
    kind: "carrier",
    startedAt: now,
    arriveAt: now + eta,
    settleAt: now + eta,
    groundId: landing.groundId,
    x: landing.x,
    z: landing.z,
    pickedUp: false,
  };
  logLine(holder, `🛩️ The command ship is called — she lifts from where she stood, ${recoveryEtaWords(eta)} out.`);
  return { ok: true, note: `She's coming — ${recoveryEtaWords(eta)} out.`, etaMs: eta };
}

// ---- THE TOW ---------------------------------------------------------------------------

function buggyDestroyed(rec: ParkedBuggyRecord): boolean {
  return rec.destroyed === true || (typeof rec.hull01 === "number" && rec.hull01 <= 0);
}

export function callTow(holder: RecoveryHolder, now = Date.now()): RecoveryResult {
  refreshRecovery(holder, now);
  const rec = ensureRecovery(holder);
  const machines = ensureVehicleMachines(holder);
  const buggy = machines.buggy;
  if (!buggy) {
    return rec.buggyAboardShip
      ? { ok: false, error: "The buggy already rides aboard the ship — unload her where the ship stands." }
      : { ok: false, error: "No buggy stands in the record — nothing to tow." };
  }
  if (!buggyDestroyed(buggy)) {
    return { ok: false, error: "She isn't a wreck — a tow is for a destroyed machine. Drive her home, or call the ship and load her aboard." };
  }
  if (rec.transit) {
    return { ok: false, error: "The ship is already rolling — one run at a time." };
  }
  const gate = shipGate(holder);
  if ("error" in gate) return { ok: false, error: gate.error };
  const ship = gate.ship;
  const home = homeGroundId(holder);
  if (!home) {
    return { ok: false, error: "No home ground on record — the tow has nowhere to bring her." };
  }
  if (TOW_COST_SUPPLIES > 0) {
    const have = typeof holder.resources.supplies === "number" ? holder.resources.supplies : 0;
    if (have < TOW_COST_SUPPLIES) {
      return { ok: false, error: `A tow costs ${TOW_COST_SUPPLIES} supplies — the stores hold ${Math.max(0, Math.floor(have))}.` };
    }
    holder.resources.supplies = have - TOW_COST_SUPPLIES;
  }
  const out = carrierFlightMs(ship, buggy);
  const back = carrierFlightMs(
    { groundId: buggy.groundId, x: buggy.x, z: buggy.z },
    { groundId: home, x: HOME_PARK_BUGGY.x, z: HOME_PARK_BUGGY.z },
  );
  const arriveAt = now + out;
  const settleAt = arriveAt + TOW_LOAD_MS + back;
  rec.transit = {
    kind: "tow",
    startedAt: now,
    arriveAt,
    settleAt,
    groundId: home,
    x: HOME_PARK_BUGGY.x,
    z: HOME_PARK_BUGGY.z,
    pickedUp: false,
  };
  logLine(holder, `🚁 The tow is rolling — the ship goes for the wreck, home in ${recoveryEtaWords(settleAt - now)}.`);
  return { ok: true, note: `The tow is rolling — home in ${recoveryEtaWords(settleAt - now)}.`, etaMs: settleAt - now };
}

// ---- LOAD / UNLOAD: the buggy rides the ship --------------------------------------------

export function carrierLoadBuggy(holder: RecoveryHolder, now = Date.now()): RecoveryResult {
  refreshRecovery(holder, now);
  const rec = ensureRecovery(holder);
  if (rec.buggyAboardShip) return { ok: false, error: "She already rides aboard the ship." };
  const machines = ensureVehicleMachines(holder);
  const buggy = machines.buggy;
  if (!buggy) return { ok: false, error: "No buggy stands in the record — nothing to load." };
  if (buggyDestroyed(buggy)) {
    return { ok: false, error: "She's a wreck — a wreck doesn't drive aboard. Call the tow." };
  }
  const ship = machines.ship;
  if (!ship) return { ok: false, error: "No command ship stands in the record — she has to be standing here to load." };
  if (ship.mode === "down") return { ok: false, error: "The command ship is down — she can't take anything aboard." };
  if (rec.transit) return { ok: false, error: "The ship is rolling — she loads when she's standing." };
  if (ship.groundId !== buggy.groundId) {
    return { ok: false, error: "The ship isn't on this ground — call her to you first; she loads where she stands." };
  }
  const d = dist(ship.x, ship.z, buggy.x, buggy.z);
  if (d > CARRIER_LOAD_RADIUS_M) {
    return { ok: false, error: `Too far to load — she stands ${Math.round(d)} m off. The ship must be by the buggy (within ${CARRIER_LOAD_RADIUS_M} m). Call her to you.` };
  }
  rec.buggyAboardShip = {
    hull01: typeof buggy.hull01 === "number" ? buggy.hull01 : 1,
    power: buggy.power ? { ...buggy.power } : null,
  };
  machines.buggy = null;
  logLine(holder, "🚚 The buggy drives aboard the command ship — she's cargo now, and travels where the ship travels.");
  return { ok: true, note: "Aboard. She unloads where the ship next stands." };
}

export function carrierUnloadBuggy(holder: RecoveryHolder, now = Date.now()): RecoveryResult {
  refreshRecovery(holder, now);
  const rec = ensureRecovery(holder);
  const aboard = rec.buggyAboardShip;
  if (!aboard) return { ok: false, error: "No buggy rides aboard the ship." };
  const machines = ensureVehicleMachines(holder);
  const ship = machines.ship;
  if (!ship) return { ok: false, error: "The ship isn't standing anywhere in the record — she can't set the buggy down." };
  if (ship.mode === "down") return { ok: false, error: "The command ship is down — the buggy stays aboard her wreck until salvage (not yet in the game)." };
  if (rec.transit) return { ok: false, error: "The ship is rolling — she unloads when she's standing." };
  machines.buggy = {
    groundId: ship.groundId,
    x: ship.x - CARRIER_LANDING_OFFSET_M,
    z: ship.z,
    heading: ship.heading,
    hull01: aboard.hull01,
    destroyed: false,
    ...(aboard.power ? { power: aboard.power } : {}),
  };
  rec.buggyAboardShip = null;
  logLine(holder, "🚚 The buggy rolls off the ship and stands by her — ready to drive.");
  return { ok: true, note: "The buggy stands by the ship, ready to drive." };
}

// ---- THE FALL: extraction + the spill ------------------------------------------------------

/** THE SPILL: the fallen machine's rack cargo hits the ground as
 *  crates. Sealed crates aboard re-place as themselves; loose goods
 *  pack into ONE spill crate, lockless, contents unseen until opened
 *  in person. THE LOOT RULE holds by construction: only the rack is
 *  read — the fit's gun and plating are equipment, never cargo, and
 *  never spill. Mutates the holder; returns the minted crate ids. */
export function spillBuggyCargo(
  holder: RecoveryHolder,
  at: { groundId: string; x: number; z: number },
  now = Date.now(),
): string[] {
  const fit = fitOf(holder, "buggy");
  if (fit.rack.length === 0) return [];
  const entries = fit.rack.slice();
  // Everything the rack held is on the ground now — the rack reads empty.
  fit.rack = [];
  // ONE ensure pass, worked in place: crates.ts rebuilds the record
  // on every ensureCrates call, so a reference held across a second
  // call is a detached copy — everything below mutates THIS array.
  const crates = ensureCrates(holder);
  const minted: string[] = [];
  const loose: CrateContentsEntry[] = [];
  let slot = 0;
  const scatter = (i: number) => ({
    x: at.x + (i % 3 - 1) * SPILL_SCATTER_M,
    z: at.z + (Math.floor(i / 3) % 3 - 1) * SPILL_SCATTER_M,
  });
  for (const e of entries) {
    if (e.type === "crate") {
      const crate = crates.find((c) => c.id === e.id) ?? null;
      if (crate) {
        const s = scatter(slot++);
        crate.location = "ground";
        crate.ground = { groundId: at.groundId, x: s.x, z: s.z };
        minted.push(crate.id);
      }
      // A rack entry whose crate record is gone (a legacy save) is
      // simply lost with the rack — nothing honest to mint from air.
      continue;
    }
    loose.push({ type: e.type, id: e.id, qty: e.qty });
  }
  if (loose.length > 0) {
    const s = scatter(slot++);
    const crate: Crate = {
      id: "cr-spill-" + now + "-" + Math.floor(Math.random() * 100000),
      ownerId: typeof holder.gameId === "string" ? holder.gameId : "",
      ownerName: typeof holder.playerName === "string" ? holder.playerName : "",
      contents: loose,
      lock: null,
      location: "ground",
      ground: { groundId: at.groundId, x: s.x, z: s.z },
      createdAt: now,
      hackAttempts: 0,
      hack: null,
      vault: null,
    };
    crates.push(crate);
    minted.push(crate.id);
  }
  return minted;
}

/** THE FALL, reported: an extraction is dispatched and the spill
 *  lands — in that breath. Idempotent while one extraction stands
 *  (a second report of the same fall changes nothing). */
export function beginExtraction(
  holder: RecoveryHolder,
  fall: { groundId: string; x: number; z: number },
  now = Date.now(),
): RecoveryResult {
  refreshRecovery(holder, now);
  const rec = ensureRecovery(holder);
  if (rec.extraction) {
    return { ok: true, note: "Extraction is already rolling for this fall.", etaMs: Math.max(0, rec.extraction.arriveAt - now) };
  }
  if (!fall || typeof fall.groundId !== "string" || fall.groundId.length === 0) {
    return { ok: false, error: "The fall needs a ground — where he fell is where extraction goes." };
  }
  const machines = ensureVehicleMachines(holder);
  const buggy = machines.buggy;
  const machine: "buggy" | null =
    buggy && buggy.groundId === fall.groundId && dist(buggy.x, buggy.z, fall.x, fall.z) <= SPILL_MACHINE_RADIUS_M
      ? "buggy"
      : null;
  const spilled = machine ? spillBuggyCargo(holder, fall, now) : [];
  rec.extraction = {
    dispatchedAt: now,
    arriveAt: now + EXTRACTION_ETA_MS,
    crew: EXTRACTION_CREW_DEFAULT,
    groundId: fall.groundId,
    x: fall.x,
    z: fall.z,
    machineVehicle: machine,
    spilledCrateIds: spilled,
  };
  // The Fall takes the body off the field (the presence law — the
  // client's eject does the same on its side; the record agrees).
  if (ensurePresence(holder).stand) recordStand(holder, null, now);
  logLine(
    holder,
    spilled.length > 0
      ? `⛑️ Extraction is rolling — his own heroes go for him. His cargo lies where he fell, ${spilled.length === 1 ? "one crate" : `${spilled.length} crates`} in the open.`
      : "⛑️ Extraction is rolling — his own heroes go for him.",
  );
  return { ok: true, note: `Extraction is rolling — home in ${recoveryEtaWords(EXTRACTION_ETA_MS)}.`, etaMs: EXTRACTION_ETA_MS };
}

// ---- THE SNATCH: a ground crate changes hands ------------------------------------------------

/** Take a ground crate out of its owner's record into the taker's
 *  hands — haul it onto his rack, or open it where it lies. Judged
 *  on the TAKER's presence stand (server truth): he must be standing
 *  over it. The crate record itself transfers on first touch — the
 *  spy build's own shape: a found crate lives in its finder's record,
 *  its ownerId unchanged (his lock, his by-right — the finder's doors
 *  are the hack and the vault). On a haul the crate rides; on an open
 *  the lock law speaks first, exactly as crates.ts rules it. */
export function snatchGroundCrate(
  ownerHolder: RecoveryHolder,
  takerHolder: RecoveryHolder,
  crateId: string,
  action: { kind: "haul"; vehicle: VehicleId } | { kind: "open" },
  now = Date.now(),
): CrateResult {
  const crate = crateOf(ownerHolder, crateId);
  if (!crate) return { ok: false, error: "No crate by that mark." };
  refreshCrate(ownerHolder, crate, now);
  if (crate.location !== "ground" || !crate.ground) {
    return { ok: false, error: "That crate isn't lying on the ground." };
  }
  const own = (typeof takerHolder.gameId === "string" ? takerHolder.gameId : "") === crate.ownerId;
  if (!own) {
    const stand = ensurePresence(takerHolder).stand;
    if (!stand) {
      return { ok: false, error: "You have to be standing over it — your stand reads nowhere. Walk to the crate in the field first." };
    }
    if (stand.groundId !== crate.ground.groundId) {
      return { ok: false, error: "You have to be standing over it — that crate lies on another ground." };
    }
    if (dist(stand.x, stand.z, crate.ground.x, crate.ground.z) > GROUND_CRATE_REACH_M) {
      return { ok: false, error: `You have to be standing over it — you're beyond arm's reach (${GROUND_CRATE_REACH_M} m). Walk up to the crate.` };
    }
  }
  if (own) {
    return action.kind === "haul" ? haulCrate(takerHolder, crateId, action.vehicle, now) : openCrate(takerHolder, crateId, now);
  }
  // Transfer custody: out of the owner's record, into the finder's.
  ownerHolder.crates = ensureCrates(ownerHolder).filter((c) => c.id !== crateId);
  ensureCrates(takerHolder).push(crate);
  logLine(ownerHolder, "📦 A crate that lay in the field is gone — taken. The spill keeps no names.");
  if (action.kind === "haul") {
    const res = haulCrate(takerHolder, crateId, action.vehicle, now);
    if (!res.ok) {
      // The haul refused (a full rack): the crate stays in the
      // finder's custody on the ground — he IS its finder now, and
      // his own doors read it from here.
      return res;
    }
    return res;
  }
  return openCrate(takerHolder, crateId, now);
}

// ---- the status read (the windows' one truth) -------------------------------------------------

export interface RecoveryStatus {
  transit: (CarrierTransit & { remainingMs: number }) | null;
  extraction: (ExtractionRecord & { remainingMs: number }) | null;
  buggyAboardShip: boolean;
  groundCrates: number;
}

export function recoveryStatus(holder: RecoveryHolder, now = Date.now()): RecoveryStatus {
  refreshRecovery(holder, now);
  const rec = ensureRecovery(holder);
  return {
    transit: rec.transit
      ? { ...rec.transit, remainingMs: Math.max(0, (rec.transit.kind === "tow" ? rec.transit.settleAt : rec.transit.arriveAt) - now) }
      : null,
    extraction: rec.extraction ? { ...rec.extraction, remainingMs: Math.max(0, rec.extraction.arriveAt - now) } : null,
    buggyAboardShip: rec.buggyAboardShip !== null,
    groundCrates: ensureCrates(holder).filter((c) => c.location === "ground").length,
  };
}

// NOT BUILT HERE (named, not faked):
//  - REPAIR / SALVAGE of a towed wreck: she comes home destroyed and
//    stands by the door; whether she is repaired (and at what cost)
//    or salvaged for parts is the owner's pencil — no verb exists.
//  - SALVAGE of a down command ship (and a buggy stuck aboard her).
//  - The live ground view's carrier FLIGHT — the record moves here;
//    the view renders the settled record on entry. Flying her in
//    mid-session, in view, is the ground view's own build to make.
//  - DISCOVERY of foreign ground crates: this module judges a known
//    crate (owner + id, arm's reach). A world index of ground crates
//    by ground — what a ground view would render strangers' spill
//    from — does not exist in the store yet; the race is real today
//    between the fallen and anyone who saw the fall.
//  - The ship's own rack spilling when SHE goes down: she is the
//    carrier; her down record stands as her wreck (vehicle-
//    persistence), and her cargo's spill rides the salvage build.
