// EXPEDITION ATTRITION — the one reckoning of what a run cost the
// colony (owner, Nov 24 2026: "just tell me what the attrition was
// and where I lost, percentage-wise, if there was any").
//
// Resolution produces exactly one kind of attrition: SCIENTISTS —
// the radiation layer and the wildcard ladder (bumped / mauled /
// lost) bill them in resolveExpedition, capped so a run never takes
// the colony's last scientist (sciLost ≤ sent − 1). No troops ride
// an expedition, no supplies are lost at resolution (the launch
// burns are the launch's own bill, quoted before the press) — so
// the honest attrition of a run is: scientists lost, of the force
// sent, as a percentage.
//
// ONE SOURCE: resolveExpedition stamps the force sent onto the
// landing record beside sciLost, and every surface that speaks the
// reckoning reads THESE helpers off that record — the Chronicle
// notice, the expedition report mail, and the Command Overview's
// entry line can never disagree, because none of them recomputes
// anything. The percentage is a read: round(lost / sent × 100).

import type { ExpeditionLanding } from "./types";

export interface ExpeditionAttrition {
  /** Scientists the run cost the colony (the record's own sciLost). */
  lost: number;
  /** The force sent, when the record carries the stamp (pre-stamp
   *  landings have no denominator — their line shows the count). */
  sent: number | null;
  /** lost / sent as a whole percentage, when a denominator stands. */
  pct: number | null;
}

export function expeditionAttrition(
  l: Pick<ExpeditionLanding, "sciLost" | "scientists">,
): ExpeditionAttrition {
  const lost = Math.max(0, Math.trunc(l.sciLost || 0));
  const sent =
    typeof l.scientists === "number" && l.scientists > 0 ? Math.trunc(l.scientists) : null;
  const pct = sent != null ? Math.round((lost / sent) * 100) : null;
  return { lost, sent, pct };
}

/** The reckoning as one English sentence — the Chronicle notice and
 *  the report mail speak it verbatim; the overview's entry line
 *  renders the same numbers through the catalogue. */
export function expeditionAttritionSentence(
  l: Pick<ExpeditionLanding, "sciLost" | "scientists">,
): string {
  const a = expeditionAttrition(l);
  if (a.lost <= 0) {
    return a.sent != null
      ? `Attrition: none — all ${a.sent} scientists came home.`
      : "Attrition: none — the whole team came home.";
  }
  return a.sent != null && a.pct != null
    ? `Attrition: ${a.lost} of ${a.sent} scientists lost (${a.pct}%).`
    : `Attrition: ${a.lost} scientist${a.lost === 1 ? "" : "s"} lost.`;
}

const OUTCOME_WORDS: Record<ExpeditionLanding["outcome"], string> = {
  clean: "Came home clean.",
  bumped: "Came home bumped — the take was cut.",
  mauled: "Came home mauled — the take was cut hard.",
  lost: "The team was lost out there.",
  radiation: "Radiation hit the team on the way home.",
  "lost-ground": "Came home empty — that ground is on no map anymore.",
};

/** The expedition report mail's body, composed from the landing
 *  record alone — the same record the overview reads, so the mail
 *  and the board can never tell two stories about one run. */
export function expeditionReportBody(l: ExpeditionLanding): string {
  const lines: string[] = [];
  lines.push(`${l.label}${l.zoneName && l.zoneName !== l.label ? ` — ${l.zoneName}` : ""}. ${OUTCOME_WORDS[l.outcome]}`);
  const haul: string[] = [];
  if (l.embers > 0) haul.push(`+${l.embers} Embers`);
  if (l.suppliesScrap > 0) haul.push(`+${l.suppliesScrap} Supplies (scrap)`);
  if (l.chipset) haul.push("+1 Chipset");
  if (l.plasma > 0) haul.push(`+${l.plasma} Plasma`);
  if (l.warplate > 0) haul.push(`+${l.warplate} Warplate`);
  if (l.relicDust > 0) haul.push(`+${l.relicDust} Relic Dust`);
  if (l.relic) haul.push("+1 Relic — to the Vault");
  if (l.relicCore > 0) haul.push(`+${l.relicCore} Relic Core`);
  if (l.codices > 0) haul.push(`+${l.codices} Codices`);
  if (l.hazmat > 0) haul.push(`+${l.hazmat} Hazmat suits`);
  if (l.shots > 0) haul.push(`+${l.shots} Med shots`);
  lines.push(haul.length > 0 ? `Brought home: ${haul.join(" · ")}.` : "Brought nothing home.");
  lines.push(expeditionAttritionSentence(l));
  return lines.join("\n");
}
