// report-archive.test.ts — THE PROBE REPORT ARCHIVE's pins (owner,
// Nov 13 2026: reports are filed by planet and date, re-openable any
// time, and an archived copy NEVER changes — a later probe of the
// same world files a new report beside it, it does not rewrite it).
import { describe, expect, test } from "bun:test";
import {
  collectProbe,
  emptyWorldMap,
  ensureWorldMap,
  fileReportInArchive,
  launchProbe,
  SCOUT_DURATION_MS,
  type ScoutReport,
  type WorldMapState,
} from "./worldmap";
import {
  archivedReportById,
  archivedReports,
  archivedReportsByWorld,
} from "./report-archive";
import type { WorldCensus } from "./census";

const NOW = 1_700_000_000_000;

function census(worldId: string, over: Partial<WorldCensus> = {}): WorldCensus {
  return {
    worldId,
    takenAt: NOW,
    holderCount: 3,
    colonies: [],
    sites: [
      { zoneId: "ash-shoal", name: "Ash Shoal", tier: 1 },
      { zoneId: "cinder-farms", name: "Cinder Farms", tier: 2 },
    ],
    ...over,
  };
}

function probeAndCollect(wm: WorldMapState, worldId: string, at: number, over: Partial<WorldCensus> = {}): ScoutReport {
  wm.probes += 1;
  const { probe } = launchProbe(wm, worldId, at);
  const res = collectProbe(wm, probe!.id, at + SCOUT_DURATION_MS, census(worldId, over));
  if (!res.ok || !res.report) throw new Error(`collect failed: ${res.error}`);
  return res.report;
}

describe("filing at collect", () => {
  test("collect files an archived copy beside the live report", () => {
    const wm = emptyWorldMap(NOW);
    const report = probeAndCollect(wm, "grays-world", NOW);
    expect(wm.reportArchive).toHaveLength(1);
    const filed = wm.reportArchive![0];
    expect(filed.id).toBe(report.id);
    expect(filed.serverId).toBe("grays-world");
    expect(filed.receivedAt).toBe(report.receivedAt);
    expect(filed.sites).toEqual(report.sites);
    // A copy, not the live object — the archive must not ride the
    // live report's later fate.
    expect(filed).not.toBe(wm.reports["grays-world"]);
    expect(filed.sites).not.toBe(wm.reports["grays-world"].sites);
  });

  test("filing the same report id twice files it once", () => {
    const wm = emptyWorldMap(NOW);
    const report = probeAndCollect(wm, "grays-world", NOW);
    fileReportInArchive(wm, report);
    fileReportInArchive(wm, { ...report });
    expect(wm.reportArchive).toHaveLength(1);
  });

  test("a legacy save without the archive field ensures to an empty file", () => {
    const legacy = emptyWorldMap(NOW) as WorldMapState;
    delete legacy.reportArchive;
    const state: { worldMap?: WorldMapState } = { worldMap: legacy };
    const wm = ensureWorldMap(state, NOW);
    expect(wm.reportArchive).toEqual([]);
  });
});

describe("immutability", () => {
  test("re-probing a world files a NEW entry; the old one never changes", () => {
    const wm = emptyWorldMap(NOW);
    const first = probeAndCollect(wm, "grays-world", NOW, { holderCount: 3 });
    const snapshotAtFiling = JSON.parse(JSON.stringify(wm.reportArchive![0])) as ScoutReport;

    const later = NOW + 86_400_000;
    const second = probeAndCollect(wm, "grays-world", later, {
      holderCount: 9,
      sites: [{ zoneId: "new-field", name: "New Field", tier: 1 }],
    });

    // The live report is the latest word…
    expect(wm.reports["grays-world"].id).toBe(second.id);
    expect(wm.reports["grays-world"].playerCount).toBe(9);
    // …but the archive holds BOTH, and the first is untouched.
    expect(wm.reportArchive).toHaveLength(2);
    expect(wm.reportArchive![0]).toEqual(snapshotAtFiling);
    expect(wm.reportArchive![0].playerCount).toBe(3);
    expect(wm.reportArchive![1].id).toBe(second.id);
    expect(first.id).not.toBe(second.id);
  });

  test("mutating the live report afterwards never reaches the archived copy", () => {
    const wm = emptyWorldMap(NOW);
    probeAndCollect(wm, "grays-world", NOW);
    wm.reports["grays-world"].playerCount = 999;
    wm.reports["grays-world"].sites![0].name = "Vandalized";
    expect(wm.reportArchive![0].playerCount).toBe(3);
    expect(wm.reportArchive![0].sites![0].name).toBe("Ash Shoal");
  });
});

describe("the shelf's reads", () => {
  test("groups by planet, newest first inside and out", () => {
    const wm = emptyWorldMap(NOW);
    probeAndCollect(wm, "grays-world", NOW);
    probeAndCollect(wm, "ashtar-world", NOW + 10_000);
    probeAndCollect(wm, "grays-world", NOW + 20_000);

    const groups = archivedReportsByWorld(wm);
    expect(groups.map((g) => g.serverId)).toEqual(["grays-world", "ashtar-world"]);
    expect(groups[0].reports).toHaveLength(2);
    expect(groups[0].reports[0].receivedAt).toBeGreaterThan(groups[0].reports[1].receivedAt);
    expect(groups[0].latestAt).toBe(groups[0].reports[0].receivedAt);

    const all = archivedReports(wm);
    expect(all).toHaveLength(3);
    expect(all[0].receivedAt).toBe(NOW + 20_000 + SCOUT_DURATION_MS);
  });

  test("reads tolerate a missing archive (legacy save)", () => {
    const legacy = emptyWorldMap(NOW) as WorldMapState;
    delete legacy.reportArchive;
    expect(archivedReports(legacy)).toEqual([]);
    expect(archivedReportsByWorld(legacy)).toEqual([]);
    expect(archivedReports(undefined)).toEqual([]);
  });

  test("archivedReportById finds the filed copy and nothing else", () => {
    const wm = emptyWorldMap(NOW);
    const report = probeAndCollect(wm, "grays-world", NOW);
    expect(archivedReportById(wm, report.id)?.serverId).toBe("grays-world");
    expect(archivedReportById(wm, "report-nope")).toBeNull();
  });
});
