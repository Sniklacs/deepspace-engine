// ============================================================================
// THE STAGING POST (owner, Nov 14 2026 01:02 — "I don't know if I
// necessarily need to own the ground — I just build it, it's here —
// I should just be able to build it, and I should be able to build
// anything").
//
// A LIGHT, makeshift foothold the player plants where he stands on
// FOREIGN ground (the held-ground build gate is struck; building is
// governed by what he carries, never by whose ground it is). Three
// jobs, each riding standing machinery rather than a new system:
//
//   1. SUPPLY CACHE — the post holds a store of supplies hauled to
//      it. His turrets planted within reach EAT FROM THAT STORE in
//      the ground fight, through the standing feed ledgers (the
//      fight strikes a per-source ledger at entry and resolveTurret-
//      Fire judges every shot against it — the post's feed key is
//      just another source in that book). The Supply Law governs
//      firing exactly as it does for a bunker depot: fed, the gun
//      fires; dry, the gun stands silent and SAYS so.
//   2. WAYPOINT — planting sets a waypoint on the post in the
//      ground's standing waypoint book (cap 12, arrival 25 m), so
//      the post stands on the radar with the standing marks and the
//      player can navigate back to it.
//   3. ARRIVAL ANCHOR — the post's waypoint is a waypoint like any
//      other, so the rally muster reads it as a landing place with
//      no second arrival system (musterPlaceOptions reads every
//      waypoint in every book). A solo crossing can also CHOOSE the
//      post: the flight lands him at the post's own ground instead
//      of the bare arrival point (solo-flight.ts landAt).
//
// SHAPE NOTES:
//  • The record lives in the player's OWN save, keyed by post id,
//    each naming its ground. One post per ground (PENCIL — a ground
//    gets ONE foothold; strike it to move it).
//  • Planting is charged from the colony's supply stores — the
//    grain every verb already reads (his ship carries him; the
//    colony book is what "carried" means in this game's verbs,
//    the same grain turret pack builds charge).
//  • STRIKE follows the turret dismantle precedent: what the thing
//    holds comes back whole. The post's frame is makeshift scrap —
//    the plant cost does NOT come back; the STORE remainder does,
//    every unit of it, into the colony's supplies.
//  • COMBAT: the post invents no treatment of its own. Field
//    structures today have no standing enemy-fire treatment on the
//    ground outside a gun's own building-state (BUILD_JUNK_HITS) —
//    the post stands under the same gap, named in the crew report,
//    not papered over here.
//
// EVERY NUMBER BELOW IS A PENCIL. The owner's pen settles them.
// ============================================================================

import {
  addWaypoint,
  removeWaypoint,
  sanitizeWaypointBook,
  waypointBookFor,
  type WaypointBook,
  type WaypointState,
} from "./waypoints";

/** Planting a post costs this many supplies from the colony stores
 *  (PENCIL — makeshift: a frame, a beacon, a cache box). */
export const STAGING_POST_PLANT_COST_SUPPLIES = 100;

/** The post's store holds at most this many supplies (PENCIL). */
export const STAGING_POST_STORE_CAP = 2_000;

/** A turret planted within this many ground-scene meters of the
 *  post eats from the post's store (PENCIL — the feed reach). */
export const STAGING_POST_FEED_RADIUS_M = 150;

/** He plants where he stands: the plant point must be within this
 *  many meters of his recorded stand (PENCIL). */
export const STAGING_POST_PLANT_REACH_M = 8;

/** One foothold per ground (PENCIL). */
export const STAGING_POST_MAX_PER_GROUND = 1;

/** The waypoint a planting sets on the post (the standing name the
 *  radar, the nav, and the rally muster all read). */
export const STAGING_POST_WAYPOINT_NAME = "Staging Post";

/** The feed-ledger key a post feeds under — the same slot a bunker
 *  id fills in the ground fight's supply book. */
export function stagingPostFeedKey(postId: string): string {
  return `sp:${postId}`;
}

export interface StagingPost {
  id: string;
  /** The ground the post stands on (a beachhead id, the home ground
   *  id, a site ground `site:<zoneId>`, a foreign arrival ground
   *  `xw:<worldId>` — any ground the player can stand on). */
  groundId: string;
  /** Ground-scene meters (the ground frame every judge speaks). */
  x: number;
  z: number;
  /** Supplies in the post's store right now. */
  store: number;
  plantedAt: number;
  /** The waypoint this planting set in the ground's book (removed
   *  again when the post is struck). */
  waypointId: string | null;
}

/** The whole standing record: post id → the post. */
export type StagingPostState = Record<string, StagingPost>;

function cleanCoord(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.max(-4000, Math.min(4000, n));
}

function cleanStore(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(STAGING_POST_STORE_CAP, Math.floor(n));
}

/** Resolve ANY stored value into a clean record. Corrupt entries are
 *  dropped, coords and stores clamped — a record can never load back
 *  fatter than the law allows (the waypoint sanitizers' grain). */
export function sanitizeStagingPostState(raw: unknown): StagingPostState {
  if (!raw || typeof raw !== "object") return {};
  const out: StagingPostState = {};
  for (const [key, item] of Object.entries(raw as Record<string, unknown>)) {
    if (!item || typeof item !== "object") continue;
    const p = item as Partial<StagingPost>;
    if (typeof p.id !== "string" || p.id.length === 0 || p.id !== key) continue;
    if (typeof p.groundId !== "string" || p.groundId.length === 0) continue;
    const x = cleanCoord(p.x);
    const z = cleanCoord(p.z);
    if (x === null || z === null) continue;
    out[key] = {
      id: p.id,
      groundId: p.groundId,
      x,
      z,
      store: cleanStore(p.store),
      plantedAt: typeof p.plantedAt === "number" && Number.isFinite(p.plantedAt) ? p.plantedAt : 0,
      waypointId: typeof p.waypointId === "string" && p.waypointId.length > 0 ? p.waypointId : null,
    };
  }
  return out;
}

/** The standing record on a save, resolved clean (never null). */
export function stagingPostStateOf(holder: { stagingPosts?: unknown }): StagingPostState {
  return sanitizeStagingPostState(holder.stagingPosts);
}

/** Every post standing on one ground. */
export function stagingPostsOnGround(
  posts: StagingPostState,
  groundId: string,
): StagingPost[] {
  return Object.values(posts).filter((p) => p.groundId === groundId);
}

/** The post standing on a foreign world's arrival ground — the
 *  arrival anchor a solo crossing can choose. */
export function stagingPostForWorldArrival(
  posts: StagingPostState,
  worldId: string,
): StagingPost | null {
  return stagingPostsOnGround(posts, `xw:${worldId}`)[0] ?? null;
}

/** The feed sources a ground's posts offer the ground fight: each
 *  post, its ledger key, its position, its store. The view strikes
 *  the fight's supply ledgers from these (ground-optics /
 *  ground-turret-auto extraFeed) and assigns a planted turret with
 *  no bunker feed the nearest post in reach (fieldedPackBoxes). */
export interface StagingPostFeedSource {
  postId: string;
  key: string;
  x: number;
  z: number;
  store: number;
}

export function stagingPostFeedSources(
  posts: StagingPostState,
  groundId: string,
): StagingPostFeedSource[] {
  return stagingPostsOnGround(posts, groundId).map((p) => ({
    postId: p.id,
    key: stagingPostFeedKey(p.id),
    x: p.x,
    z: p.z,
    store: p.store,
  }));
}

// ---------------------------------------------------------------------------
// The verbs' shared holder: the slices of the save the post touches.
// ---------------------------------------------------------------------------

export interface StagingPostHolder {
  resources: { supplies: number };
  stagingPosts?: StagingPostState;
  waypoints?: WaypointState;
}

export type StagingPostResult =
  | { ok: true; note: string; post?: StagingPost }
  | { ok: false; error: string };

function ledgerShort(need: number, have: number): string {
  return `NEED ${need} supplies\nHAVE ${have}\nSHORT ${Math.max(0, need - have)}`;
}

function nextPostId(posts: StagingPostState, now: number): string {
  const base = `sp-${now.toString(36)}`;
  if (!posts[base]) return base;
  let n = 2;
  while (posts[`${base}-${n}`]) n += 1;
  return `${base}-${n}`;
}

/**
 * PLANT A STAGING POST where the player stands. Gates, in the open:
 * the ground carries no post yet (one foothold per ground) and the
 * colony stores cover the plant cost (NEED / HAVE / SHORT). On
 * success the cost is debited, the record stands, and the ground's
 * waypoint book gains the post's mark — if that book is FULL the
 * post still stands and the note says so plainly (the mark can be
 * set by hand once a slot frees; the post is never silently
 * unmarked-in-the-dark, the receipt carries it).
 */
export function plantStagingPost(
  holder: StagingPostHolder,
  at: { groundId: string; x: number; z: number },
  now: number,
): StagingPostResult {
  const posts = stagingPostStateOf(holder);
  const standing = stagingPostsOnGround(posts, at.groundId);
  if (standing.length >= STAGING_POST_MAX_PER_GROUND) {
    return {
      ok: false,
      error: `A staging post already stands on this ground (${standing[0].id}) — strike it first if you want it somewhere else.`,
    };
  }
  const have = Math.floor(holder.resources.supplies);
  if (have < STAGING_POST_PLANT_COST_SUPPLIES) {
    return {
      ok: false,
      error: `Can't plant the staging post.\n${ledgerShort(STAGING_POST_PLANT_COST_SUPPLIES, have)}`,
    };
  }
  holder.resources.supplies = have - STAGING_POST_PLANT_COST_SUPPLIES;
  const post: StagingPost = {
    id: nextPostId(posts, now),
    groundId: at.groundId,
    x: Math.max(-4000, Math.min(4000, at.x)),
    z: Math.max(-4000, Math.min(4000, at.z)),
    store: 0,
    plantedAt: now,
    waypointId: null,
  };
  // The waypoint: the standing book for this ground gains the mark.
  const book: WaypointBook = waypointBookFor(holder.waypoints, at.groundId);
  const added = addWaypoint(book, { x: post.x, z: post.z }, STAGING_POST_WAYPOINT_NAME);
  let markNote: string;
  if (added.ok) {
    post.waypointId = added.added.id;
    const books: WaypointState = { ...(holder.waypoints ?? {}) };
    books[at.groundId] = added.book;
    holder.waypoints = books;
    markNote = " Its waypoint is set — it stands on your radar, and a rally can muster on it.";
  } else {
    markNote =
      " Its waypoint could NOT be set — this ground's mark book is full (12). Free a mark and set one by hand; the post itself stands.";
  }
  posts[post.id] = post;
  holder.stagingPosts = posts;
  return {
    ok: true,
    post,
    note: `Staging post planted — ${STAGING_POST_PLANT_COST_SUPPLIES} supplies spent on the frame. Its store stands empty; haul supplies into it and your turrets in reach eat from it.${markNote}`,
  };
}

/**
 * STOCK THE POST — colony supplies move into the post's store.
 * Refusals speak the ledger: the ask against what the colony holds,
 * and the ask against the room the store has left.
 */
export function stockStagingPost(
  holder: StagingPostHolder,
  postId: string,
  amount: number,
): StagingPostResult {
  const posts = stagingPostStateOf(holder);
  const post = posts[postId];
  if (!post) return { ok: false, error: "No staging post by that name stands." };
  const want = Math.floor(amount);
  if (!Number.isFinite(want) || want <= 0) {
    return { ok: false, error: "Name a load of supplies to haul in — one or more." };
  }
  const have = Math.floor(holder.resources.supplies);
  if (have < want) {
    return { ok: false, error: `Can't haul ${want} to the post.\n${ledgerShort(want, have)}` };
  }
  const room = STAGING_POST_STORE_CAP - post.store;
  if (room < want) {
    return {
      ok: false,
      error: `The post's store can't take ${want} more.\nSTORE ${post.store} / ${STAGING_POST_STORE_CAP}\nROOM ${room}`,
    };
  }
  holder.resources.supplies = have - want;
  post.store += want;
  holder.stagingPosts = posts;
  return {
    ok: true,
    post,
    note: `Hauled ${want} supplies into the staging post — its store now holds ${post.store}. Turrets in reach eat from it.`,
  };
}

/**
 * STRIKE THE POST — the owner's dismantle, on the turret precedent:
 * what the thing holds comes back whole. The store remainder returns
 * to the colony's supplies to the unit; the makeshift frame (the
 * plant cost) is scrap and does not. The post's waypoint leaves the
 * book with it.
 */
export function strikeStagingPost(
  holder: StagingPostHolder,
  postId: string,
): StagingPostResult {
  const posts = stagingPostStateOf(holder);
  const post = posts[postId];
  if (!post) return { ok: false, error: "No staging post by that name stands." };
  const back = post.store;
  holder.resources.supplies = Math.floor(holder.resources.supplies) + back;
  if (post.waypointId) {
    const book = waypointBookFor(holder.waypoints, post.groundId);
    if (book.list.some((w) => w.id === post.waypointId)) {
      const books: WaypointState = { ...(holder.waypoints ?? {}) };
      books[post.groundId] = removeWaypoint(sanitizeWaypointBook(book), post.waypointId);
      holder.waypoints = books;
    }
  }
  delete posts[postId];
  holder.stagingPosts = posts;
  return {
    ok: true,
    note:
      back > 0
        ? `Staging post struck — its store came home with you: ${back} supplies back in the colony stores. The frame is scrap; the ${STAGING_POST_PLANT_COST_SUPPLIES} it cost stays spent.`
        : `Staging post struck — its store was empty, so nothing came back. The frame is scrap; the ${STAGING_POST_PLANT_COST_SUPPLIES} it cost stays spent.`,
  };
}
