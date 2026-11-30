/**
 * HERO ART — the canonical catalog id → portrait map for the 17 earnable
 * heroes (heroes-data.ts HERO_DEFS). Portraits wave, Oct 28 2026: the
 * last seven faces painted (Vesper Syllabus, the Chained Syllabus, the
 * Last Lecturer, the Unwritten Answer, Semira the Revealer, Brother
 * Candle, Keeper Mend) plus the Azazel-3 repaint, graded ❤️ by the
 * owner as a set of fourteen with the six Oracle portraits.
 *
 * Before this module, the catalog portraits in public/art/heroes/ had
 * NO resolver: the files shipped but no surface could name them by
 * hero id, the Heroes Hall cards rendered text-only, and Azazel-3's
 * face broke the family convention on every axis (watcher-azazel-3.png,
 * 860×1290, a near-black monochrome bust). The law now, one line:
 *
 *   hero-<catalog-id>.webp, 512×768, in public/art/heroes/ — no
 *   exceptions. Every HERO_DEFS id has its file; the old PNG is
 *   retired and the repaint stands at the standard name.
 *
 * A hero's face is an identity, so — unlike turret art — there is NO
 * fallback face: an unknown id resolves null and the surface renders
 * no portrait rather than dressing one hero in another's face.
 *
 * NOT this map: the seven race faces hard-coded in HeroCard.tsx
 * (ilyra-voss, kaaroth, mira-solenne, ensharra, garruk-stonebrow,
 * aurelia-dawn, gadreel) are the ServerSelect/StarMap race portraits —
 * a different roster that happens to share the folder and, for
 * Gadreel alone, the same file. The ground body skins live in
 * game/ground/hero-skins.ts (public/art/heroes/bodies/).
 *
 * This module is data + pure helpers only — no state, no UI.
 */
import { HERO_DEFS } from "./heroes-data";
import { ADJUTANT_DEFS } from "./adjutant";

/** Catalog hero id → its painted portrait (public path). The Adjutants
 *  (game/adjutant.ts) stand outside the earnable catalog but hold roster
 *  seats from founding, so their faces resolve here too — at the same
 *  standard name, from their own real paintings. PER-RACE (Nov 12
 *  2026): all six postings, one per founding race. */
export const HERO_PORTRAITS: Readonly<Record<string, string>> = Object.freeze({
  ...Object.fromEntries(HERO_DEFS.map((def) => [def.id, `/art/heroes/hero-${def.id}.webp`])),
  ...Object.fromEntries(ADJUTANT_DEFS.map((def) => [def.id, `/art/heroes/hero-${def.id}.webp`])),
});

/** The portrait path for a hero id, or null when the id carries no
 *  painting of its own (no borrowed faces). The map holds the catalog
 *  plus the Adjutant's posting seat. */
export function heroPortraitSrc(heroId: string | null | undefined): string | null {
  if (!heroId) return null;
  return HERO_PORTRAITS[heroId] ?? null;
}

/** True when every catalog hero carries a portrait entry. */
export function heroArtComplete(): boolean {
  return HERO_DEFS.every((def) => typeof HERO_PORTRAITS[def.id] === "string");
}
