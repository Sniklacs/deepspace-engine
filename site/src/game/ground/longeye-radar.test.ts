// longeye-radar.test.ts — THE LONGEYE TOWER (owner, Nov 12 2026):
// a planted Longeye extends radar — presence-grade contacts out to
// its coverage radius for its owner and allies standing in its
// area. Wrecked (the caller stops passing it) → coverage gone. The
// read is presence: no kind, no count, ever.
import { describe, expect, test } from "bun:test";
import {
  LONGEYE_RADAR_COVERAGE_M,
  longeyeCoveringTowers,
  longeyePresenceContacts,
  type LongeyeTowerStand,
} from "./longeye-radar";
import { createFight } from "./ground-fight";
import type { GroundScene } from "./ground-model";

const SCENE: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};

const TOWER: LongeyeTowerStand = { id: "gp-le-1", x: 0, z: 0 };
const VIEWER = { x: 100, z: 0, yaw: 0 };

/** A fight with its first member stood at (x, z), the rest dead. */
function fightWithMemberAt(x: number, z: number) {
  const f = createFight(SCENE, "longeye-test", 0);
  const m = f.members[0];
  for (const o of f.members) if (o !== m) { o.state = "dead"; o.hp01 = 0; }
  m.x = x; m.z = z; m.state = "hold"; m.hp01 = 1;
  return { f, m };
}

describe("coverage", () => {
  test("the radius is a named constant, struck to the roster's Longeye reach", () => {
    expect(LONGEYE_RADAR_COVERAGE_M).toBe(3219);
  });

  test("a body inside the tower's radius reads as presence; outside it does not", () => {
    const inside = fightWithMemberAt(3000, 0);
    const contacts = longeyePresenceContacts([TOWER], VIEWER, inside.f.members);
    expect(contacts.length).toBe(1);
    expect(contacts[0].id).toBe(inside.m.id);
    expect(contacts[0].distM).toBeCloseTo(2900, 0);

    const outside = fightWithMemberAt(LONGEYE_RADAR_COVERAGE_M + 100, 0);
    expect(longeyePresenceContacts([TOWER], VIEWER, outside.f.members).length).toBe(0);
  });

  test("presence carries no kind and no count — the shape itself refuses them", () => {
    const { f } = fightWithMemberAt(3000, 0);
    const [c] = longeyePresenceContacts([TOWER], VIEWER, f.members);
    expect((c as unknown as Record<string, unknown>).kind).toBeUndefined();
    expect(Object.keys(c).sort()).toEqual(["bearingDeg", "distM", "id", "relDeg"]);
  });

  test("a viewer outside the tower's area gets nothing — the tower is not his", () => {
    const { f } = fightWithMemberAt(50, 0); // beside the tower
    const farViewer = { x: LONGEYE_RADAR_COVERAGE_M + 500, z: 0, yaw: 0 };
    expect(longeyeCoveringTowers([TOWER], farViewer).length).toBe(0);
    expect(longeyePresenceContacts([TOWER], farViewer, f.members).length).toBe(0);
  });

  test("no tower (wrecked, building, never planted) → no contacts, and the dead never read", () => {
    const { f, m } = fightWithMemberAt(3000, 0);
    expect(longeyePresenceContacts([], VIEWER, f.members).length).toBe(0);
    m.state = "dead"; m.hp01 = 0;
    expect(longeyePresenceContacts([TOWER], VIEWER, f.members).length).toBe(0);
  });

  test("two towers' areas union — a body under either reads once", () => {
    const { f, m } = fightWithMemberAt(3000, 0);
    const second: LongeyeTowerStand = { id: "gp-le-2", x: 2900, z: 0 };
    const contacts = longeyePresenceContacts([TOWER, second], VIEWER, f.members);
    expect(contacts.filter((c) => c.id === m.id).length).toBe(1);
  });
});
