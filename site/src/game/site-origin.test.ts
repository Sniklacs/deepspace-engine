// site-origin.test.ts — the share head must name the surface's OWN origin.
//
// Born with the SEO/share-card fix (2026-10-15): before this, no og:url or
// canonical existed at all. These tests pin the derivation so a future
// surface can never silently inherit another surface's URL — and so the
// noindex that keeps the Draconians TEST world out of search results can
// never leak onto a production build (the production Watchers world also
// runs a debug-flagged world id; keying noindex on anything but the test
// world's identity would noindex the real game).
import { describe, expect, test } from "bun:test";
import {
  PORTAL_ORIGIN,
  PORTAL_WORLD_ID,
  PRODUCTION_ORIGIN,
  isPortalWorldId,
  resolveIsTestSurface,
  resolveSiteOrigin,
  worldOrigin,
} from "./site-origin";

describe("resolveSiteOrigin", () => {
  test("draconians build resolves to the test world's own origin", () => {
    expect(resolveSiteOrigin({ WORLD_ID: "draconians-world" })).toBe(
      "https://the-unbound-draconians.vercel.app",
    );
  });

  test("watchers build resolves to the production Watchers origin", () => {
    expect(resolveSiteOrigin({ WORLD_ID: "watchers-beta" })).toBe("https://theunboundgame.com");
  });

  test("every race world resolves to its own origin", () => {
    expect(resolveSiteOrigin({ WORLD_ID: "grays-world" })).toBe("https://grays.theunboundgame.com");
    expect(resolveSiteOrigin({ WORLD_ID: "nephilim-world" })).toBe("https://nephilim.theunboundgame.com");
    expect(resolveSiteOrigin({ WORLD_ID: "anunnaki-world" })).toBe("https://annunaki.theunboundgame.com");
    expect(resolveSiteOrigin({ WORLD_ID: "ashtar-world" })).toBe("https://ashtar.theunboundgame.com");
  });

  test("an explicit SITE_ORIGIN wins over the world map", () => {
    expect(resolveSiteOrigin({ SITE_ORIGIN: "https://example.com", WORLD_ID: "draconians-world" })).toBe(
      "https://example.com",
    );
  });

  test("a trailing slash on SITE_ORIGIN is trimmed", () => {
    expect(resolveSiteOrigin({ SITE_ORIGIN: "https://example.com/" })).toBe("https://example.com");
  });

  test("unset or unknown identity falls back to the portal origin", () => {
    expect(resolveSiteOrigin({})).toBe(PORTAL_ORIGIN);
    expect(resolveSiteOrigin({ WORLD_ID: "some-future-world" })).toBe(PORTAL_ORIGIN);
  });
});

describe("resolveIsTestSurface", () => {
  test("the draconians test world is the test surface", () => {
    expect(resolveIsTestSurface({ WORLD_ID: "draconians-world" })).toBe(true);
  });

  test("production surfaces are NOT test surfaces", () => {
    expect(resolveIsTestSurface({ WORLD_ID: "watchers-beta" })).toBe(false);
    expect(resolveIsTestSurface({ WORLD_ID: "grays-world" })).toBe(false);
    expect(resolveIsTestSurface({})).toBe(false);
  });

  test("an explicit test origin also marks the test surface", () => {
    expect(resolveIsTestSurface({ SITE_ORIGIN: "https://the-unbound-draconians.vercel.app" })).toBe(true);
    expect(resolveIsTestSurface({ SITE_ORIGIN: "https://theunboundgame.com" })).toBe(false);
  });
});

describe("portal hub identity (Nov 12 2026 rebuild)", () => {
  test("the portal world id is the named constant, not a world", () => {
    expect(PORTAL_WORLD_ID).toBe("portal");
    expect(isPortalWorldId("portal")).toBe(true);
    expect(isPortalWorldId("watchers-beta")).toBe(false);
    expect(isPortalWorldId("draconians-world")).toBe(false);
    expect(isPortalWorldId(undefined)).toBe(false);
  });

  test("a portal build resolves its origin to the portal origin", () => {
    expect(resolveSiteOrigin({ WORLD_ID: PORTAL_WORLD_ID })).toBe(PORTAL_ORIGIN);
  });

  test("the portal is NOT a test surface (it stays indexable)", () => {
    expect(resolveIsTestSurface({ WORLD_ID: PORTAL_WORLD_ID })).toBe(false);
  });

  test("worldOrigin names each world's own origin, the portal has none", () => {
    expect(worldOrigin("watchers-beta")).toBe("https://theunboundgame.com");
    expect(worldOrigin("draconians-world")).toBe("https://the-unbound-draconians.vercel.app");
    expect(worldOrigin(PORTAL_WORLD_ID)).toBeUndefined();
  });

  test("production origin is the Watchers world's own origin", () => {
    expect(PRODUCTION_ORIGIN).toBe("https://theunboundgame.com");
  });
});
