// FORWARD BASES ON THE BEACHHEAD — Hans, Oct 26 2026 ("get the forward
// bases built, put that in the pool as well"). NOT the cross-server raid
// bases of war/forward-bases.ts (design/forward-base.md §1–12): those
// live on FOREIGN servers and are fed only by raiding. THIS module is
// the on-world system Hans ruled the same night (MEMORY: FORWARD BASES —
// IMPLEMENTATION DESIGN OPENED):
//
//   • Forward bases sit ON THE BEACHHEAD, basically ON THE BORDERS of
//     the map, with room along the borders for many players' physical
//     bases — real footprints, plural per player.
//   • The base is the field logistics heart: SUPPLIES ARE RECEIVED
//     THERE (the supply-run system of supply-runs.ts flies them in),
//     and TROOPS ARE BUILT AND STAGED THERE on that world.
//   • A base carries a DOOR (the Ground Door Law: in and out the same
//     door), a HELD RADIUS, a DEPOT, and STAGING.
//   • Supply clocks: friendly planet = shorter timeline, hostile =
//     longer — but the line ALWAYS runs, never closed by rule. Nothing
//     teleports: placement, supply arrival and troop staging all obey
//     real distance and time (the run's road is the real meter distance
//     from the command door to the base, stretched by the hostile
//     factor — a longer road, never a closed one).
//   • Mini-camp temporary, forward base stands, beachhead permanent.
//
// SEAM FLAGGED (per the build brief): design/forward-base.md §5 says a
// forward base's stockpile "grows ONLY by raiding. No home convoys,
// ever." That rule belongs to the cross-server system. Hans's Oct 26
// ruling for the on-beachhead base is the opposite — supply runs feed
// it — so this module follows the Oct 26 ruling and the doc's rule
// stays with war/forward-bases.ts where it was written.
//
// ALL NUMBERS BELOW ARE DRAFT for Hans's red pen, in one block.

import {
  TROOPS_CONFIG,
  isTroopType,
  musterCost,
  musterDurationMs,
  supplyWeight,
  type TroopType,
} from "./war/troops";
import { FIELD_D, FIELD_W, normToMeters } from "./ground/ground-model";
import {
  createSupplyShip,
  launchRun,
  quoteLaunch,
  setAutoFrontLine,
  setLoadAmount,
  setTripMode,
  stepSupplyShip,
  type LaunchQuote,
  type SupplyLedgerState,
  type SupplyShipClass,
  type SupplyShipState,
  type TripMode,
} from "./supply-runs";

// ===========================================================================
// §0 CONFIG — every tunable in one block (draft, Hans's red pen).
// ===========================================================================

export const FORWARD_BASE_CONFIG = {
  /** The beachhead kit: the fixed, legible planting cost (home supplies). */
  kitSupplies: 250,
  /** The base's physical footprint — a real pad on the ground (meters). */
  footprintW: 24,
  footprintD: 12,
  /** Held ground around the base (meters) — the ring the wide view draws. */
  heldRadiusM: 60,
  /** Placement must sit within this distance of a field edge (meters). */
  borderBandM: 36,
  /** Minimum gap between two of the player's own bases (meters, center
   *  to center): footprints plus working room — the border is long and
   *  many players' bases must fit along it. */
  minSpacingM: 44,
  /** Keep-out around the command center door point (meters) — a base
   *  never sits on the one door everybody uses. */
  commandKeepOutM: 30,
  /** The depot's hard cap (supplies). Overflow on delivery returns home. */
  depotCap: 10_000,
  /** Staged-troop cap — shared doctrine with the forward garrison cap:
   *  a knife, not a second home. */
  stagingCap: TROOPS_CONFIG.forwardGarrisonCap,
  /** Hostile planet: the supply road runs this much longer. The line is
   *  slower, never closed (Hans, Oct 26). */
  hostileClockFactor: 2.5,
  /** Shortest honest road (meters) — a base beside the command center
   *  still flies a real, if short, run. */
  minRouteM: 60,
  /** Advance simulation: the ship machine steps in slices no larger
   *  than this, and one advance simulates at most this many sim-seconds
   *  of ship time (the rest waits for the next advance — nothing is
   *  lost, the clock is just not fast-forwarded past it). */
  stepSeconds: 5,
  maxSimSeconds: 4 * 3600,
} as const;

// ===========================================================================
// §1 THE SITE — structure. A logistics heart, not a colony: depot,
// staging, a build queue, one supply-ship route. No research, no forge,
// no economy fields (the design's leak rule applies here too).
// ===========================================================================

export interface ForwardBaseBuildOrder {
  type: TroopType;
  count: number;
  startedAt: number;
  readyAt: number;
}

export interface ForwardBaseSite {
  id: string; // `fbs-<seq>`
  beachheadId: string;
  name: string;
  /** Normalized beachhead coords — the same contract as bunkers:
   *  x along the shore 0..1, y depth 0 (shore) .. 1 (rear). */
  x: number;
  y: number;
  plantedAt: number;
  /** Supplies stockpiled at the base — what the ships deliver and what
   *  troop building draws on. */
  depot: number;
  /** Troops standing at the base, by type. They are ON this world. */
  staged: Record<TroopType, number>;
  buildQueue: ForwardBaseBuildOrder[];
  /** The supply ship committed to this base's route (the supply-runs
   *  state machine, verbatim). Null = no ship assigned yet. */
  ship: SupplyShipState | null;
  /** Completed deliveries over the base's life. */
  deliveries: number;
  /** Staged troops with an empty depot eat nothing and know it: they
   *  stand unfed (the Supply Law, read at troop scale). */
  unfed: boolean;
  lastTickAt: number;
}

export function emptyStaged(): Record<TroopType, number> {
  return { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
}

export function stagedCount(site: ForwardBaseSite): number {
  return Object.values(site.staged).reduce((n, c) => n + c, 0);
}

export function queuedCount(site: ForwardBaseSite): number {
  return site.buildQueue.reduce((n, o) => n + o.count, 0);
}

// ===========================================================================
// §2 GEOMETRY — borders, footprints, the road.
// ===========================================================================

export function siteMeters(site: Pick<ForwardBaseSite, "x" | "y">): { x: number; z: number } {
  return normToMeters(site.x, site.y);
}

/** Distance from a normalized point to the nearest field edge, meters. */
export function edgeDistanceM(x: number, y: number): number {
  const { x: mx, z: mz } = normToMeters(x, y);
  return Math.min(mx + FIELD_W / 2, FIELD_W / 2 - mx, mz + FIELD_D / 2, FIELD_D / 2 - mz);
}

export type PlacementRefusal = "bounds" | "not-border" | "too-close" | "command-door";

/** Can a base stand at (x, y)? The border band, real spacing between
 *  the player's own footprints, and the command door's keep-out. */
export function placementRefusal(
  sites: ForwardBaseSite[],
  beachheadId: string,
  x: number,
  y: number,
): PlacementRefusal | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return "bounds";
  if (edgeDistanceM(x, y) > FORWARD_BASE_CONFIG.borderBandM) return "not-border";
  const m = normToMeters(x, y);
  // The command center stands at rear-center; its door face is (0, 125).
  if (Math.hypot(m.x - 0, m.z - 125) < FORWARD_BASE_CONFIG.commandKeepOutM) return "command-door";
  for (const s of sites) {
    if (s.beachheadId !== beachheadId) continue;
    const sm = siteMeters(s);
    if (Math.hypot(m.x - sm.x, m.z - sm.z) < FORWARD_BASE_CONFIG.minSpacingM) return "too-close";
  }
  return null;
}

/** THE ROAD: real meters from the command door (the field's depot
 *  mouth) to the base. Supply ships fly this distance — placement IS
 *  logistics: a far base is a long supply line. */
export function routeDistanceM(site: Pick<ForwardBaseSite, "x" | "y">): number {
  const m = siteMeters(site);
  return Math.max(FORWARD_BASE_CONFIG.minRouteM, Math.hypot(m.x - 0, m.z - 125));
}

/** The supply clock for a beachhead: the player's own world runs the
 *  short clock; a hostile world stretches the road by the factor. The
 *  line runs either way. */
export function supplyClockFactor(beachheadWorldId: string, homeWorldId: string): number {
  return beachheadWorldId === homeWorldId ? 1 : FORWARD_BASE_CONFIG.hostileClockFactor;
}

/** The road the ship actually flies, clock applied. */
export function effectiveRouteM(site: Pick<ForwardBaseSite, "x" | "y">, clockFactor: number): number {
  return Math.round(routeDistanceM(site) * Math.max(1, clockFactor));
}

// ===========================================================================
// §3 PLANTING — the kit, the ledger, the footprint.
// ===========================================================================

export interface PlantQuote {
  kit: number;
  homeAfter: number;
  canAfford: boolean;
}

export function quotePlant(homeSupplies: number): PlantQuote {
  const kit = FORWARD_BASE_CONFIG.kitSupplies;
  return { kit, homeAfter: homeSupplies - kit, canAfford: homeSupplies >= kit };
}

export function plantSite(
  sites: ForwardBaseSite[],
  beachheadId: string,
  x: number,
  y: number,
  now: number,
): ForwardBaseSite {
  // The sequence derives from THIS state's sites alone — ids are
  // per-player state, never a process-global counter (the server holds
  // many colonies in one process; a shared counter would leak across).
  let seq = 0;
  for (const s of sites) {
    const m = /^fbs-(\d+)$/.exec(s.id);
    if (m) seq = Math.max(seq, Number(m[1]));
  }
  seq += 1;
  const site: ForwardBaseSite = {
    id: `fbs-${seq}`,
    beachheadId,
    name: `Forward Base ${seq}`,
    x,
    y,
    plantedAt: now,
    depot: 0,
    staged: emptyStaged(),
    buildQueue: [],
    ship: null,
    deliveries: 0,
    unfed: false,
    lastTickAt: now,
  };
  sites.push(site);
  return site;
}

// ===========================================================================
// §4 THE SUPPLY ROUTE — the poured supply-runs machine, aimed at the
// base. The ledger adapter is the seam: home stock is the colony's real
// supplies, the front stockpile IS the base's depot.
// ===========================================================================

/** Assign a ship of the given class to the base's route. Only when no
 *  ship is mid-route — reassigning a flying ship is not a thing. */
export function assignShip(site: ForwardBaseSite, cls: SupplyShipClass, clockFactor: number): boolean {
  if (site.ship && site.ship.phase !== "idle") return false;
  const prev = site.ship;
  const ship = createSupplyShip(`ship-${site.id}`, cls, effectiveRouteM(site, clockFactor));
  if (prev) {
    ship.loadAmount = prev.loadAmount;
    ship.tripMode = prev.tripMode;
    ship.autoFrontLine = prev.autoFrontLine;
    ship.tripsCompleted = prev.tripsCompleted;
  }
  site.ship = ship;
  return true;
}

export function setupShip(
  site: ForwardBaseSite,
  opts: { loadAmount?: number; tripMode?: TripMode; autoFrontLine?: boolean },
): void {
  if (!site.ship) return;
  if (typeof opts.loadAmount === "number") setLoadAmount(site.ship, opts.loadAmount);
  if (opts.tripMode) setTripMode(site.ship, opts.tripMode);
  if (typeof opts.autoFrontLine === "boolean") setAutoFrontLine(site.ship, opts.autoFrontLine);
}

export function quoteSiteLaunch(homeSupplies: number, site: ForwardBaseSite): LaunchQuote | null {
  if (!site.ship) return null;
  const ledger: SupplyLedgerState = { homeSupplies: Math.floor(homeSupplies), frontStockpile: site.depot };
  return quoteLaunch(ledger, site.ship);
}

/** Launch the base's ship. Charges the run cost from home stock at
 *  launch (the machine's own law); refuses visibly, state untouched. */
export function launchSiteRun(
  home: { supplies: number },
  site: ForwardBaseSite,
): { ok: boolean; reason?: string } {
  if (!site.ship) return { ok: false, reason: "no-ship" };
  const ledger: SupplyLedgerState = { homeSupplies: Math.floor(home.supplies), frontStockpile: site.depot };
  const res = launchRun(ledger, site.ship);
  if (!res.ok) return { ok: false, reason: res.reason };
  home.supplies = ledger.homeSupplies;
  return { ok: true };
}

// ===========================================================================
// §5 BUILDING TROOPS AT THE BASE — paid from the DEPOT, on the muster
// clock. The base builds on-world troops; it does not import them.
// ===========================================================================

export interface BuildQuote {
  cost: number;
  durationMs: number;
  depotAfter: number;
  canAfford: boolean;
  /** Staged + queued + this order against the staging cap. */
  capAfter: number;
  capOk: boolean;
}

export function quoteBuild(site: ForwardBaseSite, type: TroopType, count: number): BuildQuote {
  const n = Math.max(0, Math.trunc(count));
  const cost = n > 0 ? musterCost(type, n) : 0;
  const capAfter = stagedCount(site) + queuedCount(site) + n;
  return {
    cost,
    durationMs: n > 0 ? musterDurationMs(n) : 0,
    depotAfter: site.depot - cost,
    canAfford: site.depot >= cost && n > 0,
    capAfter,
    capOk: capAfter <= FORWARD_BASE_CONFIG.stagingCap,
  };
}

/** Enqueue a build: the depot pays NOW (the Ledger Rule — no build
 *  starts on credit), the troops stand at readyAt. Queue is sequential:
 *  an order starts when the one ahead of it completes. */
export function enqueueBuild(
  site: ForwardBaseSite,
  type: string,
  count: number,
  now: number,
): { ok: boolean; error?: "bad-type" | "bad-count" | "cannot-afford" | "cap" } {
  if (!isTroopType(type)) return { ok: false, error: "bad-type" };
  const n = Math.trunc(count);
  if (!(n > 0)) return { ok: false, error: "bad-count" };
  const q = quoteBuild(site, type, n);
  if (!q.capOk) return { ok: false, error: "cap" };
  if (!q.canAfford) return { ok: false, error: "cannot-afford" };
  site.depot -= q.cost;
  const last = site.buildQueue[site.buildQueue.length - 1];
  const startedAt = Math.max(now, last ? last.readyAt : now);
  site.buildQueue.push({ type, count: n, startedAt, readyAt: startedAt + q.durationMs });
  return { ok: true };
}

// ===========================================================================
// §6 ADVANCE — ships fly, queues complete, troops eat. Called by the
// engine's advance with the colony's home stock as a write-back proxy.
// ===========================================================================

export interface ForwardBaseAdvanceEvents {
  delivered: number;
  troopsReady: number;
  shipStoodDown: boolean;
}

export function advanceForwardBaseSite(
  site: ForwardBaseSite,
  home: { supplies: number },
  now: number,
  clockFactor: number,
): ForwardBaseAdvanceEvents {
  const ev: ForwardBaseAdvanceEvents = { delivered: 0, troopsReady: 0, shipStoodDown: false };
  const elapsedMs = Math.max(0, now - site.lastTickAt);
  if (elapsedMs === 0) return ev;

  // --- the ship flies (simulated in slices; the machine is dt-based) ---
  if (site.ship) {
    // Keep the flown road honest if the clock changes (a base's world
    // does not change in practice; the stamp is cheap insurance).
    const want = effectiveRouteM(site, clockFactor);
    if (site.ship.phase === "idle" && site.ship.distanceM !== want) site.ship.distanceM = want;
    const ledger: SupplyLedgerState = {
      homeSupplies: Math.floor(home.supplies),
      frontStockpile: site.depot,
    };
    let remaining = Math.min(elapsedMs / 1000, FORWARD_BASE_CONFIG.maxSimSeconds);
    const tripsBefore = site.ship.tripsCompleted;
    while (remaining > 0 && site.ship.phase !== "idle") {
      const dt = Math.min(FORWARD_BASE_CONFIG.stepSeconds, remaining);
      const stepEv = stepSupplyShip(ledger, site.ship, dt);
      ev.delivered += stepEv.delivered;
      if (stepEv.stoodDown) ev.shipStoodDown = true;
      remaining -= dt;
    }
    site.deliveries += site.ship.tripsCompleted - tripsBefore;
    home.supplies = ledger.homeSupplies;
    site.depot = ledger.frontStockpile;
    if (site.depot > FORWARD_BASE_CONFIG.depotCap) {
      // The depot cannot hold it: the overflow rides back home.
      home.supplies += site.depot - FORWARD_BASE_CONFIG.depotCap;
      site.depot = FORWARD_BASE_CONFIG.depotCap;
    }
  }

  // --- build queue completes ---
  while (site.buildQueue.length > 0 && site.buildQueue[0].readyAt <= now) {
    const order = site.buildQueue.shift()!;
    const room = Math.max(0, FORWARD_BASE_CONFIG.stagingCap - stagedCount(site));
    const landed = Math.min(order.count, room);
    site.staged[order.type] += landed;
    ev.troopsReady += landed;
  }

  // --- upkeep: staged troops eat from the depot (1 per 10 per hour,
  // the shared TROOPS_CONFIG rate). Empty depot → unfed, never a
  // silent drain on a stock that is not there. ---
  const staged = stagedCount(site);
  if (staged > 0) {
    const due = (staged * TROOPS_CONFIG.upkeepSuppliesPerTroopPerHour * elapsedMs) / 3600_000;
    if (due > 0) {
      const drawn = Math.min(site.depot, due);
      site.depot -= drawn;
    }
    site.unfed = site.depot <= 0;
  } else {
    site.unfed = false;
  }

  site.lastTickAt = now;
  return ev;
}

/** Supply weight of everything staged — the base's appetite in one
 *  number (thunder crews eat double, per the shared table). */
export function stagedWeight(site: ForwardBaseSite): number {
  let w = 0;
  for (const t of Object.keys(site.staged) as TroopType[]) w += site.staged[t] * supplyWeight(t);
  return w;
}
