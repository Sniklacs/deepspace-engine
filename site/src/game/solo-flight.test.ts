// SOLO FLIGHT — pins for the personal crossing (owner, Nov 13 2026):
// the probe is the road in, the return is probe-free, the crossing
// is the rally's ruled 2:00, the carriage is the rally's, and the
// home waypoint is synthetic — it never touches a waypoint book.
import { describe, expect, test as it } from "bun:test";
import { blankColony } from "./engine";
import { ensureWorldMap, scoutReportFromCensus } from "./worldmap";
import { recordStand } from "./presence";
import { censusSites, buildWorldCensus, censusIsClean, isWorldCensus } from "./census";
import {
  beginSoloFlight,
  settleSoloFlight,
  soloFlightLeg,
  soloFlightOf,
  homeWaypointRead,
  homeColonyPoint,
  chartedSiteReads,
  chartedSitesOf,
  soloArrivalGroundId,
  RALLY_CROSS_WORLD_TRANSIT_MS,
} from "./solo-flight";
import type { GameState } from "./types";

const T0 = 1_700_000_000_000;
const FOREIGN = "grays-world";

function stateWithReport(): GameState {
  const st = blankColony(T0);
  st.playerName = "Test Colony";
  st.race = "watchers";
  const wm = ensureWorldMap(st, T0);
  const t1 = censusSites().find((s) => s.tier === 1)!;
  wm.reports[FOREIGN] = {
    id: "report-p1",
    serverId: FOREIGN,
    playerCount: 3,
    colonyCount: 4,
    abandonedCount: 1,
    receivedAt: T0,
    sites: [t1, ...censusSites().filter((s) => s.tier === 3).slice(0, 1)],
  };
  st.vehicleMachines = {
    ship: { groundId: "bh-home", x: 10, z: 5, heading: 0, mode: "parked", hull01: 1 },
    buggy: { groundId: "bh-home", x: 1, z: 2, heading: 0 },
  } as GameState["vehicleMachines"];
  recordStand(st, { groundId: "bh-home", groundLabel: "Test Colony", x: 0, z: 0, yaw: 0 }, T0);
  return st;
}

describe("the outward leg — the probe is the road in", () => {
  it("refuses a world no probe has charted", () => {
    const st = stateWithReport();
    delete st.worldMap!.reports[FOREIGN];
    const res = beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN }, T0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("No probe has charted");
    expect(soloFlightOf(st)).toBeNull();
  });

  it("refuses when his ship doesn't stand on the departure ground", () => {
    const st = stateWithReport();
    (st.vehicleMachines as { ship: { groundId: string } }).ship.groundId = "site:elsewhere";
    const res = beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN }, T0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("ship doesn't stand");
  });

  it("refuses a down ship", () => {
    const st = stateWithReport();
    (st.vehicleMachines as { ship: { mode: string } }).ship.mode = "down";
    const res = beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN }, T0);
    expect(res.ok).toBe(false);
  });

  it("departs on the ruled crossing: 60 out + 60 in, nobody lands early", () => {
    const st = stateWithReport();
    const res = beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN }, T0);
    expect(res.ok).toBe(true);
    const rec = soloFlightOf(st)!;
    expect(rec.arrivesAt - rec.departsAt).toBe(RALLY_CROSS_WORLD_TRANSIT_MS);
    expect(RALLY_CROSS_WORLD_TRANSIT_MS).toBe(120_000);
    expect(soloFlightLeg(rec, T0 + 30_000).leg).toBe("out");
    expect(soloFlightLeg(rec, T0 + 90_000).leg).toBe("in");
    // Not due: the settle leaves everything exactly where it stood.
    expect(settleSoloFlight(st, T0 + 119_999)).toBe(false);
    expect(st.presence?.stand?.groundId).toBe("bh-home");
    expect(soloFlightOf(st)).not.toBeNull();
  });

  it("a second departure mid-crossing is refused", () => {
    const st = stateWithReport();
    beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN }, T0);
    const res = beginSoloFlight(st, { kind: "home" }, T0 + 10_000);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("mid-crossing");
  });
});

describe("the landing — he stands on the far world, his machines beside him", () => {
  it("writes the arrival stand and carries the parked machines", () => {
    const st = stateWithReport();
    beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN }, T0);
    expect(settleSoloFlight(st, T0 + 120_000)).toBe(true);
    expect(soloFlightOf(st)).toBeNull();
    const stand = st.presence?.stand;
    expect(stand?.groundId).toBe(soloArrivalGroundId(FOREIGN));
    expect(stand?.groundLabel).toContain("arrival section");
    const vm = st.vehicleMachines as { ship: { groundId: string; x: number }; buggy: { groundId: string; x: number } };
    expect(vm.ship.groundId).toBe(soloArrivalGroundId(FOREIGN));
    expect(vm.ship.x).toBe(14); // the rally carriage offset
    expect(vm.buggy.groundId).toBe(soloArrivalGroundId(FOREIGN));
    expect(vm.buggy.x).toBe(-6);
  });

  it("a machine parked on another ground does NOT cross", () => {
    const st = stateWithReport();
    (st.vehicleMachines as { buggy: { groundId: string } }).buggy.groundId = "site:elsewhere";
    beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN }, T0);
    settleSoloFlight(st, T0 + 120_000);
    const vm = st.vehicleMachines as { buggy: { groundId: string } };
    expect(vm.buggy.groundId).toBe("site:elsewhere");
  });
});

describe("the return — probe-free, unconditional (owner correction)", () => {
  it("flies home from a foreign ground with NO report anywhere", () => {
    const st = stateWithReport();
    beginSoloFlight(st, { kind: "out", toWorldId: FOREIGN }, T0);
    settleSoloFlight(st, T0 + 120_000);
    delete st.worldMap!.reports[FOREIGN]; // the return never consults a probe
    const res = beginSoloFlight(st, { kind: "home" }, T0 + 200_000);
    expect(res.ok).toBe(true);
    expect(settleSoloFlight(st, T0 + 320_000)).toBe(true);
    expect(st.presence?.stand?.groundId).toBe("bh-home");
    const vm = st.vehicleMachines as { ship: { groundId: string } };
    expect(vm.ship.groundId).toBe("bh-home");
  });

  it("refuses at home — there is no flight home to take", () => {
    const st = stateWithReport();
    const res = beginSoloFlight(st, { kind: "home" }, T0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("home world already");
  });

  it("refuses off a same-world ground — leave by its door first (no death-dodge)", () => {
    const st = stateWithReport();
    recordStand(st, { groundId: "site:some-zone", groundLabel: "Some Site", x: 0, z: 0, yaw: 0 }, T0);
    const res = beginSoloFlight(st, { kind: "home" }, T0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("leave by its door first");
  });
});

describe("the permanent home waypoint — synthetic, never stored, never capped", () => {
  it("reads here at home, abroad on a foreign ground", () => {
    const st = stateWithReport();
    expect(homeWaypointRead(st, "bh-home").here).toBe(true);
    expect(homeWaypointRead(st, soloArrivalGroundId(FOREIGN)).abroad).toBe(true);
    expect(homeWaypointRead(st, "site:x").abroad).toBe(false);
  });

  it("never writes a waypoint book — a full book stays exactly as it was", () => {
    const st = stateWithReport();
    const full = {
      list: Array.from({ length: 12 }, (_, i) => ({ id: `wp-${i + 1}`, name: `WP-${i + 1}`, x: i, z: i })),
      activeId: null,
      next: 13,
    };
    st.waypoints = { "bh-home": full };
    homeWaypointRead(st, soloArrivalGroundId(FOREIGN));
    homeColonyPoint(st);
    expect(st.waypoints["bh-home"].list).toHaveLength(12);
    expect(st.waypoints["bh-home"].list.some((w) => w.id === "home")).toBe(false);
  });
});

describe("the charted sites — the probe's cargo, read at the arrival section", () => {
  it("reads name, tier, bearing and distance — Tier 1 first", () => {
    const st = stateWithReport();
    const reads = chartedSiteReads(st, FOREIGN);
    expect(reads.length).toBe(2);
    expect(reads[0].tier).toBe(1);
    for (const r of reads) {
      expect(r.distM >= 0).toBe(true);
      expect(r.bearingDeg >= 0).toBe(true);
      expect(r.bearingDeg).toBeLessThan(360);
      expect(r.name.length).toBeGreaterThan(0);
    }
  });

  it("an unprobed world charts no sites", () => {
    const st = stateWithReport();
    expect(chartedSitesOf(st, "nephilim-world")).toEqual([]);
    expect(chartedSiteReads(st, "nephilim-world")).toEqual([]);
  });
});

describe("the census — a world answers with its sites", () => {
  it("buildWorldCensus carries tiered sites, clean and well-shaped", () => {
    const census = buildWorldCensus([], FOREIGN, T0);
    expect(census.sites && census.sites.length).toBeGreaterThan(0);
    expect(census.sites!.some((s) => s.tier === 1)).toBe(true);
    expect(censusIsClean(census)).toBe(true);
    expect(isWorldCensus(census)).toBe(true);
    // An older world's answer (no sites field) still reads as a census.
    const { sites: _drop, ...legacy } = census;
    expect(isWorldCensus(legacy)).toBe(true);
  });

  it("the report files the census's sites whole", () => {
    const census = buildWorldCensus([], FOREIGN, T0);
    const report = scoutReportFromCensus(census, T0, "p1");
    expect(report.sites).toEqual(census.sites);
  });
});
