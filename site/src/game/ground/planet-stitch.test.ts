// planet-stitch.test.ts — foreign grounds from census reads, pinned.
import { describe, expect, test } from "bun:test";
import { SECTION_M } from "../world-grid";
import { courseDirect } from "./cockpit-dash";
import {
  WORLD_WAYPOINT_SPAN,
  addWaypoint,
  emptyWaypointBook,
  sanitizeWaypointBook,
} from "../waypoints";
import {
  coloniesToStream,
  foreignBeachheadFor,
  groundColonyAtSection,
  isStitchBoxId,
  stitchedBoxesFor,
  type GroundColonyRead,
} from "./planet-stitch";

const ANCHOR = { col: 64, row: 64 };

function colony(partial: Partial<GroundColonyRead>): GroundColonyRead {
  return {
    id: "colony-b",
    ownerName: "Neighbour Prime",
    section: { col: 67, row: 64 },
    own: false,
    allied: false,
    bunkersHeld: 0,
    bunkerKit: [],
    fieldedTurrets: [],
    defenseLevel: null,
    ...partial,
  };
}

describe("foreignBeachheadFor", () => {
  test("stands the five home plots, held by the colony", () => {
    const bh = foreignBeachheadFor(colony({}), "watchers-beta");
    expect(bh.bunkers.length).toBe(5);
    for (const b of bh.bunkers) {
      expect(b.controller?.colonyId).toBe("colony-b");
      expect(b.controller?.colonyName).toBe("Neighbour Prime");
    }
    expect(bh.name).toBe("Neighbour Prime");
  });

  test("deals the public kit two mounts to a plot, no more", () => {
    const bh = foreignBeachheadFor(
      colony({
        bunkerKit: [
          { kind: "chaingun", count: 3 },
          { kind: "trebuchet", count: 1 },
        ],
      }),
      "watchers-beta",
    );
    const dealt = bh.bunkers.flatMap((b) => b.emplaced ?? []);
    expect(dealt.length).toBe(4);
    expect(dealt.filter((k) => k.kind === "chaingun").length).toBe(3);
    expect(dealt.filter((k) => k.kind === "trebuchet").length).toBe(1);
    // (House matcher note: toBeLessThanOrEqual is not declared in
    // this tree's bun Matchers stubs — the bound as a boolean.)
    for (const b of bh.bunkers) expect((b.emplaced ?? []).length <= 2).toBe(true);
  });

  test("is deterministic — the same read grows the same record", () => {
    const a = foreignBeachheadFor(colony({ bunkerKit: [{ kind: "flak-turret", count: 2 }] }), "w");
    const b = foreignBeachheadFor(colony({ bunkerKit: [{ kind: "flak-turret", count: 2 }] }), "w");
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe("stitchedBoxesFor", () => {
  test("places the colony's ground on its section centre, ids prefixed", () => {
    const boxes = stitchedBoxesFor(colony({}), ANCHOR, "colony-a", "watchers-beta");
    expect(boxes.length).toBeGreaterThan(5);
    for (const b of boxes) expect(isStitchBoxId(b.id)).toBe(true);
    const command = boxes.find((b) => b.kind === "command");
    expect(command).toBeDefined();
    // The command center stands at the section centre: 3 sections east.
    expect(command!.cx).toBeCloseTo(3 * SECTION_M, 6);
    expect(command!.cz).toBeCloseTo(130, 6); // DOOR_Z + half depth, as at home
  });

  test("paints the bunkers with the foreign holder face (neutral by default)", () => {
    const boxes = stitchedBoxesFor(colony({}), ANCHOR, "colony-a", "watchers-beta");
    const bunkers = boxes.filter((b) => b.kind === "bunker");
    expect(bunkers.length).toBe(5);
    for (const b of bunkers) expect(b.holder).toBe("other");
  });

  test("paints an allied colony's bunkers with the pact face when the book says so", () => {
    const boxes = stitchedBoxesFor(colony({}), ANCHOR, "colony-a", "watchers-beta", () => "aligned");
    for (const b of boxes.filter((x) => x.kind === "bunker")) expect(b.holder).toBe("aligned");
  });

  test("stands the colony's fielded turrets as figures on its field", () => {
    const boxes = stitchedBoxesFor(
      colony({ fieldedTurrets: [{ kind: "chaingun", count: 2 }, { kind: "flak-turret", count: 1 }] }),
      ANCHOR,
      "colony-a",
      "watchers-beta",
    );
    const fielded = boxes.filter((b) => b.id.includes("gf-fielded"));
    expect(fielded.length).toBe(3);
    expect(fielded.map((b) => b.kitKind).sort()).toEqual(["chaingun", "chaingun", "flak-turret"]);
    for (const b of fielded) {
      expect(Math.abs(b.cx - 3 * SECTION_M)).toBeLessThan(260);
    }
  });
});

describe("stream selection + readout", () => {
  const near = colony({ id: "near", section: { col: 65, row: 63 } });
  const far = colony({ id: "far", section: { col: 70, row: 64 } });
  const mine = colony({ id: "mine", own: true, section: { col: 64, row: 64 } });

  test("streams ring-1 colonies, never the reader's own, never the far", () => {
    const got = coloniesToStream([near, far, mine], ANCHOR);
    expect(got.map((c) => c.id)).toEqual(["near"]);
  });

  test("the stream follows the hero: from the far colony's doorstep it streams", () => {
    const got = coloniesToStream([near, far, mine], { col: 69, row: 64 });
    expect(got.map((c) => c.id)).toEqual(["far"]);
  });

  test("groundColonyAtSection names the holder", () => {
    expect(groundColonyAtSection([near, far], { col: 70, row: 64 })?.id).toBe("far");
    expect(groundColonyAtSection([near, far], { col: 1, row: 1 })).toBeNull();
  });
});

describe("the waypoint book's stitch span", () => {
  const farBook = {
    list: [{ id: "wp-1", name: "FAR", x: 4828, z: -1609 }],
    activeId: "wp-1",
    next: 2,
  };

  test("a planet mark survives sanitize at WORLD span, clamps at FIELD span", () => {
    const world = sanitizeWaypointBook(farBook, WORLD_WAYPOINT_SPAN);
    expect(world.list[0]?.x).toBe(4828);
    expect(world.list[0]?.z).toBe(-1609);
    const field = sanitizeWaypointBook(farBook);
    expect(field.list[0]?.x).toBe(520);
    expect(field.list[0]?.z).toBe(-320);
  });

  test("addWaypoint at WORLD span keeps a planet mark where it was set", () => {
    const r = addWaypoint(emptyWaypointBook(), { x: 4828, z: 0 }, undefined, WORLD_WAYPOINT_SPAN);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.added.x).toBe(4828);
  });
});

describe("courseDirect (the stitch course read)", () => {
  test("an east mark bears 90°, a north mark 0°, distances plain", () => {
    const east = courseDirect({ x: 0, z: 0 }, { x: 4828, z: 0 });
    expect(Math.round(east.absDeg)).toBe(90);
    expect(Math.round(east.distM)).toBe(4828);
    const north = courseDirect({ x: 100, z: 100 }, { x: 100, z: 2609 });
    expect(Math.round(north.absDeg)).toBe(0);
    expect(Math.round(north.distM)).toBe(2509);
    const west = courseDirect({ x: 4828, z: 0 }, { x: 0, z: 0 });
    expect(Math.round(west.absDeg)).toBe(270);
  });

  test("a mark across the rim reads the short way", () => {
    const half = (128 * SECTION_M) / 2;
    const c = courseDirect({ x: half - 100, z: 0 }, { x: -half + 100, z: 0 });
    expect(Math.round(c.distM)).toBe(200);
    expect(Math.round(c.absDeg)).toBe(90);
  });
});
