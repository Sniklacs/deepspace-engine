// TROOP RANKS — the 12-level experience ladder's data seam
// (design/troop-experience.md, owner Oct 21 2026: RULED — the accrual
// math is a separate build; this module is only the rank AXIS the rest
// of the game reads).
//
// The ladder climbs 12 levels. The owner has named the rungs he cares
// about — RUNT → CADET → PRIVATE → … → VETERAN → ELITE → one more above
// Elite, his to name — and left the middle rungs and the top rung's name
// for his pen. Levels whose names are not yet ruled carry NO name here;
// inventing them would put words in the owner's mouth.
//
// Where ranks live today (honest state, Oct 22 2026): the ladder is
// ruled but its accrual is NOT built — no troop carries an earned rank
// record yet. A troop with no rank record resolves to the ladder's first
// rung (RUNT), which is where every mustered soldier starts. When the
// XP build lands, it stamps real levels onto cohorts/picks/units and
// every consumer below (Dream Squad detection above all) lights up
// with no further wiring.

/** Ladder level, 0 (first rung) .. 11 (top). */
export type TroopRankLevel = number;

export const RANK_LEVEL_COUNT = 12;
export const RANK_MIN = 0;
export const RANK_MAX = RANK_LEVEL_COUNT - 1;

/** The level a troop with no rank record stands on — the first rung. */
export const RANK_DEFAULT: TroopRankLevel = 0;

/** ELITE's level. Ruled rungs sit at the top of the ladder: VETERAN
 *  just below ELITE, and one more rung above ELITE — the WARMONGER
 *  (owner-named Oct 22 2026). Only the ELITE threshold is load-bearing
 *  (Dream Squad) — the exact placement of the unnamed middle rungs is
 *  the XP build's to settle. */
export const ELITE_RANK: TroopRankLevel = 10;
export const VETERAN_RANK: TroopRankLevel = 9;
/** The WARMONGER's level — the top rung, and the Shield of Aegis's
 *  only home (the WARMONGER BONUS, troop-xp.ts). */
export const WARMONGER_RANK: TroopRankLevel = RANK_MAX;

/** The top rung and nothing else. */
export function isWarmongerRank(level: TroopRankLevel): boolean {
  return clampRankLevel(level) >= WARMONGER_RANK;
}

/** Names the owner has ruled. Unruled levels have no entry — callers
 *  fall back to "Level N". Never invent a rung name here. */
export const RANK_NAMES: Partial<Record<TroopRankLevel, string>> = {
  0: "Runt",
  1: "Cadet",
  2: "Private",
  [VETERAN_RANK]: "Veteran",
  [ELITE_RANK]: "Elite",
  [WARMONGER_RANK]: "Warmonger",
};

/** Clamp any raw value into a legal ladder level. */
export function clampRankLevel(raw: unknown): TroopRankLevel {
  const n = typeof raw === "number" ? Math.trunc(raw) : NaN;
  if (!Number.isFinite(n)) return RANK_DEFAULT;
  return Math.min(RANK_MAX, Math.max(RANK_MIN, n));
}

/** The rank a member record resolves to (missing → first rung). */
export function rankOf(member: { rank?: number } | null | undefined): TroopRankLevel {
  if (!member || typeof member.rank !== "number") return RANK_DEFAULT;
  return clampRankLevel(member.rank);
}

/** Elite or above — the Dream Squad threshold (owner Oct 22 2026). */
export function isEliteRank(level: TroopRankLevel): boolean {
  return level >= ELITE_RANK;
}

/** Display name for a level: the ruled name, else "Level N". */
export function rankName(level: TroopRankLevel): string {
  return RANK_NAMES[clampRankLevel(level)] ?? `Level ${clampRankLevel(level) + 1}`;
}

// ---------------------------------------------------------------------------
// HALOS + THE CANONICAL RANK FACTOR (owner Oct 21 2026, design §2)
// ---------------------------------------------------------------------------

/**
 * THE TOP RUNG'S NAME — owner-named Oct 22 2026: "call them
 * Warmongers." The name lives in RANK_NAMES[RANK_MAX] (so rankName
 * reads it wherever ranks are displayed); this constant remains as
 * the naming record. Warmongers bear their own shield, the Shield
 * of Aegis — the WARMONGER BONUS (troop-xp.ts, design §8).
 */
export const TOP_RUNG_NAME: string | null = "Warmonger";

/** Per-Halo bonus (owner: "each Halo adds roughly 20%"). */
export const HALO_BONUS = 0.2;

/**
 * Halos a level carries: Elite wears the blue Halo (design §2), and
 * each rung above Elite adds one more. Below Elite: none.
 */
export function halosAt(level: TroopRankLevel): number {
  const l = clampRankLevel(level);
  return l >= ELITE_RANK ? l - ELITE_RANK + 1 : 0;
}

/**
 * The per-Halo step itself: 1 + 20% per Halo. THE single definition —
 * rankFactor (by level) and charge.ts's haloRankFactor (by halo count)
 * both delegate here, so a Halo weighs the same in every equation.
 */
export function rankFactorForHalos(halos: number): number {
  return 1 + HALO_BONUS * Math.max(0, Math.floor(halos));
}

/**
 * THE CANONICAL rank→factor mapping: 1 + 20% per Halo. This single
 * mapping is what every rank-weighted system reads:
 *   • the scene sim's per-Halo attack / defense / health factors
 *     (troop-xp.ts builds its stat multipliers on this),
 *   • force reverb (design §2: "Halos feed REVERB"),
 *   • charge weight — war/charge.ts's `haloRankFactor()` delegates to
 *     rankFactorForHalos above (merge reconciliation 2026-10-22), so a
 *     charging Elite weighs the same everywhere.
 */
export function rankFactor(level: TroopRankLevel): number {
  return rankFactorForHalos(halosAt(level));
}
