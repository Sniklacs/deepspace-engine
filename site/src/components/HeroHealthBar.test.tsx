import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HeroHealthBar, heroHealthBand } from "./HeroHealthBar";

describe("HeroHealthBar — the one bar", () => {
  test("bands read the standing thresholds", () => {
    expect(heroHealthBand(1)).toBe("sound");
    expect(heroHealthBand(0.65)).toBe("sound");
    expect(heroHealthBand(0.64)).toBe("hurt");
    expect(heroHealthBand(0.35)).toBe("hurt");
    expect(heroHealthBand(0.34)).toBe("critical");
    expect(heroHealthBand(0)).toBe("critical");
  });

  test("the bar carries the hero's name and his percent, fill clamped", () => {
    const html = renderToStaticMarkup(
      createElement(HeroHealthBar, { name: "Azazel", hp01: 0.42, testid: "bar" }),
    );
    expect(html).toContain("Azazel");
    expect(html).toContain("42%");
    expect(html).toContain("bg-amber-400");
    const over = renderToStaticMarkup(
      createElement(HeroHealthBar, { name: "Enki", hp01: 1.4 }),
    );
    expect(over).toContain("100%");
    expect(over).toContain("bg-emerald-400");
  });

  test("with a click the bar is a button; without one it is a read, never a dead button", () => {
    const clickable = renderToStaticMarkup(
      createElement(HeroHealthBar, { name: "Azazel", hp01: 0.2, onClick: () => {} }),
    );
    expect(clickable).toContain("<button");
    expect(clickable).toContain("bg-red-500");
    const read = renderToStaticMarkup(
      createElement(HeroHealthBar, { name: "Azazel", hp01: 0.2 }),
    );
    expect(read).not.toContain("<button");
  });
});
