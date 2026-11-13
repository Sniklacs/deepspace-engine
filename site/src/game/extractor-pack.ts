// ============================================================================
// THE EXTRACTOR PACK (owner, Nov 12 2026 — "I'm gonna build me an
// extractor pack, and I'm gonna put it in my ship, and I'm gonna fly
// out to a site, and I'm gonna set that bitch up").
//
// BEFORE THIS MODULE an extractor was conjured: plantExtractor stood a
// machine on a deposit for free, out of nothing. The owner's order
// makes the machine a PACK, like the turret packs: built in the Armory
// for a ledger cost on a build clock, held in inventory as a real
// item, loaded onto a vehicle's rack through the container window,
// carried to the site, and spent by the planting — the pack is what
// he carries instead of magic.
//
// THE FAMILY SHAPE (deliberate): the pack rides the turret packs'
// own state (turretPacks.packs["extractor"] + the shared Armory build
// list and its two slots) and their build pattern (NEED / HAVE / LEFT
// ledger, resolve-on-read landing). It is NOT a turret kind: it never
// enters TURRET_PACK_KINDS / TURRET_BUILD_MINUTES, no turret deploy
// path can field it, and no Defense Systems unlock gates it — an
// extractor is site machinery, not a gun. Its rack carriage is the
// rack's own pack entry ({type:"pack", id:"extractor"}), the same
// manifest the turret packs ride.
//
// EVERY NUMBER HERE IS A PENCIL on the family's own curve (between
// the supply turret and the thunder turret in weight): the owner's
// pen settles the true price.
// ============================================================================

import {
  EXTRACTOR_PACK_KIND,
  EXTRACTOR_PACK_SPEC,
  PACK_BUILD_SLOTS,
  packCount,
  resolvePackBuilds,
  turretPackStateOf,
  type PackResult,
  type TurretPackCost,
  type TurretPackState,
  type TurretStores,
} from "./turret-packs";
import { ensureVehicleFits, packsOnPersonOf, rackCount, type VehicleId } from "./vehicle-loadouts";
import type { GameState } from "./types";

export { EXTRACTOR_PACK_KIND, EXTRACTOR_PACK_SPEC };

const STORE_KEYS = ["supplies", "warplate", "plasma"] as const;

/** Ledger line data for the Armory bench: hold / cost / left. */
export function extractorPackLedger(stores: TurretStores): { hold: TurretPackCost; cost: TurretPackCost; left: TurretPackCost } {
  const hold: TurretPackCost = { supplies: stores.supplies, warplate: stores.warplate, plasma: stores.plasma };
  const left: TurretPackCost = {
    supplies: stores.supplies - EXTRACTOR_PACK_SPEC.cost.supplies,
    warplate: stores.warplate - EXTRACTOR_PACK_SPEC.cost.warplate,
    plasma: stores.plasma - EXTRACTOR_PACK_SPEC.cost.plasma,
  };
  return { hold, cost: { ...EXTRACTOR_PACK_SPEC.cost }, left };
}

function shortList(cost: TurretPackCost, stores: TurretStores): string {
  const parts: string[] = [];
  for (const r of STORE_KEYS) {
    const short = Math.ceil(cost[r] - stores[r]);
    if (cost[r] > 0 && short > 0) parts.push(`${short} ${r}`);
  }
  return parts.join(" + ");
}

/**
 * BUILD AN EXTRACTOR PACK — Armory work, the turret packs' own gates
 * minus the turret unlock: a build slot free (the Armory's two slots
 * are shared with turret packs — one bench, one queue) and the stores
 * cover the cost. On success the stores are debited and the pack is
 * under construction; it lands in inventory via resolvePackBuilds,
 * the family's landing every reader already runs. Building deploys
 * NOTHING and plants NOTHING.
 */
export function startExtractorPackBuild(
  packState: TurretPackState,
  stores: TurretStores,
  now: number,
): PackResult {
  resolvePackBuilds(packState, now);
  if (packState.building.length >= PACK_BUILD_SLOTS) {
    return { ok: false, error: `The Armory's build slots are full (${PACK_BUILD_SLOTS} packs building) — wait for one to land.` };
  }
  const short = shortList(EXTRACTOR_PACK_SPEC.cost, stores);
  if (short) return { ok: false, error: `${EXTRACTOR_PACK_SPEC.name} — short ${short}.` };
  for (const r of STORE_KEYS) stores[r] -= EXTRACTOR_PACK_SPEC.cost[r];
  packState.building.push({ kind: EXTRACTOR_PACK_KIND, readyAt: now + EXTRACTOR_PACK_SPEC.buildMs });
  return {
    ok: true,
    note: `${EXTRACTOR_PACK_SPEC.name} building in the Armory — ready in ${Math.round(EXTRACTOR_PACK_SPEC.buildMs / 60_000)} minutes. Nothing is planted by building.`,
  };
}

/** Built extractor packs in inventory (landed, unspent). */
export function extractorPacksHeld(holder: { turretPacks?: TurretPackState | Partial<TurretPackState> | null }): number {
  return packCount(turretPackStateOf(holder), EXTRACTOR_PACK_KIND);
}

/** Extractor packs riding the racks right now, per vehicle — the
 *  carriage the planting reads: a pack in stores at home does a site
 *  no good; the pack has to RIDE to the ground it will work. */
export function extractorPacksCarried(state: GameState): Record<VehicleId, number> {
  const fits = ensureVehicleFits(state);
  return {
    ship: rackCount(fits.ship, "pack", EXTRACTOR_PACK_KIND),
    buggy: rackCount(fits.buggy, "pack", EXTRACTOR_PACK_KIND),
  };
}

/** Extractor packs on his BACK right now (belt loop repair,
 *  Nov 12 2026) — the person-level carriage beside the racks. */
export function extractorPacksOnPerson(state: GameState): number {
  return packsOnPersonOf(state)[EXTRACTOR_PACK_KIND] ?? 0;
}

/**
 * SPEND one carried extractor pack (the planting's price): one pack
 * leaves the inventory and one carriage claim leaves with it — HIS
 * BACK first (what a man carries on his own back is spent before
 * what rides a rack), then the ship's rack (she is the site
 * transport of the owner's journey), then the buggy's. Returns
 * where it rode ("person" | vehicle), or null when no carried pack
 * exists to spend. Mutates the real records (the same edits the
 * rack/person verbs perform).
 */
export function consumeCarriedExtractorPack(state: GameState): VehicleId | "person" | null {
  if (extractorPacksHeld(state) <= 0) return null;
  const onPerson = extractorPacksOnPerson(state);
  const carried = extractorPacksCarried(state);
  const from: VehicleId | "person" | null =
    onPerson > 0 ? "person" : carried.ship > 0 ? "ship" : carried.buggy > 0 ? "buggy" : null;
  if (!from) return null;
  const packs = turretPackStateOf(state);
  packs.packs[EXTRACTOR_PACK_KIND] = Math.max(0, (packs.packs[EXTRACTOR_PACK_KIND] ?? 0) - 1);
  state.turretPacks = packs;
  if (from === "person") {
    const on = packsOnPersonOf(state);
    on[EXTRACTOR_PACK_KIND] -= 1;
    if (on[EXTRACTOR_PACK_KIND] <= 0) delete on[EXTRACTOR_PACK_KIND];
    return "person";
  }
  const fits = ensureVehicleFits(state);
  const fit = from === "ship" ? fits.ship : fits.buggy;
  const entry = fit.rack.find((e) => e.type === "pack" && e.id === EXTRACTOR_PACK_KIND);
  if (entry) {
    entry.qty -= 1;
    if (entry.qty <= 0) fit.rack = fit.rack.filter((e) => e !== entry);
  }
  return from;
}
