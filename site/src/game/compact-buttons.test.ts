// THE COMPACT STANDARD (owner, Nov 12 2026 — "I don't like the return
// to your Avatar big button like that… I'm working with a small screen
// and big buttons everywhere.") — geometry locks, the same way
// lab-button-law.test.ts locks the Lab's looks-like-a-button law.
//
// THE STANDARD, named once: a STANDARD button is 36px tall at dial 1
// with 6×12px padding; a PRIMARY button is 40px with 8×16px; a
// floating action button is a 44px circle — and every one of them is
// priced by the device's HUD dial (calc with var(--hud-s)), so the
// owner can shrink all of them further from Settings. The classes
// live in app.css as .btn-std / .btn-primary-std / .fab-dial, beside
// .stand-chip — the backed chip the avatar's stand line now rides in
// (it printed RAW across the card beneath it on the Armory screen,
// burying the card's own stats; never raw text over content again).
//
// These pins keep the standard from quietly growing back: the
// floater's classes, the FAB cluster's dial pricing, the Cradle's
// claimed doors and chipped stand lines, the Beachhead doors, and
// the tutorial's owner-ruled exception (the big red Continue) staying
// exactly as ruled.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), "utf-8");

const css = read("../styles/app.css");
const floater = read("../components/ReturnToAvatar.tsx");
const shell = read("../components/shell/AppShell.tsx");
const cradle = read("../components/screens/CradleScreen.tsx");
const beach = read("../components/BeachheadView.tsx");
const tutorialCard = read("../components/tutorial/TutorialCard.tsx");

describe("the compact standard lives in app.css, priced by the dials", () => {
  test("the three classes carry the standard's exact geometry", () => {
    expect(css.includes(".btn-std {")).toBe(true);
    expect(css.includes("min-height: calc(2.25rem * var(--hud-s, 1))")).toBe(true); // 36px at dial 1
    expect(css.includes(".btn-primary-std {")).toBe(true);
    expect(css.includes("min-height: calc(2.5rem * var(--hud-s, 1))")).toBe(true); // 40px at dial 1
    expect(css.includes("--fab-size: calc(2.75rem * var(--hud-s, 1))")).toBe(true); // 44px circle at dial 1
    expect(css.includes(".fab-dial {")).toBe(true);
  });

  test("the stand chip is a backed plate, not raw text", () => {
    expect(css.includes(".stand-chip {")).toBe(true);
    expect(css.includes("background: rgb(0 0 0 / 0.7)")).toBe(true);
    expect(css.includes("border: 1px solid rgb(255 255 255 / 0.1)")).toBe(true);
  });

  test("the floater stands INSIDE the dial scope (it stood outside it)", () => {
    // play.tsx mounts the floater as a sibling of .app-shell; its
    // testid is named in the DIALS GO EVERYWHERE selector list —
    // without this its sizes ignored the owner's dials entirely.
    expect(css.includes('[data-testid="return-to-avatar-float"]')).toBe(true);
  });
});

describe("the ReturnToAvatar floater", () => {
  test("the stand line rides the chip and the buttons ride the standard", () => {
    expect(floater.includes('data-testid="return-to-avatar-float"')).toBe(true);
    expect(floater.includes("stand-chip text-right")).toBe(true);
    expect(floater.includes("btn-std")).toBe(true);
    expect(floater.includes("min-h-[48px]")).toBe(false);
    expect(floater.includes("min-h-[36px]")).toBe(false);
  });
});

describe("the shell FAB cluster rides the dial", () => {
  test("all four FABs are .fab-dial and the stack is priced from --fab-size", () => {
    const count = (s: string, sub: string) => s.split(sub).length - 1;
    // Four since the Rallies 📯 joined the stack (owner 2026-11-20),
    // riding the same standard on the next band up.
    expect(count(shell, "fab-dial fixed right-4")).toBe(4);
    expect(shell.includes("h-14 w-14")).toBe(false);
    expect(shell.includes("64px + var(--fab-size, 2.75rem)")).toBe(true);
    expect(shell.includes("76px + (var(--fab-size, 2.75rem) * 2)")).toBe(true);
    expect(shell.includes("88px + (var(--fab-size, 2.75rem) * 3)")).toBe(true);
  });
});

describe("the claimed surfaces (door-cleanup claim rule untouched)", () => {
  test("the Cradle's doors wear the primary standard, its stand lines the chip", () => {
    const count = (s: string, sub: string) => s.split(sub).length - 1;
    expect(count(cradle, "btn-primary-std")).toBe(4); // scene + fallback, Return + home door
    // The stand lines align LEFT since the Nov 14 2026 dock: the slot
    // stands at the stage's bottom-left corner, so the chip's text
    // follows the dock (was text-center in the centred column).
    expect(count(cradle, "stand-chip text-left")).toBe(2); // scene + fallback stand lines
    expect(count(cradle, "min-h-[48px]")).toBe(0);
  });

  test("the Beachhead's floating door stack wears the primary standard", () => {
    const count = (s: string, sub: string) => s.split(sub).length - 1;
    // the whole right-column stack: take-the-ground, forward base,
    // defenses, layers — one stack, one standard. (The ground view's
    // own in-scene controls elsewhere in this file keep their sizes;
    // that surface answers to its own dial floors, named in the
    // crew checkpoint.)
    expect(count(beach, "btn-primary-std")).toBe(4);
    expect(beach.includes('data-testid="beachhead-take-ground"')).toBe(true);
    expect(beach.includes('data-testid="beachhead-defenses-open"')).toBe(true);
  });
});

describe("the owner-ruled exception stands", () => {
  test("the tutorial's big red Continue is NOT shrunk", () => {
    expect(tutorialCard.includes('data-testid="tutorial-continue"')).toBe(true);
    expect(tutorialCard.includes("min-h-[56px]")).toBe(true);
    expect(tutorialCard.includes("bg-red-600")).toBe(true);
    expect(tutorialCard.includes("btn-std")).toBe(false);
    expect(tutorialCard.includes("btn-primary-std")).toBe(false);
  });
});
