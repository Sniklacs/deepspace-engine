// cradle-advance.test.ts — the advance bar tells the truth (owner finding,
// Nov 3 2026). A maxed account (every domain at L10) was shown "Not yet —
// the next advance costs 145 Embers and 440 insight" while holding ~100k of
// both: the price was never the refusal — the COMPLETION was, and the bar's
// single price-reason could not say so. These pins hold the classification
// (ready / short / complete), the pick (never a topped-out line), and the
// shortfall ledger (NEED · HAVE · SHORT per short purse, shared by the bar
// and the slot sheet).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { nextAdvance } from "../game/cradle-slots";
import { engineHelpers } from "../game/client-utils";
import type { GameState } from "../game/types";
import type { T } from "../game/i18n/types";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");

function stateWith(
  levels: Partial<Record<string, number>>,
  embers: number,
  insight: number,
): GameState {
  return {
    deployedDomains: {
      weaponry: 0,
      agriculture: 0,
      economy: 0,
      industry: 0,
      logistics: 0,
      ...levels,
    },
    resources: { embers },
    insight,
    techsResearched: [],
  } as unknown as GameState;
}

const ALL_MAXED = { weaponry: 10, agriculture: 10, economy: 10, industry: 10, logistics: 10 };

describe("nextAdvance — the bar's classification", () => {
  test("a maxed Cradle is COMPLETE, not 'not yet' (Hans's account)", () => {
    const adv = nextAdvance(stateWith(ALL_MAXED, 99_935, 100_240));
    expect(adv.allMaxed).toBe(true);
    expect(adv.affordable).toBe(false);
  });

  test("the old lie, pinned as arithmetic: at L10 the cheapest ghost advance costs exactly 145 / 440", () => {
    // The number Hans was quoted as a PRICE is deployCost at the cap for a
    // base-12/40 domain (12×11×1.1 = 145, 40×11 = 440). It exists only as a
    // costing artifact — no advance stands behind it.
    const adv = nextAdvance(stateWith(ALL_MAXED, 99_935, 100_240));
    expect(adv.cost).toEqual({ embers: 145, insight: 440 });
  });

  test("one open line at L9 with full purses is READY, picked, and priced for L10", () => {
    const adv = nextAdvance(stateWith({ ...ALL_MAXED, agriculture: 9 }, 99_935, 100_240));
    expect(adv.allMaxed).toBe(false);
    expect(adv.affordable).toBe(true);
    expect(adv.slot.id).toBe("agriculture");
    expect(adv.cost).toEqual({ embers: 132, insight: 400 });
  });

  test("the pick is never a topped-out line, even when it is the cheapest ghost", () => {
    // Only Economy can still advance; the stores are empty. The bar must
    // point at Economy's real price, not a maxed line's cheaper ghost price.
    const adv = nextAdvance(stateWith({ ...ALL_MAXED, economy: 9 }, 0, 0));
    expect(adv.allMaxed).toBe(false);
    expect(adv.affordable).toBe(false);
    expect(adv.slot.id).toBe("economy");
    expect(adv.cost).toEqual({ embers: 132, insight: 400 });
  });

  test("a fresh Cradle with empty stores is SHORT, not complete", () => {
    const adv = nextAdvance(stateWith({}, 0, 0));
    expect(adv.allMaxed).toBe(false);
    expect(adv.affordable).toBe(false);
    // cheapest real first advance: a base-12/40 domain at L0 → 13 / 40
    expect(adv.cost).toEqual({ embers: 13, insight: 40 });
  });
});

// A translator stub that exposes exactly what the helper asked for, in the
// catalog's own parameter names — the wording itself is pinned by the source
// pins below and the i18n parity gate.
const stubT = ((key: string, params?: Record<string, string | number>) =>
  `${key}|need=${params?.need}|have=${params?.have}|short=${params?.short}`) as unknown as T;

describe("advanceShortfall — the ledger line", () => {
  test("only the short purse is named (Embers short, Insight covered)", () => {
    const s = stateWith({}, 5, 100); // Agriculture L0 costs 13 Embers / 40 insight
    expect(engineHelpers.advanceShortfall(stubT, s, "agriculture")).toBe(
      "cradle.advanceShortEmbers|need=13|have=5|short=8",
    );
  });

  test("only the short purse is named (Insight short, Embers covered)", () => {
    const s = stateWith({}, 100, 10);
    expect(engineHelpers.advanceShortfall(stubT, s, "agriculture")).toBe(
      "cradle.advanceShortInsight|need=40|have=10|short=30",
    );
  });

  test("both purses short → both segments, NEED − HAVE = SHORT in each", () => {
    const s = stateWith({}, 0, 0);
    expect(engineHelpers.advanceShortfall(stubT, s, "agriculture")).toBe(
      "cradle.advanceShortEmbers|need=13|have=0|short=13 · cradle.advanceShortInsight|need=40|have=0|short=40",
    );
  });

  test("covered stores → null (no shortfall to name)", () => {
    const s = stateWith({}, 99_935, 100_240);
    expect(engineHelpers.advanceShortfall(stubT, s, "agriculture")).toBeNull();
  });

  test("HAVE reads floored: a fraction of an Ember buys nothing", () => {
    const s = stateWith({}, 12.9, 100);
    expect(engineHelpers.advanceShortfall(stubT, s, "agriculture")).toBe(
      "cradle.advanceShortEmbers|need=13|have=12|short=1",
    );
  });
});

describe("the surfaces carry the truth (source pins)", () => {
  const cradle = read("screens/CradleScreen.tsx");
  const sheet = read("SlotSheet.tsx");
  const en = read("../game/i18n/langs/en.ts");

  test("the bar renders COMPLETE and DRIVING states, and the ledger for SHORT", () => {
    expect(cradle.includes('t("cradle.advanceComplete"')).toBe(true);
    expect(cradle.includes('t("cradle.advanceDriving"')).toBe(true);
    expect(cradle.includes("engineHelpers.advanceShortfall")).toBe(true);
    expect(cradle.includes("nextAdvance")).toBe(true);
  });

  test("the slot sheet names a drive in flight and ledgers its money refusal", () => {
    expect(sheet.includes("engineHelpers.advanceShortfall")).toBe(true);
    expect(sheet.includes('t("cradle.advanceDriving"')).toBe(true);
  });

  test("the new strings are in the English catalogue", () => {
    for (const k of [
      "cradle.advanceComplete",
      "cradle.advanceShortLead",
      "cradle.advanceShortEmbers",
      "cradle.advanceShortInsight",
      "cradle.advanceDriving",
      "cradle.advanceDrivingSub",
    ]) {
      expect(en.includes(`"${k}"`)).toBe(true);
    }
  });
});
