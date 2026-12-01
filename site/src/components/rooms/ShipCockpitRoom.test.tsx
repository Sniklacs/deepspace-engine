// SHIP COCKPIT ROOM — the Grays painting stands in the room
// (cockpit-wiring, Nov 30 2026; Hans passed the painting —
// "that's a nice cockpit"). Server markup pins what markup can:
// a Grays player stands in the real ship cockpit painting with NO
// holding-skin plate over it; a race whose painting is still owed
// keeps the labelled holding skin it stands on today.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ShipCockpitRoom from "./ShipCockpitRoom";
import type { GameState } from "../../game/types";

const has = (html: string, s: string) => expect(html.includes(s)).toBe(true);
const hasNot = (html: string, s: string) => expect(html.includes(s)).toBe(false);

function renderRoom(raceId: string, extra: Record<string, unknown> = {}): string {
  const state = { race: raceId, ...extra } as unknown as GameState;
  return renderToStaticMarkup(
    createElement(ShipCockpitRoom, {
      state,
      raceId,
      onLeave: () => {},
      onNavigate: () => {},
      onAssignField: () => {},
      onSeatStation: () => {},
      onOpenComms: () => {},
      onGetIn: () => {},
    }),
  );
}

describe("the ship cockpit's posts — the serving seats (Nov 30 2026)", () => {
  test("all four posts stand; every empty post reports plainly", () => {
    const html = renderRoom("grays");
    has(html, 'data-testid="station-pilot"');
    has(html, 'data-testid="station-gunner"');
    has(html, 'data-testid="station-engineer"');
    has(html, 'data-testid="station-logistics"');
    has(html, 'data-testid="ship-post-empty-pilot"');
    has(html, 'data-testid="ship-post-empty-gunner"');
    has(html, "GUNNER POST IS EMPTY");
    has(html, 'data-testid="ship-post-empty-engineer"');
    has(html, 'data-testid="ship-post-empty-logistics"');
  });

  test("a gunner seated in the FIT record stands named at the post — his report is gone", () => {
    const html = renderRoom("grays", {
      earnedHeroes: [{ id: "keeper-mend" }],
      vehicleFits: {
        ship: { pilotId: null, engineerId: null, gunnerId: "keeper-mend", logisticsId: null },
        buggy: { driverId: null, gunnerId: null },
      },
    });
    hasNot(html, "ship-post-empty-gunner");
    hasNot(html, "GUNNER POST IS EMPTY");
    // The other posts still report; his name stands on the stone.
    has(html, 'data-testid="ship-post-empty-pilot"');
    has(html, "Mend");
  });
});

describe("the ship cockpit room's skin", () => {
  test("grays: the real cockpit painting, and no holding-skin plate", () => {
    const html = renderRoom("grays");
    has(html, "/art/rooms/ship-cockpit/grays-cockpit.webp");
    has(html, 'data-skin-source="race-painting"');
    hasNot(html, "ship-cockpit-holding-skin");
    hasNot(html, "Holding skin");
  });

  test("nephilim: the holding skin stands, named on its plate", () => {
    const html = renderRoom("nephilim");
    has(html, "ship-cockpit-holding-skin");
    has(html, "/art/cradle/nephilim-skin.webp");
    hasNot(html, "grays-cockpit");
  });

  test("draconians: the Lab painting, no plate", () => {
    const html = renderRoom("draconians");
    has(html, "/art/rooms/ship-cockpit/ship-skin.webp");
    hasNot(html, "ship-cockpit-holding-skin");
  });
});
