// OriginBackBar.test.tsx — the Origin Law's back control (owner
// 2026-10-24): one control, two skins. The bar skin rides the shell's
// header area on scroll pages; the pill skin rides the World stage's
// door cluster. Both must name the destination, carry the origin-back
// testid the driven journeys tap, and stand at the 44px tap floor.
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
  test("the bar skin names its destination and carries the tap floor", () => {
    const html = render();
    expect(html.includes('data-testid="origin-back"')).toBe(true);
    expect(html.includes("Back to World")).toBe(true);
    expect(html.includes("min-h-[44px]")).toBe(true);
  });

  test("the pill skin is the same control in the stage's dress", () => {
    const html = render("pill");
    expect(html.includes('data-testid="origin-back"')).toBe(true);
    expect(html.includes("Back to World")).toBe(true);
    expect(html.includes("min-h-[48px]")).toBe(true);
    expect(html.includes("rounded-full")).toBe(true);
  });
});
