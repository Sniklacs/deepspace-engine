// ============================================================================
// SITE WORKS — what a colony has built and banked ON a site's ground
// (The Site Build, Nov 7 2026).
//
// STATE SHAPE. Per colony, per zone: `state.siteWorks[zoneId]` — the
// extractors standing there, the garrison dropped there, and THE SITE
// POOL: the place's own stores, on the sub-colony KITTY pattern
// (game/subcolony-kitty.ts) — credited without a cap, debited
// all-or-nothing (a debit the pool can't pay is refused whole, no
// ledger line, never negative), every flow a capped ledger line.
// Yield lands in the pool first (the extractor design's ruling);
// hauls home on supply runs (`haulSitePool`).
//
// THE VISIT. `state.siteVisit` — the ONE in-person presence: a hero
// stands on one ground at a time. Entering claims a seat on the
// section in the world ecology (party of five — game/site-sections
// .ts; the claim/release live in api.ts, inside the world-sites
// transaction, like the launch's). Leaving happens ONLY at the
// pickup point (the command post's door) — the host page calls the
// leave verb from GroundView's step-through, never from a button.
//
// THE POOL'S FEED (PENCIL, per the build brief): site turrets eat
// from the pool's SUPPLIES stock, not the colony's home stores — the
// pool is stocked from home by the stock verb (`stockSitePool`), so
// home still pays, one step removed, and the place's own book shows
// it. Supersedes site-sections pencil P5 for colonies working a site
// in person; the expedition-resolve path reads the same pool when a
// works record exists (engine wiring, Phase 3).
// ============================================================================

import type { GameState, Zone } from "./types";
import type { TroopCohort } from "./war/troops";
import { grantRelicCore, grantRelicDust } from "./relics";
import { SECTION_SETUP_MAX_MS, type SectionDepositKind } from "./site-sections";

// ---- the pool ---------------------------------------------------------------

/** Ledger retention: a history cap only (the kitty's 60). */
export const SITE_POOL_LEDGER_MAX = 60;

export type SitePoolReason =
  | "extraction" // extractor yield landed
  | "haul" // carried home to the colony's stores
  | "stock" // supplies stocked in from home (turret feed)
  | "feed" // a site turret ate
  | "service"; // extractor servicing stock drawn (future use)

export interface SitePoolLine {
  at: number;
  /** The balance key that moved ("embers", "supplies", …). */
  kind: string;
  delta: number;
  reason: SitePoolReason;
  /** The gun that ate (reason "feed"), else absent. */
  gun?: string;
}

export interface SitePool {
  /** Yield + feed stocks by kind: deposit kinds (embers, relic-dust,
   *  chipsets, warplate, relic-core) + "supplies" (the feed stock). */
  balances: Record<string, number>;
  ledger: SitePoolLine[];
}

export function freshSitePool(): SitePool {
  return { balances: {}, ledger: [] };
}

export function sitePoolBalance(pool: SitePool, kind: string): number {
  return pool.balances[kind] ?? 0;
}

function poolLog(pool: SitePool, line: SitePoolLine): void {
  pool.ledger.push(line);
  if (pool.ledger.length > SITE_POOL_LEDGER_MAX) {
    pool.ledger.splice(0, pool.ledger.length - SITE_POOL_LEDGER_MAX);
  }
}

/** Credit the pool — no cap, ever (the kitty law). */
export function sitePoolCredit(
  pool: SitePool,
  kind: string,
  qty: number,
  reason: SitePoolReason,
  at: number,
): void {
  if (qty <= 0) return;
  pool.balances[kind] = sitePoolBalance(pool, kind) + qty;
  poolLog(pool, { at, kind, delta: qty, reason });
}

/** Debit the pool ALL-OR-NOTHING: short → false, nothing moved, no
 *  ledger line, never negative. */
export function sitePoolDebit(
  pool: SitePool,
  kind: string,
  qty: number,
  reason: SitePoolReason,
  at: number,
  gun?: string,
): boolean {
  if (qty <= 0) return true;
  if (sitePoolBalance(pool, kind) < qty) return false;
  pool.balances[kind] = sitePoolBalance(pool, kind) - qty;
  poolLog(pool, { at, kind, delta: -qty, reason, ...(gun ? { gun } : {}) });
  return true;
}

// ---- the works record ---------------------------------------------------------

export interface SiteExtractor {
  id: string;
  /** The deposit it works (index into the section's deposit list). */
  depositIdx: number;
  /** Ground-frame standing position. */
  x: number;
  z: number;
  plantedAt: number;
  /** Battery cells loaded in the six-cell rack (0..EXTRACTOR_RACK_CELLS). */
  cells: number;
  /** Working hours burned into the cell currently feeding the machine,
   *  at the colony's current efficiency — a pack burns only while the
   *  machine works (the spec's idle trickle is near zero: not modeled).
   *  When the burn crosses the pack's span, the cell empties and the
   *  next seats in. Charge left is a derived read (site-extractors). */
  cellBurnH: number;
  /** The lazy tick's watermark — yield/burn/wear settle from here. */
  lastTickAt: number;
  /** 0..100 — climbs only while working; ≥50 pulls slower; 100 = seized.
   *  Serviced by mechanic packs (one pack economy, spec sheet). */
  wear: number;
  /** The fitted modifier part id (the machine's modifier line), or
   *  null — modifiers attach to equipment, never heroes (owner). */
  modifier: string | null;
  /** Yield sitting in the hopper, awaiting the offload to the pool. */
  buffer: Partial<Record<SectionDepositKind, number>>;
  /** Hopper load in pulled capacity units (the capacity leash). */
  bufferUnits: number;
  /** Lifetime pull, in site-capacity units (the audit trail). */
  pulledTotal: number;
}

export interface SiteGarrison {
  /** Troops standing on the site — real COHORTS (Site Build Phase 4):
   *  a cohort's identity, tier and XP ride the drop ship both ways;
   *  the Phase 1 shape (counts by type) migrates on first touch. */
  troops: TroopCohort[];
  /** The drop currently inbound, if any (lands at arrivesAt). */
  inbound: { cohorts: TroopCohort[]; arrivesAt: number; departedAt: number } | null;
  /** The lift currently carrying troops home, if any. */
  outbound: { cohorts: TroopCohort[]; arrivesAt: number; departedAt: number } | null;
}

export interface SiteWorks {
  zoneId: string;
  createdAt: number;
  pool: SitePool;
  extractors: SiteExtractor[];
  garrison: SiteGarrison;
  /** When this work's setup completes (stamped at the first visit; the
   *  extractor drain gate — setup is paid once per work, not per visit:
   *  the command post stands while the party is away). */
  setupUntil?: number;
}

export function freshSiteWorks(zoneId: string, now: number): SiteWorks {
  return {
    zoneId,
    createdAt: now,
    pool: freshSitePool(),
    extractors: [],
    garrison: { troops: [], inbound: null, outbound: null },
  };
}

export function siteWorksOf(state: GameState, zoneId: string): SiteWorks | undefined {
  return state.siteWorks?.[zoneId];
}

export function ensureSiteWorks(state: GameState, zoneId: string, now: number): SiteWorks {
  const all = (state.siteWorks ??= {});
  const works = (all[zoneId] ??= freshSiteWorks(zoneId, now));
  normalizeGarrison(works);
  return works;
}

/** The Phase 1 garrison counted heads by type; Phase 4 stands real
 *  cohorts. Convert the old record in place (counts become fresh
 *  T1 cohorts — the old record never carried more), and shape-guard
 *  the lifts the same way. Idempotent. */
export function normalizeGarrison(works: SiteWorks): void {
  const g = works.garrison as unknown as {
    troops: unknown;
    inbound: { cohorts?: unknown; troops?: Record<string, number> } | null;
    outbound: { cohorts?: unknown; troops?: Record<string, number> } | null;
  };
  const toCohorts = (rec: Record<string, number>, tag: string): TroopCohort[] =>
    Object.entries(rec)
      .filter(([, n]) => n > 0)
      .map(([type, n], i) => ({
        id: `c-${type}-site-${tag}-${i}`,
        type: type as TroopCohort["type"],
        tier: 1,
        count: n,
        veterans: 0,
        musteredAt: works.createdAt,
      }));
  if (!Array.isArray(g.troops)) {
    g.troops = toCohorts((g.troops ?? {}) as Record<string, number>, "mig");
  }
  for (const leg of ["inbound", "outbound"] as const) {
    const lift = g[leg];
    if (lift && !Array.isArray(lift.cohorts)) {
      lift.cohorts = toCohorts(lift.troops ?? {}, leg);
      delete lift.troops;
    }
  }
}

// ---- the visit ------------------------------------------------------------------

export interface SiteVisit {
  zoneId: string;
  /** The hero standing there (null = the commander in person, the
   *  sub-colony host's convention). */
  heroId: string | null;
  arrivedAt: number;
  /** When this party's SETUP completes (the P10 sequence): the
   *  command post takes up to SECTION_SETUP_MAX_MS to raise, and NO
   *  extraction drain runs before it. The seat claim in api.ts
   *  carries this same stamp (siteVisitSetupUntil) — one number. */
  setupUntil: number;
  /** A risen site's definition rides the visit (catalog sites resolve
   *  from ZONES) — the expedition record's own pattern. */
  zoneDef?: Zone;
}

/** The visit's setup deadline: arrival + the setup pencil. (An
 *  expedition's seat adds its travel clock; a visitor is already
 *  here — the post itself is the wait.) */
export function siteVisitSetupUntil(now: number): number {
  return now + SECTION_SETUP_MAX_MS;
}

export function currentVisit(state: GameState): SiteVisit | null {
  return state.siteVisit ?? null;
}

export type SiteVerbResult = { ok: true } | { ok: false; error: string };

/** Enter a site in person. One body, one ground: a visit already open
 *  ANYWHERE refuses — you step out through that ground's pickup point
 *  first (the exit-door law has no teleports). Seat/capacity checks
 *  live in api.ts (world ecology); this verb owns the colony record. */
export function beginSiteVisit(
  state: GameState,
  zone: Zone,
  heroId: string | null,
  now: number,
): SiteVerbResult {
  const open = currentVisit(state);
  if (open) {
    return {
      ok: false,
      error:
        open.zoneId === zone.id
          ? "You are already standing on this ground."
          : "You are on the ground at another site — step out through its pickup point first.",
    };
  }
  state.siteVisit = {
    zoneId: zone.id,
    heroId,
    arrivedAt: now,
    setupUntil: siteVisitSetupUntil(now),
    ...(zoneDefIsRisen(zone) ? { zoneDef: zone } : {}),
  };
  const works = ensureSiteWorks(state, zone.id, now);
  if (works.setupUntil == null) works.setupUntil = state.siteVisit.setupUntil;
  return { ok: true };
}

/** A zone def is "risen" (generated, not catalog) when its id carries
 *  the living-sites generation mark — such defs must ride the visit
 *  or the ground cannot be rebuilt on the client. */
function zoneDefIsRisen(zone: Zone): boolean {
  return zone.id.includes("~");
}

/** Leave the site — called ONLY from the pickup point's step-through
 *  (or the Fall). Idempotent: no open visit is a clean no-op. */
export function endSiteVisit(state: GameState): SiteVerbResult {
  state.siteVisit = null;
  return { ok: true };
}

// ---- haul + stock ---------------------------------------------------------------

/** What a pool kind becomes at home. Deposit kinds map to the
 *  colony's own stores; relic dust goes to the Vault via
 *  grantRelicDust at the caller (engine), never a raw resource key. */
export const SITE_POOL_HOME_KIND: Record<string, "embers" | "supplies" | "chipsets" | "warplate" | "plasma"> = {
  embers: "embers",
  supplies: "supplies",
  chipsets: "chipsets",
  warplate: "warplate",
  plasma: "plasma",
};

/** HAUL HOME — the supply run's return leg: every balance in the
 *  pool moves to the colony's stores (deposit kinds to their resource
 *  keys, relic dust + cores to the Vault's own grants), each flow a
 *  ledger line. Returns what moved, by pool kind. An empty pool hauls
 *  nothing and writes nothing. */
export function haulSitePool(
  state: GameState,
  zoneId: string,
  now: number,
): Record<string, number> {
  const works = siteWorksOf(state, zoneId);
  if (!works) return {};
  const moved: Record<string, number> = {};
  for (const [kind, qty] of Object.entries(works.pool.balances)) {
    const n = Math.floor(qty);
    if (n <= 0) continue;
    if (!sitePoolDebit(works.pool, kind, n, "haul", now)) continue;
    if (kind === "relic-dust") grantRelicDust(state, n);
    else if (kind === "relic-core") grantRelicCore(state, n);
    else {
      const home = SITE_POOL_HOME_KIND[kind];
      if (home) state.resources[home] += n;
      else state.resources.embers += n; // unknown kinds land as embers, never vanish
    }
    moved[kind] = n;
  }
  return moved;
}

/** Stock the pool's feed from home stores: move `qty` supplies home →
 *  pool. Refused whole when home is short (the kitty law mirrored). */
export function stockSitePool(
  state: GameState,
  zoneId: string,
  qty: number,
  now: number,
): SiteVerbResult {
  if (qty <= 0) return { ok: false, error: "Nothing to stock." };
  if (Math.floor(state.resources.supplies) < qty) {
    return {
      ok: false,
      error: `Not enough supplies at home — the shipment needs ${qty}, home holds ${Math.floor(state.resources.supplies)}.`,
    };
  }
  const works = ensureSiteWorks(state, zoneId, now);
  state.resources.supplies -= qty;
  sitePoolCredit(works.pool, "supplies", qty, "stock", now);
  return { ok: true };
}
