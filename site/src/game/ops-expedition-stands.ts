// EXPEDITION STANDS (owner, Nov 26 2026 — Operations is the
// GRAPHIC command overview): every exploration/expedition out
// stands AT ITS SITE in the Operations tear — a team on its
// ground, watched live — not a line in a list. This module is
// the pure read the room paints: for each expedition out, where
// it stands (its zone), how far through its work it is, and how
// long until it comes home. The room groups the stands by zone
// and plants them at the site's figure.

import type { Expedition } from "./types";

export interface ExpeditionStand {
  id: string;
  zoneId: string;
  label: string;
  scientists: number;
  /** 0..1 of the expedition's duration elapsed — the stand's
   *  progress bar fill. */
  progress01: number;
  /** Milliseconds until the team is home (0 = due). */
  leftMs: number;
}

export function expeditionStands(expeditions: Expedition[], now: number): ExpeditionStand[] {
  return expeditions
    .filter((e) => e.status === "out")
    .map((e) => {
      const total = Math.max(1, e.durationMs);
      const elapsed = Math.max(0, now - e.startedAt);
      return {
        id: e.id,
        zoneId: e.zoneId,
        label: e.label,
        scientists: e.assignedScientists,
        progress01: Math.max(0, Math.min(1, elapsed / total)),
        leftMs: Math.max(0, e.startedAt + e.durationMs - now),
      };
    })
    .sort((a, b) => a.leftMs - b.leftMs);
}

/** The stands grouped at their sites — a zone can hold several
 *  teams; each stands on its own. */
export function standsByZone(stands: ExpeditionStand[]): Map<string, ExpeditionStand[]> {
  const byZone = new Map<string, ExpeditionStand[]>();
  for (const s of stands) {
    const list = byZone.get(s.zoneId);
    if (list) list.push(s);
    else byZone.set(s.zoneId, [s]);
  }
  return byZone;
}
