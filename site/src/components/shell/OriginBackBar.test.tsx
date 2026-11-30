// OriginBackBar.test.tsx — the Origin Law's back control (owner
// 2026-10-24): one control, two skins. The bar skin rides the shell's
// header area on scroll pages; the pill skin rides the World stage's
// door cluster. Both must name the destination and carry the
// origin-back testid the driven journeys tap.
// RE-PINNED Nov 12 2026 (small-buttons pass, geometry only): the
// skins' fixed sizes (bar 44px / pill 48px) moved to THE COMPACT
// STANDARD — bar .btn-std, pill .btn-primary-std — so the pins now
// assert the standard's classes instead of the old min-h numbers.
//
// (Assertions use .includes() per the house precedent — bun:test's
// Matchers type in this tree has no toContain family.)
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import OriginBackBar from "./OriginBackBar";

const render = (variant?: "bar" | "pill") =>
  renderToStaticMarkup(
    createElement(OriginBackBar, {
      label: "Back to World",
      onBack: () => {},
      ...(variant ? { variant } : {}),
    }),
  );

describe("OriginBackBar", () => {
  test("the bar skin names its destination and wears the compact standard", () => {
    const html = render();
    expect(html.includes('data-testid="origin-back"')).toBe(true);
    expect(html.includes("Back to World")).toBe(true);
    expect(html.includes("btn-std")).toBe(true);
  });

  test("the pill skin is the same control in the stage's dress", () => {
    const html = render("pill");
    expect(html.includes('data-testid="origin-back"')).toBe(true);
    expect(html.includes("Back to World")).toBe(true);
    expect(html.includes("btn-primary-std")).toBe(true);
    expect(html.includes("rounded-full")).toBe(true);
  });
});
