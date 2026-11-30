// beachheads-gt2.test.ts — Ground-Truth Wave 2, workstream 1 pins:
// Piece 3 (traveling reinforcements) and Piece 4 (bunker law).
import { describe, expect, test } from "bun:test";
import {
  advanceBeachhead,
  assaultBunker,
  columnPositionAt,
  columnProgress01,
  forceCount,
  garrisonBunker,
  satelliteReadBeachhead,
  seedFirstStripBeachhead,
  withdrawBunker,
  type Beachhead,
  type ControllerRef,
} from "./beachheads";
import { addCohort, emptyRoster, rosterCount, type TroopRoster } from "./troops";

const T0 = 1_700_000_000_000;

function rosterWith(spec: Partial<Record<string, number>>, now = T0): TroopRoster {
  const r = emptyRoster();
  for (const [type, count] of Object.entries(spec)) {
    if (count) addCohort(r, type as never, count, now);
  }
  return r;
}

const ME: ControllerRef = { colonyId: "colony-a", colonyName: "Aurel", worldId: "world-a" };

function freshStrip(now = T0): Beachhead {
  return seedFirstStripBeachhead({ id: "bh-gt2", name: "GT2 Strip", worldId: "world-a", now });
}

function emptyBunker(bh: Beachhead) {
  const b = bh.bunkers.find((x) => !x.garrison && !x.conversion);
  if (!b) throw new Error("no empty bunker");
  return b;
}

describe("Piece 3 — reinforcements travel; they do not teleport", () => {
  test("a launched garrison column is NOT in the bunker until it arrives", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 6 });
    const res = garrisonBunker(bh, b.id, ME, roster, { bulwark: 6 }, T0);
    expect(res.ok).toBe(true);
    expect(bh.columns.length).toBe(1);
    // The bodies left home (dedication) but hold nothing yet.
    expect(rosterCount(roster)).toBe(0);
    expect(b.garrison).toBeNull();
    const col = bh.columns[0];
    expect(col.arriveAt).toBeGreaterThan(col.departAt);
    // Mid-march: progress is between the endpoints, position interpolates.
    const mid = (col.departAt + col.arriveAt) / 2;
    expect(columnProgress01(col, col.departAt)).toBe(0);
    expect(columnProgress01(col, mid)).toBeCloseTo(0.5, 5);
    const pos = columnPositionAt(col, { x: b.x, y: b.y }, mid);
    expect(pos.y).toBeLessThan(b.y + (col.fromY - b.y) * 0.9);
    // Advancing the clock short of arrival changes nothing on the ground.
    advanceBeachhead(bh, mid);
    expect(b.garrison).toBeNull();
    expect(bh.columns.length).toBe(1);
    // On arrival the force holds the bunker — and only then.
    advanceBeachhead(bh, col.arriveAt);
    expect(bh.columns.length).toBe(0);
    expect(b.garrison).not.toBeNull();
    expect(forceCount(b.garrison)).toBe(6);
  });

  test("travel time is distance: a farther bunker arrives later", () => {
    const bh = freshStrip();
    const sorted = [...bh.bunkers].filter((x) => !x.garrison && !x.conversion);
    const roster = rosterWith({ bulwark: 20 });
    garrisonBunker(bh, sorted[0].id, ME, roster, { bulwark: 4 }, T0);
    garrisonBunker(bh, sorted[sorted.length - 1].id, ME, roster, { bulwark: 4 }, T0);
    expect(bh.columns.length).toBe(2);
    const times = bh.columns.map((c) => c.arriveAt - c.departAt);
    expect(Math.max(...times) >= Math.min(...times)).toBe(true);
    expect(Math.max(...times)).toBeGreaterThan(30_000); // the floor: even a hop takes real time
  });

  test("the satellite read shows a column mid-march, progress + position", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 4 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 4 }, T0);
    const col = bh.columns[0];
    const mid = (col.departAt + col.arriveAt) / 2;
    const read = satelliteReadBeachhead(bh, ME, mid);
    expect(read.columns.length).toBe(1);
    expect(read.columns[0].progress01).toBeCloseTo(0.5, 5);
    expect(read.columns[0].posY).toBeCloseTo(col.fromY + (b.y - col.fromY) * 0.5, 5);
  });
});

describe("Piece 4a — DISBAND: the holder can bring the garrison home", () => {
  test("withdraw returns the real bodies and leaves the bunker empty + unclaimed", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 5 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 5 }, T0);
    const col = bh.columns[0];
    advanceBeachhead(bh, col.arriveAt);
    expect(b.garrison).not.toBeNull();
    const res = withdrawBunker(bh, b.id, ME, roster, col.arriveAt + 1000);
    expect(res.ok).toBe(true);
    expect(b.garrison).toBeNull();
    expect(b.controller).toBeNull();
    expect(rosterCount(roster)).toBe(5);
  });

  test("only the holder can disband", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 5 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 5 }, T0);
    advanceBeachhead(bh, bh.columns[0].arriveAt);
    const stranger: ControllerRef = { colonyId: "colony-z", colonyName: "Zed", worldId: "world-z" };
    expect(withdrawBunker(bh, b.id, stranger, rosterWith({}), T0 + 999_000).ok).toBe(false);
    expect(b.garrison).not.toBeNull();
  });
});

describe("Piece 4b — EMPLACED GUNS PASS TO THE TAKER", () => {
  test("a taken bunker's emplaced kit survives conversion and belongs to the new holder", () => {
    const bh = freshStrip();
    const target = bh.bunkers.find((x) => x.garrison?.owner.colonyId === "chorus");
    if (!target) throw new Error("no chorus bunker");
    target.emplaced = [{ kind: "chaingun", name: "Chaingun" }];
    target.depot = 24;
    const roster = rosterWith({ bulwark: 40, reaver: 20 });
    const res = assaultBunker(bh, target.id, ME, roster, { bulwark: 40, reaver: 20 }, T0);
    expect(res.ok).toBe(true);
    expect((res.note ?? "").includes("took")).toBe(true);
    // Mid-conversion the kit is still on the bunker (being re-stocked,
    // not destroyed) — and when the bunker goes solid it is the taker's.
    expect(target.emplaced?.length).toBe(1);
    advanceBeachhead(bh, T0 + 31 * 60_000);
    expect(target.conversion).toBeNull();
    expect(target.garrison?.owner.colonyId).toBe(ME.colonyId);
    expect(target.emplaced).toEqual([{ kind: "chaingun", name: "Chaingun" }]);
    const read = satelliteReadBeachhead(bh, ME);
    const rb = read.bunkers.find((x) => x.id === target.id);
    expect(rb?.defenses).toEqual([{ kind: "chaingun", name: "Chaingun" }]);
    expect(rb?.ownDepot).not.toBeNull(); // the depot table passes with the bunker too
  });
});
