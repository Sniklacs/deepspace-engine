// ============================================================================
// GROUND RADAR — the counting sense, on the ground (owner ruling, Oct 27
// 2026 07:02 EDT: "the ground is still lacking a radar").
//
// THE LAW this module serves: radar counts and contacts come ONLY from a
// radar tower standing on the player's OWN held ground. Satellites show
// presence, never headcount; the radar tower is the counting sense, and
// it is LOCAL — its eye is 5 miles (8,047 m, the ranges re-factor). No
// tower on held ground → no readout at all: the panel says so plainly
// instead of inventing contacts.
//
// THE HONEST SLICE (this wave): the readout is fed by the ground fight's
// REAL contact set (the Chorus patrol bodies the judge itself tracks) —
// ground-truth positions, distances and bearings from the hero. Nothing
// is sensed that is not on the field; nothing is sensed without the
// tower. The remainder — contacts beyond the one fight (neighbouring
// sections, marching columns on the ground) — rides in when ground
// contacts exist outside a single fight; the gate and the read shape
// here are the ones they will use.
// ============================================================================

import { bunkerDefenses, type Beachhead } from "../war/beachheads";
import { compassDeg } from "./ground-model";
import type { ChorusMember } from "./ground-fight";

/** The emplaced-kit kind that IS a radar tower. */
export const RADAR_TOWER_KIND = "radar-tower";

/** The Radar Tower's eye: 5 miles, in meters (ranges re-factor, Oct 27 2026). */
export const RADAR_EYE_M = 8047;

/** One tower-fed contact: ground truth, read from the hero's boots. */
export interface RadarContact {
  id: string;
  kind: string;
  /** Distance from the hero, meters. */
  distM: number;
  /** Compass bearing of the contact from the hero (0 N · 90 E · 180 S · 270 W). */
  bearingDeg: number;
  /** Bearing relative to the hero's facing: 0 = dead ahead, + = to the right. */
  relDeg: number;
}

/** Does the viewer hold a radar tower on this beachhead? A tower counts
 *  only on ground the viewer holds — the same held verdict the server
 *  computes for pack deployment (controller / garrison / conversion). */
export function radarTowerHeld(bh: Beachhead, viewerColonyId: string): boolean {
  for (const b of bh.bunkers) {
    const held =
      b.controller?.colonyId === viewerColonyId ||
      b.garrison?.owner?.colonyId === viewerColonyId ||
      b.conversion?.by?.colonyId === viewerColonyId;
    if (!held) continue;
    if (bunkerDefenses(b).some((k) => k.kind === RADAR_TOWER_KIND)) return true;
  }
  return false;
}

/** Contacts from the fight's real member set: the living only, inside
 *  the tower's eye, nearest first. Pure — the view feeds it the hero's
 *  pose and the fight the judge is actually running. */
export function radarContacts(
  hero: { x: number; z: number; yaw: number },
  members: readonly ChorusMember[],
  eyeM: number = RADAR_EYE_M,
): RadarContact[] {
  const out: RadarContact[] = [];
  for (const m of members) {
    if (m.state === "dead" || m.hp01 <= 0) continue;
    const dx = m.x - hero.x;
    const dz = m.z - hero.z;
    const distM = Math.hypot(dx, dz);
    if (distM > eyeM) continue;
    const bearingDeg = compassDeg(Math.atan2(dx, dz));
    let relDeg = bearingDeg - compassDeg(hero.yaw);
    relDeg = ((relDeg + 540) % 360) - 180;
    out.push({ id: m.id, kind: m.kind, distM, bearingDeg, relDeg });
  }
  out.sort((a, b) => a.distM - b.distM);
  return out;
}

/** The readout, whole: tower present + the contacts it sees. When the
 *  tower is absent the contacts are ALWAYS empty — the gate is here,
 *  in the one function the view calls, so no surface can leak a count
 *  the tower didn't earn. */
export function radarRead(
  bh: Beachhead,
  viewerColonyId: string,
  hero: { x: number; z: number; yaw: number },
  members: readonly ChorusMember[],
): { tower: boolean; contacts: RadarContact[] } {
  const tower = radarTowerHeld(bh, viewerColonyId);
  if (!tower) return { tower: false, contacts: [] };
  return { tower: true, contacts: radarContacts(hero, members) };
}
