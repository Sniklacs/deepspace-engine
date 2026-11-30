// waypoints.test.ts — the marks' law, pinned: the cap refuses in
// the open, auto-names never collide, the route advances on
// arrival exactly once, corrupt records degrade clean, and the
// disc tap inverts the glass's own projection.
import { describe, expect, test } from "bun:test";
import {
  WAYPOINT_ARRIVAL_M,
  WAYPOINT_CAP,
  addWaypoint,
  clearWaypoints,
  discTapToScene,
  judgeWaypointArrival,
  removeWaypoint,
  renameWaypoint,
  sanitizeWaypointBook,
  sanitizeWaypointState,
  sceneToTrueCoords,
  setActiveWaypoint,
  trueCoordsToScene,
  waypointBookFor,
  waypointNav,
  type WaypointBook,
} from "./waypoints";
import { buildRadarDisc } from "./ground/ground-radar-disc";
import type { Beachhead } from "./war/beachheads";

function bookWith(points: { x: number; z: number }[]): WaypointBook {
  let book = sanitizeWaypointBook(null);
  for (const p of points) {
    const r = addWaypoint(book, p);
    if (!r.ok) throw new Error("cap");
    book = r.book;
  }
  return book;
}

describe("the book", () => {
  test("auto-names WP-1, WP-2 and seats the first mark active", () => {
    const book = bookWith([{ x: 0, z: 0 }, { x: 10, z: 5 }]);
    expect(book.list.map((w) => w.name)).toEqual(["WP-1", "WP-2"]);
    expect(book.activeId).toBe(book.list[0].id);
  });

  test("a deleted mark's number is never reused", () => {
    let book = bookWith([{ x: 0, z: 0 }, { x: 1, z: 1 }]);
    book = removeWaypoint(book, book.list[0].id);
    const r = addWaypoint(book, { x: 2, z: 2 });
    expect(r.ok && r.added.name).toBe("WP-3");
  });

  test("the cap refuses in the open and keeps the standing book", () => {
    const pts = Array.from({ length: WAYPOINT_CAP }, (_, i) => ({ x: i, z: i }));
    const book = bookWith(pts);
    const r = addWaypoint(book, { x: 99, z: 99 });
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.reason).toBe("cap");
    expect(r.book.list.length).toBe(WAYPOINT_CAP);
  });

  test("rename trims and caps; an empty rename keeps the old name", () => {
    let book = bookWith([{ x: 0, z: 0 }]);
    book = renameWaypoint(book, book.list[0].id, "  North Ridge  ");
    expect(book.list[0].name).toBe("North Ridge");
    book = renameWaypoint(book, book.list[0].id, "   ");
    expect(book.list[0].name).toBe("North Ridge");
  });

  test("clearing keeps the counter — names stay unique for the book's life", () => {
    let book = bookWith([{ x: 0, z: 0 }]);
    book = clearWaypoints(book);
    const r = addWaypoint(book, { x: 5, z: 5 });
    expect(r.ok && r.added.name).toBe("WP-2");
  });

  test("the active seat never names a ghost", () => {
    const book = bookWith([{ x: 0, z: 0 }]);
    expect(setActiveWaypoint(book, "nope").activeId).toBeNull();
    expect(setActiveWaypoint(book, book.list[0].id).activeId).toBe(book.list[0].id);
    const removed = removeWaypoint(book, book.list[0].id);
    expect(removed.activeId).toBeNull();
  });
});

describe("arrival — the route advances", () => {
  test("inside the radius the next mark takes the seat, exactly once", () => {
    const book = bookWith([{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 200, z: 0 }]);
    const near = { x: WAYPOINT_ARRIVAL_M - 1, z: 0 };
    const r1 = judgeWaypointArrival(book, near);
    expect(r1.arrived?.name).toBe("WP-1");
    expect(r1.next?.name).toBe("WP-2");
    // judging again from the same pose cannot re-fire WP-1
    const r2 = judgeWaypointArrival(r1.book, near);
    expect(r2.arrived).toBeNull();
  });

  test("outside the radius nothing fires", () => {
    const book = bookWith([{ x: 0, z: 0 }]);
    const r = judgeWaypointArrival(book, { x: WAYPOINT_ARRIVAL_M + 5, z: 0 });
    expect(r.arrived).toBeNull();
    expect(r.book.activeId).toBe(book.activeId);
  });

  test("the last mark's arrival clears the seat", () => {
    const book = bookWith([{ x: 0, z: 0 }]);
    const r = judgeWaypointArrival(book, { x: 0, z: 0 });
    expect(r.arrived?.name).toBe("WP-1");
    expect(r.next).toBeNull();
    expect(r.book.activeId).toBeNull();
  });
});

describe("the sanitizer", () => {
  test("corrupt records degrade to clean marks, never a crash", () => {
    const book = sanitizeWaypointBook({
      list: [
        { id: "wp-1", name: "Good", x: 10, z: -5 },
        { id: "wp-1", name: "Dupe", x: 0, z: 0 },
        { id: "wp-2", name: 42, x: "junk", z: 0 },
        { id: "", name: "No id", x: 0, z: 0 },
        "garbage",
      ],
      activeId: "wp-2",
      next: -4,
    });
    expect(book.list.length).toBe(1);
    expect(book.list[0].name).toBe("Good");
    expect(book.activeId).toBeNull();
    expect(book.next).toBe(2);
  });

  test("the state sanitizer drops empty grounds and resolves per ground", () => {
    const state = sanitizeWaypointState({
      home: { list: [{ id: "wp-1", name: "A", x: 0, z: 0 }], activeId: "wp-1", next: 2 },
      rock: { list: "junk" },
    });
    expect(Object.keys(state)).toEqual(["home"]);
    expect(waypointBookFor(state, "home").list.length).toBe(1);
    expect(waypointBookFor(state, "elsewhere").list.length).toBe(0);
    expect(waypointBookFor(undefined, "home").activeId).toBeNull();
  });
});

describe("the nav read", () => {
  test("bearing and distance read in the ground's own frame", () => {
    const nav = waypointNav({ x: 0, z: 0, yaw: 0 }, { id: "wp-1", name: "WP-1", x: 0, z: 50 });
    expect(Math.round(nav.distM)).toBe(50);
    expect(Math.round(nav.bearingDeg)).toBe(0);
    expect(Math.round(nav.relDeg)).toBe(0);
    const east = waypointNav({ x: 0, z: 0, yaw: 0 }, { id: "wp-1", name: "WP-1", x: 50, z: 0 });
    expect(Math.round(east.bearingDeg)).toBe(90);
    expect(Math.round(east.relDeg)).toBe(90);
  });
});

describe("the disc tap inversion", () => {
  const beachhead = { sectors: [{}, {}, {}] } as unknown as Beachhead;
  const hero = { x: 20, z: -10 };

  test("a plotted mark inverts back to its own ground point", () => {
    const model = buildRadarDisc({
      beachhead,
      viewerColonyId: "me",
      hero: { ...hero, yaw: 0 },
      bunkers: [],
      turrets: [],
      bases: [],
      contacts: [],
      gun: null,
      waypoints: [{ id: "wp-1", name: "WP-1", x: 120, z: 60, active: true }],
    });
    const blip = model.waypoints[0];
    const back = discTapToScene(blip.at, model.rimM, hero, 3);
    expect(back).not.toBeNull();
    expect(Math.abs((back?.x ?? 0) - 120)).toBeLessThan(2);
    expect(Math.abs((back?.z ?? 0) - 60)).toBeLessThan(2);
  });

  test("a tap outside the glass sets nothing", () => {
    expect(discTapToScene({ x: 1.4, y: 0 }, 5000, hero, 3)).toBeNull();
    expect(discTapToScene({ x: 0, y: 0 }, 5000, hero, 3)).toBeNull();
  });
});

describe("typed coordinates", () => {
  test("scene ↔ true coords round-trip on the game's own grid", () => {
    const at = { x: -40, z: 25 };
    const typed = sceneToTrueCoords(at, 3);
    const back = trueCoordsToScene(typed.east, typed.north, 3);
    expect(back).not.toBeNull();
    expect(Math.abs((back?.x ?? 0) - at.x)).toBeLessThan(1);
    expect(Math.abs((back?.z ?? 0) - at.z)).toBeLessThan(1);
    expect(trueCoordsToScene("junk", 5, 3)).toBeNull();
  });
});
