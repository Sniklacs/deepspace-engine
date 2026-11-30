// ============================================================================
// THE TARGET WHEEL — the fire chain on a designated mark (owner law,
// Hans, Nov 8 2026: "once I click on that target I should be able to
// fire — designator, or fire God's Eye, or fire Trebuchet — have that
// fucking spoke again when I click on it").
//
// THE SEAM this module is built against belongs to the radar crew
// (ground-fix2 @ 55bae4e): `RadarDesignation` in
// game/ground/ground-optics.ts — "the clicked entity... plus the
// bearing-weapons read taken at the same moment. THE TARGET SPOKE
// WHEEL hangs off this record." Their GroundView resolves a mark tap
// into that record (resolveMarkTap); the merged host watches the
// record and raises the wheel built HERE:
//
//   const rings = buildTargetWheelRings(designation, {
//     t, fireDesignator, fireSeat, seatHint, comms, presenceHint,
//     unresolvedHint,
//   });
//   openSpokeWheel({ subject: { cls: "target", id: designation.entityId },
//     title, rings });
//
// MERGED (merge train, Nov 8 2026): the shapes below are
// ground-optics' real SeatBearing / DesignateRefusal /
// RadarDesignation, imported — the branch-era mirrors are retired
// (the *Like names survive as aliases so every pin reads unchanged).
//
// The laws the resolution obeys:
//   · PRESENCE IS NOT A FIRING SOLUTION: a presence designation
//     (an unrevealed enemy hero) carries weapons EMPTY by their law;
//     here every fire spoke and the designator stand with the
//     presence hint — designated as a mark, never as a target.
//   · BUTTON LAW: a seat that cannot bear stands with its reason
//     (the host words it from the bearing's own refusal); a seat
//     absent from the rail stands with the unresolved hint.
//   · A seat that can bear but is still circling (readyNow false)
//     FIRES QUEUED — the same treatment designate() gives it; the
//     spoke is an action, and the optics line speaks the queue.
// ============================================================================

import { resolveSpokes, type SpokeResolution, type SpokeTranslate, type SpokeItem } from "./spokes";
import type { DesignateRefusal, RadarDesignation, SeatBearing } from "./ground/ground-optics";

/** MERGED (merge train, Nov 8 2026): the mirrors are retired — these
 *  names now alias ground-optics' REAL types, field-for-field the
 *  shapes this module was built against. */
export type DesignateRefusalLike = DesignateRefusal;
export type SeatBearingLike = SeatBearing;
export type RadarDesignationLike = RadarDesignation;

export interface TargetWheelHost {
  t: SpokeTranslate;
  /** The designator spoke: the squads take the mark (attack-my-target). */
  fireDesignator: () => void;
  /** A fire spoke: the seat's designate() on { memberId, x, z }. */
  fireSeat: (seatId: string) => void;
  /** The host's words for a seat that cannot bear (its refusal,
   *  named — range, feed, wreckage, in the player's own tongue). */
  seatHint: (bearing: SeatBearingLike) => string;
  /** The comms spoke's resolution — the host owns the channel truth
   *  (a Chorus body has no channel; a player avatar does). */
  comms: SpokeResolution;
  /** Said on every fire spoke of a presence designation. */
  presenceHint: string;
  /** Said on a spoke with no seat and no resolution. */
  unresolvedHint: string;
}

/** Fire verb → the optics seat kind that answers it. MERGE CATCH
 *  (merge train, Nov 8 2026): the branch-era values "thunder" /
 *  "thresher" never existed in the real kind union — a bearing's
 *  kind is a TurretKind, so Thunder's seat is "thunder-turret" and
 *  the Thresher (the Rocket Turret, owner's name) is "rocket-turret".
 *  Typed as OpticsSeatKind so a wrong value fails the typecheck
 *  instead of silently never matching a bearing. */
export const FIRE_VERB_SEAT_KIND: Record<string, import("./ground/ground-optics").OpticsSeatKind> = {
  "fire.gods-eye": "gods-eye",
  "fire.trebuchet": "trebuchet",
  "fire.thunder": "thunder-turret",
  "fire.thresher": "rocket-turret",
};

/** Is this designation a PRESENCE — a mark, never a firing solution? */
export function isPresenceDesignation(d: RadarDesignationLike): boolean {
  return d.presenceId !== null || d.entityKind === "presence";
}

/** Resolve a designation record into the target wheel's rings. */
export function buildTargetWheelRings(
  d: RadarDesignationLike,
  host: TargetWheelHost,
): SpokeItem[][] {
  const presence = isPresenceDesignation(d);
  return resolveSpokes("target", host.t, (verb) => {
    if (verb.id === "comms") return host.comms;
    if (presence) return { hint: host.presenceHint };
    if (verb.id === "fire.designator") {
      // No living member under the mark (a ground point, a corpse):
      // the designator has nothing to name — it stands and says so
      // through the unresolved hint like any honest spoke.
      return d.memberId !== null
        ? { action: host.fireDesignator }
        : { hint: host.unresolvedHint };
    }
    const kind = FIRE_VERB_SEAT_KIND[verb.id];
    if (kind) {
      const bearing = d.weapons.find((w) => w.kind === kind);
      if (!bearing) return { hint: host.unresolvedHint };
      if (!bearing.canBear) return { hint: host.seatHint(bearing) };
      return { action: () => host.fireSeat(bearing.seatId) };
    }
    return {};
  }, host.unresolvedHint);
}
