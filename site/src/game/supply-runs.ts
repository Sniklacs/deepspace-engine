/**
 * SUPPLY RUNS + JUMP SHIPS — Ground-Truth Wave 2, Workstream 3.
 *
 * Hans's laws this module carries:
 *  - SUPPLY RUNS ARE PHYSICAL (Oct 26 2026): a run is a real cycle — the
 *    ship LOADS at the depot, TRAVELS real distance at real speed,
 *    UNLOADS at the front, RETURNS empty, and must be RELOADED before it
 *    can run again. Every run charges a per-run operating cost.
 *  - THE SUPPLY LAW (design/turrets.md §0): an unfed turret is SILENT.
 *    Delivered supplies land in the front stockpile; turrets draw from
 *    it per shot; a turret whose shot the stockpile cannot feed does
 *    not fire at all.
 *  - NO interceptors, NO planetary defense — explicitly deferred by
 *    Hans. Nothing here models interception.
 *
 * ALL NUMBERS BELOW ARE COORDINATOR-DRAFT for Hans's red pen. They are
 * data in one place precisely so he can re-deal them with one edit.
 * EXCEPTION: the per-shot feed table is OWNER-FACTORED (Hans, Oct 27
 * 2026) — derived from per-shot damage under his ruling, and from
 * per-cycle EFFECT for the five prep guns under his amendment the
 * same morning; see FEED FACTORING below and design/turrets.md §11.
 * Scale check: a colony starts with 10,000 supplies (types.ts) and a
 * Fat Cat hull costs 3,000 supplies to build (SHIP_COST) — a 600-supply
 * load is a serious but routine haul, not a fortune.
 */

import type { ShipClass } from "./worldmap";
import { BEACHHEAD_CONFIG, GRAVITON_TEAR_FRAC, TURRETS, TURRET_KINDS } from "./war/beachheads";
import { siegeFalloff } from "./war/battle-scene-model";

// ---------------------------------------------------------------------------
// Ship classes for hauling (COORDINATOR-DRAFT numbers)
// ---------------------------------------------------------------------------

/** Supply-duty classes. "fatcat" is Hans's own hull (worldmap SHIP_RACE_NAMES:
 *  "Fat Cat (Hans named the class)"); "hauler" is the standard supply fit
 *  any other ready jump ship can take on supply duty. */
export type SupplyShipClass = "fatcat" | "hauler";

export interface HaulerSpec {
  /** Supplies carried per load, max. */
  capacity: number;
  /** Cruise speed, meters per sim-second. */
  speedMps: number;
  /** Seconds to load a full-or-part load at the depot. */
  loadSeconds: number;
  /** Seconds to unload at the destination. */
  unloadSeconds: number;
  /** Per-run operating cost, paid in supplies from home stock at launch. */
  runCostSupplies: number;
}

/** COORDINATOR-DRAFT — flagged for Hans's red pen. */
export const HAULER_SPECS: Record<SupplyShipClass, HaulerSpec> = {
  // The heavy hauler: big belly, slow, dearer to run.
  fatcat: { capacity: 600, speedMps: 10, loadSeconds: 25, unloadSeconds: 20, runCostSupplies: 30 },
  // The standard hauler: smaller, quicker, cheaper per run.
  hauler: { capacity: 200, speedMps: 18, loadSeconds: 12, unloadSeconds: 10, runCostSupplies: 12 },
};

export const SUPPLY_SHIP_CLASSES: SupplyShipClass[] = ["fatcat", "hauler"];

/** Which supply class a built jump ship flies as. Only the fatcat hull is
 *  a Fat Cat; every other ready hull takes the standard Hauler fit. */
export function supplyClassForShip(shipClass: ShipClass): SupplyShipClass {
  return shipClass === "fatcat" ? "fatcat" : "hauler";
}

export function haulerSpec(cls: SupplyShipClass): HaulerSpec {
  return HAULER_SPECS[cls];
}

// ---------------------------------------------------------------------------
// The run state machine
// ---------------------------------------------------------------------------

/** Explicit run phases: idle → loading → enroute → unloading → returning → idle.
 *  "idle" after a completed cycle means NEEDS RELOAD (cargo is 0 and
 *  `needsReload` is true) — a ship never departs on stale cargo state. */
export type SupplyRunPhase = "idle" | "loading" | "enroute" | "unloading" | "returning";

export type TripMode = "one" | "recurring";

export interface SupplyShipState {
  shipId: string;
  supplyClass: SupplyShipClass;
  phase: SupplyRunPhase;
  /** Supplies currently in the hold. */
  cargo: number;
  /** The load the player chose for the current/next cycle (≤ capacity). */
  loadAmount: number;
  /** True once a cycle has completed: the hold is empty and the ship
   *  must be loaded again before any further run. */
  needsReload: boolean;
  tripMode: TripMode;
  /** AUTO-TO-FRONT-LINE: keep cycling until the battle is done or the
   *  player switches it off. Implies recurring while it is on. */
  autoFrontLine: boolean;
  /** One-way distance depot → destination, meters. */
  distanceM: number;
  /** Meters covered on the current leg (enroute / returning). */
  legProgressM: number;
  /** Sim-seconds spent in the current timed phase (loading / unloading). */
  phaseT: number;
  tripsCompleted: number;
  /** Set when the player switches auto/recurring off mid-cycle: the
   *  current cycle finishes, then the ship stands down. */
  stopAfterCycle: boolean;
  /** Why an auto/recurring loop stopped, when it did (never silent). */
  stoppedReason: "battle-done" | "switched-off" | "cannot-afford" | "no-load" | null;
}

/** The two stockpiles a run moves supplies between. */
export interface SupplyLedgerState {
  /** Home depot stock the player loads from and pays run costs out of. */
  homeSupplies: number;
  /** Beachhead / front-line stockpile deliveries land in. Turrets eat here. */
  frontStockpile: number;
}

export function createSupplyLedger(homeSupplies: number, frontStockpile = 0): SupplyLedgerState {
  return { homeSupplies: Math.max(0, Math.floor(homeSupplies)), frontStockpile: Math.max(0, Math.floor(frontStockpile)) };
}

/** Default depot → front distance (COORDINATOR-DRAFT): a real haul across
 *  the beachhead map, ~2 minutes out for a Fat Cat, ~67 s for a Hauler. */
export const DEFAULT_SUPPLY_ROUTE_M = 1200;

export function createSupplyShip(
  shipId: string,
  supplyClass: SupplyShipClass,
  distanceM: number = DEFAULT_SUPPLY_ROUTE_M,
): SupplyShipState {
  return {
    shipId,
    supplyClass,
    phase: "idle",
    cargo: 0,
    loadAmount: 0,
    needsReload: true,
    tripMode: "one",
    autoFrontLine: false,
    distanceM: Math.max(1, distanceM),
    legProgressM: 0,
    phaseT: 0,
    tripsCompleted: 0,
    stopAfterCycle: false,
    stoppedReason: null,
  };
}

/** Clamp a chosen load to [0, capacity]. The player chooses how much to
 *  load; the hold never takes more than its stated capacity. */
export function clampLoadAmount(cls: SupplyShipClass, amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.max(0, Math.min(HAULER_SPECS[cls].capacity, Math.floor(amount)));
}

export function setLoadAmount(ship: SupplyShipState, amount: number): number {
  ship.loadAmount = clampLoadAmount(ship.supplyClass, amount);
  return ship.loadAmount;
}

export function setTripMode(ship: SupplyShipState, mode: TripMode): void {
  ship.tripMode = mode;
  if (mode === "one") {
    ship.autoFrontLine = false;
    if (ship.phase !== "idle") ship.stopAfterCycle = true;
  } else {
    ship.stopAfterCycle = false;
  }
}

/** Switch AUTO-TO-FRONT-LINE on/off. Turning it off mid-cycle lets the
 *  current cycle finish, then the ship stands down (stoppedReason
 *  "switched-off" is recorded when it next reaches idle). */
export function setAutoFrontLine(ship: SupplyShipState, on: boolean): void {
  ship.autoFrontLine = on;
  if (on) {
    ship.tripMode = "recurring";
    ship.stopAfterCycle = false;
    ship.stoppedReason = null;
  } else if (ship.phase !== "idle") {
    ship.stopAfterCycle = true;
  }
}

// ---- the ledger read (shown BEFORE anything launches — the Ledger Rule) ----

export interface LaunchQuote {
  loadAmount: number;
  runCost: number;
  /** Home stock after paying load + run cost. */
  homeAfter: number;
  canAfford: boolean;
  blocker: "no-load" | "cannot-afford" | "busy" | null;
}

export function quoteLaunch(ledger: SupplyLedgerState, ship: SupplyShipState): LaunchQuote {
  const spec = haulerSpec(ship.supplyClass);
  const loadAmount = clampLoadAmount(ship.supplyClass, ship.loadAmount);
  const total = loadAmount + spec.runCostSupplies;
  const canAfford = ledger.homeSupplies >= total;
  return {
    loadAmount,
    runCost: spec.runCostSupplies,
    homeAfter: ledger.homeSupplies - total,
    canAfford,
    blocker: ship.phase !== "idle" ? "busy" : loadAmount <= 0 ? "no-load" : !canAfford ? "cannot-afford" : null,
  };
}

// ---- launch ------------------------------------------------------------------

export interface LaunchResult {
  ok: boolean;
  /** Visible refusal reason — a launch that cannot be paid for refuses
   *  VISIBLY, never silently. */
  reason?: "busy" | "no-load" | "cannot-afford";
}

/**
 * Launch a run. Charges the per-run operating cost from home stock at
 * launch; the cargo itself is drawn from home stock when loading
 * completes (the hold is filled at the depot, then the ship departs).
 * Refuses — with state untouched — when the ship is busy, nothing is
 * loaded, or home stock cannot cover load + run cost.
 */
export function launchRun(ledger: SupplyLedgerState, ship: SupplyShipState): LaunchResult {
  const q = quoteLaunch(ledger, ship);
  if (q.blocker) return { ok: false, reason: q.blocker };
  ledger.homeSupplies -= haulerSpec(ship.supplyClass).runCostSupplies;
  ship.phase = "loading";
  ship.phaseT = 0;
  ship.legProgressM = 0;
  ship.cargo = 0;
  ship.stoppedReason = null;
  return { ok: true };
}

// ---- stepping ------------------------------------------------------------------

export interface SupplyStepOpts {
  /** The battle this ship feeds is over: auto/recurring loops stand down
   *  at the next idle instead of launching another cycle. */
  battleDone?: boolean;
}

export interface SupplyStepEvents {
  /** Supplies delivered to the front stockpile this step. */
  delivered: number;
  /** A new cycle auto-launched this step (recurring / auto-front-line). */
  relaunched: boolean;
  /** The loop stood down this step (see ship.stoppedReason). */
  stoodDown: boolean;
}

/**
 * Advance one ship by dt sim-seconds. Travel is real distance at the
 * class's real speed — `legProgressM / distanceM` is the ship's visible
 * position along the route for any view that renders the lane.
 */
export function stepSupplyShip(
  ledger: SupplyLedgerState,
  ship: SupplyShipState,
  dt: number,
  opts: SupplyStepOpts = {},
): SupplyStepEvents {
  const ev: SupplyStepEvents = { delivered: 0, relaunched: false, stoodDown: false };
  const step = Math.max(0, dt);
  if (step === 0 || ship.phase === "idle") return ev;
  const spec = haulerSpec(ship.supplyClass);

  if (ship.phase === "loading") {
    ship.phaseT += step;
    if (ship.phaseT >= spec.loadSeconds) {
      // The hold is filled at the depot: draw the load from home stock.
      const draw = Math.min(ship.loadAmount, ledger.homeSupplies);
      ledger.homeSupplies -= draw;
      ship.cargo = draw;
      ship.needsReload = false;
      ship.phase = "enroute";
      ship.phaseT = 0;
      ship.legProgressM = 0;
    }
    return ev;
  }

  if (ship.phase === "enroute") {
    ship.legProgressM += spec.speedMps * step;
    if (ship.legProgressM >= ship.distanceM) {
      ship.legProgressM = ship.distanceM;
      ship.phase = "unloading";
      ship.phaseT = 0;
    }
    return ev;
  }

  if (ship.phase === "unloading") {
    ship.phaseT += step;
    if (ship.phaseT >= spec.unloadSeconds) {
      ledger.frontStockpile += ship.cargo;
      ev.delivered = ship.cargo;
      ship.cargo = 0;
      ship.tripsCompleted += 1;
      ship.phase = "returning";
      ship.phaseT = 0;
      ship.legProgressM = ship.distanceM;
    }
    return ev;
  }

  if (ship.phase === "returning") {
    ship.legProgressM -= spec.speedMps * step;
    if (ship.legProgressM <= 0) {
      ship.legProgressM = 0;
      ship.phase = "idle";
      ship.phaseT = 0;
      // The hold is empty: the ship must be RELOADED before it runs again.
      ship.needsReload = true;
      // Does the loop continue? Recurring and auto-front-line cycle on
      // their own; one-trip stands down. Battle done or a switched-off
      // auto mode stops the loop; an unaffordable next cycle stops it
      // VISIBLY (stoppedReason), never silently.
      const wantsMore = (ship.autoFrontLine || ship.tripMode === "recurring") && !ship.stopAfterCycle;
      if (ship.stopAfterCycle) {
        ship.stopAfterCycle = false;
        ship.stoppedReason = "switched-off";
        ev.stoodDown = true;
      } else if (wantsMore) {
        if (opts.battleDone) {
          ship.stoppedReason = "battle-done";
          ev.stoodDown = true;
        } else {
          const r = launchRun(ledger, ship);
          if (r.ok) ev.relaunched = true;
          else {
            ship.stoppedReason = r.reason === "cannot-afford" ? "cannot-afford" : "no-load";
            ev.stoodDown = true;
          }
        }
      }
    }
    return ev;
  }

  return ev;
}

/** 0..1 position along the depot → front route for views: 0 at the depot,
 *  1 at the front. Loading/unloading sit at the ends; idle sits at home. */
export function shipRoutePosition01(ship: SupplyShipState): number {
  switch (ship.phase) {
    case "idle":
    case "loading":
      return 0;
    case "enroute":
      return Math.min(1, ship.legProgressM / ship.distanceM);
    case "unloading":
      return 1;
    case "returning":
      return Math.max(0, ship.legProgressM / ship.distanceM);
  }
}
// ---------------------------------------------------------------------------
// THE SUPPLY LAW — the front stockpile feeds the turrets
// ---------------------------------------------------------------------------

/** FEED FACTORING (OWNER RULING — Hans, Oct 27 2026 ~04:13 EDT):
 *  per-shot stands as the feed grain, and feed per shot scales with
 *  THAT SHOT'S DAMAGE — "the more damage they do, I think they eat a
 *  little bit more." Dodgeability does NOT discount feed: the
 *  Trebuchet is dodgeable, packs the punch, and pays full. And the
 *  per-shot sticker is never the appetite — true appetite is feed ×
 *  rate of fire (the Chaingun lesson: "that chaingun can eat the
 *  shit out of you pretty quick"). See turretAppetitePerMinute.
 *
 *  DAMAGE BASIS: the game's one per-kind damage number — TurretSpec
 *  .power in war/beachheads.ts, "fixed-squad power at prey factor
 *  1.0", the damage a kind's fire delivers, on rosterPower's scale.
 *  This table is a CITATION of that number, built from the spec so
 *  it cannot drift from it; feed-factoring.test.ts pins the equality.
 *
 *  EFFECT PRICING (OWNER AMENDMENT — Hans, Oct 27 2026 ~04:31 EDT):
 *  the five PREP guns — EMP, Graviton, Aegis, Flak, Longeye — can't
 *  kill, and that is the whole point of them: "they can't kill you,
 *  but they sure can prep you up for a chain gun." A factored feed
 *  of 0 read their power-0 spec as worthlessness; the owner ruled
 *  feed prices their EFFECT on the same scale as damage (see
 *  TURRET_SHOT_EFFECT below). The three service pieces — Supply
 *  Turret, Targeting Array, Radar Tower — keep no priced effect
 *  under this amendment and eat 0 per shot. (Named remainder: the
 *  Array's sharpen is a real effect the amendment did not price;
 *  it stands for a later grade, not smuggled in here.) */
export const TURRET_SHOT_DAMAGE: Record<string, number> = Object.fromEntries(
  TURRET_KINDS.map((k) => [k, TURRETS[k].power]),
);

/** The factoring divisor (PENCIL): feed = round(magnitude × 3/4)
 *  — in divisor form, feed = round(magnitude / K) with K = 4/3
 *  magnitude-units per feed unit, floored at 1 for any kind whose
 *  magnitude is real. K was chosen by NORMALIZING to the
 *  superseded draft's economy (its table summed to 34 across the
 *  13 kinds); the damage factoring summed to 35, and the effect
 *  amendment brings the table to 48 — each of the five prep guns'
 *  subtotal is 13 before and after, redistributed by effect
 *  (the draft had Graviton 6 / EMP 2 / Flak 2 / Aegis 2 /
 *  Longeye 1; the amendment deals 2 / 2 / 2 / 3 / 4). Derivation
 *  (magnitude → draft → factored → effect-priced):
 *    chaingun        6 (dmg) → 1 → 5      rocket-turret    8 (dmg) → 4 → 6
 *    plasma-lance    9 (dmg) → 3 → 7      trebuchet       12 (dmg) → 8 → 9
 *    thunder-turret 10 (dmg) → 5 → 8      emp-turret     3 (eff) → 2 → 2
 *    graviton-turret 3 (eff) → 0 → 2      aegis-interc.  4 (eff) → 0 → 3
 *    flak-turret     2 (eff) → 0 → 2      longeye-post 4.8 (eff) → 0 → 4
 *    beam-turret     9 (dmg) → · → 7  (Nov 23 2026: the kind written
 *    in after the table was struck — priced by the same rule off its
 *    magnitude, no draft column to inherit; the table now sums 55.)
 *  feed-factoring.test.ts recomputes this table from the specs and
 *  the effect sources and fails loudly if a retune leaves it
 *  stale. */
export const FEED_DAMAGE_FACTOR = 3 / 4;

/** Feed for one shot of `magnitude` (the factoring rule itself,
 *  over damage or priced effect alike: 0 magnitude eats 0; any
 *  real magnitude eats at least 1). */
export function feedForDamage(damage: number): number {
  if (!(damage > 0)) return 0;
  return Math.max(1, Math.round(damage * FEED_DAMAGE_FACTOR));
}

/** EFFECT MAGNITUDES for the five prep guns (OWNER AMENDMENT,
 *  Hans, Oct 27 2026 ~04:31 EDT) — each kind's per-cycle effect
 *  read on the SAME judge-power scale as TURRET_SHOT_DAMAGE, from
 *  its real resolution in war/beachheads.ts. The canonical
 *  reference is the assault judge's own shielded strike (the
 *  slice-2 fixture): 6 wardens + a siege arm of 4 thunder troops.
 *  On that strike: the warden shield pool is 6 × wardenShieldPer
 *  Troop (0.5) = 3; the wardens' energy-cycling power is 6
 *  (6 × supplyWeight 1 × tier 1); the siege arm's power is 8
 *  (4 × supplyWeight 2 × tier 1).
 *
 *  · EMP — priced on its SLOW, as the owner named it: "they're
 *    supposed to slow you down as well… so that [the heavies] can
 *    do their work too." resolveEmpField cuts the strike's
 *    energy-cycling power by empEnergySlowFrac (0.5): 0.5 × 6 = 3.
 *    The synergy is the doctrine: the slow is what makes the
 *    Trebuchet's dodgeable punch LAND. (The field's second act —
 *    denying the shield its re-form — is deliberately NOT
 *    priced; the owner priced the slow.)
 *  · GRAVITON — the tear (§2.12): GRAVITON_TEAR_FRAC (0.5) of the
 *    pool never stands, so it never drinks: torn 0.5 × 3 = 1.5 of
 *    pool, denying 1.5 × shieldRechargeCycles (2) = 3 of soak —
 *    priced as the soak denied, at fixture fire levels where the
 *    pool is the binding constraint. It kills nothing; it makes
 *    things killable — the prep, priced.
 *  · AEGIS — shells destroyed per answered volley, damage-
 *    equivalent (siege power that never lands is damage prevented
 *    on the same scale): min(canonical siege 8 × aegisIntercept
 *    Frac 0.5, aegisGovernorCap 6) = 4 (resolveAegis).
 *  · FLAK — PENCIL (the §2.5 seam: its prey is air, and air is
 *    priced nowhere in the judge — ship stats live on the raid
 *    scale with no conversion). Priced by PREVENTION per cycle
 *    (cycleS 1): one second of sky fire answers the heaviest
 *    single body the sky delivers per beat — a thunder troop at
 *    power 2 (supplyWeight 2 × tier 1) — so one cycle prevents 2.
 *    When the judge prices air, this number is re-derived from
 *    that table, not defended.
 *  · LONGEYE — PENCIL, the owner's hardest case: the paint has no
 *    damage-shaped source, so it is priced by what siegePainted
 *    GRANTS per painted volley — siege lands at 2 m (falloff 1.0)
 *    instead of blind at the bunker's threshold. Against the
 *    spotter rule's own gun, the Thunder (power 10), at the
 *    smallest siege platform (a bastion's half-width 9.5 m,
 *    falloff 0.52 — the conservative anchor; on a fortress the
 *    same paint is worth 6.4): 10 × (1 − 0.52) = 4.8 of effective
 *    power added per painted volley.
 *  All other kinds read 0 here: they deal damage (priced above)
 *  or serve with no effect this amendment prices. */
const EFFECT_REF_POOL =
  6 * BEACHHEAD_CONFIG.wardenShieldPerTroop; // 6 wardens → pool 3
const EFFECT_REF_ENERGY_POWER = 6; // 6 wardens × supplyWeight 1 × tier 1
const EFFECT_REF_SIEGE_POWER = 8; // 4 thunder troops × supplyWeight 2 × tier 1
export const TURRET_SHOT_EFFECT: Record<string, number> = {
  "emp-turret": BEACHHEAD_CONFIG.empEnergySlowFrac * EFFECT_REF_ENERGY_POWER,
  "graviton-turret":
    GRAVITON_TEAR_FRAC * EFFECT_REF_POOL * BEACHHEAD_CONFIG.shieldRechargeCycles,
  "aegis-interceptor": Math.min(
    EFFECT_REF_SIEGE_POWER * BEACHHEAD_CONFIG.aegisInterceptFrac,
    BEACHHEAD_CONFIG.aegisGovernorCap,
  ),
  "flak-turret": 2,
  "longeye-post":
    TURRETS["thunder-turret"].power *
    (1 - siegeFalloff(BEACHHEAD_CONFIG.bunkerWidthMBySize.bastion / 2)),
};

/** A kind's priced magnitude on the one scale: its DAMAGE when
 *  it deals any, else its priced EFFECT (the prep guns), else 0.
 *  No kind on the roster carries both. */
export function turretShotMagnitude(kind: string): number {
  const damage = TURRET_SHOT_DAMAGE[kind] ?? 0;
  if (damage > 0) return damage;
  return TURRET_SHOT_EFFECT[kind] ?? 0;
}

/** Feed drawn from the front stockpile PER SHOT, by turret kind —
 *  FACTORED from the kind's magnitude (TURRET_SHOT_DAMAGE for the
 *  guns, TURRET_SHOT_EFFECT for the five prep guns) by the
 *  owner's rule above (feed = round(magnitude × 3/4), floor 1 for
 *  any kind with a real magnitude). A literal table on purpose:
 *  prices are reviewed numbers, not a silent auto-pricing — the
 *  tests pin it to the derivation. Sanity check the owner asked
 *  for stands: no prep kind out-eats the Trebuchet per cycle
 *  (dearest prep is the Longeye at 4 against the Trebuchet's 9 —
 *  the prep serves the kill, it does not out-eat it). */
export const TURRET_FEED_PER_SHOT: Record<string, number> = {
  "chaingun": 5,
  "longeye-post": 4,
  "supply-turret": 0,
  "plasma-lance": 7,
  "emp-turret": 2,
  "flak-turret": 2,
  "thunder-turret": 8,
  "rocket-turret": 6,
  "targeting-array": 0,
  "aegis-interceptor": 3,
  "radar-tower": 0,
  "small-radar": 0,
  "graviton-turret": 2,
  "trebuchet": 9,
  // The Beam Turret (Nov 23 2026): a damage kind — feed follows its
  // magnitude by the same rule (power 9 → round(9 × 3/4) = 7). Its
  // "shot" in this grain is one held burn (the ground debits it per
  // lock); cycleS 0 prices its cadence 0 like the other continuous
  // pieces, so its appetite lives in the per-fight grain.
  "beam-turret": 7,
};

export function turretFeedPerShot(kind: string): number {
  return TURRET_FEED_PER_SHOT[kind] ?? 1;
}

/** The battle exchange tick, seconds (ground/ground-fight.ts
 *  EXCHANGE_TICK_S — the BattleScene firing loop's cadence). Cited
 *  here because the ground fight imports THIS module, not the other
 *  way; feed-factoring.test.ts pins the two constants equal. */
export const BATTLE_EXCHANGE_TICK_S = 0.28;

/** Sustained cadence, shots per second (built from the specs):
 *  a cycled kind reads TurretSpec.cycleS ("seconds between shots/
 *  salvos"); cycleS 0 in the spec means "continuous / not cycle-
 *  priced in this seam". The Chaingun is the one continuous gun —
 *  its cadence is priced on the exchange tick, one firing event per
 *  tick: the fastest grain the firing loop resolves (PENCIL basis —
 *  a bound, stated as one). Kinds that fire nothing price at 0. */
export const TURRET_CADENCE_PER_SEC: Record<string, number> = Object.fromEntries(
  TURRET_KINDS.map((k) => {
    const cycle = TURRETS[k].cycleS;
    if (cycle > 0) return [k, 1 / cycle];
    if (k === "chaingun") return [k, 1 / BATTLE_EXCHANGE_TICK_S];
    return [k, 0];
  }),
);

export function turretShotsPerMinute(kind: string): number {
  return (TURRET_CADENCE_PER_SEC[kind] ?? 0) * 60;
}

/** TRUE APPETITE — feed per minute in sustained fire (feed/shot ×
 *  cadence × 60). This is the number a commander budgets by, and
 *  the Chaingun lesson made visible: at 5/shot on the exchange tick
 *  the "cheap" Chaingun burns ≈1,071/min — ten times the Plasma
 *  Lance's 105/min, twenty-two times the Thunder's 48/min. The
 *  slow heavies are sips; the little gun is a firehose. The Flak
 *  is the second firehose: 2/shot on a 1 s cycle = 120/min, a
 *  volume sky gun out-eating the Lance per minute. The four
 *  field/watch prep kinds (EMP, Graviton, Aegis, Longeye) carry
 *  cycleS 0 — a continuous field fires no shots, so it has no
 *  per-minute appetite; its appetite is its per-activation charge,
 *  read in the per-fight grain (turretFeedPerFight). */
export function turretAppetitePerMinute(kind: string): number {
  return turretFeedPerShot(kind) * turretShotsPerMinute(kind);
}

/** Expected shots per SITE fight (PENCIL): a site fight resolves in
 *  one pass — the same grain as the assault judge, where each gun's
 *  fire lands as ONE contribution (its power, once) — so every
 *  weapon kind pencils at 1 volley per site fight. The five prep
 *  guns pencil at 1 CYCLE too (OWNER AMENDMENT, Oct 27 2026): the
 *  judge resolves a field's effect once per assault (resolveEmp
 *  Field / resolveAegis read the fed flag once), so one cycle is
 *  the honest volley for a field — a section battery eats for its
 *  prep guns exactly as the bunker does. Kinds with neither a
 *  weapon nor a priced effect (Supply, Array, Radar) fire 0. If
 *  site fights are ever re-penciled as longer exchanges, this
 *  table is the only number that moves. */
export const EXPECTED_SHOTS_PER_SITE_FIGHT: Record<string, number> = Object.fromEntries(
  TURRET_KINDS.map((k) => [k, TURRETS[k].weapon || (TURRET_SHOT_EFFECT[k] ?? 0) > 0 ? 1 : 0]),
);

/** ONE GRAIN (the owner's one-ruler rule): a site fight's feed is
 *  DERIVED from the per-shot grain — never a second table:
 *    feedPerFight(kind) = round(feedPerShot × expectedShots)
 *  The sections battery (game/site-sections.ts) reads this
 *  instead of its old flat spec.feedPerFight — see
 *  design/turrets.md §11. */
export function turretFeedPerFight(kind: string): number {
  return Math.round(turretFeedPerShot(kind) * (EXPECTED_SHOTS_PER_SITE_FIGHT[kind] ?? 0));
}

export interface TurretFeedState {
  turretId: string;
  kind: string;
  shotsFired: number;
  /** Shots the Supply Law silenced (no feed → no fire, at all). */
  shotsSilenced: number;
  /** True while the stockpile can feed this turret's next shot. */
  fed: boolean;
}

export interface TurretFeedBook {
  turrets: Record<string, TurretFeedState>;
}

export function createTurretFeedBook(): TurretFeedBook {
  return { turrets: {} };
}

export function turretFeedState(book: TurretFeedBook, turretId: string, kind: string): TurretFeedState {
  let s = book.turrets[turretId];
  if (!s) {
    s = { turretId, kind, shotsFired: 0, shotsSilenced: 0, fed: false };
    book.turrets[turretId] = s;
  }
  return s;
}

/** Refresh every turret's `fed` flag against the current stockpile. */
export function refreshTurretFeed(book: TurretFeedBook, ledger: SupplyLedgerState): void {
  for (const s of Object.values(book.turrets)) {
    s.fed = ledger.frontStockpile >= turretFeedPerShot(s.kind);
  }
}

export interface TurretShotResult {
  fired: boolean;
  /** True when the Supply Law silenced the shot: no feed, no fire. */
  silent: boolean;
  feedDrawn: number;
}

/**
 * THE GATE. Resolve one turret shot against the front stockpile: if the
 * stockpile cannot feed the shot, the turret is SILENT — fired=false,
 * nothing is drawn. Otherwise the feed is drawn and the shot fires.
 * This is the function turret fire resolution must call (see the seam
 * in ground/ground-fight.ts, fightTurretFire).
 */
export function resolveTurretFire(
  book: TurretFeedBook,
  ledger: SupplyLedgerState,
  turretId: string,
  kind: string,
): TurretShotResult {
  const s = turretFeedState(book, turretId, kind);
  const cost = turretFeedPerShot(kind);
  if (ledger.frontStockpile < cost) {
    s.shotsSilenced += 1;
    s.fed = false;
    return { fired: false, silent: true, feedDrawn: 0 };
  }
  ledger.frontStockpile -= cost;
  s.shotsFired += 1;
  s.fed = ledger.frontStockpile >= cost;
  return { fired: true, silent: false, feedDrawn: cost };
}
