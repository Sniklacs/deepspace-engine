/**
 * ORACLE ART — the canonical Oracle id → portrait map for the six
 * race Oracles (game/oracles.ts ORACLES). Portraits wave, Oct 28
 * 2026: the six faces painted and graded ❤️ by the owner as one set
 * with the eight hero portraits.
 *
 * The files live at public/art/oracles/oracle-<race>.webp, 512×768 —
 * the same portrait standard as the hero set. The Oracle Hall cards
 * resolve through here; before this module the Hall named each
 * Oracle in text (and a 🔮) with no face at all.
 *
 * The seventh Oracle — the Unbound's own — has NO portrait: Dawn is
 * held by the owner's standing ruling, so "unbound" resolves null
 * and her card renders faceless, as she should until he says
 * otherwise. An unknown id also resolves null; an Oracle never
 * wears another's face.
 *
 * This module is data + pure helpers only — no state, no UI.
 */
import type { OracleId } from "./oracles";

/** The six race Oracles that carry painted portraits. */
export const ORACLE_PORTRAIT_RACES: readonly Exclude<OracleId, "unbound">[] = [
  "draconians",
  "watchers",
  "grays",
  "ashtar",
  "nephilim",
  "anunnaki",
];

/** Oracle id → its painted portrait (public path). */
export const ORACLE_PORTRAITS: Readonly<Partial<Record<OracleId, string>>> = Object.freeze(
  Object.fromEntries(ORACLE_PORTRAIT_RACES.map((race) => [race, `/art/oracles/oracle-${race}.webp`])),
);

/** The portrait path for an Oracle id, or null when she has none
 *  (the Unbound's Oracle, or an unknown id). */
export function oraclePortraitSrc(oracleId: string | null | undefined): string | null {
  if (!oracleId) return null;
  return ORACLE_PORTRAITS[oracleId as OracleId] ?? null;
}
