// =====================================================================
// THE RADAR MARK'S DOOR (owner defect, Nov 30 2026 — "I still can't
// click on anything through the radar"): a tap on a mark on the
// standing radar glass DESIGNATES it (GroundView's resolveMarkTap —
// the record, the mark read, the cockpit course). For the enemy
// kinds the designation itself raises the target wheel. For his OWN
// marks the record alone was the whole answer for too long — the
// framework comment promised "the spoke framework assigns each
// class its verb set when it lands", and it never landed: the tap
// changed an 11px caption and nothing else a player could use.
//
// This module is the landing, as a pure routing: given the mark the
// glass named, which of the ground's EXISTING doors opens for it —
// the same door, with the same target identity, that the ground
// itself offers in person. GroundView performs the side effects;
// the cockpit dash does NOT route through here (its glass keeps the
// designation + course law — a seated commander's tap designates,
// it does not pop cards over his fire controls).
//
// Kinds that return null keep the designation as their whole
// answer, honestly:
//   · contact / presence — the designation raises the target wheel
//     (resolveMarkTap's own branches).
//   · waypoint — the tap seats it active (its own branch).
//   · bunker — no bunker door stands in the ground surface (its
//     card lives on the wide view); the designation + mark read +
//     course are its answer here.
//   · a site turret (a bunker's gun, not a `gp-` fielded pack
//     turret) — the in-person turret door itself only qualifies
//     `gp-` boxes; site guns keep the designation.
// =====================================================================

export type RadarMarkDoor =
  /** His squad's spoke wheel — the wheel the ground's own squad
   *  markers open (GroundSquadMarkers onTap → openSquadWheel). */
  | { door: "squad-wheel"; squadN: number }
  /** The machine's radial wheel — the wheel the in-person WORK
   *  door opens where she stands (openVehWheel). */
  | { door: "vehicle-wheel"; vehicle: "buggy" | "ship" }
  /** THE turret card — the card the in-person prompt opens
   *  (setGroundTurretId), keyed by the FIELDED record's id: the
   *  disc's turret marks carry scene box ids, `gp-<fieldedId>`. */
  | { door: "turret-card"; fieldedId: string }
  /** The forward base's own door (onForwardBaseDoor) — the door
   *  the proximity prompt fires, keyed by the site's id. */
  | { door: "forward-base"; siteId: string }
  /** The command door's verb is the way home itself: light the
   *  guide to it (tapDiscForGuide), the disc's own standing tap. */
  | { door: "guide" };

export function radarMarkDoor(mark: { kind: string; id: string }): RadarMarkDoor | null {
  switch (mark.kind) {
    case "squad": {
      // Disc squad marks are `squad-<n>` (the disc tick builds
      // them from the party's squads).
      const n = /^squad-(\d+)$/.exec(mark.id)?.[1];
      return n !== undefined ? { door: "squad-wheel", squadN: Number(n) } : null;
    }
    case "avatar": {
      // Disc avatar marks are `avatar-<squadN>-<memberIndex>`: an
      // avatar IS a squad member standing individually — his
      // squad's wheel is the ground's answer for him.
      const n = /^avatar-(\d+)-\d+$/.exec(mark.id)?.[1];
      return n !== undefined ? { door: "squad-wheel", squadN: Number(n) } : null;
    }
    case "buggy":
    case "ship":
      // Disc vehicle marks carry the machine's own id as both
      // kind and id ("buggy" / "ship").
      return { door: "vehicle-wheel", vehicle: mark.kind };
    case "turret":
      // Only fielded pack turrets carry a card; their scene box
      // ids are `gp-<fieldedId>` (the scene builds them so). A
      // site gun (a bunker's turret box) has no card in this
      // surface — designation only, like its in-person law.
      return mark.id.startsWith("gp-") && mark.id.length > 3
        ? { door: "turret-card", fieldedId: mark.id.slice(3) }
        : null;
    case "base":
      return { door: "forward-base", siteId: mark.id };
    case "door":
      return { door: "guide" };
    default:
      return null;
  }
}
