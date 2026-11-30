// HERO PLACEMENT — the owner's hero × field ranking matrix
// (design/hero-placement-table.md, dictated Oct 23 2026; ordered onto
// hero profiles + the War Room wall Oct 24 2026).
//
// THE SINGLE SOURCE OF TRUTH for where each hero belongs. Rows are
// heroes, columns are fields, and a cell carries the hero's RANK NUMBER
// in that field — never a bare checkmark (owner, Oct 23 11:08): the
// number tells the player where the hero stands against the whole
// ladder of that field. A hero can rank in several fields; earn-field
// and post are different things (Vesper is earned through the Lab and
// appointed to Exploration — the matrix is what makes that visible).
//
// The columns are the owner's placement categories. Five of them are
// escort fields a hero can be Appointed to (game/escort.ts); one is
// not: LOGISTICS & WAR STRATEGY is a fit category whose suggested post
// is the Helm — no hero holds a "logistics" post, so it maps to no
// escort field and carries its own catalogue name. THE BEACHHEAD has
// no rankings yet (the field opened Oct 23 evening, after this matrix
// was dictated) — it is deliberately ABSENT here, not ranked at zero:
// nothing in this file may be invented past the owner's pen.
//
// DISPLAY ONLY. This data never assigns, pre-selects, or defaults an
// appointment — whether a suggested post ever becomes the Appoint
// picker's default is an open question for the owner's pen
// (design doc, "Open for the owner's pen").
import type { EscortFieldId } from "./escort";
import type { T } from "./i18n/types";

export type PlacementFieldId =
  | "lab"
  | "barracks"
  | "logistics"
  | "exploration"
  | "sanctuary"
  | "helm";

/** The matrix's column order — the design doc's table order. Display
 *  tiebreak when a hero holds the same rank in two fields. */
export const PLACEMENT_FIELDS: readonly PlacementFieldId[] = [
  "lab",
  "barracks",
  "logistics",
  "exploration",
  "sanctuary",
  "helm",
];

/** Hero ids in rank order per field — index + 1 IS the rank. Verbatim
 *  from design/hero-placement-table.md (the checklist matrix). */
export const HERO_PLACEMENT: Readonly<Record<PlacementFieldId, readonly string[]>> = {
  lab: [
    "keeper-mend",
    "enki",
    "vesper-syllabus",
    "j-rod",
    "chained-syllabus",
    "brother-candle",
    "last-lecturer",
  ],
  barracks: ["gadreel", "azazel-3", "ohya", "chained-syllabus", "tiamat"],
  logistics: [
    "ashtar-sheran",
    "semjaza",
    "mahaway",
    "keeper-mend",
    "semira-revealer",
    "enlil",
  ],
  exploration: [
    "semira-revealer",
    "vesper-syllabus",
    "j-rod",
    "mahaway",
    "unwritten-answer",
  ],
  sanctuary: ["keeper-mend", "brother-candle"],
  helm: [
    "tiamat",
    "gadreel",
    "enlil",
    "ashtar-sheran",
    "semjaza",
    "azazel-3",
    "last-lecturer",
    "unwritten-answer",
    "enki",
    "ohya",
  ],
};

/** The escort field a placement category appoints to, or null when the
 *  category is a fit, not a post (logistics — its heroes' suggested
 *  post is the Helm, per the design doc's table). */
export function placementEscortField(field: PlacementFieldId): EscortFieldId | null {
  return field === "logistics" ? null : field;
}

/** How deep a field's ladder runs — the "of N" in "#2 of 5". */
export function placementDepth(field: PlacementFieldId): number {
  return HERO_PLACEMENT[field].length;
}

export interface HeroPlacement {
  field: PlacementFieldId;
  /** 1 = the field's best seat. */
  rank: number;
  /** Ranked heroes in the field — the ladder's depth. */
  depth: number;
}

/**
 * Every field a hero ranks in, best first: rank ascending, ties broken
 * by the matrix's column order. A hero the matrix does not rank gets an
 * empty list — and surfaces showing this render nothing for them.
 */
export function recommendedFieldsFor(heroId: string): HeroPlacement[] {
  const out: HeroPlacement[] = [];
  for (const field of PLACEMENT_FIELDS) {
    const at = HERO_PLACEMENT[field].indexOf(heroId);
    if (at >= 0) out.push({ field, rank: at + 1, depth: HERO_PLACEMENT[field].length });
  }
  out.sort(
    (a, b) =>
      a.rank - b.rank || PLACEMENT_FIELDS.indexOf(a.field) - PLACEMENT_FIELDS.indexOf(b.field),
  );
  return out;
}

/**
 * The player's name for a placement field. The five appointable fields
 * reuse the Appoint picker's own catalogue names (escort.field.* — one
 * name per field, everywhere); logistics & war strategy is a category,
 * not a post, so it carries the owner's category name.
 */
export function placementFieldLabel(t: T, field: PlacementFieldId): string {
  const esc = placementEscortField(field);
  return esc ? t(`escort.field.${esc}`) : t("placement.field.logistics");
}
