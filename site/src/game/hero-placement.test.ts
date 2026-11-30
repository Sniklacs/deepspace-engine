// hero-placement.test.ts — the placement matrix is the owner's dictated
// rankings (design/hero-placement-table.md); these tests pin the data
// file to the doc and to the hero catalogue, so a typo'd id or a
// re-ordered list fails loudly instead of quietly mis-seating a hero on
// every profile and on the War Room wall. Assertions use includes()/toBe
// throughout (the house guard-clean style — no toContain matchers).
import { describe, expect, test } from "bun:test";
import {
  HERO_PLACEMENT,
  PLACEMENT_FIELDS,
  placementDepth,
  placementFieldLabel,
  recommendedFieldsFor,
} from "./hero-placement";
import { HERO_DEFS } from "./heroes-data";
import { makeT } from "./i18n/translate";

const t = makeT("en");

describe("HERO_PLACEMENT — the matrix, pinned to the design doc", () => {
  test("field depths are the doc's ladder lengths", () => {
    expect(placementDepth("lab")).toBe(7);
    expect(placementDepth("barracks")).toBe(5);
    expect(placementDepth("logistics")).toBe(6);
    expect(placementDepth("exploration")).toBe(5);
    expect(placementDepth("sanctuary")).toBe(2);
    expect(placementDepth("helm")).toBe(10);
  });

  test("the Beachhead carries no rankings yet — it is absent, not zeroed", () => {
    expect((PLACEMENT_FIELDS as readonly string[]).includes("beachhead")).toBe(false);
    expect(Object.keys(HERO_PLACEMENT).length).toBe(6);
  });

  test("every ranked id is a real hero, no hero twice in one field", () => {
    const defIds = new Set(HERO_DEFS.map((h) => h.id));
    for (const f of PLACEMENT_FIELDS) {
      const list = HERO_PLACEMENT[f];
      expect(new Set(list).size).toBe(list.length);
      for (const id of list) expect(defIds.has(id)).toBe(true);
    }
  });

  test("every one of the 17 heroes ranks somewhere", () => {
    const ranked = new Set<string>();
    for (const f of PLACEMENT_FIELDS) for (const id of HERO_PLACEMENT[f]) ranked.add(id);
    expect(ranked.size).toBe(17);
    for (const def of HERO_DEFS) expect(ranked.has(def.id)).toBe(true);
  });

  test("the doc's worked example holds: Vesper — Lab #3, Exploration #2", () => {
    expect(HERO_PLACEMENT.lab[2]).toBe("vesper-syllabus");
    expect(HERO_PLACEMENT.exploration[1]).toBe("vesper-syllabus");
  });
});

describe("recommendedFieldsFor — best first, rank with depth", () => {
  test("Keeper Mend: three fields, the two #1s first (doc column order breaks the tie)", () => {
    const recs = recommendedFieldsFor("keeper-mend");
    expect(recs.length).toBe(3);
    expect(recs[0].field).toBe("lab");
    expect(recs[0].rank).toBe(1);
    expect(recs[0].depth).toBe(7);
    expect(recs[1].field).toBe("sanctuary");
    expect(recs[1].rank).toBe(1);
    expect(recs[1].depth).toBe(2);
    expect(recs[2].field).toBe("logistics");
    expect(recs[2].rank).toBe(4);
    expect(recs[2].depth).toBe(6);
  });

  test("Vesper: Exploration #2 outranks Lab #3 — sorted by rank, not by field", () => {
    const recs = recommendedFieldsFor("vesper-syllabus");
    expect(recs.length).toBe(2);
    expect(recs[0].field).toBe("exploration");
    expect(recs[0].rank).toBe(2);
    expect(recs[0].depth).toBe(5);
    expect(recs[1].field).toBe("lab");
    expect(recs[1].rank).toBe(3);
    expect(recs[1].depth).toBe(7);
  });

  test("an unranked / unknown hero gets no recommendations", () => {
    expect(recommendedFieldsFor("no-such-hero").length).toBe(0);
  });
});

describe("placementFieldLabel — the player's own field names", () => {
  test("the five appointable fields reuse the Appoint picker's catalogue names", () => {
    expect(placementFieldLabel(t, "lab")).toBe("the Lab");
    expect(placementFieldLabel(t, "barracks")).toBe("the Barracks");
    expect(placementFieldLabel(t, "exploration")).toBe("Exploration");
    expect(placementFieldLabel(t, "sanctuary")).toBe("the Samitra Sanctuary");
    expect(placementFieldLabel(t, "helm")).toBe("the Helm");
  });

  test("logistics & war strategy carries the owner's category name", () => {
    expect(placementFieldLabel(t, "logistics")).toBe("Logistics & War Strategy");
  });
});
