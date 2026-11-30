// EXPEDITION ATTRITION — the one reckoning (Nov 24 2026).
//
// The owner decides whether to commit a run again with the losses
// in front of him: what the run cost, and the loss as a percentage
// of the force sent. Resolution's only attrition is scientists
// (radiation + the wildcard ladder); the landing record stamps the
// force sent beside sciLost, and these helpers are the ONE read of
// that record — the Chronicle notice, the report mail and the
// Command Overview's entry line all speak from here, so they can
// never disagree. Pinned here: the percentage is a read off the
// record (round(lost/sent × 100)), a clean run reads an honest
// none, and a pre-stamp (legacy) landing shows its count without
// inventing a denominator.
//
// Run: bun test site/src/game/expedition-attrition.test.ts
import { describe, expect, test } from "bun:test";
import {
  expeditionAttrition,
  expeditionAttritionSentence,
  expeditionReportBody,
} from "./expedition-attrition";
import type { ExpeditionLanding } from "./types";

function landing(partial: Partial<ExpeditionLanding>): ExpeditionLanding {
  return {
    id: "l-x",
    label: "Test Run",
    zoneName: "Observatories of the Still Dark",
    landedAt: 1_760_000_000_000,
    outcome: "clean",
    embers: 0,
    suppliesScrap: 0,
    chipset: false,
    plasma: 0,
    warplate: 0,
    relicDust: 0,
    relic: false,
    relicCore: 0,
    codices: 0,
    hazmat: 0,
    shots: 0,
    sciLost: 0,
    ...partial,
  };
}

describe("expedition attrition — the reckoning", () => {
  test("losses read as count, force sent, and the percentage of the force", () => {
    const a = expeditionAttrition({ sciLost: 2, scientists: 5 });
    expect(a.lost).toBe(2);
    expect(a.sent).toBe(5);
    expect(a.pct).toBe(40);
    expect(expeditionAttritionSentence({ sciLost: 2, scientists: 5 })).toBe(
      "Attrition: 2 of 5 scientists lost (40%).",
    );
  });

  test("the percentage rounds the way a commander reads it", () => {
    expect(expeditionAttrition({ sciLost: 1, scientists: 3 }).pct).toBe(33);
    expect(expeditionAttrition({ sciLost: 1, scientists: 6 }).pct).toBe(17);
  });

  test("a clean run reads an honest none — with its force named", () => {
    const a = expeditionAttrition({ sciLost: 0, scientists: 4 });
    expect(a.lost).toBe(0);
    expect(a.pct).toBe(0);
    expect(expeditionAttritionSentence({ sciLost: 0, scientists: 4 })).toBe(
      "Attrition: none — all 4 scientists came home.",
    );
  });

  test("a pre-stamp landing shows its count and invents no denominator", () => {
    const a = expeditionAttrition({ sciLost: 3 });
    expect(a.lost).toBe(3);
    expect(a.sent).toBe(null);
    expect(a.pct).toBe(null);
    expect(expeditionAttritionSentence({ sciLost: 3 })).toBe("Attrition: 3 scientists lost.");
    expect(expeditionAttritionSentence({ sciLost: 0 })).toBe(
      "Attrition: none — the whole team came home.",
    );
  });

  test("the report body carries the haul and the same attrition sentence", () => {
    const l = landing({ embers: 41, warplate: 2, sciLost: 2, scientists: 5, outcome: "mauled" });
    const body = expeditionReportBody(l);
    expect(body.includes("Came home mauled — the take was cut hard.")).toBe(true);
    expect(body.includes("+41 Embers")).toBe(true);
    expect(body.includes("+2 Warplate")).toBe(true);
    expect(body.includes(expeditionAttritionSentence(l))).toBe(true);
  });

  test("an empty, bloodless run says both plainly", () => {
    const body = expeditionReportBody(landing({ sciLost: 0, scientists: 2 }));
    expect(body.includes("Brought nothing home.")).toBe(true);
    expect(body.includes("Attrition: none — all 2 scientists came home.")).toBe(true);
  });
});
