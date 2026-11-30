// MatsStoreRow.test.tsx — the Territory materials sub-stack (owner
// 2026-10-24: "a sub stack under Territory Materials so we know what
// materials we've collected and how many of them").
//
// A state holds known per-race counts; the row must show the AGGREGATE
// while folded, the PARTS while unfolded, and the two must sum equal —
// both read the one derivation in game/material-sheet, and these tests
// pin that the component really renders from it.
//
// (Assertions use .includes() + toBe per the flow-reds.test.ts precedent —
// bun:test's Matchers type in this tree has no toContain.)
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MatsStoreRow from "./MatsStoreRow";
import { territoryMaterialRows, territoryMaterialTotal } from "../../game/material-sheet";
import { RACES } from "../../game/races";
import type { GameState } from "../../game/types";

/** A state's real holdings shape: three races collected, three never met. */
const MATS: GameState["resources"]["mats"] = {
  grays: 2,
  nephilim: 0,
  draconians: 3,
  anunnaki: 0,
  ashtar: 0,
  watchers: 5,
};
const TOTAL = 10;

const renderRow = (open: boolean) =>
  renderToStaticMarkup(
    createElement(MatsStoreRow, {
      label: "Territory materials",
      sub: "each race's home region yields a unique supply",
      mats: MATS,
      defaultOpen: open,
    }),
  );

/** The markup of one sub-row, sliced out by its test id. */
const rowSegment = (html: string, raceId: string) => {
  const start = html.indexOf(`data-testid="cradle-mats-${raceId}"`);
  expect(start >= 0).toBe(true);
  return html.slice(start, start + 400);
};

describe("territory material derivation — one source of truth", () => {
  test("every race appears exactly once, in canon order, zeros honest", () => {
    const rows = territoryMaterialRows(MATS);
    expect(rows.length).toBe(RACES.length);
    expect(rows.map((r) => r.race.id).join(",")).toBe(RACES.map((r) => r.id).join(","));
    expect(rows.map((r) => r.count).join(",")).toBe("2,0,3,0,0,5");
  });

  test("the total IS the sum of the parts", () => {
    const parts = territoryMaterialRows(MATS).reduce((a, r) => a + r.count, 0);
    expect(territoryMaterialTotal(MATS)).toBe(parts);
    expect(territoryMaterialTotal(MATS)).toBe(TOTAL);
  });

  test("an untouched record reads all zeros, never undefined", () => {
    expect(territoryMaterialTotal(undefined)).toBe(0);
    expect(territoryMaterialRows(null).every((r) => r.count === 0)).toBe(true);
  });
});

describe("MatsStoreRow — the stash row as a stack", () => {
  test("folded: the aggregate shows, the parts stay folded away", () => {
    const html = renderRow(false);
    expect(html.includes('data-testid="cradle-mats-row"')).toBe(true);
    expect(html.includes('aria-expanded="false"')).toBe(true);
    expect(html.includes(`>${TOTAL}<`)).toBe(true);
    expect(html.includes('data-testid="cradle-mats-breakdown"')).toBe(false);
    expect(html.includes("The Grays")).toBe(false);
  });

  test("unfolded: every race's material with its own count, summing to the face", () => {
    const html = renderRow(true);
    expect(html.includes('aria-expanded="true"')).toBe(true);
    expect(html.includes('data-testid="cradle-mats-breakdown"')).toBe(true);
    // the face still carries the aggregate
    expect(html.includes(`>${TOTAL}<`)).toBe(true);
    // every race named, each with its own figure — zeros included
    for (const race of RACES) expect(html.includes(race.name)).toBe(true);
    expect(rowSegment(html, "grays").includes(">2<")).toBe(true);
    expect(rowSegment(html, "draconians").includes(">3<")).toBe(true);
    expect(rowSegment(html, "watchers").includes(">5<")).toBe(true);
    expect(rowSegment(html, "nephilim").includes(">0<")).toBe(true);
    expect(rowSegment(html, "anunnaki").includes(">0<")).toBe(true);
    expect(rowSegment(html, "ashtar").includes(">0<")).toBe(true);
  });
});
