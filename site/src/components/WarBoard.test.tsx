import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WarBoard } from "./WarBoard";
import type { WarBoardPostings } from "../game/war/war-board";

const NOW = 1_000_000_000_000;

const postings: WarBoardPostings = {
  fights: [
    {
      battleId: "b1", kind: "rally", zoneName: "Ember Flats",
      attackerName: "My Colony", defenderName: "The Chorus", mySide: "attacker",
      attackerHealth01: 0.75, defenderHealth01: 0.4, myHealth01: 0.75, foeHealth01: 0.4,
      balance01: 0.65, myHeroNames: ["Azazel"], aidAwaiting: 1, startedAt: NOW - 1000,
    },
  ],
  calls: [{ battleId: "b1", zoneName: "Ember Flats", callerName: "The Chorus", callerSide: "defender", mine: false }],
  reinforcements: [
    { battleId: "b1", zoneName: "Ember Flats", responderName: "Ally Colony", troops: 40, status: "locked", arrivalAt: NOW + 600_000 },
  ],
  recent: [
    { battleId: "r1", zoneName: "Ashen Reach", attackerName: "My Colony", defenderName: "The Chorus", outcome: "won", endedAt: NOW - 5000 },
  ],
};

describe("WarBoard — the glance", () => {
  test("a fight posting shows the matchup, both percentages, the balance, and his heroes", () => {
    const html = renderToStaticMarkup(
      createElement(WarBoard, { postings, now: NOW, onSelect: () => {}, onSelectRecent: () => {}, onOpenArena: () => {} }),
    );
    expect(html).toContain("My Colony vs The Chorus");
    expect(html).toContain("My Colony 75%");
    expect(html).toContain("The Chorus 40%");
    expect(html).toContain("width:65%");
    expect(html).toContain("Winning");
    expect(html).toContain("Azazel");
    expect(html).toContain("Ember Flats");
  });

  test("calls, reinforcements, recent, and the arena door all post", () => {
    const html = renderToStaticMarkup(
      createElement(WarBoard, { postings, now: NOW, onSelect: () => {}, onSelectRecent: () => {}, onOpenArena: () => {} }),
    );
    expect(html).toContain("war-board-calls");
    expect(html).toContain("The Chorus");
    expect(html).toContain("war-board-reinforcements");
    expect(html).toContain("Ally Colony");
    expect(html).toContain("40 troops");
    expect(html).toContain("war-board-recent");
    expect(html).toContain("Won");
    expect(html).toContain("war-board-arena-door");
  });

  test("no arena door is painted when the host hands none in — never a dead button", () => {
    const html = renderToStaticMarkup(
      createElement(WarBoard, { postings, now: NOW, onSelect: () => {} }),
    );
    expect(html).not.toContain("war-board-arena-door");
    // Recent rows stand as reads without the report door.
    expect(html).toContain("war-board-recent-row");
  });

  test("a quiet board still stands with its name and the quiet line", () => {
    const html = renderToStaticMarkup(
      createElement(WarBoard, {
        postings: { fights: [], calls: [], reinforcements: [], recent: [] },
        now: NOW,
        onSelect: () => {},
      }),
    );
    expect(html).toContain("war-board");
    expect(html).toContain("No fights on your fronts.");
  });
});
