// SMALL WIRES (Nov 9 2026) — wires 2 + 3, source-pinned in the house
// style (walkthroughs.test.ts, exit-law.test.ts): the seams are UI
// wiring, so the pins read the sources and hold the shape.
//
// WIRE 2 — THE TRADING POST'S BOUNDED WAIT: the storefront's buy
// paths have ridden game/checkout-timeout.ts since the storefront
// timeout build; the Post's marketBuyFn path through play.tsx's act()
// was unbounded — an eternal stall was an eternal busy, and the busy
// swallows the whole shell. The pin: the onBuy call site (and only
// the buy — list/cancel/claim/craft/medpack keep their own shape)
// wraps the call in the SAME helper, translates the bound into the
// Post's own honest catalogue line, and the line exists in all five
// catalogues saying the buy MAY still land (never "nothing charged" —
// a landed Post buy spends Embers).
//
// WIRE 3 — THE STORY VETO: standing cards wait while the prologue
// owns the screen (storyOpen). The Debrief and the settings beat
// already honored the flag; the convicted card was the first-run
// feedback banner (FirstRunNudge), which stood over the served film
// for its whole frame (serve-fix drive, Nov 9 ~00:05). The pins: the
// banner reads storyOpen at RENDER and returns null while it stands
// (hidden, NOT dismissed — its standing state is untouched, so it
// presents when the story closes); the shell's other standing card
// (the notification ask) is gated on the same flag; the walkthrough
// float re-checks the story at render like the settings beat does.
// The queue discipline is untouched: debriefStanding still folds
// into the walkthrough gate beside storyOpen (first-come-stands).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");

const play = read("../../routes/play.tsx");
const host = read("../../components/tutorial/TutorialHost.tsx");
const store = read("./ui-store.ts");

describe("small wires 2 — the Trading Post's bounded wait", () => {
  test("play.tsx imports the shared checkout-timeout helper (no fork)", () => {
    expect(play).toContain('from "../game/checkout-timeout"');
    expect(play).toContain("withCheckoutTimeout");
    expect(play).toContain("isCheckoutTimeout");
  });

  test("the market buy call site — and only the buy — rides the bound", () => {
    expect(play).toContain("withCheckoutTimeout(marketBuyFn(");
    // The neighbouring Post actions keep their unbounded shape (the
    // wire named the buy path; the rest are named-not-done).
    expect(play).not.toContain("withCheckoutTimeout(marketCancelFn(");
    expect(play).not.toContain("withCheckoutTimeout(marketListFn(");
    expect(play).not.toContain("withCheckoutTimeout(claimRewardsFn(");
  });

  test("the bound becomes the Post's own honest line, in the action's refusal shape", () => {
    expect(play).toContain('t("market.buyTooSlow"');
    expect(play).toContain("the buy may still land");
  });

  test("market.buyTooSlow exists in all five catalogues and never claims nothing was charged", () => {
    for (const lang of ["en", "es", "pt-BR", "ru", "fa"]) {
      const cat = read(`../i18n/langs/${lang}.ts`);
      expect(cat).toContain('"market.buyTooSlow"');
    }
    const en = read("../i18n/langs/en.ts");
    const line = en.split("\n").find((l) => l.includes('"market.buyTooSlow"')) ?? "";
    expect(line).toContain("may still land");
    expect(line).not.toContain("nothing was charged");
  });
});

describe("small wires 3 — the story veto on standing cards", () => {
  test("the feedback banner reads storyOpen at render and waits while the story stands", () => {
    const nudgeAt = play.indexOf("function FirstRunNudge");
    expect(nudgeAt).toBeGreaterThan(-1);
    const nudge = play.slice(nudgeAt, nudgeAt + 1800);
    expect(nudge).toContain("useTutorial()");
    expect(nudge).toContain("if (storyOpen) return null;");
    // Waiting is not dismissal: the banner's standing state and its
    // dismiss door are untouched by the veto.
    expect(nudge).not.toContain("setFirstRunNotice(false)");
    expect(play).toContain("onDismiss={dismissNudge}");
  });

  test("the shell's notification ask is gated on the same flag", () => {
    expect(play).toContain("notifAskOpen && !storyOpen");
    expect(play).toContain("const { storyOpen } = useTutorial();");
  });

  test("the walkthrough float re-checks the story at render (the settings beat's discipline)", () => {
    expect(host).toContain("walk && storyPhase === null && !prologueReplayOpen");
    // …and the settings beat's own render veto still stands beside it.
    expect(host).toContain("settingsBeatOpen &&");
    expect(host).toContain("storyPhase === null &&");
  });

  test("the queue discipline is untouched: debriefStanding still folds into the gate beside storyOpen", () => {
    expect(store).toContain("blocked: blocked || state.settingsBeatOpen || state.debriefStanding");
    expect(play).toContain('tutorialSnapshot().storyOpen');
  });
});
