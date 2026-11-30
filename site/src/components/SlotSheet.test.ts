// SlotSheet.test.ts — regression for the owner's fresh-account crash
// (Oct 24 2026, live on test a5adeec): on the Exploration page he tapped
// the Cradle plate's WORKSHOP tile and the whole app fell to the error
// boundary — "Cannot read properties of undefined (reading
// 'description')". Root: SlotSheet cast every CradleSlotId to DomainId
// and read DOMAIN_BY_ID[slot].description; the Workshop slot's domain is
// null BY DESIGN (cradle-slots.ts), so the lookup missed and the render
// threw. These tests RENDER the sheet with a genuine fresh state
// (engine.newGame) for every slot on the plate — the workshop must render
// its own honest body, and no slot may throw.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import SlotSheet from "./SlotSheet";
import { newGame } from "../game/engine";
import { CRADLE_SLOTS } from "../game/cradle-slots";
import type { CradleSlotId } from "../game/cradle-slots";

const fresh = () => newGame("Regression Cradle", "draconians", 1_700_000_000_000);
const noop = () => {};

function renderSheet(slot: CradleSlotId): string {
  return renderToString(
    createElement(SlotSheet, { state: fresh(), slot, onClose: noop, onDeploy: noop }),
  );
}

describe("SlotSheet — every plate slot renders on a fresh state", () => {
  test("no slot on the plate throws", () => {
    for (const s of CRADLE_SLOTS) {
      renderSheet(s.id); // a throw here fails the test — that is the assertion
    }
  });

  test("the Workshop tile's sheet renders the workshop's own body", () => {
    const html = renderSheet("workshop");
    // the slot-label convention's description (tile.workshopDesc, all 5 langs)
    expect(html.includes("Everyday gear, forged with Supplies.")).toBe(true);
    // its holdings, not domain machinery: kits held + the kit ledger
    expect(html.includes("Kits held")).toBe(true);
    expect(html.includes("Medical kit")).toBe(true);
    expect(html.includes("Alloy")).toBe(true);
    // and never a domain "Level" subtitle — the tile counts kits, not levels
    expect(html.includes("Level 0")).toBe(false);
  });

  test("a domain slot still renders its domain body", () => {
    const html = renderSheet("weaponry");
    expect(html.includes("Effect now")).toBe(true);
  });

  test("a null slot renders nothing (the closed sheet)", () => {
    const html = renderToString(
      createElement(SlotSheet, { state: fresh(), slot: null, onClose: noop, onDeploy: noop }),
    );
    expect(html).toBe("");
  });
});
