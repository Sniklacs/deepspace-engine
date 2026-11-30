// research-go-buttons.test.ts — regression pins for THE BUTTON IS ALWAYS
// THERE (owner, Oct 20 2026) applied to the research gates: Barracks tier
// locks, the Armory hub/family/plasma gates, Lab deploys, and the Cradle
// advance. Every gate keeps its button, explains in one line, and carries
// a Go button that lands on the exact Lab research card (id anchor +
// goToLabAnchor). Source-pins follow the PlanetSheet.test.ts precedent.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const researchViews = read("ResearchViews.tsx");
const troops = read("TroopsTab.tsx");
const play = read("../routes/play.tsx");
const cradle = read("screens/CradleScreen.tsx");
const en = read("../game/i18n/langs/en.ts");

describe("Lab research anchors", () => {
  test("each gated line has a landing anchor", () => {
    expect(researchViews.includes('id="lab-muster-research"')).toBe(true);
    expect(researchViews.includes('id="lab-armory-research"')).toBe(true);
    expect(researchViews.includes('id="lab-research-tree"')).toBe(true);
    expect(researchViews.includes('id="lab-scout-probes"')).toBe(true);
    expect(play.includes('id="lab-study"')).toBe(true);
  });

  test("play has the one Go landing helper", () => {
    expect(play.includes("const goToLabAnchor = (id: string) => {")).toBe(true);
    expect(play.includes('scrollIntoView({ behavior: "smooth", block: "start" })')).toBe(true);
  });
});

describe("Barracks tier locks carry a Go", () => {
  test("TroopsTab takes onGoToResearch and renders the Go under a tier-lock hint", () => {
    expect(troops.includes("onGoToResearch?: () => void")).toBe(true);
    expect(troops.includes("TROOP_TIERS.some((tr) => hint[type] === tierLockHint(tr))")).toBe(true);
    expect(troops.includes('t("troops.goResearch", "Go to Muster research →")')).toBe(true);
    expect(play.includes('onGoToResearch={() => goToLabAnchor("lab-muster-research")}')).toBe(true);
  });
});

describe("Armory gates carry a Go", () => {
  test("hub box and locked families walk to the Armory line", () => {
    expect(play.includes('onGoToResearch={(anchor) => goToLabAnchor(anchor)}')).toBe(true);
    expect(play.includes('onGoToResearch("lab-armory-research")')).toBe(true);
    expect(play.includes('t("play.armory.goResearch", "Go to Armory research →")')).toBe(true);
  });

  test("plasma refine is never disabled for the missing tech — only for short Embers once researched", () => {
    expect(play.includes("disabled={refineKnown && r.embers < PLASMA_REFINE_EMBERS}")).toBe(true);
    // Plasma Refinement is an Armory-tree node — the Go lands on the
    // Armory section, where its card actually renders (retargeted in
    // review from the research-tree container).
    expect(play.includes('onGoToResearch("lab-armory-research")')).toBe(true);
    expect(play.includes('t("play.armory.refineHint", "Research Plasma Refinement in the Lab.")')).toBe(true);
  });
});

describe("Lab deploy shortfall explains and walks", () => {
  test("deploy button is disabled only while a program runs", () => {
    expect(play.includes("disabled={deployBusy}")).toBe(true);
    expect(play.includes("disabled={!can || deployBusy}")).toBe(false);
  });

  test("the one-line shortfall and its Go buttons are wired", () => {
    expect(play.includes('t("play.lab.deployNeedInsight"')).toBe(true);
    expect(play.includes('t("play.lab.deployNeedEmbers"')).toBe(true);
    expect(play.includes('t("play.lab.goStudy", "Go study ↑")')).toBe(true);
    expect(play.includes('t("play.lab.goEmbers", "Go earn embers →")')).toBe(true);
    expect(play.includes('onGoExpeditions={() => switchTab("expeditions")}')).toBe(true);
  });
});

describe("Cradle advance walks to the short purse", () => {
  test("Go buttons ride onNavigate to Lab / Expeditions", () => {
    expect(cradle.includes('onNavigate("lab")')).toBe(true);
    expect(cradle.includes('onNavigate("expeditions")')).toBe(true);
    expect(cradle.includes('t("cradle.goLab", "Go to the Lab →")')).toBe(true);
    expect(cradle.includes('t("cradle.goEmbers", "Go earn embers →")')).toBe(true);
  });
});

describe("new strings are in the English catalogue", () => {
  test("play.* and cradle.* keys exist in en", () => {
    for (const k of [
      "play.armory.goResearch", "play.armory.refineHint", "play.armory.goToResearch",
      "play.lab.deployNeedInsight", "play.lab.deployNeedEmbers", "play.lab.goStudy", "play.lab.goEmbers",
      "cradle.goLab", "cradle.goEmbers",
    ]) {
      expect(en.includes(`"${k}"`)).toBe(true);
    }
  });
});
