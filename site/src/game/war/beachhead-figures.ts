// BEACHHEAD FIGURES — the pure layout law for painting the war's
// bodies on the wide picture (owner, Nov 1 2026: "I'm really happy
// with your graphics down on the ground, they look really good in the
// battlefield… if we can have those in the beachfront I'd be
// ecstatic"). The battlefield's painted figure art stands on the
// beachhead map — but ONLY where troops truly are, and never a
// thousand at once. This module is the planning half: given the
// sites a frame can see and what the satellite law lets each site
// SAY, it decides who renders as individual figures and who
// collapses into a grouped marker. BeachheadView paints the plan;
// the tests pin it.
//
// SATELLITE HONESTY (slice 1, ruling 1 — the standing law):
//   • MINE — my own forces read in full (the read's ownForce), so my
//     figures are representative of real per-kind counts and my
//     marker badge carries the EXACT total.
//   • CHORUS — the enemy. Presence is public; a headcount never is.
//     Figures show the KINDS present (the Chorus's beachhead
//     garrisons are seeded from the published §6 vocabulary) and the
//     marker badge carries a strength BAND, never a number.
//   • OTHER PLAYERS — presence only. Their race is not satellite
//     truth, so they never wear figure art; their marker is a plain
//     holder-colour cluster with no badge text at all.
//
// THE THOUSAND-PLAYER RULE (owner, Nov 1 2026): one section could
// mean a thousand players — no view draws them all. Individual
// figures are a BUDGET (FIGURE_SCREEN_CAP, pencil): sites are
// granted their figure sets in allegiance order (mine first — the
// commander's own line is the last thing the map may blur), and a
// site whose set doesn't fit the remaining budget renders its
// grouped marker instead. Zooming in shrinks the visible set, the
// budget stretches, and groups resolve back into figures — the same
// state at every altitude.

import { TROOP_TYPES, type TroopType } from "./troops";
import { BACK_MIN_RAD, normalizeAngle, type SpriteDir } from "./unit-sprites";

export type FigureAllegiance = "mine" | "chorus" | "other";

/** Pencil (owner's to strike): the most individual figures one frame
 *  of the wide view ever paints. Past it, troops are grouped markers. */
export const FIGURE_SCREEN_CAP = 40;

/** One figure to paint: a troop kind, or the hero who leads the force. */
export interface FigureSpec {
  kind: TroopType | "hero";
  /** Which painted face the map shows (front/back per the force's
   *  stance — a holding garrison faces the sea and the commander:
   *  front; an assault crew faces the ground it takes: back). */
  dir: SpriteDir;
  /** The hero's id when kind === "hero" (his own skin, hero-skins). */
  heroId?: string;
}

/** What one site (bunker or forward base) may honestly show. */
export interface FigureSiteInput {
  /** Stable id (bunker id / forward-base site id). */
  id: string;
  allegiance: FigureAllegiance;
  /** Per-kind bodies — MINE: real counts (ownForce / staged).
   *  CHORUS: kinds present with any positive count (the numbers are
   *  read only as presence and never leave this module as numbers).
   *  OTHER: omit — presence is all the satellite grants. */
  counts?: Partial<Record<TroopType, number>>;
  /** Chorus only: the garrison's force power, priced ONLY into the
   *  strength band below. Never rendered as a number. */
  power?: number;
  /** Chorus only: the seeded picket's power — the band yardstick
   *  (chorusBandForPower). */
  seedPowerRef?: number;
  /** A hero leading this force (the ControllerRef heroId hook), or
   *  the hero posted at this ground. Front-law art applies. */
  heroId?: string | null;
  /** The stance the whole force shows: holders face out (front),
   *  takers face in (back). */
  dir: SpriteDir;
}

/** Chorus strength bands (pencil thresholds, struck against the
 *  seeded picket's power so the seed reads "Picket" by construction). */
export type ChorusBand = "Picket" | "Garrison" | "Strongpoint";

export function chorusBandForPower(power: number, seedPower: number): ChorusBand {
  if (power <= seedPower * 1.15) return "Picket";
  if (power <= seedPower * 2.4) return "Garrison";
  return "Strongpoint";
}

export type FigureRenderMode = "figures" | "marker" | "none";

export interface FigureSitePlan {
  id: string;
  mode: FigureRenderMode;
  /** The individual figures to paint (mode "figures"). */
  figures: FigureSpec[];
  /** Marker badge text (mode "marker"): MINE the exact total as a
   *  string; CHORUS the band; OTHER null (no text — presence only). */
  badge: string | null;
  /** How many mini-figures the grouped marker clusters (1–3). */
  cluster: number;
}

/**
 * Representative figures for a per-kind count set: one figure per
 * kind present, a second at 10+, a third at 30+ — a muster that
 * reads as "a line of them" without pretending to be a census. The
 * exact total stays where the law puts it: the headcount line and
 * the bench. Kinds ride in TROOP_TYPES order so a line reads the
 * same on every frame (shield, rifles, eyes, siege, wardens).
 */
export function repFiguresForCounts(
  counts: Partial<Record<TroopType, number>>,
  dir: SpriteDir,
): FigureSpec[] {
  const out: FigureSpec[] = [];
  for (const kind of TROOP_TYPES) {
    const n = counts[kind] ?? 0;
    if (n <= 0) continue;
    const reps = n >= 30 ? 3 : n >= 10 ? 2 : 1;
    for (let i = 0; i < reps; i++) out.push({ kind, dir });
  }
  return out;
}

/** Chorus figures: one per kind present — presence, never a count. */
export function chorusFiguresForKinds(
  counts: Partial<Record<TroopType, number>>,
  dir: SpriteDir,
): FigureSpec[] {
  const out: FigureSpec[] = [];
  for (const kind of TROOP_TYPES) {
    if ((counts[kind] ?? 0) > 0) out.push({ kind, dir });
  }
  return out;
}

const ALLEGIANCE_ORDER: Record<FigureAllegiance, number> = { mine: 0, chorus: 1, other: 2 };

/**
 * Plan one frame's figures under the screen budget.
 * `sites` should already be culled to what's on screen — off-screen
 * troops never spend the budget. Allocation is deterministic (same
 * state → same plan, every frame, every commander): allegiance
 * order, then site id. A hero always rides at the head of his
 * force's line and counts against the budget like any body.
 */
export function planFigures(
  sites: readonly FigureSiteInput[],
  budget: number = FIGURE_SCREEN_CAP,
): Map<string, FigureSitePlan> {
  const plans = new Map<string, FigureSitePlan>();
  const ordered = [...sites].sort((a, b) => {
    const d = ALLEGIANCE_ORDER[a.allegiance] - ALLEGIANCE_ORDER[b.allegiance];
    return d !== 0 ? d : a.id.localeCompare(b.id, undefined, { numeric: true });
  });
  let left = budget;
  for (const site of ordered) {
    if (site.allegiance === "other") {
      // Presence only — never figures, never a badge.
      plans.set(site.id, { id: site.id, mode: "marker", figures: [], badge: null, cluster: 3 });
      continue;
    }
    const counts = site.counts ?? {};
    const total = TROOP_TYPES.reduce((n, k) => n + (counts[k] ?? 0), 0);
    if (total <= 0 && !site.heroId) {
      plans.set(site.id, { id: site.id, mode: "none", figures: [], badge: null, cluster: 0 });
      continue;
    }
    const troopFigures =
      site.allegiance === "mine"
        ? repFiguresForCounts(counts, site.dir)
        : chorusFiguresForKinds(counts, site.dir);
    const figures: FigureSpec[] = site.heroId
      ? [{ kind: "hero", dir: site.dir, heroId: site.heroId }, ...troopFigures]
      : troopFigures;
    if (figures.length > 0 && figures.length <= left) {
      left -= figures.length;
      plans.set(site.id, { id: site.id, mode: "figures", figures, badge: null, cluster: 0 });
      continue;
    }
    // Over budget (or a hero with no room): the grouped marker.
    const badge =
      site.allegiance === "mine"
        ? String(total)
        : chorusBandForPower(site.power ?? 0, site.seedPowerRef ?? 1);
    plans.set(site.id, {
      id: site.id,
      mode: "marker",
      figures: [],
      badge,
      cluster: Math.min(3, Math.max(1, troopFigures.length)),
    });
  }
  return plans;
}

/** Figure height (px) for the wide view at a zoom ratio — struck
 *  against the SCAN framing first (the follow-up ruling: design for
 *  the scan distance, not the close-up): at fit, a figure stands
 *  ~24px — taller than the bunker glyph floor (14px) so a soldier
 *  reads as a soldier next to his bunker, kind silhouette intact;
 *  growing with the square root of zoom like the glyph law, capped
 *  where the position altitude takes over. */
export function figureHeightPx(zoomRatio: number): number {
  const zr = Math.max(1, zoomRatio);
  return Math.min(62, Math.max(24, 24 * Math.sqrt(zr)));
}

/** Muster-line slot offsets (px from the anchor centre) for n
 *  figures of width w: one shoulder-to-shoulder row, centred.
 *  Figures overlap a step (0.74 × width) the way a formed line
 *  stands — and the row never exceeds the pad it musters behind by
 *  running off both flanks equally. */
export function musterOffsets(n: number, w: number): number[] {
  if (n <= 0) return [];
  const step = w * 0.74;
  const mid = (n - 1) / 2;
  return Array.from({ length: n }, (_, i) => (i - mid) * step);
}

/**
 * THE ALTITUDE LAW (Nov 3 2026, the painted-figures pass): what a
 * frame may spend on individual figures depends on how high the
 * commander is standing. At full SCAN (the whole front in one
 * picture) every site aggregates into its split/group marker — the
 * badge carries the truth (mine: the exact total; chorus: the band)
 * and no site eats the frame as a row of individuals while the rest
 * of the front goes bare. Zoom toward sector / bunker height and
 * the budget opens: the planner only ever spends on sites the frame
 * can see, so the same state resolves group → figures as the
 * commander descends. One state, every altitude, no second truth.
 *
 * Pencil: the scan ceiling is a zoom ratio of 2 (twice the fit
 * width) — struck against the old flat budget, where at fit zoom
 * the first sites in allegiance order took all 40 figures and the
 * rest of the front collapsed behind them.
 */
export const SCAN_FIGURES_ZOOM = 2;

/** The individual-figure budget for one frame at a zoom ratio. */
export function figureBudgetForZoom(
  zoomRatio: number,
  cap: number = FIGURE_SCREEN_CAP,
): number {
  return zoomRatio < SCAN_FIGURES_ZOOM ? 0 : cap;
}

/**
 * The kinds a grouped marker shows as its mini-figures: DISTINCT
 * kinds present, roster order, at most `max` — a split reads as
 * "these kinds stand here" without repeating one kind as if it
 * were the whole force. Presence only: counts never shape this
 * beyond present/absent.
 */
export function markerKindsForCounts(
  counts: Partial<Record<TroopType, number>>,
  max = 3,
): TroopType[] {
  const out: TroopType[] = [];
  for (const kind of TROOP_TYPES) {
    if ((counts[kind] ?? 0) > 0) out.push(kind);
    if (out.length >= max) break;
  }
  return out;
}

/** Pencil: the most marching figures one frame ever paints across
 *  ALL columns on the road — movement reads at a glance; past the
 *  cap a column keeps its convoy and its clock, not a census. */
export const MARCH_FIGURE_CAP = 24;

/**
 * Which painted face a MARCHING figure wears, from its true travel
 * heading (world frame: x east, y south; the map's viewer stands
 * south of the field looking north — unit-sprites' frame). The
 * bucket boundary is unit-sprites' own BACK_MIN_RAD: walking away
 * from the viewer shows the back; walking toward the viewer — or
 * across the picture in profile — shows the front (the bodies
 * registry carries front/back only, and a profile collapse to
 * front is the honest one for a force crossing your picture).
 */
export function marchDirForHeading(headingAngle: number): SpriteDir {
  const rel = Math.abs(normalizeAngle(headingAngle - Math.PI / 2));
  return rel >= BACK_MIN_RAD ? "back" : "front";
}

/**
 * The figures marching with one of MY columns: the garrison rep
 * buckets priced off the column's own real parts (ownForce counts —
 * the only composition the satellite read hands out for a column),
 * all wearing the travel facing, truncated at the march cap.
 * Deterministic: roster order, same column → same file of men.
 */
export function marchingFigures(
  counts: Partial<Record<TroopType, number>>,
  headingAngle: number,
  cap: number = MARCH_FIGURE_CAP,
): FigureSpec[] {
  return repFiguresForCounts(counts, marchDirForHeading(headingAngle)).slice(0, cap);
}
