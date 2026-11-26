// health-contract.test.ts — portal health endpoint pins (Oct 13 2026).
//
// The portal page polls every world's /api/health cross-origin. These
// source pins keep the contract from silently regressing: CORS on the
// health endpoint only, the accepting + war fields in the up payload,
// and no return of the stub war feed in StarMap (the war viz is fed by
// the polled health payload now — game/portal-health.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

describe("portal health contract (2026-10-13)", () => {
  const entry = readFileSync(join(SITE_ROOT, "vercel-entry.ts"), "utf-8");
  const healthBlock = entry.slice(entry.indexOf('pathname === "/api/health"'));

  test("health endpoint answers cross-origin (portal is deployment-agnostic)", () => {
    expect(healthBlock).toMatch(/Access-Control-Allow-Origin", "\*"/);
    expect(healthBlock).toMatch(/Access-Control-Allow-Methods", "GET, OPTIONS"/);
    expect(healthBlock).toMatch(/req\.method === "OPTIONS"/);
  });

  test("up payload carries the portal fields: accepting + war + reverb", () => {
    expect(healthBlock).toMatch(/accepting,/);
    expect(healthBlock).toMatch(/war: agg\.war/);
    expect(healthBlock).toMatch(/reverb: agg\.reverb/);
    expect(healthBlock).toMatch(/WORLD_ACCEPTING/);
  });

  test("relations feed rides the up payload (Hans, Nov 26 2026: wars + pacts on the server page)", () => {
    expect(healthBlock).toMatch(/relations: agg\.relations/);
  });

  test("PROBE LAW (Hans, Nov 26 2026): the up payload publishes NO player count", () => {
    // The account count may be computed for the accepting cap, but the
    // payload shorthand `playerCount,` must never ship — player totals
    // are probe information, never public.
    expect(healthBlock).not.toMatch(/^\s+playerCount,$/m);
    expect(healthBlock).toMatch(/accepting,/);
  });

  test("the portal hub answers health as itself — up, surface portal, no database (Nov 12 2026)", () => {
    // The branch must stand BEFORE the database_not_configured answer:
    // the hub owns no database and must never read "down" for lacking one.
    const portalBranch = healthBlock.indexOf("isPortalWorldId(worldId)");
    const noDbBranch = healthBlock.indexOf("database_not_configured");
    expect(portalBranch).toBeGreaterThan(-1);
    expect(noDbBranch).toBeGreaterThan(portalBranch);
    const portalBlock = healthBlock.slice(portalBranch, noDbBranch);
    expect(portalBlock).toMatch(/surface: "portal"/);
    expect(portalBlock).toMatch(/status: "up"/);
    expect(portalBlock).toMatch(/serverBuild: serverBuildSha\(\)/);
    // Worlds identify their surface too, so the two can never be confused.
    expect(healthBlock).toMatch(/surface: "world"/);
    // The identity comes from the named constant's module, not a literal.
    expect(entry).toMatch(/from "\.\/src\/game\/site-origin"/);
    expect(entry).toMatch(/isPortalWorldId/);
  });

  test("StarMap polls the portal monitor — the null war stub is retired", () => {
    const starMap = readFileSync(join(SITE_ROOT, "src", "components", "StarMap.tsx"), "utf-8");
    expect(starMap).not.toMatch(/fetchWarState/);
    expect(starMap).toMatch(/warStateFromPortal/);
    expect(starMap).toMatch(/nextPortalPollDelay/);
    expect(starMap).toMatch(/visibilitychange/);
  });
});
