/**
 * DEFENSE SYSTEMS — shared contract for Ground-Truth Wave 2.
 *
 * Hans's design (Oct 26 2026): "Defense Systems" is a research line of its
 * own. Every level raises how many turrets a player may field:
 *   L1 = 2 turrets, L2 = 3, L3 = 5, L4 = 7, L5 = 7. MAX 7 turrets, ever.
 * AMENDED (owner-approved Nov 9 2026, hive answer 3C): the ladder now
 * reads PER PLACE with a per-player ceiling of 21 — see
 * TURRET_PLACE_CEILING below. "MAX 7" survives as the per-place max
 * (TURRET_FIELD_MAX); the per-player-total reading is retired law.
 * Turret TYPES also unlock by level across the 5 levels:
 *   L1 = Chaingun (Hans named this one), L5 = Trebuchet (Hans named this
 *   one — a new long-distance volley turret). Middle levels: Hans ruled
 *   Oct 26 21:36 they are NOT a precision item — a free spread — with
 *   one anchor: ROCKETS sit on L2, the next level up from Chaingun,
 *   along with whatever else fits there. The spread below is the
 *   coordinator's deal under that ruling, recorded for the record.
 *
 * Kind ids match the ground model's turret kinds (ground-model.ts
 * TEX_TURRET_BY_KIND) plus the designed kinds not yet on the field.
 * This module is data + pure helpers only — no state, no UI — so the
 * research line, the armory packs, and the ground deploy gate all read
 * the same numbers.
 */

export const DEFENSE_MAX_LEVEL = 5;

/** Turrets a player may field at each Defense Systems level (0 = none). */
export const DEFENSE_TURRET_CAP: Record<number, number> = {
  0: 0,
  1: 2,
  2: 3,
  3: 5,
  4: 7,
  5: 7,
};

/** The hardest cap in the game: no research, feat, or relic passes 7. */
export const TURRET_FIELD_MAX = 7;

/**
 * THE SITE LADDER (Site Build, Nov 7 2026 — Hans's ruling: a worked
 * site takes 3 TURRETS at base, and the ladder hangs off THIS tree,
 * 3 → 7). One tree, multiple surfaces: DEFENSE_TURRET_CAP above is
 * the colony/home surface; this is the site surface — how many guns
 * may stand on ONE site section under one colony's works. The steps
 * past the ruled base are PENCIL: +1 per level from level 2.
 */
export const SITE_TURRET_CAP: Record<number, number> = {
  0: 3,
  1: 3,
  2: 4,
  3: 5,
  4: 6,
  5: 7,
};

export function siteTurretCapForLevel(level: number): number {
  return SITE_TURRET_CAP[clampDefenseLevel(level)] ?? 3;
}

export function clampDefenseLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(DEFENSE_MAX_LEVEL, Math.floor(level)));
}

export function turretCapForLevel(level: number): number {
  return DEFENSE_TURRET_CAP[clampDefenseLevel(level)] ?? 0;
}

/**
 * THE 3C REWORK (Wave 5, owner-approved Nov 9 2026 — answer 3C to the
 * hive questions): SEVEN turrets per PLACE, 21 total per player. The
 * ladder above stops being a per-player total and becomes the
 * PER-PLACE ladder: at each place a player holds (the home colony
 * section, EACH sub-colony), the place's cap is turretCapForLevel —
 * L1 2, L2 3, L3 5, L4 7, L5 7 — one Defense Systems tree raising
 * site, colony, and home caps alike (the Nov 6 2026 ruling), ceiling 7
 * per place (TURRET_FIELD_MAX). Across all the colony places PLUS
 * beachhead bunker fieldings, one per-player ceiling stands: 21 —
 * three full places' worth. Site sections are NOT in the ceiling:
 * they answer to the site ladder per section (surface independence,
 * the site build's graded law — SITE_TURRET_CAP above).
 */
export const TURRET_PLACE_CEILING = 21;

/** Turrets allowed at ONE colony place (home section or one
 *  sub-colony) at a Defense Systems level — the ladder, per place. */
export function placeTurretCapForLevel(level: number): number {
  return turretCapForLevel(level);
}

/** Which place a fielded turret's spotId belongs to, for cap
 *  accounting. The place key IS the spotId for true places (the home
 *  section's `place:bh-home`, a sub-colony's `sub:<key>`) — each is a
 *  single spot today. Site sections (`section:`) return null (their
 *  own ladder). Everything else (beachhead bunker spots) is "field":
 *  no per-place cap — the bunker's mount law rules the bunker — but
 *  field guns still count toward the 21 ceiling. */
export function placeKeyForSpot(spotId: string): string | null {
  if (spotId.startsWith("section:")) return null;
  if (spotId === "place:bh-home" || spotId.startsWith("sub:")) return spotId;
  return "field";
}

/** Turrets standing at one place (exact spot count). */
export function placeFieldedCount(
  fielded: readonly { spotId: string }[],
  placeKey: string,
): number {
  return fielded.filter((t) => t.spotId === placeKey).length;
}

/** Turrets counting toward the 21 ceiling: every non-section fielding
 *  (home section + sub-colonies + beachhead bunker spots). */
export function ceilingFieldedCount(fielded: readonly { spotId: string }[]): number {
  return fielded.filter((t) => !t.spotId.startsWith("section:")).length;
}

/**
 * Turret kinds unlocked AT each level (cumulative — see turretKindsForLevel).
 * Owner-specified anchors: L1 Chaingun, L2 Rocket, L5 Trebuchet. The rest
 * is the coordinator's free spread under Hans's Oct 26 21:36 ruling.
 */
export const DEFENSE_TYPE_UNLOCKS: Record<number, string[]> = {
  // L1 carries the Small Radar beside the Chaingun (Hans, Nov 26
  // 2026): players need radar pretty quick — the small post's eye is
  // half the tower's, and the tower itself still stands at L4.
  1: ["chaingun", "small-radar"],
  2: ["rocket-turret", "longeye-post", "supply-turret"],
  3: ["plasma-lance", "emp-turret", "flak-turret"],
  4: ["thunder-turret", "targeting-array", "aegis-interceptor", "radar-tower", "graviton-turret"],
  // L5 is the exotic tier: the Trebuchet (owner's anchor) and the
  // Beam Turret (kind written in Nov 23 2026 — DERIVED placement:
  // the sustained-burn exotic stands at the top of the line beside
  // the longest gun, for the owner's strike).
  5: ["trebuchet", "beam-turret"],
};

/** Every turret kind fieldable at a Defense Systems level. */
export function turretKindsForLevel(level: number): string[] {
  const out: string[] = [];
  const top = clampDefenseLevel(level);
  for (let l = 1; l <= top; l++) out.push(...(DEFENSE_TYPE_UNLOCKS[l] ?? []));
  return out;
}

export function turretKindUnlocked(kind: string, level: number): boolean {
  return turretKindsForLevel(level).includes(kind);
}

/** The Defense Systems level at which a kind unlocks, or null if never. */
export function unlockLevelForKind(kind: string): number | null {
  for (let l = 1; l <= DEFENSE_MAX_LEVEL; l++) {
    if ((DEFENSE_TYPE_UNLOCKS[l] ?? []).includes(kind)) return l;
  }
  return null;
}
