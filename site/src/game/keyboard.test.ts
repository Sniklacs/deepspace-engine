// keyboard.test.ts — the keyboard map's shared law, pinned:
// the focus guard, the browser-chord rule, the double-tap window
// (the fire pad's own 500 ms), and the read's integrity.
import { describe, expect, test } from "bun:test";
import {
  DOUBLE_TAP_MS,
  KEYMAP_READ,
  createDoubleTapTracker,
  isBrowserChord,
  isTypingTarget,
} from "./keyboard";

describe("the focus guard", () => {
  const field = (sel: string | null, extra: Record<string, unknown> = {}) => ({
    closest: (s: string) => (sel !== null && s.includes(sel) ? {} : null),
    ...extra,
  });

  test("an input swallows the keys", () => {
    expect(isTypingTarget(field("input"))).toBe(true);
  });
  test("a textarea swallows the keys", () => {
    expect(isTypingTarget(field("textarea"))).toBe(true);
  });
  test("a select swallows the keys", () => {
    expect(isTypingTarget(field("select"))).toBe(true);
  });
  test("a child of an input is still typing (closest walks up)", () => {
    expect(isTypingTarget(field("input"))).toBe(true);
  });
  test("contentEditable swallows the keys", () => {
    expect(isTypingTarget(field(null, { isContentEditable: true }))).toBe(true);
  });
  test("an ARIA textbox swallows the keys", () => {
    expect(
      isTypingTarget(field(null, { getAttribute: (n: string) => (n === "role" ? "textbox" : null) })),
    ).toBe(true);
  });
  test("a canvas / body target does not", () => {
    expect(isTypingTarget(field(null))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(undefined)).toBe(false);
    expect(isTypingTarget("W")).toBe(false);
  });
  test("a lever does not swallow the keys (the throttle slider's focus)", () => {
    // The control that matches `closest` is a range input — it takes
    // no typed text, so the pilot's keys still answer after a drag.
    const lever = {
      closest: (s: string) => (s.includes("input") ? { type: "range" } : null),
    };
    expect(isTypingTarget(lever)).toBe(false);
    const toggle = {
      closest: (s: string) => (s.includes("input") ? { type: "checkbox" } : null),
    };
    expect(isTypingTarget(toggle)).toBe(false);
    // …while a text-typed input still stands the keys down.
    const text = {
      closest: (s: string) => (s.includes("input") ? { type: "text" } : null),
    };
    expect(isTypingTarget(text)).toBe(true);
  });
});

describe("browser chords are not game keys", () => {
  test("ctrl / alt / cmd disqualify", () => {
    expect(isBrowserChord({ ctrlKey: true })).toBe(true);
    expect(isBrowserChord({ altKey: true })).toBe(true);
    expect(isBrowserChord({ metaKey: true })).toBe(true);
  });
  test("shift alone never does (Shift+Tab is the map's own)", () => {
    expect(isBrowserChord({})).toBe(false);
    expect(isBrowserChord({ ctrlKey: false, altKey: false, metaKey: false })).toBe(false);
  });
});

describe("the double-tap tracker — the pad's own rule", () => {
  test("the window is the pad's 500 ms", () => {
    expect(DOUBLE_TAP_MS).toBe(500);
  });
  test("two presses inside the window are a double-tap", () => {
    const tr = createDoubleTapTracker();
    expect(tr.press("Space", 1000)).toBe(false);
    expect(tr.press("Space", 1400)).toBe(true);
  });
  test("two presses outside the window are not", () => {
    const tr = createDoubleTapTracker();
    expect(tr.press("Space", 1000)).toBe(false);
    expect(tr.press("Space", 1601)).toBe(false);
  });
  test("a completed double-tap consumes the pair", () => {
    const tr = createDoubleTapTracker();
    expect(tr.press("Digit1", 0)).toBe(false);
    expect(tr.press("Digit1", 200)).toBe(true);
    // a third press starts a fresh count, it is not a second double-tap
    expect(tr.press("Digit1", 300)).toBe(false);
    expect(tr.press("Digit1", 450)).toBe(true);
  });
  test("keys are tracked apart", () => {
    const tr = createDoubleTapTracker();
    expect(tr.press("Digit1", 0)).toBe(false);
    expect(tr.press("Digit2", 100)).toBe(false);
    expect(tr.press("Digit1", 200)).toBe(true);
    expect(tr.press("Digit2", 300)).toBe(true);
  });
});

describe("the read", () => {
  test("every row carries key names, a catalogue key, and plain words", () => {
    expect(KEYMAP_READ.length).toBe(16);
    for (const row of KEYMAP_READ) {
      expect(row.keys.length).toBeGreaterThan(0);
      expect(row.labelKey.startsWith("keys.")).toBe(true);
      expect(row.fallback.length).toBeGreaterThan(0);
    }
  });
  test("the map's doors all stand in the read", () => {
    const keys = KEYMAP_READ.map((r) => r.keys);
    for (const k of ["W A S D", "Shift", "Space", "E", "T", "Tab", "1 – 9", "Q", "R / F", "Esc", "V", "B", "H", "M", "Enter"]) {
      expect(keys).toContain(k);
    }
  });
});
