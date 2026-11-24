// THE COMMAND OVERVIEW — wiring + render (Nov 23 2026).
// Pins: (1) the board is mounted on the Cradle screen — the command
// center — above the old timer board, with the Trading Post door
// wired to the market tab; (2) rendered from a stocked state, the
// board shows the OUT team, the LANDED team's yields spelled out, a
// working research job, an idle bench line in plain words, and the
// WAITING balance with its claim door; (3) a bare colony renders its
// empty truths instead of silence.
// Style follows the house guard-clean pattern: includes()/toBe only.
// Run: bun test site/src/components/command-overview-wiring.test.ts
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { readFileSync } from "node:fs";
import CommandOverview from "./CommandOverview";
import { newGame } from "../game/engine";
import type { GameState } from "../game/types";

const NOW = 1_760_000_000_000;
const H = 3_600_000;
const plain = (html: string): string => html.replace(/&amp;/g, "&");
const noop = () => {};

function stocked(): GameState {
  const s = newGame("Overview Render", "watchers", NOW);
  s.resources.supplies = 100_000;
  s.resources.embers = 100_000;
  s.scientists = 50;
  return s;
}

function render(state: GameState): string {
  return plain(
    renderToString(
      createElement(CommandOverview, {
        state,
        now: NOW,
        onNavigate: noop,
        onOpenTradingPost: noop,
      }),
    ),
  );
}

describe("Command Overview — wiring", () => {
  test("the Cradle screen mounts the board with the Trading Post door on the market tab", () => {
    const src = readFileSync(new URL("./screens/CradleScreen.tsx", import.meta.url), "utf8");
    expect(src.includes("<CommandOverview")).toBe(true);
    expect(src.includes('onOpenTradingPost={() => onNavigate("market")}')).toBe(true);
    // The board stands ABOVE the old timer board in the business column.
    expect(src.indexOf("<CommandOverview")).toBeLessThan(src.indexOf("<CradleOverview"));
  });
});

describe("Command Overview — render", () => {
  test("a stocked colony: out, landed with yields, working, idle, waiting — all on one board", () => {
    const s = stocked();
    s.expeditions.push({
      id: "e-out", zoneId: "observatories", label: "Dust Team", assignedScientists: 2,
      suppliesCost: 0, startedAt: NOW, durationMs: 6 * H, status: "out",
    });
    s.expeditionLandings = [{
      id: "l-1", label: "First Light", zoneName: "Observatories of the Still Dark",
      landedAt: NOW - H, outcome: "clean", embers: 41, suppliesScrap: 5, chipset: false,
      plasma: 0, warplate: 2, relicDust: 3, relic: false, relicCore: 0, codices: 2,
      hazmat: 0, shots: 0, sciLost: 0,
    }];
    s.researchJobs.push({ id: "rj1", techId: "w1", leaderId: "l1", startedAt: NOW, durationMs: 6 * H, status: "researching" });
    s.unclaimedRewards = 350;
    s.unclaimedRewardCount = 2;

    const html = render(s);
    expect(html.includes('data-testid="command-overview"')).toBe(true);
    // OUT: the team, its ground, its scientists.
    expect(html.includes("Dust Team")).toBe(true);
    expect(html.includes("Observatories of the Still Dark")).toBe(true);
    // LANDED: the yields spelled out, one line each.
    expect(html.includes("First Light")).toBe(true);
    expect(html.includes("Came home clean.")).toBe(true);
    expect(html.includes("+41 Embers")).toBe(true);
    expect(html.includes("+3 Relic Dust")).toBe(true);
    expect(html.includes("+2 Warplate")).toBe(true);
    expect(html.includes("+2 Codices")).toBe(true);
    // WORKING: the research job stands; the bench stands idle, plainly.
    expect(html.includes("Research:")).toBe(true);
    expect(html.includes("The Bench stands idle — no jobs queued.")).toBe(true);
    // WAITING: the balance and the claim door.
    expect(html.includes("350 Embers waiting at the Trading Post")).toBe(true);
    expect(html.includes('data-testid="co-waiting-claim"')).toBe(true);
    // MOVING stands even when empty.
    expect(html.includes("Nothing on the move")).toBe(true);
  });

  test("a bare colony: every section tells its empty truth", () => {
    const html = render(stocked());
    expect(html.includes("No teams out. Every team is home.")).toBe(true);
    expect(html.includes("No teams have landed yet.")).toBe(true);
    expect(html.includes("The Lab stands idle")).toBe(true);
    expect(html.includes("The Armory stands idle")).toBe(true);
    expect(html.includes("The Shipyards stand idle")).toBe(true);
    expect(html.includes("Nothing waiting for you.")).toBe(true);
    expect(html.includes("Nothing on the move")).toBe(true);
  });

  test("a mauled landing names the loss — scientists lost stand on the board", () => {
    const s = stocked();
    s.expeditionLandings = [{
      id: "l-2", label: "Hard Road", zoneName: "The Dust Lands", landedAt: NOW - H,
      outcome: "mauled", embers: 9, suppliesScrap: 0, chipset: false, plasma: 0,
      warplate: 0, relicDust: 0, relic: false, relicCore: 0, codices: 0,
      hazmat: 0, shots: 0, sciLost: 3,
    }];
    const html = render(s);
    expect(html.includes("Came home mauled — the take was cut hard.")).toBe(true);
    expect(html.includes("3 scientists lost")).toBe(true);
    expect(html.includes("+9 Embers")).toBe(true);
  });
});
