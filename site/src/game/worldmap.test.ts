// Tests for the world map data model (game/worldmap.ts) —
// design/abandoned-colonies-world-map.md.
// Run: bun test site/src/game/worldmap.test.ts
import { describe, expect, test } from "bun:test";
import {
  ABANDON_MS,
  SCOUT_DURATION_MS,
  abandonmentIn,
  colonyKey,
  colonyMarkerName,
  collectProbe,
  emptyWorldMap,
  isAbandoned,
  isHusk,
  isMockColonyId,
  lastActivityOf,
  launchProbe,
  learnColoniesFromCensus,
  lootAfterTake,
  lootTotal,
  probeReady,
  scoutReportFromCensus,
  EMPTY_LOOT,
  type ColonyLoot,
  type KnownColony,
} from "./worldmap";
import * as worldmapModule from "./worldmap";
import type { CensusColony, WorldCensus } from "./census";

const DAY = 24 * 3600_000;
const NOW = 1_700_000_000_000;

describe("abandonment", () => {
  test("not abandoned before 30 days", () => {
    expect(isAbandoned(NOW - 29 * DAY, NOW)).toBe(false);
  });
  test("abandoned at exactly 30 days", () => {
    expect(isAbandoned(NOW - 30 * DAY, NOW)).toBe(true);
  });
  test("abandoned after 30 days", () => {
    expect(isAbandoned(NOW - 45 * DAY, NOW)).toBe(true);
  });
  test("ABANDON_MS is 30 days", () => {
    expect(ABANDON_MS).toBe(30 * DAY);
  });
  test("abandonmentIn counts down", () => {
    expect(abandonmentIn(NOW - 29 * DAY, NOW)).toBe(1 * DAY);
  });
  test("abandonmentIn is 0 when already abandoned", () => {
    expect(abandonmentIn(NOW - 60 * DAY, NOW)).toBe(0);
  });
});

describe("lastActivityOf — the one activity clock (frozen lastActive fix, 2026-11-03)", () => {
  // Shape mirrors GameState's three stamps.
  const stateWith = (lastActive: number, lastTick: number, createdAt: number) => ({
    worldMap: { lastActive },
    lastTick,
    createdAt,
  });
  // The census crew's formula (raid-census census.ts) — the agreement pin
  // compares against it so the two readers can never drift apart.
  const censusFormula = (s: ReturnType<typeof stateWith>) =>
    Math.max(s.worldMap?.lastActive ?? 0, s.lastTick ?? 0, s.createdAt ?? 0);

  test("takes the freshest of the three stamps", () => {
    expect(lastActivityOf(stateWith(NOW - 90 * DAY, NOW - 2 * DAY, NOW - 90 * DAY))).toBe(NOW - 2 * DAY);
    expect(lastActivityOf(stateWith(NOW - 1 * DAY, NOW - 90 * DAY, NOW - 90 * DAY))).toBe(NOW - 1 * DAY);
    expect(lastActivityOf(stateWith(NOW - 90 * DAY, NOW - 90 * DAY, NOW - 3 * DAY))).toBe(NOW - 3 * DAY);
  });

  test("tolerates missing pieces", () => {
    expect(lastActivityOf({})).toBe(0);
    expect(lastActivityOf({ lastTick: NOW - DAY })).toBe(NOW - DAY);
    expect(lastActivityOf({ worldMap: undefined, lastTick: 0, createdAt: NOW })).toBe(NOW);
  });

  test("SAVE COMPAT: fresh play + ancient map stamp reads ACTIVE (no mass false-abandonment)", () => {
    // A live save as it exists today: map created 60d ago (lastActive
    // frozen there), owner played yesterday (lastTick fresh).
    const s = stateWith(NOW - 60 * DAY, NOW - 1 * DAY, NOW - 60 * DAY);
    // The old raw-field read — this is the defect, pinned so it stays visible:
    expect(isAbandoned(s.worldMap.lastActive, NOW)).toBe(true);
    // The shared-clock read every reader now uses:
    expect(isAbandoned(lastActivityOf(s), NOW)).toBe(false);
    expect(abandonmentIn(lastActivityOf(s), NOW)).toBe(29 * DAY);
  });

  test("SAVE COMPAT: genuinely idle 30+ days by real activity still reads abandoned", () => {
    const s = stateWith(NOW - 45 * DAY, NOW - 31 * DAY, NOW - 90 * DAY);
    expect(isAbandoned(lastActivityOf(s), NOW)).toBe(true);
    expect(abandonmentIn(lastActivityOf(s), NOW)).toBe(0);
  });

  test("mid-life save (created long ago, played yesterday) is active with a sane countdown", () => {
    const s = stateWith(NOW - 200 * DAY, NOW - 1 * DAY, NOW - 200 * DAY);
    expect(isAbandoned(lastActivityOf(s), NOW)).toBe(false);
    const cd = abandonmentIn(lastActivityOf(s), NOW);
    expect(cd).toBeGreaterThan(28 * DAY);
    // Baselined matcher form (this bun:test typing has no
    // toBeLessThanOrEqual — same fix the census crew struck).
    expect(cd <= ABANDON_MS).toBe(true);
  });

  test("census and worldmap agree on identical states", () => {
    const matrix = [
      stateWith(NOW, NOW, NOW),
      stateWith(NOW - 60 * DAY, NOW - 1 * DAY, NOW - 60 * DAY),
      stateWith(NOW - 45 * DAY, NOW - 31 * DAY, NOW - 90 * DAY),
      stateWith(NOW - 29 * DAY, NOW - 40 * DAY, NOW - 100 * DAY),
      stateWith(NOW - 10 * DAY, NOW - 10 * DAY, NOW - 10 * DAY),
      stateWith(NOW - 31 * DAY, NOW - 31 * DAY, NOW - 31 * DAY),
    ];
    for (const s of matrix) {
      expect(lastActivityOf(s)).toBe(censusFormula(s));
      expect(isAbandoned(lastActivityOf(s), NOW)).toBe(isAbandoned(censusFormula(s), NOW));
      expect(abandonmentIn(lastActivityOf(s), NOW)).toBe(abandonmentIn(censusFormula(s), NOW));
    }
  });
});

describe("colony keys and names", () => {
  test("colonyKey joins server and colony", () => {
    expect(colonyKey("ashtar-prime", "col-7")).toBe("ashtar-prime:col-7");
  });
  test("colonyMarkerName is possessive", () => {
    expect(colonyMarkerName("Hans")).toBe("Hans's Colony");
  });
});

describe("scout probes", () => {
  test("launch consumes one probe and creates an in-flight record", () => {
    const wm = emptyWorldMap(NOW);
    wm.probes = 2;
    const res = launchProbe(wm, "ashtar-prime", NOW);
    expect(res.ok).toBe(true);
    expect(res.probe!.targetServerId).toBe("ashtar-prime");
    expect(res.probe!.returnsAt).toBe(NOW + SCOUT_DURATION_MS);
    expect(res.probe!.status).toBe("inflight");
    expect(wm.probes).toBe(1);
    expect(wm.inflight).toHaveLength(1);
  });
  test("launch fails with no probes", () => {
    const wm = emptyWorldMap(NOW);
    const res = launchProbe(wm, "ashtar-prime", NOW);
    expect(res.ok).toBe(false);
    expect(res.error!.indexOf("No scout probes")).toBeGreaterThan(-1);
  });
  test("probe is not ready before its return time", () => {
    const wm = emptyWorldMap(NOW);
    wm.probes = 1;
    const { probe } = launchProbe(wm, "ashtar-prime", NOW);
    expect(probeReady(probe!, NOW + SCOUT_DURATION_MS - 1)).toBe(false);
  });
  test("probe is ready at its return time", () => {
    const wm = emptyWorldMap(NOW);
    wm.probes = 1;
    const { probe } = launchProbe(wm, "ashtar-prime", NOW);
    expect(probeReady(probe!, NOW + SCOUT_DURATION_MS)).toBe(true);
  });
  test("collect files the report and marks the probe returned", () => {
    const wm = emptyWorldMap(NOW);
    wm.probes = 1;
    const { probe } = launchProbe(wm, "ashtar-prime", NOW);
    const res = collectProbe(wm, probe!.id, NOW + SCOUT_DURATION_MS, fakeCensus("ashtar-prime"));
    expect(res.ok).toBe(true);
    expect(res.report!.serverId).toBe("ashtar-prime");
    expect(wm.reports["ashtar-prime"]).toBe(res.report);
    expect(probe!.status).toBe("returned");
  });
  test("collect fails while in flight", () => {
    const wm = emptyWorldMap(NOW);
    wm.probes = 1;
    const { probe } = launchProbe(wm, "ashtar-prime", NOW);
    const res = collectProbe(wm, probe!.id, NOW, fakeCensus("ashtar-prime"));
    expect(res.ok).toBe(false);
  });
  test("collect fails for unknown probe", () => {
    const wm = emptyWorldMap(NOW);
    const res = collectProbe(wm, "probe-999", NOW, fakeCensus("ashtar-prime"));
    expect(res.ok).toBe(false);
  });
  test("collect refuses an answer from the wrong world — probe stays aboard", () => {
    const wm = emptyWorldMap(NOW);
    wm.probes = 1;
    const { probe } = launchProbe(wm, "ashtar-prime", NOW);
    const res = collectProbe(wm, probe!.id, NOW + SCOUT_DURATION_MS, fakeCensus("grays-world"));
    expect(res.ok).toBe(false);
    expect(probe!.status).toBe("inflight");
    expect(wm.reports["ashtar-prime"]).toBeUndefined();
  });
});

/** A census answer fixture, shaped exactly like census.ts builds. */
function censusColony(gameId: string, over: Partial<CensusColony> = {}): CensusColony {
  return {
    gameId,
    colonyName: `Holder ${gameId}`,
    race: "draconians",
    status: "active",
    position: { lat: 10, lon: 20 },
    defenses: { turrets: [{ kind: "chaingun", count: 1 }], turretTotal: 1, bunkersHeld: 2, bunkerKit: [] },
    defenseLevel: 3,
    ...over,
  };
}
function fakeCensus(worldId: string, colonies: CensusColony[] = [], holderCount?: number): WorldCensus {
  return {
    worldId,
    takenAt: NOW,
    holderCount: holderCount ?? new Set(colonies.map((c) => c.colonyName)).size,
    colonies,
  };
}

describe("scout reports (real census — the mock is dead)", () => {
  test("the mock generator no longer exists", () => {
    expect((worldmapModule as any).generateScoutReport).toBeUndefined();
  });
  test("report counts the census answer exactly — nothing invented", () => {
    const census = fakeCensus("ashtar-prime", [
      censusColony("col-1"),
      censusColony("col-2", { status: "abandoned" }),
      censusColony("col-3"),
    ], 2);
    const r = scoutReportFromCensus(census, NOW, "probe-1");
    expect(r.serverId).toBe("ashtar-prime");
    expect(r.playerCount).toBe(2);
    expect(r.colonyCount).toBe(3);
    expect(r.abandonedCount).toBe(1);
    expect(r.receivedAt).toBe(NOW);
  });
  test("an empty world reports honest zeros", () => {
    const r = scoutReportFromCensus(fakeCensus("ashtar-prime", [], 0), NOW, "probe-1");
    expect(r.playerCount).toBe(0);
    expect(r.colonyCount).toBe(0);
    expect(r.abandonedCount).toBe(0);
  });
});

describe("discovery — real colonies into the map", () => {
  test("a probed colony lands in wm.known under its REAL gameId, targetable", () => {
    const wm = emptyWorldMap(NOW);
    wm.probes = 1;
    const { probe } = launchProbe(wm, "grays-world", NOW);
    const census = fakeCensus("grays-world", [censusColony("testwarlord6")]);
    const res = collectProbe(wm, probe!.id, NOW + SCOUT_DURATION_MS, census);
    expect(res.ok).toBe(true);
    const entry = wm.known["grays-world:testwarlord6"];
    expect(entry).toBeDefined();
    expect(entry.id).toBe("testwarlord6"); // the defender's real save id
    expect(entry.ownerName).toBe("Holder testwarlord6");
    expect(entry.defenses!.turretTotal).toBe(1);
    expect(res.discovered).toHaveLength(1);
  });
  test("a probe NEVER writes troop strength — approxTroops/reverb stay visit-only", () => {
    const wm = emptyWorldMap(NOW);
    const written = learnColoniesFromCensus(wm, fakeCensus("grays-world", [censusColony("col-1")]), NOW);
    expect(written[0].approxTroops).toBeUndefined();
    expect(written[0].reverb).toBeUndefined();
    expect(written[0].loot).toBeUndefined();
  });
  test("a probe DOES write the Defense Systems level — defenses are public, the level gates them (Wave 5 wiring)", () => {
    const wm = emptyWorldMap(NOW);
    const written = learnColoniesFromCensus(wm, fakeCensus("grays-world", [censusColony("col-1", { defenseLevel: 4 })]), NOW);
    expect(written[0].defenseLevel).toBe(4);
    // A census from an older build carries no level: the known entry
    // keeps its earlier read (or stays unknown) — never a fabrication.
    const stale = censusColony("col-1") as any;
    delete stale.defenseLevel;
    const rewritten = learnColoniesFromCensus(wm, fakeCensus("grays-world", [stale]), NOW);
    expect(rewritten[0].defenseLevel).toBe(4);
    const wm2 = emptyWorldMap(NOW);
    const fresh = learnColoniesFromCensus(wm2, fakeCensus("grays-world", [stale]), NOW);
    expect(fresh[0].defenseLevel).toBeUndefined();
  });
  test("re-probing refreshes probe intel but preserves visit intel", () => {
    const wm = emptyWorldMap(NOW);
    const key = "grays-world:col-1";
    const visited: KnownColony = {
      id: "col-1", serverId: "grays-world", ownerName: "Old Name", race: "grays",
      status: "active", lastScouted: NOW - 1000,
      approxTroops: 4200, reverb: 9000,
      loot: { ...EMPTY_LOOT, supplies: 700 },
    };
    wm.known[key] = visited;
    learnColoniesFromCensus(wm, fakeCensus("grays-world", [censusColony("col-1", { colonyName: "New Name" })]), NOW);
    const entry = wm.known[key];
    expect(entry.ownerName).toBe("New Name"); // refreshed
    expect(entry.lastScouted).toBe(NOW); // refreshed
    expect(entry.defenses).toBeDefined(); // refreshed
    expect(entry.approxTroops).toBe(4200); // visit intel preserved
    expect(entry.reverb).toBe(9000);
    expect(entry.loot!.supplies).toBe(700);
  });
  test("the seed's invented colonies for the probed world are swept; other worlds' entries are untouched", () => {
    const wm = emptyWorldMap(NOW);
    wm.known["grays-world:mock-active-0"] = {
      id: "mock-active-0", serverId: "grays-world", ownerName: "Invented", race: "draconians",
      status: "active", lastScouted: NOW - 1000, approxTroops: 25000,
    };
    wm.known["nephilim-world:mock-active-1"] = {
      id: "mock-active-1", serverId: "nephilim-world", ownerName: "Invented Elsewhere", race: "draconians",
      status: "active", lastScouted: NOW - 1000,
    };
    learnColoniesFromCensus(wm, fakeCensus("grays-world", [censusColony("col-1")]), NOW);
    expect(wm.known["grays-world:mock-active-0"]).toBeUndefined();
    expect(wm.known["nephilim-world:mock-active-1"]).toBeDefined();
    expect(isMockColonyId("mock-abandoned-2")).toBe(true);
    expect(isMockColonyId("testwarlord6")).toBe(false);
  });
  test("the prober never discovers their own colony as a target", () => {
    const wm = emptyWorldMap(NOW);
    wm.probes = 1;
    const { probe } = launchProbe(wm, "grays-world", NOW);
    const census = fakeCensus("grays-world", [censusColony("me-myself"), censusColony("col-2")]);
    const res = collectProbe(wm, probe!.id, NOW + SCOUT_DURATION_MS, census, "me-myself");
    expect(res.ok).toBe(true);
    expect(wm.known["grays-world:me-myself"]).toBeUndefined();
    expect(wm.known["grays-world:col-2"]).toBeDefined();
    // The report still counts the whole world truthfully.
    expect(res.report!.colonyCount).toBe(2);
  });
  test("a husk is not resurrected by a re-probe", () => {
    const wm = emptyWorldMap(NOW);
    wm.known["grays-world:col-1"] = {
      id: "col-1", serverId: "grays-world", ownerName: "Gone", race: "grays",
      status: "husk", lastScouted: NOW - 1000, loot: { ...EMPTY_LOOT },
    };
    learnColoniesFromCensus(wm, fakeCensus("grays-world", [censusColony("col-1", { status: "abandoned" })]), NOW);
    expect(wm.known["grays-world:col-1"].status).toBe("husk");
  });
  test("locally managed sub-colonies are left entirely alone", () => {
    const wm = emptyWorldMap(NOW);
    const sub: KnownColony = {
      id: "col-1", serverId: "grays-world", ownerName: "My Sub", race: "grays",
      status: "sub_colony", lastScouted: NOW - 1000,
      subClaim: null, subTroops: null,
    };
    wm.known["grays-world:col-1"] = sub;
    const written = learnColoniesFromCensus(wm, fakeCensus("grays-world", [censusColony("col-1")]), NOW);
    expect(written).toHaveLength(0);
    expect(wm.known["grays-world:col-1"]).toBe(sub);
  });
});

describe("loot math", () => {
  const loot: ColonyLoot = {
    ...EMPTY_LOOT,
    supplies: 1000,
    embers: 50,
    fuel: 20,
  };
  test("lootTotal sums everything", () => {
    expect(lootTotal(loot)).toBe(1070);
    expect(lootTotal(EMPTY_LOOT)).toBe(0);
  });
  test("lootAfterTake subtracts without going negative", () => {
    const rest = lootAfterTake(loot, { ...EMPTY_LOOT, supplies: 400, embers: 60 });
    expect(rest.supplies).toBe(600);
    expect(rest.embers).toBe(0); // clamped, not -10
    expect(rest.fuel).toBe(20); // untouched
  });
  test("isHusk when nothing remains and no mercenaries", () => {
    expect(isHusk(EMPTY_LOOT, null)).toBe(true);
    expect(isHusk(loot, null)).toBe(false);
  });
  test("not a husk while mercenaries remain", () => {
    const band = { id: "band-1", serverId: "s", sourceColony: "c", cohorts: [], createdAt: NOW };
    expect(isHusk(EMPTY_LOOT, band)).toBe(false);
  });
});

describe("emptyWorldMap", () => {
  test("initializes cleanly", () => {
    const wm = emptyWorldMap(NOW);
    expect(wm.lastActive).toBe(NOW);
    expect(wm.probes).toBe(0);
    expect(wm.inflight).toHaveLength(0);
    expect(wm.seq).toBe(1);
  });
});

describe("scout probe build", () => {
  test("SCOUT_PROBE_COST_SUPPLIES is 500", async () => {
    const { SCOUT_PROBE_COST_SUPPLIES } = await import("./worldmap");
    expect(SCOUT_PROBE_COST_SUPPLIES).toBe(500);
  });
  test("scoutTechResearched starts false", () => {
    const wm = emptyWorldMap(NOW);
    expect(wm.scoutTechResearched).toBe(false);
  });
});

describe("ships", () => {
  test("shipNeedsAlliance: only scout is solo-buildable", async () => {
    const { shipNeedsAlliance } = await import("./worldmap");
    expect(shipNeedsAlliance("scout")).toBe(false);
    expect(shipNeedsAlliance("frigate")).toBe(true);
    expect(shipNeedsAlliance("bulwark")).toBe(true);
    expect(shipNeedsAlliance("vanguard")).toBe(true);
    expect(shipNeedsAlliance("fatcat")).toBe(true);
    expect(shipNeedsAlliance("herald")).toBe(true);
  });
  test("shipName returns race variant", async () => {
    const { shipName } = await import("./worldmap");
    expect(shipName("draconians", "bulwark")).toBe("Ashen Bulwark");
    expect(shipName("unbound", "fatcat")).toBe("Cornucopia");
  });
});
