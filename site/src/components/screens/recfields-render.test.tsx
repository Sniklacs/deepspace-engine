// recfields-render.test.tsx — RECOMMENDED FIELDS (owner 2026-10-24):
// the placement matrix on the hero's own box in the Heroes Hall, and
// scrawled into the War Room wall. These tests RENDER both surfaces:
// the Hall block (locked and earned cards), the pure list (one field,
// and none), and the wall's chalk scrawl + its legible reading grid.
// Style follows the house guard-clean pattern: includes()/toBe only.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import HeroesHallScreen, { RecommendedFieldsList } from "./HeroesHallScreen";
import { ChalkTableReading, ChalkTableScrawl } from "../BattleScene/OffTheWall";
import { newGame } from "../../game/engine";
import { HERO_BY_ID } from "../../game/heroes-data";
import { newHeroUnit } from "../../game/hero-xp";
import { makeT } from "../../game/i18n/translate";

const NOW = 1_700_000_000_000;
/** React escapes & in rendered HTML — read text the way a player sees it. */
const plain = (html: string): string => html.replace(/&amp;/g, "&");
const t = makeT("en");
const noop = () => {};

const freshState = () => newGame("RecFields Cradle", "draconians", NOW);

function renderHall(state = freshState()): string {
  return renderToString(createElement(HeroesHallScreen, { state, now: NOW }));
}

/** The html window of one hero's recommended-fields block. */
function blockOf(html: string, heroId: string): string {
  const at = html.indexOf(`hall-recfields-${heroId}`);
  expect(at).toBeGreaterThan(-1);
  return html.slice(at, at + 2000);
}

describe("Heroes Hall — the recommended-fields block on the hero's box", () => {
  test("a locked hero's card carries the block (players plan before they earn)", () => {
    const html = renderHall();
    const block = blockOf(html, "keeper-mend");
    expect(block.includes("Recommended fields")).toBe(true);
    // Keeper Mend: Lab #1 of 7, Sanctuary #1 of 2, Logistics #4 of 6
    expect(block.includes("#1 of 7")).toBe(true);
    expect(block.includes("#1 of 2")).toBe(true);
    expect(block.includes("#4 of 6")).toBe(true);
  });

  test("best first: Mend's two #1s lead, the #4 follows; ties in doc column order", () => {
    const block = blockOf(renderHall(), "keeper-mend");
    const lab = block.indexOf("#1 of 7");
    const sanc = block.indexOf("#1 of 2");
    const logi = block.indexOf("#4 of 6");
    expect(lab).toBeGreaterThan(-1);
    expect(sanc).toBeGreaterThan(lab);
    expect(logi).toBeGreaterThan(sanc);
  });

  test("Vesper measures against two ladders: Exploration #2 of 5 before Lab #3 of 7", () => {
    const block = blockOf(renderHall(), "vesper-syllabus");
    const expl = block.indexOf("#2 of 5");
    const lab = block.indexOf("#3 of 7");
    expect(expl).toBeGreaterThan(-1);
    expect(lab).toBeGreaterThan(expl);
    expect(block.includes("Exploration")).toBe(true);
  });

  test("an earned hero's card carries the same block", () => {
    const state = freshState();
    state.earnedHeroes = [newHeroUnit(HERO_BY_ID["keeper-mend"]!, "hero_haul_10", NOW)];
    const html = renderHall(state);
    expect(html.includes('data-testid="hall-hero-keeper-mend"')).toBe(true);
    const block = blockOf(html, "keeper-mend");
    expect(block.includes("#1 of 7")).toBe(true);
  });
});

describe("RecommendedFieldsList — the pure list", () => {
  test("a hero ranked in only one field shows exactly that one line", () => {
    const html = renderToString(
      createElement(RecommendedFieldsList, {
        recs: [{ field: "exploration", rank: 2, depth: 5 }],
        t,
      }),
    );
    expect(html.includes("Recommended fields")).toBe(true);
    expect(html.includes("Exploration")).toBe(true);
    expect(html.includes("#2 of 5")).toBe(true);
    expect(html.includes("#3 of")).toBe(false);
  });

  test("no ranks — no block, no empty box", () => {
    const html = renderToString(createElement(RecommendedFieldsList, { recs: [], t }));
    expect(html).toBe("");
  });
});

describe("The War Room wall — the chalk table", () => {
  test("the scrawl is on the wall: every field, names in rank order, no beachhead", () => {
    const html = plain(renderToString(createElement(ChalkTableScrawl, { t, onTap: noop })));
    expect(html.includes('data-testid="wall-chalk-table"')).toBe(true);
    for (const label of ["the Lab", "the Barracks", "Logistics & War Strategy", "Exploration", "the Samitra Sanctuary", "the Helm"]) {
      expect(html.includes(label)).toBe(true);
    }
    expect(html.includes("Beachhead")).toBe(false);
    // the Lab line reads in rank order: Mend before Vesper
    const mend = html.indexOf(HERO_BY_ID["keeper-mend"]!.name);
    const vesper = html.indexOf(HERO_BY_ID["vesper-syllabus"]!.name);
    expect(mend).toBeGreaterThan(-1);
    expect(vesper).toBeGreaterThan(mend);
  });

  test("the reading view is the full grid, with its exit", () => {
    const html = plain(renderToString(createElement(ChalkTableReading, { t, onClose: noop })));
    expect(html.includes('data-testid="wall-table-reading"')).toBe(true);
    expect(html.includes('data-testid="wall-table-close"')).toBe(true);
    for (const label of ["the Lab", "Logistics & War Strategy", "the Helm"]) {
      expect(html.includes(label)).toBe(true);
    }
    expect(html.includes(HERO_BY_ID["keeper-mend"]!.name)).toBe(true);
    expect(html.includes(HERO_BY_ID["tiamat"]!.name)).toBe(true);
    expect(html.includes(HERO_BY_ID["ohya"]!.name)).toBe(true);
    expect(html.includes("Beachhead")).toBe(false);
  });
});
