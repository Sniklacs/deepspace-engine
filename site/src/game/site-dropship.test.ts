// SITE DROPSHIP (Site Build Phase 4) — cohorts fly, conservation
// holds: what lifts is what lands, id for id; the gates speak
// NEED / HAVE / SHORT; the garrison holds the section; the Phase 1
// count-record migrates into real cohorts.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import { getZone } from "./zones";
import { beginSiteVisit, ensureSiteWorks } from "./site-works";
import {
  SITE_DROP_TRAVEL_MS,
  countsByType,
  dropTroopsToSite,
  recallTroopsFromSite,
  settleSiteGarrison,
  totalHeads,
} from "./site-dropship";
import { sectionHeldBy } from "./site-sections";
import type { GameState } from "./types";
import type { TroopCohort } from "./war/troops";

const T0 = Date.UTC(2026, 10, 7, 12, 0, 0);
const ZONE = getZone("shard-fields")!;

function cohort(id: string, type: TroopCohort["type"], count: number, extra: Partial<TroopCohort> = {}): TroopCohort {
  return { id, type, tier: 1, count, veterans: 0, musteredAt: T0, ...extra };
}

function stateWithTroops(): GameState {
  const s = newGame("TestCommander", "draconians", T0);
  s.troops = {
    home: {
      roster: {
        cohorts: [
          cohort("c-bulwark-1", "bulwark", 7, { xp: 40, tier: 2 }),
          cohort("c-bulwark-2", "bulwark", 5),
          cohort("c-reaver-1", "reaver", 4),
        ],
        committedWeight: 0,
        seq: 3,
      },
      musterQueue: [],
      hungerSince: null,
      lastUpkeepAt: T0,
      seq: 3,
    },
    bands: [],
    history: [],
  };
  beginSiteVisit(s, ZONE, null, T0);
  return s;
}
const allHeads = (s: GameState) => {
  const w = s.siteWorks![ZONE.id];
  return (
    totalHeads(s.troops!.home.roster.cohorts) +
    totalHeads(w.garrison.troops) +
    totalHeads(w.garrison.inbound?.cohorts ?? []) +
    totalHeads(w.garrison.outbound?.cohorts ?? [])
  );
};

describe("the drop — cohorts lift whole or split, never as bare numbers", () => {
  test("send 9 bulwark: the newest cohort flies whole, the veteran cohort splits and keeps its XP", () => {
    const s = stateWithTroops();
    const r = dropTroopsToSite(s, ZONE.id, { bulwark: 9 }, T0);
    expect(r.ok).toBe(true);
    const w = s.siteWorks![ZONE.id];
    const inbound = w.garrison.inbound!;
    expect(inbound.arrivesAt).toBe(T0 + SITE_DROP_TRAVEL_MS);
    expect(totalHeads(inbound.cohorts)).toBe(9);
    // Drawn newest-first: c-bulwark-2 (5) whole, then 4 of c-bulwark-1.
    expect(inbound.cohorts.some((c) => c.id === "c-bulwark-2")).toBe(true);
    const split = inbound.cohorts.find((c) => c.id.startsWith("c-bulwark-1~lift"));
    expect(split?.count).toBe(4);
    expect(split?.xp).toBe(40); // per-member XP rides the split
    expect(split?.tier).toBe(2);
    const home = countsByType(s.troops!.home.roster.cohorts);
    expect(home.bulwark).toBe(3);
    expect(allHeads(s)).toBe(16);
  });

  test("over-ask refuses in NEED / HAVE / SHORT words and nothing moves", () => {
    const s = stateWithTroops();
    const r = dropTroopsToSite(s, ZONE.id, { bulwark: 20 }, T0);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.includes("NEED 20")).toBe(true);
      expect(r.error.includes("HAVE 12")).toBe(true);
      expect(r.error.includes("SHORT 8")).toBe(true);
    }
    expect(s.siteWorks![ZONE.id].garrison.inbound).toBe(null);
    expect(allHeads(s)).toBe(16);
  });

  test("one lift at a time: a second order while one flies is refused", () => {
    const s = stateWithTroops();
    expect(dropTroopsToSite(s, ZONE.id, { reaver: 2 }, T0).ok).toBe(true);
    const r = dropTroopsToSite(s, ZONE.id, { reaver: 1 }, T0 + 1000);
    expect(r.ok).toBe(false);
    expect(allHeads(s)).toBe(16);
  });
});

describe("the landing — lazy, exact, on the settle", () => {
  test("not landed a breath early; landed whole at the clock; the garrison then HOLDS the section", () => {
    const s = stateWithTroops();
    expect(dropTroopsToSite(s, ZONE.id, { bulwark: 6, reaver: 4 }, T0).ok).toBe(true);
    const early = settleSiteGarrison(s, ZONE.id, T0 + SITE_DROP_TRAVEL_MS - 1);
    expect(early.landedAtSite).toBe(0);
    const landed = settleSiteGarrison(s, ZONE.id, T0 + SITE_DROP_TRAVEL_MS);
    expect(landed.landedAtSite).toBe(10);
    const w = s.siteWorks![ZONE.id];
    expect(w.garrison.inbound).toBe(null);
    expect(countsByType(w.garrison.troops).bulwark).toBe(6);
    expect(countsByType(w.garrison.troops).reaver).toBe(4);
    // The visit ends; the garrison alone still holds the ground.
    s.siteVisit = null;
    expect(sectionHeldBy(s, ZONE.id)).toBe(true);
    expect(allHeads(s)).toBe(16);
  });

  test("recall: the garrison lifts, lands home whole — the round trip conserves every head", () => {
    const s = stateWithTroops();
    expect(dropTroopsToSite(s, ZONE.id, { bulwark: 12 }, T0).ok).toBe(true);
    settleSiteGarrison(s, ZONE.id, T0 + SITE_DROP_TRAVEL_MS);
    expect(recallTroopsFromSite(s, ZONE.id, { bulwark: 12 }, T0 + SITE_DROP_TRAVEL_MS).ok).toBe(true);
    const mid = settleSiteGarrison(s, ZONE.id, T0 + 2 * SITE_DROP_TRAVEL_MS - 1);
    expect(mid.landedAtHome).toBe(0);
    const home = settleSiteGarrison(s, ZONE.id, T0 + 2 * SITE_DROP_TRAVEL_MS);
    expect(home.landedAtHome).toBe(12);
    expect(countsByType(s.troops!.home.roster.cohorts).bulwark).toBe(12);
    expect(totalHeads(s.siteWorks![ZONE.id].garrison.troops)).toBe(0);
    expect(allHeads(s)).toBe(16);
    // Cohort ids unique across the home roster after the round trip.
    const ids = s.troops!.home.roster.cohorts.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("wounded split in proportion and stay within their count", () => {
    const s = stateWithTroops();
    s.troops!.home.roster.cohorts = [cohort("c-warden-1", "warden", 10, { wounded: 4 })];
    expect(dropTroopsToSite(s, ZONE.id, { warden: 5 }, T0).ok).toBe(true);
    const lifted = s.siteWorks![ZONE.id].garrison.inbound!.cohorts[0];
    expect(lifted.count).toBe(5);
    expect(lifted.wounded).toBe(2);
    const staying = s.troops!.home.roster.cohorts[0];
    expect(staying.count).toBe(5);
    expect(staying.wounded).toBe(2);
  });
});

describe("the migration — a Phase 1 count-record becomes real cohorts", () => {
  test("record-shaped garrison converts on first touch, heads preserved", () => {
    const s = newGame("TestCommander", "draconians", T0);
    const works = ensureSiteWorks(s, ZONE.id, T0);
    // Forge the old shape.
    (works.garrison as unknown as { troops: Record<string, number> }).troops = { bulwark: 6, reaver: 2 };
    ensureSiteWorks(s, ZONE.id, T0); // the touch that migrates
    expect(Array.isArray(works.garrison.troops)).toBe(true);
    expect(countsByType(works.garrison.troops).bulwark).toBe(6);
    expect(countsByType(works.garrison.troops).reaver).toBe(2);
    expect(sectionHeldBy(s, ZONE.id)).toBe(true);
  });
});
