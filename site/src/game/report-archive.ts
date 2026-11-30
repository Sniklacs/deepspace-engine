// report-archive.ts — THE PROBE REPORT ARCHIVE's readers (owner,
// Nov 13 2026). Reports are FILED by worldmap.fileReportInArchive at
// collect time (the one choke point); this module is the shelf's
// pure read side: every archived report, grouped by planet, newest
// first. No I/O, no Date.now() inside — the shelf renders what these
// functions return, and the stored file is never mutated by a read
// (sorts run on copies, so a re-opened report is byte-for-byte the
// report that was collected).

import type { ScoutReport, WorldMapState } from "./worldmap";

/** Every archived report, newest filed first. */
export function archivedReports(wm: WorldMapState | undefined | null): ScoutReport[] {
  const file = wm?.reportArchive ?? [];
  return [...file].sort((a, b) => b.receivedAt - a.receivedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** One planet's drawer in the archive shelf. */
export interface ArchivedWorldGroup {
  serverId: string;
  /** This world's archived reports, newest first. */
  reports: ScoutReport[];
  /** The group's freshest filing (its first report's receivedAt). */
  latestAt: number;
}

/**
 * The shelf's shape: one group per probed world, each group's
 * reports newest first, groups ordered by their freshest report
 * (the world you probed most recently stands first), ties broken by
 * server id so the shelf never reshuffles between renders.
 */
export function archivedReportsByWorld(wm: WorldMapState | undefined | null): ArchivedWorldGroup[] {
  const byWorld = new Map<string, ScoutReport[]>();
  for (const r of archivedReports(wm)) {
    const list = byWorld.get(r.serverId);
    if (list) list.push(r);
    else byWorld.set(r.serverId, [r]);
  }
  return [...byWorld.entries()]
    .map(([serverId, reports]) => ({ serverId, reports, latestAt: reports[0]?.receivedAt ?? 0 }))
    .sort((a, b) => b.latestAt - a.latestAt || (a.serverId < b.serverId ? -1 : a.serverId > b.serverId ? 1 : 0));
}

/** One archived report by its id (`report-<probeId>`), or null. */
export function archivedReportById(
  wm: WorldMapState | undefined | null,
  reportId: string,
): ScoutReport | null {
  return (wm?.reportArchive ?? []).find((r) => r.id === reportId) ?? null;
}
