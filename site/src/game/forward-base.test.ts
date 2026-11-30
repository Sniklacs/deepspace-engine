// FORWARD BASES (on-beachhead) — unit pins for game/forward-base.ts.
// Hans's laws under test: real footprints on the border, a real road
// (distance = time), the line always runs (hostile = slower, never
// closed), the depot pays for troops before they build, and nothing
// teleports — a delivery lands only after the ship has flown.
import { describe, expect, test } from "bun:test";
import {
  FORWARD_BASE_CONFIG,
  advanceForwardBaseSite,
  assignShip,
  effectiveRouteM,
  emptyStaged,
  enqueueBuild,
  launchSiteRun,
  placementRefusal,
  plantSite,
  quoteBuild,
  quotePlant,
  quoteSiteLaunch,
  routeDistanceM,
  setupShip,
  stagedCount,
  supplyClockFactor,
  type ForwardBaseSite,
} from "./forward-base";

const BH = "bh-1";
const T0 = 1_700_000_000_000;

function freshSites(): ForwardBaseSite[] {
  return [];
}

describe("placement — borders, footprints, the door's keep-out", () => {
  test("a spot on the shore border plants", () => {
    expect(placementRefusal(freshSites(), BH, 0.3, 0.03)).toBeNull();
  });
  test("a spot on the rear border plants", () => {
    expect(placementRefusal(freshSites(), BH, 0.85, 0.97)).toBeNull();
  });
  test("mid-field is refused: not the border", () => {
    expect(placementRefusal(freshSites(), BH, 0.5, 0.5)).toBe("not-border");
  });
  test("the command door's ground is refused", () => {
    // (0.5, ~0.89) is the rear-center door point (0m, 125m).
    expect(placementRefusal(freshSites(), BH, 0.5, 0.89)).toBe("command-door");
  });
  test("two bases cannot share one footprint", () => {
    const sites = freshSites();
    plantSite(sites, BH, 0.3, 0.03, T0);
    expect(placementRefusal(sites, BH, 0.31, 0.03)).toBe("too-close");
    expect(placementRefusal(sites, BH, 0.6, 0.03)).toBeNull();
  });
  test("out of bounds is refused", () => {
    expect(placementRefusal(freshSites(), BH, -0.1, 0.5)).toBe("bounds");
    expect(placementRefusal(freshSites(), BH, 0.5, 1.2)).toBe("bounds");
  });
});

describe("planting — the kit ledger", () => {
  test("quote shows kit, after, and the afford gate", () => {
    const q = quotePlant(1000);
    expect(q.kit).toBe(FORWARD_BASE_CONFIG.kitSupplies);
    expect(q.homeAfter).toBe(1000 - q.kit);
    expect(q.canAfford).toBe(true);
    expect(quotePlant(10).canAfford).toBe(false);
  });
  test("planted sites get sequence ids and start empty", () => {
    const sites = freshSites();
    const a = plantSite(sites, BH, 0.3, 0.03, T0);
    const b = plantSite(sites, BH, 0.7, 0.03, T0);
    expect(a.id).toBe("fbs-1");
    expect(b.id).toBe("fbs-2");
    expect(a.depot).toBe(0);
    expect(stagedCount(a)).toBe(0);
    expect(a.ship).toBeNull();
  });
});

describe("the road — distance is time; hostile is longer, never closed", () => {
  test("a far base has a longer road than a near one", () => {
    const near = { x: 0.56, y: 0.9 };
    const far = { x: 0.05, y: 0.03 };
    expect(routeDistanceM(far)).toBeGreaterThan(routeDistanceM(near));
    expect(routeDistanceM(near) >= FORWARD_BASE_CONFIG.minRouteM).toBe(true);
  });
  test("friendly clock is 1×, hostile stretches the road ×2.5", () => {
    expect(supplyClockFactor("world-a", "world-a")).toBe(1);
    expect(supplyClockFactor("world-b", "world-a")).toBe(FORWARD_BASE_CONFIG.hostileClockFactor);
    const site = { x: 0.3, y: 0.03 };
    expect(effectiveRouteM(site, 2.5)).toBe(Math.round(routeDistanceM(site) * 2.5));
    expect(effectiveRouteM(site, 2.5)).toBeGreaterThan(effectiveRouteM(site, 1));
  });
});

describe("the supply route — the poured machine, aimed at the base", () => {
  function baseWithShip() {
    const sites = freshSites();
    const site = plantSite(sites, BH, 0.5, 0.97, T0); // rear border, short road
    assignShip(site, "hauler", 1);
    return site;
  }
  test("assign gives the ship the real road for this base", () => {
    const site = baseWithShip();
    expect(site.ship).not.toBeNull();
    expect(site.ship!.distanceM).toBe(effectiveRouteM(site, 1));
    expect(site.ship!.supplyClass).toBe("hauler");
  });
  test("launch charges the run cost and refuses when home cannot pay", () => {
    const site = baseWithShip();
    setupShip(site, { loadAmount: 100 });
    const home = { supplies: 1000 };
    const q = quoteSiteLaunch(home.supplies, site)!;
    expect(q.loadAmount).toBe(100);
    expect(q.canAfford).toBe(true);
    expect(launchSiteRun(home, site)).toEqual({ ok: true });
    expect(home.supplies).toBe(1000 - q.runCost);
    const poor = { supplies: 50 };
    const site2 = baseWithShip();
    setupShip(site2, { loadAmount: 100 });
    expect(launchSiteRun(poor, site2).ok).toBe(false);
    expect(poor.supplies).toBe(50); // untouched on refusal
  });
  test("a delivery LANDS in the depot only after the ship has flown", () => {
    const site = baseWithShip();
    setupShip(site, { loadAmount: 100 });
    const home = { supplies: 1000 };
    launchSiteRun(home, site);
    // Half-way through the load phase: nothing delivered, nothing staged.
    const mid = advanceForwardBaseSite(site, home, T0 + 5_000, 1);
    expect(mid.delivered).toBe(0);
    expect(site.depot).toBe(0);
    // A full cycle later: cargo is in the depot, the ship is home, and
    // it must be RELOADED before it can run again (the machine's law).
    const done = advanceForwardBaseSite(site, home, T0 + 300_000, 1);
    expect(done.delivered).toBe(100);
    expect(site.depot).toBe(100);
    expect(site.deliveries).toBe(1);
    expect(site.ship!.phase).toBe("idle");
    expect(site.ship!.needsReload).toBe(true);
    expect(home.supplies).toBe(1000 - 12 - 100); // run cost + the load itself
  });
  test("recurring runs keep the line moving until stood down", () => {
    const site = baseWithShip();
    setupShip(site, { loadAmount: 50, tripMode: "recurring" });
    const home = { supplies: 5000 };
    launchSiteRun(home, site);
    advanceForwardBaseSite(site, home, T0 + 3_600_000, 1);
    expect(site.deliveries).toBeGreaterThan(1);
    expect(site.depot).toBeGreaterThan(99);
  });
});

describe("building troops at the base — the depot pays, the clock builds", () => {
  test("enqueue charges the depot up front and stages on the muster clock", () => {
    const sites = freshSites();
    const site = plantSite(sites, BH, 0.3, 0.03, T0);
    site.depot = 500;
    const q = quoteBuild(site, "bulwark", 3);
    expect(q.cost).toBe(12); // 3 troops × weight 1 × 4
    expect(q.durationMs).toBe(90_000); // 30 s per troop
    expect(enqueueBuild(site, "bulwark", 3, T0)).toEqual({ ok: true });
    expect(site.depot).toBe(488);
    const home = { supplies: 0 };
    const early = advanceForwardBaseSite(site, home, T0 + 89_000, 1);
    expect(early.troopsReady).toBe(0);
    const done = advanceForwardBaseSite(site, home, T0 + 90_000, 1);
    expect(done.troopsReady).toBe(3);
    expect(site.staged.bulwark).toBe(3);
  });
  test("a short depot refuses VISIBLY and charges nothing", () => {
    const sites = freshSites();
    const site = plantSite(sites, BH, 0.3, 0.03, T0);
    site.depot = 5;
    expect(enqueueBuild(site, "bulwark", 3, T0)).toEqual({ ok: false, error: "cannot-afford" });
    expect(site.depot).toBe(5);
    expect(site.buildQueue).toHaveLength(0);
  });
  test("the staging cap holds", () => {
    const sites = freshSites();
    const site = plantSite(sites, BH, 0.3, 0.03, T0);
    site.depot = 1_000_000;
    site.staged = { ...emptyStaged(), bulwark: FORWARD_BASE_CONFIG.stagingCap - 1 };
    expect(enqueueBuild(site, "bulwark", 2, T0)).toEqual({ ok: false, error: "cap" });
  });
  test("upkeep eats from the depot; empty means unfed, not negative", () => {
    const sites = freshSites();
    const site = plantSite(sites, BH, 0.3, 0.03, T0);
    site.staged = { ...emptyStaged(), bulwark: 100 };
    site.depot = 5;
    const home = { supplies: 0 };
    advanceForwardBaseSite(site, home, T0 + 3600_000, 1); // 1 hour: 100 × 0.1 = 10 due, only 5 there
    expect(site.depot).toBe(0);
    expect(site.unfed).toBe(true);
  });
});
