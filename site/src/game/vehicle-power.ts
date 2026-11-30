// Vehicle power — BURN + CASCADE (owner doctrine, Nov 6–8 2026; built
// Nov 9 2026 on his "build and pour it all").
//
// THE DOCTRINE, as ruled:
//  1. BOTH POWERS. Every machine — buggy and ship alike — carries TWO
//     consumables aboard: BATTERY CELLS and FUEL PACKS. Running on
//     battery is SILENT MODE (stealth); fuel is the regular voice.
//     The consumables are the game's standing ledgers (resources.gas /
//     resources.battery) carried aboard the machine — no new resource
//     is invented here; a pack aboard is a pack out of the stores.
//  2. BURN. Driving burns the ACTIVE source, per meter travelled, at
//     rates that hang off the planet's size (the world-sizing rule:
//     land scales with player capacity, so a bigger world is a longer
//     drive — the burn per meter scales with the world's size factor).
//     Before this build, ground driving burned NOTHING.
//  3. THE CASCADE. When the active source runs dry, the machine
//     switches AUTOMATICALLY and seamlessly to the other source. When
//     BOTH are dry she is dead where she stands — the driver walks,
//     and calling the command ship to the rescue is WAVE 2 (the seam
//     is named at the bottom of this file, not built here).
//  4. PER-RACE ORDER. Which source is PRIMARY is per-race data (the
//     table below), never a hardcode at a call site. The fleet default
//     burns FUEL first and keeps battery as the quiet reserve. THE
//     UNBOUND INVERT: battery primary — "they come in gracefully, in
//     fact they don't even use fuel; fuel is for emergency."
//
// EVERY NUMBER IN THIS FILE IS A PENCIL — one table, the owner's pen
// settles the true rates. The one number with his name already on it:
// a fuel pack ≈ 25 miles (his working pencil, Nov 6 2026).

// ---- the sources -------------------------------------------------------------

export type PowerSourceId = "battery" | "fuel";

/** The colony ledger key each source draws from / loads out of. */
export const POWER_SOURCE_LEDGER: Record<PowerSourceId, "battery" | "gas"> = {
  battery: "battery",
  fuel: "gas",
};

// ---- pencils: ranges, tanks, size -------------------------------------------

/** Meters one FUEL PACK carries a buggy (PENCIL — the owner's own
 *  ~25 miles per pack, Nov 6 2026). */
export const FUEL_PACK_RANGE_M = 40_234;
/** Meters one BATTERY CELL carries a buggy (PENCIL). Electric legs are
 *  the quiet, shorter hops; the cell is also the extractor rack's unit
 *  (~2 working hours a cell there — a different duty, a different rate;
 *  this is the DRIVING rate, the owner's pen settles it). */
export const BATTERY_CELL_RANGE_M = 12_070;
/** A ship burns this many buggy-meters' worth per meter flown
 *  (PENCIL): a hull is not a cage — she drinks deeper per mile. */
export const SHIP_BURN_MULTIPLIER = 3;
/** Tank capacities aboard, in packs/cells (PENCIL). */
export const BUGGY_TANK = { battery: 4, fuel: 4 } as const;
export const SHIP_TANK = { battery: 8, fuel: 8 } as const;
/** What a brand-new machine leaves the Cradle carrying (PENCIL): one
 *  cell and one pack, so her first drive is real and her first dry
 *  tank teaches the cascade. The fill is the machine's AS-DELIVERED
 *  charge — it is NOT debited from the colony's stores (a new
 *  colony's stores start at zero gas/battery, and a machine that
 *  can't move on founding day would break the door; whether delivery
 *  should debit once stores flow is the owner's pencil). Loads after
 *  delivery always move the real ledger (loadMachinePower). */
export const FACTORY_FILL: Readonly<Record<PowerSourceId, number>> = { battery: 1, fuel: 1 };
/** The size factor of a world whose sizing data does not exist yet.
 *  The world-sizing rule is doctrine (land = capacity × 1.5 + sites +
 *  wild, ×9) but no deployed world carries a size record today, so
 *  every live world reads 1.0 — the burn seam takes the factor as an
 *  input, and the day world records carry their size, the views pass
 *  it through this one door. */
export const DEFAULT_PLANET_SIZE_FACTOR = 1;

/** Burn for one meter travelled, in packs of the given source: the
 *  per-meter rate scaled by the planet's size factor (a bigger world
 *  burns faster per meter — the drives are longer because the world
 *  is bigger, and the tank must feel it). */
export function burnPerMeter(source: PowerSourceId, planetSizeFactor: number = DEFAULT_PLANET_SIZE_FACTOR): number {
  const range = source === "fuel" ? FUEL_PACK_RANGE_M : BATTERY_CELL_RANGE_M;
  const f = Number.isFinite(planetSizeFactor) && planetSizeFactor > 0 ? planetSizeFactor : DEFAULT_PLANET_SIZE_FACTOR;
  return f / range;
}

// ---- per-race order (DATA, not hardcode) -------------------------------------

/** Which source a machine burns FIRST; the other is the reserve the
 *  cascade falls to. Fleet default: fuel primary, battery the quiet
 *  reserve. The Unbound invert — battery primary, fuel emergency only
 *  (owner, Nov 8 2026). Keyed by race id string so the ascended
 *  "unbound" identity carries its own row the day a colony wears it;
 *  an unknown or absent race reads the fleet default. */
export const POWER_ORDER_BY_RACE: Readonly<Record<string, readonly PowerSourceId[]>> = {
  grays: ["fuel", "battery"],
  nephilim: ["fuel", "battery"],
  draconians: ["fuel", "battery"],
  anunnaki: ["fuel", "battery"],
  ashtar: ["fuel", "battery"],
  watchers: ["fuel", "battery"],
  unbound: ["battery", "fuel"],
};
export const FLEET_POWER_ORDER: readonly PowerSourceId[] = ["fuel", "battery"];

export function powerOrderFor(race: string | null | undefined): readonly PowerSourceId[] {
  if (race && POWER_ORDER_BY_RACE[race]) return POWER_ORDER_BY_RACE[race];
  return FLEET_POWER_ORDER;
}

// ---- the state aboard ---------------------------------------------------------

export interface MachinePower {
  /** Battery cells aboard (fractional — the burn is continuous; the
   *  stores only ever move in whole cells, at load time). */
  battery: number;
  /** Fuel packs aboard (fractional, same law). */
  fuel: number;
  /** The source the machine is burning RIGHT NOW. */
  active: PowerSourceId;
}

export function createMachinePower(race: string | null | undefined): MachinePower {
  const order = powerOrderFor(race);
  return { battery: FACTORY_FILL.battery, fuel: FACTORY_FILL.fuel, active: order[0] };
}

export function emptyMachinePower(race: string | null | undefined): MachinePower {
  const order = powerOrderFor(race);
  return { battery: 0, fuel: 0, active: order[0] };
}

/** Tolerant read of a persisted power block (the vehicle-persistence
 *  sanitizer's law: anything untrue reads as absent, counts clamp to
 *  the tank). Returns null when there is no usable block — an old
 *  record with no power fields is a machine that predates the burn,
 *  and the spawn seam fields her at the factory fill. */
export function sanitizeMachinePower(raw: unknown, tank: { battery: number; fuel: number }, race: string | null | undefined): MachinePower | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<MachinePower>;
  if (typeof r.battery !== "number" || !Number.isFinite(r.battery)) return null;
  if (typeof r.fuel !== "number" || !Number.isFinite(r.fuel)) return null;
  const order = powerOrderFor(race);
  return {
    battery: Math.max(0, Math.min(tank.battery, r.battery)),
    fuel: Math.max(0, Math.min(tank.fuel, r.fuel)),
    active: r.active === "battery" || r.active === "fuel" ? r.active : order[0],
  };
}

export function powerAboard(p: MachinePower, source: PowerSourceId): number {
  return source === "battery" ? p.battery : p.fuel;
}

function setAboard(p: MachinePower, source: PowerSourceId, v: number): void {
  if (source === "battery") p.battery = v;
  else p.fuel = v;
}

/** Whole packs of the active source still aboard — THE SUPPLY COUNT's
 *  read for a vehicle seat (the HUD names what she'll burn next, in
 *  the units the stores count). */
export function activeWholePacks(p: MachinePower): number {
  return Math.max(0, Math.floor(powerAboard(p, p.active)));
}

/** She can move: the active source has charge, or the reserve does
 *  (the cascade will switch her the moment she steps). */
export function machineCanMove(p: MachinePower): boolean {
  return p.battery > 0 || p.fuel > 0;
}

/** SILENT MODE: she is running on battery — the quiet voice, the
 *  stealth leg. (The detection consumer — who HEARS a fuel engine on
 *  the ground — is a named seam in the checkpoint, not built here;
 *  this read is the one truth it will consume.) */
export function machineSilent(p: MachinePower): boolean {
  return p.active === "battery" && p.battery > 0;
}

// ---- the step: burn + cascade --------------------------------------------------

export interface PowerStepEvents {
  /** The active source ran dry and the cascade switched her over.
   *  `from` is the source that died, `to` the one now burning. */
  switched: { from: PowerSourceId; to: PowerSourceId } | null;
  /** Both sources are dry: she is dead where she stands. Fires once,
   *  on the step that empties the last source — not every step after. */
  died: boolean;
}

/** One burn step. Pure judge over the power block: burn the active
 *  source for `distanceM` travelled; on dry, cascade to the reserve
 *  (the order the race table names — primary dies → reserve; reserve
 *  was active and dies → primary if it somehow holds charge again,
 *  e.g. a field load). A step of zero distance burns nothing — a
 *  parked machine sips nothing, an idling seat is free. Mutates and
 *  returns the events the view voices (the switch line, the death
 *  line — bare text, Text-Not-Boxes). */
export function stepMachinePower(
  p: MachinePower,
  distanceM: number,
  opts: { ship?: boolean; planetSizeFactor?: number; order?: readonly PowerSourceId[]; burnFactor?: number } = {},
): PowerStepEvents {
  const events: PowerStepEvents = { switched: null, died: false };
  if (!(distanceM > 0)) return events;
  const hadCharge = p.battery > 0 || p.fuel > 0;
  // The ship multiplier and the planet size factor both scale the
  // DISTANCE the tanks feel (equivalent to scaling the rate, and it
  // keeps burnPerMeter the single rate read). The burnFactor is the
  // seated engineer's mileage rung (crew-lines build, Nov 9 2026:
  // mech-skills' engineerSeatBends prices it — 0.85 at L2, deepened
  // by his aptitude; 1 = plain hands, the pre-ladder truth).
  const burnFactor = typeof opts.burnFactor === "number" && Number.isFinite(opts.burnFactor) && opts.burnFactor > 0 ? opts.burnFactor : 1;
  const mult = (opts.ship ? SHIP_BURN_MULTIPLIER : 1) * (opts.planetSizeFactor ?? DEFAULT_PLANET_SIZE_FACTOR) * burnFactor;
  let remaining = distanceM * mult;
  // Burn segment by segment: the active source may die mid-step and
  // the cascade carries the rest of the step on the reserve — the
  // switch is seamless even inside one frame's travel.
  for (let guard = 0; guard < 3 && remaining > 0; guard++) {
    const src = p.active;
    const aboard = powerAboard(p, src);
    if (aboard <= 0) {
      const other: PowerSourceId = src === "battery" ? "fuel" : "battery";
      if (powerAboard(p, other) > 0) {
        p.active = other;
        events.switched = { from: src, to: other };
        continue;
      }
      break; // both dry
    }
    const rate = burnPerMeter(src, 1); // size factor already folded into the distance above
    const burn = remaining * rate;
    if (burn < aboard) {
      setAboard(p, src, aboard - burn);
      remaining = 0;
    } else {
      // This segment empties the source exactly; the rest of the step
      // rides the reserve (or dies trying).
      remaining -= aboard / rate;
      setAboard(p, src, 0);
      const other: PowerSourceId = src === "battery" ? "fuel" : "battery";
      if (powerAboard(p, other) > 0) {
        p.active = other;
        events.switched = { from: src, to: other };
      }
    }
  }
  // `died` fires exactly once: on the step that EMPTIES her — she
  // entered this step holding charge and leaves it holding none. A
  // step on an already-dead machine (distance refused upstream) does
  // not re-fire it.
  events.died = hadCharge && p.battery <= 0 && p.fuel <= 0;
  return events;
}

/** The plain refusal a dead machine answers with (Button Law — a
 *  machine that can't move SAYS why and what fixes it, the NO FEED
 *  pattern). i18n key ground.power.dead at the view; this English is
 *  the judge-side fallback the tests pin. */
export const MACHINE_DEAD_LINE = "She's dry — no fuel, no charge. Load packs from the stores, or walk.";

/** The cascade line, voiced once at the switch (bare text at the
 *  view). fallback builder for tests and non-i18n callers. */
export function cascadeLine(_from: PowerSourceId, to: PowerSourceId): string {
  return to === "fuel"
    ? "Battery's dry — she's on fuel now."
    : "Fuel's dry — she's on battery now. Quiet running.";
}

// ---- loading aboard (stores → machine) ----------------------------------------

export interface PowerLoadHolder {
  resources: { gas: number; battery: number };
}

/** LOAD PACKS ABOARD from the colony stores: whole packs only (the
 *  stores count in wholes), capped by the tank's free room and by
 *  what the stores hold. Moves the ledger — one truth: a pack aboard
 *  is a pack out of the stores (the rack law's own pattern). Returns
 *  what actually moved per source. The server verb
 *  (machineRefuelFn) is this function's door; the keeper wave may
 *  automate it later — named seam, not built. */
export function loadMachinePower(
  holder: PowerLoadHolder,
  p: MachinePower,
  tank: { battery: number; fuel: number },
  want: Partial<Record<PowerSourceId, number>>,
): { battery: number; fuel: number } {
  const moved = { battery: 0, fuel: 0 };
  for (const src of ["battery", "fuel"] as PowerSourceId[]) {
    const w = Math.max(0, Math.floor(want[src] ?? 0));
    if (w === 0) continue;
    const ledgerKey = POWER_SOURCE_LEDGER[src];
    const room = Math.max(0, Math.floor(tank[src] - powerAboard(p, src)));
    const n = Math.min(w, room, Math.max(0, Math.floor(holder.resources[ledgerKey])));
    if (n <= 0) continue;
    holder.resources[ledgerKey] -= n;
    setAboard(p, src, powerAboard(p, src) + n);
    moved[src] = n;
  }
  return moved;
}

/** After a load, if the active source is dry but the other holds
 *  charge, stand her on the holding source — she wakes ready, and the
 *  cascade's own rule (burn what holds) stays the one truth. */
export function settleActiveSource(p: MachinePower, race: string | null | undefined): void {
  if (powerAboard(p, p.active) > 0) return;
  const order = powerOrderFor(race);
  for (const src of order) {
    if (powerAboard(p, src) > 0) {
      p.active = src;
      return;
    }
  }
}

// WAVE 2 SEAMS (named, NOT built — the recovery arc's second half):
//  - CALL THE SHIP: a dead machine (or a walking driver) calls the
//    command ship, which flies to him, loads the wreck/driver, and
//    carries both home (the carrier doctrine, Nov 8 2026). Consumes:
//    machineCanMove(p) === false here, ParkedShipRecord there.
//  - TOW: the command ship retrieves a DESTROYED machine (vehicles.ts
//    buggy destroyed / ship-flight "down") to the Cradle for repair
//    or salvage — the repair/salvage split is the owner's pencil.
//  - EXTRACTION + SPILL: a dead/destroyed machine's carried inventory
//    lies on the ground as crates (crates.ts ground seam, named by
//    the spy build) — the spill mints from the machine's rack at the
//    death step this module reports (stepMachinePower's `died`, the
//    destroyed transitions in the judges).
//  - KEEPER AUTO-LOAD: keeperAttend (vehicle-loadouts.ts) learns to
//    top the tanks from stores on its rounds, the way it tops racks.
