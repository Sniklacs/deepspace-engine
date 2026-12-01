/**
 * ROOMS ART — the canonical room → artwork map for the twelve
 * operations (Rooms Integration, Nov 23 2026, Hans's order: "Pour
 * the mother fuckers in now").
 *
 * Follows the turret-art.ts pattern: data + pure helpers only, no
 * state, no UI. Every stage asks THIS module for its skin and cuts,
 * so there is exactly one place that knows where room art lives:
 *   public/art/rooms/<room>/…   (the Lab paintings, copied verbatim)
 *   public/art/rooms/shared/…   (colony ground, planet, troop cuts,
 *                                vehicle + officer cuts shared by
 *                                several rooms under the Reuse Law)
 *
 * RACE SEAM — read this before trusting a URL (checkpoint, RACE-FIT):
 * The Lab built DRACONIAN paintings only. No Watcher / Gray /
 * Nephilim / Anunnaki / Ashtar room painting exists anywhere — that
 * art is OWED and is named as a gap in ROOMS-INTEGRATION-CHECKPOINT.md.
 *
 *   · raceLock / race "draconians"  → LAB PAINTING (the true skin).
 *   · a race with its OWN graded painting for the room
 *     (ROOM_RACE_SKINS)             → that painting, source
 *     "race-painting": the room's true skin for that race — no
 *     holding-skin plate stands over it.
 *   · any other race                → RACE-FAMILY FALLBACK: that race's
 *     own existing in-game skin family, resolved with the same
 *     convention PageBanner (skinDir) and CradleSkin use —
 *     /art/{dir}/{race}-skin.webp. The Draconian painting is NEVER
 *     served as another race's own skin (Race-Fit Law).
 *   · a room with no per-race skin family in the game today resolves
 *     its fallback to null; the stage then stands on the shared
 *     colony ground (race-neutral game art) until the owed painting
 *     is drawn. Null is honest — it is not a stand-in painting.
 *
 * Shared cuts (doom-buggy, officers, ground, planet) are the
 * colony's working figures, shared by Formation / Radar / Satellite /
 * Beachhead / Operations in the Lab set itself; they resolve for
 * every race exactly as the game's other shared cut-outs do.
 *
 * TROOP FIGURES are the exception (Race-Fit interim, Nov 24 2026):
 * the Lab troop cuts are Draconian figures, and a Draconian figure
 * is not a shared cut-out — it is a race's own man. Room troop
 * figures therefore resolve per race through troopPortraitUrl /
 * TroopFigure (the TroopsTab portrait convention): Draconians keep
 * the Lab cuts below (their true skin); every other race stands on
 * its own portrait. Officers stay shared cuts by design — they are
 * named post-holders, the same people on every world; whether the
 * posts wear race faces is the owner's open ruling, not this seam's.
 */
import { WORLD_CONFIG_PUBLIC } from "./world-config";

export type RoomId =
  | "command-center"
  | "barracks"
  | "forge"
  | "shipyard"
  | "buggy-cockpit"
  | "ship-cockpit"
  | "proving-ground"
  | "formation"
  | "radar"
  | "satellite"
  | "beachhead"
  | "operations"
  | "camp";

export const ROOM_IDS: readonly RoomId[] = [
  "command-center", "barracks", "forge", "shipyard", "buggy-cockpit",
  "ship-cockpit", "proving-ground", "formation", "radar", "satellite",
  "beachhead", "operations", "camp",
];

/** The Lab (Draconian) painting for each room; null = no Lab painting
 *  exists (Proving Ground is a three.js instrument with no skin —
 *  named gap; Camp's surface is the shared colony ground). */
export const ROOM_LAB_SKINS: Record<RoomId, string | null> = {
  "command-center": "/art/rooms/command-center/room-skin.webp",
  "barracks": "/art/rooms/barracks/cave-lair.webp",
  "forge": "/art/rooms/forge/forge-skin.webp",
  "shipyard": "/art/rooms/shipyard/shipyard-skin.webp",
  "buggy-cockpit": "/art/rooms/buggy-cockpit/cockpit-skin.webp",
  "ship-cockpit": "/art/rooms/ship-cockpit/ship-skin.webp",
  "proving-ground": null,
  "formation": "/art/rooms/shared/colony-ground.webp",
  "radar": "/art/rooms/shared/colony-ground.webp",
  "satellite": "/art/rooms/shared/planet-orbit.webp",
  "beachhead": "/art/rooms/shared/colony-ground.webp",
  "operations": "/art/rooms/shared/planet-orbit.webp",
  "camp": "/art/rooms/shared/colony-ground.webp",
};

/**
 * Per-race TRUE paintings — a race's own cockpit/room painting,
 * drawn for that race and graded by the owner (the page-by-page
 * cockpit law: one race at a time, the owner's grade gates each
 * piece). A room+race standing here resolves to the painting
 * itself (source "race-painting") and NO holding-skin plate is
 * named over it. Races not standing here keep the race-family
 * holding skin until their own painting is graded — that is the
 * owner's law, not a gap to paper over.
 *
 * Grays buggy cockpit: Hans graded it ❤️ PASS, Nov 30 2026.
 * Grays ship cockpit: Hans passed it the same day ("that's a
 * nice cockpit").
 */
export const ROOM_RACE_SKINS: Partial<Record<RoomId, Partial<Record<string, string>>>> = {
  "buggy-cockpit": {
    grays: "/art/rooms/buggy-cockpit/grays-cockpit.webp",
  },
  "ship-cockpit": {
    grays: "/art/rooms/ship-cockpit/grays-cockpit.webp",
  },
};

/** Barracks wears three Lab paintings (Cave / hall / quarters). */
export const BARRACKS_SKINS = {
  cave: "/art/rooms/barracks/cave-lair.webp",
  hall: "/art/rooms/barracks/barracks-skin.webp",
  quarters: "/art/rooms/barracks/barracks-sleep.webp",
  formations: "/art/rooms/barracks/formations.webp",
} as const;

/** Barracks troop cuts (fronts; Warden alone carries a true back —
 *  the Lab's named art gap, carried in honestly). */
export const BARRACKS_TROOP_CUTS = {
  wardenFront: "/art/rooms/barracks/warden-front.webp",
  wardenBack: "/art/rooms/barracks/warden-back.webp",
  bulwark: "/art/rooms/barracks/bulwark.webp",
  longeye: "/art/rooms/barracks/longeye.webp",
  reaver: "/art/rooms/barracks/reaver.webp",
  thunder: "/art/rooms/barracks/thunder.webp",
} as const;

/** Cockpit furniture cut-outs, seated at their painted seats. */
export const BUGGY_COCKPIT_CUTS = {
  wheel: "/art/rooms/buggy-cockpit/cockpit-wheel.webp",
  stick: "/art/rooms/buggy-cockpit/cockpit-stick.webp",
  throttle: "/art/rooms/buggy-cockpit/cockpit-throttle.webp",
} as const;
export const SHIP_COCKPIT_CUTS = {
  stick: "/art/rooms/ship-cockpit/ship-stick.webp",
  throttle: "/art/rooms/ship-cockpit/ship-throttle.webp",
} as const;

/** Shared colony art — one set of skins, used throughout (Reuse Law). */
export const ROOM_SHARED_ART = {
  colonyGround: "/art/rooms/shared/colony-ground.webp",
  colonyGroundDark: "/art/rooms/shared/colony-ground-dark.webp",
  planetOrbit: "/art/rooms/shared/planet-orbit.webp",
  doomBuggy: "/art/rooms/shared/doom-buggy.webp",
  /** Azazel-3, the standing officer cut (Formation / Operations /
   *  Stringing sets). NOTE: the Lab's vesper.webp and the Radar
   *  room's officer.webp are byte-identical to this file in the
   *  sources — see the checkpoint gap; semira/vesper below resolve
   *  to those copied files, which today carry this same figure. */
  officer: "/art/rooms/shared/officer.webp",
  enki: "/art/rooms/shared/enki.webp",
  vesper: "/art/rooms/shared/vesper.webp",
  semira: "/art/rooms/shared/semira.webp",
} as const;

export type RoomTroopKind = "warden" | "bulwark" | "longeye" | "reaver" | "thunder";
export const ROOM_TROOP_CUTS: Record<RoomTroopKind, string> = {
  warden: "/art/rooms/shared/troop-warden.webp",
  bulwark: "/art/rooms/shared/troop-bulwark.webp",
  longeye: "/art/rooms/shared/troop-longeye.webp",
  reaver: "/art/rooms/shared/troop-reaver.webp",
  thunder: "/art/rooms/shared/troop-thunder.webp",
};
export const ROOM_TROOP_DISTANCE_CUT = "/art/rooms/shared/troop-distance.webp";

/** The generic troop portraits — the tabs' fallback set (TroopsTab's
 *  TROOP_ART): /art/troops/{kind}.webp, race-neutral game art. */
export const TROOP_PORTRAITS_GENERIC: Record<RoomTroopKind, string> = {
  warden: "/art/troops/warden.webp",
  bulwark: "/art/troops/bulwark.webp",
  longeye: "/art/troops/longeye.webp",
  reaver: "/art/troops/reaver.webp",
  thunder: "/art/troops/thunder.webp",
};

/**
 * The per-race troop portrait — the exact convention TroopsTab and
 * FormationBuilder already resolve: /art/troops/{race}-{kind}.webp
 * (29 of 30 on disk; nephilim-reaver is the one not yet drawn).
 * Returns null where the Lab room cut stands instead: Draconians —
 * their rooms wear the Lab cuts, the true skin — and the no-race
 * case, mirroring roomSkinResolution's normalization (raceLock
 * stands in when no race is passed).
 */
export function troopPortraitUrl(kind: RoomTroopKind, raceId?: string | null): string | null {
  const race = normRace(raceId);
  if (!race || race === "draconians") return null;
  return `/art/troops/${race}-${kind}.webp`;
}

/**
 * Per-room RACE-FAMILY FALLBACK dir (PageBanner skinDir convention):
 * /art/{dir}/{race}-skin.webp in that race's own existing family.
 * null = no per-race skin family exists for this room today.
 */
export const ROOM_RACE_FALLBACK_DIR: Record<RoomId, string | null> = {
  "command-center": "cradle",
  // Barracks → the race's own troops family as a LABELLED holding
  // skin (Race-Fit interim, Nov 24 2026): this entry was null, so on
  // every non-Draconian world the room stood on the shell's bare
  // stage — no walls of its own at all. The troops skin is the
  // race's OWN family (troops/{race}-skin.webp stands for all six),
  // and the room names it a holding skin on a plate until the true
  // per-race cave painting is drawn.
  "barracks": "troops",
  "forge": "forge",
  // Shipyard → the race's own cradle family as a LABELLED holding skin
  // (Race-Fit Audit, Nov 23 2026; Shipyard un-black, Nov 24 2026):
  // this entry was null, so on every non-Draconian world the stage
  // resolved NO backdrop at all and the room stood black — the hull
  // wheel, dials and board are drawn to ride on a painting, and over
  // the shell's bare #070910 they collapse to faint text. The cradle
  // skin is the race's OWN family (never the Draconian painting worn
  // as another race's), and the room names it a holding skin on a
  // plate until the true per-race yard painting is drawn.
  "shipyard": "cradle",
  // Cockpits → the race's own cradle family as LABELLED holding
  // skins (Race-Fit interim, Nov 24 2026): both entries were null,
  // so the camp-stage cockpit rooms stood on the bare stage on every
  // non-Draconian world. The Lab furniture cuts keep their painted
  // seats as interim furniture; the room names the cradle skin a
  // holding skin on a plate until the true per-race cockpit
  // paintings are drawn.
  "buggy-cockpit": "cradle",
  "ship-cockpit": "cradle",
  "proving-ground": null,
  "formation": "formations",
  // Radar → the race's own warroom family as a LABELLED holding
  // skin (Race-Fit interim, Nov 24 2026): this entry was null, and
  // the room papered over the bare stage by painting the shared
  // (Draconian) colony ground across its own watch field — another
  // race's ground worn as its own. The watch field now resolves
  // through this same seam, and the room names the holding skin.
  "radar": "warroom",
  "satellite": null,
  // Beachhead → the race's own cradle family as a LABELLED holding
  // ground (Race-Fit interim, Nov 24 2026): this entry was null, so
  // roomSkinResolution served the shared (Draconian) colony ground
  // as the room's backdrop on every world. The cradle skin is the
  // race's OWN family, named a holding ground on a plate until the
  // true per-race beachhead ground painting is drawn.
  "beachhead": "cradle",
  "operations": "warroom",
  "camp": "cradle",
};

export type RoomSkinSource = "lab-painting" | "race-painting" | "race-family" | "shared-ground";

export interface RoomSkinResolution {
  url: string | null;
  source: RoomSkinSource;
}

function normRace(raceId?: string | null): string {
  return (raceId ?? WORLD_CONFIG_PUBLIC.raceLock ?? "").trim().toLowerCase();
}

/**
 * The one resolution every room stage uses. Draconians get the Lab
 * painting; a race with its own graded painting for the room
 * (ROOM_RACE_SKINS) stands on it; other races get their own
 * family's skin where one exists, else the shared colony ground
 * (camp/ground rooms) or null.
 */
export function roomSkinResolution(room: RoomId, raceId?: string | null): RoomSkinResolution {
  const race = normRace(raceId);
  if (race === "draconians" || race === "") {
    const lab = ROOM_LAB_SKINS[room];
    return lab
      ? { url: lab, source: room === "camp" || room === "formation" || room === "beachhead" || room === "radar" ? "shared-ground" : "lab-painting" }
      : { url: null, source: "lab-painting" };
  }
  const own = ROOM_RACE_SKINS[room]?.[race];
  if (own) return { url: own, source: "race-painting" };
  const dir = ROOM_RACE_FALLBACK_DIR[room];
  if (dir) return { url: `/art/${dir}/${race}-skin.webp`, source: "race-family" };
  if (room === "camp" || room === "formation" || room === "radar" || room === "beachhead") {
    return { url: ROOM_SHARED_ART.colonyGround, source: "shared-ground" };
  }
  if (room === "satellite" || room === "operations") {
    return { url: ROOM_SHARED_ART.planetOrbit, source: "shared-ground" };
  }
  return { url: null, source: "race-family" };
}

/** Convenience: just the URL (null when no honest skin exists). */
export function roomSkinUrl(room: RoomId, raceId?: string | null): string | null {
  return roomSkinResolution(room, raceId).url;
}

/** True when the resolved skin is the room's true Lab painting. */
export function roomHasLabPainting(room: RoomId, raceId?: string | null): boolean {
  return roomSkinResolution(room, raceId).source === "lab-painting";
}
