// dials-widen pins (owner, Nov 10 2026 — "widen the dials to every
// surface" + the down amendment: floor 0.2, type the number himself).
//
// These pins hold the WIRING: the one shared application point in
// app.css, the type-in boxes in Settings, and the no-"Normal" shape
// of the size dials. The BEHAVIOUR (computed sizes actually moving
// at phone size, per surface) is proven by the crew's drive, not by
// these strings — the checkpoint names both.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(HERE, "../styles/app.css"), "utf8");
const sheet = readFileSync(join(HERE, "shell/SettingsSheet.tsx"), "utf8");
const panel = readFileSync(join(HERE, "ui/Panel.tsx"), "utf8");

describe("dials widen — the shared application point", () => {
  test("the token block is scoped to the shell + the sheets + the corner floats, at design base 1", () => {
    expect(css).toContain(".app-shell,\n.sheet-backdrop,");
    expect(css).toContain('[data-testid="walkthrough-card-float"]');
    expect(css).toContain('[data-testid="tutorial-card-float"]');
    expect(css).toContain("--hud-s: calc(var(--hud-s-base) * var(--hud-dial, 1));");
    expect(css).toContain("--hud-ts: calc(var(--hud-ts-base) * var(--hud-text-dial, 1));");
  });

  test("the fold-in (Nov 10 2026): the language gate is a named root of the same block", () => {
    // The retired text-size preset's root scale reached the gate;
    // the dial reaches it now, through this scope — and the preset's
    // own rules are deleted, so text is priced exactly once.
    expect(css).toContain(".sheet-backdrop,\n.i18n-gate,");
    expect(css).toContain('.i18n-gate [class~="text-[11px]"]');
    expect(css).toContain(".i18n-gate .eyebrow,");
    expect(css).not.toContain('html[data-text-size="large"] {');
    expect(css).not.toContain('html[data-text-size="larger"] {');
  });

  test("the type scale and the literal-px words ride the text dial", () => {
    expect(css).toContain("--text-sm: calc(0.875rem * var(--hud-ts));");
    expect(css).toContain("--text-2xl: calc(1.5rem * var(--hud-ts));");
    expect(css).toContain('[class~="text-[11px]"]');
    expect(css).toContain("font-size: calc(11px * var(--hud-ts));");
    expect(css).toContain('[class~="text-[13px]"]');
  });

  test("shell geometry rides the box dial with the 44px hit-area floor", () => {
    expect(css).toContain("--spacing-ribbon: max(2.75rem, calc(3.5rem * var(--hud-s)));");
    expect(css).toContain("--spacing-nav: max(2.75rem, calc(4rem * var(--hud-s)));");
    // The tap tokens themselves are never re-priced by the block:
    // the block must not touch --spacing-tap at all.
    const block = css.slice(css.indexOf("THE DIALS GO EVERYWHERE"), css.indexOf("THE HOT SWITCH"));
    expect(block).not.toContain("--spacing-tap:");
  });

  test("the Panel's padding is the dial's, and the banner bleed matches it", () => {
    expect(panel).toContain("dial-panel");
    expect(css).toContain(".dial-panel { padding: calc(0.75rem * var(--hud-s, 1)); }");
    expect(css).toContain(".dial-banner-bleed { margin: calc(-0.75rem * var(--hud-s, 1)); }");
  });

  test("the bespoke module plates ride the same dial (.dial-plate)", () => {
    expect(css).toContain(".dial-plate { padding: calc(1rem * var(--hud-s, 1)); }");
    // Spot-pins on the heaviest bespoke pages: if a page rebuild ever
    // drops the class, the dial's reach silently shrinks — fail here.
    for (const rel of ["AlliancePanel.tsx", "TradingPostTab.tsx", "TroopsTab.tsx", "SanctuaryTab.tsx"]) {
      const src = readFileSync(join(HERE, rel), "utf8");
      expect(src).toContain("dial-plate");
    }
  });

  test("the ground's diet block is untouched (its bases still stand)", () => {
    expect(css).toContain(".ground-hud {\n  --hud-s-base: 1;");
    expect(css).toContain("--hud-s-base: 0.84;");
  });
});

describe("dials widen — Settings shape", () => {
  test("both size dials carry a type-in box, synced to the same setters", () => {
    expect(sheet).toContain('testid="settings-hud-scale-input"');
    expect(sheet).toContain('testid="settings-hud-text-input"');
    expect(sheet).toContain("onCommit={setDeviceHudScale}");
    expect(sheet).toContain("onCommit={setDeviceHudText}");
  });

  test("the sliders read their range from the device constants (floor 0.2)", () => {
    expect(sheet).toContain("min={HUD_SCALE_MIN}");
    expect(sheet).toContain("min={HUD_TEXT_MIN}");
    // The only min={0.7} left in the sheet is the movement stick's
    // own floor — the HUD text dial's old 0.7 floor is gone.
    expect(sheet.split("min={0.7}").length - 1).toBe(1);
  });

  test("no preset named Normal/Large/Larger hangs on the size dials", () => {
    // The size dials present as plain numbers (slider + type-in box)
    // — the pin fails if preset words ever attach to a hud dial key.
    expect(sheet).not.toContain("hudScaleNormal");
    expect(sheet).not.toContain("hudTextNormal");
    expect(sheet).not.toContain("hudScaleLarge");
    expect(sheet).not.toContain("hudTextLarge");
  });

  test("the fold-in (Nov 10 2026): no fifth text control stands in Settings", () => {
    // The Interface-text-size preset control was folded into the HUD
    // text dial (owner: "Fold it into the dials too"). The sheet must
    // not reference the retired control, its setter or its keys.
    expect(sheet).not.toContain("settings.textSize");
    expect(sheet).not.toContain("setDeviceTextSize");
    expect(sheet).not.toContain('data-testid="settings-text-size"');
  });
});
