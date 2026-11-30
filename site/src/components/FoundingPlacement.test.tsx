// FoundingPlacement.test.tsx — THE FOUNDING PLACEMENT STEP (Wave 5
// wiring, Nov 9 2026): the founding screen's door to placeHomeColonyFn.
// Server markup pins what markup can pin:
//   · the step stands with the Wave 5 reads on it: the surveyed
//     section named, the grid, the legend in words, both exit doors
//     (Found here / Settle) — Exit Law on a full-screen step;
//   · a known colony inside the window renders as HELD, named —
//     occupancy is read, not invented;
//   · the candidate read names the surveyed ground as the player's.
// The tap → server call itself rides placeHomeColonyFn (api) and its
// judge is pinned in game/hive-relocation.test.ts; a live founding
// drive is the harness's business, named in the wave checkpoint.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import FoundingPlacement from "./FoundingPlacement";
import type { GameState } from "../game/types";
import { colonyKey, emptyWorldMap, type KnownColony } from "../game/worldmap";
import { colonyGlobePosition } from "../game/globe-layers";
import {
  DEFAULT_WORLD_SIZE,
  sectionId,
  sectionOfPosition,
} from "../game/world-grid";
import { homeSectionOf } from "../game/hive-relocation";

const NOW = 1_700_000_000_000;

function freshState(): GameState {
  return {
    gameId: "colony-new",
    playerName: "New Founder",
    race: "draconians",
    createdAt: NOW - 3600_000, // one hour into the founding grace
    resources: { supplies: 1000, gas: 100 },
    techsResearched: [],
    turretPacks: { packs: {}, building: [], fielded: [] },
    worldMap: emptyWorldMap(NOW),
  } as unknown as GameState;
}

/** Find a foreign colony id whose hash position lands inside the
 *  step's 11×11 window around the founder's home section — the hash
 *  is deterministic, so the found id is stable across runs. */
function neighbourNear(home: { col: number; row: number }): { id: string; name: string } {
  for (let i = 0; i < 500; i++) {
    const id = `col-neighbour-${i}`;
    const sec = sectionOfPosition(colonyGlobePosition(`home:${id}`), DEFAULT_WORLD_SIZE);
    if (Math.abs(sec.col - home.col) <= 5 && Math.abs(sec.row - home.row) <= 5) {
      return { id, name: `Neighbour ${i}` };
    }
  }
  throw new Error("no neighbour id landed in the window");
}

describe("FoundingPlacement — the founding screen's placement door", () => {
  test("stands with the surveyed section named and both exit doors", () => {
    const s = freshState();
    const home = homeSectionOf(s);
    const html = renderToStaticMarkup(
      createElement(FoundingPlacement, { state: s, now: NOW, token: "tok", onDone: () => {} }),
    );
    expect(html).toContain("Choose your ground");
    expect(html).toContain(sectionId(home));
    expect(html).toContain("Found my colony here");
    expect(html).toContain("Settle on the surveyed ground");
    expect(html).toContain("the ground the survey gave you");
    // the founding floor is listed: clear-ground chips ride freeGroundNear
    expect(html).toContain("Clear ground near your surveyed section");
  });

  test("a known colony in the window renders HELD and named — occupancy is read", () => {
    const s = freshState();
    const home = homeSectionOf(s);
    const n = neighbourNear(home);
    const known: KnownColony = {
      id: n.id,
      serverId: "home",
      ownerName: n.name,
      race: "grays",
      status: "active",
      lastScouted: NOW - 1000,
    };
    s.worldMap!.known[colonyKey("home", n.id)] = known;
    const html = renderToStaticMarkup(
      createElement(FoundingPlacement, { state: s, now: NOW, token: "tok", onDone: () => {} }),
    );
    expect(html).toContain(n.name); // the held cell's aria label names the holder
    expect(html).toContain("Held by a colony");
  });

  test("THE WINDOW is spoken on the screen (Part B, Nov 10 2026): 7 days + the free first move", () => {
    const s = freshState(); // founded one hour ago
    const html = renderToStaticMarkup(
      createElement(FoundingPlacement, { state: s, now: NOW, token: "tok", onDone: () => {} }),
    );
    expect(html).toContain("founding-window-line");
    expect(html).toContain("7 days from your founding");
    expect(html).toContain("founding-first-move-line");
    expect(html).toContain("your first move is free");
    expect(html).toContain("no kit, no fuel");
  });

  test("THE OTHERS AROUND YOU stand on the screen (Part A, Nov 10 2026): named, distanced, with the Message door", () => {
    const s = freshState();
    const home = homeSectionOf(s);
    const n = neighbourNear(home);
    const known: KnownColony = {
      id: n.id,
      serverId: "home",
      ownerName: n.name,
      race: "grays",
      status: "active",
      lastScouted: NOW - 1000,
    };
    s.worldMap!.known[colonyKey("home", n.id)] = known;
    const html = renderToStaticMarkup(
      createElement(FoundingPlacement, { state: s, now: NOW, token: "tok", onDone: () => {}, onMessage: () => {} }),
    );
    expect(html).toContain("founding-neighbours");
    expect(html).toContain("Colonies around you");
    expect(html).toContain(`founding-neighbour-${n.id}`);
    expect(html).toContain(`founding-message-${n.id}`);
    expect(html).toContain("Message");
    expect(html).toContain("away"); // the distance line ("{dist} away")
  });

  test("an empty world says so honestly — no invented neighbours", () => {
    const s = freshState();
    const html = renderToStaticMarkup(
      createElement(FoundingPlacement, { state: s, now: NOW, token: "tok", onDone: () => {} }),
    );
    expect(html).toContain("No other colony stands near your ground yet");
  });
});
