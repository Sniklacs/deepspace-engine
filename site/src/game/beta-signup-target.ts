// beta-signup-target.ts — where the landing's beta signup form posts.
//
// THE DATABASE DECISION (Nov 12 2026 portal rebuild): the portal hub owns
// NO database — no second store, no duplicated truth, no production
// credential spread onto another project. The beta list lives in the
// game's Postgres on PRODUCTION (owner read Nov 6 2026: signups are read
// from game Postgres, never by email), so:
//
//   · on any WORLD build, the form posts same-origin as it always has —
//     that world's own /api/beta-signup (unchanged behavior);
//   · on the PORTAL build, the form posts cross-origin to PRODUCTION's
//     /api/beta-signup. Production's endpoint answers the portal origin
//     under a strict allowlist (see beta-signup-route.ts:
//     BETA_SIGNUP_ALLOWED_ORIGINS) — the only origin ever allowed is
//     PORTAL_ORIGIN itself.
//
// This module is client-safe on purpose: the path constant is repeated
// here (NOT imported from beta-signup-route.ts, which is server-only —
// it imports the store) and beta-signup.test.ts pins the copies together.
// The panel also probes production's /api/health (CORS-open by design)
// on the portal build so a dead data path shows the honest
// "being reconnected" state instead of a form that cannot land.

import { PRODUCTION_ORIGIN } from "./site-origin";

/** Same literal as BETA_SIGNUP_PATH in beta-signup-route.ts (pinned). */
export const BETA_SIGNUP_PATH_CLIENT = "/api/beta-signup";

/** The URL the signup form POSTs to from this build. */
export function betaSignupTarget(isPortalBuild: boolean): string {
  return isPortalBuild ? `${PRODUCTION_ORIGIN}${BETA_SIGNUP_PATH_CLIENT}` : BETA_SIGNUP_PATH_CLIENT;
}

/** The health URL the portal build probes before offering the form —
 *  null on world builds (their form is same-origin; no probe). */
export function betaSignupProbeUrl(isPortalBuild: boolean): string | null {
  return isPortalBuild ? `${PRODUCTION_ORIGIN}/api/health` : null;
}
