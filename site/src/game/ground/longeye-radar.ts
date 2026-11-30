// THE LONGEYE TOWER — extended presence radar (owner, Nov 12 2026 —
// the raid kit law).
//
// A planted Longeye is a watchtower: while it STANDS, its owner —
// and allies standing in its area — see presence-grade contacts out
// to the tower's coverage radius instead of only their personal HUD
// reach. The read is PRESENCE-GRADE by the standing radar law:
// presence yes, headcount never — a contact here carries a position
// class read (distance + bearing from the viewer) and NO kind, NO
// count, NO identity beyond the body's own id for the disc's dot.
// Enemies red, neutrals blue, aligned purple is the DISC's color law
// and rides the disc's own relation reads; this module feeds bodies,
// never verdicts about them.
//
// The tower wrecked → the coverage is gone. A tower still BUILDING
// gives nothing — it does not stand yet (the same silence every
// building turret keeps). The caller resolves which towers stand
// and whose they are (mine / aligned pass; neutral and enemy towers
// extend THEIR owners' eyes, never the viewer's).
//
// The Longeye's other standing job — siege paint for the Thunder in
// the assault judge (war/beachheads.ts siegePainted) — is untouched:
// this module is the GROUND radar seam only.

import { compassDeg } from "./ground-model";
import type { ChorusMember } from "./ground-fight";

/** The Longeye's radar coverage radius, meters. PENCIL — struck to
 *  the roster's own Longeye reach (war/beachheads TURRETS
 *  "longeye-post" rangeM 3,219 — the paint must hold at siege range,
 *  and the eye that paints is the eye that watches). The owner
 *  tunes this number; everything else follows it. */
export const LONGEYE_RADAR_COVERAGE_M = 3219;

/** One standing, friendly Longeye, in scene meters. */
export interface LongeyeTowerStand {
  id: string;
  x: number;
  z: number;
}

/** One presence-grade contact: a body is THERE — nothing about what
 *  it is. (The id is the fight body's own, so the disc can plot the
 *  dot and dedupe against the tower-gated read; it is never shown
 *  as a name.) */
export interface LongeyePresence {
  id: string;
  /** Distance from the VIEWER, meters. */
  distM: number;
  /** Compass bearing from the viewer. */
  bearingDeg: number;
  /** Bearing relative to the viewer's facing. */
  relDeg: number;
}

/** The towers whose coverage the viewer stands inside — his eyes
 *  for this read. A tower across the field extends nothing for a
 *  viewer outside its area. */
export function longeyeCoveringTowers(
  towers: readonly LongeyeTowerStand[],
  viewer: { x: number; z: number },
): LongeyeTowerStand[] {
  return towers.filter(
    (t) => Math.hypot(t.x - viewer.x, t.z - viewer.z) <= LONGEYE_RADAR_COVERAGE_M,
  );
}

/** Presence contacts under Longeye coverage: the living bodies
 *  inside any covering tower's radius, read from the viewer.
 *  Empty when no friendly tower covers the viewer — personal HUD
 *  reach only, exactly as before this law. */
export function longeyePresenceContacts(
  towers: readonly LongeyeTowerStand[],
  viewer: { x: number; z: number; yaw: number },
  members: readonly ChorusMember[],
): LongeyePresence[] {
  const covering = longeyeCoveringTowers(towers, viewer);
  if (covering.length === 0) return [];
  const out: LongeyePresence[] = [];
  const seen = new Set<string>();
  for (const m of members) {
    if (m.state === "dead" || m.hp01 <= 0) continue;
    if (seen.has(m.id)) continue;
    const covered = covering.some(
      (t) => Math.hypot(m.x - t.x, m.z - t.z) <= LONGEYE_RADAR_COVERAGE_M,
    );
    if (!covered) continue;
    seen.add(m.id);
    const dx = m.x - viewer.x;
    const dz = m.z - viewer.z;
    const bearingDeg = compassDeg(Math.atan2(dx, dz));
    let relDeg = bearingDeg - compassDeg(viewer.yaw);
    relDeg = ((relDeg + 540) % 360) - 180;
    out.push({ id: m.id, distM: Math.hypot(dx, dz), bearingDeg, relDeg });
  }
  out.sort((a, b) => a.distM - b.distM);
  return out;
}
