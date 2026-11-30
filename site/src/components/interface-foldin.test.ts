// interface-foldin pins (owner, Nov 10 2026 — "Fold it into the
// dials too", said of the Interface-text-size preset control the
// dials-widening crew flagged untouched).
//
// These pins hold the FOLD's wiring: one text control, the preset
// mechanism deleted end to end, and its catalogue keys gone from
// every language. The migration arithmetic is pinned in
// game/i18n/device.test.ts; the BEHAVIOUR (the control absent from
// the real sheet, a migrated record opening at its carried size,
// the typed number moving the gate's words) is proven by the
// crew's drive — the checkpoint names both.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const device = readFileSync(join(HERE, "../game/i18n/device.ts"), "utf8");
const css = readFileSync(join(HERE, "../styles/app.css"), "utf8");
const en = readFileSync(join(HERE, "../game/i18n/langs/en.ts"), "utf8");

describe("fold-in — the preset mechanism is gone from the device record", () => {
  test("no TextSize type, no setter, no attribute stamp", () => {
    expect(device).not.toContain("setDeviceTextSize");
    expect(device).not.toContain("type TextSize");
    expect(device).not.toContain('setAttribute("data-text-size"');
    expect(device).not.toContain('textSize: "normal"');
    // The one surviving lowercase read is the migration's, in
    // hudTextIn — the dead field is honoured there and nowhere else.
    expect(device).toContain("(rec as { textSize?: unknown }).textSize");
  });

  test("the migration stands in its place, at the named pencils", () => {
    expect(device).toContain("LEGACY_TEXT_SIZE_LARGE = 1.15");
    expect(device).toContain("LEGACY_TEXT_SIZE_LARGER = 1.3");
    expect(device).toContain("hudTextIn");
  });

  test("the dial's own wiring is untouched (floors, caps, application point)", () => {
    expect(device).toContain("HUD_TEXT_MIN = 0.2");
    expect(device).toContain("HUD_TEXT_MAX = 1.4");
    expect(device).toContain("HUD_SCALE_MIN = 0.2");
    expect(device).toContain("HUD_SCALE_MAX = 1.5");
    expect(device).toContain('html.style.setProperty("--hud-text-dial", String(s.hudText))');
  });
});

describe("fold-in — the preset's CSS and copy are gone", () => {
  test("no root font-size scale remains in app.css", () => {
    expect(css).not.toContain('html[data-text-size="large"] { font-size: 112.5%; }');
    expect(css).not.toContain('html[data-text-size="larger"] { font-size: 125%; }');
  });

  test("the five catalogue keys are out of the English source", () => {
    expect(en).not.toContain('"settings.textSize"');
    expect(en).not.toContain('"settings.textSizeSub"');
    expect(en).not.toContain('"settings.textSizeNormal"');
    expect(en).not.toContain('"settings.textSizeLarge"');
    expect(en).not.toContain('"settings.textSizeLarger"');
  });
});
