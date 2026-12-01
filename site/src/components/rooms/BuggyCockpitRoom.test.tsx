// BUGGY COCKPIT ROOM — the Grays painting stands in the room
// (cockpit-wiring, Nov 30 2026; Hans graded the painting ❤️ PASS).
// Server markup pins what markup can: a Grays player stands in the
// real cockpit painting with NO holding-skin plate over it; a race
// whose cockpit painting is still owed keeps the labelled holding
// skin it stands on today (the owner's page-by-page law).
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import BuggyCockpitRoom from "./BuggyCockpitRoom";
import type { GameState } from "../../game/types";

const has = (html: string, s: string) => expect(html.includes(s)).toBe(true);
const hasNot = (html: string, s: string) => expect(html.includes(s)).toBe(false);

/** The room carries a lazy 3D stand; the first static render can
 *  throw its promise — await it and render again (the markup is
 *  what is pinned, not the load). */
async function renderRoom(raceId: string, extra: Record<string, unknown> = {}): Promise<string> {
  const state = { race: raceId, ...extra } as unknown as GameState;
  for (let i = 0; i < 10; i++) {
    try {
      return renderToStaticMarkup(
        createElement(BuggyCockpitRoom, { state, raceId, onLeave: () => {}, onGetIn: () => {}, onSeatCrew: () => {} }),
      );
    } catch (e) {
      if (e instanceof Promise) { await e; continue; }
      throw e;
    }
  }
  throw new Error("room never rendered");
}

describe("the buggy cockpit's crew — driver + gunner (Nov 30 2026)", () => {
  test("both seats stand on the console edge; an unposted gunner reports plainly", async () => {
    const html = await renderRoom("grays");
    has(html, 'data-testid="buggy-stations"');
    has(html, 'data-testid="buggy-station-driver"');
    has(html, 'data-testid="buggy-station-gunner"');
    // The ship's plain pattern, on the buggy's face.
    has(html, 'data-testid="buggy-gunner-post-empty"');
    has(html, "GUNNER POST IS EMPTY");
    // The driver seat is unchanged: the GET IN door still stands.
    has(html, 'data-testid="buggy-get-in"');
  });

  test("an appointed gunner stands named at his post — and the empty report is gone", async () => {
    const html = await renderRoom("grays", {
      earnedHeroes: [{ id: "keeper-mend" }],
      vehicleFits: { buggy: { driverId: null, gunnerId: "keeper-mend" }, ship: { pilotId: null, engineerId: null, gunnerId: null, logisticsId: null } },
    });
    hasNot(html, "buggy-gunner-post-empty");
    hasNot(html, "GUNNER POST IS EMPTY");
    // His name stands on the gunner stone (the bench below opens
    // on the driver seat; his stand-down door is the bench under
    // his own seat — the holder's tap, the ship's pattern).
    has(html, 'data-testid="buggy-station-gunner"');
    has(html, "Mend");
    has(html, 'data-testid="buggy-bench-hero-keeper-mend"');
  });

  test("the seats stand for every race — crew is not a painting", async () => {
    const html = await renderRoom("watchers");
    has(html, 'data-testid="buggy-station-gunner"');
    has(html, "GUNNER POST IS EMPTY");
  });
});

describe("the bench never covers the GET IN door (walk run-2 finding, Nov 30 2026)", () => {
  test("the crew block is hard-bounded and the bench scrolls inside the bound", async () => {
    const html = await renderRoom("grays", {
      earnedHeroes: [{ id: "keeper-mend" }, { id: "semira-revealer" }, { id: "mahaway" }, { id: "brother-candle" }, { id: "chained-syllabus" }, { id: "vesper-syllabus" }],
    });
    // The block is capped at the stage's bottom quarter, so its
    // top edge (73.5%) always stands below the GET IN door's
    // center (70%) no matter how many heroes the bench carries.
    has(html, "max-h-[25%]");
    // The bench is a bounded scroll region inside the block —
    // names overflow by scrolling, never by growing over the door.
    has(html, 'data-testid="buggy-station-bench"');
    has(html, "overflow-y-auto");
  });

  test("the GET IN label stands on the wheel's hub, not flowing below the box", async () => {
    const html = await renderRoom("grays");
    // The old shape: the label flowed below the wheel box as a
    // plain block, down in the bench's flow, where bench names
    // rendered over it and ate its taps.
    hasNot(html, 'class="mt-1 block text-center text-[13px] font-black uppercase tracking-[0.22em] text-emerald-100"');
    // The new shape: the label is centered on the hub inside the
    // door and never intercepts a tap itself.
    has(html, "top-1/2");
    has(html, "pointer-events-none absolute inset-x-0 top-1/2");
  });
});

describe("the buggy cockpit room's skin", () => {
  test("grays: the real cockpit painting, and no holding-skin plate", async () => {
    const html = await renderRoom("grays");
    has(html, "/art/rooms/buggy-cockpit/grays-cockpit.webp");
    has(html, 'data-skin-source="race-painting"');
    hasNot(html, "buggy-cockpit-holding-skin");
    hasNot(html, "Holding skin");
  });

  test("watchers: the holding skin stands, named on its plate", async () => {
    const html = await renderRoom("watchers");
    has(html, "buggy-cockpit-holding-skin");
    has(html, "/art/cradle/watchers-skin.webp");
    hasNot(html, "grays-cockpit");
  });

  test("draconians: the Lab painting, no plate", async () => {
    const html = await renderRoom("draconians");
    has(html, "/art/rooms/buggy-cockpit/cockpit-skin.webp");
    hasNot(html, "buggy-cockpit-holding-skin");
  });
});
