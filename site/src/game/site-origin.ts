// Site origin — the public origin THIS build is served from.
//
// One codebase ships every surface (portal, six worlds, the Draconians test
// world), and the share/search head (og:url, canonical, og:image) must name
// the surface's OWN origin — a Draconians link shared from the test build
// must not claim the portal's URL, and vice versa. The build already knows
// which world it is (WORLD_ID, baked by vite.config's __WORLD_ENV__ define
// and read at runtime from process.env on the server — the same dual
// resolution world-config.ts uses), so the origin is derived from it:
//
//   1. SITE_ORIGIN env wins when a deploy sets it explicitly.
//   2. Otherwise the worldId → origin map below (mirrors servers.ts).
//   3. Otherwise the portal origin — the hub is the safe default for a
//      build whose identity is unset (local dev, future surfaces).
//
// Nov 10 2026 — THE DOMAIN MOVE: the fleet lives on theunboundgame.com and
// its race subdomains now, so the fallback map names the DOMAIN addresses
// (the vercel.app hosts remain the same deployments underneath, just no
// longer the public truth). One deliberate exception remains: the
// Draconians TEST world (vercel.app is its only address — and it is the
// test surface key below). The PORTAL exception closed the same day:
// portal.theunboundgame.com was attached to the portal project Nov 10
// 2026 (API, verified true) and serves the hub, so PORTAL_ORIGIN names
// the domain too.
//
// The Draconians TEST world is also identified here so the root head can
// keep it out of search indexes (noindex) while production surfaces stay
// indexable — keyed on the test world's identity ONLY, never on
// DEBUG_WORLD (the production Watchers build also runs a debug-flagged
// world id, and noindexing production would be a self-inflicted wound).

/** The hub every surface links back to; also the fallback origin. */
export const PORTAL_ORIGIN = "https://portal.theunboundgame.com";

/**
 * THE PORTAL BUILD IDENTITY (Nov 12 2026 — the portal hub rebuild, owner's
 * "portal, all of it"). build-vercel.sh's `portal` case bakes WORLD_ID to
 * this value, and the portal Vercel project carries it as runtime env, so
 * the hub build KNOWS it is the hub — it is not a seventh world: it has no
 * race lock, founds no colonies, and its /api/health answers under this id
 * with `surface: "portal"`. The coordinator's post-pour grep target: this
 * literal must appear in the portal build (and a portal build's health
 * must answer worldId "portal", never a world's id).
 */
export const PORTAL_WORLD_ID = "portal";

/** Pure: true when a world id names the portal hub build. */
export function isPortalWorldId(worldId: string | undefined): boolean {
  return worldId === PORTAL_WORLD_ID;
}

/** worldId → the origin that world is served from (mirrors servers.ts). */
const WORLD_ORIGINS: Record<string, string> = {
  "watchers-beta": "https://theunboundgame.com",
  "draconians-world": "https://the-unbound-draconians.vercel.app",
  "grays-world": "https://grays.theunboundgame.com",
  "nephilim-world": "https://nephilim.theunboundgame.com",
  "anunnaki-world": "https://annunaki.theunboundgame.com",
  "ashtar-world": "https://ashtar.theunboundgame.com",
};

export interface SiteOriginEnvMap {
  SITE_ORIGIN?: string;
  WORLD_ID?: string;
}

function trimTrailingSlash(u: string): string {
  return u.replace(/\/+$/, "");
}

/** Pure factory — resolves the serving origin from an explicit env map. */
export function resolveSiteOrigin(e: SiteOriginEnvMap): string {
  if (e.SITE_ORIGIN) return trimTrailingSlash(e.SITE_ORIGIN);
  if (e.WORLD_ID && WORLD_ORIGINS[e.WORLD_ID]) return WORLD_ORIGINS[e.WORLD_ID];
  return PORTAL_ORIGIN;
}

/** Pure: true only for the Draconians test world (by id or by origin). */
export function resolveIsTestSurface(e: SiteOriginEnvMap): boolean {
  if (e.WORLD_ID === "draconians-world") return true;
  return resolveSiteOrigin(e) === WORLD_ORIGINS["draconians-world"];
}

/** Read env the same way world-config.ts does: process.env (server/SSR
 *  runtime) first, then the Vite-baked __WORLD_ENV__ literals (client). */
declare const __WORLD_ENV__: Record<string, string> | undefined;
function env(key: string): string | undefined {
  if (typeof process !== "undefined" && process.env?.[key] !== undefined) {
    return process.env[key];
  }
  if (typeof __WORLD_ENV__ !== "undefined" && __WORLD_ENV__[key] !== undefined) {
    return __WORLD_ENV__[key];
  }
  return undefined;
}

const BUILD_ENV: SiteOriginEnvMap = {
  SITE_ORIGIN: env("SITE_ORIGIN"),
  WORLD_ID: env("WORLD_ID"),
};

/** This build's public origin, e.g. "https://theunboundgame.com". */
export const SITE_ORIGIN: string = resolveSiteOrigin(BUILD_ENV);

/** True only on the portal hub build (WORLD_ID baked to PORTAL_WORLD_ID). */
export const IS_PORTAL_BUILD: boolean = isPortalWorldId(BUILD_ENV.WORLD_ID);

/** The public origin a world id is served from (undefined for the portal
 *  and unknown ids — the portal's own origin is PORTAL_ORIGIN). */
export function worldOrigin(worldId: string): string | undefined {
  return WORLD_ORIGINS[worldId];
}

/** The production Watchers world's origin — where the game's own truth
 *  lives (beta signups among it). The portal build posts its signups
 *  here; see game/beta-signup-target.ts. */
export const PRODUCTION_ORIGIN: string = WORLD_ORIGINS["watchers-beta"];

/** True only on the Draconians test build — drives the noindex head meta. */
export const IS_TEST_SURFACE: boolean = resolveIsTestSurface(BUILD_ENV);

/** Absolute URL of this surface's share card (see public/og-card.jpg). */
export const OG_IMAGE_URL = `${SITE_ORIGIN}/og-card.jpg`;
