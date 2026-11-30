// ============================================================================
// THE SUPPLY TURRET FEEDS (owner-live, Nov 15 2026 ~03:30 — Hans,
// standing on foreign arrival ground beside his Graviton and EMP:
// "I put a supply turret here — I need to know if that supply turret
// is working or not").
//
// THE CONVICTION this build closes: `turretFeeds()` in
// turret-packs.ts has always DEFINED the supply turret as a feeder,
// but nothing in the live ground fight ever called it — a bare-
// ground gun's ledger struck from a bunker depot or a staging
// post's store, else 0. The supply turret fed nothing. Now it is a
// feed source on the staging post's exact grain (staging-post.ts is
// the precedent — no second system):
//
//   · A LIVE supply turret carries a STORE the player stocks by
//     hand from the colony supplies (the post's haul shape).
//   · A gun with NO bunker feed, planted within the supply
//     turret's reach, strikes its fight ledger from that store
//     through the SAME extraFeed seam the post uses — both ledgers
//     (the optics book and the auto book are one shared map).
//   · Fed, the gun fires. Dry, the gun stands silent and SAYS so
//     (the standing dry line), and the owner is TOLD the store ran
//     dry (the colony log — engine.reportSupplyTurretDry).
//   · The store lives on the fielded record and survives reload.
//     Dismantle follows the turret precedent: the pack comes back
//     AND the store remainder returns to the colony whole.
//
// PRECEDENCE, named: feed sources compete NEAREST-FIRST across
// kinds — a staging post and a supply turret in reach of the same
// gun, the nearer one feeds it (the tracking law's instinct: the
// closest thing is the judgement). A bunker spot still beats every
// extra source — the standing feed law is untouched where a bunker
// stands. The assignment lives in ONE function (nearestFeedKey),
// read by the view's box builder and by the card's working read
// alike, so the fight and the ledger can never disagree.
//
// EVERY NUMBER BELOW IS A PENCIL. The owner's pen settles them.
// ============================================================================

import {
  fieldedWrecked,
  turretFeeds,
  turretPackSpec,
  type FieldedTurret,
  type TurretPackState,
} from "./turret-packs";
import { turretFeedPerShot } from "./supply-runs";

/** The supply turret's store holds at most this many supplies
 *  (PENCIL — the staging post's cap, its sibling cache). */
export const SUPPLY_TURRET_STORE_CAP = 2_000;

/** A gun planted within this many ground-scene meters of a live
 *  supply turret eats from its store (PENCIL — the post's reach). */
export const SUPPLY_TURRET_FEED_RADIUS_M = 150;

/** The feed-ledger key a supply turret feeds under — the same slot
 *  a bunker id (or a post's `sp:` key) fills in the fight's book. */
export function supplyTurretFeedKey(turretId: string): string {
  return `st:${turretId}`;
}

/** The turret id a feed key names, when it names a supply turret. */
export function supplyTurretIdFromFeedKey(key: string | null | undefined): string | null {
  if (!key || !key.startsWith("st:")) return null;
  const id = key.slice(3);
  return id.length > 0 ? id : null;
}

/** The store a fielded record carries, resolved clean: absent,
 *  corrupt, negative or over-cap reads clamp to the law (the
 *  staging post sanitizer's grain). */
export function supplyStoreOf(t: FieldedTurret): number {
  const n = typeof t.store === "number" ? t.store : Number(t.store);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(SUPPLY_TURRET_STORE_CAP, Math.floor(n));
}

// ---------------------------------------------------------------------------
// Feed sources — the one shape every extra feed source speaks.
// ---------------------------------------------------------------------------

/** One extra (non-bunker) feed source on a ground: its ledger key,
 *  its position, its own reach, and the store it strikes from. The
 *  staging post adapts into this shape in the view; supply turrets
 *  are born speaking it. */
export interface FeedSource {
  key: string;
  x: number;
  z: number;
  radiusM: number;
  store: number;
}

/**
 * THE ASSIGNMENT — the nearest source whose own reach covers the
 * gun wins its key; a source out of its reach lends nothing, and
 * equal distances keep the earlier source (the caller's order is
 * the tiebreak: posts are listed before supply turrets today).
 * Read by the ground view's box builder (which feed key a planted
 * gun's box carries) and by the supply card's working read (which
 * guns a turret feeds) — one function, so they cannot disagree.
 */
export function nearestFeedKey(
  x: number,
  z: number,
  sources: readonly FeedSource[],
): string | null {
  let bestKey: string | null = null;
  let best = Infinity;
  for (const s of sources) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d <= s.radiusM && d < best) {
      best = d;
      bestKey = s.key;
    }
  }
  return bestKey;
}

/** The feed sources a pack book's LIVE supply turrets offer one
 *  ground: fielded, free-placed, standing live (turretFeeds — a
 *  building or wrecked pump feeds nothing), and standing on THIS
 *  ground (ownSpotIds — the same ground-membership test the guns
 *  themselves are judged by in the view's box builder). */
export function supplyTurretFeedSources(
  packState: TurretPackState | null | undefined,
  now: number,
  ownSpotIds?: ReadonlySet<string>,
): (FeedSource & { turretId: string })[] {
  const out: (FeedSource & { turretId: string })[] = [];
  for (const t of packState?.fielded ?? []) {
    if (t.kind !== "supply-turret" || !t.groundPos) continue;
    if (ownSpotIds && !ownSpotIds.has(t.spotId)) continue;
    if (!turretFeeds(t, now)) continue;
    out.push({
      turretId: t.id,
      key: supplyTurretFeedKey(t.id),
      x: t.groundPos.x,
      z: t.groundPos.z,
      radiusM: SUPPLY_TURRET_FEED_RADIUS_M,
      store: supplyStoreOf(t),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// The stock verb — the post's haul shape, on the turret's record.
// ---------------------------------------------------------------------------

export interface SupplyFeedHolder {
  resources: { supplies: number };
  turretPacks?: TurretPackState;
}

export type SupplyFeedResult =
  | { ok: true; note: string; turret?: FieldedTurret }
  | { ok: false; error: string };

function ledgerShort(need: number, have: number): string {
  return `NEED ${need} supplies\nHAVE ${have}\nSHORT ${Math.max(0, need - have)}`;
}

/**
 * STOCK A SUPPLY TURRET — colony supplies move into the turret's
 * store. Refusals speak plainly: no such turret, not a supply
 * turret, a wreck (a ruin holds nothing), the stores short
 * (NEED / HAVE / SHORT), the store full (STORE / ROOM). A turret
 * still building may be stocked — it feeds when it stands live.
 */
export function stockSupplyTurret(
  holder: SupplyFeedHolder,
  turretId: string,
  amount: number,
): SupplyFeedResult {
  const fielded = holder.turretPacks?.fielded ?? [];
  const turret = fielded.find((t) => t.id === turretId);
  if (!turret) return { ok: false, error: "That turret is no longer standing — it may already be down." };
  if (turret.kind !== "supply-turret") {
    const spec = turretPackSpec(turret.kind);
    return {
      ok: false,
      error: `The ${spec?.name ?? turret.kind} carries no store — only a Supply Turret holds supplies to feed its neighbours.`,
    };
  }
  if (fieldedWrecked(turret)) {
    return { ok: false, error: "The Supply Turret is a wreck — a ruin holds nothing. Clear the wreck and deploy a fresh pack." };
  }
  const want = Math.floor(amount);
  if (!Number.isFinite(want) || want <= 0) {
    return { ok: false, error: "Name a load of supplies to haul in — one or more." };
  }
  const have = Math.floor(holder.resources.supplies);
  if (have < want) {
    return { ok: false, error: `Can't haul ${want} to the Supply Turret.\n${ledgerShort(want, have)}` };
  }
  const store = supplyStoreOf(turret);
  const room = SUPPLY_TURRET_STORE_CAP - store;
  if (room < want) {
    return {
      ok: false,
      error: `The Supply Turret's store can't take ${want} more.\nSTORE ${store} / ${SUPPLY_TURRET_STORE_CAP}\nROOM ${room}`,
    };
  }
  holder.resources.supplies = have - want;
  turret.store = store + want;
  return {
    ok: true,
    turret,
    note: `Hauled ${want} supplies into the Supply Turret — its store now holds ${turret.store}. Guns in reach with no bunker feed eat from it.`,
  };
}

// ---------------------------------------------------------------------------
// The working read — the card's ledger: is it working, and for whom.
// ---------------------------------------------------------------------------

export interface SupplyFeedRead {
  turretId: string;
  /** Supplies in the store right now (clamped to the cap). */
  store: number;
  cap: number;
  /** Standing guns on this ground whose feed key is THIS turret's
   *  (the shared assignment, nearest-first over every source). */
  feeding: number;
  /** building — feeds when it stands live · wrecked — feeds
   *  nothing · dry — live, but the store cannot pay the cheapest
   *  shot of any gun it feeds (or stands empty) · feeding — live
   *  and paying. */
  state: "building" | "wrecked" | "dry" | "feeding";
}

/**
 * THE WORKING READ for one supply turret on one ground. `sources`
 * is EVERY extra feed source standing on the ground (posts first,
 * then supply turrets — the view's order), `bunkerSpotIds` the
 * ground's bunker ids (a gun on a bunker spot eats from its bunker,
 * never from an extra source), `ownSpotIds` the ground-membership
 * test. A gun counts as fed-by-this-turret when the shared
 * assignment gives it this turret's key.
 */
export function supplyFeedRead(
  packState: TurretPackState | null | undefined,
  turretId: string,
  sources: readonly FeedSource[],
  bunkerSpotIds: ReadonlySet<string>,
  ownSpotIds: ReadonlySet<string>,
  now: number,
): SupplyFeedRead | null {
  const turret = (packState?.fielded ?? []).find((t) => t.id === turretId);
  if (!turret || turret.kind !== "supply-turret") return null;
  const store = supplyStoreOf(turret);
  const key = supplyTurretFeedKey(turret.id);
  let feeding = 0;
  let cheapest = Infinity;
  for (const g of packState?.fielded ?? []) {
    if (g.id === turret.id || !g.groundPos) continue;
    if (fieldedWrecked(g)) continue;
    if (!ownSpotIds.has(g.spotId)) continue;
    if (bunkerSpotIds.has(g.spotId)) continue;
    if (nearestFeedKey(g.groundPos.x, g.groundPos.z, sources) !== key) continue;
    feeding += 1;
    const per = turretFeedPerShot(g.kind);
    if (per > 0 && per < cheapest) cheapest = per;
  }
  let state: SupplyFeedRead["state"];
  if (fieldedWrecked(turret)) state = "wrecked";
  else if (!turretFeeds(turret, now)) state = "building";
  else if (store <= 0 || (feeding > 0 && store < cheapest)) state = "dry";
  else state = "feeding";
  return { turretId, store, cap: SUPPLY_TURRET_STORE_CAP, feeding, state };
}
