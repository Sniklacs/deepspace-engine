// ============================================================================
// GROUND RADAR — the counting sense, on the ground (owner ruling, Oct 27
// 2026 07:02 EDT: "the ground is still lacking a radar").
//
// THE LAW this module serves: radar COUNTS come ONLY from a radar tower
// standing on the player's OWN held ground. Satellites show presence,
// never headcount; the radar tower is the counting sense, and it is
// LOCAL — its eye is 5 miles (8,047 m, the ranges re-factor). No tower
// on held ground → the counting panel says so plainly instead of
// inventing contacts.
//
// THE FIGHT READ (owner ruling, Hans, Nov 26 2026 — his own first-fight
// defect report: "I click first fight, I don't see any reds appear on
// my radar"): the DISC is not the counting panel. Enemies in the fight
// you are standing in plot on the disc with or without a tower — the
// same sight doctrine the nameplates already serve: a foe inside
// SIGHT_RANGE_M, or ENGAGED (fired / hit within ENGAGED_WINDOW_S — a
// machine shooting at you has announced itself). The tower's gate keeps
// governing everything beyond that: unengaged scouting contacts, and
// the counting panel entire.
//
// THE HONEST SLICE (this wave): both reads are fed by the ground fight's
// REAL contact set (the Chorus patrol bodies the judge itself tracks) —
// ground-truth positions, distances and bearings from the hero. Nothing
// is sensed that is not on the field. The remainder — contacts beyond
// the one fight (neighbouring sections, marching columns on the ground)
// — rides in when ground contacts exist outside a single fight; the
// tower gate and the read shape here are the ones they will use.
// ============================================================================

import { bunkerDefenses, type Beachhead } from "../war/beachheads";
import { compassDeg } from "./ground-model";
import { SIGHT_RANGE_M } from "./ground-party";
import { ENGAGED_WINDOW_S } from "./ground-nameplates";
import type { ChorusMember } from "./ground-fight";

/** The emplaced-kit kind that IS a radar tower. */
export const RADAR_TOWER_KIND = "radar-tower";

/** The emplaced-kit kind that IS a Small Radar (Hans, Nov 26 2026 —
 *  the level-1 ear: Defense Systems 1, a bare sensor-core post). */
export const SMALL_RADAR_KIND = "small-radar";

/** The Radar Tower's eye: 5 miles, in meters (ranges re-factor, Oct 27 2026). */
export const RADAR_EYE_M = 8047;

/** The Small Radar's eye: HALF the tower's, in meters. PENCIL — the
 *  fraction is Hans's "~half" intent (Nov 26 2026), struck here as
 *  exactly 1/2 = 4,024 m (two and a half miles). The same number
 *  stands in the small radar's TURRETS spec rangeM (beachheads.ts) —
 *  one pencil, two places, like the tower's 8,047. */
export const SMALL_RADAR_EYE_M = Math.round(RADAR_EYE_M / 2);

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

/** The two radar grades a viewer can hold on this beachhead (Hans,
 *  Nov 26 2026): "big" — a Radar Tower stands on held ground, its full
 *  5-mile eye governs; "small" — only a Small Radar stands, its half
 *  eye governs. When BOTH stand, the big tower's reach governs. Held
 *  ground only — the same held verdict as radarTowerHeld. */
export type RadarGrade = "big" | "small";

export function radarGrade(bh: Beachhead, viewerColonyId: string): RadarGrade | null {
  let small = false;
  for (const b of bh.bunkers) {
    const held =
      b.controller?.colonyId === viewerColonyId ||
      b.garrison?.owner?.colonyId === viewerColonyId ||
      b.conversion?.by?.colonyId === viewerColonyId;
    if (!held) continue;
    for (const k of bunkerDefenses(b)) {
      if (k.kind === RADAR_TOWER_KIND) return "big";
      if (k.kind === SMALL_RADAR_KIND) small = true;
    }
  }
  return small ? "small" : null;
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

/** Is this member ENGAGED right now — fired or took a hit within the
 *  nameplate law's window (ground-nameplates.ts ENGAGED_WINDOW_S)? The
 *  one derivation, shared by plates and the disc: a machine shooting at
 *  you has announced itself. */
export function memberEngaged(m: ChorusMember): boolean {
  return m.sinceShot < ENGAGED_WINDOW_S || m.sinceHit < ENGAGED_WINDOW_S;
}

/** THE FIGHT READ (Hans, Nov 26 2026): the fight's living members the
 *  sight doctrine itself would show the hero — inside SIGHT_RANGE_M,
 *  or engaged at any range — read with no tower at all. This is what
 *  the disc plots for a towerless player standing in his first fight.
 *  A member beyond sight and unengaged stays dark: the tower's gate
 *  still governs unengaged scouting contacts exactly as before. */
export function radarFightContacts(
  hero: { x: number; z: number; yaw: number },
  members: readonly ChorusMember[],
): RadarContact[] {
  const byId = new Map(members.map((m) => [m.id, m] as const));
  return radarContacts(hero, members).filter((c) => {
    if (c.distM <= SIGHT_RANGE_M) return true;
    const m = byId.get(c.id);
    return m !== undefined && memberEngaged(m);
  });
}

/** The readout, whole: radar present + its grade + the contacts the
 *  disc may plot. With a radar held, the contacts are its counting
 *  read at ITS eye — the tower's full 5 miles, or the Small Radar's
 *  half eye when only the small post stands (both held → big governs).
 *  With no radar, the contacts are the FIGHT READ (sight / engagement
 *  only) — the disc plots them, but the counting PANEL stays the
 *  radar's alone: the view renders its list only when `tower` stands,
 *  so no surface shows a count no radar earned. (`tower` in the return
 *  keeps its name for the view's sake: it now means "a radar — either
 *  grade — stands on held ground"; `grade` says which.) */
export function radarRead(
  bh: Beachhead,
  viewerColonyId: string,
  hero: { x: number; z: number; yaw: number },
  members: readonly ChorusMember[],
): { tower: boolean; grade: RadarGrade | null; contacts: RadarContact[] } {
  const grade = radarGrade(bh, viewerColonyId);
  if (!grade) return { tower: false, grade: null, contacts: radarFightContacts(hero, members) };
  const eyeM = grade === "big" ? RADAR_EYE_M : SMALL_RADAR_EYE_M;
  return { tower: true, grade, contacts: radarContacts(hero, members, eyeM) };
}
